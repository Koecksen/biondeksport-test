"use strict";

const mobileUI = (() => {
  const small = matchMedia("(max-width: 960px)");
  const focusCard = node("section", undefined, "mobileFocus mobileOnly");
  const search = node("input", undefined, "mobileOnly");
  search.type = "search";
  search.placeholder = "Mitglieder suchen";
  search.setAttribute("aria-label", search.placeholder);

  function filterRows() {
    const term = search.value.trim().toLocaleLowerCase("de");
    for (const section of $("groupList").querySelectorAll(".groupClass")) {
      for (const row of section.querySelectorAll(".groupMember")) {
        row.hidden = !row.querySelector(".groupProfileLink").textContent.toLocaleLowerCase("de").includes(term);
      }
      section.hidden = !section.querySelector(".groupMember:not([hidden])");
    }
  }
  search.oninput = filterRows;

  function lessonState(item, now) {
    if (item.session?.cancelled || !item.time) return "";
    const title = item.session?.title ?? slotTitle(item.slot);
    const end = /–(\d\d:\d\d)$/.exec(title)?.[1] ??
      schoolPeriods.find(([start]) => start === item.time)?.[1];
    if (item.time > now) return "Nächste Stunde";
    return end && now < end ? "Jetzt" : "";
  }

  let editingMember;
  function update() {
    if (screenName!=="groups" || search.dataset.group!==currentGroupId || !small.matches) editingMember=null;
    if (!state) return;
    if (screenName === "groups") {
      if (search.dataset.group !== currentGroupId || !small.matches) search.value = "";
      search.dataset.group = currentGroupId;
      $("groupList").querySelector(".groupRoster")?.before(search);
      for (const row of $("groupList").querySelectorAll(".groupMember")) {
        let button=row.querySelector(".mobileOnly");
        if (!button) {
          button=disclosure(row,"Stammdaten");
          button.addEventListener("click",()=>{
            editingMember=row.classList.contains("mobileExpanded") ? row.dataset.member : null;
            for (const other of $("groupList").querySelectorAll(".groupMember.mobileExpanded")) {
              if (other===row) continue;
              other.classList.remove("mobileExpanded");
              other.querySelector(".mobileOnly").setAttribute("aria-expanded","false");
            }
          });
          row.querySelector(".groupIdentity").append(button);
        }
        row.classList.toggle("mobileExpanded",editingMember===row.dataset.member);
        button.setAttribute("aria-expanded",String(row.classList.contains("mobileExpanded")));
      }
      filterRows();
    }
    if (!small.matches) return;
    if (screenName === "attendance") {
      const current = document.querySelector('#mobileNavigation [aria-current="page"]');
      current?.removeAttribute("aria-current");
      $("mobileMore").classList.remove("current");
      document.querySelector('#mobileNavigation [data-nav="tabToday"]').setAttribute("aria-current","page");
    }
    if (!["home","today"].includes(screenName)) return;
    const date = todayLocal();
    const now = new Date().toTimeString().slice(0,5);
    if (screenName === "today") {
      let upcoming=false;
      for (const card of $("todayList").querySelectorAll("[data-period]")) {
        const [start,end] = card.dataset.period.split("/");
        const next=!upcoming && card.closest(".dashboardDay")?.dataset.date===date && start>now;
        if (next) upcoming=true;
        card.classList.toggle("nextLesson",next);
        card.classList.toggle("currentLesson",card.closest(".dashboardDay")?.dataset.date === date && start <= now && now < end);
      }
      return;
    }
    const items = agendaItems(date, null, schoolYearOf(date)).filter(i => !i.session?.cancelled);
    const item = items.find(i => lessonState(i,now) === "Jetzt") ??
      items.find(i => lessonState(i,now) === "Nächste Stunde") ??
      items.find(i => !i.session?.reviewed);
    const heading = node("p",weekdayHeading.format(new Date(date+"T12:00:00")));
    focusCard.replaceChildren(heading);
    if (!item) {
      focusCard.append(node("strong",items.length ? "Alle Kontrollen abgeschlossen" : "Heute keine Sportstunde"));
      return;
    }
    const {group,session,time} = item;
    heading.append(node("span",lessonState(item,now) || "Kontrolle offen"));
    focusCard.append(node("strong",[time,group.name].filter(Boolean).join(" · ")));
    const count = session ? attendanceCounts(session.pupils,session.entries).present+"/"+session.pupils.length+" anwesend" : group.pupils.length+" Personen";
    focusCard.append(node("div",count+" · "+(session?.reviewed ? "Geprüft" : "Offen")));
    const actions = node("div",undefined,"mobileActions");
    for (const [mode,label] of [["attendance","Anwesenheit"],["performance","Leistungen"],["teams","Teams"]]) {
      const button = node("button",label);
      button.disabled = !session && !group.pupils.length;
      button.onclick = async () => {
        for (const control of actions.children) control.disabled = true;
        selectedYear = group.schoolYear;
        await openAgendaItem(item);
        if (screenName === "attendance" && mode !== "attendance") $(mode+"Mode").click();
        else if (screenName === "home") update();
      };
      actions.append(button);
    }
    focusCard.append(actions);
  }

  // Only change column visibility. The table owns validation, focus order and writes.
  let lesson, testId, known=[], single=true;
  const toggle=node("button",undefined,"mobileOnly");
  const picker=node("select",undefined,"mobileOnly quickPicker");
  picker.setAttribute("aria-label","Einzeltest auswählen");
  const next=node("button","Weiter ↓","mobileOnly quickNext");
  next.onpointerdown=event=>event.preventDefault();
  function setAdvance(fn) { next.onclick=fn; }
  function results(session,tests,table) {
    const ids=tests.map(t=>t.id);
    if (lesson!==session.id) {
      lesson=session.id;
      known=[];
      single=true;
    }
    const added=ids.find(id=>!known.includes(id));
    testId=added ?? (ids.includes(testId) ? testId : ids[0]);
    known=ids;
    const panel=$("performancePanel");
    toggle.hidden=!table;
    picker.replaceChildren(...tests.map(t=>new Option(t.name,t.id)));
    function display() {
      toggle.textContent=single ? "Alle Tests" : "Einzeltest";
      picker.hidden=!single || !table;
      panel.classList.toggle("singleResult",single && !!table);
      if (!table) return;
      picker.value=testId;
      const col=ids.indexOf(testId)+1;
      for (const row of table.rows) {
        if (row.classList.contains("resultClass")) continue;
        row.querySelector(".chosenTest")?.classList.remove("chosenTest");
        row.cells[col].classList.add("chosenTest");
      }
      if (small.matches && single) $("resultList").scrollLeft=0;
    }
    setAdvance(null);
    table?.tHead.rows[0].cells[0].append(next);
    picker.onchange=()=>{
      const invalid=table.querySelector(":invalid");
      if (invalid) {
        picker.value=testId;
        invalid.focus();
        invalid.reportValidity();
        return;
      }
      next.onclick=null;
      testId=picker.value;
      display();
    };
    toggle.onclick=()=>{
      next.onclick=null;
      const invalid=table.querySelector(":invalid");
      if (invalid && !single) {
        testId=ids[invalid.closest("td").cellIndex-1];
      }
      single=!single;
      display();
      invalid?.focus();
    };
    display();
  }
  function disclosure(container,label) {
    const button=node("button",label,"mobileOnly");
    button.setAttribute("aria-expanded","false");
    button.onclick=()=>button.setAttribute("aria-expanded",String(container.classList.toggle("mobileExpanded")));
    return button;
  }
  function setup() {
    $("addTest").before(toggle);
    $("startedTests").before(picker);
    const filters=$("pupilDashboardYear").parentElement;
    $("pupilDashboardYear").after(disclosure(filters,"Filter & Berichte"));
    const bar=$("libraryCount").parentElement;
    $("libraryCount").after(disclosure(bar,"Ansicht & Sortierung"));
    $("homeTitle").after(focusCard);
    // Keep an invalid measurement on screen until corrected or explicitly discarded.
    document.addEventListener("click",event => {
      if (!small.matches || screenName !== "attendance" || !performanceOpen) return;
      if (event.target.closest("#addTest,#testPicker")) {
        const invalid=document.querySelector("#resultList :invalid");
        if (invalid) {
          event.preventDefault();
          event.stopImmediatePropagation();
          invalid.focus();
          invalid.reportValidity();
          return;
        }
      }
      if (!event.target.closest("#mobileNavigation button,#back,#lessonModes button,#startedTests button")) return;
      const invalid = document.querySelector("#resultList :invalid");
      if (invalid && !confirm("Ungespeicherte Eingabe verwerfen und wechseln?")) {
        event.preventDefault();
        event.stopImmediatePropagation();
        invalid.focus();
      } else if (invalid) {
        for (const field of document.querySelectorAll("#resultList :invalid")) field.setCustomValidity("");
      }
    },true);
    const timer = node("button","Uhr");
    timer.dataset.nav = "tabTimers";
    $("mobileMore").before(timer);
    small.addEventListener("change",update);
    setInterval(() => {
      if (!document.hidden && small.matches && ["home","today"].includes(screenName)) update();
    },30000);
    const viewport = window.visualViewport;
    function keyboard() {
      const open = viewport && viewport.scale === 1 && innerHeight-viewport.height > 100 &&
        document.activeElement?.matches("textarea,input,select");
      document.body.classList.toggle("mobileKeyboard",!!open);
      if (open) document.activeElement.scrollIntoView({block:"nearest"});
    }
    viewport?.addEventListener("resize",keyboard);
    document.addEventListener("focusout",() => requestAnimationFrame(keyboard));
    const gallery = $("libGalleryImage");
    const zoom = node("button","2×","mobileOnly");
    function toggleZoom(active) {
      gallery.classList.toggle("mobileZoom",active);
      zoom.setAttribute("aria-pressed",String(active));
      zoom.textContent = active ? "1×" : "2×";
    }
    zoom.onclick = () => toggleZoom(!gallery.classList.contains("mobileZoom"));
    $("libGalleryClose").before(zoom);
    $("libGallery").addEventListener("close",() => toggleZoom(false));

    const scene = $("hallScene");
    const pan = node("button","Ausschnitt vergrößern","mobileOnly");
    pan.setAttribute("aria-pressed","false");
    pan.onclick = () => {
      const active = scene.classList.toggle("mobilePan");
      pan.setAttribute("aria-pressed",String(active));
      pan.textContent = active ? "Zurück zur Bearbeitung" : "Ausschnitt vergrößern";
    };
    scene.before(pan);
    small.addEventListener("change",() => {
      if (!small.matches && scene.classList.contains("mobilePan")) pan.click();
    });
    scene.addEventListener("pointerdown",event => {
      if (!small.matches) return;
      if (scene.classList.contains("mobilePan") ||
          (event.target.closest('[data-action="delete"]') && !confirm("Auswahl löschen?"))) {
        event.stopImmediatePropagation();
      }
    },true);
    const dialog=$("hallPresentation");
    const toolbar=node("div",undefined,"mobileOnly hallMobileTools");
    const layout=document.querySelector("#hallEditor .hallLayout");
    for (const [label,id,control] of [["Geräte","hallSidebar","hallPaletteToggle"],["Inspektor","hallInspectorPane","hallInspectorToggle"]]) {
      const button=node("button",label);
      button.setAttribute("aria-controls",id);
      button.onclick=()=>{
        layout.dataset.pane=layout.dataset.pane===id ? "" : id;
        if (layout.dataset.pane && $(control).getAttribute("aria-expanded")==="false") $(control).click();
        for (const b of toolbar.querySelectorAll("[aria-controls]"))
          b.setAttribute("aria-pressed",String(b.getAttribute("aria-controls")===layout.dataset.pane));
      };
      toolbar.append(button);
    }
    const focus=node("button","Vollbild");
    focus.onclick=()=>$("hallPresent").click();
    toolbar.append(focus);
    layout.before(toolbar);
    for (const [label,id] of [["Pläne","hallBack"],["PNG","hallPng"],["Bearbeiten","hallExit"]]) {
      const b=node("button",label,"mobileOnly");
      b.onclick=()=>{
        if (id!=="hallPng") dialog.close();
        if (id!=="hallExit") $(id).click();
        if (id==="hallPng") $("hallOutputForm").elements.camera.value=$("hallPresentationCamera").value;
      };
      $("hallExit").before(b);
    }
    const preview = $("hallPresentationScene");
    const rotate=node("button","Drehen","mobileOnly");
    const portrait=matchMedia("(orientation: portrait)");
    let turned=false;
    function orient() {
      const svg=preview.firstElementChild;
      if (!svg || !dialog.open) return;
      const drawing=svg.firstElementChild;
      const active=small.matches && turned;
      if (!svg.dataset.bounds) svg.dataset.bounds=svg.getAttribute("viewBox");
      const [x,y,w,h]=svg.dataset.bounds.split(" ").map(Number);
      svg.style.aspectRatio=active ? h+"/"+w : w+"/"+h;
      svg.removeAttribute("height");
      svg.setAttribute("viewBox",active ? [-y-h,x,h,w].join(" ") : svg.dataset.bounds);
      if (active) drawing.setAttribute("transform","rotate(90)");
      else drawing.removeAttribute("transform");
      rotate.setAttribute("aria-pressed",String(active));
    }
    function fitPlan() {
      turned=portrait.matches && $("hallPresentationCamera").value==="top";
      orient();
    }
    rotate.onclick=()=>{turned=!turned;orient();};
    $("hallPresent").addEventListener("click",()=>{
      if (preview.classList.contains("mobilePan")) enlarge.click();
      preview.scrollTo(0,0);
      fitPlan();
    });
    $("hallPresentationCamera").addEventListener("change",fitPlan);
    $("hallPresentationLabels").addEventListener("change",orient);
    portrait.addEventListener("change",fitPlan);
    small.addEventListener("change",fitPlan);
    $("hallExit").before(rotate);
    const enlarge = node("button","2×","mobileOnly");
    enlarge.onclick = () => {
      const zoomed=preview.classList.toggle("mobilePan");
      enlarge.textContent=zoomed ? "1×" : "2×";
      preview.scrollTo((preview.scrollWidth-preview.clientWidth)/2,(preview.scrollHeight-preview.clientHeight)/2);
    };
    $("hallPresentationCamera").parentElement.after(enlarge);
    dialog.addEventListener("close",()=>{
      if (dialog.open) return;
      if (preview.classList.contains("mobilePan")) enlarge.click();
      preview.scrollTo(0,0);
    });
  }
  return {setup,update,lessonState,results,setAdvance};
})();
