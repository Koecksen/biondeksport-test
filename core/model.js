"use strict";
const demoPupils = [
  ["a1","2A","Aigner","Emil"], ["a2","2A","Berger","Lukas"], ["a3","2A","Kern","Noah"],
  ["a4","2A","Winter","Elias"], ["b1","2B","Bauer","Felix"], ["b2","2B","Gruber","Jonas"],
  ["b3","2B","Hofer","David"], ["b4","2B","Steiner","Leon"]
];
const demoId = "2026-27-burschen-2a-2b-demo";
const demoGroup = () => ({id:demoId, name:"Burschen 2A/2B", pupils:structuredClone(demoPupils)});
const empty = () => ({format:"BiondekSport", version:3, groups:[demoGroup()], sessions:[]});
const collator = new Intl.Collator("de-AT",{numeric:true});
const sortPupils = (a,b) => collator.compare(a[1],b[1]) || collator.compare(a[2],b[2]) || collator.compare(a[3],b[3]);
const validId = id => typeof id === "string" && /^[a-zA-Z0-9-]{1,80}$/.test(id);
const validText = t => typeof t === "string" && t.trim().length > 0 && t.length <= 100;
const pastels=["Salbei","Himmelblau","Aprikose","Lavendel","Buttergelb","Rosé","Türkis","Flieder"];
function validRoster(list) {
  return Array.isArray(list) && list.every(p => Array.isArray(p) && p.length===4 && validId(p[0]) && (p[1]==="" || validText(p[1])) && p.slice(2).every(validText))
    && new Set(list.map(p=>p[0])).size === list.length;
}
const present = () => ({absent:false, inactive:false, kit:false});
const validDate = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && new Date(value+"T12:00:00Z").toJSON()?.slice(0,10) === value;
function assignLegacyGroupYears(data) {
  const used=new Set(data.groups.map(g=>g.id));
  const groups=[];
  for (const group of data.groups) {
    const sessions=data.sessions.filter(s=>s.groupId===group.id);
    const plans=group.plans ?? [];
    const years=new Set([...sessions.map(s=>schoolYearOf(s.date)),...plans.map(p=>schoolYearOf(p.from))]);
    if (!years.size) years.add(2026);
    for (const [index,year] of [...years].sort((a,b)=>a-b).entries()) {
      let id=group.id;
      if (index) {
        const base=group.id.slice(0,60)+"-"+year;
        id=base;
        let suffix=1;
        while (used.has(id)) id=base+"-"+suffix++;
        used.add(id);
      }
      const annual={...structuredClone(group),id,schoolYear:year};
      annual.plans=plans.filter(p=>schoolYearOf(p.from)===year);
      const start=schoolStart(year), inherited=planAt(plans,start);
      if (inherited && inherited.from<start) annual.plans=[{...inherited,from:start},...annual.plans];
      groups.push(annual);
      for (const session of sessions) if (schoolYearOf(session.date)===year) session.groupId=id;
    }
  }
  return {...data,version:4,groups};
}
function defaultTimerTemplates() {
  const items = [
    ["tabata","Tabata",10,20,10,8],
    ["zirkel","Zirkeltraining",15,45,15,8],
    ["lauf","Intervalllauf",30,60,30,10],
    ["kurz","Kurzintervalle",10,30,15,8],
    ["sechs","Zirkel kurz",10,45,15,6]
  ].map(([id,name,prep,work,rest,rounds])=>({
    id,name,prep,work,rest,rounds,sets:1,breakTime:60,cool:0,
    audio:{profile:"hall",volume:75,warnings:true,voice:false,sound:true}
  }));
  return {version:1,items};
}

function validateTimerTemplates(bank) {
  const inRange=(value,min,max)=>Number.isInteger(value) && value>=min && value<=max;
  const ids=new Set();
  if(bank?.version!==1 || !Array.isArray(bank.items)) throw Error("Ungültiges Timer-Vorlagenformat.");
  for(const item of bank.items) {
    const audio=item?.audio;
    if(!validId(item?.id) || ids.has(item.id) || !validText(item.name) ||
       !inRange(item.work,1,3599) || !inRange(item.rounds,1,99) || !inRange(item.sets,1,99) ||
       ![item.prep,item.rest,item.breakTime,item.cool].every(value=>inRange(value,0,3599)) ||
       !["hall","gong","digital","soft","silent"].includes(audio?.profile) ||
       !inRange(audio.volume,0,100) || audio.volume%5 ||
       ![audio.warnings,audio.voice,audio.sound].every(value=>typeof value==="boolean")) {
      throw Error("Ungültige Timer-Vorlage.");
    }
    ids.add(item.id);
  }
}

