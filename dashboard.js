"use strict";

const weekdayHeading = new Intl.DateTimeFormat("de-AT",{weekday:"long",day:"numeric",month:"long"});
let dashboardToday, firstDay, lastDay, dashboardPosition = 0;

let jumpTarget;
let selectedYear, yearStart, yearEnd, yearOptionsKey, lastCurrentYear;
function syncSchoolYear() {
  const current=schoolYearOf(todayLocal());
  if (selectedYear===undefined || (current!==lastCurrentYear && selectedYear===lastCurrentYear)) selectedYear=current;
  lastCurrentYear=current;
  const years=new Set(state.groups.map(g=>g.schoolYear));
  for (let y=Math.min(current,2026);y<=current+99;y++) years.add(y);
  const ordered=[...years].sort((a,b)=>a-b);
  const key=ordered.join(",");
  const picker=$("schoolYear");
  if (yearOptionsKey!==key) {
    picker.replaceChildren(...ordered.map(y=>new Option(y+"/"+String(y+1).slice(-2),String(y))));
    yearOptionsKey=key;
  }
  if (!years.has(selectedYear)) selectedYear=current;
  picker.value=String(selectedYear);
}
function yearGroups() { return state.groups.filter(g=>g.schoolYear===selectedYear); }
function yearDefaultDate() {
  const now=todayLocal();
  return schoolYearOf(now)===selectedYear ? now : schoolStart(selectedYear);
}
function dashboardAnchor() {
  if (jumpTarget) return jumpTarget;
  return dashboardToday>=yearStart && dashboardToday<=yearEnd ? dashboardToday : yearStart;
}
function syncYearButtons() {
  $("earlierDays").disabled=firstDay===yearStart;
  $("laterDays").disabled=lastDay===yearEnd;
}
const selectedClasses=new Set();
function renderClassFilter() {
  const classes=new Set();
  const active=yearGroups(), ids=new Set(active.map(g=>g.id));
  for (const record of [...active,...state.sessions.filter(s=>ids.has(s.groupId))]) {
    for (const pupil of record.pupils) classes.add(pupil[1]);
  }
  for (const cls of selectedClasses) if (!classes.has(cls)) selectedClasses.delete(cls);
  const list=$("classChoices");
  list.replaceChildren();
  for (const cls of [...classes].sort(collator.compare)) {
    const label=node("label"), input=node("input");
    input.type="checkbox"; input.checked=selectedClasses.has(cls);
    input.onchange=()=>{
      if (input.checked) selectedClasses.add(cls); else selectedClasses.delete(cls);
      renderDashboard(); alignToday();
      [...list.querySelectorAll("input")].find(el=>el.value===cls)?.focus({preventScroll:true});
    };
    input.value=cls;
    label.append(input,node("span",cls||"Ohne Klasse")); list.append(label);
  }
  $("classSummary").textContent="Klassenfilter · "+([...selectedClasses].sort(collator.compare).map(cls=>cls||"Ohne Klasse").join(", ") || "Alle Klassen");
  $("allClasses").disabled=!selectedClasses.size;
}
function matchesClass({session,group}) {
  return !selectedClasses.size || (session?.pupils ?? group.pupils).some(p=>selectedClasses.has(p[1]));
}

