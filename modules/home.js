"use strict";

const homeSections = [
  ["Unterricht", [
    ["today","tabToday","Tagesübersicht","Stundenplan und Anwesenheit","salbei"],
    ["library","tabLibrary","Unterrichtsbibliothek","Spiele, Übungen und Stundenbilder","himmel"],
    ["hall","tabHall","Hallenplaner","Hallenaufbauten und gespeicherte Pläne","lavendel"]
  ]],
  ["Verwaltung", [
    ["groups","tabGroups","Gruppen","Sportgruppen und Klassenlisten","aprikose"],
    ["people","tabPeople","SchülerInnen","Profile, Merkmale und Befreiungen","rose"],
    ["tests","tabTests","Leistungstests","Ergebnisse und Bestleistungen","butter"]
  ]],
  ["Werkzeuge", [
    ["timers","tabTimers","Uhren","Stoppuhr, Countdown und Intervalle","tuerkis"],
    ["tournaments","tabTournaments","Turnierplaner","Teams, Spielpläne und Ergebnisse","butter"],
    ["offers","tabOffers","Externe Sportangebote","Sportstätten, Workshops und Ausflüge","tuerkis"]
  ]]
];
const homeAreas = homeSections.flatMap(([,areas])=>areas);

// All navigation icons use a shared 24 × 24 grid and the same stroke.
const trophyPath="M6 3h12v5a6 6 0 0 1-12 0ZM6 5H3v2a5 5 0 0 0 5 5M18 5h3v2a5 5 0 0 1-5 5M12 14v6m-5 1h10";
const appIconPaths = {
  back:"m14 6-6 6 6 6", forward:"m10 6 6 6-6 6",
  trophy:trophyPath,
  tournaments:trophyPath,
  rise:"M5 18 18 5M6 5h12v12",fall:"M5 6l13 13M6 19h12V7",
  hourglass:"M6 3h12M6 21h12M8 3v3a5 5 0 0 0 2 4l2 2 2-2a5 5 0 0 0 2-4V3M8 21v-3a5 5 0 0 1 2-4l2-2 2 2a5 5 0 0 1 2 4v3",
  repeat:"M4 11a8 8 0 0 1 14-5l2 2m0-5v5h-5M20 13a8 8 0 0 1-14 5l-2-2m0 5v-5h5",
  roundPlay:"m8 5 12 7-12 7Z",
  roundPause:"M9 5v14m6-14v14",
  roundReset:"M4 10a8 8 0 1 1 1 7M4 4v6h6",
  roundSettings:"M4 7h6m4 0h6M4 17h10m4 0h2M10 4v6m4 4v6",
  plus: "M12 5v14M5 12h14",
  home: "M3 11 12 3l9 8 M5 10v10h5v-6h4v6h5V10",
  today: "M7 3v4m10-4v4M3 10h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z M8 14h2m4 0h2m-8 3h2",
  library: "M12 6v15M3 4h4a5 5 0 0 1 5 3 5 5 0 0 1 5-3h4v15h-4a6 6 0 0 0-5 2 6 6 0 0 0-5-2H3Z",
  offers: "M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  hall: "M3 3h18v18H3z M3 11h7V3m5 18v-6h6 M10 7h3m-6 4v4",
  groups: "M3 20v-2a4 4 0 0 1 4-4h5a4 4 0 0 1 4 4v2 M20 20v-2a4 4 0 0 0-3-4 M13 5a4 4 0 0 1 0 7 M12 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z",
  people: "M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  tests: "M4 4v16h16 M8 15l4-5 4 2 5-6 M17 6h4v4",
  timers: "M9 2h6m-3 0v3m6 2 2-2m-8 5v4l3 2 M20 13a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
  transfer: "M20 6c0 2-4 3-8 3S4 8 4 6s4-3 8-3 8 1 8 3Z M4 6v12c0 2 4 3 8 3s8-1 8-3V6 M4 12c0 2 4 3 8 3s8-1 8-3",
  present: "m5 12 4 4L19 6",
  absent: "m6 6 12 12M18 6 6 18",
  inactive: "M3 20v-2a4 4 0 0 1 4-4h5 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z M15 14h6",
  kit: "m8 4-5 3 2 5 3-1v9h8v-9l3 1 2-5-5-3a4 4 0 0 1-8 0Z",
  more: "M5 12h.1m6.9 0h.1m6.9 0h.1",
  collapse: "M9 4v16 M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"
};
function appIcon(name) {
  const ns="http://www.w3.org/2000/svg";
  const svg=document.createElementNS(ns,"svg");
  const path=document.createElementNS(ns,"path");
  svg.setAttribute("viewBox","0 0 24 24");
  svg.setAttribute("aria-hidden","true");
  svg.setAttribute("focusable","false");
  svg.classList.add("appIcon");
  path.setAttribute("d",appIconPaths[name]);
  svg.append(path);
  return svg;
}

