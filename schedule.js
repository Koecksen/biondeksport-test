"use strict";

const weekdays = ["Sonntag","Montag","Dienstag","Mittwoch","Donnerstag","Freitag","Samstag"];
const prettyDate = date => date.split("-").reverse().join(".");
// Biondekgasse: inclusive period numbers, pauses are the gaps between these times.
const schoolPeriods = [
  ["07:40","08:30"], ["08:35","09:25"], ["09:30","10:20"], ["10:35","11:25"],
  ["11:30","12:20"], ["12:25","13:15"], ["13:20","14:10"], ["14:10","15:00"],
  ["15:00","15:50"], ["15:50","16:40"], ["16:40","17:30"], ["17:30","18:20"]
];
function slotTitle(slot) {
  if (!slot.first) return ("Planstunde "+slot.time).trim();
  const numbers=slot.first===slot.last ? slot.first+"." : slot.first+".–"+slot.last+".";
  return numbers+" Stunde · "+slot.time+"–"+schoolPeriods[slot.last-1][1];
}
function periodBlocks(numbers) {
  const result=[];
  for (const n of numbers) {
    const prev=result[result.length-1];
    if (prev && prev.last+1===n) prev.last=n;
    else result.push({first:n,last:n});
  }
  return result;
}
function todayLocal() {
  const now = new Date();
  return new Date(now - now.getTimezoneOffset()*60000).toISOString().slice(0,10);
}
// Schulzeitgesetz 1985, § 2: Wien und Niederösterreich.
function weekdayOnOrAfter(date,weekday) {
  const day=new Date(date+"T12:00:00Z").getUTCDay();
  return shiftDay(date,(weekday-day+7)%7);
}
function schoolStart(year) {
  return weekdayOnOrAfter(year+"-09-01",1);
}
function schoolYearOf(date) {
  const year=Number(date.slice(0,4));
  return date<schoolStart(year) ? year-1 : year;
}
function summerStart(year) {
  return weekdayOnOrAfter((year+1)+"-06-28",6);
}
function planAt(plans, date) {
  return plans.reduce((best,p) => p.from <= date && (!best || best.from < p.from) ? p : best,null);
}
function slotsOn(group,date) {
  if (schoolYearOf(date)!==group.schoolYear) return [];
  if (date>=summerStart(schoolYearOf(date))) return [];
  const day = new Date(date+"T12:00:00Z").getUTCDay();
  return (planAt(group.plans ?? [],date)?.slots ?? []).filter(s=>s.day===day).sort((a,b)=>a.time.localeCompare(b.time));
}
function validatePlans(plans) {
  if (!Array.isArray(plans)) throw Error("Ungültiger Wochenstundenplan.");
  const dates = new Set();
  for (const plan of plans) {
    if (!plan || !validDate(plan.from) || dates.has(plan.from) || !Array.isArray(plan.slots)) throw Error("Ungültiges Startdatum im Wochenstundenplan.");
    dates.add(plan.from);
    const times = new Set(), ids = new Set();
    for (const slot of plan.slots) {
      if (!slot || !validId(slot.id) || ids.has(slot.id) || !Number.isInteger(slot.day) || slot.day<0 || slot.day>6 ||
          typeof slot.time!=="string" || (slot.time!=="" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(slot.time))) throw Error("Ungültiger Wochentermin.");
      if (slot.first!==undefined || slot.last!==undefined) {
        if (!Number.isInteger(slot.first) || !Number.isInteger(slot.last) || slot.first<1 || slot.last>schoolPeriods.length || slot.first>slot.last || slot.time!==schoolPeriods[slot.first-1][0]) throw Error("Ungültige Unterrichtsstunden.");
      }
      const key = slot.day+"@"+slot.time;
      if (times.has(key)) throw Error("Zwei Termine am selben Wochentag brauchen unterschiedliche Startzeiten.");
      const covered=slot.first ? schoolPeriods.slice(slot.first-1,slot.last).map(p=>p[0]) : [slot.time];
      for (const time of covered) {
        const stamp=slot.day+"@"+time;
        if (times.has(stamp)) throw Error("Diese Unterrichtsstunde ist an diesem Tag doppelt ausgewählt.");
        times.add(stamp);
      }
      ids.add(slot.id);
    }
  }
}
function newSession(group,date,title) {
  const pupils = structuredClone(group.pupils).sort(sortPupils);
  return {id:crypto.randomUUID(),date,title,groupId:group.id,pupils,entries:Object.fromEntries(pupils.map(([id])=>[id,present()]))};
}
function planSession(data,groupId,date,slot) {
  const existing = data.sessions.find(s=>s.groupId===groupId && s.date===date && s.slotId===slot.id);
  if (existing) return existing;
  const group = data.groups.find(g=>g.id===groupId);
  if (!group || !slotsOn(group,date).some(s=>s.id===slot.id && s.time===slot.time && s.first===slot.first && s.last===slot.last)) throw Error("Der Plantermin wurde inzwischen geändert.");
  const session = newSession(group,date,slotTitle(slot));
  session.slotId = slot.id;
  data.sessions.push(session);
  return session;
}
let editStatus;
function openStatus(target,anchor,extraAction) {
  editStatus = target;
  const session = target.session;
  $("statusContext").textContent = prettyDate(session?.date ?? target.date)+" · "+(session?.title ?? slotTitle(target.slot));
  $("cancelled").value = "yes";
  $("cancelNote").value = session?.note ?? "";
  $("statusError").textContent = "";
  $("statusTitle").textContent=session?.cancelled ? "Entfall bearbeiten" : "Entfall eintragen";
  $("undoStatus").hidden=!session?.cancelled;
  $("extraStatusActions").replaceChildren(...(extraAction ? [extraAction] : []));
  showLocalPopover($("statusPopover"),anchor);
}
function storedSession(data,expected) {
  const session=data.sessions.find(s=>s.id===expected.id);
  if (!session || JSON.stringify(session)!==JSON.stringify(expected)) throw Error("Die Einheit wurde inzwischen geändert. Bitte erneut öffnen.");
  return session;
}
function undoCancellation(session) {
  return run(()=>commit(data=>{setSessionStatus(storedSession(data,session),false,"");}));
}
function setSessionStatus(session,cancelled,note) {
  if (!cancelled && !Object.keys(session.entries).length) {
    session.entries=Object.fromEntries(session.pupils.map(([id])=>[id,present()]));
  }
  session.cancelled=cancelled;
  session.note=note;
}
function setupSchedule() {
  $("planDate").onchange = () => render();
  let groupId, baseline;
  function addSlot(slot) {
    const row=node("fieldset",undefined,"periodRow");
    row.dataset.id=slot.id;
    const dayLabel=node("label","Wochentag"), day=node("select");
    for (const d of [1,2,3,4,5,6,0]) day.add(new Option(weekdays[d],d));
    day.value=slot.day;
    dayLabel.append(day);
    const top=node("div",undefined,"periodTop");
    const remove=node("button","Entfernen"); remove.type="button"; remove.onclick=()=>row.remove();
    top.append(dayLabel,remove); row.append(top);
    const matched=schoolPeriods.findIndex(p=>p[0]===slot.time)+1;
    const first=slot.first ?? matched, last=slot.last ?? first;
    if (slot.time!==undefined && !first) {
      row.dataset.legacyTime=slot.time;
      row.append(node("p",slot.time ? "Bisheriger Beginn: "+slot.time+". Stunden anhaken, um den Termin umzustellen." : "Bisher ohne Beginn. Stunden anhaken, um den Termin umzustellen."));
    }
    const grid=node("div",undefined,"periodGrid");
    schoolPeriods.forEach(([start,end],i)=>{
      const label=node("label"), box=node("input");
      box.type="checkbox"; box.value=String(i+1); box.checked=i+1>=first && i+1<=last;
      label.append(box,node("strong",(i+1)+". Stunde"),node("small",start+"–"+end));
      grid.append(label);
    });
    row.append(grid); $("slotRows").append(row);
  }
  function readSlots() {
    const slots=[];
    for (const row of $("slotRows").children) {
      const day=Number(row.querySelector("select").value);
      const chosen=[...row.querySelectorAll("input:checked")].map(box=>Number(box.value));
      if (!chosen.length && row.dataset.legacyTime!==undefined) slots.push({id:row.dataset.id,day,time:row.dataset.legacyTime});
      periodBlocks(chosen).forEach(({first,last},i)=>{
        slots.push({id:i===0 ? row.dataset.id : crypto.randomUUID(),day,first,last,time:schoolPeriods[first-1][0]});
      });
    }
    return slots;
  }
  function loadDate() {
    const slots=planAt(baseline,$("validFrom").value)?.slots ?? [];
    $("slotRows").replaceChildren();
    if (slots.length) slots.forEach(addSlot);
    else addSlot({id:crypto.randomUUID(),day:1});
    $("planError").textContent="";
  }
  $("planButton").onclick = () => {
    groupId = currentGroupId;
    baseline = structuredClone(state.groups.find(g=>g.id===groupId).plans ?? []);
    $("validFrom").min=schoolStart(selectedYear); $("validFrom").max=shiftDay(schoolStart(selectedYear+1),-1);
    $("validFrom").value = yearDefaultDate();
    $("versions").replaceChildren(new Option("Planstand auswählen",""),...baseline.map(p=>new Option("Ab "+prettyDate(p.from),p.from)));
    loadDate(); $("planDialog").showModal();
  };
  $("versions").onchange = e => { if (e.target.value) { $("validFrom").value=e.target.value; loadDate(); } };
  $("validFrom").onchange = loadDate;
  $("addSlot").onclick = () => addSlot({id:crypto.randomUUID(),day:1});
  $("planForm").onsubmit = e => {
    e.preventDefault();
    run(async () => {
      const from = $("validFrom").value;
      const slots = readSlots();
      const plans = [...baseline.filter(p=>p.from!==from),{from,slots}].sort((a,b)=>a.from.localeCompare(b.from));
      validatePlans(plans);
      await commit(data=>{
        const g = data.groups.find(g=>g.id===groupId);
        if (!g || JSON.stringify(g.plans ?? [])!==JSON.stringify(baseline)) throw Error("Stundenplan wurde inzwischen geändert. Bitte erneut öffnen.");
        g.plans = plans;
      });
      $("planDialog").close();
    });
  };
  $("closeStatus").onclick=()=>closeLocalPopover();
  $("statusForm").onsubmit = e => {
    e.preventDefault();
    run(async () => {
      const target=editStatus;
      const undo=e.submitter?.value==="undo";
      const cancelled=!undo && $("cancelled").value==="yes", note=undo ? "" : $("cancelNote").value.trim();
      let id;
      await commit(data=>{
        let s;
        if (target.session) {
          s=storedSession(data,target.session);
        } else {
          if (data.sessions.some(x=>x.groupId===target.groupId && x.date===target.date && x.slotId===target.slot.id)) throw Error("Einheit bereits erfasst. Bitte erneut öffnen.");
          s=planSession(data,target.groupId,target.date,target.slot);
          if (cancelled) s.entries={};
        }
        setSessionStatus(s,cancelled,note);
        id=s.id;
      });
      selected=id; render();
      if (editStatus===target && localPopover?.panel===$("statusPopover")) closeLocalPopover();
    });
  };
}
