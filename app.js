"use strict";
let currentGroupId = demoId;
let state, selected;
const changes = typeof BroadcastChannel === "function" ? new BroadcastChannel("biondeksport-demo") : null;
async function refresh() {
  if (pendingResultWrites.size) await Promise.all(pendingResultWrites);
  const latest = await transaction();
  if (screenName === "attendance" && performanceOpen &&
      (document.activeElement?.closest("#resultList") || document.querySelector("#resultList :invalid"))) return;
  // Replacing member buttons on window focus can swallow the first tap.
  const keepRoster=screenName==="groups" && matchMedia("(max-width: 960px)").matches;
  if ((screenName === "attendance" || screenName === "tournaments" || keepRoster) && JSON.stringify(state) === JSON.stringify(latest)) {
    mobileUI.update();
    return;
  }
  state = latest;
  render();
}
async function commit(edit) {
  state = await transaction(edit);
  changes?.postMessage("changed");
  render();
}
function isSportExempt(id,date) {
  return state.fitPeople?.[id]?.exemptions?.some(([from,to])=>from<=date && date<=to) ?? false;
}
const contentDrafts=new Map();
function renderLessonContent(session) {
  const field=$("lessonContent"), draft=contentDrafts.get(session.id);
  const value=draft?.text ?? session.content ?? "";
  if (field.value!==value) field.value=value;
  $("contentPreview").textContent=value.trim();
  $("contentStatus").textContent=draft?.status ?? (value ? "Lokal gespeichert" : "");
  field.oninput=async()=>{
    $("contentPreview").textContent=field.value.trim();
    const draft={text:field.value,status:"Wird gespeichert …"};
    contentDrafts.set(session.id,draft);
    $("contentStatus").textContent=draft.status;
    try {
      const saved=await transaction(data=>{
        const record=data.sessions.find(s=>s.id===session.id);
        if (!record) throw Error("Einheit nicht mehr vorhanden.");
        record.content=draft.text;
      });
      state=saved;
      changes?.postMessage("changed");
      if (contentDrafts.get(session.id)!==draft) return;
      contentDrafts.delete(session.id);
      draft.status="Lokal gespeichert";
      if (screenName==="today") renderDashboard();
    } catch(err) {
      if (contentDrafts.get(session.id)!==draft) return;
      draft.status="Speichern fehlgeschlagen. "+err.message;
    }
    if (screenName==="attendance" && selected===session.id) $("contentStatus").textContent=draft.status;
  };
}
function render() {
  syncSchoolYear();
  const groups=yearGroups();
  const group=groups.find(g=>g.id===currentGroupId) ?? groups[0];
  currentGroupId=group?.id;
  $("groups").replaceChildren(...groups.map(g=>new Option(g.name,g.id)));
  $("groups").value = currentGroupId ?? "";
  for (const id of ["groups","editGroup","planButton","promoteGroup","deleteGroup"]) $(id).disabled=!group;
  const active = state.sessions.find(s => s.groupId===currentGroupId && s.id===selected);
  if (screenName==="attendance" && !active) screenName=returnScreen;
  renderViews(group);
  if (screenName==="timers") refreshTimerTemplates();
  mobileUI.update();
  if (screenName !== "attendance") return;
  renderLessonContent(active);
  const pupils = [...active.pupils].sort(sortPupils);
  $("groupHeading").textContent = group.name;
  $("sessionInfo").textContent = prettyDate(active.date)+" · "+active.title;
  const lessonActions=$("lessonActions");
  if (lessonActions.dataset.session!==active.id || lessonActions.dataset.cancelled!==String(!!active.cancelled)) {
    if (lessonActions.dataset.session!==active.id) $("lessonContentPanel").open=false;
    lessonActions.dataset.session=active.id;
    lessonActions.dataset.cancelled=String(!!active.cancelled);
    lessonActions.replaceChildren(lessonActionMenu("Aktionen zur Sportstunde",()=>{
      const session=state.sessions.find(session=>session.id===active.id);
      return session ? {session} : null;
    }));
  }
  $("undoCancellation").hidden=!active.cancelled;
  $("undoCancellation").onclick=()=>undoCancellation(active);
  const review=$("reviewAttendance");
  $("reviewDock").hidden=!!active.cancelled;

  review.setAttribute("aria-pressed",String(!!active.reviewed));
  review.textContent=active.reviewed ? "✓ Anwesenheit geprüft" : "Anwesenheit geprüft";
  review.onclick=()=>run(()=>commit(data=>{
    const session=data.sessions.find(s=>s.id===active.id);
    if (!session || session.cancelled || JSON.stringify(session.entries)!==JSON.stringify(active.entries)) throw Error("Die Anwesenheitsliste wurde geändert. Bitte erneut prüfen.");
    session.reviewed=!active.reviewed;
  }));
  if (active.cancelled) {performanceOpen=false;plannerMode="";}
  $("lessonModes").hidden=!!active.cancelled;
  const mode=plannerMode || (performanceOpen ? "performance" : "attendance");
  for (const choice of ["attendance","performance","teams","tournament"]) {
    const button=$(choice+"Mode");
    button.setAttribute("aria-pressed",String(choice===mode));
    button.onclick=()=>{
      performanceOpen=choice==="performance";
      plannerMode=["teams","tournament"].includes(choice) ? choice : "";
      render();
      const tabs=$("lessonModes");
      const bounds=tabs.getBoundingClientRect(), selectedTab=button.getBoundingClientRect();
      if (selectedTab.left<bounds.left) tabs.scrollLeft+=selectedTab.left-bounds.left;
      if (selectedTab.right>bounds.right) tabs.scrollLeft+=selectedTab.right-bounds.right;
    };
  }
  $("attendancePanel").hidden=mode!=="attendance";
  $("performancePanel").hidden=mode!=="performance";
  $("plannerPanel").hidden=!plannerMode;
  if (plannerMode) {renderTeamPlanner(active);return;}
  if (performanceOpen) {renderPerformances(active);return;}
  const roster = $("roster");
  roster.replaceChildren();
  $("reviewState").hidden=!!active.cancelled;
  if (active.cancelled) {
    $("message").textContent = "Einheit entfallen"+(active.note ? " · "+active.note : "")+". Keine Anwesenheitswertung.";
    return;
  }
  const counts=attendanceCounts(pupils,active.entries);
  $("message").replaceChildren(
    node("span",counts.present+"/"+pupils.length+" anwesend"),
    node("span",counts.active+" aktiv","countActive"),
    node("span",counts.inactive+" nicht aktiv","countInactive")
  );
  if (active.note) $("message").append(node("span",active.note));
  const reviewState=$("reviewState");
  reviewState.textContent=active.reviewed ? "Kontrolle abgeschlossen" : "Kontrolle offen";
  reviewState.dataset.review=active.reviewed ? "done" : "open";

  for (const cls of new Set(pupils.map(p => p[1]))) {
    const section = node("section",undefined,"group attendanceClass");
    const header = node("div",undefined,"classBand");
    header.dataset.pastel=classColor(cls);
    const members = pupils.filter(p => p[1] === cls);
    header.append(node("h2",cls||"Ohne Klasse"),node("span",members.length===1 ? "1 Person" : members.length+" Personen","classCount"));
    section.append(header);
    for (const [id,,last,first] of members) {
      const row = node("div",undefined,"row compactPupil");
      const flags = node("div",undefined,"flags");

      const entry = active.entries[id];
      for (const [key,label] of [["absent",entry.absent ? "Abwesend" : "Anwesend"],["inactive","Nicht aktiv"],["kit","Turnzeug vergessen"]]) {
        const btn = node("button");
        const symbol=key==="absent" ? (entry.absent ? "absent" : "present") : key;
        const icon=node("span",undefined,"flagIcon");
        icon.append(appIcon(symbol));
        btn.append(icon);
        btn.dataset.flag=symbol;
        btn.title=label;
        btn.setAttribute("aria-label",first+" "+last+" · "+label);
        btn.setAttribute("aria-pressed",String(key === "absent" ? !entry.absent : entry[key]));
        btn.disabled = key !== "absent" && entry.absent;
        btn.onclick = () => run(async () => {
          await commit(data => {
            const record = data.sessions.find(s => s.id === active.id);
            if (record?.cancelled) throw Error("Diese Einheit ist entfallen.");
            const target = record?.entries[id];
            if (!target) throw Error("Diese Einheit wurde inzwischen ersetzt.");
            if (target[key] !== entry[key] || target.absent !== entry.absent ||
                (key === "absent" && (target.kit !== entry.kit || target.inactive !== entry.inactive))) {
              throw Error("Status inzwischen geändert. Bitte Liste erneut prüfen.");
            }
            if (key === "absent") Object.assign(target,present(),{absent:!target.absent});
            else if (!target.absent) target[key] = !target[key];
          });
          const current = [...$("roster").querySelectorAll("button")];
          current[pupils.findIndex(p => p[0] === id)*3+["absent","inactive","kit"].indexOf(key)]?.focus({preventScroll:true});
        });
        flags.append(btn);
      }
      const name=node("strong",last+" "+first);
      if (isSportExempt(id,active.date)) {
        name.append(" ",node("span","Befreit","exemptionBadge"));
      }
      const labels = [];
      if (entry.absent) labels.push("Abwesend");
      if (entry.inactive) labels.push("Nicht aktiv");
      if (entry.kit) labels.push("Turnzeug vergessen");
      if (labels.length) name.append(node("small",labels.join(" · "),"mobileStatus mobileOnly"));
      row.append(name,flags);
      section.append(row);
    }
    roster.append(section);
  }
}
function run(fn) { return Promise.resolve().then(fn).catch(err => {
  const msg = "Vorgang fehlgeschlagen. "+err.message;
  (screenName==="profile" && !$("profileDataPanel").hidden ? $("personError") : $("promoteDialog").open ? $("promotionError") : $("planDialog").open ? $("planError") : localPopover?.panel===$("statusPopover") ? $("statusError") : $("groupEditor").open ? $("groupError") : $("files").open ? $("preview") : $("create").open ? $("createError") : $("appError")).textContent = msg;
}); }
async function start() {
  db = await openDatabase();
  state=await transaction();
  if (!state.emilDemoHistory2026) state=await transaction(addEmilDemoHistory);
  if (!state.emilFitExamples2026) state=await transaction(addEmilFitExamples);
  if (!state.athleticsYearEntered) state=await transaction(enterAthleticsYear);
  if (state.sportOffers?.researchR01Installed!==true) state=await transaction(sportOffers.installResearchCatalog);
  render();
  if (changes) changes.onmessage = () => run(refresh);
  window.addEventListener("focus",() => run(refresh));
  setupGroups();
  setupLocalPopovers();
  setupSchedule();
  $("groups").onchange = e => { currentGroupId = e.target.value; selected = null; render(); };
  mobileUI.setup();
  setupViews();

  $("createForm").onsubmit = e => {
    e.preventDefault();
    run(async () => {
      let id;
      const date = $("date").value, title = $("title").value.trim();
      const groupId = $("createGroup").value;
      await commit(data => {
        const group = data.groups.find(g=>g.id===groupId);
        if (!group?.pupils.length) throw Error("Die Gruppe enthält keine Personen.");

        const count = data.sessions.filter(s => s.groupId === groupId && s.date === date).length;
        const session = newSession(group,date,title || "Zusatzstunde "+(count+1));
        id=session.id; data.sessions.push(session);
      });
      $("create").close(); openAttendance(groupId,id);
    });
  };
  document.querySelectorAll("[data-close]").forEach(btn => btn.onclick = () => btn.closest("dialog").close());

  setupTransfer();
}
run(start);
prepareOffline();
