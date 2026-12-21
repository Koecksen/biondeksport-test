"use strict";

const teachingLibrary = (() => {
  let catalog, loading, currentId, scrollTop = 0, limit = 24, listMode = false;
  let showDrafts = false;
  const visibleEntries = () => showDrafts ? catalog.entries : catalog.entries.filter(entry => entry.status !== "entwurf");
  const isDraft = entry => entry.status === "entwurf";
  const draftBadge = () => node("span","Entwurf","libDraftBadge");
  const facets = [];
  const stock = new Map();
  const normalize = text => text.toLocaleLowerCase("de")
    .replace(/ä|ae/g, "a").replace(/ö|oe/g, "o").replace(/ü|ue/g, "u").replace(/ß/g, "ss")
    .normalize("NFD").replace(/\p{M}/gu, "");
  const directory = id => "library/items/" + id + "/";
  const button = (text, action, cls) => {
    const el = node("button", text, cls);
    el.onclick = action;
    return el;
  };

  let page = "home", scope = "all", origin = "browse", mode, editing, short = false;
  const pageIds = {home:"libHome",browse:"libraryBrowse",collections:"libCollections",detail:"libraryDetail"};
  const titles = {all:"Alle Inhalte",fav:"Favoriten",recent:"Zuletzt geöffnet",collections:"Meine Sammlungen"};
  const typeNames = {spiel:"Spiele",uebung:"Übungen",reihe:"Übungsreihen",stationen:"Stationen",parcours:"Parcours",stunde:"Stundenbilder"};
  const symbols = {all:"▤",fav:"☆",recent:"◷",collections:"▣",spiel:"♧",uebung:"∿",reihe:"≋",stationen:"⊞",parcours:"⤳",stunde:"▤"};
  const colors = ["Salbei","Himmelblau","Sand","Lavendel","Aprikose","Türkis"];
  const defaults = () => ({favorites:[], recent:[], collections:[], mode:null});
  const personal = () => state.libraryPersonal ?? defaults();
  const edit = fn => commit(data => fn(data.libraryPersonal ??= defaults()));
  function show(pageName) {
    page = pageName;
    for (const [key,id] of Object.entries(pageIds)) $(id).hidden = page !== key;
    window.scrollTo(0,0);
  }
  const paths={
    clock:"M12 3a9 9 0 1 0 .01 0z M12 7v5l-3 2",
    grade:"m2 9 10-5 10 5-10 5z M6 11v5c3 3 9 3 12 0v-5",
    timer:"M12 6a8 8 0 1 0 .01 0z M9 2h6 M12 10v4",
    place:"M12 22s7-6 7-12a7 7 0 1 0-14 0c0 6 7 12 7 12z M12 7a3 3 0 1 0 .01 0z",
    phase:"M5 21V4c5-4 9 4 14 0v10c-5 4-9-4-14 0",
    target:"M12 2a10 10 0 1 0 .01 0z M12 6a6 6 0 1 0 .01 0z M12 10a2 2 0 1 0 .01 0z",
    play:"M12 3a9 9 0 1 0 .01 0z m-2 5 5 4-5 4z",
    rules:"m2 6 2 2 3-4 M10 6h12 M3 13l1 1 3-4 M10 12h12 M3 19l1 1 3-4 M10 18h12",
    plan:"m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16 M15 5v16",
    skills:"m13 2-9 12h7l-1 8 10-13h-7z",
    adjustments:"M3 6h7m4 0h7M10 3v6 M3 12h12m4 0h2m-6-3v6 M3 18h3m4 0h11M6 15v6",
    equipment:"M3 7l9-4 9 4v11l-9 4-9-4z M3 7l9 4 9-4 M12 11v11",
    difficulty:"M4 20v-4h5v-4h5V8h6v12z",
    warning:"M12 3 2 21h20z M12 9v5 M12 17v.5",
    "▤":"M4 4h3v16H4z M10 4h3v16h-3z M15 5l3-1 4 15-3 1z",
    "☆":"m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9z",
    "◷":"M3 11a9 9 0 1 1 2 7 M3 6v5h5 M12 7v5l3 2",
    "▣":"M3 7h7l2-3h8v15H3z",
    "♧":"M3 20c0-6 10-6 10 0 M13 14c4-2 8 0 8 5 M10 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M18 9a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0",
    "∿":"M4 4h16v16H4z M5 13h3l2-4 3 7 2-5h4",
    "≋":"m3 11 4-6h10l4 6z M5 15h14 M7 19h10",
    "⊞":"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
    "⤳":"M5 18c0-5 11-2 11-7s-9-1-8-5 M7 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0 M20 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0"
  };
  function icon(symbol) {
    const wrap=node("span",undefined,"libIcon");
    wrap.setAttribute("aria-hidden","true");
    const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
    svg.setAttribute("viewBox","0 0 24 24");
    const path=document.createElementNS(svg.namespaceURI,"path");
    path.setAttribute("d",paths[symbol] || paths["▣"]);
    svg.append(path);wrap.append(svg);return wrap;
  }
  function tile(label,symbol,action,index) {
    const el = button(undefined,action,"libTile");
    el.append(icon(symbol),node("span",label));
    if (index !== undefined) el.dataset.tint = index % colors.length;
    return el;
  }
  function homeRow(entry) {
    const el = button(undefined,()=>openEntry(entry),"libHomeRow");
    el.dataset.entry = entry.id;
    el.append(icon(symbols[entry.type]),node("strong",entry.title),node("small",catalog.taxonomy.types[entry.type]+(entry.minutes ? " · "+entry.minutes+" min" : "")),isDraft(entry)?draftBadge():node("span","›"));
    return el;
  }
  function home() {
    currentId = null;
    show("home");
    if (!catalog) return;
    $("libHomeSearch").value="";
    $("libShortcuts").replaceChildren(...Object.entries(titles).map(([id,label])=>tile(label,symbols[id],()=>id==="collections"?collections():browse(id))));
    const types=Object.entries(catalog.taxonomy.types);
    $("libTypes").replaceChildren(...types.map(([id,label],i)=>tile(typeNames[id] || label,symbols[id] || "◇",()=>browse("all","libraryType",id),i)));
    $("libAreas").replaceChildren(...catalog.taxonomy.areaTags.filter(id=>visibleEntries().some(e=>e.expanded.includes(id))).map(id=>button(catalog.taxonomy.tags[id][0],()=>browse("all","libraryArea",id))));
    const newest=visibleEntries().filter(e=>e.added).sort((a,b)=>b.added.localeCompare(a.added));
    $("libNewRows").replaceChildren(...newest.slice(0,3).map(homeRow));
    const last=personal().recent.map(r=>visibleEntries().find(e=>e.id===r.id)).find(Boolean);
    $("libPersonalRows").replaceChildren(...(last?[node("h2","Zuletzt geöffnet"),homeRow(last)]:[]));
  }
  function browse(id,host,value) {
    scope=id;
    show("browse");
    $("libraryTitle").textContent=titles[id] || personal().collections.find(c=>c.id===id)?.name || "Sammlung";
    $("libWipe").hidden=id!=="recent";
    $("libSort").value=id==="recent"?"recent":"rank";
    for (const filter of $("libFilters").querySelectorAll('details[name="library-filter"]')) filter.open = false;
    clear();
    if (host) {
      const facet=facets.find(f=>f.host===host);
      const input=facet.controls.get(value);
      input.checked=true; input.onchange();
    }
  }
  function star(entry) {
    const active=personal().favorites.includes(entry.id);
    const el=button(active?"★":"☆",()=>run(async()=>{
      await edit(p=>{p.favorites=p.favorites.includes(entry.id)?p.favorites.filter(id=>id!==entry.id):[...p.favorites,entry.id];});
      if (page==="detail") el.replaceWith(star(entry));
      else {results(); $("libraryResults").querySelector('[data-star="'+entry.id+'"]')?.focus();}
    }),"libStar");
    el.dataset.star=entry.id;
    el.setAttribute("aria-label",entry.title+" · Favorit");
    el.setAttribute("aria-pressed",String(active));
    return el;
  }
  function editCollection(id) {
    editing=id;
    const c=personal().collections.find(x=>x.id===id);
    $("libName").value=c?.name || "";
    $("libDesc").value=c?.description || "";
    $("libColor").value=c?.color || colors[0];
    $("libSymbol").value=c?.icon || "▣";
    $("libEdit").showModal();
  }
  function collections() {
    show("collections");
    const rows=$("libCollectionRows"); rows.replaceChildren();
    for (const c of personal().collections) {
      const row=node("div",undefined,"libCollection");
      const open=tile(c.name,c.icon,()=>browse(c.id),colors.indexOf(c.color));
      row.append(open,node("span",c.description || ""),button("Bearbeiten",()=>editCollection(c.id)),button("Löschen",()=>run(async()=>{
        if(window.confirm("Sammlung „"+c.name+"“ löschen?")) {
          await edit(p=>{p.collections=p.collections.filter(x=>x.id!==c.id);}); collections();
        }
      })));
      rows.append(row);
    }
    if(!rows.children.length) rows.append(node("p","Noch keine Sammlungen. Lege eine Sammlung für deine Unterrichtsvorbereitung an."));
  }
  function membership(entry) {
    const box=node("details",undefined,"libMembership");
    box.append(node("summary","In Sammlungen"));
    for(const c of personal().collections) {
      const row=node("label",undefined,"libCheck"), input=node("input");
      input.type="checkbox"; input.checked=c.items.includes(entry.id);
      input.onchange=()=>run(async()=>{
        const checked=input.checked;
        await edit(p=>{
          const target=p.collections.find(x=>x.id===c.id);
          if(target) target.items=checked?[...new Set([...target.items,entry.id])]:target.items.filter(id=>id!==entry.id);
        });
      });
      row.append(input,node("span",c.name)); box.append(row);
    }
    box.append(button("+ Sammlung",()=>editCollection(null)));
    return box;
  }
  function setupHome() {
    for(const el of document.querySelectorAll(".libHomeBack")) el.onclick=()=>page==="browse" && !titles[scope]?collections():home();
    $("libHomeSearch").oninput=()=>{const q=$("libHomeSearch").value;browse("all");$("librarySearch").value=q;update();};
    $("libNewest").onclick=()=>{browse("all");$("libSort").value="new";results();};
    $("libCreate").onclick=()=>editCollection(null);
    $("libCancel").onclick=()=>$("libEdit").close();
    for(const s of ["▣","☆","♧","∿","⊞","≋"]) $("libSymbol").append(new Option(s,s));
    for(const s of colors) $("libColor").append(new Option(s,s));
    $("libEditForm").onsubmit=e=>{
      e.preventDefault();
      const name=$("libName").value.trim();
      if(!name) return $("libName").focus();
      const values={name,description:$("libDesc").value.trim(),icon:$("libSymbol").value,color:$("libColor").value};
      run(async()=>{
        await edit(p=>{
          if(editing) Object.assign(p.collections.find(c=>c.id===editing),values);
          else p.collections.push({...values,id:crypto.randomUUID(),items:page==="detail"?[currentId]:[]});
        });
        $("libEdit").close();
        if(page==="detail") $("libAssignments").replaceChildren(membership({id:currentId}));
        else collections();
      });
    };
    $("libWipe").onclick=()=>run(async()=>{if(window.confirm("Verlauf leeren?")){await edit(p=>{p.recent=[];});results();}});
    $("libRange").oninput=()=>{$("libraryMinutes").value=$("libRange").value;update();};
    $("libDurationClear").onclick = () => {
      $("libraryMinutes").value = "";
      $("libDuration").querySelector("summary").focus();
      update();
    };
    setupFilterPopovers();
    $("libSort").onchange=update;
    $("libRange").max = Math.max(90, ...catalog.entries.map(entry => entry.minutes || 0));
  }
  function setupFilterPopovers() {
    const bar = $("libFilters");
    const selector = 'details[name="library-filter"]';
    const openFilter = () => bar.querySelector(selector + "[open]");
    const gap = 5, edge = 8;

    function positionFilter() {
      const open = openFilter();
      if (!open || open.id === "libraryExtra" || !$("libraryBrowse").getClientRects().length) return;
      const trigger = open.querySelector("summary").getBoundingClientRect();
      const panel = open.querySelector(".libFilterPanel");
      const bounds = bar.getBoundingClientRect();
      const {clientWidth, clientHeight} = document.documentElement;
      const below = clientHeight - trigger.bottom - gap - edge;
      const above = trigger.top - gap - edge;
      const preferredHeight = Math.min(panel.scrollHeight + 2, clientHeight * .55);
      const flip = below < preferredHeight && above > below;
      panel.style.maxHeight = Math.max(0, Math.min(preferredHeight, flip ? above : below)) + "px";
      const rect = panel.getBoundingClientRect();
      const left = Math.max(edge, Math.min(trigger.left, clientWidth - edge - rect.width));
      const top = flip ? trigger.top - gap - rect.height : trigger.bottom + gap;
      panel.style.left = left - bounds.left + "px";
      panel.style.top = top - bounds.top + "px";
    }

    for (const filter of bar.querySelectorAll(selector)) {
      filter.addEventListener("toggle", () => {
        if (filter.id === "libraryExtra") filter.querySelector("summary").setAttribute("aria-expanded", String(filter.open));
        positionFilter();
      });
    }
    window.addEventListener("resize", positionFilter);
    window.addEventListener("scroll", positionFilter, {passive:true});
    document.addEventListener("click", event => {
      if (bar.contains(event.target)) return;
      const open = openFilter();
      if (open) open.open = false;
    });
    document.addEventListener("keydown", event => {
      if (page !== "browse" || event.key !== "Escape" || event.defaultPrevented) return;
      const open = openFilter();
      if (!open) return;
      event.preventDefault();
      open.open = false;
      open.querySelector("summary").focus();
    });
  }
  function table(entries) {
    const frame=node("div",undefined,"libTableScroll"), t=node("table"), head=node("tr");
    for(const [name,order] of [["Favorit"],["Titel","az"],["Inhaltstyp"],["Sportart"],["Phase"],["Dauer","short"],["Material"],["Dokumente"]]) {
      const th=node("th"); th.scope="col";
      if(order) th.append(button(name+" ↕",()=>{const select=$("libSort");select.value=select.value===order?(order==="az"?"za":"long"):order;results();}));
      else th.textContent=name;
      head.append(th);
    }
    t.append(head);
    for(const e of entries) {
      const tr=node("tr"), name=button(e.title,()=>openEntry(e));name.dataset.entry=e.id;
      if (isDraft(e)) name.append(" ",draftBadge());
      const cells=[star(e),name,catalog.taxonomy.types[e.type],areas(e),phaseNames(e) || "—",e.minutes ? e.minutes+" min" : "—",materialText(e.material,e,e.materialKnown),e.documents.join(", ") || "—"];
      for(const value of cells){const td=node("td");td.append(value);tr.append(td);}
      t.append(tr);
    }
    frame.append(t);return frame;
  }
  const phaseNames = e => e.phases.map(id => catalog.taxonomy.phases[id]).join(", ");
  const areas=e=>e.tags.filter(id=>catalog.taxonomy.areaTags.includes(id)).map(id=>catalog.taxonomy.tags[id][0]).join(", ");

  async function read(path) {
    const response = await fetch(path);
    if (!response.ok) throw Error();
    return response.json();
  }

  function disclosure(host, title) {
    const box = node("details", undefined, "libFacet");
    const summary = node("summary", title);
    const choices = node("div", undefined, "libChoices");
    if (["libraryType", "libraryArea", "libraryPhase"].includes(host)) {
      box.setAttribute("name", "library-filter");
      choices.classList.add("libFilterPanel");
    }
    box.append(summary, choices);
    $(host).replaceChildren(box);
    return choices;
  }
  function facet(host, title, labels, values) {
    const choices = disclosure(host, title);
    const selected = new Map(), controls = new Map(), rows = new Map();
    const available = new Set(catalog.entries.flatMap(values));
    for (const [id,label] of Object.entries(labels).sort((a,b) => a[1].localeCompare(b[1], "de"))) {
      if (!available.has(id) && host!=="libraryType") continue;
      const input = node("input");
      controls.set(id,input);
      input.type = "checkbox";
      input.onchange = () => {
        if (input.checked) selected.set(id, {input,label});
        else selected.delete(id);
        update();
      };
      const row = node("label", undefined, "libCheck");
      row.append(input, node("span", label));
      rows.set(id,row);
      choices.append(row);
    }
    $(host).hidden = !choices.children.length;
    facets.push({host,title,selected,values,controls,rows});
  }

  function setupMaterial() {
    const names = new Set(catalog.entries.flatMap(entry => entry.material.map(m => m.name)));
    const choices = disclosure("libraryEquipment", "Verfügbare Geräte");
    const enable = node("input");
    enable.type = "checkbox";
    enable.id = "libraryUseStock";
    const line = node("label", undefined, "libCheck");
    line.append(enable,node("span","Nur mit meinem Bestand machbar"));
    choices.append(line);
    for (const name of [...names].sort()) {
      const row = node("label", undefined, "libStock");
      const input = node("input");
      input.type = "number";
      input.min = "0";
      input.value = "0";
      input.disabled = true;
      input.oninput = update;
      row.append(node("span",name), input);
      choices.append(row);
      stock.set(name,{input,row});
    }
    enable.onchange = () => {
      for (const {input} of stock.values()) input.disabled = !enable.checked;
      update();
    };
  }
  const basisLabels = {total:"insgesamt", person:"pro Person", pair:"pro Paar", group:"pro Kleingruppe",
    team:"pro Mannschaft", station:"pro Station", unknown:"Mengenbezug unbekannt"};
  function quantityFor(item, entry) {
    const range = entry.participants;
    const people = Number($("libGroupSize").value) || (range && range.min === range.max ? range.min : 0);
    const units = {total:1, person:people, pair:people > 0 && people % 2 === 0 ? people / 2 : 0,
      group:entry.groups, team:entry.teams, station:entry.stationCount};
    return units[item.basis] ? item.quantity * units[item.basis] : null;
  }
  function materialText(items, entry, known, compact=false) {
    if (!known) return "Materialbedarf unbekannt";
    if (!items.length) return "Ohne Geräte";
    return items.map(item => {
      const rule = item.quantity + " × " + item.name + " " + basisLabels[item.basis];
      const total = quantityFor(item, entry);
      if (item.basis === "total") return compact ? item.quantity + " × " + item.name : rule;
      if (total !== null) return rule + " (" + total + " insgesamt)";
      const reason = {pair:"vollständige Paare klären", person:"Teilnehmerzahl fehlt", group:"Gruppenanzahl fehlt",
        team:"Mannschaftszahl fehlt", station:"Stationsanzahl fehlt", unknown:"Bezug klären"};
      return rule + " (Gesamtmenge offen · " + reason[item.basis] + ")";
    }).join(", ");
  }
  function feasible(entry) {
    if (!$("libraryUseStock").checked) return true;
    if (!entry.materialKnown) return false;
    const needed = new Map();
    for (const item of entry.material) {
      const amount = quantityFor(item, entry);
      if (amount === null) return false;
      needed.set(item.name, (needed.get(item.name) || 0) + amount);
    }
    return [...needed].every(([name,count]) => count <= (stock.get(name)?.input.valueAsNumber || 0));
  }
  function clear() {
    for (const {selected} of facets) {
      for (const {input} of selected.values()) input.checked = false;
      selected.clear();
    }
    $("librarySearch").value = "";
    $("libraryMinutes").value = "";
    $("libGroupSize").value="";
    $("libraryPrint").checked = $("libraryUseStock").checked = false;
    for (const {input} of stock.values()) { input.value = "0"; input.disabled = true; }
    update();
    $("librarySearch").focus();
  }
  function chips() {
    const container = $("libraryChips");
    container.replaceChildren();
    function chip(text, remove, category) {
      const el = button(text + " ×", () => { remove(); update(); $("librarySearch").focus(); });
      el.setAttribute("aria-label", (category ? category + " · " : "") + text + " entfernen");
      container.append(el);
    }
    for (const {title,selected} of facets) for (const [id,{label,input}] of selected) {
      chip(label, () => { selected.delete(id); input.checked = false; }, title);
    }
    if($("libGroupSize").value) chip($("libGroupSize").value+" Personen",()=>{$("libGroupSize").value="";});
    $("libGroupRange").value=$("libGroupSize").value || 1;
    const minutes = $("libraryMinutes").valueAsNumber;
    const durationActive = Number.isFinite(minutes) && minutes >= 1;
    $("libRange").value = durationActive ? minutes : $("libRange").max;
    $("libMinutesStatus").textContent = durationActive ? "Bis " + minutes + " min" : "Keine Begrenzung";
    $("libDurationClear").disabled = !durationActive;
    if (durationActive) chip("Bis " + minutes + " min", () => { $("libraryMinutes").value = ""; });
    if ($("libraryPrint").checked) chip("Mit Druckmaterial", () => { $("libraryPrint").checked = false; });
    if ($("libraryUseStock").checked) {
      const amounts = [...stock].filter(([,item]) => !item.row.hidden && item.input.valueAsNumber > 0).map(([name,item]) => item.input.value + " × " + name);
      chip(amounts.join(", ") || "Ohne Geräte", () => {
        $("libraryUseStock").checked = false;
        for (const {input} of stock.values()) input.disabled = true;
      });
    }
    $("libraryErase").hidden = !$("librarySearch").value;
    $("libraryActive").hidden = !container.children.length && $("libraryErase").hidden;
  }

  const cardArea = {
    sports:{schwimmen:"swimming", leichtathletik:"athletics", geraeteturnen:"gymnastics",
      basketball:"ball", fussball:"ball", handball:"ball", volleyball:"ball", badminton:"ball",
      tennis:"ball", tischtennis:"ball"},
    areas:{ballspiele:"ball", rueckschlagspiele:"ball", zielwurfspiele:"ball", konditionstraining:"fitness",
      koordination:"coordination", bewegungsgestaltung:"dance", trendsport:"trend",
      fangspiel:"general", laufspiel:"general", "kleine-spiele":"general"}
  };
  function areaForCard(tags) {
    for (const [dimension, terms] of Object.entries(cardArea)) {
      const matches = new Set(tags.filter(tag=>tag.startsWith(dimension+"/"))
        .map(tag=>terms[tag.split("/")[1]]).filter(Boolean));
      if (matches.size) return matches.size === 1 ? matches.values().next().value : "general";
    }
    return "general";
  }
  function preview(entry) {
    const frame = node("span", undefined, "libPreview");
    frame.setAttribute("aria-hidden","true");
    const placeholder = node("span", ({spiel:"●   ◌", reihe:"○  →  ○", stationen:"▦"})[entry.type] || "◇");
    placeholder.className = "libPlaceholder";
    frame.append(placeholder);
    const file = (mode === "grid" && entry.illustration) || entry.preview;
    if (file) {
      const image = node("img");
      image.alt = "";
      image.loading = "lazy";
      image.onerror = () => image.remove();
      image.src = directory(entry.id) + file;
      frame.append(image);
    }
    return frame;
  }
  function metadata(data) {
    const line = node("span", undefined, "libMeta");
    const time = node("span");
    const clock = node("i", undefined, "libClock");
    clock.setAttribute("aria-hidden","true");
    time.append(clock,node("span",data.minutes + " min"));
    if (data.minutes) line.append(time);
    if (data.phases.length) line.append(node("span",phaseNames(data)));
    return line;
  }
  function cardMetadata(entry, includeMaterial=true) {
    const line = metadata(entry);
    const add = (symbol,text,cls) => {
      const item = node("span",undefined,cls);
      item.append(icon(symbol),node("span",text));
      line.append(item);
    };
    if (entry.participants) {
      const {min,max} = entry.participants;
      add("♧",(min === max ? min : min+"–"+max)+" Personen");
    }
    if (includeMaterial && entry.materialKnown) {
      const names = [...new Set(entry.material.map(item=>item.name))];
      add("equipment",names.length ? names.join(", ") : "Ohne Geräte");
    }
    const difficulty = entry.tags.find(tag=>tag.startsWith("difficulty/"));
    if (difficulty) add("difficulty",catalog.taxonomy.tags[difficulty][0]);
    if (entry.safety) add("warning","Sicherheit","libCardSafety");
    return line;
  }
  function card(entry) {
    const el = button(undefined, () => openEntry(entry), "libraryCard");
    el.dataset.entry = entry.id;
    if (mode === "grid") el.dataset.area = areaForCard(entry.tags);
    const body = node("span", undefined, "libCardBody");
    body.append(node("small", catalog.taxonomy.types[entry.type] + (entry.status === "test" ? " · Testinhalt" : "")),
      node("strong", entry.title), node("span", entry.summary, "libSummary"), mode === "grid" ? cardMetadata(entry) : metadata(entry));
    if (isDraft(entry)) body.append(draftBadge());
    const tags = node("span", undefined, "libTags");
    for (const id of entry.tags.slice(0,4)) tags.append(node("span",catalog.taxonomy.tags[id][0]));
    if(mode !== "grid" && entry.participants) tags.append(node("span",entry.participants.min+"–"+entry.participants.max+" Personen"));
    if (entry.plan) tags.append(node("span","Hallenplan","libFile"));
    if (entry.documents.length) tags.append(node("span","PDF","libFile"));
    body.append(tags);
    el.append(preview(entry),body);
    const wrap=node("div",undefined,"libResultWrap");
    wrap.dataset.entry=entry.id;
    wrap.append(el,star(entry));
    return wrap;
  }
  // One insertion, deletion, replacement or adjacent transposition.
  function oneTypo(term, word) {
    if (Math.abs(term.length - word.length) > 1 || term === word) return false;
    let start = 0;
    while (start < term.length && term[start] === word[start]) start++;
    const tail = term.slice(start), other = word.slice(start);
    if (tail.length > other.length) return tail.slice(1) === other;
    if (other.length > tail.length) return other.slice(1) === tail;
    return tail.slice(1) === other.slice(1) ||
      (tail[0] === other[1] && tail[1] === other[0] && tail.slice(2) === other.slice(2));
  }

  function searchRank(entry, query) {
    if (entry.keyTitle === query) return 5;
    if (entry.keyAliases.includes(query)) return 4;
    if (entry.keyTitle.startsWith(query)) return 3;
    if (entry.keyAliases.some(alias => alias.startsWith(query))) return 2;
    return Number([entry.keyTitle, ...entry.keyAliases].some(name => name.includes(query)));
  }

  function results() {
    const terms = normalize($("librarySearch").value.trim()).split(/\s+/).filter(Boolean);
    const minutes = $("libraryMinutes").valueAsNumber;
    const prefs=personal(), recent=new Map(prefs.recent.map(r=>[r.id,r.time]));
    const group=prefs.collections.find(c=>c.id===scope);
    const allowed=scope==="fav"?new Set(prefs.favorites):scope==="recent"?recent:group?new Set(group.items):null;
    const candidates = visibleEntries().filter(entry =>
      (!allowed || allowed.has(entry.id)) &&
      (!$("libGroupSize").value || (entry.participants && entry.participants.min<=Number($("libGroupSize").value) && entry.participants.max>=Number($("libGroupSize").value))) &&
      (!(minutes >= 1) || entry.minutes <= minutes) &&
      (!$("libraryPrint").checked || entry.documents.length) &&
      facets.every(f => !f.selected.size || f.values(entry).some(v => f.selected.has(v))) &&
      feasible(entry));
    let matches = candidates.filter(entry => terms.every(term => entry.search.includes(term)));
    const approximate = !matches.length && terms.length > 0;
    if (approximate) {
      matches = candidates.filter(entry => {
        const missing = terms.filter(term => !entry.search.includes(term));
        return missing.length === 1 && /^\p{L}{5,}$/u.test(missing[0]) &&
          entry.keyWords.some(word => oneTypo(missing[0], word));
      });
    }
    const query=terms.join(" "), order=$("libSort").value;
    const ranks = new Map(matches.map(entry => [entry, searchRank(entry, query)]));
    matches.sort((a,b)=>{
      let delta=0;
      if(order==="recent") delta=(recent.get(b.id)||0)-(recent.get(a.id)||0);
      if(order==="new") delta=(b.added||"").localeCompare(a.added||"");
      if(order==="short" || order==="long") delta=(!a.minutes - !b.minutes) || (a.minutes-b.minutes)*(order==="short"?1:-1);
      if(order==="rank" && !query && mode==="grid" && window.matchMedia?.("(max-width: 960px)").matches)
        delta=Number(!!(b.illustration || b.preview))-Number(!!(a.illustration || a.preview));
      if(order==="rank" && query) delta=ranks.get(b)-ranks.get(a);
      return delta || a.title.localeCompare(b.title,"de")*(order==="za"?-1:1);
    });
    const batch=matches.slice(0,limit);
    $("libraryResults").replaceChildren(...(mode==="table" && batch.length?[table(batch)]:batch.map(card)));
    $("libraryEmpty").textContent=!visibleEntries().length?"Die Bibliothek ist noch leer.":allowed && !allowed.size?"Hier sind noch keine Inhalte gespeichert.":"Ändere den Suchbegriff oder entferne einen Filter.";
    $("libraryCount").textContent = matches.length === 0 ? "Keine Treffer" : matches.length + " Treffer" + (approximate ? " · ähnliche Schreibweise" : "");
    $("libraryEmpty").hidden = !!matches.length;
    $("libraryMore").hidden = limit >= matches.length;
  }
  function update() { limit = 24; chips(); results(); }
  function layout(next,save=true) {
    mode=next;
    $("libCardDensity").hidden = mode !== "grid";
    $("libraryResults").classList.toggle("libList",mode==="list");
    $("libraryResults").classList.toggle("libTabular",mode==="table");
    for(const [id,m] of [["libraryGrid","grid"],["libraryList","list"],["libTable","table"]]) $(id).setAttribute("aria-pressed",String(mode===m));
    if(save) run(()=>edit(p=>{p.mode=next;}));
    results();
  }
  function section(parent, title, text, cls) {
    const block = node("section", undefined, cls);
    block.append(node("h2", title), node("p", text));
    parent.append(block);
  }
  function openGallery(data, images, position, opener) {
    const dialog = $("libGallery");
    const picture = $("libGalleryImage");
    const prev = $("libGalleryPrev"), next = $("libGalleryNext");
    const showImage = () => {
      const media = images[position];
      picture.src = directory(data.id) + media.file;
      picture.alt = media.label;
      $("libGalleryCaption").textContent = media.label + " · Bild " + (position + 1) + " von " + images.length;
    };
    const move = step => {
      if (images.length < 2) return;
      position = (position + step + images.length) % images.length;
      showImage();
    };
    prev.hidden = next.hidden = images.length < 2;
    prev.onclick = () => move(-1);
    next.onclick = () => move(1);
    $("libGalleryClose").onclick = () => dialog.close();
    dialog.onclose = () => opener.focus();
    dialog.onkeydown = event => {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        move(event.key === "ArrowLeft" ? -1 : 1);
      }
    };
    let start;
    picture.ontouchstart = event => {
      const touch = event.touches[0];
      start = event.touches.length === 1 ? [touch.clientX, touch.clientY] : null;
    };
    picture.ontouchmove = event => { if (event.touches.length > 1) start = null; };
    picture.ontouchcancel = () => { start = null; };
    picture.ontouchend = event => {
      if (!start) return;
      const touch = event.changedTouches[0];
      const dx = touch.clientX - start[0], dy = touch.clientY - start[1];
      start = null;
      if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1);
    };
    showImage();
    dialog.showModal();
  }

  const isDocument = media => /\.pdf$/i.test(media.file);
  const variantRoles={easier:"vereinfachungsillustration",harder:"erschwerungsillustration"};
  function exerciseImages(data,part="base",plan){
    const images=(data.media||[]).filter(media=>!isDocument(media)&&!media.target&&
      (!media.planId||!plan||media.planId===plan.planId)&&
      (!media.hallSize||!plan||media.hallSize===({school:"groer-turnsaal",small:"kleiner-turnsaal"})[plan.preset]));
    if(part!=="base")return images.filter(media=>media.role===variantRoles[part]);
    return images.filter(media=>!Object.values(variantRoles).includes(media.role))
      .sort((a,b)=>Number(b.role==="hauptvisualisierung")-Number(a.role==="hauptvisualisierung"));
  }
  const mediaLabel = media => media.label + (media.hallSize ? " · " + catalog.taxonomy.dimensions.hallSize.terms[media.hallSize].label : "");

  function illustration(data, media, lazy = false) {
    const image = node("img");
    image.alt = mediaLabel(media);
    if (lazy) image.loading = "lazy";
    image.src = directory(data.id) + media.file;
    return image;
  }
  function detailGallery(data, images, paper=false) {
    const gallery = node("div",undefined,"libDetailGallery");
    if(paper){
      const selected=data.type==="uebung"?images:[images.find(m=>m.role==="hauptvisualisierung")||images[0]];
      for(const media of selected){
        const picture=node("div",undefined,"libHeroImage");
        picture.append(illustration(data,media));
        gallery.append(picture,node("span",mediaLabel(media)));
      }
      return gallery;
    }
    const picture = button(undefined,()=>openGallery(data,images,selected,picture),"libHeroImage");
    picture.setAttribute("aria-haspopup","dialog");
    const caption = node("span");
    const thumbs = node("div",undefined,"libThumbs");
    let selected = Math.max(0,images.findIndex(m=>m.role==="hauptvisualisierung"));
    function select(index) {
      selected = index;
      const media = images[index];
      picture.replaceChildren(illustration(data,media));
      picture.setAttribute("aria-label",mediaLabel(media)+" · Bild vergrößern");
      caption.textContent = mediaLabel(media);
      Array.from(thumbs.children).forEach((thumb,i)=>thumb.setAttribute("aria-pressed",String(index===i)));
    }
    gallery.append(picture,caption);
    if (images.length > 1) {
      images.forEach((media,index)=>{
        const thumb = button(undefined,()=>select(index));
        thumb.append(illustration(data,media,true));
        thumbs.append(thumb);
      });
      gallery.append(thumbs);
    }
    select(selected);
    return gallery;
  }
  function documentLinks(parent,data) {
    const docs = (data.media || []).filter(isDocument);
    if (!docs.length) return;
    const panel = node("section",undefined,"libDetailDocs");
    panel.append(node("h2","Druckmaterialien"));
    for (const media of docs) {
      const row = node("p");
      const link = node("a",mediaLabel(media)+" ↗");
      link.href = directory(data.id)+media.file;
      link.target = "_blank"; link.rel = "noopener";
      const save = node("a","PDF speichern");
      save.href = link.href; save.download = media.file;
      row.append(link,save); panel.append(row);
    }
    parent.append(panel);
  }
  function detailText(parent,key,title,text,symbol) {
    const lines = (Array.isArray(text) ? text : String(text ?? "").split(/\n+/)).map(line=>line.trim()).filter(Boolean);
    if (!lines.length) return;
    const heading = node("h3",title);
    if (["safety","stop","easier","harder"].includes(key)) {
      heading.className = "libMark-"+key;
      heading.prepend(key==="easier" ? "− " : key==="harder" ? "+ " : icon("warning"));
    }
    if(symbol&&!["safety","stop","easier","harder"].includes(key))addHeadingIcon(heading,symbol);
    parent.append(heading);
    const structured = Array.isArray(text) || lines.length>1;
    const list = key==="procedure" && structured ? "ol" : Array.isArray(text) ? "ul" :
      (key==="rules" && structured || ["coaching","errors","corrections"].includes(key)) ? "ul" : null;
    if (list) {
      const el = node(list);
      for (const line of lines) el.append(node("li",line.replace(/^(?:[-*•–]|\d+[.)])\s+/,"")));
      parent.append(el);
    } else parent.append(node("p",key==="safety" ? text.replace(/^Redaktionelle Ergänzung:\s*/i,"") : text));
  }
  function detailMaterial(host,items,entry,visual=false,paper=false) {
    if (!items) return;
    const panel = node("section",undefined,"libDetailMaterial");
    const list = node("ul",undefined,"libDetailMaterialItems");
    const heading=node("h3","Material");
    if(visual)addHeadingIcon(heading,"equipment");
    panel.append(heading);
    if (!items.length) panel.append(node("p","Ohne Geräte"));
    for (const item of items) {
      const line = node("li",undefined,"libDeviceLine");
      const image = item.inventoryId && (paper ? hallPlanner.libraryDeviceIcon(item.inventoryId)
        : document.querySelector('.hallDeviceRow[data-kind="'+CSS.escape(item.inventoryId)+'"] button svg'));
      if (image) line.append(image.cloneNode(true));
      const amount=item.quantity+" ×";
      if(visual&&item.basis==="total"){
        const [,name,note]=item.name.match(/^(.+?)\s*\(([^()]*)\)$/)||[null,item.name];
        line.append(node("strong",amount,"libMaterialAmount"),node("span",name));
        if(note)line.append(node("small",note));
      }else if(paper){
        line.append(node("strong",amount,"libMaterialAmount"),node("span",materialText([item],entry,true,true).slice(amount.length+1)));
      }else line.append(node("span",materialText([item],entry,true,true)));
      list.append(line);
    }
    if (items.length) panel.append(list);
    host.append(panel);
  }
  const fieldLabels = {idea:"Spielidee / Übungsziel", preparation:"Vorbereitung", organization:"Organisation",
    setup:"Aufbau", procedure:"Ablauf", rules:"Regeln", scoring:"Punktevergabe", coaching:"Coaching-Hinweise",
    errors:"Typische Fehler", corrections:"Korrekturen", variations:"Variationen", easier:"Vereinfachungen",
    harder:"Erschwerungen", differentiation:"Differenzierung", safety:"Sicherheit", stop:"Abbruchkriterien",
    reflection:"Reflexion", goal:"Lernziel", execution:"Bewegungsausführung", prerequisites:"Vorkenntnisse",
    repetitions:"Wiederholungen", text:"Aufgabe / Beschreibung"};
  function renderHallSetup(data, entry, printPlan) {
    if (!data.hallSetups?.length) return null;
    const compactPrint=Boolean(printPlan)&&data.type==="spiel";
    const panel = node("section",undefined,"libHallSetup");
    const heading=node("h2","Hallenaufbau");
    if(data.type==="spiel")addHeadingIcon(heading,"plan");
    const variants = new Map(), previews = new Map(), stationActions = new Map();
    for (const setup of data.hallSetups) {
      if (!variants.has(setup.preset)) variants.set(setup.preset, []);
      variants.get(setup.preset).push({setup, ...hallPlanner.setupOverview(setup)});
    }
    const hall = node("select"), variant = node("select");
    const hallLabel = node("label","Halle"), variantLabel = node("label","Aufbauvariante");
    hallLabel.append(hall); variantLabel.append(variant);
    const controls = node("div",undefined,"libHallChoices");
    controls.append(hallLabel,variantLabel);
    for (const [preset, plans] of variants) hall.append(new Option(plans[0].hallName,preset));

    const image = node("img",undefined,"libHallPreview");
    const facts = node("div",undefined,"libHallFacts"), info = node("p"), name=node("p",undefined,"libHallName");
    const status = node("p",undefined,"libHallStatus");
    status.setAttribute("role","status");
    let selection, busy = false;
    function action(label, execute, success, cls) {
      const control = button(label, async () => {
        if (busy) return;
        busy = true;
        control.disabled = true;
        status.textContent = "";
        const localStatus = control.parentElement.querySelector(".libStationStatus");
        if (localStatus) localStatus.textContent = "";
        try {
          await execute(selection.setup.planId);
          if (success) (localStatus || status).textContent = success;
        } catch (error) {
          (localStatus || status).textContent = "Übernahme fehlgeschlagen. " + error.message;
        } finally {
          control.disabled = false;
          busy = false;
        }
      }, cls);
      return control;
    }
    const open = action("Im Hallenplaner öffnen",id=>hallLibrary.open(data.id,id),"","primary");
    open.classList.add("libraryHallEditor");
    function refresh() {
      const plans = variants.get(hall.value);
      selection = plans.find(p=>p.setup.planId === variant.value) || plans[0];
      const {setup, devices, hallName, inventoryKnown} = selection;
      const bindings = setup.stations || [];
      if (!previews.has(setup.planId)) {
        previews.set(setup.planId,hallPlanner.thumbnail(hallLibrary.copy(data,setup.planId)));
      }
      image.src = previews.get(setup.planId);
      image.alt = "Hallenaufbau · " + hallName + " · " + setup.planId;
      name.textContent=hallName;
      if(compactPrint){
        facts.replaceChildren();
        if(setup.notes)facts.append(node("p",setup.notes));
        const fixtures=[...new Set(bindings.flatMap(binding=>binding.fixtures||[]))].map(hallLibrary.fixtureLabel);
        if(fixtures.length)section(facts,"Zugeordnete Fixanlagen",fixtures.join(", "));
        facts.hidden=!facts.childElementCount;
        return;
      }
      const count=devices.reduce((sum,d)=>sum+d.count,0);
      info.textContent=count+(count===1?" Gerät":" Geräte")+" · "+bindings.length+(bindings.length===1?" Station":" Stationen");
      facts.replaceChildren();
      if (setup.notes) facts.append(node("p",setup.notes));
      section(facts,"Platzierte Geräte",devices.map(d=>d.count+" × "+d.name).join(", ") || "Keine");
      const stationCount = bindings.length || undefined;
      const material = hallLibrary.materialRequirements(data);
      if(data.type!=="spiel")section(facts,"Redaktioneller Materialbedarf",materialText(material,{...entry,stationCount},material !== undefined,true));
      for (const binding of bindings) {
        const station = data.stations.find(block=>block.id === binding.stationId);
        const required = hallLibrary.materialRequirements(data,station.id);
        section(facts,station.title+" · Material",materialText(required,{...entry,stationCount:1},required !== undefined,true));
      }
      const labels=[...new Set(bindings.flatMap(b=>b.fixtures||[]))].map(hallLibrary.fixtureLabel);
      section(facts,"Zugeordnete Fixanlagen",labels.join(", ") || "Keine");
      const warnings = [];
      if (!inventoryKnown) warnings.push("Hallenbestand unbekannt.");
      else for (const d of devices) {
        if (d.stock == null) warnings.push(d.name + " · Bestand unbekannt.");
        else if (d.count > d.stock) warnings.push(d.name + " · " + d.count + " platziert, " + d.stock + " verfügbar.");
      }
      const stock = node("p",warnings.join(" ") || (devices.length ? "Platzierte Geräte im erfassten Bestand." : "Keine platzierten Geräte zu prüfen."),
        warnings.length ? "libHallWarning" : undefined);
      facts.append(stock);
      for (const [stationId, host] of stationActions) {
        host.hidden = !bindings.some(b=>b.stationId === stationId);
        host.querySelector(".libStationStatus").textContent = "";
      }
    }
    hall.onchange = () => {
      const plans = variants.get(hall.value);
      variant.replaceChildren(...plans.map(p=>new Option(p.setup.planId,p.setup.planId)));
      variantLabel.hidden = plans.length < 2;
      refresh();
    };
    variant.onchange = refresh;
    panel.append(heading);
    if(!printPlan)panel.append(controls);
    else panel.append(name);
    panel.append(image);
    if(!compactPrint)panel.append(info);
    panel.append(facts);
    if(!printPlan)panel.append(open,status);
    hall.value = printPlan?.preset || variants.keys().next().value;
    hall.onchange();
    if(printPlan){variant.value=printPlan.planId;refresh();}
    return {
      panel,
      selectedPlan:()=>selection.setup.planId,
      addStationAction(group, id) {
        if (!data.hallSetups.some(s=>s.stations?.some(b=>b.stationId === id))) return;
        const host = node("div",undefined,"libStationAction");
        const message = node("p",undefined,"libStationStatus");
        message.setAttribute("role","status");
        host.append(action("Als Stationsvorlage speichern",
          planId=>hallLibrary.create(data.id,planId,id),"Stationsvorlage gespeichert."),message);
        host.hidden = !selection.setup.stations?.some(b=>b.stationId === id);
        stationActions.set(id,host);
        group.append(host);
      }
    };
  }
  const gameIcons={idea:"target",scoring:"target",procedure:"play",rules:"rules",organization:"♧",setup:"plan",
    preparation:"timer",variations:"adjustments",differentiation:"adjustments",coaching:"∿"};
  const levels=["niedrig","mittel","hoch"];
  const skillsKeys=["fitness","coordination","social"];
  const factKeys=["grades","intensity","difficulty","preparation","organization","locations","hallSize"];
  function addHeadingIcon(heading,symbol){
    heading.classList.add("libSectionHeading");
    heading.prepend(icon(symbol));
  }
  function categoryLabels(data,key){
    const terms=catalog.taxonomy.dimensions[key]?.terms;
    return (data.categories?.[key]||[]).map(id=>terms?.[id]?.label).filter(Boolean);
  }
  function gameGrades(data){
    const terms=catalog.taxonomy.dimensions.grades.terms;
    const ids=[...new Set(data.categories?.grades||[])].filter(id=>terms[id]);
    const available=Object.keys(terms).length;
    if(available&&ids.length===available)return "Alle";
    const classes=new Set(ids.map(Number).filter(year=>Number.isInteger(year)&&year>=5&&year<=12).map(year=>year-4));
    const labels=[];
    for(let first=1;first<=8;first++){
      if(!classes.has(first))continue;
      const band=first===1?"Unterstufe":first===5?"Oberstufe":null;
      if(band&&[1,2,3].every(offset=>classes.has(first+offset))){
        labels.push("AHS-"+band);
        first+=3;
        continue;
      }
      let last=first;
      while(classes.has(last+1)&&(last+1!==5||![6,7,8].every(year=>classes.has(year))))last++;
      labels.push((last===first?first+".":first+".–"+last+".")+" AHS");
      first=last;
    }
    return [...labels,...ids.filter(id=>!classes.has(Number(id)-4)).map(id=>terms[id].label)].join(", ");
  }
  function gameFacts(data,entry){
    const facts=node("dl",undefined,"libGameFacts");
    const add=(symbol,label,value,level=-1)=>{
      if(!value)return;
      const fact=node("div"),title=node("dt"),result=node("dd",value);
      title.append(icon(symbol),node("span",label));
      if(level>=0){
        const scale=node("span",undefined,"libFactScale");
        scale.setAttribute("aria-hidden","true");
        levels.forEach((_,i)=>scale.append(node("i",undefined,i<=level?"active":undefined)));
        result.append(scale);
      }
      fact.append(title,result);facts.append(fact);
    };
    add("clock","Dauer",data.minutes&&data.minutes+" min");
    const people=data.participants;
    add("♧","Personen",people&&(people.min===people.max?String(people.min):people.min+"–"+people.max));
    add("grade","Schulstufe",gameGrades(data));
    for(const [key,symbol,label] of [["intensity","∿","Intensität"],["difficulty","difficulty","Schwierigkeit"],["preparation","timer","Vorbereitung"]]){
      const ids=data.categories?.[key]||[];
      add(symbol,label,categoryLabels(data,key).join(", "),ids.length===1?levels.indexOf(ids[0]):-1);
    }
    add("phase","Unterrichtsphase",phaseNames(entry));
    const organization=catalog.taxonomy.dimensions.organization.terms;
    const team=data.teams&&(data.teams===1?"1 Mannschaft":data.teams+" Mannschaften");
    const forms=(data.categories?.organization||[]).filter(id=>!team||id!=="mannschaft").map(id=>organization[id]?.label);
    add("⊞","Organisation",[team,...forms].filter(Boolean).join(" / "));
    const hallIds=data.categories?.hallSize||[];
    const hallNames={"groer-turnsaal":"groß","kleiner-turnsaal":"klein"};
    const halls=hallIds.map(id=>hallNames[id]).filter(Boolean);
    const otherHalls=hallIds.filter(id=>!hallNames[id]).map(id=>catalog.taxonomy.dimensions.hallSize.terms[id]?.label);
    const places=(data.categories?.locations||[]).filter(id=>!halls.length||id!=="turnsaal");
    add("place","Ort",[halls.length&&"Turnsaal "+halls.join(" / "),...otherHalls,...places.map(id=>catalog.taxonomy.dimensions.locations.terms[id]?.label)].filter(Boolean).join(", "));
    return facts;
  }
  function gameSkills(parent,data){
    const card=node("section",undefined,"libGuideWide"),heading=node("h3","Trainierte Fähigkeiten und Kompetenzen");
    addHeadingIcon(heading,"skills");card.append(heading);
    const tags=[...new Set(skillsKeys.flatMap(key=>categoryLabels(data,key)))];
    if(!tags.length)return;
    const list=node("ul",undefined,"libSkillTags");
    list.append(...tags.map(label=>node("li",label)));
    card.append(list);parent.append(card);
  }
  const legacyTopics = {
    spielidee:"idea", ablauf:"procedure", spielablauf:"procedure", regel:"rules", regeln:"rules", spielregeln:"rules",
    material:"material", vorbereitung:"preparation", organisation:"organization", aufbau:"setup",
    punktevergabe:"scoring", variationen:"variations", differenzierung:"differentiation",
    sicherheit:"safety", sicherheitshinweise:"safety"
  };
  function renderGuide(parent, data, entry, hallSetup, images, paper=false,plan) {
    const game=data.type==="spiel";
    const exercise=data.type==="uebung";
    const exerciseLabels={idea:"Übungsziel",setup:"Ausgangsposition",procedure:"Bewegungsausführung",coaching:"Bewegungshinweise",easier:"Erleichterungen"};
    const primary=new Set(["idea","procedure","rules"]);
    const guide=data.guide||{};
    const internal=/^(?:redaktionelle\s+(?:ergänzungen|hinweise|notizen)|(?:interne\s+)?produktions(?:hinweise|notizen)|interne\s+hinweise)\b/i;
    const sections=(data.sections||[]).filter(item=>!internal.test(item.title.trim()));
    const topic=item=>legacyTopics[item.title.trim().toLocaleLowerCase("de")];
    const rendered=new Set();
    function show(key){
      rendered.add(key);
      if(key==="material")detailMaterial(parent,data.material,entry,game,paper);
      const notes=sections.filter(item=>topic(item)===key);
      let text=guide[key];
      if(exercise&&key==="idea"){
        const goals=[...new Set([text,...(data.goals||[])].filter(Boolean))];
        text=goals.length?goals:undefined;
      }
      if((game||exercise)&&key==="idea"&&!notes.length&&!text)text=data.summary;
      if(text && (key!=="scoring" || ![guide.idea,guide.procedure,guide.rules].includes(text))){
        const heading=exercise?(exerciseLabels[key]||fieldLabels[key]):game&&key==="idea"?"Spielidee":game&&key==="scoring"?"Spielziel":fieldLabels[key];
        notes.unshift({title:heading,text});
      }
      const variants=exercise&&variantRoles[key]?exerciseImages(data,key,plan):
        key==="easier" ? (data.media||[]).filter(media=>media.role==="vereinfachungsillustration") : [];
      if(exercise&&variants.length&&!notes.length)notes.push({title:exerciseLabels[key]||fieldLabels[key],text:variants[0].label});
      for(const [index,{title,text}] of notes.entries()){
        const card=node("section",undefined,game&&primary.has(key)?"libGuideWide":undefined);
        if(game||exercise)card.dataset.topic=key;
        const content=exercise&&key==="procedure"&&typeof text==="string"?text.split(/\n+/):text;
        detailText(card,key,title,content,game||exercise?gameIcons[key]:undefined);
        if(index===0&&variants.length)card.append(detailGallery(data,variants,paper));
        if(card.childElementCount)parent.append(card);
      }
    }
    const essentials=exercise?["idea","preparation","organization","setup","procedure","rules","scoring"]:game
      ?["idea","scoring","procedure","rules","material","organization","setup","preparation"]
      :["idea","material","preparation","organization","setup","procedure","rules","scoring"];
    for(const key of essentials){
      show(key);
      if(game&&key==="scoring"&&data.goals?.length){
        const card=node("section",undefined,"libGuideWide");
        card.dataset.topic="goal";
        detailText(card,"goal","Lernziele",data.goals,"target");parent.append(card);
      }
    }
    if(game)gameSkills(parent,data);
    if(data.prerequisites)section(parent,"Vorkenntnisse",data.prerequisites);
    for(const item of sections.filter(item=>!topic(item))){
      section(parent,item.title,item.text,data.type==="reihe"||
        (data.type==="stationen"&&/^Station\s/i.test(item.title))?"libStep":undefined);
    }
    renderStructured(parent,data,entry,hallSetup,images);
    ["coaching","errors","corrections","variations","differentiation","easier","harder","reflection","safety","stop"].forEach(show);
    Object.keys(guide).filter(key=>!rendered.has(key)).forEach(show);
    if(exercise)show("material");
    if(hallSetup)parent.append(hallSetup.panel);
    documentLinks(parent,data);
    if(!game&&!exercise&&data.goals?.length)section(parent,"Lernziele",data.goals.join(" "),"libExtraSection");
    renderDetailMetadata(parent,data);
  }
  function renderDetailMetadata(parent,data){
    const panel=node("section",undefined,"libExtraSection libCategories");
    const facts=node("dl",undefined,"libDetailFacts");
    const add=(label,value)=>{
      const row=node("div");
      row.append(node("dt",label),node("dd",value));facts.append(row);
    };
    for(const [key,ids] of Object.entries(data.categories||{})){
      if(data.type==="spiel"&&[...factKeys,...skillsKeys].includes(key)||data.type==="uebung"&&factKeys.includes(key))continue;
      const dimension=catalog.taxonomy.dimensions[key];
      if(ids.length)add(dimension.label,ids.map(id=>dimension.terms[id].label).join(", "));
    }
    if(data.age)add("Alter",data.age.min+"–"+data.age.max+" Jahre");
    for(const [key,label] of [["groupSize","Empfohlene Gruppengröße"],["groups","Kleingruppen"],["teams","Mannschaften"]]){
      if(data[key]&&(!["spiel","uebung"].includes(data.type)||key!=="teams"))add(label,String(data[key]));
    }
    if(data.notApplicable?.length){
      const labels={age:"Alter",participants:"Teilnehmerzahl",minutes:"Dauer",groupSize:"Gruppengröße",prerequisites:"Vorkenntnisse"};
      add("Nicht zutreffend",data.notApplicable.map(key=>catalog.taxonomy.dimensions[key]?.label||labels[key]).join(", "));
    }
    if(facts.childElementCount){
      panel.append(node("h2","Einordnung"),facts);parent.append(panel);
    }
    if(!isDraft(data)){
      if(data.sources?.length)section(parent,"Quellen",data.sources.join(" · "),"libExtraSection");
      if(data.rights)section(parent,"Nutzungsrechte",data.rights,"libExtraSection");
    }
  }
  function renderStructured(parent, data, entry, hallSetup, images) {
    function reference(id, host) {
      const linked = visibleEntries().find(candidate => candidate.id === id);
      if (linked) host.append(button(linked.title, () => {
        // Keep the original result context when following a content reference.
        return openEntry(linked);
      }));
    }
    for (const [key,label] of [["steps","Schritt"],["stations","Station"],["lesson","Phase"]]) {
      for (const [index,block] of (data[key] || []).entries()) {
        const group = node("section",undefined,"libStep");
        const body = node("div",undefined,"libBlockText");
        const hasNumber = /^(?:(?:Station|Schritt|Phase)\s+)?\d+\s*[·.:]/i.test(block.title);
        body.append(node("h2",hasNumber ? block.title : label+" "+(index+1)+" · "+block.title));
        const facts = [block.phase && catalog.taxonomy.phases[block.phase],block.minutes && block.minutes+" min",
          block.participants && block.participants.min+"–"+block.participants.max+" Personen",
          block.difficulty && catalog.taxonomy.dimensions.difficulty.terms[block.difficulty].label].filter(Boolean);
        if (facts.length) body.append(node("p",facts.join(" · "),"libBlockFacts"));
        if (block.text) detailText(body,"text",key==="stations" ? "Arbeitsauftrag" : "Beschreibung",block.text);
        for (const [field,title] of Object.entries(fieldLabels)) {
          if (field!=="text" && block[field]) detailText(body,field,title,block[field]);
        }
        detailMaterial(body,block.material,entry);
        if (block.entryId) reference(block.entryId,body);
        const visuals = node("div",undefined,"libBlockImages");
        for (const media of (data.media || []).filter(m=>m.target===block.id)) {
          if (isDocument(media)) {
            const link=node("a",mediaLabel(media));
            link.href=directory(entry.id)+media.file;
            link.target="_blank"; link.rel="noopener";
            body.append(link);
          } else {
            const zoom = button(undefined,()=>openGallery(data,images,images.indexOf(media),zoom),"libBlockImage");
            zoom.setAttribute("aria-haspopup","dialog");
            zoom.append(illustration(data,media,true));
            visuals.append(zoom);
          }
        }
        if (visuals.childElementCount) group.append(visuals);
        group.append(body);
        if (key === "stations") hallSetup?.addStationAction(body,block.id);
        parent.append(group);
      }
    }
    for (const id of data.related || []) reference(id,parent);
  }
  function editSource(data){
    const dialog=node("dialog",undefined,"libPrintDialog"),form=node("form");
    const title=node("h2",isDraft(data)?"Entwurf bearbeiten":"Redaktionsfassung bearbeiten"),code=node("textarea"),error=node("p");
    title.id="libDraftEditTitle";
    dialog.setAttribute("aria-labelledby",title.id);
    code.setAttribute("aria-label","Redaktionsdatei im JSON-Format");
    code.rows=16;code.spellcheck=false;code.value=JSON.stringify(data,null,2);
    error.setAttribute("role","status");
    const close=button("Schließen",()=>dialog.close()),save=node("button","Bearbeitete JSON-Datei herunterladen","primary");
    close.type="button";save.type="submit";
    form.append(title,node("p","Lade die bearbeitete JSON-Datei herunter und übernimm sie nach redaktioneller Prüfung in "+directory(data.id)+"entry.json. Der Katalogbau prüft die Datei und aktualisiert die Vorschau."),code,error,close,save);
    form.onsubmit=event=>{
      event.preventDefault();
      let draft;
      try{draft=JSON.parse(code.value);}
      catch{error.textContent="Die Eingabe ist kein gültiges JSON.";return;}
      if(draft?.id!==data.id||draft.schemaVersion!==data.schemaVersion||draft.status!==data.status){
        error.textContent="ID, Schemaversion und Freigabestatus müssen erhalten bleiben.";
        return;
      }
      const url=URL.createObjectURL(new Blob([JSON.stringify(draft,null,2)+"\n"],{type:"application/json"}));
      const link=node("a");link.href=url;link.download="entry.json";dialog.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      error.textContent="Die Quelldatei bleibt bis zur redaktionellen Übernahme unverändert.";
    };
    dialog.append(form);dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal();
  }

  function detailSheet(data,entry,hallSetup,images,paper=false,plan){
    const sheet=node("div",undefined,"libGameSheet");
    if(data.type==="uebung")sheet.classList.add("libExercise");
    sheet.dataset.area=areaForCard(entry.tags);
    const header=node("header",undefined,"libGameHeader"),title=node("div",undefined,"libGameTitle");
    title.append(node("h1",data.title));
    if(isDraft(data))title.append(draftBadge());
    header.append(node("small",catalog.taxonomy.types[data.type]+(data.status==="test"?" · Testinhalt":"")),title);
    const facts=gameFacts(data,entry);
    if(facts.childElementCount)header.append(facts);
    sheet.append(header);
    if(images.length)sheet.append(detailGallery(data,images,paper));
    const guide=node("div",undefined,"libGuide");
    renderGuide(guide,data,entry,hallSetup,images,paper,plan);
    sheet.append(guide);
    return {sheet,guide};
  }
  async function openEntry(entry) {
    if (page !== "detail") {
      origin = page;
      scrollTop = window.scrollY;
    }
    short=window.matchMedia("(max-width:640px)").matches;
    show("detail");
    currentId = entry.id;
    $("libraryBack").textContent=origin==="home"?"← Zur Bibliothek":"← Zur Trefferliste";
    const article = $("libraryArticle");
    $("libraryBrowse").hidden = true;
    $("libraryDetail").hidden = false;
    $("libraryBack").focus({preventScroll:true});
    window.scrollTo(0,0);
    article.replaceChildren(node("p","Inhalt wird geladen …"));
    try {
      const data = await read(directory(entry.id) + "entry.json");
      if (currentId !== entry.id) return;
      await edit(p=>{p.recent=[{id:data.id,time:Date.now()},...p.recent.filter(x=>x.id!==data.id)].slice(0,50);});
      if(currentId!==entry.id) return;
      const isGame=data.type==="spiel";
      const exercise=data.type==="uebung";
      const tools=node("div",undefined,isGame||exercise?"libDetailTools libGameTools":"libDetailTools");
      const assignments=node("div");assignments.id="libAssignments";assignments.append(membership(data));
      tools.append(star(data),assignments,button("Drucken …",()=>teachingPrint.open(data,entry,catalog,areaForCard(entry.tags),hallSetup?.selectedPlan(),renderGame,isGame?()=>editSource(data):undefined)));
      function renderGame(plan){
        return detailSheet(data,entry,renderHallSetup(data,entry,plan),exercise?exerciseImages(data,"base",plan):images,true,plan).sheet;
      }
      if (isDraft(data)) tools.append(button("Entwurf bearbeiten",()=>editSource(data)));
      article.dataset.area = areaForCard(entry.tags);
      const images=exercise?exerciseImages(data):(data.media||[]).filter(media=>!isDocument(media)&&media.role!=="vereinfachungsillustration");
      const hallSetup=renderHallSetup(data,entry);
      let guide,details;
      if(isGame||exercise){
        const game=detailSheet(data,entry,hallSetup,images);
        guide=details=game.guide;
        article.replaceChildren(tools,game.sheet);
      }else{
        article.replaceChildren(tools,node("small",catalog.taxonomy.types[data.type]+(data.status==="test"?" · Testinhalt":"")),
          node("h1",data.title),cardMetadata(entry,false));
        if(isDraft(data))article.append(draftBadge());
        if(images.length)article.append(detailGallery(data,images));
        if(data.summary)article.append(node("p",data.summary,"libLead"));
        const layout=details=node("div",undefined,"libInstructions");
        guide=node("div",undefined,"libGuide");
        renderGuide(guide,data,entry,hallSetup,images);
        layout.append(guide);article.append(layout);
      }
      const toggle=button("",()=>{short=!short;apply();});
      function apply(){
        article.classList.toggle("libBrief",short);
        toggle.textContent=short?"Ausführliche Ansicht":"Kurzansicht";
        for(const extra of guide.querySelectorAll(".libExtraSection")) extra.hidden=short;
      }
      details.before(toggle);
      apply();

    } catch {
      if (currentId === entry.id) article.textContent = "Inhalt konnte nicht geladen werden. Öffne den Eintrag erneut.";
    }
  }

  async function enter() {
    if (catalog || loading) return;
    loading = true;
    $("libraryCount").textContent = "Katalog wird geladen …";
    try {
      catalog = await read("library/index.json");
      if (["127.0.0.1","localhost","[::1]"].includes(window.location?.hostname)) {
        const drafts = await read("library/drafts.json").catch(()=>null);
        const ids = new Set(catalog.entries.map(entry=>entry.id));
        catalog.entries.push(...(drafts?.entries||[]).filter(entry=>isDraft(entry)&&!ids.has(entry.id)));
      }
      const {types, phases, tags, areaTags} = catalog.taxonomy;
      const labels = ids => Object.fromEntries(ids.map(id => [id,tags[id][0]]));
      facet("libraryType","Inhaltstyp",types,e => [e.type]);
      facet("libraryArea","Sportart / Bewegungsbereich",labels(areaTags),e => e.expanded);
      facet("libraryPhase","Unterrichtsphase",phases,e => e.phases);
      facet("libraryTag","Schlagwörter",labels(Object.keys(tags)),e => e.tags);
      const panel = $("libExtraPanel");
      function extraFilter(key, title, labels, values) {
        if (!catalog.entries.some(entry => values(entry).length)) return;
        const host = node("div");
        host.id = "libFacet-" + key;
        panel.append(host);
        facet("libFacet-" + key, title, labels, values);
      }
      for (const [key, dimension] of Object.entries(catalog.taxonomy.dimensions)) {
        const options = Object.fromEntries(Object.entries(dimension.terms).map(([id,t]) => [key+"/"+id,t.label]));
        extraFilter(key, dimension.label, options, entry => entry.expanded.filter(id=>id.startsWith(key+"/")));
      }
      extraFilter("media", "Medien", catalog.taxonomy.mediaRoles, entry => entry.mediaRoles);
      extraFilter("materialState","Materialangaben",{
        none:"Keine Geräte",rules:"Mengenregeln hinterlegt",open:"Bedarf ungeklärt"
      }, entry => {
        if (!entry.materialKnown || entry.material.some(m=>m.basis==="unknown")) return ["open"];
        return [entry.material.length ? "rules" : "none"];
      });
      const materialNames=[...new Set(catalog.entries.flatMap(e=>e.material.map(m=>m.name)))];
      facet("libRequired","Materialbedarf",Object.fromEntries(["Ohne Geräte",...materialNames].map(v=>[v,v])),e=>!e.materialKnown?[]:e.material.length?e.material.map(m=>m.name):["Ohne Geräte"]);
      const goals=[...new Set(catalog.entries.flatMap(e=>e.goals||[]))];
      facet("libGoals","Lernziele",Object.fromEntries(goals.map(v=>[v,v])),e=>e.goals||[]);
      setupMaterial(); setupHome();
      const switches=[$("libHomeDrafts"),$("libBrowseDrafts")];
      $("libHomeDraftWrap").hidden=$("libBrowseDraftWrap").hidden=!catalog.entries.some(isDraft);
      function syncDraftFilters(){
        const entries=visibleEntries();
        for(const {host,values,rows,selected,controls} of facets){
          const available=new Set(entries.flatMap(values));
          for(const [id,row] of rows){
            row.hidden=host!=="libraryType"&&!available.has(id);
            if(row.hidden&&selected.delete(id))controls.get(id).checked=false;
          }
          $(host).hidden=[...rows.values()].every(row=>row.hidden);
        }
        const sizes=entries.flatMap(e=>e.participants?[e.participants.max]:[]);
        $("libGroupRow").hidden=!sizes.length;
        if(!sizes.length)$("libGroupSize").value="";
        $("libGroupRange").max=Math.max(1,...sizes);
        $("libRange").max=Math.max(90,...entries.map(e=>e.minutes||0));
        $("libraryPrintWrap").hidden=!entries.some(e=>e.documents.length);
        if($("libraryPrintWrap").hidden)$("libraryPrint").checked=false;
        const materials=new Set(entries.flatMap(entry=>entry.material.map(m=>m.name)));
        for(const [name,{row}] of stock)row.hidden=!materials.has(name);
      }
      for(const control of switches){
        control.checked=false;
        control.onchange=()=>{
          showDrafts=control.checked;
          for(const toggle of switches)toggle.checked=showDrafts;
          syncDraftFilters();
          if(page==="home")home();
          else update();
        };
      }
      syncDraftFilters();
      $("libGroupRange").oninput=()=>{$("libGroupSize").value=$("libGroupRange").value;update();};
      $("libGroupSize").oninput=update;
      for (const entry of catalog.entries) {
        entry.search = normalize(entry.search);
        entry.keyTitle = normalize(entry.title);
        entry.keyAliases = (entry.aliases || []).map(normalize);
        entry.keyWords = [...new Set([entry.keyTitle, ...entry.keyAliases].flatMap(name => name.match(/\p{L}+/gu) || []))];
      }
      $("libraryPrint").onchange = $("libraryMinutes").oninput = $("librarySearch").oninput = update;
      $("libraryClear").onclick = clear;
      $("libraryErase").onclick = () => { $("librarySearch").value = ""; update(); $("librarySearch").focus(); };
      $("libraryMore").onclick = () => {
        const firstNew = limit;
        limit += 24;
        results();
        $("libraryResults").querySelectorAll("button[data-entry]")[firstNew]?.focus();
      };
      const density = $("libCardDensity");
      const setDensity = value => {
        density.value = ["large","standard","compact"].includes(value) ? value : "standard";
        $("libraryResults").dataset.density = density.value;
      };
      try { setDensity(localStorage.getItem("biondek.library.density")); }
      catch { setDensity("standard"); }
      density.onchange = () => {
        setDensity(density.value);
        try { localStorage.setItem("biondek.library.density",density.value); } catch {}
      };
      $("libraryGrid").onclick = () => layout("grid");
      $("libraryList").onclick = () => layout("list");
      $("libTable").onclick=()=>layout("table");
      $("libraryBack").onclick = () => {
        const id=currentId;
        currentId=null;
        if(origin==="home") home();
        else {show("browse");results();}
        $(pageIds[page]).querySelector('button[data-entry="'+id+'"]')?.focus({preventScroll:true});
        window.scrollTo(0,scrollTop);
      };
      layout(personal().mode || "grid",false);
      update();home();
    } catch {
      catalog = null;
      facets.length = 0;
      stock.clear();
      $("libraryCount").replaceChildren(node("span","Katalog konnte nicht geladen werden. "),button("Erneut versuchen",enter));
    } finally { loading = false; }
  }
  async function openById(id){
    await enter();
    const row=catalog && visibleEntries().find(e=>e.id===id);
    if(!row)throw Error("Eintrag im lokalen Katalog nicht verfügbar.");
    showView("library");await openEntry(row);
  }
  return {enter,home,openById,exerciseImages};
})();
