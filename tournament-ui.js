"use strict";
function renderCompetitionPanel(ctx){
  const {root,teams,plan,name,edit,button,select,number,details,popup,badge,heading,go}=ctx;
  if(teams.length<2){root.append(node("p","Für einen Spielplan werden mindestens zwei Teams benötigt."));button(root,"Teams einteilen",()=>go("teams"));return;}
  const settings=node("details",undefined,"competitionSettings");settings.open=!plan;
  const disclosure=node("summary");disclosure.append(appIcon("roundSettings"),node("span","Turnierkonfiguration"));settings.append(disclosure);root.append(settings);
  const bar=node("div",undefined,"plannerBar tournamentBasics");settings.append(bar);
  if (ctx.changeTeamCount) {
    const count=number(bar,"Teamanzahl",teams.length,2,32);
    count.onchange=()=>{
      if (!count.reportValidity() || +count.value===teams.length) return;
      if (plan && !confirm("Die neue Teamanzahl erfordert das Löschen des Spielplans samt Ergebnissen. Fortfahren?")) {
        count.value=teams.length;
        return;
      }
      const next=+count.value;
      count.value=teams.length;
      return ctx.changeTeamCount(next);
    };
  }
  const format=select(bar,"Turnierformat",Object.entries(competitionFormats).filter(([id])=>!["groups","placement"].includes(id)||teams.length>=4),plan?.format??"league");
  const mode=node("fieldset",undefined,"resultModes");mode.append(node("legend","Ergebniserfassung"));bar.append(mode);
  let resultMode=plan?.mode??"outcome";
  const modes=[["outcome","Sieg / Unentschieden / Niederlage"],["score","Tore"]].map(([value,label])=>{
    const b=button(mode,label,()=>{resultMode=value;refresh();});
    b.dataset.resultMode=value;return b;
  });
  const historical=node("small",plan?.mode==="sets"?"Gespeicherter Spielplan mit Satzergebnissen":"Gespeicherter Spielplan mit Siegerpflicht");mode.append(historical);
  const fields=number(bar,"Spielfelder",plan?.fields??1,1,32);
  const duration=plan?.durationSeconds??(plan?.minutes??8)*60;
  const minutes=number(bar,"Spielzeit (min)",Math.floor(duration/60),0,180),seconds=number(bar,"Sekunden",duration%60,0,59);
  const pause=number(bar,"Pause (min)",plan?.pause??1,0,60);
  const audible=node("input");audible.type="checkbox";audible.checked=plan?.audible!==false;
  const audioLabel=node("label",undefined,"plannerCheck");audioLabel.append(audible,"Signalton");bar.append(audioLabel);
  const budget=node("div",undefined,"plannerBar");
  settings.append(budget);
  const targetMinutes=number(budget,"Verfügbare Zeit (min)",plan?.shortTargetMinutes??"",1,Math.floor(Number.MAX_SAFE_INTEGER/60));
  targetMinutes.required=false;
  const proposalText=node("p",undefined,"plannerMeta");
  proposalText.setAttribute("aria-live","polite");
  let proposed,rotation=plan?.shortRotation===true,appliedTarget=plan?.shortTargetMinutes;
  const applyProposal=button(budget,"Vorschlag übernehmen",()=>{
    if(!proposed)return;
    const {rounds:count,gameSeconds}=proposed;
    rounds.value=count;opponents.value=count;
    minutes.value=Math.floor(gameSeconds/60);seconds.value=gameSeconds%60;
    rotation=true;appliedTarget=+targetMinutes.value;
    refresh();
  });
  budget.append(proposalText);
  const players=details(settings,"Teilnehmende Teams");
  const selected=teams.map((t,i)=>{
    const label=node("label",undefined,"plannerCheck"),box=node("input");box.type="checkbox";box.checked=!plan?.ids||plan.ids.includes(i);label.append(box,badge(i));players.append(label);return box;
  });
  const advanced=details(settings,"Erweiterte Einstellungen");
  const seeding=select(advanced,"Setzliste",[["ordered","Teamreihenfolge"],["random","Zufällig"]]);
  const rounds=number(advanced,"Runden",plan?.rounds??5,1,100);
  const opponents=number(advanced,"Max. Gegner",plan?.opponents??teams.length-1,1,teams.length-1);
  const groups=number(advanced,"Vorrundengruppen",plan?.groups??2,2,Math.floor(teams.length/2));
  const groupReturn=select(advanced,"Vorrundenspiele",[["single","Einmal"],["double","Hin- und Rückspiel"]],plan?.groupReturn?"double":"single");
  const qualify=number(advanced,"Aufsteiger je Gruppe",plan?.qualify??2,1,teams.length);
  const places=select(advanced,"Platzierungsspiele",[["none","Keine"],["bronze","Um Platz 3"],["all","Alle Plätze"]],plan?.places??"bronze");
  const wins=number(advanced,"Punkte für Sieg",plan?.points?.wins??3,0,99),draws=number(advanced,"Remis",plan?.points?.draws??1,0,99),losses=number(advanced,"Niederlage",plan?.points?.losses??0,0,99);
  const tie=select(advanced,"Bei Punktgleichheit",[["diff","Differenz, erzielte Punkte"],["wins","Siege, Differenz, erzielte Punkte"]],plan?.tie);
  const toWin=number(advanced,"Gewinnsätze",plan?.toWin??2,1,5),target=number(advanced,"Zielpunkte",plan?.target??25,2,99),decider=number(advanced,"Entscheidungssatz",plan?.decider??15,2,99);
  const custom=node("div"),pairs=(plan?.pairs??[]).map(pair=>[...pair]);settings.append(custom);
  const summary=node("p",undefined,"plannerMeta");settings.append(summary);
  const create=button(settings,plan?"Einstellungen speichern":"Spielplan erstellen",()=>{
    if(plan&&!structural()){
      const p=draft();
      edit(r=>Object.assign(r.tournament,{fields:p.fields,minutes:p.minutes,durationSeconds:p.durationSeconds,pause:p.pause,audible:p.audible,
        ...(r.tournament.version===2?{points:p.points,tie:p.tie}:{}),
        ...(p.shortRotation?{shortTargetMinutes:p.shortTargetMinutes}:{})}));
      return;
    }
    if(plan&&!confirm("Spielplan und bisherige Ergebnisse endgültig ersetzen?"))return;
    const p=draft();if(seeding.value==="random"&&p.format!=="manual")p.ids=shuffled(p.ids);
    p.clockId=crypto.randomUUID();
    plannerSubtab="Spielplan";edit(r=>r.tournament=p);
  });
  create.classList.add("plannerPrimary");
  if(plan)button(settings,"Turnier zurücksetzen",()=>{if(confirm("Dieses Turnier mit allen Ergebnissen löschen? Die Teams bleiben erhalten."))edit(r=>delete r.tournament);});
  function draft(){return {version:2,format:format.value,mode:resultMode,ids:selected.flatMap((b,i)=>b.checked?[i]:[]),fields:format.value==="king"?1:+fields.value,minutes:Math.max(1,+minutes.value),durationSeconds:60*+minutes.value+ +seconds.value,audible:audible.checked,pause:+pause.value,rounds:+rounds.value,opponents:+opponents.value,groups:+groups.value,groupReturn:groupReturn.value==="double",qualify:+qualify.value,places:places.value,points:{wins:+wins.value,draws:+draws.value,losses:+losses.value},tie:tie.value,toWin:+toWin.value,target:+target.value,decider:+decider.value,pairs:[...pairs],results:{},
    ...(format.value==="short"&&rotation?{shortRotation:true,shortTargetMinutes:appliedTarget}:{})};}
  const opening=draft();
  function structural(){
    if(!plan)return true;
    const p=draft(),f=p.format,groups=["groups","placement"].includes(f);
    const keys=["format","mode","ids",...(["king","ladder","short","swiss"].includes(f)?["rounds"]:[]),
      ...(f==="short"?["opponents","shortRotation"]:[]),...(groups?["groups","groupReturn"]:[]),...(f==="groups"?["qualify"]:[]),
      ...(["groups","cup"].includes(f)?["places"]:[]),...(f==="manual"?["pairs"]:[]),...(f==="ladder"?["fields"]:[]),
      ...(groups||f==="swiss"||plan.version!==2?["points","tie"]:[]),...(p.mode==="sets"?["toWin","target","decider"]:[])];
    return seeding.value==="random"&&f!=="manual" || keys.some(k=>JSON.stringify(p[k])!==JSON.stringify(opening[k]));
  }
  function lengthText(s){return Math.floor(s/60)+" min"+(s%60?" "+s%60+" s":"");}
  function refresh(){
    const p=draft(),f=p.format,group=["groups","placement"].includes(f),dynamic=["ladder","king"].includes(f);
    for(const b of modes)b.setAttribute("aria-pressed",String(b.dataset.resultMode===resultMode));
    historical.hidden=!["sets","decisive"].includes(resultMode);
    create.textContent=plan?(structural()?"Spielplan ersetzen":"Einstellungen speichern"):"Spielplan erstellen";
    for(const [el,show] of [[fields,f!=="king"],[rounds,dynamic||f==="short"||f==="swiss"],[opponents,f==="short"],[groups,group],[groupReturn,group],[qualify,f==="groups"],[places,f==="groups"||f==="cup"],[seeding,f!=="manual"],...[wins,draws,losses,tie].map(e=>[e,!["cup","doublecup"].includes(f)]),...[toWin,target,decider].map(e=>[e,p.mode==="sets"])])el.parentElement.hidden=!show;
    budget.hidden=f!=="short";
    proposed=null;
    const targetSeconds=+targetMinutes.value*60;
    if(!budget.hidden && targetMinutes.value && targetMinutes.validity.valid &&
       [fields,minutes,seconds,pause].every(el=>el.validity.valid)){
      proposed=suggestShortTournament(p.ids,p.fields,p.durationSeconds,p.pause*60,targetSeconds);
    }
    function gameRange(min,max){return min===max?String(min):min+"–"+max;}
    const same=proposed && rotation && appliedTarget===+targetMinutes.value && p.rounds===proposed.rounds &&
      p.opponents===proposed.rounds && p.durationSeconds===proposed.gameSeconds;
    applyProposal.disabled=!proposed||same;
    if(proposed){
      const {rounds:n,slots,matches,gameSeconds,totalSeconds,minGames,maxGames}=proposed;
      const buffer=targetSeconds-totalSeconds;
      proposalText.textContent=(same?"Übernommen: ":"Vorschlag: ")+n+" "+(n===1?"Runde":"Runden")+" · "+slots+" Spielzeiten · "+
        matches+" Spiele · "+gameRange(minGames,maxGames)+" pro Team · "+lengthText(gameSeconds)+" pro Spiel · "+
        lengthText(totalSeconds)+" gesamt"+(buffer?" · "+lengthText(buffer)+" frei":"");
    }else proposalText.textContent=targetMinutes.value?"Für diese Zeit und Einstellungen ist kein Vorschlag möglich.":"Zeit inkl. Pausen zwischen Spielzeiten eingeben.";
    custom.replaceChildren();if(f==="manual"){
      const opts=p.ids.map(i=>[i,name(i)]),line=node("div",undefined,"plannerBar");custom.append(line);
      const a=select(line,"Team links",opts),b=select(line,"Team rechts",opts,opts[1]?.[0]);
      button(line,"Begegnung hinzufügen",()=>{if(a.value!==b.value){pairs.push([+a.value,+b.value]);refresh();}});
      pairs.forEach(([a,b],i)=>button(custom,name(a)+" – "+name(b)+" entfernen",()=>{pairs.splice(i,1);refresh();}));
    }
    try{
      if(![minutes,seconds,pause].every(el=>el.validity.valid)||p.durationSeconds<1)throw Error();
      const keep=plan&&!structural();
      const model=keep?{...plan,fields:p.fields}:p;
      if(!keep)validateCompetition(p,teams.length);
      const {games}=competition(model,teams.length),slots=competitionSlots(games,p.fields);
      const perRound=Math.floor(p.ids.length/2), n=dynamic?p.rounds:f==="swiss"?p.rounds*Math.ceil(perRound/p.fields):slots.length;
      const duration=n*p.durationSeconds+Math.max(0,n-1)*p.pause*60;
      const count=dynamic?(f==="king"?1:Math.min(p.fields,perRound))*p.rounds:f==="swiss"?perRound*p.rounds:games.length;
      if(f==="doublecup"){
        const min=2*p.ids.length-2,max=min+1;
        summary.textContent=p.ids.length+" Teams · "+min+"–"+max+" Begegnungen · "+slots.length+" Spielzeiten bereits bestimmbar · bis ca. "+lengthText(max*p.durationSeconds+(max-1)*p.pause*60);
      }else summary.textContent=p.ids.length+" Teams · "+count+" Begegnungen · "+n+" Spielzeiten · "+(dynamic||f==="swiss"?"ca. ":"")+lengthText(duration);
      if(f==="short" && p.shortRotation){
        const rounds=new Set(games.map(game=>game.label)).size;
        summary.textContent+=" · "+rounds+" "+(rounds===1?"Runde":"Runden");
        if(p.shortTargetMinutes && duration>p.shortTargetMinutes*60)summary.textContent+=" · Über der übernommenen Zielzeit";
      }
      create.disabled=false;
    }catch{create.disabled=true;summary.textContent="Bitte Teamanzahl, Paarungen und Werte für dieses Format prüfen.";}
  }
  settings.oninput=e=>{if(!custom.contains(e.target))refresh();};refresh();
  if(!plan)return;
  const {games,tables,winner}=competition(plan,teams.length),ids=plan.ids??teams.map((_,i)=>i),slots=competitionSlots(games,plan.fields??1);
  const dynamic=["king","ladder"].includes(plan.format);
  const scheduled=dynamic?plan.rounds:plan.format==="swiss"?plan.rounds*Math.ceil(Math.floor(ids.length/2)/(plan.fields??1)):slots.length;
  disclosure.lastElementChild.replaceChildren(node("strong",competitionFormats[plan.format]),node("small",ids.length+" Teams · "+scheduled+" Spielzeiten · "+(plan.fields??1)+" Spielfelder · "+lengthText(duration)));
  const total=plan.format==="swiss"?plan.rounds*Math.floor(ids.length/2):dynamic?plan.rounds*(plan.format==="king"?1:Math.min(plan.fields,Math.floor(ids.length/2))):games.length;
  root.append(node("p",competitionFormats[plan.format]+" · "+games.filter(g=>g.result).length+(plan.format==="doublecup"?"":"/"+total)+" Spiele abgeschlossen"+(winner!==undefined?" · Turniersieg: "+name(winner):""),"plannerMeta"));
  if(plan.format==="swiss")root.append(node("p","Pro Runde wird die verbleibende Paarungsrunde mit der kleinsten Summe an Punktabständen gewählt. Jede Paarung und jedes Freilos kommen höchstens einmal vor. Ein Freilos zählt nach Rundenende wie ein Sieg für die Tabellenpunkte.","plannerMeta"));
  if(dynamic)root.append(node("p",plan.format==="king"?"Sieger bleibt, Verlierer reiht sich hinten ein. Bei Remis bleibt das linke Team.":"Sieger steigen auf, Verlierer ab. Bei Remis hat das linke Team Vorrang. Wartende Teams steigen am untersten Feld ein.","plannerMeta"));
  const nav=node("nav",undefined,"plannerNav");nav.setAttribute("aria-label","Turnieransichten");root.append(nav);
  const tabs=["Spielplan",...(tables.length?["Tabelle"]:[]),...(games.some(g=>g.ko)?["Turnierbaum"]:[]),"Teams"];
  if(!tabs.includes(plannerSubtab))plannerSubtab="Spielplan";
  for(const tab of tabs){const b=button(nav,tab,()=>{plannerSubtab=tab;ctx.redraw();});b.setAttribute("aria-current",String(plannerSubtab===tab));}
  function save(g,result,lines){
    const next=structuredClone(plan);
    if(result)next.results[g.key]=result;else delete next.results[g.key];
    if(next.mode==="sets"){next.sets??={};if(result)next.sets[g.key]=lines;else delete next.sets[g.key];}
    const visible=new Set(competition(next,teams.length).games.map(m=>m.key));
    if(next.live)next.live=next.live.filter(k=>k!==g.key&&visible.has(k));
    const stale=Object.keys(next.results).filter(k=>!visible.has(k));
    if(stale.length&&!confirm(stale.length+" abhängige Ergebnisse verlieren ihre Paarung und werden zurückgesetzt. Änderung übernehmen?"))return;
    for(const key of stale){delete next.results[key];if(next.sets)delete next.sets[key];}
    edit(r=>r.tournament=next);
  }
  function editor(anchor,g){
    popup(anchor,panel=>{
      panel.append(node("strong",name(g.a)+" – "+name(g.b)));
      if(!g.result&&plan.version===2){
        const running=(plan.live??[]).includes(g.key);
        const occupied=games.some(other=>other.key!==g.key&&(plan.live??[]).includes(other.key)&&[other.a,other.b].some(id=>id===g.a||id===g.b));
        const start=button(panel,running?"Spiel unterbrechen":"Spiel starten",()=>edit(r=>{const p=r.tournament;p.live=running?p.live.filter(k=>k!==g.key):[...(p.live??[]),g.key];}));
        start.disabled=!running&&(occupied||(plan.live??[]).length>=plan.fields);
      }
      if(plan.mode==="sets"){
        const rows=[],form=node("form");panel.append(form);
        for(let i=0;i<2*plan.toWin-1;i++){
          const line=node("div",undefined,"plannerBar");form.append(line);
          line.append(node("span","Satz "+(i+1)));
          const previous=plan.sets?.[g.key]?.[i];
          rows.push([g.a,g.b].map((id,j)=>{const input=number(line,name(id),previous?.[j]??"",0,999999);input.required=false;return input;}));
        }
        const msg=node("p");form.append(msg);
        const submit=node("button","Speichern");form.append(submit);
        form.onsubmit=e=>{
          e.preventDefault();const lines=rows.map(pair=>pair.map(el=>el.value===""?null:+el.value));
          while(lines.length&&lines.at(-1).every(v=>v===null))lines.pop();
          const result=setScore(lines,plan);
          if(!result){msg.textContent="Satzfolge, Zielpunkte und zwei Punkte Vorsprung prüfen.";return;}
          save(g,result,lines);
        };
      }
      if(g.result)button(panel,"Ergebnis zurücksetzen",()=>save(g,null));
    });
  }
  const current=slots.find(slot=>slot.some(g=>!g.result&&Number.isInteger(g.a)&&Number.isInteger(g.b)));
  function outcomeButtons(parent,g){
    for(const [symbol,label,value] of [["🏆",name(g.a)+" gewinnt",[1,0]],["🤝","Unentschieden",[0,0]],["🏆",name(g.b)+" gewinnt",[0,1]]]){
      const active=!!g.result&&Math.sign(g.result[0]-g.result[1])===Math.sign(value[0]-value[1]);
      const b=button(parent,label,()=>{if(!active)save(g,value);});
      b.textContent=symbol;b.setAttribute("aria-pressed",String(active));
      b.disabled=symbol==="🤝"&&(g.ko||plan.mode==="decisive");
    }
  }
  function goalFields(parent,g){
    const fields=[g.a,g.b].map((id,i)=>{
      const input=node("input");input.type="text";input.inputMode="numeric";input.pattern="[0-9]+";input.maxLength=6;
      input.setAttribute("aria-label","Tore "+name(id));input.placeholder="–";input.value=g.result?.[i]??"";return input;
    });
    const hint=node("small",undefined,"matchHint");
    hint.setAttribute("role","status");
    function submit(){
      const values=fields.map(f=>f.value);
      if(!values.every(v=>/^\d{1,6}$/.test(v))){
        hint.textContent=values.some(v=>v&&!/^\d{1,6}$/.test(v))?"Bitte ganze, nichtnegative Torzahlen eingeben.":values.some(Boolean)?"Ein Ergebnis braucht zwei Torzahlen.":"";
        return;
      }
      const scores=values.map(Number);
      if(g.ko&&scores[0]===scores[1]){hint.textContent="Diese Begegnung braucht einen Sieger.";return;}
      hint.textContent="";
      if(!g.result||scores.some((v,i)=>v!==g.result[i]))save(g,scores);
    }
    parent.append(fields[0],node("span",":"),fields[1]);
    parent.parentElement.append(hint);
    parent.addEventListener("focusout",e=>{if(!parent.contains(e.relatedTarget))submit();});
    parent.onkeydown=e=>{
      if(e.key!=="Enter")return;
      e.preventDefault();
      if(e.target===fields[0])fields[1].focus();else submit();
    };
  }
  function match(parent,g,field){
    const row=node("div",undefined,"matchRow");row.append(badge(g.a));parent.append(row);
    const center=node("div",undefined,"inlineResult");row.append(center,badge(g.b));
    const ready=Number.isInteger(g.a)&&Number.isInteger(g.b);
    if(field)row.append(node("small","Feld "+field,"matchField"));
    if(!ready){center.textContent="–";return;}
    if(["outcome","decisive"].includes(plan.mode)){
      outcomeButtons(center,g);
    }else if(plan.mode==="score"){
      goalFields(center,g);
      if(g.result){
        const [left,right]=g.result;
        if(left!==right)row.children[left>right?0:2].classList.add("matchWinner");
      }
    }else center.textContent=g.result?.join(" : ")??"–";
    const more=button(row,"Spielaktionen",()=>editor(more,g),"more");
    more.classList.add("inlineMatchMenu");
  }
  if(plannerSubtab==="Teams"){
    const cards=node("div",undefined,"teamCards");root.append(cards);
    for(const i of ids){const card=node("section",undefined,"teamCard");card.append(badge(i));for(const p of ctx.s.pupils.filter(q=>teams[i].members.includes(q[0])).sort(sortPupils))card.append(node("div",p[3]+" "+p[2],"plannerMember"));cards.append(card);}
  }else if(plannerSubtab==="Tabelle"){
    const numeric=plan.mode==="score"||plan.mode==="sets";
    for(const t of tables){
      root.append(node("h3",t.name));const wrap=node("div",undefined,"plannerTable");root.append(wrap);const table=node("table");wrap.append(table);const head=table.createTHead().insertRow();
      for(const col of ["Pl.","Team","Sp.","S","U","N",...(numeric?[plan.mode==="sets"?"Sätze":"Für : Gegen","Diff."]:[]),"Pkt."])head.append(node("th",col));
      const body=table.createTBody();t.rows.forEach((r,i)=>{
        const row=body.insertRow();row.insertCell().textContent=i+1;row.insertCell().append(badge(r.id));
        if(i<t.qualify){row.className="qualifying";row.title="Aufstiegsplatz";}
        for(const v of [r.played,r.wins,r.draws,r.losses,...(numeric?[r.for+" : "+r.against,r.diff]:[]),r.points])row.insertCell().textContent=v;
      });
    }
  }else if(plannerSubtab==="Turnierbaum"){
    const tree=node("div",undefined,"plannerTree");root.append(tree);
    const columns=new Map();
    for(const g of games.filter(m=>m.ko)){if(!columns.has(g.label)){const col=node("section");col.append(node("h3",g.label));tree.append(col);columns.set(g.label,col);}const col=columns.get(g.label),tile=node("div",undefined,"bracketMatch");tile.id="tree-"+g.key;col.append(tile);
      tile.append(node("small","Spiel "+(games.indexOf(g)+1)));
      for(const ref of g.sources??[])if(ref){const a=node("a",(ref.win?"Sieger":"Verlierer")+" Spiel "+(games.findIndex(m=>m.key===ref.key)+1));a.href="#tree-"+ref.key;tile.append(a);}
      match(tile,g);}
  }else{
    slots.forEach((slot,i)=>{
      const section=node("section",undefined,"plannerRound");root.append(section);
      const header=node("div",undefined,"roundHeading");section.append(header);
      const label=slot[0].label,split=slots.filter(other=>other[0].label===label).length>1;
      const done=slot.filter(g=>g.result).length,active=current===slot||slot.some(g=>(plan.live??[]).includes(g.key));
      const title=node("div"),status=node("small",done+"/"+slot.length+" abgeschlossen"+(active?" · Spielbar":""),"roundStatus");
      status.classList.toggle("roundStatusActive",active||done===slot.length);
      title.append(node("h3",label+(split?" · Spielzeit "+(i+1):"")),status);header.append(title);
      roundClockUI(header,ctx.s.id+":"+(plan.clockId??"bestehend")+":"+label+":"+slots.slice(0,i).filter(other=>other[0].label===label).length,duration,plan.audible!==false,ctx);
      slot.forEach((g,j)=>match(section,g,(plan.fields??1)>1?j+1:undefined));
      const rest=ids.filter(id=>!slot.some(g=>g.a===id||g.b===id));
      if(rest.length&&slot.every(g=>Number.isInteger(g.a)&&Number.isInteger(g.b)))section.append(node("small","Pause: "+rest.map(name).join(", ")));
    });
  }
}