function setupHome() {
  $("tabHome").onclick=()=>{showView("home");$("homeTitle").focus();};
  $("navTransfer").onclick=()=>$("transfer").click();
  $("mobileMore").onclick=()=>$("moreNavigation").showModal();

  const toggle=$("navToggle");
  toggle.append(appIcon("collapse"));
  const storageKey="biondeksport-navigation-collapsed";
  const setCollapsed=collapsed=>{
    document.body.classList.toggle("appNavCollapsed",collapsed);
    toggle.setAttribute("aria-expanded",String(!collapsed));
    const label=collapsed ? "Seitenleiste ausklappen" : "Seitenleiste einklappen";
    toggle.setAttribute("aria-label",label);
    toggle.title=label;
  };
  try { setCollapsed(localStorage.getItem(storageKey)==="true"); } catch {}
  toggle.onclick=()=>{
    const collapsed=toggle.getAttribute("aria-expanded")==="true";
    setCollapsed(collapsed);
    try { localStorage.setItem(storageKey,String(collapsed)); } catch {}
  };

  for (const [key,id,,,color] of [["home","tabHome"],...homeAreas,["transfer","navTransfer"],["more","mobileMore"]]) {
    const target=$(id);
    for (const button of [target,...document.querySelectorAll('[data-nav="'+id+'"]')]) {
      const label=button.textContent.trim();
      button.replaceChildren(appIcon(key),node("span",label,"appNavLabel"));
      if (target===button) button.title=label;
      if (color) button.dataset.areaColor=color;
      if (target===button) continue;
      button.onclick=()=>{
        if ($("moreNavigation").open) $("moreNavigation").close();
        if (id==="tabTimers" && screenName==="attendance" && !$("lessonModes").hidden) $("lessonTimer").click();
        else target.click();
        if (id==="navTransfer") return;
        const heading=document.querySelector("main > section:not([hidden]) h1");
        if (heading) {
          heading.tabIndex=-1;
          heading.focus({preventScroll:true});
        }
      };
    }
  }

  $("homeCards").replaceChildren(...homeSections.map(([title,areas])=>{
    const section=node("section",undefined,"homeSection");
    const grid=node("div",undefined,"homeGrid");
    for (const [key,id,name,description,color] of areas) {
      const button=node("button",undefined,"homeCard");
      button.type="button";
      button.dataset.homeTarget=id;
      const icon=node("span",undefined,"homeIcon");
      icon.dataset.areaColor=color;
      icon.append(appIcon(key));
      button.append(icon,node("strong",name),node("span",description,"homeDescription"));
      button.onclick=()=>$(id).click();
      grid.append(button);
    }
    section.append(node("h2",title),grid);
    return section;
  }));
}

function renderAppNavigation(current) {
  for (const [key,id] of [["home","tabHome"],...homeAreas]) {
    const active=current===key;
    for (const control of [$(id),...document.querySelectorAll('[data-nav="'+id+'"]')]) {
      if (active) control.setAttribute("aria-current","page");
      else control.removeAttribute("aria-current");
    }
  }
  $("mobileMore").classList.toggle("current",["offers","hall","groups","people","tests","tournaments"].includes(current));
}
