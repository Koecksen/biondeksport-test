"use strict";

const standardTests = [
  {id:"sprint60",name:"60-Meter-Sprint",unit:"s"},
  {id:"longjump",name:"Weitsprung",unit:"cm"},
  {id:"throw",name:"Weitwurf",unit:"m"},
  {id:"run8",name:"Acht-Minuten-Lauf",unit:"m"},
  {id:"kfSprint",name:"20-m-Sprint",unit:"s"},
  {id:"kfSprung",name:"Standweitsprung",unit:"cm"},
  {id:"kfHang",name:"Klimmzüge im Hangstand (15 s)",unit:"Wiederholungen"},
  {id:"kfBumerang",name:"Bumerang-Lauf",unit:"s"},
  {id:"kfLauf",name:"8-Minuten-Lauf (Klug & Fit)",unit:"m"}
];
let performanceOpen=false;
function testCatalog(data) {
  return [...standardTests,...(data.customTests ?? [])].map(test=>{
    const settings=Object.hasOwn(data.testProfiles??{},test.id)?data.testProfiles[test.id]:null;
    return settings ? {...test,name:settings.name??test.name,direction:settings.direction,inputUnit:settings.inputUnit,
      inputUnits:settings.inputUnits,normId:settings.normId,deleted:settings.archived??test.deleted} : test;
  });
}
const testCategories=["Leichtathletik","Klug & Fit","Schwimmen","Geräteturnen","Fitness und Kondition","Koordination","Sportspiele","Sonstiges"];
function lowerTestValue(test) {
  if(test.resultKind==="points")return false;
  return test.direction ? test.direction==="lower" : ["s","min","h"].includes(test.unit);
}
function catalogCategories(data) {
  return [...testCategories,...(data.extraTestCategories??[])];
}
function categoryFor(data,test) {
  return data.testCategories?.[test.id] ?? (Object.hasOwn(fitNorms,test.id) ? "Klug & Fit" : standardTests.some(t=>t.id===test.id) ? "Leichtathletik" : "Sonstiges");
}
function groupedTests(data,tests) {
  return catalogCategories(data).map(category=>[category,tests.filter(t=>categoryFor(data,t)===category)]).filter(([,items])=>items.length);
}
function categorySelector(id,value) {
  const select=$(id);
  select.replaceChildren(...catalogCategories(state).map(c=>new Option(c,c)));
  select.value=value;
}
const unitGroups=[
  {name:"Distanz",units:[["cm","Zentimeter",0.01],["m","Meter",1],["km","Kilometer",1000]]},
  {name:"Zeit",units:[["s","Sekunden",1],["min","Minuten",60],["h","Stunden",3600]]},
  {name:"Anzahl",units:[["Punkte","Punkte"],["Wiederholungen","Wiederholungen"]]},
  {name:"Beurteilung",units:[["Bestanden / nicht bestanden","Bestanden / nicht bestanden"]]}
];
function shortUnit(symbol) {
  return symbol==="Punkte" ? "Pkt." : symbol==="Wiederholungen" ? "Wdh." : symbol;
}
function pointsText(value) {
  return value.toLocaleString("de-AT",{maximumFractionDigits:20});
}
function pointStepMatches(value,min,step) {
  const count=(value-min)/step;
  return Number.isFinite(count) && Math.abs(count-Math.round(count))<=1e-8;
}
function validPointRange(range) {
  return !!range && Number.isFinite(range.min) && Number.isFinite(range.max) &&
    Number.isFinite(range.max-range.min) && range.max>range.min &&
    (range.step===undefined || (Number.isFinite(range.step) && range.step>0 &&
      Math.round((range.max-range.min)/range.step)>=1 && pointStepMatches(range.max,range.min,range.step)));
}
function validPointValue(test,value) {
  const {min,max,step}=test.points;
  return Number.isFinite(value) && value>=min && value<=max &&
    (step===undefined || pointStepMatches(value,min,step));
}
function pointRangeText(test) {
  const {min,max,step}=test.points;
  return pointsText(min)+" bis "+pointsText(max)+" Pkt."+(step===undefined?"":" · Schrittweite "+pointsText(step));
}
function pointSettingsFields(parent,range={min:0,max:10}) {
  const fields={};
  for(const [key,label] of [["min","Mindestpunktzahl"],["max","Höchstpunktzahl"],["step","Schrittweite (optional)"]]){
    const input=node("input");input.type="number";input.step="any";input.inputMode="decimal";
    input.value=range[key]??"";
    const field=node("label",label);field.append(input);parent.append(field);fields[key]=input;
  }
  return {
    show(visible){
      for(const [key,input] of Object.entries(fields)){
        input.parentElement.hidden=!visible;input.disabled=!visible;input.required=visible&&key!=="step";
      }
    },
    read(){
      return {min:fields.min.value===""?NaN:Number(fields.min.value),max:fields.max.value===""?NaN:Number(fields.max.value),
        ...(fields.step.value===""?{}:{step:Number(fields.step.value)})};
    },
    oninput(fn){for(const input of Object.values(fields))input.oninput=fn;}
  };
}
function prepareUnitPicker() {
  const picker=$("testUnit");
  const own=$("ownUnit");
  $("quickPointFields")?.remove();
  const pointHost=node("div");pointHost.id="quickPointFields";
  $("ownUnitLabel").after(pointHost);
  const pointFields=pointSettingsFields(pointHost);
  picker.replaceChildren(new Option("Einheit auswählen …",""));
  for (const group of unitGroups) {
    const options=node("optgroup");
    options.label=group.name;
    for (const [symbol,name] of group.units) {
      const short=shortUnit(symbol);
      options.append(new Option(short===name ? name : name+" ("+short+")",symbol==="Punkte"?"points":symbol));
    }
    if (group.name==="Zeit") options.append(new Option("Minuten:Sekunden (mm:ss)","mm:ss"));
    picker.append(options);
  }
  picker.append(new Option("Eigene Einheit …","custom"));
  picker.value="";
  own.value="";
  own.setCustomValidity("");
  own.oninput=()=>own.setCustomValidity("");
  picker.onchange=()=>{
    const custom=picker.value==="custom";
    $("ownUnitLabel").hidden=!custom;
    own.disabled=!custom;
    own.required=custom;
    pointHost.hidden=picker.value!=="points";pointFields.show(picker.value==="points");
    if (custom) own.focus();
  };
  picker.onchange();
  return pointFields;
}
function clockTime(seconds) {
  const ms=Math.round(seconds*1000);
  const part=(ms%60000/1000).toFixed(3).padStart(6,"0").replace(/0+$/,"").replace(/\.$/,"").replace(".",",");
  return Math.floor(ms/60000)+":"+part;
}
function displayUnit(test) {
  return test.timeFormat==="mm:ss" ? "mm:ss" : shortUnit(test.unit);
}
function defaultTestEntry(test) {
  return test.inputUnit??(test.timeFormat==="mm:ss"?"mm:ss":"direct");
}
function defaultTestUnit(test) {
  const entry=defaultTestEntry(test);
  return entry==="direct"?shortUnit(test.unit):entry==="laps"?"Runden":entry;
}
function formatTestValue(test,value) {
  if (test.timeFormat==="mm:ss") return clockTime(value);
  if (test.resultKind==="points")return pointsText(value)+" / "+pointsText(test.points.max)+" Pkt.";
  if (test.resultKind==="pass") return value===1 ? "Bestanden" : "Nicht bestanden";
  return value.toLocaleString("de-AT",{maximumFractionDigits:20})+" "+shortUnit(test.unit);
}
const resultEntryModes=new Map();
const pendingResultWrites=new Set();
function lapFactor(data,id) {
  return Object.hasOwn(data.lapFactors ?? {},id) ? data.lapFactors[id] : (id==="run8" ? 160 : id==="kfLauf" ? 60 : null);
}
function testEntryOptions(data,test) {
  const options=[{id:"direct",label:unitGroups.flatMap(group=>group.units).find(([symbol])=>symbol===test.unit)?.[1] ?? test.unit,factor:1}];
  if(test.resultKind==="pass"||test.resultKind==="points")return options;
  const family=unitGroups.find(g=>g.units.some(([symbol,,scale])=>symbol===test.unit && scale));
  if(family){
    const base=family.units.find(([symbol])=>symbol===test.unit)[2];
    for(const [symbol,name,scale] of family.units)if(symbol!==test.unit)options.push({id:symbol,label:name,factor:scale/base});
    if(family.name==="Zeit")options.push({id:"mm:ss",label:"Minuten:Sekunden (mm:ss)",factor:1/base});
  }
  const lap=lapFactor(data,test.id);
  if(lap)options.push({id:"laps",label:"Runden (1 Runde = "+lap+" "+test.unit+")",factor:lap});
  return options;
}
function testHasResults(data,id) {
  return data.sessions.some(s=>Object.keys(s.results?.[id]??{}).length>0);
}
function testIsReferenced(data,id) {
  return data.sessions.some(s=>Object.hasOwn(s.results??{},id));
}
function saveCatalogTest(data,id,draft) {
  const original=testCatalog(data).find(t=>t.id===id);
  if(id&&!original)throw Error("Der Test wurde inzwischen entfernt.");
  const custom=data.customTests?.find(t=>t.id===id);
  const norms=original&&testNormKey(original);
  const fixed=original&&(!custom||testIsReferenced(data,id)||norms);
  const legacyPoints=custom && original.unit==="Punkte" && !original.resultKind && !norms &&
    draft.unit==="Punkte" && draft.resultKind==="points" && !draft.timeFormat;
  if(fixed&&!legacyPoints&&(draft.unit!==original.unit||draft.resultKind!==original.resultKind||draft.timeFormat!==original.timeFormat))throw Error("Die Speichereinheit und Ergebnisart sind für diesen Test festgelegt.");
  if(norms&&(draft.direction!==(lowerTestValue(original)?"lower":"higher")))throw Error("Die Bewertungsrichtung ist durch die Normwerte festgelegt.");
  if(draft.resultKind==="points"){
    if(!validPointRange(draft.points))throw Error("Bitte einen gültigen Punktebereich und eine positive, zum Bereich passende Schrittweite eingeben.");
    if(data.sessions.some(s=>Object.values(s.results?.[id]??{}).some(v=>!validPointValue(draft,v))))
      throw Error("Der neue Punktebereich oder die Schrittweite passt nicht zu bereits gespeicherten Ergebnissen.");
    draft={...draft,unit:"Punkte",direction:"higher",inputUnit:"direct",inputUnits:["direct"],lap:null};
  }
  const key=id??crypto.randomUUID();
  const definition={id:key,name:draft.name,unit:draft.unit,...(draft.resultKind?{resultKind:draft.resultKind}:{}),...(draft.timeFormat?{timeFormat:draft.timeFormat}:{}),...(draft.resultKind==="points"?{points:{...draft.points}}:{})};
  if(!id)(data.customTests??=[]).push(definition);
  else if(custom&&!fixed)data.customTests[data.customTests.indexOf(custom)]={...definition,...(custom.deleted?{deleted:true}:{})};
  if(custom && draft.resultKind==="points" && fixed){custom.resultKind="points";custom.points={...draft.points};}
  const profiles=(data.testProfiles??={});
  profiles[key]={...profiles[key],name:draft.name,direction:draft.direction,inputUnit:draft.inputUnit,inputUnits:draft.inputUnits};
  (data.testCategories??={})[key]=draft.category;
  (data.lapFactors??={})[key]=draft.lap;
  return key;
}
function validateTests(data) {
  if (data.customTests!==undefined && !Array.isArray(data.customTests)) throw Error("Ungültige Testliste.");
  const isRecord=v=>v&&typeof v==="object"&&!Array.isArray(v);
  if(data.extraTestCategories!==undefined&&(!Array.isArray(data.extraTestCategories)||data.extraTestCategories.some(c=>!validText(c))||
      new Set(catalogCategories(data).map(c=>c.toLocaleLowerCase("de-AT"))).size!==catalogCategories(data).length))throw Error("Ungültige Testkategorien.");
  const original=[...standardTests,...(data.customTests??[])];
  const profiles=data.testProfiles;
  if(profiles!==undefined&&(!isRecord(profiles)||Object.entries(profiles).some(([id,p])=>{
    const test=original.find(t=>t?.id===id);
    if(!test||!isRecord(p)||p.name!==undefined&&!validText(p.name)||p.direction!==undefined&&!["higher","lower"].includes(p.direction)||
      p.archived!==undefined&&typeof p.archived!=="boolean")return true;
    if(test.resultKind==="points" && (p.direction==="lower" || p.normId!==undefined))return true;
    const normId=p.normId??fitNormId(id);
    if(p.normId!==undefined&&(standardTests.some(base=>base.id===id)||!Object.hasOwn(fitNorms,p.normId)||!standardTests.some(base=>base.id===p.normId&&base.unit===test.unit)||test.resultKind==="pass"))return true;
    if(Object.hasOwn(fitNorms,normId)&&p.direction!==undefined&&p.direction!==(lowerTestValue(test)?"lower":"higher"))return true;
    const units=testEntryOptions(data,test).map(o=>o.id);
    return p.inputUnits!==undefined&&(!Array.isArray(p.inputUnits)||p.inputUnits.some(u=>!units.includes(u))||!p.inputUnits.includes("direct"))||
      p.inputUnit!==undefined&&(!units.includes(p.inputUnit)||p.inputUnits&&!p.inputUnits.includes(p.inputUnit));
  })))throw Error("Ungültige Testeinstellungen.");
  const ids=new Set();
  for (const test of original) {
    if (!test || !validId(test.id) || ids.has(test.id) || !validText(test.name) || !validText(test.unit)) throw Error("Ungültiger Sporttest.");
    if(test.resultKind==="points" && (test.unit!=="Punkte" || test.timeFormat || !validPointRange(test.points)))throw Error("Ungültiger Punktebereich.");
    ids.add(test.id);
  }
  if (data.lapFactors!==undefined && (!data.lapFactors || typeof data.lapFactors!=="object" || Array.isArray(data.lapFactors) || Object.entries(data.lapFactors).some(([id,v])=>!ids.has(id) || (v!==null && !(Number.isFinite(v) && v>0))))) throw Error("Ungültige Rundeneinstellungen.");
  const categories=data.testCategories;
  if (categories!==undefined && (!categories || typeof categories!=="object" || Array.isArray(categories) || Object.entries(categories).some(([id,c])=>!ids.has(id) || !catalogCategories(data).includes(c)))) throw Error("Ungültige Testkategorie.");
  return ids;
}
function validateResults(session,testIds,pointTests=new Map()) {
  if (session.results===undefined) return;
  const isMap=value=>value && typeof value==="object" && !Array.isArray(value);
  if (!isMap(session.results)) throw Error("Ungültige Leistungsliste.");
  const pupils=new Set(session.pupils.map(p=>p[0]));
  for (const [id,values] of Object.entries(session.results)) {
    if (!testIds.has(id) || !isMap(values) || !Object.entries(values).every(([pid,v])=>pupils.has(pid) && (pointTests.has(id)?validPointValue(pointTests.get(id),v):Number.isFinite(v) && v>=0))) throw Error("Ungültiger Messwert.");
  }
}
function editableTestSession(data,id) {
  const session=data.sessions.find(s=>s.id===id);
  if (!session || session.cancelled) throw Error("Einheit nicht mehr verfügbar.");
  return session;
}
function participationRestriction(entry) {
  if (entry?.absent) return "Abwesend";
  if (entry?.inactive) return "Nicht aktiv";
  return "";
}
function openTestEditor(sessionId) {
  $("testName").value=""; const pointFields=prepareUnitPicker(); $("testError").textContent="";
  categorySelector("newTestCategory","Sonstiges");
  $("customTest").showModal();
  $("testForm").onsubmit=async e=>{
    e.preventDefault();
    const save=$("saveTest");
    if (save.disabled) return;
    const selection=$("testUnit").value;
    const unit=selection==="custom" ? $("ownUnit").value.trim() : selection==="points"?"Punkte":selection;
    if (!unit) {
      if (selection==="custom") {
        $("ownUnit").setCustomValidity("Bitte eine Einheit eingeben.");
        $("ownUnit").reportValidity();
      }
      return;
    }
    save.disabled=true;
    const test={id:crypto.randomUUID(),name:$("testName").value.trim(),unit};
    if (selection==="points"){test.resultKind="points";test.points=pointFields.read();}
    if (selection==="mm:ss") {test.unit="s";test.timeFormat="mm:ss";}
    if (selection==="Bestanden / nicht bestanden") test.resultKind="pass";
    try {
      await commit(data=>{
        if(test.resultKind==="points" && !validPointRange(test.points))throw Error("Bitte Punktebereich und Schrittweite prüfen.");
        if (testCatalog(data).some(t=>!t.deleted && collator.compare(t.name.toLowerCase(),test.name.toLowerCase())===0 && t.unit===test.unit && t.timeFormat===test.timeFormat)) throw Error("Dieser Test mit derselben Einheit ist bereits vorhanden.");
        (data.testCategories ??={})[test.id]=$("newTestCategory").value;
        (data.customTests ??=[]).push(test);
        if (sessionId) (editableTestSession(data,sessionId).results ??={})[test.id]={};
      });
      $("customTest").close();
    } catch (err) { $("testError").textContent=err.message; }
    finally { save.disabled=false; }
  };
}
function performanceColumn(session,current,editable) {
  const pass=current.resultKind==="pass",points=current.resultKind==="points";
  const options=testEntryOptions(state,current).filter(o=>!current.inputUnits||current.inputUnits.includes(o.id));
  const key=JSON.stringify([session.id,current.id]);
  const defaultUnit=defaultTestEntry(current);
  const choice=options.find(o=>o.id===resultEntryModes.get(key))||options.find(o=>o.id===defaultUnit)||options[0];
  const clock=choice.id==="mm:ss";
  const pattern=clock ? /^\d+:[0-5]\d(?:[.,]\d{1,3})?$/ : points ? /^-?\d+(?:[.,]\d+)?$/ : /^\d+(?:[.,]\d+)?$/;
  const converted=choice.id!=="direct";
  const factor=choice.factor;
  const entryUnit=points ? "/ "+pointsText(current.points.max)+" Pkt." : pass ? "" : choice.id==="laps" ? "Runden" : converted ? choice.id : shortUnit(current.unit);
  const priorBest=new Map();
  if (!pass) for (const other of state.sessions) {
    if (other.id===session.id || other.cancelled || other.date>session.date) continue;
    for (const [pid,value] of Object.entries(other.results?.[current.id] ?? {})) {
      const previous=priorBest.get(pid);
      priorBest.set(pid,previous ? bestMark(current,[previous,{value}]) : {value});
    }
  }
  const header=node("th",undefined,"resultTestHead");
  header.scope="col";
  const title=node("strong",current.name);
  title.title=current.name;
  header.append(title);
  if (options.length>1) {
    const mode=node("select");
    mode.setAttribute("aria-label","Eingabeeinheit · "+current.name);
    mode.replaceChildren(...options.map(o=>new Option(o===choice ? entryUnit : o.label,o.id)));
    mode.value=choice.id;
    mode.title=choice.label;
    mode.onchange=()=>run(async()=>{
      const nextMode=mode.value;
      await Promise.all(pendingResultWrites);
      if (selected!==session.id || !performanceOpen) return;
      const invalid = $("resultList").querySelector(":invalid");
      if (invalid) {
        mode.value=choice.id;
        invalid.focus();
        invalid.reportValidity();
        return;
      }
      resultEntryModes.set(key,nextMode);
      render();
    });
    header.append(mode);
  } else header.append(node("span",entryUnit,"resultColumnUnit"));
  const progress=node("small",undefined,"resultColumnProgress");
  const showProgress=values=>{
    progress.textContent=editable.filter(([pid])=>values?.[pid]!==undefined).length+"/"+editable.length+" erfasst";
  };
  showProgress(session.results[current.id]);
  header.append(progress);
  const fields=[];
  function cell(pid,last,first,restriction) {
    if (restriction) return node("td","—","restrictedMark");
    const field=node(pass ? "select" : "input");
    if (pass) {
      field.replaceChildren(new Option("Noch offen",""),new Option("Bestanden","1"),new Option("Nicht bestanden","0"));
    }
    if (clock) field.placeholder="0:00";
    field.inputMode=clock || (points && current.points.min<0) ? "text" : "decimal"; field.enterKeyHint="next";
    const values=session.results[current.id];
    let previousValue=values[pid];
    field.value=previousValue===undefined ? "" : clock ? clockTime(previousValue/factor) : String(converted ? Number((previousValue/factor).toPrecision(12)) : previousValue).replace(".",",");
    const unit=node("span");
    const showUnit=value=>{unit.textContent=converted && value!==undefined ? value.toLocaleString("de-AT",{maximumFractionDigits:12})+" "+shortUnit(current.unit) : "";};
    const badge=node("strong","PB","entryPB");
    badge.title="Persönliche Bestleistung bis zu diesem Testtag";
    badge.setAttribute("aria-label",badge.title);
    const resultInfo=node("div",undefined,"resultInfo");
    resultInfo.append(unit);
    const previousBest=priorBest.get(pid);
    const rating=node("small",undefined,"fitRating");
    const updateResult=value=>{
      showUnit(value);
      badge.hidden=pass || value===undefined || (!!previousBest && bestMark(current,[previousBest,{value}]).value!==value);
      rating.textContent=fitRating(state,current,session,pid,value);
      rating.className="fitRating "+fitClass(rating.textContent);
    };
    updateResult(previousValue);
    resultInfo.append(rating);
    const input=node("td",undefined,points?"resultInput pointResult":"resultInput");
    field.setAttribute("aria-label",last+" "+first+" · "+current.name+(points?" · "+pointRangeText(current):""));
    const control=node("div",undefined,"resultField");
    const meta=node("span",undefined,"resultFieldMeta");
    const fieldUnit=node("span",entryUnit,"resultFieldUnit");
    if (entryUnit) fieldUnit.title=entryUnit;
    meta.append(fieldUnit,badge);
    control.append(field,meta);
    input.append(control,resultInfo);
    if (previousBest) input.append(node("small","PB zuvor "+formatTestValue(current,previousBest.value),"mobileOnly priorMark"));
    fields.push(field);
    let pending=Promise.resolve();
    function saveValue(reportError) {
      field.setCustomValidity("");
      const raw=field.value.trim();
      const normalized=raw.replace(",",".");
      const [minutes,seconds]=normalized.split(":");
      const entered=clock ? Number(minutes)*60+Number(seconds) : Number(normalized);
      const value=raw ? (converted ? Number((entered*factor).toPrecision(15)) : entered) : undefined;
      if (raw && (!pattern.test(raw) || !Number.isFinite(value) || (points && !validPointValue(current,value)))) {
        updateResult(undefined);
        field.setCustomValidity(points ? "Bitte Punkte im Bereich "+pointRangeText(current)+" eingeben." : clock ? "Zeit als Minuten:Sekunden eingeben, z. B. 2:05." : "Bitte einen positiven Zahlenwert oder 0 eingeben.");
        if (reportError) field.reportValidity();
        $("resultStatus").textContent="Eingabe noch nicht gespeichert."; return;
      }
      updateResult(value);
      if (value !== previousValue) $("resultStatus").textContent="Wird gespeichert …";
      pending=pending.then(async()=>{
        if (value===previousValue) return;
        const saved=await transaction(data=>{
          const record=editableTestSession(data,session.id);
          if (participationRestriction(record.entries[pid])) throw Error("Für diese Person ist die Leistungseingabe gesperrt.");
          const target=record.results?.[current.id];
          if (!target || target[pid]!==previousValue) throw Error("Messwert wurde inzwischen geändert. Bitte die Einheit erneut öffnen.");
          if (value===undefined) delete target[pid]; else target[pid]=value;
        });
        state=saved; previousValue=value; changes?.postMessage("changed");
        if (screenName==="today") renderDashboard();
        if (selected===session.id && performanceOpen) {
          showProgress(saved.sessions.find(record=>record.id===session.id)?.results?.[current.id]);
          if (!document.querySelector("#resultList :invalid")) $("resultStatus").textContent="Lokal gespeichert";
        }
      }).catch(err=>{
        field.setCustomValidity(err.message);
        $("resultStatus").textContent="Messwert nicht gespeichert. "+err.message;
        $("appError").textContent=err.message;
      });
      const write=pending;
      pendingResultWrites.add(write);
      write.finally(()=>pendingResultWrites.delete(write));
      return write;
    }
    field.oninput=()=>saveValue(false);
    field.onchange=()=>saveValue(true);
    function advance() {
      if (!field.validity.valid) {field.reportValidity();return;}
      const next=fields[fields.indexOf(field)+1];
      if (next) { next.focus(); next.select?.(); } else field.blur();
    }
    field.onkeydown=e=>{
      if (e.key!=="Enter") return;
      e.preventDefault();
      advance();
    };
    field.onfocus=()=>mobileUI.setAdvance(advance);
    return input;
  }
  return {header,cell};
}