function storedStandaloneTournament(data,expected) {
  const item=data.standaloneTournaments?.find(tournament=>tournament.id===expected.id);
  if (!item || JSON.stringify(item)!==JSON.stringify(expected)) {
    throw Error("Das Turnier wurde inzwischen geändert. Bitte erneut öffnen.");
  }
  return item;
}

const newStandaloneTournamentId="turnier-werkzeug";

function standaloneTeams(teams,count) {
  const colors=Object.keys(bibs);
  return Array.from({length:count},(_,i)=>teams[i]??{
    name:"Team "+(i+1),color:colors[i%colors.length],members:[]
  });
}

function renderStandaloneTournaments() {
  const saved=state.standaloneTournaments?.[0];
  const initial=saved??{id:newStandaloneTournamentId,name:"Turnierplaner",teams:[]};
  const teams=initial.teams.length>=2?initial.teams:standaloneTeams(initial.teams,2);
  const edit=fn=>run(()=>commit(data=>{
    const records=data.standaloneTournaments??=[];
    if (!saved && records.length) throw Error("Der Turnierplaner wurde inzwischen eingerichtet. Bitte erneut öffnen.");
    if (!saved) records.push(structuredClone(initial));
    const item=saved?storedStandaloneTournament(data,saved):records[0];
    if(item.teams.length<2)item.teams=standaloneTeams(item.teams,2);
    fn(item);
  }));
  renderTeamPlanner({...initial,teams,pupils:[]},{
    root:$("standalonePlanner"),
    edit,
    changeTeamCount(count){
      return edit(item=>{
        item.teams=standaloneTeams(item.teams,count);
        delete item.tournament;
      });
    }
  });
}