function validate(data) {
  if(data?.libraryPersonal !== undefined) {
    const p=data.libraryPersonal;
    const ids=list=>Array.isArray(list) && list.every(id=>typeof id==="string") && new Set(list).size===list.length;
    if(!p || !ids(p.favorites) || !Array.isArray(p.recent) ||
       !p.recent.every(r=>r && typeof r.id==="string" && Number.isFinite(r.time)) ||
       !Array.isArray(p.collections) || !p.collections.every(c=>c && validId(c.id) && validText(c.name) &&
         typeof c.description==="string" && typeof c.icon==="string" && typeof c.color==="string" && ids(c.items)) ||
       ![null,"grid","list","table"].includes(p.mode)) throw Error("Ungültige persönliche Bibliotheksdaten.");
  }
  if (data?.format !== "BiondekSport" || !Array.isArray(data.sessions)) throw Error("Keine passende BiondekSport-Datei.");
  if (data.version === 1 && data.group === demoId) {
    data = {...empty(),sessions:data.sessions.map(s=>({...s,groupId:demoId,pupils:structuredClone(demoPupils)}))};
  }
  if (data.version === 2) data = {...data,version:3};
  if (![3,4].includes(data.version) || !Array.isArray(data.groups) || (data.version===3 && !data.groups.length)) throw Error("Unbekannte Dateiversion oder fehlende Gruppen.");
  if (data.classColors!==undefined && (!data.classColors || typeof data.classColors!=="object" || Array.isArray(data.classColors) ||
      !Object.entries(data.classColors).every(([cls,color])=>validText(cls) && pastels.includes(color)))) throw Error("Ungültige Klassenfarbe.");
  if(data.timerTemplates===undefined) data.timerTemplates=defaultTimerTemplates();
  validateTimerTemplates(data.timerTemplates);
  if (data.sportOffers !== undefined) sportOffers.validate(data.sportOffers);
  if (data.standaloneTournaments!==undefined) {
    if (!Array.isArray(data.standaloneTournaments)) throw Error("Ungültige Turnierliste.");
    const tournamentIds=new Set();
    for (const item of data.standaloneTournaments) {
      if (!item || !validId(item.id) || tournamentIds.has(item.id) || !validText(item.name) ||
          !Array.isArray(item.teams) || item.teams.length>32 ||
          item.teams.some(team=>!team || !validText(team.name) || !Array.isArray(team.members) || team.members.length) ||
          (item.tournament!==undefined && item.tournament?.version!==2)) throw Error("Ungültiges eigenständiges Turnier.");
      validateTeamPlan({...item,pupils:[],teams:item.teams.length?item.teams:undefined});
      tournamentIds.add(item.id);
    }
  }
  hallPlanner.validate(data.hallPlans);
  hallPlanner.validate(data.hallTemplates);
  const groupIds = new Map();
  for (const g of data.groups) {
    if (!g || !validId(g.id) || groupIds.has(g.id) || !validText(g.name) || !validRoster(g.pupils)) throw Error("Ungültige Unterrichtsgruppe.");
    delete g.archived;
    if (g.color!==undefined && !pastels.includes(g.color)) throw Error("Ungültige Gruppenfarbe.");
    validatePlans(g.plans ?? []);
    if (data.version===4 && (!Number.isInteger(g.schoolYear) || g.schoolYear<1000 || g.schoolYear>9998 || (g.plans ?? []).some(p=>schoolYearOf(p.from)!==g.schoolYear))) throw Error("Ungültiges Schuljahr der Gruppe oder des Stundenplans.");
    groupIds.set(g.id,g.schoolYear);
  }
  const testIds=validateTests(data);
  const pointTests=new Map((data.customTests??[]).filter(t=>t.resultKind==="points").map(t=>[t.id,t]));
  const ids = new Set(), occurrences = new Set();
  for (const s of data.sessions) {
    if (!s || !validId(s.id) || ids.has(s.id) || !groupIds.has(s.groupId) || !validDate(s.date)
        || typeof s.title !== "string" || s.title.length > 70 || !validRoster(s.pupils) || !s.entries || typeof s.entries !== "object" || Array.isArray(s.entries) || (Object.keys(s.entries).length !== s.pupils.length && !(s.cancelled === true && Object.keys(s.entries).length === 0))) throw Error("Ungültige Unterrichtseinheit.");
    if (data.version===4 && schoolYearOf(s.date)!==groupIds.get(s.groupId)) throw Error("Einheit liegt außerhalb des Gruppenschuljahres.");
    if (s.content !== undefined && (typeof s.content!=="string" || s.content.length>10000)) throw Error("Ungültiger Stundeninhalt.");
    if (s.reviewed!==undefined && typeof s.reviewed!=="boolean") throw Error("Ungültiger Prüfstatus.");
    if (s.cancelled !== undefined && typeof s.cancelled !== "boolean") throw Error("Ungültiger Unterrichtsstatus.");
    if (s.note !== undefined && (typeof s.note !== "string" || s.note.length>500)) throw Error("Ungültige Anmerkung.");
    if (s.slotId !== undefined) {
      const key = JSON.stringify([s.groupId,s.date,s.slotId]);
      if (!validId(s.slotId) || occurrences.has(key)) throw Error("Ungültiger oder doppelter Plantermin.");
      occurrences.add(key);
    }
    validateResults(s,testIds,pointTests);
    validateTeamPlan(s);
    ids.add(s.id);
    if (s.cancelled && !Object.keys(s.entries).length) continue;
    for (const [id] of s.pupils) {
      const flags = s.entries[id];
      if (!flags || !["absent","inactive","kit"].every(k => typeof flags[k] === "boolean") || (flags.absent && (flags.inactive || flags.kit))) throw Error("Ungültige Anwesenheitsangaben.");
    }
  }
  return ensurePeople(data.version===3 ? assignLegacyGroupYears(data) : data);
}
