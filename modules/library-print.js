"use strict";
const teachingPrint=(()=>{
  const names={overview:"Unterrichtsübersicht",stations:"Stationskarten",tasks:"Aufgabenkarten",game:"Spielanleitung",steps:"Methodische Übungsreihe",lesson:"Stundenbild",table:"Verlaufsplanung",material:"Materialübersicht",hall:"Hallenaufbauplan"};
  const labels={idea:"Unterrichtsidee",organization:"Organisation",procedure:"Ablauf",preparation:"Vorbereitung",setup:"Aufbau",rules:"Regeln",goal:"Lernziel",execution:"Bewegungsausführung",coaching:"Coaching",differentiation:"Differenzierung",easier:"Vereinfachungen",harder:"Erschwerungen",safety:"Sicherheit",stop:"Abbruchkriterien"};
  const profiles={
    compact:"Kompaktübersicht", station:"Stationsbetrieb",
    full:"Vollständiges Unterrichtspaket", custom:"Individuelle Zusammenstellung"
  };
  const presets={compact:["overview"],station:["overview","stations","material","hall"]};
  const formats=k=>k==="tasks"?["A5","A6","A4","2 × A5 auf A4","4 × A6 auf A4"]:k==="hall"?["A4","A3"]:["A4"];
  const cardType=k=>k==="stations"||k==="tasks";
  const documentName=(data,kind)=>data.type==="uebung"&&kind==="overview"?"Übungsübersicht":names[kind];
  const make=(doc,tag,text,cls)=>{
    const node=doc.createElement(tag);
    if(text)node.textContent=text;
    if(cls)node.className=cls;
    return node;
  };
  function choice(doc,host,label,choices,value){
    const wrapper=make(doc,"label",label),select=make(doc,"select");
    for(const [id,title] of choices){
      const option=make(doc,"option",title);
      option.value=id;
      select.append(option);
    }
    if(value!==undefined)select.value=value;
    wrapper.append(select);
    host.append(wrapper);
    return select;
  }
  function cardBlocks(data,plan,k){
    const stations=data.stations||[];
    const ordered=plan?.stations?.length
      ?plan.stations.map(binding=>stations.find(s=>s.id===binding.stationId)).filter(Boolean)
      :stations;
    if(k==="stations"||ordered.length)return ordered;
    if(data.type==="uebung"&&!data.steps?.length){
      const guide=data.guide||{};
      const blocks=[];
      const task=guide.procedure||guide.execution||guide.setup||data.summary;
      if(task)blocks.push({id:"procedure",title:data.title,text:task,part:"base",minutes:data.minutes,repetitions:data.repetitions});
      for(const [part,label] of [["easier","Erleichterung"],["harder","Erschwerung"]]){
        if(guide[part])blocks.push({id:part,title:data.title+" · "+label,text:guide[part],part});
      }
      return blocks;
    }
    return data.steps?.length?data.steps:data.guide?.procedure?[{title:data.title,text:data.guide.procedure}]:[];
  }
  const cardId=block=>block.id||"procedure";
  function paper(job){
    const sheet=job.format.includes("auf");
    const cls=sheet?(job.format.startsWith("2")?"two":"four"):job.format.toLowerCase();
    const landscape=job.kind==="hall"||cls==="two";
    const size=sheet?"A4":job.format;
    const margin=sheet||size==="A5"||size==="A6"?6:14;
    return {cls,size,landscape,margin};
  }
  // Keep the requested order and use one browser paper setup per consecutive group.
  function batches(jobs){
    const groups=[];
    for(const job of jobs){
      const {size,landscape,margin}=paper(job);
      const key=size+(landscape?" quer":" hoch")+" · "+margin+" mm Rand";
      if(groups.at(-1)?.key!==key)groups.push({key,jobs:[]});
      groups.at(-1).jobs.push(job);
    }
    return groups;
  }
  function open(data,entry,catalog,area,planId,renderGame,editGame){
    const doc=document,el=(tag,text,cls)=>make(doc,tag,text,cls);
    const dialog=el("dialog",null,"libPrintDialog"),form=el("form");
    const title=el("h2","Druck und Unterrichtspakete");
    title.id="libPrintTitle";dialog.setAttribute("aria-labelledby",title.id);
    const controls=el("div",null,"libPrintControls"),documents=el("div",null,"libPrintDocuments");
    const actions=el("div",null,"libPrintControls"),message=el("p",null,"libPrintHint");
    message.setAttribute("role","status");
    const storageKey="biondek.library.print."+data.id;
    let saved={};
    try{saved=JSON.parse(localStorage.getItem(storageKey))||{};}catch{}
    const plans=data.hallSetups||[];
    const available={overview:true,stations:data.stations?.length,tasks:cardBlocks(data,null,"tasks").length,
      game:data.type==="spiel",steps:data.steps?.length,lesson:data.lesson?.length,table:data.lesson?.length,
      material:plans.length||Array.isArray(data.material),hall:plans.length};
    const types=Object.keys(names).filter(k=>available[k]);
    const profile=Object.hasOwn(profiles,saved.profile)?saved.profile:"compact";
    const selected=Array.isArray(saved.selected)?[...new Set(saved.selected.filter(k=>types.includes(k)))]:data.type==="spiel"?["game"]:presets.compact;
    const order=Array.isArray(saved.order)?[...new Set([...saved.order.filter(k=>types.includes(k)),...types])]:types.slice();
    const state={
      profile,selected,order,format:saved.format&&typeof saved.format==="object"?saved.format:{},
      cards:saved.cards&&typeof saved.cards==="object"?saved.cards:{},
      plan:plans.find(p=>p.planId===saved.plan||!saved.plan&&p.planId===planId)?.planId||plans[0]?.planId,
      tone:saved.tone==="gray"?"gray":"color",numbered:saved.numbered!==false
    };
    const plan=()=>plans.find(p=>p.planId===state.plan);
    const enabled=k=>state.selected.includes(k);
    const settings=kind=>{
      const blocks=cardType(kind)?cardBlocks(data,plan(),kind):[];
      const ids=Array.isArray(state.cards[kind])?state.cards[kind]:blocks.map(cardId);
      return {kind,plan:plan(),numbered:state.numbered,cards:ids,
        format:formats(kind).includes(state.format[kind])?state.format[kind]:formats(kind)[0]};
    };
    const jobs=()=>state.order.filter(enabled).map(settings);
    const persist=()=>{try{localStorage.setItem(storageKey,JSON.stringify(state));}catch{}};
    const profileMenu=choice(doc,controls,"Druckprofil",Object.entries(profiles),state.profile);
    profileMenu.onchange=()=>{
      state.profile=profileMenu.value;
      if(state.profile!=="custom"){
        state.selected=(presets[state.profile]||types).filter(k=>types.includes(k));
        state.order=types.slice();
        state.cards={};
      }
      refresh();update();
    };
    if(plans.length){
      const hall=choice(doc,controls,"Hallenvariante",plans.map(p=>[p.planId,hallPlanner.setupOverview(p).hallName+" · "+p.planId]),state.plan);
      hall.onchange=()=>{state.plan=hall.value;refresh();update();};
    }
    const tone=choice(doc,controls,"Ausgabe",[["color","Farbe"],["gray","Graustufen"]],state.tone);
    tone.onchange=()=>{state.tone=tone.value;update();};
    function checkbox(host,text,checked,change,cls){
      const label=el("label",text,"libCheck"+(cls?" "+cls:"")),input=el("input");
      input.type="checkbox";input.checked=checked;
      label.prepend(input);host.append(label);
      input.onchange=()=>change(input.checked);
      return input;
    }
    function button(text,host,action,cls){
      const button=el("button",text,cls);
      button.type="button";button.onclick=action;host.append(button);
      return button;
    }
    button("Schließen",actions,()=>dialog.close());
    const preview=button("Druckvorschau öffnen",actions,()=>showPreview(data,catalog,area,jobs(),state.tone,edition,renderGame,editGame&&(()=>{
      dialog.close();
      editGame();
    })),"primary");
    const edition=entry.printEdition
      ?fetch(entry.printEdition).then(r=>r.ok?r.json():null).then(e=>e?.entryId===data.id&&e.version===data.version?e:null).catch(()=>null)
      :Promise.resolve(null);
    function update(){
      const list=jobs();
      const empty=list.some(job=>cardType(job.kind)&&!cardBlocks(data,job.plan,job.kind).some(b=>job.cards.includes(cardId(b))));
      preview.disabled=!list.length||empty;
      message.textContent=empty?"Wähle mindestens eine Karte je aktiviertem Kartentyp.":!list.length
        ?"Wähle mindestens einen Dokumenttyp."
        :batches(list).length>1?"Das Paket hat mehrere Druckabschnitte. Sie können in der Vorschau der Reihe nach einzeln gedruckt oder als PDF gespeichert werden.":"Die gewählten Dokumente können gemeinsam gedruckt werden.";
      persist();
    }
    function refresh(focus){
      documents.replaceChildren();
      const active=state.order.filter(enabled);
      for(const kind of state.order){
        const row=el("div",null,"libPrintDocument"),top=el("div",null,"libPrintControls");
        row.append(top);documents.append(row);
        const toggle=checkbox(top,documentName(data,kind),enabled(kind),checked=>{
          state.selected=checked?[...state.selected,kind]:state.selected.filter(k=>k!==kind);
          refresh({kind,toggle:true});update();
        });
        if(focus?.kind===kind&&focus.toggle)toggle.focus();
        if(!enabled(kind))continue;
        const config=settings(kind);
        if(formats(kind).length>1){
          const format=choice(doc,top,"Papierformat",formats(kind).map(f=>[f,f]),config.format);
          format.setAttribute("aria-label","Papierformat · "+names[kind]);
          format.onchange=()=>{state.format[kind]=format.value;update();};
        }else top.append(el("small",config.format+" Hochformat"));
        const position=active.indexOf(kind);
        for(const [offset,label] of [[-1,"Nach oben"],[1,"Nach unten"]]){
          const other=active[position+offset];
          const move=button(label,top,()=>{
            const from=state.order.indexOf(kind),to=state.order.indexOf(other);
            [state.order[from],state.order[to]]=[state.order[to],state.order[from]];
            refresh({kind,offset});update();
          });
          move.disabled=!other;
          move.setAttribute("aria-label",names[kind]+" "+label.toLowerCase());
          if(other&&focus?.kind===kind&&!focus.toggle){
            const preferred=active[position+focus.offset]?focus.offset:-focus.offset;
            if(offset===preferred)move.focus();
          }
        }
        if(!cardType(kind))continue;
        const cards=el("fieldset",null,"libPrintCards");
        cards.append(el("legend",names[kind]+" auswählen"));
        for(const block of cardBlocks(data,plan(),kind)){
          const id=cardId(block);
          checkbox(cards,block.title,config.cards.includes(id),checked=>{
            const ids=settings(kind).cards;
            state.cards[kind]=checked?[...ids,id]:ids.filter(value=>value!==id);
            update();
          });
        }
        if(kind==="tasks")checkbox(cards,"Kartennummern anzeigen",state.numbered,checked=>{state.numbered=checked;update();});
        row.append(cards);
      }
    }
    form.append(title,controls,documents,message,actions);dialog.append(form);
    form.onsubmit=event=>event.preventDefault();
    dialog.onclose=()=>dialog.remove();
    doc.body.append(dialog);refresh();update();dialog.showModal();
  }
  function fitGamePages(out,sheet,title){
    const doc=out.ownerDocument;
    const sourceGuide=sheet.querySelector(".libGuide");
    const cards=[...sourceGuide.children].filter(card=>!card.classList.contains("libDetailDocs"));
    const intro=[...sheet.children].filter(part=>part!==sourceGuide);
    const primary=new Set(["idea","scoring","goal","procedure","rules"]);
    const preferred=cards.findLastIndex(card=>primary.has(card.dataset.topic))+1;
    const breaks=[];
    for(let index=0;index<cards.length;index++){
      if(index>0)breaks.push({index,count:0,progress:index});
      if(cards[index].dataset.topic!=="rules")continue;
      const list=cards[index].querySelector(":scope > ul");
      const length=list?.children.length||0;
      for(let count=1;count<length;count++)breaks.push({index,count,progress:index+count/length});
    }
    breaks.sort((a,b)=>Math.abs(a.progress-preferred)-Math.abs(b.progress-preferred)||b.progress-a.progress);
    const limit=make(doc,"div",null,"game-page-limit");
    out.append(limit);
    const height=limit.getBoundingClientRect().height;
    limit.remove();
    function page(parts,front){
      const result=sheet.cloneNode(false),guide=sourceGuide.cloneNode(false);
      result.classList.add("game-paper-page");
      if(front)result.append(...intro.map(part=>part.cloneNode(true)));
      else{
        result.append(make(doc,"div",title,"game-paper-running-title"));
        guide.classList.add("game-paper-back");
      }
      guide.append(...parts.map(card=>card.cloneNode(true)));
      result.append(guide);
      return result;
    }
    function rulePart(card,from,to){
      const part=card.cloneNode(true),list=part.querySelector(":scope > ul");
      [...list.children].forEach((item,i)=>{if(i<from||i>=to)item.remove();});
      if(from)part.querySelector("h3").append(" (Fortsetzung)");
      return part;
    }
    for(const imageHeight of [68,54,40,32]){
      out.style.setProperty("--game-image-height",imageHeight+"mm");
      const single=page(cards,true);
      out.replaceChildren(single);
      if(single.getBoundingClientRect().height<=height)return 1;
      for(const {index,count} of breaks){
        const before=cards.slice(0,index),after=cards.slice(index);
        if(count){
          before.push(rulePart(cards[index],0,count));
          after[0]=rulePart(cards[index],count,Infinity);
        }
        const front=page(before,true);
        out.replaceChildren(front);
        if(front.getBoundingClientRect().height>height)continue;
        const back=page(after,false);
        out.append(back);
        if(back.getBoundingClientRect().height<=height)return 2;
      }
    }
    out.replaceChildren(sheet);
    sheet.classList.add("game-paper-page","game-paper-flow");
    sheet.prepend(make(doc,"p","Hinweis: Diese Spielanleitung benötigt mehr als zwei A4-Seiten.","game-paper-notice"));
    return null;
  }
  function showPreview(data,catalog,area,jobs,tone,edition,renderGame,editGame){
    const win=window.open("","_blank");
    if(!win){alert("Bitte das Vorschaufenster im Browser zulassen.");return;}
    const doc=win.document,el=(tag,text,cls)=>make(doc,tag,text,cls);
    doc.documentElement.lang="de";doc.title=data.title+" · Druckvorschau";
    const base=el("base");base.href=location.href;doc.head.append(base);
    const sheets=["theme","library-print"];
    if(renderGame&&jobs.some(job=>job.kind==="game"||data.type==="uebung"&&job.kind==="overview"))sheets.push("library");
    const styles=sheets.map(file=>new Promise((resolve,reject)=>{
      const link=el("link");
      link.rel="stylesheet";link.href=new URL("styles/"+file+".css",location.href);
      link.onload=resolve;link.onerror=reject;doc.head.append(link);
    }));
    const style=el("style"),bar=el("nav"),pages=el("div"),status=el("p");
    status.setAttribute("role","status");
    doc.head.append(style);doc.body.append(bar,pages);
    if(tone==="gray")pages.className="print-grayscale";
    const groups=batches(jobs);
    const sections=groups.map((group,i)=>[String(i),(i+1)+" · "+group.key+" · "+group.jobs.map(job=>documentName(data,job.kind)).join(", ")]);
    const menu=groups.length>1?choice(doc,bar,"Druckabschnitt",sections,"0"):null;
    const print=el("button","Drucken / PDF sichern");
    const printLong=el("button","Vollständig mit Zusatzseiten drucken");
    const shorten=el("button","Redaktionell kürzen");
    print.type="button";print.disabled=true;
    printLong.type=shorten.type="button";
    printLong.hidden=shorten.hidden=true;
    bar.append(print,status,shorten,printLong);
    shorten.onclick=()=>{
      editGame();
      win.close();
    };
    let printEdition,ready=false,revision=0;
    async function render(){
      const current=++revision;
      const games=[];
      const group=groups[Number(menu?.value||0)],{size,landscape,margin}=paper(group.jobs[0]);
      const sectionStatus=groups.length>1?"Abschnitt "+(Number(menu.value)+1)+" von "+groups.length+" · separat ausgeben.":"";
      print.disabled=true;
      print.hidden=false;
      printLong.hidden=shorten.hidden=true;
      status.textContent="Druckvorschau wird vorbereitet …";
      style.textContent="@page{size:"+size+(landscape?" landscape":" portrait")+";margin:"+margin+"mm;@bottom-right{content:counter(page);font:9pt sans-serif}}";
      pages.replaceChildren();
      for(const job of group.jobs){
        const out=el("main",null,paper(job).cls);
        out.style.setProperty("--area",tone==="gray"?"#4c4c4c":"var(--bs-area-"+area+")");
        pages.append(out);
        if(data.type==="uebung"&&job.kind==="overview"&&renderGame){
          out.classList.add("exercise-paper");
          out.append(renderGame(job.plan));
        }else if(job.kind==="game"&&renderGame){
          const sheet=renderGame(job.plan);
          out.classList.add("game-paper");
          out.append(sheet);
          games.push({out,sheet});
        }
        else renderDocument(doc,out,data,catalog,job,printEdition);
      }
      if(games.length||data.type==="uebung"){
        const decoded=await Promise.allSettled([...pages.querySelectorAll("img")].map(img=>img.decode()));
        if(current!==revision||win.closed)return;
        if(data.type==="uebung"&&decoded.some(result=>result.status==="rejected")){
          status.textContent="Ein Übungsbild konnte nicht geladen werden. Öffne die Vorschau erneut.";
          return;
        }
        await doc.fonts.ready;
      }
      if(current!==revision||win.closed)return;
      const overlong=games.filter(({out,sheet})=>!fitGamePages(out,sheet,data.title)).length;
      const warning=overlong?"Die Spielanleitung passt nicht auf zwei A4-Seiten. Kürze sie redaktionell oder wähle bewusst den vollständigen Druck mit Zusatzseiten.":"";
      status.textContent=[sectionStatus,warning].filter(Boolean).join(" ");
      print.hidden=Boolean(overlong);
      print.disabled=Boolean(overlong);
      printLong.hidden=!overlong;
      shorten.hidden=!overlong||!editGame;
    }
    if(menu)menu.onchange=()=>{if(ready)render();};
    async function printPages(control){
      if(control.hidden||control.disabled)return;
      control.disabled=shorten.disabled=true;if(menu)menu.disabled=true;
      try{
        await Promise.all([...pages.querySelectorAll("img")].map(img=>img.decode()));
        await doc.fonts.ready;
        win.print();
      }catch{status.textContent+=" Die Druckausgabe konnte nicht vorbereitet werden.";}
      finally{control.disabled=shorten.disabled=false;if(menu)menu.disabled=false;}
    }
    print.onclick=()=>printPages(print);
    printLong.onclick=()=>printPages(printLong);
    status.textContent="Druckvorschau wird vorbereitet …";
    Promise.all([edition,...styles]).then(([copy])=>{
      if(win.closed)return;
      printEdition=copy;ready=true;return render();
    }).catch(()=>{status.textContent="Die Druckvorschau konnte nicht geladen werden.";});
  }
  function renderDocument(doc,out,data,catalog,job,edition){
    const el=(tag,text,cls)=>make(doc,tag,text,cls);
    const {kind:k,plan:p}=job,g=data.guide||{};
    const sheet=out.className==="two"||out.className==="four";
    const status={entwurf:"Entwurf",test:"Test",freigegeben:"Freigegeben"}[data.status]||data.status;
    const media=(data.media||[]).filter(m=>!m.file.endsWith(".pdf")&&m.role!=="vereinfachungsillustration"&&(!m.planId||m.planId===p?.planId)&&(!m.hallSize||m.hallSize===({school:"groer-turnsaal",small:"kleiner-turnsaal"})[p?.preset]));
    const notes=(host,label,value)=>{if(!value)return;const s=el("section",null,label.startsWith("Sicherheit")?"safety":["Vereinfachungen","Erschwerungen"].includes(label)?label.toLowerCase():null);s.append(el("h3",label),el("p",value));host.append(s);};
    const images=(host,list)=>{for(const m of list){const img=el("img");img.src=new URL("library/items/"+data.id+"/"+m.file,location.href);img.alt=m.label;host.append(img);}};
    function page(title,ordinal){const a=el("article",null,k);a.append(el("small",["BiondekSport",names[k],p&&hallPlanner.setupOverview(p).hallName,status].filter(Boolean).join(" / ")));const heading=el("h1",null,"card-title");if(ordinal)heading.append(el("span",ordinal,"ordinal"));heading.append(el("span",title));a.append(heading);out.append(a);return a;}
    const stations=p?.stations?.length?p.stations.map(b=>data.stations.find(s=>s.id===b.stationId)):data.stations;
    const stationEdition=id=>{
      const base=edition?.stationen?.[id];
      return {...base,...base?.varianten?.[p?.planId]};
    };
    const fields=(host,obj,keys)=>keys.forEach(key=>notes(host,labels[key],obj[key]));
    if(k==="tasks"||k==="stations"){
      for(const [i,b] of cardBlocks(data,p,k).entries()){
        if(!job.cards.includes(cardId(b)))continue;
        const v=stationEdition(b.id);
        const title=v.titel||b.title.replace(/^\d+\s*·\s*/,"");
        if(b.part){
          const a=el("article",null,"tasks exercise-task");
          const heading=el("h1",null,"card-title");
          if(job.numbered)heading.append(el("span",String(i+1),"ordinal"));
          heading.append(el("span",title));
          a.append(heading);
          if(data.status==="entwurf")a.append(el("small",status));
          const load=[b.minutes&&b.minutes+" min",b.repetitions].filter(Boolean);
          if(load.length)a.append(el("strong",load.join(" · ")));
          const pictures=teachingLibrary.exerciseImages(data,b.part,p);
          if(pictures.length){
            const panel=el("div",null,"exercise-images");
            for(const picture of pictures){
              const slot=el("div");
              images(slot,[picture]);
              panel.append(slot);
            }
            a.append(panel);
          }
          notes(a,"Arbeitsauftrag",b.text);
          if(b.part==="base")notes(a,"Bewegungshinweise",g.coaching);
          notes(a,"Sicherheit",[g.safety,g.stop].filter(Boolean).join("\n"));
          out.append(a);
          continue;
        }
        const a=page(title,k==="stations"||job.numbered?String(i+1):null);
        a.append(el("small",[b.minutes&&b.minutes+" min",v.umfang||b.repetitions].filter(Boolean).join(" · ")));
        const general=b.id?[]:media.filter(m=>!m.target);
        const illustrations=b.id?media.filter(m=>m.target===b.id):
          [general.find(m=>m.role==="hauptvisualisierung")||general[0]].filter(Boolean);
        if(k==="stations"&&illustrations.length){
          const panel=el("div",null,"station-illustrations");
          for(const illustration of illustrations){
            const slot=el("div");
            images(slot,[illustration]);panel.append(slot);
          }
          a.append(panel);
        }else images(a,illustrations);
        notes(a,"Arbeitsauftrag",v.schritte?.map((t,j)=>(j+1)+". "+t).join("\n")||b.text||b.execution);
        notes(a,"Sicherheit",v.sicherheit||b.safety);
      }
    }else{
      const a=page(data.title);
      if(k==="material"||k==="hall"){
        if(k==="hall"){const map=el("div",null,"map");const record=hallLibrary.copy(data,p.planId);for(const item of record.items){const title=stationEdition(item.libraryStation?.stationId).titel;if(title)item.stationName=title;}map.innerHTML=hallPlanner.libraryDrawing(record);a.append(map);}
        if(p){const devices=el("div",null,k==="hall"?"device-strip":"device-gallery");for(const d of hallPlanner.libraryDevices(p.items)){const row=el("section",null,"device");row.innerHTML=d.image;if(k==="hall")row.append(el("b",d.count+" × "+d.name));else row.append(el("b",d.count+" ×","device-count"),el("span",d.name));devices.append(row);}if(devices.children.length)a.append(devices);
          notes(a,"Fixanlagen",[...new Set((p.stations||[]).flatMap(b=>b.fixtures||[]))].map(hallLibrary.fixtureLabel).join(", "));if(k==="material")notes(a,"Sicherheit und Aufbauprüfung",edition?.plans?.[p.planId]?.pruefung||p.notes);}
        else notes(a,"Material",data.material.map(m=>m.quantity+" × "+m.name+" · "+({total:"insgesamt",pair:"pro Paar",person:"pro Person",station:"pro Station",team:"pro Mannschaft",group:"pro Kleingruppe",unknown:"Bezug unbekannt"})[m.basis]).join("\n")||"Ohne Geräte");
      }else if(["lesson","steps","table"].includes(k)){
        const blocks=data.steps||data.lesson;
        const total=data.minutes||(blocks.every(b=>b.minutes)&&blocks.reduce((n,b)=>n+b.minutes,0));if(total)a.append(el("p",total+" min"));
        if(data.lesson&&blocks.every(b=>b.minutes)){const line=el("div",null,"timeline");blocks.forEach((b,i)=>{const s=el("span",String(i+1));s.style.flex=b.minutes;line.append(s);});a.append(line);}
        const phaseImages=blocks.map(b=>media.filter(m=>m.target===b.id));
        const showImages=k!=="table"||phaseImages.some(list=>list.length);
        let rows=a;
        if(k==="table"){
          const table=el("table"),header=el("thead"),row=el("tr");
          if(showImages)row.append(el("th","Bild"));
          row.append(el("th","Phase, Zeit und Auftrag"));
          header.append(row);
          rows=el("tbody");table.append(header,rows);a.append(table);
        }
        blocks.forEach((b,i)=>{
          const row=el(k==="table"?"tr":"section",null,k==="table"?null:"sequence");
          const body=el(k==="table"?"td":"div");
          if(showImages){
            const pic=el(k==="table"?"td":"div");
            images(pic,phaseImages[i]);row.append(pic);
          }
          row.append(body);rows.append(row);
          body.append(el("h2",(i+1)+" · "+b.title.replace(/^\d+\s*·\s*/,"")),el("small",[catalog.taxonomy.phases[b.phase],b.minutes&&b.minutes+" min",b.repetitions].filter(Boolean).join(" · ")));
          notes(body,"Aufgabe",b.text);notes(body,"Unterrichtsinhalt",catalog.entries.find(e=>e.id===b.entryId)?.title);fields(body,b,["goal","execution","organization","coaching","differentiation","easier","harder","safety"]);});
        fields(a,g,["safety","stop"]);
      }else{
        a.append(el("p",[data.minutes&&data.minutes+" min",...(data.phases||[]).map(id=>catalog.taxonomy.phases[id]),data.participants&&data.participants.min+"–"+data.participants.max+" Personen"].filter(Boolean).join(" · ")));
        images(a,[media.find(m=>m.role==="hauptvisualisierung")||media[0]].filter(Boolean));notes(a,"Unterrichtsidee",g.idea||data.summary);notes(a,"Lernziele",data.goals?.join("\n"));const check=edition?.plans?.[p?.planId]?.pruefung;fields(a,g,check?["preparation","procedure","rules","stop"]:["preparation","organization","setup","procedure","rules","safety","stop"]);if(check){notes(a,"Organisation – allgemeine Anforderungen beider Hallen",g.organization);notes(a,"Aufbau",edition.plans[p.planId].hinweis);notes(a,"Sicherheit und Aufbauprüfung",check);notes(a,"Sicherheit – allgemeine Anforderungen beider Hallen",g.safety);}if(k==="overview")for(const station of stations||[])notes(a,"Sicherheit – "+station.title,station.safety);for(const s of data.sections||[])notes(a,s.title,s.text);
        if(k==="game"&&data.material)notes(a,"Material",data.material.map(m=>m.quantity+" × "+m.name).join(", ")||"Ohne Geräte");
      }
    }
    for(const a of out.children){
      if(!a.classList.contains("exercise-task"))a.append(el("footer",data.title+" · Inhaltsversion "+data.version+" · "+status));
    }
    if(sheet){
      const cards=[...out.children],perSheet=out.className==="two"?2:4;
      for(let i=0;i<cards.length;i+=perSheet){
        const group=el("div",null,"print-sheet");
        group.append(...cards.slice(i,i+perSheet));out.append(group);
      }
    }
  }
  return {open};
})();