function removePerformanceTest(session,current) {
  const remove=node("button","×","removeTest");
  remove.title=current.name+" aus dieser Einheit entfernen";
  remove.setAttribute("aria-label",remove.title);
  remove.onclick=()=>run(async()=>{
    await Promise.all(pendingResultWrites);
    const latest=editableTestSession(await transaction(),session.id);
    const before=latest.results?.[current.id];
    if (!before) { await refresh(); return; }
    const count=Object.keys(before).length;
    const affected=count===1 ? "Ein Messwert wird gelöscht." : count+" Messwerte werden gelöscht.";
    if (count && !window.confirm("„"+current.name+"“ aus dieser Einheit entfernen? "+affected)) return;
    await commit(data=>{
      const results=editableTestSession(data,session.id).results;
      if (JSON.stringify(results?.[current.id])!==JSON.stringify(before)) throw Error("Der Test wurde inzwischen geändert. Bitte erneut prüfen.");
      delete results[current.id];
    });
    $("resultStatus").textContent=current.name+" aus der Einheit entfernt.";
  });
  return remove;
}

function renderPerformances(session) {
  const catalog=testCatalog(state);
  const byId=new Map(catalog.map(test=>[test.id,test]));
  const started=Object.keys(session.results ?? {}).map(id=>byId.get(id)).filter(Boolean);
  const chooser=$("addTest");
  chooser.replaceChildren(appIcon("plus"),node("span","Test hinzufügen"));
  chooser.onclick=()=>{
    if (localPopover?.anchor===chooser) {closeLocalPopover();return;}
    const picker=$("testPicker");
    function option(label,id) {
      const button=node("button",label,"testPickerOption");
      button.type="button";
      button.onclick=()=>run(async()=>{
        closeLocalPopover();
        await Promise.all(pendingResultWrites);
        if (selected!==session.id || !performanceOpen) return;
        if (id==="custom") {openTestEditor(session.id);return;}
        await commit(data=>{
          const record=editableTestSession(data,session.id);
          if (!testCatalog(data).some(t=>t.id===id && !t.deleted)) throw Error("Test nicht mehr verfügbar.");
          (record.results ??={})[id] ??={};
        });
      });
      return button;
    }
    const sections=groupedTests(state,catalog.filter(t=>!t.deleted && !started.includes(t))).map(([category,items])=>{
      const section=node("section");
      section.append(node("h3",category),...items.map(t=>option(t.name+" ("+defaultTestUnit(t)+")",t.id)));
      return section;
    });
    picker.replaceChildren(...sections,option("Eigenen Test anlegen …","custom"));
    showLocalPopover(picker,chooser);
    picker.scrollTop=0;
  };
  const chips=$("startedTests");
  chips.replaceChildren(...started.map(test=>{
    const chip=node("div",undefined,"resultChip");
    chip.append(node("span",test.name),removePerformanceTest(session,test));
    return chip;
  }));
  const list=$("resultList"), scrollLeft=list.scrollLeft;
  list.replaceChildren();
  $("resultStatus").textContent="";
  if (!started.length) { mobileUI.results(session,started); return; }
  const pupils=[...session.pupils].sort(sortPupils);
  const editable=pupils.filter(([pid])=>!participationRestriction(session.entries[pid]));
  const columns=started.map(test=>performanceColumn(session,test,editable));
  const table=node("table",undefined,"performanceMatrix");
  table.setAttribute("aria-label","Leistungserfassung");
  table.style.setProperty("--test-columns",columns.length);
  const sizes=node("colgroup");
  sizes.append(node("col",undefined,"resultNameColumn"),...columns.map(()=>node("col",undefined,"resultValueColumn")));
  const head=table.createTHead().insertRow();
  const personHeader=node("th","SchülerInnen","resultSticky");
  personHeader.scope="col";
  head.append(personHeader,...columns.map(column=>column.header));
  let body, previous;
  for (const [pid,cls,last,first] of pupils) {
    if (previous!==cls) {
      body=table.createTBody();
      const group=node("th",cls||"Ohne Klasse","resultSticky");
      group.scope="rowgroup";
      const classRow=body.insertRow();
      classRow.className="resultClass classBand";
      classRow.dataset.pastel=classColor(cls);
      classRow.append(group);
      const spacer=node("td");
      spacer.colSpan=columns.length;
      classRow.append(spacer);
    }
    previous=cls;
    const restriction=participationRestriction(session.entries[pid]);
    const row=body.insertRow();
    if (restriction) row.dataset.restricted="true";
    const name=node("th",last+" "+first,"resultSticky");
    name.scope="row";
    if (restriction) name.append(node("small",restriction));
    row.append(name,...columns.map(column=>column.cell(pid,last,first,restriction)));
  }
  table.prepend(sizes);
  list.append(table);
  list.scrollLeft=scrollLeft;
  mobileUI.results(session,started,table);
}
