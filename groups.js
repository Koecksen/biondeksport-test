"use strict";
function setupGroupPromotion() {
  const dialog=$("promoteDialog");
  $("promoteGroup").onclick=()=>{
    const source=state.groups.find(g=>g.id===currentGroupId);
    if (!source) return;
    const year=source.schoolYear+1;
    const fields=new Map();
    const classes=[...new Set(source.pupils.map(p=>p[1]))].sort(collator.compare);
    $("promotionTitle").textContent="Übernahme ins Schuljahr "+year+"/"+String(year+1).slice(-2);
    $("promotionClasses").replaceChildren();
    $("promotionError").textContent="";
    const name=$("promotionName");
    function suggestedName() {
      return source.name.replace(/[\p{L}\p{N}]+/gu,word=>fields.get(word)?.value.trim() || word);
    }
    let suggestion;
    for (const cls of classes) {
      const label=node("label",(cls||"Ohne Klasse")+" → neue Klasse");
      const field=node("input");
      field.required=!!cls; field.maxLength=100;
      field.value=cls.replace(/^\d{1,2}(?!\d)/,grade=>String(Number(grade)+1));
      fields.set(cls,field);
      field.oninput=()=>{
        const next=suggestedName();
        if (name.value===suggestion) name.value=next;
        suggestion=next;
      };
      label.append(field); $("promotionClasses").append(label);
    }
    suggestion=suggestedName(); name.value=suggestion;
    $("promotionForm").onsubmit=e=>{
      e.preventDefault();
      run(async()=>{
        const id=crypto.randomUUID();
        const group={
          id,schoolYear:year,previousGroupId:source.id,name:name.value.trim(),color:groupColor(source),
          pupils:source.pupils.map(([pid,cls,last,first])=>[pid,fields.get(cls).value.trim(),last,first]).sort(sortPupils)
        };
        await commit(data=>{
          if (JSON.stringify(data.groups.find(g=>g.id===source.id))!==JSON.stringify(source)) throw Error("Die Ausgangsgruppe wurde geändert. Bitte erneut öffnen.");
          if (data.groups.some(g=>g.schoolYear===year && g.previousGroupId===source.id)) throw Error("Diese Gruppe wurde bereits ins nächste Schuljahr übernommen.");
          data.groups.push(group);
        });
        selectedYear=year; currentGroupId=id; selected=null; selectedClasses.clear(); $("planDate").value="";
        dialog.close(); render();
      });
    };
    dialog.showModal();
  };
}

