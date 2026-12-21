"use strict";

let screenName = "home";
let returnScreen = "today";

function showView(name) {
  closeLocalPopover(false);
  if (screenName==="today") dashboardPosition=$("dayScroller").scrollTop;
  if(name==="hall")hallPlanner.home();
  if(name==="tests"&&screenName!=="tests")testCatalogView.reset();
  screenName=name;
  $("appError").textContent="";
  render();
  window.scrollTo(0,0);
}
function openAttendance(groupId,id) {
  plannerMode="";performanceOpen=false;
  if (screenName!=="attendance") returnScreen=screenName;
  currentGroupId=groupId;
  selected=id;
  showView("attendance");
}

// Stored sessions remain visible even if a timetable is later changed.
function agendaItems(date,groupId,year=selectedYear) {
  const items=[];
  for (const group of state.groups.filter(group=>group.schoolYear===year)) {
    if (groupId && group.id!==groupId) continue;
    const records=state.sessions.filter(s=>s.groupId===group.id && (!date || s.date===date));
    const recordedSlots=new Set(records.map(s=>s.slotId));
    for (const session of records) {
      const time=session.slotId ? /(?:Planstunde |Stunde · )(\d\d:\d\d)/.exec(session.title)?.[1] ?? "" : "";
      items.push({group,date:session.date,session,time});
    }
    if (date) {
      for (const slot of slotsOn(group,date)) {
        if (!recordedSlots.has(slot.id)) items.push({group,date,slot,time:slot.time});
      }
    }
  }
  return items.sort((a,b)=>b.date.localeCompare(a.date) || (a.time || "99").localeCompare(b.time || "99") || collator.compare(a.group.name,b.group.name));
}
function openAgendaItem({group,date,session,slot}) {
  return run(async()=>{
    let id=session?.id;
    if (!id) await commit(data=>{id=planSession(data,group.id,date,slot).id;});
    openAttendance(group.id,id);
  });
}
function lessonActionMenu(label,getTarget,extraAction) {
  const button=node("button",undefined,"lessonMenuButton");
  button.append(appIcon("more"));
  button.setAttribute("aria-label",label);
  button.setAttribute("aria-haspopup","dialog");
  button.setAttribute("aria-controls","statusPopover");
  button.setAttribute("aria-expanded","false");
  button.title=label;
  button.onclick=()=>{
    if (localPopover?.anchor===button) {closeLocalPopover();return;}
    const target=getTarget();
    if (target) openStatus(target,button,extraAction);
  };
  return button;
}
function attendanceCounts(pupils, entries) {
  let present=0, inactive=0;
  for (const [id] of pupils) {
    const entry=entries[id];
    if (entry.absent) continue;
    present++;
    if (entry.inactive) inactive++;
  }
  return {present, active:present-inactive, inactive};
}
function renderAgenda(container,items,historical) {
  container.replaceChildren();
  if (!items.length) {
    container.append(node("p",historical ? "Keine Einheiten für diese Auswahl." : "Für heute sind keine Einheiten eingetragen."));
    return;
  }
  for (const {group,date,session,slot,time} of items) {
    const card=node("div",undefined,"lessonCard compactLesson");
    card.dataset.pastel=groupColor(group);
    if (session?.cancelled) card.dataset.cancelled="true";
    const open=node("button",undefined,"lessonOpen");
    open.disabled=!session && !group.pupils.length;
    const details=[];
    if (historical) details.push(prettyDate(date));
    const periodLabel=session?.slotId ? session.title : slot?.first ? slotTitle(slot) : "";
    const [period,range]=periodLabel.split(" · ");
    const index=schoolPeriods.findIndex(([start])=>start===time);
    const timeLine=range || time;
    const headingDetail=range ? period : index>=0 ? (index+1)+". Stunde" : "";
    const reviewed=!!session?.reviewed;
    const badge=node("span",session?.cancelled ? "Entfallen" : reviewed ? "Geprüft" : "Offen","reviewBadge");
    badge.dataset.review=session?.cancelled ? "cancelled" : reviewed ? "done" : "open";
    const timing=node("span",undefined,"lessonTiming");
    timing.append(node("span",timeLine || "—","lessonTime"));
    if (headingDetail) timing.append(node("small",headingDetail));
    const info=node("span",undefined,"lessonInfo");
    info.append(node("strong",group.name));
    if (session && !session.slotId) details.push(session.title);
    if (session?.cancelled) {
      if (session.note) details.push(session.note);
    } else if (session) {
      const counts=attendanceCounts(session.pupils,session.entries);
      details.push(counts.present+"/"+session.pupils.length+" anwesend");
    }
    const content=session?.content?.trim();
    if (!historical && content) info.append(node("span",content,"contentPreview"));
    if (details.length) info.append(node("span",details.join(" · "),"lessonMeta"));
    if (!historical && !session?.cancelled && session?.results) {
      const tests=testCatalog(state).filter(test=>Object.keys(session.results[test.id] ?? {}).length);
      if (tests.length) info.append(node("span",(tests.length===1 ? "Sporttest: " : "Sporttests: ")+tests.map(t=>t.name).join(", "),"testPreview"));
    }
    if (time && !session?.cancelled) {
      const end = /–(\d\d:\d\d)$/.exec(periodLabel)?.[1] ?? schoolPeriods[index]?.[1];
      if (end) card.dataset.period = time+"/"+end;
    }
    open.append(timing,info);
    open.onclick=()=>openAgendaItem({group,date,session,slot});
    card.append(open);
    let remove;
    if (session && !session.slotId) {
      remove=node("button","Zusatzstunde löschen","deleteExtra");
      remove.type="button";
      remove.setAttribute("aria-label",group.name+" · Zusatzstunde löschen");
      remove.onclick=()=>run(async()=>{
        closeLocalPopover(false);
        const description=group.name+" · "+prettyDate(date)+" · "+session.title;
        if (!window.confirm(description+" mit den zugehörigen Anwesenheitseinträgen und Messwerten löschen?")) return;
        await commit(data=>{
          const index=data.sessions.findIndex(s=>s.id===session.id);
          if (index<0) return;
          const current=data.sessions[index];
          if (current.slotId || JSON.stringify(current)!==JSON.stringify(session)) throw Error("Die Einheit wurde inzwischen geändert. Bitte erneut prüfen.");
          data.sessions.splice(index,1);
        });
      });
    }
    card.append(badge,lessonActionMenu(group.name+" · Aktionen",()=>session ? {session} : {groupId:group.id,date,slot},remove));
    container.append(card);
  }
}
function renderViews(group) {
  const filters=$("filterBar");
  const filterHost=$(screenName==="today" ? "todayFilters" : "filterHost");
  if (filters.parentElement!==filterHost) filterHost.append(filters);
  const yearHome=screenName==="groups"?$("groupSelectRow"):$("filterBar");
  const yearLabel=$("schoolYear").closest("label");
  if(yearLabel.parentElement!==yearHome)yearHome.prepend(yearLabel);
  $("filterBar").hidden=["home","groups","attendance","tests","people","profile","timers","hall","library","offers","tournaments"].includes(screenName);
  $("dayFilters").hidden=screenName!=="today";
  for (const key of ["home","today","history","groups","tests","people","profile","attendance","timers","hall","library","offers","tournaments"]) $(key+"View").hidden=screenName!==key;
  renderAppNavigation(screenName==="attendance" ? returnScreen : screenName==="profile" ? "people" : screenName);
  if (screenName==="offers") sportOffers.render();
  if (screenName==="library") teachingLibrary.enter();
  if (screenName==="hall") hallPlanner.render();
  if (screenName==="tournaments") renderStandaloneTournaments();
  if (screenName==="today") {
    renderDashboard();
  } else if (screenName==="people" || screenName==="profile") {
    renderPeoplePage();
  } else if (screenName==="tests") {
    testCatalogView.render();
  } else if (screenName==="history") {
    const filter=$("historyGroup");
    $("planDate").min=schoolStart(selectedYear); $("planDate").max=shiftDay(schoolStart(selectedYear+1),-1);
    const id=filter.value;
    filter.replaceChildren(new Option("Alle Gruppen",""),...yearGroups().map(g=>new Option(g.name,g.id)));
    filter.value=yearGroups().some(g=>g.id===id) ? id : "";
    renderAgenda($("historyList"),agendaItems($("planDate").value,filter.value),true);
  } else if (screenName==="groups") {
    const list=$("groupList");
    const colorControl=$("groupColorControl");
    $("groupAdminRow").hidden=!group;
    if (!group) {
      colorControl.replaceChildren();
      list.replaceChildren();
      $("groupInfo").textContent="Für dieses Schuljahr gibt es keine Sportgruppe.";
      return;
    }
    const groupMore=$("groupAdminRow").querySelector(".groupMore");
    if (groupMore.dataset.group!==group.id) {
      groupMore.dataset.group=group.id;
      groupMore.open=false;
    }
    colorControl.replaceChildren(groupColorChooser(group));
    $("groupInfo").textContent=group.pupils.length===1 ? "1 Person" : group.pupils.length+" Personen";
    const members=[...group.pupils].sort(sortPupils);
    list.replaceChildren(groupResultsOverview(group));
    list.append(node("h2","Mitglieder","groupRosterTitle"));
    if (!members.length) list.append(node("p","Diese Gruppe hat noch keine Mitglieder.","groupEmpty"));
    const roster=node("div",undefined,"groupRoster");
    for (const cls of new Set(members.map(p=>p[1]))) {
      const section=node("section",undefined,"groupCard groupClass");
      const header=node("div",undefined,"groupClassHead classBand");
      header.dataset.pastel=classColor(cls);
      const pupils=members.filter(p=>p[1]===cls);
      header.append(node("h3",cls||"Ohne Klasse"),node("span",pupils.length===1 ? "1 Person" : pupils.length+" Personen","classCount"));
      section.append(header);
      for (const [id,,last,first] of pupils) {
        const row=node("div",undefined,"groupMember");
        row.dataset.member=id;
        const profile=node("button",last+" "+first,"groupProfileLink");
        profile.onclick=()=>showPersonProfile(id);
        const identity=node("div",undefined,"groupIdentity");
        identity.append(profile,appendPersonTraits(node("div",undefined,"personTraits"),id));
        row.append(identity,fitPersonFields(id));
        section.append(row);
      }
      roster.append(section);
    }
    if (members.length) list.append(roster);
  } else {
    $("back").textContent=returnScreen==="profile" ? "Zurück zum Profil" : returnScreen==="home" ? "Zurück zur Startseite" : "Zurück zur Tagesübersicht";
  }
}
function setupViews() {
  setupDashboard();
  setupHome();
  $("tabTournaments").onclick=()=>showView("tournaments");
  $("tabOffers").onclick=()=>sportOffers.home();
  $("tabLibrary").onclick=()=>{teachingLibrary.home();showView("library");};
  $("tabTests").onclick=()=>showView("tests");
  $("tabToday").onclick=()=>{showView("today");alignToday();};
  $("tabGroups").onclick=()=>showView("groups");
  $("back").onclick=async()=>{
    const destination=returnScreen;
    if(destination==="profile" && pendingResultWrites.size)await Promise.all(pendingResultWrites);
    if(screenName==="attendance")showView(destination);
  };
  $("historyGroup").onchange=render;
  $("clearFilters").onclick=()=>{ $("planDate").value=""; $("historyGroup").value=""; render(); };
  function startExtra(date,id) {
    const choices=yearGroups().filter(g=>g.pupils.length);
    if (!choices.length) { $("appError").textContent="Lege unter Gruppen zuerst eine Gruppe mit Personen an."; return; }
    $("createGroup").replaceChildren(...choices.map(g=>new Option(g.name,g.id)));
    $("createGroup").value=choices.some(g=>g.id===id) ? id : choices[0].id;
    $("date").min=schoolStart(selectedYear); $("date").max=shiftDay(schoolStart(selectedYear+1),-1);
    $("date").value=date;
    $("title").value="";
    $("createError").textContent="";
    $("create").showModal();
  }
  $("new").onclick=()=>startExtra(dashboardAnchor(),currentGroupId);
  $("makeup").onclick=()=>startExtra($("planDate").value || yearDefaultDate(),$("historyGroup").value);
}
