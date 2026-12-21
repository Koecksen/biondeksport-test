"use strict";
// Keep identities even when a pupil no longer belongs to a current group.
function ensurePeople(data) {
  if (data.people===undefined) data.people=[];
  if (!Array.isArray(data.people)) throw Error("Ungültiger Schülerstamm.");
  const known=new Set();
  for (const person of data.people) {
    if (!Array.isArray(person) || person.length!==3 || !validId(person[0]) || known.has(person[0]) || !person.slice(1).every(validText)) throw Error("Ungültiger Schülerstamm.");
    known.add(person[0]);
  }
  function register(list) {
    for (const [id,,last,first] of list) {
      if (known.has(id)) continue;
      data.people.push([id,last,first]); known.add(id);
    }
  }
  for (const group of [...data.groups].sort((a,b)=>b.schoolYear-a.schoolYear)) register(group.pupils);
  for (const session of [...data.sessions].sort((a,b)=>b.date.localeCompare(a.date))) register(session.pupils);
  for (const group of data.groups) delete group.fitClass;
  if (data.fitPeople!==undefined && (!data.fitPeople || typeof data.fitPeople!=="object" || Array.isArray(data.fitPeople) ||
      Object.entries(data.fitPeople).some(([id,p])=>!known.has(id) || !p || typeof p!=="object" || Array.isArray(p) ||
        (p.nonSwimmer!==undefined && typeof p.nonSwimmer!=="boolean") || (p.traits!==undefined && (!Array.isArray(p.traits) || !p.traits.every(validText))) || (p.sex!==undefined && !["M","W"].includes(p.sex)) || (p.birth!==undefined && !validDate(p.birth)) || (p.exemptions!==undefined && (!Array.isArray(p.exemptions) || p.exemptions.some(r=>!Array.isArray(r) || r.length!==2 || !r.every(validDate) || r[0]>r[1])))))) throw Error("Ungültige Klug-&-Fit-Stammdaten.");
  return data;
}
function traitLabel(text) {
  return text.toLowerCase()==="skilehrer-anwärter-ausbildung bestanden" ? "Skilehrer-AnwärterIn" : text;
}
function rescueTrait(text) {
  return /^(Helferschein|Retterschein)$/i.test(text);
}
function appendPersonTraits(element,id) {
  const profile=state.fitPeople?.[id];
  if (profile?.nonSwimmer) element.append(node("span","Nichtschwimmer","pupilTrait swimTrait"));
  for (const text of profile?.traits ?? []) element.append(node("span",traitLabel(text),rescueTrait(text) ? "pupilTrait rescueTrait" : "pupilTrait"));
  return element;
}
function traitEditor(id) {
  const profile=state.fitPeople?.[id] ?? {};
  const form=node("form",undefined,"traitEditor");
  const check=node("input");check.type="checkbox";check.checked=!!profile.nonSwimmer;
  const label=node("label",undefined,"swimChoice");label.append(check,node("span","Nichtschwimmer"));
  const more=node("label","Weitere Merkmale (durch Komma trennen)"),input=node("input");
  const sections=[
    ["Schwimmen",["Fahrtenschwimmer","Allroundschwimmer","Helferschein","Retterschein"]],
    ["Skiausbildung",["Skilehrer-AnwärterIn"]]
  ];
  const choices=new Map();
  const existing=(profile.traits ?? []).map(traitLabel);
  const fields=sections.map(([title,options])=>{
    const field=node("fieldset",undefined,"traitChoices");
    field.append(node("legend",title));
    if (title==="Schwimmen") {
      field.classList.add("swimmingChoices");
      field.append(label);
    }
    for (const name of options) {
      const box=node("input");
      box.type="checkbox";
      box.checked=existing.some(value=>value.toLowerCase()===name.toLowerCase());
      const option=node("label",undefined,rescueTrait(name) ? "swimChoice rescueTrait" : "swimChoice");
      option.append(box,node("span",name));
      field.append(option);
      choices.set(name.toLowerCase(),{name,box});
    }
    return field;
  });
  input.value=existing.filter(value=>!choices.has(value.toLowerCase())).join(", ");
  more.append(input);
  form.append(node("h3","Merkmale"),...fields,more);
  function saveChange(edit) {
    return run(async()=>{
      state=await transaction(data=>edit(((data.fitPeople ??={})[id] ??={})));
      changes?.postMessage("changed");
      if (!form.isConnected) return;
      const badges=$("profileTraits");
      badges.replaceChildren();
      appendPersonTraits(badges,id);
      $("personError").textContent="Merkmale gespeichert.";
    });
  }
  check.onchange=()=>{
    const checked=check.checked;
    return saveChange(target=>{target.nonSwimmer=checked;});
  };
  for (const [key,{name,box}] of choices) {
    box.onchange=()=>{
      const checked=box.checked;
      return saveChange(target=>{
        const traits=(target.traits ?? []).map(traitLabel).filter(value=>value.toLowerCase()!==key);
        if (checked) traits.push(name);
        target.traits=traits;
      });
    };
  }
  input.onchange=()=>{
    const values=input.value.split(",").map(value=>value.trim()).filter(Boolean);
    return saveChange(target=>{
      if (!values.every(validText)) throw Error("Ein Merkmal darf höchstens 100 Zeichen lang sein.");
      const badges=(target.traits ?? []).map(traitLabel).filter(value=>choices.has(value.toLowerCase()));
      const custom=values.map(value=>choices.get(value.toLowerCase())?.name ?? value);
      target.traits=[...new Set([...badges,...custom])];
    }).then(()=>{
      if (!form.isConnected) return;
      const saved=state.fitPeople?.[id]?.traits ?? [];
      for (const value of values) {
        const choice=choices.get(value.toLowerCase());
        if (choice && saved.includes(choice.name)) choice.box.checked=true;
      }
    });
  };
  form.onsubmit=e=>{e.preventDefault();input.blur();};
  return form;
}
function updatedExemptions(periods,original,from,to) {
  if(!validDate(from) || !validDate(to) || from>to)throw Error("Bitte den Zeitraum prüfen.");
  const next=periods.slice();
  if(original){
    const index=next.findIndex(([a,b])=>a===original[0] && b===original[1]);
    if(index<0)throw Error("Die Befreiung wurde inzwischen geändert.");
    next.splice(index,1);
  }
  if(next.some(([start,end])=>from<=end && to>=start))throw Error("Für diesen Zeitraum ist bereits eine Sportbefreiung eingetragen.");
  next.push([from,to]);
  return next.sort((a,b)=>b[0].localeCompare(a[0]));
}
let showPersonProfile,renderPeoplePage;
function setupPeople() {
  let panel="Overview", listPosition=0, listPerson, dashboardYear;
  const directoryButtons=new Map();
  let directory=[], firstList=true, editing=null, assignmentDirty=false, records, currentSummary;
  $("backToPersons").prepend(appIcon("back"));
  $("pupilPrevious").append(appIcon("back"));
  $("pupilNext").append(appIcon("forward"));
  const panels=["Overview","Data","Exempt","Results","Stats"];
  $("pupilMenuButton").replaceChildren(appIcon("more"));
  const groupLabel=g=>g.name+" · "+g.schoolYear+"/"+String(g.schoolYear+1).slice(-2);
  let personId, displayedMember, profileYear;
  const memberships=id=>state.groups.filter(g=>g.pupils.some(p=>p[0]===id)).sort((a,b)=>b.schoolYear-a.schoolYear);
  function showList() {
    personId=null;

    const term=$("personSearch").value.trim().toLocaleLowerCase("de-AT");
    const list=$("personPicker"); list.replaceChildren();directoryButtons.clear();
    function options(field,all,items) {
      const select=$(field), previous=firstList && field==="directoryYear"?String(selectedYear):select.value;
      select.replaceChildren(new Option(all,""),...items.map(([key,text])=>new Option(text,key)));
      select.value=items.some(([key])=>key===previous) ? previous : "";
      return select.value;
    }
    const years=[...new Set(state.groups.map(g=>g.schoolYear))].sort((a,b)=>b-a);
    const year=options("directoryYear","Alle Schuljahre",years.map(y=>[String(y),y+"/"+String(y+1).slice(-2)]));
    firstList=false;
    const groups=state.groups.filter(g=>!year || g.schoolYear===Number(year));
    const classes=[...new Set(groups.flatMap(g=>g.pupils.map(p=>p[1]).filter(Boolean)))].sort(collator.compare);
    const cls=options("directoryClass","Alle Klassen",classes.map(c=>[c,c]));
    const eligibleGroups=groups.filter(g=>!cls || g.pupils.some(p=>p[1]===cls))
      .sort((a,b)=>b.schoolYear-a.schoolYear || collator.compare(a.name,b.name));
    const gid=options("directoryGroup","Alle Sportgruppen",eligibleGroups.map(g=>[g.id,year ? g.name : groupLabel(g)]));
    const births=[...new Set(Object.values(state.fitPeople ?? {}).filter(p=>p.birth).map(p=>p.birth.slice(0,4)))].sort();
    const birth=options("directoryBirth","Alle Jahrgänge",[...births.map(y=>[y,y]),["-","Ohne Angabe"]]);
    const sex=$("directorySex").value;
    const assignments=new Map();
    for (const group of eligibleGroups) {
      if (gid && group.id!==gid) continue;
      for (const [id,pupilClass] of group.pupils) {
        if (cls && pupilClass!==cls) continue;
        if (!assignments.has(id)) assignments.set(id,[]);
        assignments.get(id).push({group,cls:pupilClass});
      }
    }
    const rows=[];
    for (const [id,last,first] of state.people) {
      const info=state.fitPeople?.[id] ?? {};
      if (!term.split(/\s+/).every(word=>(last+" "+first).toLocaleLowerCase("de-AT").includes(word)) ||
          (birth && birth!==(info.birth?.slice(0,4) ?? "-")) || (sex && sex!==(info.sex ?? "-"))) continue;
      const matches=assignments.get(id) ?? [];
      if (!matches.length && (year || gid || cls)) continue;
      const current=matches[0];
      const labels=matches.filter(m=>m.group.schoolYear===current.group.schoolYear && m.cls===current.cls).map(m=>year ? (gid?"":m.group.name) : groupLabel(m.group));
      rows.push({id,last,first,cls:current?.cls ?? "",label:labels.join(" · "),color:current && groupColor(current.group)});
    }
    rows.sort((a,b)=>Number(!a.cls)-Number(!b.cls) || collator.compare(a.cls,b.cls) || collator.compare(a.last,b.last) || collator.compare(a.first,b.first));
    directory=rows.map(r=>r.id);
    const counts=new Map();
    for(const row of rows)counts.set(row.cls,(counts.get(row.cls)??0)+1);
    const common=new Map();
    for(const {cls,label} of rows)common.set(cls,!common.has(cls)||common.get(cls)===label?label:"");
    let previous, section;
    for (const person of rows) {
      if (previous!==person.cls) {
        section=node("section",undefined,"pupilClass");
        const header=node("h2");header.dataset.pastel=classColor(person.cls);
        header.append(node("span",person.cls || "Ohne Klassenzuordnung"),node("small",String(counts.get(person.cls))+" Pers."));
        if(common.get(person.cls))header.append(node("small",common.get(person.cls)));
        section.append(header);list.append(section);
        previous=person.cls;
      }
      const button=node("button",undefined,"personChoice");
      button.type="button";
      button.append(node("strong",person.last+" "+person.first),node("span",common.get(person.cls)?"":person.label));
      const traits=node("span",undefined,"personTraits");
      appendPersonTraits(traits,person.id);
      if(traits.childElementCount)button.firstChild.after(traits);
      if(person.color && person.label && !common.get(person.cls)){const dot=node("i",undefined,"pupilGroupDot");dot.dataset.pastel=person.color;dot.setAttribute("aria-hidden","true");button.lastChild.prepend(dot);}
      button.append(appIcon("forward"));
      directoryButtons.set(person.id,button);
      button.onclick=()=>showPersonProfile(person.id);
      section.append(button);
    }
    $("directoryCount").replaceChildren(node("strong",rows.length===1?"1 Person":rows.length+" Personen"));
    for(const field of ["personSearch",...directoryFields]){
      const input=$(field);
      if(!input.value || field==="directoryYear" && input.value===String(selectedYear))continue;
      const label=input.selectedOptions?.[0]?.text??input.value;
      const clear=node("button",label);
      clear.append(appIcon("absent"));clear.setAttribute("aria-label",label+" entfernen");
      clear.onclick=()=>{input.value="";showList();};
      $("directoryCount").append(clear);
    }
    if (!rows.length) list.append(node("p",state.people.length ? "Keine Personen für diese Auswahl gefunden." : "Noch keine SchülerInnen angelegt."));
  }
  function updateDestination() {
    const target=state.groups.find(g=>g.id===$("personTarget").value);
    const groups=memberships(personId);
    displayedMember=target?.pupils.find(p=>p[0]===personId);
    const latest=displayedMember ?? groups.find(g=>g.schoolYear===profileYear)?.pupils.find(p=>p[0]===personId);
    $("personClass").value=latest?.[1] ?? "";
    const other=groups.filter(g=>g.schoolYear===profileYear && g.id!==target?.id);
    const source=$("personSource");
    source.replaceChildren(new Option("In bisherigen Gruppen bleiben",""),...other.map(g=>new Option("Aus „"+g.name+"“ wechseln",g.id)));
    source.value=""; $("personSourceLabel").hidden=!other.length;
    updateAction();
  }
  function updateAction() {
    $("personSave").textContent=$("personSource").value ? "In Zielgruppe verschieben" : displayedMember ? "Klasse speichern" : "In Zielgruppe aufnehmen";
    $("personSave").disabled=!!displayedMember && !$("personSource").value && $("personClass").value.trim()===displayedMember[1];
  }
  function openProfile(id,year=selectedYear) {
    profileYear=year;
    personId=id;
    const [,last,first]=state.people.find(p=>p[0]===id);

    $("profileFit").replaceChildren(fitPersonFields(id),traitEditor(id));
    $("profileName").textContent=first+" "+last;
    $("profileTraits").replaceChildren();
    appendPersonTraits($("profileTraits"),id);
    const groups=memberships(id), history=$("personResults"); history.replaceChildren();
    const membershipList=$("personMemberships"); membershipList.replaceChildren();
    for (const g of groups) {
      const item=node("li");
      const link=node("button",g.schoolYear+"/"+String(g.schoolYear+1).slice(-2)+" · "+g.pupils.find(p=>p[0]===id)[1]+" · "+g.name);
      link.onclick=()=>{
        selectedYear=g.schoolYear;currentGroupId=g.id;selected=null;
        selectedClasses.clear();$("planDate").value="";
        showView("groups");
      };
      item.classList.toggle("currentYear",g.schoolYear===schoolYearOf(todayLocal()));
      const edit=node("button","Bearbeiten");
      edit.setAttribute("aria-label",link.textContent+" bearbeiten");
      edit.onclick=()=>{
        if(assignmentDirty && !confirm("Ungespeicherte Zuordnung verwerfen?"))return;
        assignmentDirty=false;$("profileYear").value=g.schoolYear;updateProfileYear();
        $("personTarget").value=g.id;updateDestination();$("personClass").focus();
      };
      item.append(link,edit); membershipList.append(item);
    }
    if (!groups.length) membershipList.append(node("li","Ohne Sportgruppe"));
    records=pupilMeasurements(state,id);
    const index=directory.indexOf(id);
    $("pupilPosition").textContent=index<0?"":(index+1)+" von "+directory.length;
    $("pupilPrevious").disabled=index<=0;
    $("pupilNext").disabled=index<0 || index>=directory.length-1;
    function move(step){
      if(!leaveProfile())return;
      const next=directory[index+step];
      if(next && state.people.some(p=>p[0]===next))showPersonProfile(next,true);
    }
    $("pupilPrevious").onclick=()=>move(-1);
    $("pupilNext").onclick=()=>move(1);
    const years=[...new Set([dashboardYear,selectedYear,...state.sessions.filter(s=>s.pupils.some(p=>p[0]===id)).map(s=>schoolYearOf(s.date)),...groups.map(g=>g.schoolYear),...Array.from(records.values()).flat().map(r=>r.year)])].sort((a,b)=>b-a);
    const picker=$("pupilDashboardYear");
    picker.replaceChildren(...years.map(y=>new Option(pupilYearText(y),y)));picker.value=dashboardYear;
    function dashboard(){
      dashboardYear=Number(picker.value);
      currentSummary=pupilYearSummary(state,id,dashboardYear,records);
      const groupNames=groups.filter(g=>g.schoolYear===dashboardYear).map(g=>g.name);
      $("pupilGroups").textContent=[currentSummary.classes,...groupNames,pupilYearText(dashboardYear)].filter(Boolean).join(" · ");
      $("pupilOverview").replaceChildren(pupilDashboard(currentSummary,test=>{
        statisticsPerson=id;statisticsTest=test;statisticsYears=new Set([dashboardYear]);selectPanel("Stats");
        window.scrollTo(0,0);
      },$("pupilOrder").value,$("pupilFilter").value));
    }
    picker.onchange=$("pupilOrder").onchange=$("pupilFilter").onchange=dashboard;
    dashboard();
    const present=mode=>openStudentReport(id,first+" "+last,years,dashboardYear,records,mode);
    $("pupilPresent").onclick=$("pupilAnnualAction").onclick=()=>present("present");
    $("reportDirect").onclick=$("pupilReportAction").onclick=()=>present("compact");
    $("pupilMenuButton").onclick=()=>localPopover?.anchor===$("pupilMenuButton")?closeLocalPopover():showLocalPopover($("pupilMenu"),$("pupilMenuButton"));
    const tests=testCatalog(state).filter(t=>records.has(t.id));
    const filters=node("li",undefined,"pupilToolbar");
    function filter(label,choices){
      const el=node("select");el.setAttribute("aria-label",label);el.add(new Option(label,""));
      for(const [key,text] of choices)el.add(new Option(text,key));
      filters.append(el);return el;
    }
    const category=filter("Alle Kategorien",groupedTests(state,tests).map(([c])=>[c,c]));
    const test=filter("Alle Tests",tests.map(t=>[t.id,t.name]));
    const period=filter("Alle Schuljahre",years.map(y=>[y,pupilYearText(y)]));
    period.add(new Option("Eigener Zeitraum","custom"));
    const order=filter("Neueste zuerst",[["old","Älteste zuerst"],["test","Nach Test"],["category","Nach Kategorie"],["best","Beste zuerst"],["weak","Schwächste zuerst"]]);
    const pbOnly=filter("Alle Messungen",[["record","Damals neuer Rekord"],["best","Bestwerte insgesamt"]]);
    function dateField(label){
      const field=node("label",label),input=node("input");
      input.type="date";field.append(input);filters.append(field);return input;
    }
    const from=dateField("Von"),to=dateField("Bis");
    const advanced=node("details");advanced.append(node("summary","Weitere Filter"),pbOnly);filters.append(advanced);
    function results(){
      const custom=period.value==="custom";
      from.parentElement.hidden=to.parentElement.hidden=!custom;
      const chosen=tests.find(t=>t.id===test.value);
      const sortable=chosen && chosen.resultKind!=="pass";
      for(const option of order.options)if(["best","weak"].includes(option.value))option.disabled=!sortable;
      if(!sortable && order.selectedOptions[0]?.disabled)order.value="";
      history.replaceChildren(filters);
      const entries=[];
      for(const t of tests){
        if((test.value && test.value!==t.id)||(category.value && categoryFor(state,t)!==category.value))continue;
        const all=records.get(t.id),series=pupilDevelopment(t,all,all);
        for(const row of all){
          if(!custom && period.value && row.year!==Number(period.value))continue;
          if(custom && ((from.value && row.date<from.value)||(to.value && row.date>to.value)))continue;
          const event=series.events.has(row),best=t.resultKind!=="pass" && row.value===series.best.value;
          if((pbOnly.value==="record" && !event)||(pbOnly.value==="best" && !best))continue;
          const item=node("li",undefined,"pupilResult");
          item.append(node("span",t.name),node("small",prettyDate(row.date)+(row.time?" · "+row.time:"")),node("strong",formatTestValue(t,row.value)));
          if(event || best)item.append(node("small",event && best?"Rekord · Bestwert":event?"Rekord":"Bestwert","pupilPB"));
          if(fitLevels.includes(row.level))item.append(node("span",row.level,"fitBadge "+fitClass(row.level)));
          if(!event && !best)item.append(node("small","","pupilPB"));
          if(!fitLevels.includes(row.level))item.append(node("span","","emptyNorm"));
          const edit=node("button","Zur Stunde");
          edit.setAttribute("aria-label",t.name+" · "+prettyDate(row.date)+" · Zur Stunde");
          edit.onclick=()=>{
            const s=state.sessions.find(s=>s.id===row.sessionId);
            if(!s || !leaveProfile())return;
            selectedYear=row.year;
            openAttendance(s.groupId,s.id);
            $("performanceMode").click();
          };
          item.append(edit);
          entries.push({row,item,name:t.name,category:categoryFor(state,t)});
        }
      }
      entries.sort((a,b)=>a.row.date.localeCompare(b.row.date));
      if(order.value!=="old")entries.reverse();
      if(order.value==="test")entries.sort((a,b)=>collator.compare(a.name,b.name));
      if(order.value==="category")entries.sort((a,b)=>collator.compare(a.category,b.category));
      if(sortable && ["best","weak"].includes(order.value)){
        const sign=(lowerTestValue(chosen)?1:-1)*(order.value==="best"?1:-1);
        entries.sort((a,b)=>sign*(a.row.value-b.row.value));
      }
      if(entries.length){
        const header=node("li",undefined,"pupilResult resultHead");
        for(const label of ["Test","Datum","Leistung","Bestwert","Norm","Aktion"])header.append(node("span",label));
        history.append(header);
      }
      let group;
      for(const entry of entries){
        const key=order.value==="category"?entry.category:order.value==="test"?entry.name:null;
        if(key && key!==group){group=key;history.append(node("li",key,"resultGroup"));}
        history.append(entry.item);
      }
      $("resultSummary").textContent="Leistungen · "+entries.length;
      if(!entries.length)history.append(node("li","Keine Messwerte für diese Auswahl."));
    }
    filters.onchange=()=>{const focused=document.activeElement;results();if(filters.contains(focused))focused.focus({preventScroll:true});};
    if(panel==="Results")results();
    else history.append(filters);
    $("profileYear").replaceChildren(...Array.from($("schoolYear").options,o=>new Option(o.text,o.value)));
    $("profileYear").value=String(profileYear);
    updateProfileYear();
    renderExemptions();
    selectPanel(panel);
    $("personError").textContent="";
  }
  function updateProfileYear() {
    profileYear=Number($("profileYear").value);
    const choices=state.groups.filter(g=>g.schoolYear===profileYear);
    $("personTarget").replaceChildren(...choices.map(g=>new Option(g.name,g.id)));
    const member=choices.find(g=>g.pupils.some(p=>p[0]===personId));
    $("personTarget").value=member?.id ?? choices[0]?.id ?? "";
    $("personForm").hidden=!choices.length; $("noTarget").hidden=!!choices.length;
    $("personError").textContent=""; updateDestination();
  }
  $("profileYear").onchange=updateProfileYear;
  function selectPanel(name) {
    panel=name;
    if (name==="Stats") renderStatistics(personId,records);
    if (name==="Results" && $("personResults").childElementCount===1)$("personResults").firstElementChild.onchange();
    for (const key of panels) {
      $("profile"+key+"Panel").hidden=key!==panel;
      $("profile"+key+"Tab").setAttribute("aria-pressed",String(key===panel));
    }
    const nav=$("profile"+name+"Tab").parentElement, tab=$("profile"+name+"Tab");
    const box=tab.getBoundingClientRect(),bounds=nav.getBoundingClientRect();
    if(box.left<bounds.left)nav.scrollLeft+=box.left-bounds.left;
    if(box.right>bounds.right)nav.scrollLeft+=box.right-bounds.right;
  }
  for (const key of panels) $("profile"+key+"Tab").onclick=()=>selectPanel(key);
  const cancelEdit=node("button","Abbrechen");
  cancelEdit.type="button";cancelEdit.hidden=true;$("exemptionForm").append(cancelEdit);
  function resetExemption(){
    editing=null;cancelEdit.hidden=true;$("exemptionForm").reset();$("exemptTo").min="";
    $("exemptionForm").querySelector(".primary").textContent="Zeitraum hinzufügen";
  }
  cancelEdit.onclick=resetExemption;
  function renderExemptions() {
    const id=personId, list=$("exemptionList");
    list.replaceChildren();
    const periods=state.fitPeople?.[id]?.exemptions ?? [];
    for (const [from,to] of periods) {
      const row=node("div",undefined,"row catalogRow"), remove=node("button","Löschen");
      const edit=node("button","Bearbeiten");
      edit.onclick=()=>{
        editing=[from,to];$("exemptFrom").value=from;$("exemptTo").min=from;$("exemptTo").value=to;
        cancelEdit.hidden=false;$("exemptionForm").querySelector(".primary").textContent="Änderung speichern";
        $("exemptFrom").focus();
      };
      remove.onclick=()=>run(async()=>{
        if (!window.confirm("Sportbefreiung vom "+prettyDate(from)+" bis "+prettyDate(to)+" löschen?")) return;
        await commit(data=>{
          const profile=data.fitPeople?.[id];
          if (profile?.exemptions) profile.exemptions=profile.exemptions.filter(p=>p[0]!==from || p[1]!==to);
        });
        resetExemption();
      });
      row.dataset.status=to<todayLocal()?"past":from>todayLocal()?"future":"current";
      row.append(node("span",(to<todayLocal()?"Vergangen":from>todayLocal()?"Geplant":"Aktuell")+" · "+prettyDate(from)+" – "+prettyDate(to)),edit,remove);list.append(row);
    }
    if (!periods.length) list.append(node("p","Keine Sportbefreiung eingetragen."));
  }
  $("exemptFrom").oninput=()=>{$("exemptTo").min=$("exemptFrom").value;};
  $("exemptionForm").onsubmit=e=>{
    e.preventDefault();
    const original=editing;
    const id=personId, from=$("exemptFrom").value, to=$("exemptTo").value;
    return run(async()=>{
      await commit(data=>{
        if (!data.people.some(p=>p[0]===id)) throw Error("Die Person ist nicht mehr verfügbar.");
        const person=((data.fitPeople ??={})[id] ??={});
        person.exemptions=updatedExemptions(person.exemptions??[],original,from,to);
      });
      resetExemption();
    });
  };
  function leaveProfile(){
    if((assignmentDirty || editing || $("exemptFrom").value || $("exemptTo").value) &&
       !window.confirm("Ungespeicherte Eingaben verwerfen?"))return false;
    assignmentDirty=false;resetExemption();return true;
  }
  $("personForm").oninput=()=>{assignmentDirty=true;};
  showPersonProfile=(id,adjacent=false)=>{
    if(!adjacent){
      listPosition=screenName==="people"?window.scrollY:0;
      listPerson=screenName==="people"?id:null;
      if(screenName!=="people")directory=[];
      dashboardYear=Number(screenName==="people" && $("directoryYear").value)||selectedYear;
    }
    if($("pupilAnnual").open)$("pupilAnnual").close();
    personId=id; profileYear=dashboardYear; panel="Overview";assignmentDirty=false;
    $("pupilFilter").value="";$("statisticsMean").checked=false;
    statisticsPerson=null;
    $("statisticsChart").replaceChildren();$("periodTable").replaceChildren();
    $("statisticsTest").replaceChildren();$("statisticsYears").replaceChildren();
    resetExemption();
    showView("profile");
  };
  renderPeoplePage=()=>{
    if (screenName==="people") showList();
    else if (state.people.some(p=>p[0]===personId)) openProfile(personId,profileYear);
    else showView("people");
  };
  const directoryFields=["directoryYear","directoryClass","directoryGroup","directoryBirth","directorySex"];
  for (const field of directoryFields) $(field).onchange=showList;
  $("directoryReset").onclick=()=>{
    for (const field of directoryFields) $(field).value="";
    $("personSearch").value="";showList();
  };
  $("tabPeople").onclick=()=>showView("people");
  $("personSearch").oninput=showList; $("backToPersons").onclick=()=>{
    if(!leaveProfile())return;
    showView("people");
    if(listPerson)directoryButtons.get(listPerson)?.focus({preventScroll:true});
    window.scrollTo(0,listPosition);
  };
  $("personTarget").onchange=updateDestination; $("personSource").onchange=updateAction; $("personClass").oninput=updateAction;
  $("personForm").onsubmit=e=>{
    e.preventDefault();
    const id=personId, cls=$("personClass").value.trim(), sourceId=$("personSource").value, targetId=$("personTarget").value;
    const destYear=profileYear;
    const expected=JSON.stringify(displayedMember);
    return run(async()=>{
      await commit(data=>{
        const dest=data.groups.find(g=>g.id===targetId), person=data.people.find(p=>p[0]===id);
        if (!dest || !person || (cls!=="" && !validText(cls))) throw Error("Bitte Person, Zielgruppe und Klasse prüfen.");
        const pupil=dest.pupils.find(p=>p[0]===id);
        if (JSON.stringify(pupil)!==expected) throw Error("Die Zielgruppe wurde inzwischen geändert. Bitte erneut öffnen.");
        if (sourceId) {
          const from=data.groups.find(g=>g.id===sourceId);
          if (!from || from.id===dest.id || from.schoolYear!==dest.schoolYear || !from.pupils.some(p=>p[0]===id)) throw Error("Die Gruppenzuordnung wurde geändert.");
          from.pupils=from.pupils.filter(p=>p[0]!==id);
        }
        if (pupil) pupil[1]=cls; else dest.pupils.push([id,cls,person[1],person[2]]);
        dest.pupils.sort(sortPupils);
      });
      assignmentDirty=false;openProfile(id,destYear);
      $("personError").textContent="Gespeichert.";
    });
  };
}