// A missing imported value never clears an existing profile field.
function applyRosterProfileChanges(data,changes) {
  for(const {id,values,expected} of changes){
    const current=data.fitPeople?.[id]??{};
    for(const key of ["sex","birth"]){
      if(values[key] && current[key]!==expected[key] && current[key]!==values[key])
        throw Error("Ein Schülerprofil wurde inzwischen geändert. Bitte Gruppeneditor erneut öffnen.");
    }
    const profile={...current};
    if(values.sex)profile.sex=values.sex;
    if(values.birth)profile.birth=values.birth;
    (data.fitPeople??={})[id]=profile;
  }
}
function setupGroups() {
  setupPeople();
  setupGroupPromotion();
  let original, generation = 0;
  const editor = $("groupEditor");
  const rows = $("editRows"), preview=$("rosterImportPreview");
  const importedProfiles=new WeakMap();
  function clearPreview(){preview.replaceChildren();preview.hidden=true;}
  function setImportedProfile(row,values){
    const old=importedProfiles.get(row)??{};
    const next={...old,...(values.sex?{sex:values.sex}:{}),...(values.birth?{birth:values.birth}:{})};
    importedProfiles.set(row,next);
    row.querySelector(".importedProfile")?.remove();
    const notes=[next.sex==="M"?"männlich":next.sex==="W"?"weiblich":"Geschlecht offen",next.birth?prettyDate(next.birth):"Geburtsdatum offen"];
    row.append(node("small",notes.join(" · "),"importedProfile"));
  }
  const normalizeName=value=>value.trim().normalize("NFC").replace(/\s+/g," ").toLocaleLowerCase("de-AT");
  function addRow([id,cls,last,first],checkNames=false) {
    const row = node("div",undefined,"editRow");
    row.dataset.id = id;
    for (const [label,value] of [["Nachname",last],["Vorname",first],["Klasse",cls]]) {
      const field = node("label",label);
      const input = node("input");
      input.value = value; input.required = label!=="Klasse"; input.maxLength = 100;
      field.append(input); row.append(field);
    }
    const remove = node("button","Entfernen");
    remove.type = "button"; remove.onclick = () => row.remove();
    row.append(remove); rows.append(row);
    if (checkNames) {
      const [surname,given]=row.querySelectorAll("input");
      const label=node("label","Gleicher Name im Schülerstamm","matchChoice");
      const choice=node("select"); label.append(choice); row.append(label);
      function check() {
        const matches=state.people.filter(([,l,f])=>normalizeName(l)===normalizeName(surname.value) && normalizeName(f)===normalizeName(given.value));
        row.dataset.id=id; label.hidden=!matches.length; choice.required=!!matches.length;
        choice.replaceChildren(new Option("Person auswählen …",""));
        for (const [pid,l,f] of matches) {
          const groups=state.groups.filter(g=>g.pupils.some(p=>p[0]===pid)).sort((a,b)=>b.schoolYear-a.schoolYear);
          const g=groups[0];
          const context=g ? g.pupils.find(p=>p[0]===pid)[1]+" · "+g.name+" · "+g.schoolYear+"/"+String(g.schoolYear+1).slice(-2) : "ohne aktuelle Gruppe";
          const profile=state.fitPeople?.[pid];
          const birth=profile?.birth?" · "+prettyDate(profile.birth):"";
          choice.add(new Option(l+" "+f+" · "+context+birth+" · "+pid.slice(-6),pid));
        }
        choice.add(new Option("Neue Person mit diesem Namen anlegen",id));
        choice.value=matches.length ? "" : id;
      }
      surname.oninput=given.oninput=check;
      choice.onchange=()=>{row.dataset.id=choice.value || id;};
      check();
    }
    return row;
  }
  function roster() {
    return [...rows.children].map(row => {
      const [last,first,cls] = [...row.querySelectorAll("input")].map(input=>input.value.trim());
      return [row.dataset.id,cls,last,first];
    });
  }
  function open(group) {
    generation++;
    original = group ? structuredClone(group) : null;
    $("editorHeading").textContent = group ? "Gruppe bearbeiten" : "Neue Unterrichtsgruppe · "+selectedYear+"/"+String(selectedYear+1).slice(-2);
    $("groupName").value = group?.name ?? "";
    $("listFile").value = ""; $("importInfo").textContent = ""; $("groupError").textContent = "";
    $("saveGroup").disabled = false;
    clearPreview();
    rows.replaceChildren();
    [...(group?.pupils ?? [])].sort(sortPupils).forEach(pupil=>addRow(pupil));
    editor.showModal();
  }
  $("editGroup").onclick = () => open(state.groups.find(g=>g.id===currentGroupId));
  $("deleteGroup").onclick=()=>run(async()=>{
    const group=state.groups.find(g=>g.id===currentGroupId);
    if (!group) return;
    const sessions=state.sessions.filter(s=>s.groupId===group.id);
    const label="„"+group.name+"“ ("+group.schoolYear+"/"+String(group.schoolYear+1).slice(-2)+")";
    if (!window.confirm("Möchtest du die Sportgruppe "+label+" löschen?")) return;
    let results=0;
    for (const session of sessions) {
      for (const values of Object.values(session.results ?? {})) results+=Object.keys(values).length;
    }
    const scope="Schülerliste ("+group.pupils.length+" Personen), Wochenplan, erfasste Einheiten ("+sessions.length+") samt Anwesenheit und Stundeninhalt sowie Messwerte ("+results+").";
    if (!window.confirm(label+" endgültig löschen?\n\nGelöscht werden: "+scope+"\n\nAndere Schuljahre bleiben erhalten.")) return;
    await commit(data=>{
      const index=data.groups.findIndex(g=>g.id===group.id);
      const latest=data.sessions.filter(s=>s.groupId===group.id);
      if (JSON.stringify(data.groups[index])!==JSON.stringify(group) || JSON.stringify(latest)!==JSON.stringify(sessions)) throw Error("Die Gruppendaten wurden inzwischen geändert. Bitte erneut prüfen.");
      for (let i=index+1;i<data.groups.length;i++) data.groups[i].color ??=pastels[i%pastels.length];
      data.groups.splice(index,1);
      data.sessions=data.sessions.filter(s=>s.groupId!==group.id);
    });
  });
  $("addGroup").onclick = () => open(null);
  $("addPerson").onclick = () => addRow([crypto.randomUUID(),"","",""],true).querySelector("input").focus();
  function previewRoster(imported) {
    clearPreview();
    preview.hidden=false;
    const source=imported.rows;
    const columns=Array.from(new Set(source.flatMap(row=>Object.keys(row).map(Number)))).sort((a,b)=>a-b);
    const heading=node("label"), hasHeader=node("input");
    hasHeader.type="checkbox";hasHeader.checked=true;
    heading.className="rosterHeaderChoice";heading.append(hasHeader," Erste Zeile enthält Überschriften");
    const mapping=node("div",undefined,"rosterImportMapping");
    const tableWrap=node("div",undefined,"rosterImportTable"),table=node("table");
    tableWrap.tabIndex=0;tableWrap.setAttribute("aria-label","Vorschau der erkannten Schülerdaten");
    tableWrap.append(table);
    const message=node("p");message.setAttribute("role","status");
    const actions=node("div",undefined,"actions"),cancel=node("button","Abbrechen"),apply=node("button","In Gruppenliste übernehmen","primary");
    cancel.type=apply.type="button";actions.append(cancel,apply);
    const selects={};
    function remap(){
      mapping.replaceChildren();
      const detected=hasHeader.checked?detectRosterColumns(source[0]):{};
      for(const [key,label] of rosterImportFields){
        const field=node("label",label),select=node("select");
        select.add(new Option("Nicht zugeordnet","-1"));
        for(const col of columns){
          const sample=rosterCell(source[0][col]).slice(0,100);
          select.add(new Option("Spalte "+(col+1)+(sample?" · "+sample:""),String(col)));
        }
        select.value=String(detected[key]??-1);
        select.onchange=draw;
        field.append(select);mapping.append(field);selects[key]=select;
      }
      draw();
    }
    let entries=[];
    function draw(){
      const assigned=Object.fromEntries(rosterImportFields.map(([key])=>[key,Number(selects[key].value)]));
      const picked=Object.values(assigned).filter(i=>i>=0);
      entries=mapRosterRows(source.slice(hasHeader.checked?1:0),assigned,imported.date1904);
      table.replaceChildren();
      const header=node("thead"),head=node("tr");header.append(head);table.append(header);
      for(const [,label] of rosterImportFields)head.append(node("th",label));
      const body=node("tbody");table.append(body);
      for(const {values,issues} of entries){
        const tr=node("tr");
        for(const [key] of rosterImportFields){
          const value=values[key],formatted=key==="sex"?(value==="M"?"männlich":value==="W"?"weiblich":""):key==="birth"&&value?prettyDate(value):value;
          const td=node("td",formatted||issues[key]||"Fehlt");
          if(issues[key])td.className="rosterImportIssue";
          tr.append(td);
        }
        body.append(tr);
      }
      const duplicate=new Set(picked).size!==picked.length;
      const names=assigned.first>=0&&assigned.last>=0;
      const issues=entries.filter(entry=>Object.keys(entry.issues).length).length;
      apply.disabled=duplicate||!names||!entries.length;
      message.textContent=duplicate?"Jede Spalte nur einmal zuordnen.":!names?"Bitte Vorname und Nachname zuordnen.":entries.length+" Personen · "+issues+" mit fehlenden oder ungültigen Angaben. Fehlende Namen vor dem Speichern ergänzen. Klasse, Geschlecht und Geburtsdatum können offen bleiben.";
    }
    hasHeader.onchange=remap;
    cancel.onclick=()=>{clearPreview();$("saveGroup").disabled=false;$("importInfo").textContent="Import abgebrochen.";};
    apply.onclick=()=>{
      // Match only unambiguous rows in the current group, preserving identity.
      const used=new Set();
      let added=0,matched=0;
      for(const {values,issues} of entries){
        const candidates=[...rows.children].filter(row=>{
          const [last,first,cls]=[...row.querySelectorAll("input")].map(input=>input.value.trim());
          return values.last&&values.first&&normalizeName(last)===normalizeName(values.last)&&normalizeName(first)===normalizeName(values.first)&&
            (!values.cls||!cls||normalizeName(cls)===normalizeName(values.cls));
        }).filter(row=>!used.has(row));
        let row;
        if(candidates.length===1){
          row=candidates[0];matched++;
          const cls=row.querySelectorAll("input")[2];
          if(!cls.value&&values.cls)cls.value=values.cls;
        }else{
          row=addRow([crypto.randomUUID(),values.cls,values.last,values.first],true);added++;
        }
        used.add(row);
        setImportedProfile(row,values);
        if(issues.first||issues.last)row.querySelector("input").title="Fehlende oder ungültige Namen bitte ergänzen.";
      }
      clearPreview();
      $("saveGroup").disabled=false;
      $("importInfo").textContent=added+" ergänzt · "+matched+" vorhandene Zeilen aktualisiert. Bitte prüfen und Gruppe speichern.";
    };
    preview.append(heading,mapping,message,tableWrap,actions);
    remap();
  }
  $("listFile").onchange = async () => {
    const token = ++generation;
    const file = $("listFile").files[0];
    if (!file) {clearPreview();$("saveGroup").disabled=false;$("importInfo").textContent="";return;}
    clearPreview();
    $("saveGroup").disabled = true;
    $("importInfo").textContent = "Liste wird gelesen …"; $("groupError").textContent = "";
    try {
      const imported = await readRosterFile(file);
      if (token !== generation || !editor.open) return;
      $("importInfo").textContent="Importvorschau · Spaltenzuordnung prüfen";
      previewRoster(imported);
    } catch(err) {
      if (token===generation) { $("groupError").textContent = "Import fehlgeschlagen. "+err.message; $("importInfo").textContent = "";clearPreview(); }
    } finally {
      if (token===generation) { $("saveGroup").disabled = !preview.hidden; $("listFile").value = ""; }
    }
  };
  $("groupForm").onsubmit = e => {
    e.preventDefault();
    if ($("saveGroup").disabled) return;
    const group = {...original,schoolYear:original?.schoolYear ?? selectedYear,id:original?.id ?? crypto.randomUUID(),name:$("groupName").value.trim(),pupils:roster().sort(sortPupils)};
    if (new Set(group.pupils.map(p=>p[0])).size!==group.pupils.length) {
      $("groupError").textContent="Dieselbe Person ist zweimal ausgewählt. Entferne die doppelte Zeile oder wähle eine andere Person."; return;
    }
    const changes=[...rows.children].flatMap(row=>{
      const values=importedProfiles.get(row);
      if(!values || (!values.sex&&!values.birth))return [];
      const id=row.dataset.id,current=state.fitPeople?.[id]??{};
      return [{id,values,expected:{sex:current.sex,birth:current.birth}}];
    });
    const conflicts=changes.filter(({values,expected})=>["sex","birth"].some(key=>values[key]&&expected[key]&&values[key]!==expected[key]));
    if(conflicts.length && !confirm(conflicts.length+" vorhandene Schülerprofile haben abweichende Stammdaten. Mit den importierten Angaben aktualisieren?"))return;
    $("saveGroup").disabled = true;
    run(async () => {
      await commit(data => {
        const index = data.groups.findIndex(g=>g.id===group.id);
        if (original && JSON.stringify(data.groups[index]) !== JSON.stringify(original)) throw Error("Gruppe wurde inzwischen geändert. Bitte erneut öffnen.");
        if (original) {
          for (const [id,,last,first] of group.pupils) {
            const before=original.pupils.find(p=>p[0]===id);
            const person=data.people.find(p=>p[0]===id);
            if (person && before && (before[2]!==last || before[3]!==first)) {
              person[1]=last; person[2]=first;
            }
          }
        }
        if (original) data.groups[index] = group;
        else data.groups.push(group);
        applyRosterProfileChanges(data,changes);
      });
      currentGroupId = group.id; selected = null; render(); editor.close();
    }).finally(()=>{ $("saveGroup").disabled = false; });
  };
}

