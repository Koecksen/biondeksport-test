"use strict";
const hallLibrary = (() => {
  const slug = s => typeof s === "string" && /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(s);
  function requireValue(ok, message) {
    if (!ok) throw Error(message);
  }
  async function entry(id) {
    requireValue(slug(id), "Ungültige Inhalts-ID.");
    const response = await fetch("library/items/" + id + "/entry.json");
    requireValue(response.ok, "Bibliotheksinhalt fehlt.");
    const data = await response.json();
    requireValue(data.id === id && data.schemaVersion === 2, "Unpassender Bibliotheksinhalt.");
    return data;
  }
  const validLink = r => r && slug(r.entryId) && Number.isSafeInteger(r.version) && r.version > 0;
  const validOrigin = r => validLink(r) && slug(r.planId) && Object.hasOwn(hallCatalog.fixtures,r.preset)
    && (r.stationId === undefined || slug(r.stationId));
  function validateReferences(record) {
    requireValue(record.libraryOrigin === undefined || validOrigin(record.libraryOrigin), "Ungültige Aufbauherkunft.");
    const links = record.libraryLinks;
    requireValue(links === undefined || (Array.isArray(links) && links.every(validLink)
      && new Set(links.map(l => l.entryId)).size === links.length), "Ungültige Inhaltsverweise.");
    for (const i of record.items) {
      requireValue(i.stationBinding === undefined || (validLink(i.stationBinding) && slug(i.stationBinding.stationId)), "Ungültige persönliche Stationszuordnung.");
      requireValue(i.stationFixtures === undefined || (Array.isArray(i.stationFixtures) && i.stationFixtures.every(ref => {
        if(typeof ref !== "string")return false;
        const [hall,key]=ref.split("/");
        return ref===hall+"/"+key && Object.hasOwn(hallCatalog.fixtures,hall) && hallCatalog.fixtures[hall].includes(key);
      })), "Ungültige Hallengerätezuordnung.");
      const r = i.libraryStation;
      if (r === undefined) continue;
      requireValue(validOrigin(r) && slug(r.stationId) && Array.isArray(r.fixtures)
        && r.fixtures.every(f => hallCatalog.fixtures[r.preset].some(k => f === r.preset + "/" + k)),
        "Ungültige Stationsherkunft oder Fixanlage.");
    }
  }
  function materialRequirements(data, stationId) {
    const source = stationId === undefined ? data : data.stations?.find(s => s.id === stationId);
    requireValue(source, "Bibliotheksstation fehlt.");
    return structuredClone(source.material);
  }
  function copy(data, planId, stationId) {
    const setup = data.hallSetups?.find(s => s.planId === planId);
    requireValue(setup, "Aufbauvariante fehlt.");
    const origin = {entryId:data.id, version:data.version, planId, preset:setup.preset};
    requireValue(validOrigin(origin), "Ungültige Herkunft.");
    const bindings = setup.stations || [];
    const wanted = bindings.find(b => b.stationId === stationId);
    requireValue(stationId === undefined || wanted, "Station fehlt in dieser Aufbauvariante.");
    const groups = new Map(), byGroup = new Map(bindings.map(b => [b.group, b]));
    const blocks = new Map((data.stations || []).map(s => [s.id, s]));
    const items = structuredClone(setup.items.filter(i => !wanted || i.group === wanted.group));
    for (const item of items) {
      item.id = crypto.randomUUID();
      const binding = byGroup.get(item.group);
      if (item.group) {
        if (!groups.has(item.group)) groups.set(item.group, crypto.randomUUID());
        item.group = groups.get(item.group);
      }
      if (!binding) continue;
      const block = blocks.get(binding.stationId);
      requireValue(block, "Verknüpfte Bibliotheksstation fehlt.");
      Object.assign(item,stationInfo(block));
      item.libraryStation = {...origin, stationId:block.id, fixtures:[...(binding.fixtures || [])]};
    }
    const now = new Date().toISOString();
    if (wanted) origin.stationId = stationId;
    const record = {
      id:crypto.randomUUID(), title:wanted ? blocks.get(stationId).title : data.title,
      notes:wanted ? blocks.get(stationId).text || "" : setup.notes || "",
      items, libraryOrigin:origin, createdAt:now, updatedAt:now
    };
    if (!wanted) Object.assign(record, setup.settings, {preset:setup.preset, arenaBoundary:setup.preset === "event",
      stationOrder:bindings.map(b => groups.get(b.group))});
    hallPlanner.validate([record]);
    return record;
  }
  function stationInfo(block){
    const fields={};
    fields.stationName = block.title;
    fields.task = block.text || "";
    fields.stationDuration = block.minutes ? block.minutes + " min" : "";
    fields.stationRepetitions = block.repetitions || "";
    fields.stationGuidance = [["safety","Sicherheit"],["differentiation","Differenzierung"],["organization","Organisation"]]
        .filter(([key]) => block[key]).map(([key,label]) => label + ": " + block[key]).join("\n");
    return fields;
  }
  function fixtureLabel(ref){
    const key=ref.split("/").pop();
    if(ref.startsWith("outdoor/"))return hallCatalog.outdoor.labels[key]||key;
    const labels={Hoops:"Basketballkörbe","ringSide-west":"Ringe West","ringSide-east":"Ringe Ost",LadderNorth:"Sprossenwand Nord",LadderSouth:"Sprossenwand Süd",Ropes:"Kletterseile","Net-cross":"Volleyballnetz quer","Net-double":"Zwei Volleyballnetze längs",WestLadder:"Westleiter",BarsNorth:"Kletterstangen Nord",BarsSouth:"Kletterstangen Süd"};
    return labels[key]||(/^Reck[1-4]$/.test(key)?"Reck "+(5-Number(key.at(-1))):key);
  }
  function active(p,ref){
    const [hall,slot]=ref.split("/"),[key,option]=slot.split("-");
    if(hall!==p.preset)return false;
    if(hall==="outdoor")return hallCatalog.fixtures.outdoor.includes(slot);
    if(key==="ringSide")return (p.ringSide??(p.Rings?"all":"off"))===option||(p.ringSide??(p.Rings?"all":"off"))==="all";
    if(key==="BarsNorth"||key==="BarsSouth")return !!(p[key]??p.ClimbBars);
    return option?p[key]===option:p[key]===true;
  }
  async function create(entryId, planId, stationId) {
    const record = copy(await entry(entryId), planId, stationId);
    await commit(data => { (data[stationId === undefined ? "hallPlans" : "hallTemplates"] ??= []).push(record); });
    return record.id;
  }
  async function open(entryId, planId) {
    const id = await create(entryId, planId);
    showView("hall");
    hallPlanner.openPlan(state.hallPlans.find(p => p.id === id));
    return id;
  }
  async function linkPersonal(planId, entryId) {
    const data = await entry(entryId);
    await commit(work => {
      const plan = work.hallPlans?.find(p => p.id === planId);
      requireValue(plan, "Persönlicher Hallenplan fehlt.");
      plan.libraryLinks = (plan.libraryLinks || []).filter(r => r.entryId !== entryId);
      plan.libraryLinks.push({entryId, version:data.version});
    });
  }
  return {stationInfo,fixtureLabel,active,entry, copy, create, open, linkPersonal, validateReferences, materialRequirements};
})();
