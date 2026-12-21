"use strict";

const sportOffers = (() => {
  const root = $("offersView");
  const readOnly = matchMedia("(max-width: 960px)");
  readOnly.addEventListener("change", () => {
    const form=document.querySelector("dialog.offerEditor[open] form");
    if (form) form.hidden=readOnly.matches;
    renderedBank = undefined;
    if (!root.hidden && state) render();
  });
  const sports = ["Klettern & Bouldern","Schwimmen & Wassersport","Wintersport","Ball- & Teamsport",
    "Rückschlagspiele","Outdoor & Abenteuer","Kampfsport","Tanz & Bewegung","Fitness & Gesundheit",
    "Radsport","Trendsport","Sonstige Angebote"];
  const grades = Array.from({length:12},(_,i)=>(i+1)+". Schulstufe");
  const ahsGrades = grades.slice(4);
  const offerTypes=["Schulklassenangebot","Sportstätte","Kooperationspartner","Outdoor-Route"];
  const units=["Pro SchülerIn","Pro Gruppe","Pro Platz und Stunde","Pro Platz und 30 Minuten",
    "Pro Betreuungsperson und Stunde","Pro SchülerIn und Stunde","Sonstige"];
  const quantityLabels={
    "Pro Platz und Stunde":"Platzstunden",
    "Pro Platz und 30 Minuten":"Platz-Halbstunden",
    "Pro Betreuungsperson und Stunde":"Betreuungsstunden gesamt",
    "Pro SchülerIn und Stunde":"Stunden",
    Sonstige:"Einheiten"
  };
  const sections = {
    Allgemein: [
      ["name","Angebotsname"],["provider","Anbieter"],["sports","Sportkategorien","multiple"],
      ["description","Beschreibung","textarea"],["offerType","Angebotsart",offerTypes]
    ],
    Standort: [
      ["street","Straße und Hausnummer"],["zip","PLZ"],["town","Ort"],["postalTown","Postort"],["country","Land"],
      ["fullAddress","Adresse (Freitext)"],["km","Entfernung zur Schule (km)","number"]
    ],
    Kontakt: [
      ["person","Ansprechperson"],["phone","Telefonnummer","tel"],["email","E-Mail-Adresse","email"],["web","Website"]
    ],
    Kosten: [
      ["price","Preis pro SchülerIn (€)","number"],["group","Gruppenpreis (€)","number"],
      ["rate","Tarifbetrag (€)","number"],["rateUnit","Abrechnungseinheit",units],
      ["rateContext","Tarifbedingungen"],["coachRate","Betreuung pro Betreuungsperson und Stunde (€)","number"],
      ["extra","Zusatzkosten pro SchülerIn (€)","number"],["groupExtra","Pauschale Zusatzkosten (€)","number"],
      ["transport","Fahrtkosten (€)","number"],["travel","Bisheriger Sammelbetrag (€)","number"],
      ["priceStatus","Preisstatus",["Unbekannt","Kostenlos","Auf Anfrage","Richtpreis","Bestätigter Preis"]],
      ["notes","Preishinweise","textarea"],["priceDate","Preis geprüft am","date"]
    ],
    Organisation: [
      ["duration","Dauer"],["min","Min. Gruppengröße","integer"],["max","Max. Gruppengröße","integer"],
      ["grades","Geeignete Schulstufen","multiple"],["requirements","Voraussetzungen","textarea"],
      ["venue","Indoor / Outdoor",["Indoor","Outdoor","Indoor & Outdoor"]],["rental","Ausrüstungsverleih"],
      ["season","Saison und Verfügbarkeit"],["registration","Anmeldung","textarea"]
    ],
    Sonstiges: [
      ["experience","Eigene Notizen und Erfahrungen","textarea"],["checked","Informationen geprüft am","date"],
      ["sourceUrl","Informationsquelle (URL)"],["favorite","Favorit","checkbox"],
      ["researchSources","Weitere Quellen (eine URL pro Zeile)","textarea"],
      ["researchId","Recherche-ID"],["region","Rechercheregion"],["researchStatus","Recherchestatus"],
      ["openQuestions","Offene Fragen","textarea"]
    ]
  };
  const fields = Object.values(sections).flat();
  const money = new Intl.NumberFormat("de-AT",{style:"currency",currency:"EUR"});
  const euros = value => money.format(value);
  const list = () => state.sportOffers?.items ?? [];
  const categories = () => [...new Set([...sports,...(state.sportOffers?.categories??[]),...list().flatMap(o=>o.sports)])];
  const strings = values => Array.isArray(values) && values.every(v=>typeof v==="string" && v.trim());
  const present = value => Array.isArray(value) ? value.length>0 : value!==undefined && value!=="" && value!==false;
  const filters = {};
  let selectedId, renderedBank, renderedId;

  function website(text) {
    try {
      const url = new URL(/^[a-z][\w+.-]*:/i.test(text) ? text : "https://"+text);
      if (["https:","http:"].includes(url.protocol)) return url.href;
    } catch {}
  }

  const sourceLinks=text=>(text??"").split(/\r?\n/).map(line=>line.trim()).filter(Boolean);

  function validate(bank) {
    const invalid = () => { throw Error("Ungültige Daten für externe Sportangebote."); };
    if (bank?.version!==1 || !strings(bank.categories) || !Array.isArray(bank.items)) invalid();
    const seen = new Set();
    for (const offer of bank.items) {
      if (!validId(offer?.id) || seen.has(offer.id) || typeof offer.name!=="string" || !offer.name.trim()) invalid();
      seen.add(offer.id);
      for (const [key,,type] of fields) {
        const value = offer[key];
        if (type==="multiple") {
          if (!strings(value) || (key==="grades" && value.some(v=>!grades.includes(v)))) invalid();
        } else if (value!==undefined) {
          if (type==="number" || type==="integer") {
            if (!Number.isFinite(value) || value<0 || (type==="integer" && (!Number.isSafeInteger(value) || value<1))) invalid();
          } else if (type==="checkbox") {
            if (typeof value!=="boolean") invalid();
          } else if (typeof value!=="string" || (type==="date" && !validDate(value)) ||
              (Array.isArray(type) && !type.includes(value))) invalid();
        }
      }
      if (["web","sourceUrl"].some(key=>offer[key] && !website(offer[key])) || sourceLinks(offer.researchSources).some(url=>!website(url)) || offer.min>offer.max) invalid();
      if (offer.photo!==undefined && (typeof offer.photo!=="string" || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(offer.photo))) invalid();
    }
  }

  function installResearchCatalog(data) {
    const bank=data.sportOffers ??= {version:1,items:[],categories:[]};
    if (bank.researchR01Installed===true) return;
    const types={
      "Schulangebot bestätigt":"Schulklassenangebot",
      "Schultarif bestätigt":"Schulklassenangebot",
      "Sportstätte / reguläres Angebot":"Sportstätte",
      "Kooperationskontakt / Schulangebot offen":"Kooperationspartner",
      "Selbst organisierte Route":"Outdoor-Route"
    };
    // Structured defaults only where the register identifies the basis. Full tariff text stays editable.
    const tariffs={
      "S05-001":{rate:28,rateUnit:"Pro Platz und Stunde",rateContext:"Mo–Do, 07–14 Uhr"},
      "S05-002":{rate:8,rateUnit:"Pro Platz und 30 Minuten",rateContext:"Schultarif bis 16 Uhr und 21–22 Uhr"},
      "S05-004":{rate:20,rateUnit:"Pro Platz und Stunde",rateContext:"Werktags 08–16 Uhr"},
      "S05-029":{price:8,coachRate:55,rateContext:"Unter 18 Jahren, zwei Stunden ohne Betreuung"},
      "S05-030":{price:3.1,rateContext:"Schultarif pro Kind"},
      "S05-031":{price:1.2,rateContext:"Saison 2026"},
      "S05-033":{rate:28,rateUnit:"Pro Platz und Stunde",rateContext:"Mo–Do, 07–14 Uhr laut allgemeiner Preisliste"},
      "S05-043":{rateUnit:"Pro SchülerIn"},
      "S05-044":{price:10,coachRate:55,rateContext:"Zwei Stunden"},
      "S05-050":{rateUnit:"Pro SchülerIn"},
      "S05-051":{rateUnit:"Pro Gruppe"},
      "S05-052":{rate:3.5,rateUnit:"Pro SchülerIn und Stunde",coachRate:55}
    };
    const normalize=text=>text.normalize("NFKC").toLowerCase().replace(/&/g," und ").replace(/[^\p{L}\p{N}]+/gu," ").trim();
    const key=(name,provider,place)=>[name,provider,place].map(value=>normalize(value??"")).join("|");
    const keys=new Set(bank.items.map(offer=>key(offer.name,offer.provider,offer.town)));
    const ids=new Set(bank.items.map(offer=>offer.id));
    for (const entry of sportOffersResearch.entries) {
      const rotpunkt=entry.researchId==="S05-029";
      const id=rotpunkt?"reference-rotpunkt-schulklassen":"research-"+entry.researchId;
      const identity=key(entry.name,entry.provider,entry.place);
      const rotpunktExists=rotpunkt && (bank.rotpunktReferenceInstalled===true ||
        bank.items.some(offer=>normalize(offer.provider??"").includes("rotpunkt") &&
          (normalize(offer.name).includes("schul") || offer.email?.trim().toLowerCase()===entry.email)));
      if (ids.has(id) || keys.has(identity) || rotpunktExists) continue;
      const address=entry.address?.match(/^(.+), (\d{4}) ([^,]+), (.+)$/);
      const offer={
        id,name:entry.name,provider:entry.provider,town:entry.place,sports:[entry.category],grades:[],
        description:entry.description,offerType:types[entry.researchStatus],researchId:entry.researchId,
        region:entry.region+" · "+sportOffersResearch.regionDefinitions[entry.region],
        researchStatus:entry.researchStatus,checked:entry.informationCheckedOn,
        sourceUrl:entry.sources[0],notes:entry.priceInformation,...tariffs[entry.researchId]
      };
      if (address) {
        offer.street=address[1];
        offer.zip=address[2];
        if (address[3]!==entry.place) offer.postalTown=address[3];
        offer.country=address[4];
      } else if (entry.address) offer.fullAddress=entry.address;
      if (entry.sources.length>1) offer.researchSources=entry.sources.slice(1).join("\n");
      if (/^(?:Schulgruppenpreis )?auf Anfrage\.$/i.test(entry.priceInformation)) offer.priceStatus="Auf Anfrage";
      if (entry.openQuestions) offer.openQuestions=entry.openQuestions;
      if (entry.email) offer.email=entry.email;
      if (entry.phone) offer.phone=entry.phone;
      bank.items.push(offer);
      ids.add(id);
      keys.add(identity);
    }
    bank.rotpunktReferenceInstalled=true;
    bank.researchR01Installed=true;
  }

  function save(original, replacement) {
    if (readOnly.matches) throw Error("Angebote sind mobil schreibgeschützt.");
    return commit(data=>{
      const bank = data.sportOffers ??= {version:1,items:[],categories:[]};
      if (original) {
        const index = bank.items.findIndex(o=>o.id===original.id);
        if (JSON.stringify(bank.items[index])!==JSON.stringify(original)) throw Error("Angebot zwischenzeitlich geändert. Bitte erneut öffnen.");
        if (replacement) bank.items[index]=replacement;
        else bank.items.splice(index,1);
      } else bank.items.push(replacement);
      for (const sport of replacement?.sports??[]) {
        if (!sports.includes(sport) && !bank.categories.includes(sport)) bank.categories.push(sport);
      }
      if (replacement?.photo && replacement.photo!==original?.photo) {
        const backup={...data,standaloneTournaments:data.standaloneTournaments??[]};
        if (new Blob([JSON.stringify(backup,null,2)]).size>16000000) {
          throw Error("Mit diesem Foto überschreitet die Sicherung 16 MB. Bitte ein kleineres Foto wählen.");
        }
      }
    });
  }

  function button(label, action, cls) {
    const control=node("button",label,cls);
    control.type="button";
    control.onclick=()=>run(action);
    return control;
  }

  function select(label, options, value) {
    const menu=node("select");
    menu.setAttribute("aria-label",label);
    menu.add(new Option(label,""));
    for (const option of options) menu.add(new Option(option,option));
    menu.value=value??"";
    return menu;
  }

  function link(label, href) {
    const anchor=node("a",label);
    anchor.href=href;
    if (href.startsWith("http")) {
      anchor.target="_blank";
      anchor.rel="noopener noreferrer";
    }
    return anchor;
  }

  function contact(o,key,short=false) {
    if (key==="sourceUrl") return link(o.sourceUrl,website(o.sourceUrl));
    if (key==="web") return link(short?"Website":o.web,website(o.web));
    if (key==="email") return link(short?"E-Mail":o.email,"mailto:"+encodeURIComponent(o.email).replace("%40","@"));
    if (key==="phone") return link(short?"Anrufen":o.phone,"tel:"+o.phone.replace(/[^+\d]/g,""));
  }

  function favorite(o) {
    const star=button("",async()=>{
      await save(o,{...o,favorite:!o.favorite});
      root.querySelector('[data-offer-favorite="'+o.id+'"]')?.focus({preventScroll:true});
    },"libStar offerStar");
    star.dataset.offerFavorite=o.id;
    star.append(offerIcon("star"));
    star.setAttribute("aria-label","Favorit · "+o.name);
    star.setAttribute("aria-pressed",String(!!o.favorite));
    return star;
  }

  /* R02 SVG-Lizenz
Lucide icons (01–04, 06–12)
ISC License
Copyright (c) 2026 Lucide Icons and Contributors
Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.
THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.


Icon 05: eigener Tennisschläger-Entwurf für BiondekSport; zur freien Nutzung, Anpassung und Weitergabe bereitgestellt.
  */
  const sportGraphics=new Map([
    ["Klettern & Bouldern", ["gymnastics", "01-klettern-berg.svg"]],
    ["Schwimmen & Wassersport", ["swimming", "02-wassersport.svg"]],
    ["Wintersport", ["general", "03-wintersport.svg"]],
    ["Ball- & Teamsport", ["ball", "04-ballsport.svg"]],
    ["Rückschlagspiele", ["coordination", "05-rueckschlagspiele-tennisschlaeger.svg"]],
    ["Outdoor & Abenteuer", ["general", "06-outdoor.svg"]],
    ["Kampfsport", ["gymnastics", "07-kampfsport.svg"]],
    ["Tanz & Bewegung", ["dance", "08-tanz.svg"]],
    ["Fitness & Gesundheit", ["fitness", "09-fitness.svg"]],
    ["Radsport", ["trend", "10-radsport.svg"]],
    ["Trendsport", ["trend", "11-trendsport.svg"]],
    ["Sonstige Angebote", ["general", "12-sonstige.svg"]]
  ]);
  const offerPaths={
    star:"m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9Z",
    web:"M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2",
    email:"M3 5h18v14H3ZM3 6l9 7 9-7",
    phone:"M7 3H4a1 1 0 0 0-1 1c0 9 8 17 17 17a1 1 0 0 0 1-1v-3l-5-2-2 2a15 15 0 0 1-7-7l2-2Z"
  };

  function offerIcon(name) {
    const path=offerPaths[name];
    const icon=appIcon(path?"offers":name);
    if (path) icon.firstElementChild.setAttribute("d",path);
    return icon;
  }

  function contactIcon(o,key) {
    const anchor=contact(o,key,true);
    anchor.title=anchor.textContent;
    anchor.setAttribute("aria-label",anchor.title);
    anchor.className="offerContactIcon";
    anchor.replaceChildren(offerIcon(key));
    return anchor;
  }

  function hasPublishedPriceText(o) {
    return !!o.researchId && /\d[\d,. /]*\s*(?:EUR\b|€)/u.test(o.notes??"");
  }

  function basePrice(o) {
    const amounts=[];
    if (o.price!=null) amounts.push(euros(o.price)+" pro SchülerIn");
    if (o.group!=null) amounts.push(euros(o.group)+" pro Gruppe");
    if (o.rate!=null) amounts.push(euros(o.rate)+(o.rateUnit?" · "+o.rateUnit:" · Abrechnungseinheit offen"));
    if (!amounts.length) return o.priceStatus??(hasPublishedPriceText(o)?"Preis siehe Hinweise":"Preis unbekannt");
    let label="Grundpreis "+amounts.join(" / ");
    if ([o.extra,o.groupExtra,o.transport,o.travel,o.coachRate].some(value=>value>0)) label+=" · zzgl. Zusatzkosten";
    else if (o.notes || o.rental) label+=" · Zusatzkosten möglich";
    return o.rateContext?label+" · "+o.rateContext:label;
  }

  function groupSize(o) {
    if (o.min!=null && o.max!=null) return o.min===o.max?String(o.min):o.min+"–"+o.max;
    if (o.min!=null) return "Ab "+o.min;
    if (o.max!=null) return "Bis "+o.max;
    return "";
  }

  function card(o) {
    const article=node("article",undefined,"libraryCard");
    const [area,file]=sportGraphics.get(o.sports[0])??sportGraphics.get("Sonstige Angebote");
    article.dataset.area=area;
    if (o.photo) {
      const photo=photoButton(o);
      photo.classList.add("libPreview");
      article.append(photo);
    } else {
      const preview=node("div",undefined,"libPreview offerSportIcon");
      const icon=node("span",undefined,"offerSportGlyph");
      // Resolve against the application document, including nested installations.
      const source=new URL("assets/offers/"+file,document.baseURI);
      icon.style.setProperty("--offer-sport-icon","url("+JSON.stringify(source.href)+")");
      preview.setAttribute("aria-hidden","true");
      preview.append(icon);
      article.append(preview);
    }
    const body=node("div",undefined,"libCardBody");
    const top=node("div",undefined,"offerRow");
    const title=button("",()=>open(o.id),"offerTitle");
    title.append(node("strong",o.name));
    top.append(title);
    if (!readOnly.matches) top.append(favorite(o));
    body.append(top);
    if (o.provider) body.append(node("span",o.provider));
    if (o.sports.length) {
      const tags=node("div",undefined,"libTags");
      tags.append(...o.sports.map(s=>node("span",s)));
      body.append(tags);
    }
    const meta=[o.town,o.offerType,o.venue,o.duration,o.km!=null ? o.km+" km" : ""].filter(Boolean);
    if (meta.length) body.append(node("small",meta.join(" · "),"libMeta"));
    body.append(node("b",basePrice(o)));
    const links=node("div",undefined,"offerLinks");
    for (const key of ["web","email","phone"]) if (o[key]) links.append(contactIcon(o,key));
    links.append(button("Details",()=>open(o.id)));
    body.append(links);
    article.append(body);
    return article;
  }

  function catalog() {
    const bar=node("div",undefined,"libBar");
    const create=button("Angebot hinzufügen",()=>edit(),"primary");
    create.prepend(offerIcon("plus"));
    bar.append(node("h1","Externe Sportangebote"));
    if (!readOnly.matches) bar.append(create);
    const tools=node("div",undefined,"libTools");
    const search=node("div",undefined,"libSearch");
    const query=node("input");
    query.type="search";
    query.placeholder="Angebote durchsuchen";
    query.setAttribute("aria-label",query.placeholder);
    query.value=filters.query??"";
    query.oninput=()=>{ filters.query=query.value; update(); };
    search.append(node("span"),query);
    const controls=node("div",undefined,"libFilterBar offerFilters");
    function filter(key,label,options) {
      if (!options.includes(filters[key])) delete filters[key];
      const menu=select(label,options,filters[key]);
      menu.dataset.active=String(!!menu.value);
      menu.onchange=()=>{
        filters[key]=menu.value;
        menu.dataset.active=String(!!menu.value);
        update();
      };
      controls.append(menu);
    }
    filter("sport","Sportart",categories());
    filter("type","Angebotsart",offerTypes);
    filter("town","Ort",[...new Set(list().map(o=>o.town).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"de")));
    filter("cost","Kosten",["Kostenlos","Kostenpflichtig","Preis unbekannt","Preis pro SchülerIn","Gruppenpreis"]);
    filter("grade","Schulstufe",grades);
    const fav=button("Favoriten",()=>{
      filters.favorite=!filters.favorite;
      update();
    });
    fav.prepend(offerIcon("star"));
    controls.append(fav);
    const status=node("div",undefined,"libResultBar");
    const count=node("p",undefined,"offerCount");
    count.setAttribute("role","status");
    const sort=select("Name (A–Z)",["Kosten pro SchülerIn","Gruppenpreis","Entfernung"],filters.sort);
    sort.onchange=()=>{ filters.sort=sort.value; update(); };
    sort.setAttribute("aria-label","Sortierung");
    const resultControls=node("div",undefined,"libResultControls");
    resultControls.append(sort);
    status.append(count,resultControls);
    tools.append(search,controls);
    const results=node("div",undefined,"offerGrid");
    root.replaceChildren(bar,tools,status,results);
    function update() {
      fav.setAttribute("aria-pressed",String(!!filters.favorite));
      const terms=query.value.toLowerCase().trim().split(/\s+/);
      const hits=list().filter(o=>{
        if (filters.favorite && !o.favorite || filters.type && o.offerType!==filters.type || filters.town && o.town!==filters.town ||
            filters.sport && !o.sports.includes(filters.sport) || filters.grade && !o.grades.includes(filters.grade)) return false;
        const paid=[o.price,o.group,o.rate,o.coachRate,o.extra,o.travel,o.groupExtra,o.transport].some(v=>v>0) || hasPublishedPriceText(o);
        const unknown=o.price==null && o.group==null && o.rate==null && o.priceStatus!=="Kostenlos" && !hasPublishedPriceText(o);
        switch (filters.cost) {
          case "Kostenlos": if (unknown || paid) return false; break;
          case "Kostenpflichtig": if (!paid) return false; break;
          case "Preis unbekannt": if (!unknown) return false; break;
          case "Preis pro SchülerIn": if (o.price==null && !(o.rate!=null && o.rateUnit==="Pro SchülerIn")) return false; break;
          case "Gruppenpreis": if (o.group==null && !(o.rate!=null && o.rateUnit==="Pro Gruppe")) return false; break;
        }
        const text=fields.map(([key])=>o[key]).join(" ").toLowerCase();
        return terms.every(term=>text.includes(term));
      });
      const key={"Kosten pro SchülerIn":"price",Gruppenpreis:"group",Entfernung:"km"}[sort.value];
      hits.sort((a,b)=>(a[key]??Infinity)-(b[key]??Infinity) || a.name.localeCompare(b.name,"de"));
      count.textContent=hits.length+(hits.length===1?" Angebot":" Angebote");
      results.replaceChildren(...hits.map(card));
      if (!hits.length) results.append(node("p",list().length?"Keine Treffer. Ändere die Suche oder die Filter.":"Noch keine Angebote vorhanden."));
    }
    update();
  }

  function photoButton(o) {
    const trigger=button("",()=>{
      const dialog=$("libGallery");
      $("libGalleryImage").src=o.photo;
      $("libGalleryImage").alt=o.name;
      $("libGalleryCaption").textContent=o.name;
      $("libGalleryPrev").hidden=$("libGalleryNext").hidden=true;
      $("libGalleryClose").onclick=()=>dialog.close();
      dialog.onkeydown=null;
      dialog.onclose=()=>{ $("libGalleryImage").removeAttribute("src"); trigger.focus(); };
      dialog.showModal();
    },"offerPhoto");
    const picture=node("img");
    picture.alt=o.name+" vergrößern";
    picture.src=o.photo;
    trigger.append(picture);
    return trigger;
  }

  async function compress(file) {
    const image=new Image();
    image.src=URL.createObjectURL(file);
    try {
      await image.decode();
      const scale=Math.min(1,960/Math.max(image.naturalWidth,image.naturalHeight));
      const canvas=node("canvas");
      canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
      canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
      return canvas.toDataURL("image/jpeg",.76);
    } finally { URL.revokeObjectURL(image.src); }
  }

  function input(type,value) {
    const control=node("input");
    control.type=type==="integer"?"number":type;
    if (control.type==="number") {
      control.min=type==="integer"?1:0;
      control.step=type==="integer"?1:0.01;
    }
    if (type==="checkbox") control.checked=!!value;
    else control.value=value??"";
    return control;
  }

  function labelled(title,control) {
    const label=node("label",title);
    if (control.type==="checkbox") {
      label.className="offerCheck";
      label.prepend(control);
    } else label.append(control);
    return label;
  }

  function edit(source={},copy=false) {
    if (readOnly.matches) return;
    const dialog=node("dialog",undefined,"offerEditor");
    const form=node("form");
    const heading=copy?"Angebot duplizieren":source.id?"Angebot bearbeiten":"Angebot hinzufügen";
    dialog.setAttribute("aria-label",heading);
    form.append(node("h2",heading));
    const body=node("div",undefined,"offerEditorBody");
    form.append(body);
    const photoField=node("div",undefined,"offerWide offerPhotoField");
    form.addEventListener("invalid",event=>{
      const section=event.target.closest("details");
      if (section) section.open=true;
    },true);
    for (const [title,entries] of Object.entries(sections)) {
      const section=node("details");
      section.open=title==="Allgemein";
      const group=node("div",undefined,"offerFields");
      section.append(node("summary",title),group);
      body.append(section);
      for (const [key,label,type="text"] of entries) {
        const value=source[key];
        if (key==="travel" && value==null) continue;
        if (type==="multiple") {
          const box=node("div",undefined,"offerWide");
          box.append(node("b",label));
          const choices=node("div",undefined,"offerChoices");
          const options=key==="sports"?categories():grades.filter(grade=>ahsGrades.includes(grade)||value?.includes(grade));
          const gradeChecks=[];
          for (const option of options) {
            const check=input("checkbox",value?.includes(option));
            check.name=key;
            check.value=option;
            choices.append(labelled(option,check));
            if (key==="grades" && ahsGrades.includes(option)) gradeChecks.push(check);
          }
          if (key==="grades") {
            const shortcuts=node("div",undefined,"offerChoices");
            for (const [label,selected] of [["Alle (AHS)",ahsGrades],["Unterstufe",ahsGrades.slice(0,4)],["Oberstufe",ahsGrades.slice(4)]]) {
              shortcuts.append(button(label,()=>{
                for (const check of gradeChecks) check.checked=selected.includes(check.value);
              }));
            }
            box.append(shortcuts);
          }
          box.append(choices);
          if (key==="sports") {
            const custom=input("text");
            custom.name="custom";
            box.append(labelled("Weitere Kategorien (mit Komma trennen)",custom));
          }
          group.append(box);
          continue;
        }
        let control;
        if (Array.isArray(type)) {
          control=select("Keine Angabe",type,value);
          control.setAttribute("aria-label",label);
        }
        else if (type==="textarea") {
          control=node("textarea");
          control.value=value??"";
        } else control=input(type,value);
        control.name=key;
        if (key==="name") {
          control.required=true;
          control.pattern=".*\\S.*";
          if (copy) control.value+=" (Kopie)";
        }
        const wrapper=labelled(label+(key==="name"?" *":""),control);
        if (type==="textarea") wrapper.className="offerWide";
        group.append(wrapper);
      }
      if (title==="Sonstiges") group.append(photoField);
      if (title==="Kosten" && source.travel!=null) {
        group.append(node("p","Wenn du den bisherigen Sammelbetrag auf die neuen Felder aufteilst, leere das Feld für den Sammelbetrag.","offerWide"));
      }
    }
    const file=input("file");
    file.accept="image/jpeg,image/png,image/webp,image/heic,image/heif";
    const preview=node("img");
    preview.alt="Vorschau des Angebotsfotos";
    let photo=source.photo, photoRequest=0;
    const remove=button("Foto entfernen",()=>{
      photoRequest++;
      photo=undefined;
      file.value="";
      submit.disabled=false;
      error.textContent="";
      updatePreview();
    });
    function updatePreview() {
      preview.hidden=remove.hidden=!photo;
      if (photo) preview.src=photo;
      else preview.removeAttribute("src");
    }
    file.onchange=async()=>{
      if (!file.files.length) return;
      const request=++photoRequest;
      submit.disabled=true;
      error.textContent="";
      try {
        const compressed=await compress(file.files[0]);
        if (request===photoRequest) {
          photo=compressed;
          updatePreview();
        }
      } catch {
        if (request===photoRequest) error.textContent="Dieses Foto konnte nicht geöffnet werden.";
      } finally {
        if (request===photoRequest) {
          file.value="";
          submit.disabled=false;
        }
      }
    };
    photoField.append(labelled("Lokales Foto",file),preview,remove);
    updatePreview();
    const error=node("p");
    error.setAttribute("role","alert");
    const actions=node("div",undefined,"offerRow");
    const submit=node("button","Speichern","primary");
    submit.type="submit";
    actions.append(button("Abbrechen",()=>dialog.close()),submit);
    const footer=node("div",undefined,"offerEditorFooter");
    footer.append(error,actions);
    form.append(footer);
    form.onsubmit=async event=>{
      event.preventDefault();
      if (submit.disabled) return;
      const data=new FormData(form);
      const offer={id:copy||!source.id?crypto.randomUUID():source.id};
      for (const [key,,type] of fields) {
        const value=data.get(key)?.trim();
        if (type==="multiple") offer[key]=data.getAll(key);
        else if (type==="checkbox") offer[key]=data.has(key);
        else if (value) offer[key]=["integer","number"].includes(type)?Number(value):value;
      }
      const added=data.get("custom").split(",").map(s=>s.trim()).filter(Boolean);
      offer.sports=[...new Set([...offer.sports,...added])];
      if (["web","sourceUrl"].some(key=>offer[key] && !website(offer[key])) || sourceLinks(offer.researchSources).some(url=>!website(url))) {
        error.textContent="Bitte die Webadressen der Website und Quellen prüfen.";
        return;
      }
      if (offer.min>offer.max) {
        error.textContent="Die maximale Gruppengröße ist kleiner als die Mindestgröße.";
        return;
      }
      submit.disabled=true;
      try {
        if (photo) offer.photo=photo;
        if (!dialog.open) return;
        await save(copy||!source.id?null:source,offer);
        dialog.close();
        open(offer.id);
      } catch (err) {
        error.textContent="Speichern fehlgeschlagen. "+err.message;
      } finally { submit.disabled=false; }
    };
    const notice=node("div",undefined,"mobileOnly");
    notice.append(node("p","Zum Weiterbearbeiten das Fenster vergrößern."),
      button("Entwurf verwerfen",()=>dialog.close()));
    dialog.append(form,notice);
    document.body.append(dialog);
    dialog.onclose=()=>dialog.remove();
    dialog.showModal();
  }

  function calculator(o) {
    const box=node("section",undefined,"offerPanel offerCalculator");
    const title=node("h2","Kostenrechner");
    title.tabIndex=-1;
    const grid=node("div",undefined,"offerFields");
    const count=input("integer");
    const rateMode="Tarif nach Abrechnungseinheit";
    const mode=select("Preis pro SchülerIn",["Gruppenpreis",rateMode],
      o.price!=null?"":o.group!=null?"Gruppenpreis":o.rateUnit || o.rate!=null?rateMode:"");
    const price=input("number",o.price??(o.priceStatus==="Kostenlos"?0:undefined));
    const group=input("number",o.group);
    const rate=input("number",o.rate);
    const rateUnit=select("Einheit wählen",units,o.rateUnit);
    rateUnit.setAttribute("aria-label","Abrechnungseinheit");
    const rateQuantity=input("number");
    const rateQuantityLabel=labelled("",rateQuantity);
    price.placeholder=group.placeholder=rate.placeholder="Unbekannt";
    grid.append(labelled("Anzahl der SchülerInnen",count),labelled("Berechnungsbasis",mode),
      labelled("Grundpreis pro SchülerIn (€)",price),labelled("Gruppenpreis (€)",group),
      labelled("Tarifbetrag (€)",rate),labelled("Abrechnungseinheit",rateUnit),rateQuantityLabel);

    const costs=new Map();
    const rows=node("div",undefined,"offerCostRows");
    const add=button("Kostenposition",()=>addCost("",undefined,"Pro SchülerIn",true));
    add.prepend(offerIcon("plus"));
    const result=node("output");
    const info=node("p");

    function addCost(label,amount,initialUnit="Pro SchülerIn",focus=false) {
      const row=node("div",undefined,"offerCostRow");
      const name=input("text",label);
      name.placeholder="z. B. Leihschuhe";
      const field=input("number",amount);
      field.placeholder="Unbekannt";
      const unit=select("Einheit wählen",units,initialUnit);
      const quantity=input("number");
      const quantityLabel=labelled("",quantity);
      unit.setAttribute("aria-label","Abrechnung");
      const enabled=input("checkbox",true);
      const remove=button("Entfernen",()=>{
        costs.delete(row);
        row.remove();
        add.focus();
        calculate();
      });
      enabled.onchange=()=>{
        field.disabled=unit.disabled=name.disabled=quantity.disabled=!enabled.checked;
        calculate();
      };
      row.append(labelled("Bezeichnung",name),labelled("Abrechnung",unit),
        labelled("Betrag (€)",field),labelled("Aktiv",enabled),remove,quantityLabel);
      costs.set(row,{field,unit,enabled,quantity,quantityLabel});
      rows.append(row);
      calculate();
      if (focus) name.focus();
    }

    function setQuantityLabel(label,control,unit,visible=true) {
      const text=quantityLabels[unit];
      label.hidden=!visible || !text;
      if (text) label.replaceChildren(text,control);
    }

    function multiplier(unit,quantity,pupils) {
      if (unit==="Pro SchülerIn") return pupils;
      if (unit==="Pro Gruppe") return 1;
      if (!unit || !quantity.value) return undefined;
      return quantity.valueAsNumber*(unit==="Pro SchülerIn und Stunde"?pupils:1);
    }

    function calculate() {
      const byRate=mode.value===rateMode;
      const isGroup=mode.value==="Gruppenpreis";
      price.parentElement.hidden=!!mode.value;
      group.parentElement.hidden=!isGroup;
      rate.parentElement.hidden=rateUnit.parentElement.hidden=!byRate;
      setQuantityLabel(rateQuantityLabel,rateQuantity,rateUnit.value,byRate);
      for (const cost of costs.values()) {
        setQuantityLabel(cost.quantityLabel,cost.quantity,cost.unit.value,cost.enabled.checked);
      }
      const base=byRate?rate:isGroup?group:price;
      const active=[...costs.values()].filter(cost=>cost.enabled.checked);
      const inputs=[count,base,...active.map(cost=>cost.field)];
      if (!rateQuantityLabel.hidden) inputs.push(rateQuantity);
      for (const cost of active) if (!cost.quantityLabel.hidden) inputs.push(cost.quantity);
      result.textContent="";
      if (inputs.some(field=>!field.validity.valid)) {
        info.textContent="Bitte Eingaben prüfen.";
        return;
      }
      const n=count.valueAsNumber;
      const factor=byRate?multiplier(rateUnit.value,rateQuantity,n):isGroup?1:n;
      if (!count.value || !base.value || factor===undefined) {
        info.textContent="SchülerInnenzahl und Grundpreis angeben. Bei Einheitentarifen auch die Abrechnungseinheit und gegebenenfalls die Menge eintragen.";
        return;
      }
      const cents=(field,multiple)=>Math.round(Number(field.value)*multiple*100);
      let total=cents(base,factor), partial=false;
      for (const {field,unit,quantity} of active) {
        const multiple=multiplier(unit.value,quantity,n);
        if (!field.value || multiple===undefined) partial=true;
        else total+=cents(field,multiple);
      }
      result.textContent=(partial?"Zwischensumme":"Gesamtkosten")+" "+euros(total/100)+" · "+euros(total/100/n)+" pro SchülerIn";
      info.textContent=partial?"Aktive Positionen ohne Betrag oder Menge sind unbekannt und fehlen in der Summe.":"";
    }

    grid.oninput=rows.oninput=calculate;
    grid.onchange=rows.onchange=calculate;
    box.append(title,grid,node("h3","Zusätzliche Kosten"),rows,add,result,info);
    if (o.rateContext) box.append(node("p",o.rateContext,"offerPriceNote"));
    if (o.notes) box.append(node("p",o.notes,"offerPriceNote"));
    addCost("Zusatzkosten",o.extra);
    if (o.travel==null || o.groupExtra!=null) addCost("Pauschale Zusatzkosten",o.groupExtra,"Pro Gruppe");
    if (o.travel==null || o.transport!=null) addCost("Fahrtkosten",o.transport,"Pro Gruppe");
    if (o.travel!=null) addCost("Bisheriger Sammelbetrag",o.travel,"Pro Gruppe");
    if (o.coachRate!=null) addCost("Betreuung",o.coachRate,"Pro Betreuungsperson und Stunde");
    return box;
  }

  function detail(o) {
    const actions=node("div",undefined,"offerLinks");
    actions.classList.add("libDetailTools");
    const back=button("Zur Trefferliste",()=>open(),"offerBack libHomeBack");
    back.prepend(offerIcon("back"));
    actions.append(back);
    if (!readOnly.matches) actions.append(button("Bearbeiten",()=>edit(o)),
      button("Duplizieren",()=>edit(o,true)),button("Löschen",async()=>{
        if (confirm("„"+o.name+"“ löschen?")) await save(o,null);
      }));
    const heading=node("div",undefined,"libGameTitle offerHeading");
    heading.append(node("h1",o.name));
    if (!readOnly.matches) heading.append(favorite(o));
    const calc=calculator(o);
    const summary=node("dl",undefined,"libGameFacts offerSummary");
    for (const [label,value] of [["Preis",basePrice(o)],["Dauer",o.duration],
          ["Umgebung",o.venue],["Gruppengröße",groupSize(o)]]) {
      if (!value) continue;
      const item=node("div");
      item.append(node("dt",label),node("dd",value));
      summary.append(item);
    }
    const jump=button("Zum Kostenrechner",()=>{
      calc.firstElementChild.focus({preventScroll:true});
      calc.scrollIntoView({block:"start"});
    });
    const header=node("header",undefined,"libGameHeader");
    header.append(heading,summary);
    root.replaceChildren(actions,header,jump);
    if (o.photo) root.append(photoButton(o));
    const grid=node("div",undefined,"offerGrid offerDetail");
    for (const [section,entries] of Object.entries(sections)) {
      const panel=node("section",undefined,"offerPanel");
      const dl=node("dl");
      if (section==="Standort") {
        const address=o.fullAddress || [o.street,[o.zip,o.postalTown??o.town].filter(Boolean).join(" "),o.country].filter(Boolean).join(", ");
        if (address) {
          const dd=node("dd");
          dd.append(link(address,"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(address)));
          dl.append(node("dt","Adresse"),dd);
        }
      }
      for (const [key,label,type] of entries) {
        if (!present(o[key]) || ["street","zip","postalTown","country","fullAddress","name","favorite"].includes(key) || (key==="town" && !o.postalTown && !o.fullAddress)) continue;
        const dd=node("dd");
        let value=o[key];
        if (type==="date") value=value.split("-").reverse().join(".");
        if (type==="multiple") value=value.join(", ");
        if (type==="number") value=key==="km"?value+" km":euros(value);
        if (key==="researchSources") {
          for (const url of sourceLinks(value)) {
            const line=node("div");
            line.append(link(url,website(url)));
            dd.append(line);
          }
        } else dd.append(contact(o,key)??String(value));
        dl.append(node("dt",label.replace(/ \((€|km|eine URL pro Zeile)\)$/,"")),dd);
      }
      if (dl.childElementCount) {
        panel.append(node("h2",section),dl);
        grid.append(panel);
      }
    }
    root.append(grid,calc);
  }

  function render() {
    const bank=JSON.stringify(state.sportOffers);
    if (renderedBank===bank && renderedId===selectedId && root.childElementCount) return;
    const offer=list().find(item=>item.id===selectedId);
    if (offer) detail(offer);
    else {
      selectedId=undefined;
      catalog();
    }
    renderedBank=bank;
    renderedId=selectedId;
  }

  function open(id) {
    selectedId=id;
    render();
    window.scrollTo(0,0);
  }

  return {validate,render,installResearchCatalog,home() { selectedId=undefined; showView("offers"); }};
})();