function groupResultsOverview(group) {
  if(!group)return document.createDocumentFragment();
  const section=node("details",undefined,"groupCard groupResults"), person=node("select"), filter=node("select"), output=node("div");
  section.append(node("summary","Gesamtübersicht Leistungstests"));
  const controls=node("div",undefined,"resultControls");
  for(const [title,field] of [["Person",person],["Tests",filter]]){
    const label=node("label",title);label.append(field);controls.append(label);
  }
  section.append(controls);
  section.append(output);
  let rows=[],roster=[],catalog=[],sortId="",nameOrder=1,classFirst=true;
  function display(){
    output.replaceChildren();
    const tests=catalog.filter(t=>!filter.value||filter.value===t.id||filter.value==="cat-"+categoryFor(state,t));
    const table=node("table"),header=node("tr"),meanRow=node("tr");
    if(!tests.some(t=>t.id===sortId))sortId="";
    const nameHead=node("th"),nameButton=node("button",sortId?"Name":nameOrder===1?"Name ↑":"Name ↓");
    const classHead=node("th"),classButton=node("button",classFirst&&!sortId?"Klasse ↑":"Klasse");
    classButton.onclick=()=>{classFirst=true;sortId="";nameOrder=1;display();};
    classHead.append(classButton);header.append(classHead);meanRow.append(node("th",""));
    nameButton.onclick=()=>{nameOrder=sortId||classFirst?1:-nameOrder;classFirst=false;sortId="";display();};
    nameHead.append(nameButton);header.prepend(nameHead);meanRow.prepend(node("th","Gruppenmittel"));
    const columns=tests.map(test=>{
      const byPerson=new Map();
      const direction=lowerTestValue(test)?-1:1;
      for(const row of rows){
        if(row[2].id!==test.id)continue;
        const id=row[1][0];
        if(!byPerson.has(id))byPerson.set(id,{best:row[3],attempts:[]});
        const entry=byPerson.get(id);
        entry.attempts.push(row);
        if(direction*(row[3]-entry.best)>0)entry.best=row[3];
      }
      const scores=Array.from(byPerson.values(),entry=>entry.best*direction);
      const mean=scores.reduce((a,b)=>a+b,0)/scores.length;
      const button=node("button",test.name+(sortId===test.id?" ↓":""));
      button.title=test.name+" · Nach Jahresbestleistung sortieren";button.onclick=()=>{sortId=test.id;display();};
      const th=node("th");th.append(button);header.append(th);
      meanRow.append(node("td",scores.length?(test.resultKind==="pass"?Math.round(mean*100)+" %":formatTestValue(test,Number((direction*mean).toFixed(2)))):"—"));
      return {test,byPerson,direction,mean,max:Math.max(...scores),min:Math.min(...scores)};
    });
    table.append(header,meanRow);
    const sort=columns.find(col=>col.test.id===sortId);
    const score=p=>sort.byPerson.has(p[0])?sort.direction*sort.byPerson.get(p[0]).best:-Infinity;
    const people=roster.filter(p=>!person.value||person.value===p[0]).sort((a,b)=>(sort?(score(b)-score(a)):0)||(classFirst?sortPupils(a,b):0)||(sort?1:nameOrder)*(collator.compare(a[2],b[2])||collator.compare(a[3],b[3])||collator.compare(a[1],b[1])));
    for(const p of people){
      const tr=node("tr");const identity=node("th",p[2]+" "+p[3]);identity.title=identity.textContent;tr.append(identity,node("td",p[1]));
      for(const {test,byPerson,direction,mean,max,min} of columns){
        const td=node("td"),entry=byPerson.get(p[0]);tr.append(td);
        if(!entry){td.textContent="—";continue;}
        const value=entry.best*direction,delta=value-mean;
        const relative=delta/(delta>0?max-mean:mean-min)||0;
        td.style.backgroundColor="hsl("+(52+(relative>0?75:52)*relative)+" 63% 86%)";td.style.color="#192820";
        const details=node("details"),title=node("summary",(value===max?"★ ":"")+formatTestValue(test,entry.best));
        title.title=(value===max?"Gruppenbestwert · ":"")+(Math.abs(delta)<1e-9?"Im Durchschnitt":delta>0?"Über dem Durchschnitt":"Unter dem Durchschnitt");
        if(testNormKey(test)==="kfLauf"){
          const best=entry.attempts.find(row=>row[3]===entry.best);
          const level=fitRating(state,test,{date:best[0]},p[0],entry.best);
          const badge=node("small",fitLevels.includes(level)?level:"Ohne Norm","fitBadge "+fitClass(level));
          badge.title=level;title.append(" ",badge);
        }
        details.append(title);
        for(const [date,,,v] of entry.attempts)details.append(node("div",prettyDate(date)+" · "+formatTestValue(test,v)+(v===entry.best?" ★":"")));
        td.append(details);
      }
      table.append(tr);
    }
    const scroller=node("div",undefined,"resultMatrix");
    scroller.tabIndex=0;
    scroller.setAttribute("role","region");
    scroller.setAttribute("aria-label","Jahresbestwerte");
    scroller.append(table);
    output.append(node("p","★ Gruppenbestwert · Grün über, Gelb am, Rot unter dem Gruppenmittel. Wert für alle Termine öffnen, Spaltentitel zum Sortieren anklicken.","groupResultsLegend"),scroller);
  }
  function load(){
    rows=[];
    const tests=testCatalog(state);
    const pupils=[...group.pupils];
    {
      for(const s of state.sessions.filter(s=>s.groupId===group.id&&!s.cancelled)){
        for(const p of s.pupils)for(const t of tests)if(Object.hasOwn(s.results?.[t.id]??{},p[0])){
          rows.push([s.date,p,t,s.results[t.id][p[0]]]);
          if(!pupils.some(member=>member[0]===p[0]))pupils.push(p);
        }
      }
    }
    roster=pupils.sort(sortPupils);catalog=tests;sortId="";nameOrder=1;
    rows.sort((a,b)=>b[0].localeCompare(a[0]));
    person.replaceChildren(new Option("Alle Personen",""),...pupils.map(p=>new Option(p[2]+" "+p[3],p[0])));
    filter.replaceChildren(new Option("Alle Tests",""));
    for(const [cat,items] of groupedTests(state,tests)){
      filter.add(new Option(cat,"cat-"+cat));
      for(const t of items)filter.add(new Option("　"+t.name,t.id));
    }
    filter.value="";
    display();
  }
  person.onchange=filter.onchange=display;
  section.ontoggle=()=>{if(section.open&&!person.options.length)load();};
  return section;
}
function classColor(cls) {
  const saved=state.classColors?.[cls];
  if (pastels.includes(saved)) return saved;
  const label=cls.trim().toUpperCase().replace(/^\d+\s*(?=\p{L})/u,"");
  const index=[...label].reduce((sum,letter)=>sum+letter.codePointAt(0)-65,0);
  return pastels[((index%pastels.length)+pastels.length)%pastels.length];
}
function groupColor(group) {
  return group.color ?? pastels[state.groups.findIndex(g=>g.id===group.id)%pastels.length];
}
function groupColorChooser(group) {
  const chooser=node("details",undefined,"colorChooser");
  const summary=node("summary");
  const color=groupColor(group);
  const swatch=node("span",undefined,"groupColorSwatch");
  swatch.dataset.pastel=color;
  swatch.setAttribute("aria-hidden","true");
  summary.append(swatch,node("span","Gruppenfarbe · "+color));
  chooser.append(summary);
  const options=node("div",undefined,"pastelOptions");
  for (const color of pastels) {
    const button=node("button",color);
    button.dataset.pastel=color;
    button.setAttribute("aria-pressed",String(groupColor(group)===color));
    button.onclick=()=>run(async()=>{
      await commit(data=>{
        const target=data.groups.find(g=>g.id===group.id);
        if (!target) throw Error("Diese Sportgruppe ist nicht mehr vorhanden.");
        target.color=color;
      });
      $("groupColorControl").querySelector("summary")?.focus({preventScroll:true});
    });
    options.append(button);
  }
  chooser.append(options);
  return chooser;
}
