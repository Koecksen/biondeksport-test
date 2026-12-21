"use strict";
let roundClockUI, refreshTimerTemplates;
(()=>{
  const byId=id=>document.getElementById(id);
  const test=byId("timerTest"), presentation=byId("timerPresentation");
  const clock=byId("timerClock"), expand=byId("timerExpand"), soundToggle=byId("timerSound");
  const modes=[...byId("timerModes").querySelectorAll("button")];
  const presets={
    count:[["30 s",{minutes:0,seconds:30}],["1 min",{minutes:1,seconds:0}],["2 min",{minutes:2,seconds:0}],["5 min",{minutes:5,seconds:0}]],
  };
  const contexts=new Map();
  let sessionId, clocks, sound;
  const settingsKey="biondeksport.timer.v1";
  const fields={
    watch:[],
    count:[["hours","Stunden",0,99],["minutes","Minuten",0,59],["seconds","Sekunden",0,59]],
    interval:[["prep","Vorbereitung",0],["work","Belastung",1],["rest","Erholung",0],
      ["rounds","Runden",1,99],["sets","Sätze",1,99],["breakTime","Satzpause",0],["cool","Ausklang",0]]
  };
  const sections=[
    ["Vorbereitung","Zeit bis zur ersten Belastung.",["prep"]],
    ["Runden","Eine Runde umfasst Belastung und Erholung. Nach der letzten Belastung entfällt die Erholung.",["work","rest","rounds"]],
    ["Sätze","Ein Satz ist ein Block aus mehreren Runden. Die Satzpause liegt zwischen zwei Blöcken.",["sets","breakTime"]],
    ["Ausklang","Zeit nach der letzten Belastung.",["cool"]]
  ];
  const fieldLabels={prep:"Vorbereitungszeit",work:"Belastung",rest:"Erholung",rounds:"Runden pro Satz",sets:"Anzahl der Sätze",breakTime:"Pause zwischen Sätzen",cool:"Ausklangzeit"};
  const fieldPhases={work:"work",rest:"rest",breakTime:"break"};
  let saved={};
  try {saved=JSON.parse(localStorage.getItem(settingsKey)) || {};} catch {}
  soundToggle.checked=saved.sound!==false;
  const output=createTimerOutput(window);
  const profile=byId("timerProfile"), volume=byId("timerVolume");
  const warnings=byId("timerWarnings"), voice=byId("timerVoice"), preview=byId("timerPreview");
  profile.value=Object.hasOwn(timerSounds.profiles,saved.profile)?saved.profile:"hall";
  volume.value=Number.isFinite(saved.volume)?saved.volume:75;
  warnings.checked=saved.warnings!==false;
  voice.checked=saved.voice===true;
  function options(){
    return {profile:profile.value,volume:Number(volume.value),warnings:warnings.checked,voice:voice.checked};
  }
  function audioStatus(){
    byId("timerSoundProfile").textContent=profile.selectedOptions?.[0]?.textContent ?? "";
    const silent=profile.value==="silent";
    if(silent) soundToggle.checked=false;
    const available=!!output.localVoice();
    voice.disabled=!available || silent;
    warnings.disabled=volume.disabled=silent;
    preview.disabled=silent || !Number(volume.value) || !soundToggle.checked;
    byId("timerPercent").textContent=volume.value+" %";
    byId("timerVoiceInfo").textContent=available
      ?"Ansagen ersetzen die Phasentöne.":"Keine lokale deutsche Stimme verfügbar. Die App verwendet Signaltöne.";
  }
  window.speechSynthesis?.addEventListener?.("voiceschanged",audioStatus);
  audioStatus();
  for(const field of [profile,warnings,voice,volume]){
    field.oninput=()=>{
      output.stop();
      if(field===profile) soundToggle.checked=profile.value!=="silent";
      audioStatus();
      remember();
    };
  }
  preview.onclick=()=>{output.unlock();signal("work",false,true);};
  function signal(event,short=false,previewOnly=false){
    if(!soundToggle.checked || profile.value==="silent" || !Number(volume.value)) return;
    if(event.startsWith("warning") && !warnings.checked) return;
    const settings=options();
    if(previewOnly || (short && settings.warnings)) settings.voice=false;
    output.play(event,settings);
  }
  function fresh(mode){
    const c={mode,started:null,elapsed:0,done:false,marks:[],hours:0,minutes:2,seconds:0,
      prep:10,work:20,rest:10,rounds:8,sets:1,breakTime:60,cool:0};
    for(const [key,,min,max=3599] of fields[mode]){
      const value=saved[mode]?.[key];
      if(Number.isInteger(value) && value>=min && value<=max) c[key]=value;
    }
    return c;
  }
  function remember(c){
    Object.assign(saved,options(),{sound:soundToggle.checked});
    if(c && valid(c)) saved[c.mode]=Object.fromEntries(fields[c.mode].map(([key])=>[key,c[key]]));
    try {localStorage.setItem(settingsKey,JSON.stringify(saved));} catch {}
  }
  function valid(c){
    return fields[c.mode].every(([key,,min,max=3599])=>Number.isInteger(c[key]) && c[key]>=min && c[key]<=max);
  }
  function plan(c){
    const steps=[];
    let total=0;
    function add(phase,label,seconds,round,set){
      if(!seconds) return;
      const duration=seconds*1000;
      steps.push({phase,label,round,set,duration,start:total,end:total+duration});
      total+=duration;
    }
    if(valid(c) && c.mode==="interval"){
      add("prep","Vorbereitung",c.prep,1,1);
      for(let set=1;set<=c.sets;set++){
        for(let round=1;round<=c.rounds;round++){
          add("work","Belastung",c.work,round,set);
          if(round<c.rounds) add("rest","Erholung",c.rest,round,set);
        }
        if(set<c.sets) add("break","Satzpause",c.breakTime,c.rounds,set);
      }
      add("cool","Ausklang",c.cool,c.rounds,c.sets);
    }
    return {steps,total};
  }
  function open(id){
    sessionId=id;
    if (!contexts.has(id)) contexts.set(id,{watch:fresh("watch"),count:fresh("count"),interval:fresh("interval"),kind:saved.kind==="interval" || saved.kind==="count" ? saved.kind : "watch"});
    clocks=contexts.get(id);
    const tests=testCatalog(state).filter(t=>!t.deleted && unitFactor(t));
    test.replaceChildren(...tests.map(t=>new Option(t.name,t.id)));
    if(tests.some(t=>t.id===clocks.test)) test.value=clocks.test;
    byId("timerBack").hidden=!id;
    showView("timers");
    setup();
  }
  function unitFactor(t){return unitGroups.find(g=>g.name==="Zeit").units.find(u=>u[0]===t.unit)?.[2];}
  byId("tabTimers").onclick=()=>open(null);
  byId("lessonTimer").onclick=()=>open(selected);
  byId("timerBack").onclick=()=>showView("attendance");
  for(const button of modes) button.onclick=()=>{clocks.kind=button.dataset.timerMode;
    saved.kind=clocks.kind;
    remember();
    setup();};
  expand.onclick=()=>{
    if(presentation.open){presentation.close();return;}
    presentation.append(clock);
    expand.textContent="";
    expand.setAttribute("aria-label","Verkleinern");
    expand.title="Verkleinern";
    presentation.showModal();
    expand.focus();
  };
  presentation.onclose=()=>{
    byId("timerStage").append(clock);
    expand.textContent="Großansicht";
    expand.removeAttribute("aria-label");
    expand.title="";
    expand.focus();
  };
  soundToggle.onchange=()=>{
    output.stop();
    if(soundToggle.checked){
      if(profile.value==="silent") profile.value="hall";
      output.unlock();
    }
    audioStatus();
    remember();
  };
  test.onchange=()=>{clocks.test=test.value;marks();};
  byId("timerJump").onclick=()=>byId("timerToggle").focus();

  function configure(c){
    const pause=byId("timer-breakTime");
    if(pause){
      pause.parentElement.parentElement.hidden=c.sets<=1;
      pause.disabled=c.sets<=1;
      if(c.sets<=1 && !pause.validity.valid) pause.value=c.breakTime=60;
    }
    c.plan=plan(c);
    setText("timerTotalValue",c.mode==="interval" && valid(c)?format(c.plan.total):"–");
    if(c.mode==="interval") showPlan(c.plan);
    draw();
  }

  function showPlan({steps}){
    const flow=byId("timerFlow"), summary=byId("timerSummary");
    const legend=byId("timerLegend");
    legend.replaceChildren();
    flow.replaceChildren();
    if(!steps.length){
      summary.textContent="";
      flow.append(node("p","Der Ablauf erscheint, sobald alle Werte gültig sind."));
      return;
    }
    for(const phase of ["work","rest"]){
      const step=steps.find(item=>item.phase===phase);
      if(!step) continue;
      const key=node("span",step.label+" "+step.duration/1000+" s");
      key.dataset.phase=phase;
      legend.append(key);
    }
    const blocks=[];
    let workCount=0;
    for(const step of steps){
      if(step.phase==="work" || step.phase==="rest"){
        (blocks[step.set-1] ??= {phases:[]}).phases.push(step);
        if(step.phase==="work") workCount++;
      }else if(step.phase==="break") blocks[step.set-1].pause=step;
    }
    function chip(step){
      const name=step.label+(step.phase==="work"?" "+step.round:"");
      const tile=node("span",name+" · "+step.duration/1000+" s","timerFlowPhase");
      tile.dataset.phase=step.phase;
      return tile;
    }
    function segment(step){
      const tile=node("span",step.phase==="work"?String(step.round):"","timerFlowSegment");
      tile.dataset.phase=step.phase;
      tile.style.flexGrow=step.duration/1000;
      tile.title=step.label+(step.phase==="work"?" "+step.round:"")+" · "+step.duration/1000+" s";
      tile.setAttribute("role","img");
      tile.setAttribute("aria-label",tile.title);
      return tile;
    }
    if(steps[0].phase==="prep") flow.append(chip(steps[0]));
    for(const [index,block] of blocks.entries()){
      if(blocks.length>3 && index===1){
        flow.append(node("p",(blocks.length-2)+" weitere Sätze"+(blocks[0].pause?" mit Satzpausen":"")));
      }
      if(blocks.length>3 && index>0 && index<blocks.length-1) continue;
      const group=node("div",undefined,"timerFlowSet");
      const heading=node("div",undefined,"timerFlowHeading");
      const duration=block.phases.at(-1).end-block.phases[0].start;
      heading.append(node("h3","Satz "+(index+1)),node("span",format(duration)));
      group.append(heading);
      const phases=node("div",undefined,"timerFlowPhases");
      const {length}=block.phases;
      if(length<=11 || block.phases.at(-1).round<=10){
        phases.append(...block.phases.map(segment));
      }else{
        const omitted=node("span","…","timerFlowOmitted");
        omitted.title=(length-11)+" weitere Phasen";
        omitted.setAttribute("aria-label",omitted.title);
        phases.append(...block.phases.slice(0,8).map(segment),omitted,...block.phases.slice(-3).map(segment));
      }
      group.append(phases);
      flow.append(group);
      if(block.pause) flow.append(chip(block.pause));
    }
    const last=steps.at(-1);
    if(last.phase==="cool") flow.append(chip(last));
    const sets=blocks.length;
    summary.textContent=sets+(sets===1?" Satz":" Sätze")+" · "+workCount+
      (workCount===1?" Belastung":" Belastungen");
  }

  function setup(){
    const c=clocks[clocks.kind], box=byId("timerConfig"), shortcuts=byId("timerPresets");
    const locked=c.started!==null || c.paused || c.done;
    const icons={watch:"timers",count:"hourglass",interval:"repeat"};
    for(const button of modes){
      const mode=button.dataset.timerMode;
      if(!button.firstElementChild) button.prepend(appIcon(icons[mode]));
      button.setAttribute("aria-pressed",String(mode===c.mode));
    }
    const interval=c.mode==="interval", settings=byId("timerSettings");
    const audio=byId("timerAudio"), stage=byId("timerStage");
    if(interval){
      stage.before(settings);
      if(locked) stage.before(audio);
      else settings.append(audio);
    }else{
      stage.before(audio);
      stage.after(settings);
    }
    audio.hidden=c.mode==="watch";
    byId("timerTemplates").hidden=!interval || locked;
    byId("timerConfigTitle").hidden=byId("timerPreviewPanel").hidden=!interval;
    byId("timerSettings").hidden=c.mode==="watch" || locked;
    box.replaceChildren();
    shortcuts.replaceChildren();
    byId("timerSaveActions").hidden=!interval || locked;
    byId("timerTemplateStatus").textContent="";
    refreshTimerTemplates();
    byId("timersView").dataset.mode=c.mode;
    const groups=new Map();
    if(interval) for(const [title,description,keys] of sections){
      const group=node("section",undefined,"timerConfigGroup");
      group.append(node("h3",title),node("p",description));
      box.append(group);
      for(const key of keys) groups.set(key,group);
    }
    for(const [key,title,min,max=3599] of fields[c.mode]){
      const duration=interval && max===3599;
      const row=node("div",undefined,"timerConfigRow");
      const label=node("label",(fieldLabels[key] ?? title)+(duration?" (s)":""));
      const controls=node("div"), input=node("input");
      Object.assign(input,{id:"timer-"+key,type:"number",inputMode:"numeric",min,max,step:1,required:true,value:c[key]??""});
      if(fieldPhases[key]) label.dataset.phase=fieldPhases[key];
      label.htmlFor=input.id;
      input.oninput=()=>{
        c[key]=input.value===""?null:input.valueAsNumber;
        configure(c);
      };
      input.onchange=()=>remember(c);
      function adjust(delta){
        const button=node("button",delta<0?"−":"+");
        button.setAttribute("aria-label",title+(delta<0?" verringern":" erhöhen"));
        button.onclick=()=>{
          input.value=Math.min(max,Math.max(min,Math.trunc(c[key]??min)+delta));
          input.oninput();
          remember(c);
        };
        return button;
      }
      controls.append(adjust(-1),input,adjust(1));
      row.append(label,controls);
      (groups.get(key) ?? box).append(row);
    }
    for(const [title,values] of presets[c.mode] ?? []){
      const button=node("button",title);
      button.onclick=()=>{
        Object.assign(c,values,{hours:0});
        remember(c);
        setup();
      };
      shortcuts.append(button);
    }
    byId("timerNotice").textContent="";
    configure(c);
    marks();
    syncWake();
  }
  const list=byId("timerTemplateList"), menu=byId("timerTemplateMenu");
  const update=byId("timerUpdate"), status=byId("timerTemplateStatus");
  function loadTemplate(item,start=false){
    output.stop();
    const c=clocks.interval;
    for(const [key] of fields.interval) c[key]=item[key];
    c.template=item;
    profile.value=item.audio.profile;
    volume.value=item.audio.volume;
    voice.checked=item.audio.voice;
    warnings.checked=item.audio.warnings;
    soundToggle.checked=item.audio.sound;
    audioStatus();
    remember(c);
    setup();
    if(start) byId("timerToggle").onclick();
    else {
      byId("myTimers").open=false;
      byId("timerConfigTitle").focus();
    }
  }

  function writeTemplate(original,next,message){
    const owner=clocks.interval;
    const wasLoaded=original && owner.template===original;
    run(async()=>{
      await commit(data=>{
        const items=data.timerTemplates.items;
        if(!original){
          items.unshift(next);
          return;
        }
        const index=items.findIndex(item=>item.id===original.id);
        if(JSON.stringify(items[index])!==JSON.stringify(original))
          throw Error("Vorlage wurde inzwischen geändert. Bitte erneut laden.");
        if(next) items[index]=next;
        else items.splice(index,1);
      });
      if(wasLoaded && !owner.template){
        owner.template=next;
        refreshTimerTemplates();
      }
      status.textContent=message;
    });
  }

  function saveTemplate(original){
    const c=clocks.interval;
    for(const input of byId("timerConfig").querySelectorAll("input")) if(!input.reportValidity()) return;
    const name=original?.name ?? prompt("Name der neuen Vorlage")?.trim();
    if(name===undefined) return;
    if(!validText(name)){
      status.textContent="Bitte einen Namen mit 1 bis 100 Zeichen eingeben.";
      return;
    }
    if(original && !confirm("Einstellungen von „"+name+"“ überschreiben?")) return;
    const values=Object.fromEntries(fields.interval.map(([key])=>[key,c[key]]));
    const next={id:original?.id ?? crypto.randomUUID(),name,...values,audio:{...options(),sound:soundToggle.checked}};
    writeTemplate(original,next,"„"+name+"“ gespeichert.");
  }
  byId("timerSaveNew").onclick=()=>saveTemplate();
  update.onclick=()=>saveTemplate(clocks.interval.template);

  function openMenu(item,anchor){
    if(anchor.getAttribute("aria-expanded")==="true") return closeLocalPopover();
    menu.replaceChildren();
    function action(label,fn){
      const button=node("button",label);
      button.onclick=()=>{closeLocalPopover();fn();};
      menu.append(button);
    }
    action("Bearbeiten",()=>loadTemplate(item));
    action("Umbenennen",()=>{
      const name=prompt("Neuer Name",item.name)?.trim();
      if(name===undefined || name===item.name) return;
      if(!validText(name)) return alert("Bitte einen Namen mit 1 bis 100 Zeichen eingeben.");
      writeTemplate(item,{...item,name},"Vorlage umbenannt.");
    });
    action("Duplizieren",()=>{
      const name=item.name.slice(0,92)+" (Kopie)";
      writeTemplate(null,{...item,id:crypto.randomUUID(),name},"Vorlage dupliziert.");
    });
    action("Löschen",()=>{
      if(confirm("Vorlage „"+item.name+"“ löschen?")) writeTemplate(item,null,"Vorlage gelöscht.");
    });
    showLocalPopover(menu,anchor);
  }

  let renderedItems;
  refreshTimerTemplates=()=>{
    if(clocks?.kind!=="interval" || byId("timerSettings").hidden) return;
    const items=state.timerTemplates.items, c=clocks.interval;
    const loaded=c.template;
    if(loaded && !items.some(item=>item.id===loaded.id && JSON.stringify(item)===JSON.stringify(loaded))) c.template=null;
    update.hidden=!c.template;
    if(c.template) update.textContent="„"+c.template.name+"“ aktualisieren";
    const snapshot=JSON.stringify(items);
    if(renderedItems===snapshot) return;
    renderedItems=snapshot;
    if(localPopover?.panel===menu) closeLocalPopover(false);
    list.replaceChildren();
    byId("timerTemplateCount").textContent=items.length+(items.length===1?" Vorlage":" Vorlagen");
    if(!items.length) list.append(node("p","Noch keine Vorlagen gespeichert."));
    for(const item of items){
      const row=node("div"), load=node("button"), play=node("button","▶︎"), more=node("button","•••");
      const rounds=item.rounds+(item.rounds===1?" Runde":" Runden");
      const sets=item.sets>1?" · "+item.sets+" Sätze":"";
      const perSet=item.rounds*item.work+(item.rounds-1)*item.rest;
      const seconds=item.prep+item.sets*perSet+(item.sets-1)*item.breakTime+item.cool;
      load.append(node("strong",item.name),node("small",item.work+" s / "+item.rest+" s · "+rounds+sets));
      load.title="Einstellungen laden";
      load.onclick=()=>loadTemplate(item);
      play.setAttribute("aria-label",item.name+" starten");
      play.onclick=()=>loadTemplate(item,true);
      more.setAttribute("aria-label","Aktionen für "+item.name);
      more.setAttribute("aria-expanded","false");
      more.onclick=()=>openMenu(item,more);
      load.append(node("span",format(seconds*1000)));
      row.append(load,play,more);
      list.append(row);
    }
  };

  function marks(){
    const c=clocks.watch, box=byId("timerMarks");
    byId("timerResults").hidden=clocks.kind!=="watch" || !c.marks.length;
    byId("timerTestLabel").hidden=!sessionId;
    box.replaceChildren();
    const session=state.sessions.find(s=>s.id===sessionId);
    c.marks.forEach((m,i)=>{
      const row=node("div");row.append(node("strong",(i+1)+".  "+format(m.ms,true)));
      if(m.saved) row.append(node("span",m.saved));
      else if(session){
        const person=node("select"), save=node("button","Übernehmen");
        person.setAttribute("aria-label","Person für Zieleinlauf "+(i+1));
        person.add(new Option("Person wählen",""));
        for(const [pid,cls,last,first] of [...session.pupils].sort(sortPupils)){
          if(!participationRestriction(session.entries[pid]) && session.results?.[test.value]?.[pid]===undefined)
            person.add(new Option(last+" "+first+" · "+cls,pid));
        }
        person.value=m.person || ""; save.disabled=!person.value;
        person.onchange=()=>{m.person=person.value;save.disabled=!person.value;};
        save.onclick=async()=>{
          const pid=person.value, name=person.selectedOptions[0].text, id=test.value;
          save.disabled=true;
          try{
            await commit(data=>{
              const record=editableTestSession(data,session.id);
              const target=testCatalog(data).find(t=>t.id===id && !t.deleted);
              if(!target || !unitFactor(target) || !record.pupils.some(p=>p[0]===pid) || participationRestriction(record.entries[pid])) throw Error("Zuordnung nicht mehr verfügbar.");
              const values=((record.results??={})[id]??={});
              if(values[pid]!==undefined) throw Error("Für diese Person ist bereits ein Ergebnis gespeichert.");
              values[pid]=m.ms/1000/unitFactor(target);
            });
            m.saved=name+" · "+testCatalog(state).find(t=>t.id===id).name;
          }catch(err){byId("timerNotice").textContent=err.message;}
          marks();
        };
        row.append(person,save);
      }
      box.append(row);
    });
  }
  function format(ms,precise){
    const n=precise?Math.floor(ms/10):Math.ceil(ms/1000)*100;
    const two=x=>String(x).padStart(2,"0");
    const minutes=Math.floor(n/6000);
    const head=!precise && minutes>=60 ? two(Math.floor(minutes/60))+":"+two(minutes%60) : two(minutes);
    return head+":"+two(Math.floor(n/100)%60)+(precise?","+two(n%100):"");
  }
  function reading(c,now){
    const elapsed=c.elapsed+(c.started===null?0:Math.max(0,now-c.started));
    if(c.mode==="watch") return {ms:elapsed,label:"Stoppuhr",phase:"watch"};
    const interval=c.mode==="interval";
    const schedule=interval ? c.plan??plan(c) : null;
    const total=interval?schedule.total:((c.hours??0)*3600+c.minutes*60+c.seconds)*1000;
    if(total>0 && elapsed>=total) return {ms:0,label:interval?"Training beendet":"Zeit abgelaufen",phase:"done",progress:1,ended:true,left:0,index:-1};
    if(!interval) return {ms:Math.max(0,total-elapsed),label:"Countdown",phase:"count",progress:total>0?elapsed/total:0,index:0};
    if(!total) return {ms:0,label:"Intervalltimer",phase:"ready"};
    const index=schedule.steps.findIndex(step=>step.end>elapsed);
    const step=schedule.steps[index];
    return {...step,index,ms:step.end-elapsed,left:total-elapsed,next:schedule.steps[index+1],progress:(elapsed-step.start)/step.duration};
  }
  function enableRoundSound(){
    try{
      sound??=new (window.AudioContext||window.webkitAudioContext)();
      sound.resume().catch(()=>{});
    }catch{}
  }
  function beep(phase,enabled){
    if(!enabled || sound?.state!=="running") return;
    const osc=sound.createOscillator(), gain=sound.createGain();
    osc.connect(gain);gain.connect(sound.destination);gain.gain.value=.22;
    osc.frequency.value=phase==="warning"?1100:phase==="rest"?520:880;
    osc.start();osc.stop(sound.currentTime+(phase==="warning"?.085:phase==="done"?.65:.25));
  }
  function setText(id,text){
    const element=byId(id);
    if(element.textContent!==text) element.textContent=text;
  }
  let lock,requesting=false;
  function wantsWake(){
    return !document.hidden && !byId("timersView").hidden && clocks?.[clocks.kind]?.started!=null;
  }
  async function syncWake(){
    if(!navigator.wakeLock || requesting) return;
    if(!wantsWake()){
      const old=lock;
      lock=null;
      if(old) await old.release().catch(()=>{});
      return;
    }
    if(lock) return;
    requesting=true;
    try{
      const current=await navigator.wakeLock.request("screen");
      lock=current;
      current.addEventListener("release",()=>{if(current===lock) lock=null;});
    }catch{setText("timerNotice","Display kann nicht wach gehalten werden.");}
    finally{requesting=false;}
    if(!wantsWake()) syncWake();
  }
  if(window.MutationObserver) new MutationObserver(syncWake).observe(byId("timersView"),{attributes:true,attributeFilter:["hidden"]});
  document.addEventListener("visibilitychange",syncWake);
  function draw(){
    const c=clocks[clocks.kind], r=reading(c,Date.now()), running=c.started!==null;
    const interval=c.mode==="interval", active=running || c.elapsed>0 || c.paused;
    const training=interval && active && !c.done;
    const display=format(r.ms,c.mode==="watch");
    setText("timerDisplay",display);
    clock.classList.toggle("longTime",display.length>6);
    setText("timerCounts",training && r.round ? "Runde "+r.round+" / "+c.rounds+(c.sets>1?"    ·    Satz "+r.set+" / "+c.sets:""):"");
    setText("timerPhase",(interval && !active && !c.done?"Intervalltimer":r.label)+(c.paused?" · pausiert":""));
    setText("timerToggle",running?"Pause":c.done?"Erneut starten":c.paused?"Fortsetzen":interval?"Training starten":"Start");
    setText("timerNextInfo",training?(r.next?"Danach: "+r.next.label+" · "+format(r.next.duration):"Danach: Trainingsende"):"");
    setText("timerLeft",training?"Gesamt verbleibend: "+format(r.left):"");
    setText("timerReset",training?"Training beenden":"Zurücksetzen");
    byId("timerPrev").hidden=byId("timerNext").hidden=!training;
    byId("timerPrev").disabled=!(r.index>0);
    byId("timerFinish").hidden=c.mode!=="watch";
    byId("timerFinish").disabled=!running;
    soundToggle.parentElement.hidden=c.mode==="watch";
    byId("timerTrack").hidden=c.mode==="watch" || (!active && !c.done);
    byId("timerProgress").style.transform="scaleX("+(r.progress??0)+")";
    clock.dataset.phase=!active && !c.done?"ready":r.phase;
    clock.dataset.training=String(training);
    expand.hidden=!active && !c.done && c.mode!=="watch" && !presentation.open;
  }
  function finish(c, audible=true){
    c.done=true;
    c.paused=false;
    c.started=null;
    c.elapsed=c.mode==="interval"?c.plan.total:(c.hours*3600+c.minutes*60+c.seconds)*1000;
    if(audible) signal(c.mode==="interval"?"done":"alarm");
    syncWake();
  }
  function updateClock(c,now,audible=true){
    if(c.started===null) return;
    const r=reading(c,now);
    if(r.ended){
      const late=c.elapsed+now-c.started-c.plan?.total;
      finish(c,audible && (c.mode!=="interval" || late<500));
      return;
    }
    if(r.index!==c.index){
      c.index=r.index;
      c.warningSecond=4;
      if(audible && r.duration-r.ms<500) signal(r.phase,r.duration<=3000);
      // Give the transition tone its own tick before announcing a short phase.
      if(audible) return;
    }
    if(c.mode!=="interval") return;
    const second=Math.ceil(r.ms/1000);
    if(second>=c.warningSecond) return;
    c.warningSecond=second;
    if(audible) signal("warning"+second);
  }
  byId("timerToggle").onclick=()=>{
    const c=clocks[clocks.kind], now=Date.now();
    if(c.started!==null){
      output.stop();
      updateClock(c,now,c.mode!=="interval");
      if(!c.done){
        c.elapsed+=Math.max(0,now-c.started);
        c.started=null;
        c.paused=true;
      }
    }else{
      for(const input of byId("timerConfig").querySelectorAll("input")) if(!input.reportValidity()) return;
      if(c.mode==="count" && !(c.hours+c.minutes+c.seconds)){setText("timerNotice","Bitte eine Dauer größer als null eingeben.");return;}
      output.stop();
      if(c.mode!=="watch" && soundToggle.checked) output.unlock();
      const starting=!c.paused;
      remember(c);
      if(c.done){c.elapsed=0;c.done=false;}
      if(!c.paused) c.warningSecond=4;
      c.started=now;
      c.paused=false;
      const first=reading(c,now);
      c.index=first.index;
      if(starting && c.mode==="interval") signal(first.phase,first.duration<=3000);
      if(c.mode!=="watch" && !presentation.open) expand.onclick();
    }
    setup();
  };
  function skip(delta){
    const c=clocks.interval, now=Date.now();
    const current=reading(c,now);
    if(c.done) return;
    if(current.ended){finish(c,c.started!==null);draw();return;}
    const index=current.index+delta;
    if(index<0) return;
    output.stop();
    const step=c.plan.steps[index];
    if(!step) finish(c,c.started!==null);
    else{
      c.elapsed=step.start;
      c.index=index;
      c.warningSecond=4;
      if(c.started!==null){c.started=now;signal(step.phase,step.duration<=3000);}
    }
    draw();
  }
  byId("timerPrev").onclick=()=>skip(-1);
  byId("timerNext").onclick=()=>skip(1);
  byId("timerFinish").onclick=()=>{
    const c=clocks.watch;
    if(c.started===null) return;
    const ms=Math.floor(reading(c,Date.now()).ms/10)*10;
    c.marks.push({ms});
    setText("timerNotice","Zwischenzeit "+c.marks.length+" · "+format(ms,true));
    marks();
  };
  byId("timerReset").onclick=()=>{
    const c=clocks[clocks.kind];
    if(!c.marks.length && c.started!==null && !confirm("Laufende Uhr zurücksetzen?")) return;
    if(c.marks.length && !confirm("Zwischenzeiten leeren und Stoppuhr zurücksetzen? Gespeicherte Leistungen bleiben erhalten.")) return;
    output.stop();
    Object.assign(c,{elapsed:0,started:null,paused:false,done:false,marks:[]});
    if(presentation.open) presentation.close();
    setup();
  };
  // Persist one active deadline across all lessons, with paused clocks by round.
  const roundKey="biondeksport-round-clocks";
  function loadRounds(){
    try{return JSON.parse(localStorage.getItem(roundKey))??{clocks:{}};}catch{return {clocks:{}};}
  }
  function storeRounds(data){localStorage.setItem(roundKey,JSON.stringify(data));}
  function remaining(c,now){
    return reading({mode:"count",minutes:0,seconds:c.duration,elapsed:c.duration*1000-c.left,started:c.end==null?null:c.end-c.left},now).ms;
  }
  function settleRounds(data,now){
    const c=data.clocks[data.active];
    if(c?.end!=null&&c.end<=now){
      c.left=0;c.end=null;delete data.active;storeRounds(data);
      if(c.audible&&now<c.deadline+1500)beep("done",true);
    }
  }
  function paintRounds(data,now){
    for(const box of document.querySelectorAll("[data-round-clock]")){
      const c=data.clocks[box.dataset.roundClock]??{duration:+box.dataset.duration,left:+box.dataset.duration*1000};
      const running=c.end!=null,display=format(remaining(c,now),false),toggle=box.querySelector("[data-round-toggle]");
      if(box.firstElementChild.textContent!==display)box.firstElementChild.textContent=display;
      box.classList.toggle("running",running);
      const label=running?"Pausieren":c.left>0&&c.left<c.duration*1000?"Fortsetzen":"Starten";
      if(toggle.title!==label){
        toggle.title=label;toggle.setAttribute("aria-label",label);toggle.replaceChildren(appIcon(running?"roundPause":"roundPlay"));
      }
    }
  }
  roundClockUI=function(parent,id,seconds,audible,ctx){
    const {button,number,popup}=ctx;
    const box=node("div",undefined,"roundClock");parent.append(box);box.dataset.roundClock=id;box.dataset.duration=seconds;
    function change(action,duration){
      const data=loadRounds(),now=Date.now();settleRounds(data,now);
      const c=data.clocks[id]??{duration:seconds,left:seconds*1000,end:null};
      if(action==="toggle"&&c.end==null){
        if(audible)enableRoundSound();
        const old=data.clocks[data.active];
        if(old?.end!=null){old.left=remaining(old,now);old.end=null;}
        if(!c.left)c.left=c.duration*1000;
        c.end=now+c.left;c.deadline=c.end;c.audible=audible;data.active=id;
      }else{
        c.left=action==="toggle"?remaining(c,now):(duration??c.duration)*1000;
        if(duration!=null)c.duration=duration;
        c.end=null;if(data.active===id)delete data.active;
      }
      data.clocks[id]=c;storeRounds(data);paintRounds(data,now);
    }
    const display=button(box,"Spielzeit ändern",()=>popup(display,panel=>{
      const duration=loadRounds().clocks[id]?.duration??seconds;
      const line=node("div",undefined,"clockFields");panel.append(line);
      const m=number(line,"Minuten",Math.floor(duration/60),0,180),s=number(line,"Sekunden",duration%60,0,59);
      button(panel,"Zeit übernehmen",()=>{
        if(m.reportValidity()&&s.reportValidity()&&(+m.value||+s.value)){change("reset",60*+m.value+ +s.value);closeLocalPopover();}
      });
    }));
    display.setAttribute("aria-label","Spielzeit dieser Runde ändern");
    button(box,"Starten",()=>change("toggle"),"roundPlay").dataset.roundToggle="";
    button(box,"Zurücksetzen",()=>change("reset"),"roundReset");
    paintRounds(loadRounds(),Date.now());
  };
  // Check deadlines after suspension. Only a visible stopwatch needs fast repainting.
  let tickHandle, nextRoundCheck = 0;
  function tick() {
    clearTimeout(tickHandle);
    const now=Date.now();
    for (const group of contexts.values()) {
      updateClock(group.count,now);
      updateClock(group.interval,now);
    }
    const visible=clocks && screenName==="timers" && !document.hidden;
    if (visible) draw();
    if (now >= nextRoundCheck || now < nextRoundCheck-250) {
      nextRoundCheck = now+250;
      const data=loadRounds();
      settleRounds(data,now);
      if (!document.hidden && document.querySelector("[data-round-clock]")) paintRounds(data,now);
    }
    const fast=visible && clocks.kind==="watch" && clocks.watch.started!==null;
    tickHandle=setTimeout(tick,fast ? 50 : document.hidden ? 1000 : 250);
  }
  document.addEventListener("visibilitychange",tick);
  window.addEventListener("pageshow",tick);
  tickHandle=setTimeout(tick,250);
})();