function shiftDay(date,offset) {
  const d=new Date(date+"T12:00:00Z");
  d.setUTCDate(d.getUTCDate()+offset);
  return d.toISOString().slice(0,10);
}
function makeDashboardDay(date,items=agendaItems(date).filter(matchesClass)) {
  const section=node("section",undefined,"dashboardDay");
  section.dataset.date=date;
  const label=weekdayHeading.format(new Date(date+"T12:00:00"));
  const heading=node("h2",label);
  if (date===dashboardToday) {
    heading.setAttribute("aria-current","date");
    heading.append(node("span","Heute","todayBadge"));
  }
  section.append(heading);
  if (items.length) {
    const cards=node("div",undefined,"dayCards");
    renderAgenda(cards,items,false);
    section.append(cards);
  } else {
    section.classList.add("emptyDay");
    section.append(node("p","Keine Einheiten"));
  }
  return section;
}
function dashboardDays(start,end) {
  const fragment=document.createDocumentFragment();
  for (let date=start;date<=end;date=shiftDay(date,1)) fragment.append(makeDashboardDay(date));
  return fragment;
}
function alignToday() {
  if ($("openChecks").checked) { $("dayScroller").scrollTop=0; return; }
  const panel=$("dayScroller");
  const section=$("todayList").querySelector('[data-date="'+dashboardAnchor()+'"]');
  if (section) panel.scrollTop+=section.getBoundingClientRect().top-panel.getBoundingClientRect().top-panel.clientTop;
  dashboardPosition=panel.scrollTop;
}
function renderDashboard() {
  renderClassFilter();
  const now=todayLocal();
  const start=schoolStart(selectedYear);
  const reset=now!==dashboardToday || start!==yearStart || !firstDay;
  if (reset) {
    if (start!==yearStart || now!==dashboardToday) jumpTarget=undefined;
    dashboardToday=now;
    yearStart=start;
    yearEnd=shiftDay(schoolStart(selectedYear+1),-1);
    const anchor=dashboardAnchor();
    $("jumpDate").min=yearStart; $("jumpDate").max=yearEnd; $("jumpDate").value=anchor;
    firstDay=shiftDay(anchor,-7); lastDay=shiftDay(anchor,7);
    if (firstDay<yearStart) firstDay=yearStart;
    if (lastDay>yearEnd) lastDay=yearEnd;
  }
  const openOnly=$("openChecks").checked;
  $("earlierDays").hidden=$("laterDays").hidden=!!openOnly;
  if (openOnly) {
    const fragment=document.createDocumentFragment();
    const end=now<yearEnd ? now : yearEnd;
    for (let date=end;date>=yearStart;date=shiftDay(date,-1)) {
      const items=agendaItems(date).filter(item=>matchesClass(item) && !item.session?.cancelled && !item.session?.reviewed);
      if (items.length) fragment.append(makeDashboardDay(date,items));
    }
    if (!fragment.children.length) fragment.append(node("p","Keine offenen Kontrollen für diese Auswahl."));
    $("todayList").replaceChildren(fragment);
    return;
  }
  syncYearButtons();
  $("todayList").replaceChildren(dashboardDays(firstDay,lastDay));
  if (reset) alignToday();
  else $("dayScroller").scrollTop=dashboardPosition;
}
function extendDashboard(earlier) {
  if ($("openChecks").checked) return;
  const panel=$("dayScroller"), list=$("todayList");
  if (earlier) {
    const oldHeight=panel.scrollHeight, position=panel.scrollTop;
    if (firstDay===yearStart) return;
    const previous=shiftDay(firstDay,-7);
    const start=previous<yearStart ? yearStart : previous;
    list.prepend(dashboardDays(start,shiftDay(firstDay,-1)));
    firstDay=start;
    panel.scrollTop=position+panel.scrollHeight-oldHeight;
  } else {
    if (lastDay===yearEnd) return;
    const next=shiftDay(lastDay,7);
    const end=next>yearEnd ? yearEnd : next;
    list.append(dashboardDays(shiftDay(lastDay,1),end));
    lastDay=end;
  }
  syncYearButtons();
  dashboardPosition=panel.scrollTop;
}
function setupDashboard() {
  $("openChecks").onchange=()=>{
    renderDashboard();
    if ($("openChecks").checked) $("dayScroller").scrollTop=0;
    else alignToday();
  };
  $("jumpDate").onchange=()=>{
    const date=$("jumpDate").value;
    if (!validDate(date) || date<yearStart || date>yearEnd) return;
    jumpTarget=date; firstDay=undefined; $("openChecks").checked=false;
    renderDashboard();
  };
  $("schoolYear").onchange=()=>{selectedYear=Number($("schoolYear").value); selected=null; selectedClasses.clear(); $("planDate").value=""; if (screenName==="attendance") screenName=returnScreen; render();};
  $("allClasses").onclick=()=>{ selectedClasses.clear(); renderDashboard(); alignToday(); };
  const panel=$("dayScroller");
  panel.onscroll=()=>{
    if (screenName!=="today") return;
    dashboardPosition=panel.scrollTop;
    if (panel.scrollTop<=2) extendDashboard(true);
    else if (panel.scrollHeight-panel.clientHeight-panel.scrollTop<=2) extendDashboard(false);
  };
  $("earlierDays").onclick=()=>extendDashboard(true);
  $("laterDays").onclick=()=>extendDashboard(false);
  $("jumpToday").onclick=()=>{jumpTarget=undefined;firstDay=undefined;$("openChecks").checked=false;selectedYear=schoolYearOf(todayLocal());render();};
}
