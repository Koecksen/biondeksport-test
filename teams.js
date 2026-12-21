"use strict";
let plannerMode="";
const bibs={Rot:"#c93e48",Blau:"#346fc2",Gelb:"#f5cc36",Dunkelgrün:"#225840",Türkis:"#36bab0",Bunt:"linear-gradient(90deg,#cf4850,#fad445,#42ae91,#5880cc)",Weiß:"#fff",Schwarz:"#222"};
const formats={short:"Kurzturnier",league:"Jeder gegen jeden",double:"Jeder gegen jeden mit Rückrunde",cup:"K.-o.-System",groups:"Zwei Gruppen mit Halbfinale und Finale"};
function shuffled(items){
  const copy=[...items];
  for(let i=copy.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy;
}
function teamRatings(data,session,ids,testId){
  const scores=new Map(ids.map(id=>[id,[]]));
  const history=data.sessions.filter(s=>!s.cancelled && s.date<=session.date && schoolYearOf(s.date)===schoolYearOf(session.date));
  for(const test of testCatalog(data)){
    if(testId && test.id!==testId)continue;
    const totals=new Map();
    for(const s of history){
      for(const [id,v] of Object.entries(s.results?.[test.id] ?? {})){
        if(!scores.has(id) || !Number.isFinite(v))continue;
        const total=totals.get(id) ?? [0,0];
        total[0]+=v;total[1]++;totals.set(id,total);
      }
    }
    const direction=lowerTestValue(test)?-1:1;
    const ranks=[...totals].map(([id,[sum,n]])=>[id,sum/n]).sort((a,b)=>direction*(a[1]-b[1]));
    if(ranks.length<2 || (testId && ranks.length!==ids.length))continue;
    for(let i=0;i<ranks.length;){
      let end=i+1;
      while(end<ranks.length && ranks[end][1]===ranks[i][1])end++;
      const rank=(i+end-1)/(2*(ranks.length-1));
      for(;i<end;i++)scores.get(ranks[i][0]).push(rank);
    }
  }
  if(testId && [...scores.values()].some(values=>!values.length))return null;
  return new Map([...scores].map(([id,values])=>[id,values.length?values.reduce((a,b)=>a+b,0)/values.length:0.5]));
}
function distributeTeams(ids,count,ratings){
  const teams=Array.from({length:count},(_,i)=>({color:Object.keys(bibs)[i%8],members:[]}));
  const totals=teams.map(()=>0),players=shuffled(ids);
  if(ratings)players.sort((a,b)=>ratings.get(b)-ratings.get(a));
  for(let i=0;i<players.length;i+=count){
    const order=shuffled(teams.map((_,j)=>j));
    if(ratings)order.sort((a,b)=>totals[a]-totals[b]);
    players.slice(i,i+count).forEach((id,j)=>{
      teams[order[j]].members.push(id);
      totals[order[j]]+=ratings?.get(id) ?? 0;
    });
  }
  return teams;
}
// Keep the first team fixed and rotate the others between rounds.
function leagueGames(ids,prefix,twice){
  const ring=[...ids],games=[];
  if(ring.length%2)ring.push(null);
  for(let r=0;r<ring.length-1;r++){
    for(let j=0;j<ring.length/2;j++){
      const a=ring[j],b=ring[ring.length-1-j];
      if(a!==null && b!==null)games.push({a,b,label:prefix+"Runde "+(r+1)});
    }
    ring.splice(1,0,ring.pop());
  }
  return twice?games.concat(games.map(g=>({a:g.b,b:g.a,label:"Rückrunde · "+g.label}))):games;
}
function shortGames(ids,rounds,opponents){
  const n=ids.length,limit=opponents ?? n-1;
  const schedule=leagueGames(ids,"",false);
  if(limit===n-1)return schedule.filter(g=>Number(g.label.slice(6))<=rounds);
  // Pair circular neighbours, then add a disjoint matching for odd targets.
  const extra=new Set(),step=Math.floor(n/2);
  if(limit%2){
    for(let i=0;i<step;i++){
      const a=n%2?(2*i*step)%n:i,b=n%2?((2*i+1)*step)%n:i+step;
      extra.add(Math.min(a,b)+"-"+Math.max(a,b));
    }
  }
  const selected=schedule.filter(({a,b})=>{
    const d=Math.abs(a-b);return Math.min(d,n-d)<=Math.floor(limit/2)||extra.has(Math.min(a,b)+"-"+Math.max(a,b));
  });
  const labels=[...new Set(selected.map(g=>g.label))];
  return selected.map(g=>({...g,label:"Runde "+(labels.indexOf(g.label)+1)})).filter(g=>Number(g.label.slice(6))<=rounds);
}
function legacyTournamentView(plan,count){
  const games=[],tables=[];
  function match(a,b,label,ko=false){
    const key=games.length+"-"+a+"-"+b;
    const result=plan.results[key];
    games.push({a,b,key,label,ko,result});
    if(!result)return undefined;
    return result[0]>result[1]?a:b;
  }
  function league(ids,prefix,twice){
    const rows=new Map(ids.map(id=>[id,{id,played:0,points:0,diff:0,for:0}]));
    let complete=true;
    for(const {a,b,label} of (plan.format==="short"?shortGames(ids,plan.rounds,plan.opponents):leagueGames(ids,prefix,twice))){
      match(a,b,label);
      const {result}=games[games.length-1];
      if(!result){complete=false;continue;}
      for(const [id,x,y] of [[a,...result],[b,result[1],result[0]]]){
        const row=rows.get(id);
        row.played++;row.points+=x>y?3:x===y?1:0;row.diff+=x-y;row.for+=x;
      }
    }
    const sorted=[...rows.values()].sort((x,y)=>y.points-x.points || y.diff-x.diff || y.for-x.for || x.id-y.id);
    tables.push({name:prefix.trim()||"Tabelle",rows:sorted});
    return sorted.map(row=>complete?row.id:undefined);
  }
  const ids=Array.from({length:count},(_,i)=>i);
  let seeds=ids;
  if(plan.format==="groups"){
    const a=league(ids.filter(i=>i%2===0),"Gruppe A · ",false);
    const b=league(ids.filter(i=>i%2===1),"Gruppe B · ",false);
    seeds=[a[0],b[1],b[0],a[1]];
  }else if(plan.format!=="cup"){
    league(ids,"",plan.format==="double");return {games,tables};
  }else{
    const size=2**Math.ceil(Math.log2(count));
    const byes=size-count;
    seeds=ids.slice(0,byes).flatMap(id=>[id,null]).concat(ids.slice(byes));
  }
  const semifinalLosers=[];
  while(seeds.length>1){
    const next=[],label=seeds.length===2?"Finale":seeds.length===4?"Halbfinale":seeds.length===8?"Viertelfinale":"Runde der "+seeds.length;
    for(let i=0;i<seeds.length;i+=2){
      const a=seeds[i],b=seeds[i+1];
      const winner=b===null?a:match(a,b,label,true);
      next.push(winner);
      if(seeds.length===4 && b!==null)semifinalLosers.push(winner===undefined?undefined:winner===a?b:a);
    }
    seeds=next;
  }
  if(semifinalLosers.length===2){
    match(...semifinalLosers,"Spiel um Platz 3",true);
    const bronze=games.pop();games.splice(games.length-1,0,bronze);
  }
  return {games,tables,winner:seeds[0]};
}
function validateTeamPlan(s){
  const teams=s.teams,plan=s.tournament;
  if(s.teamExcluded!==undefined&&(!Array.isArray(s.teamExcluded)||s.teamExcluded.some(id=>!s.pupils.some(p=>p[0]===id))))throw Error("Ungültige Teilnahmeauswahl.");
  if(teams===undefined && plan===undefined)return;
  const fail=()=>{throw Error("Ungültige Teams oder Turnierergebnisse.");};
  const remaining=new Set(s.pupils.map(p=>p[0]));
  if(!Array.isArray(teams)||!teams.length||teams.some(t=>!t||!Object.hasOwn(bibs,t.color)||(t.name!==undefined&&typeof t.name!=="string")||(t.locked!==undefined&&typeof t.locked!=="boolean")||!Array.isArray(t.members)||t.members.some(id=>!remaining.delete(id))))fail();
  if(plan===undefined)return;
  if(plan?.version===2){validateCompetition(plan,teams.length);return;}
  if(!plan||teams.length<2||!Object.hasOwn(formats,plan.format)||(plan.format==="groups"&&teams.length<4)||!["score","outcome"].includes(plan.mode)||!plan.results||typeof plan.results!=="object"||Array.isArray(plan.results))fail();
  if(plan.format==="short" && (!Number.isInteger(plan.rounds)||plan.rounds<1||plan.rounds>teams.length||!Number.isInteger(plan.opponents)||plan.opponents<1||plan.opponents>=teams.length))fail();
  if(Object.values(plan.results).some(v=>!Array.isArray(v)||v.length!==2||v.some(n=>!Number.isSafeInteger(n)||n<0||(plan.mode==="outcome"&&n>1))))fail();
  const valid=new Set(legacyTournamentView(plan,teams.length).games.filter(g=>g.a!==undefined && g.b!==undefined && (!g.ko||!g.result||g.result[0]!==g.result[1])).map(g=>g.key));
  if(Object.keys(plan.results).some(k=>!valid.has(k)))fail();
}
function drawRoster(old,players,count,ratings){
  if(old.some((t,i)=>t.locked&&(i>=count||t.members.some(id=>!players.some(p=>p[0]===id)))))throw Error("Bitte zuerst das betroffene Team entsperren.");
  const teams=Array.from({length:count},(_,i)=>({...old[i],color:old[i]?.color??Object.keys(bibs)[i%8],members:old[i]?.locked?[...old[i].members]:[]}));
  const open=teams.filter(t=>!t.locked),fixed=new Set(teams.flatMap(t=>t.members));
  const pool=shuffled(players.filter(p=>!fixed.has(p[0])));
  if(pool.length<open.length||(!open.length&&pool.length))throw Error("Die freien Personen lassen sich so nicht aufteilen. Bitte Anzahl oder Sperren ändern.");
  if(ratings)pool.sort((a,b)=>ratings.get(b[0])-ratings.get(a[0]));
  for(const [id] of pool){
    const strength=t=>ratings?t.members.reduce((sum,m)=>sum+ratings.get(m),0):0;
    shuffled(open).sort((a,b)=>a.members.length-b.members.length||strength(a)-strength(b))[0].members.push(id);
  }
  return teams;
}
function transferMember(teams,id,from,to,swap){
      if(from>=0)teams[from].members=teams[from].members.filter(m=>m!==id);
      if(swap){teams[to].members=teams[to].members.filter(m=>m!==swap);teams[from].members.push(swap);}
      teams[to].members.push(id);
}
let plannerSubtab="Spielplan", plannerSessionId;
function renderTeamPlanner(s,standalone){
  const root=standalone?.root??$("plannerPanel");
  const keepRoster=plannerSessionId===s.id&&root.querySelector(".drawRoster")?.open;
  closeLocalPopover(false);root.replaceChildren();
  if(plannerSessionId!==s.id){plannerSessionId=s.id;plannerSubtab="Spielplan";}
  const teams=s.teams??[],plan=s.tournament;
  const name=i=>Number.isInteger(i)?teams[i]?.name||"Team "+(i+1):"Noch offen";
  const pupilName=p=>p[3]+" "+p[2];
  const edit=standalone?.edit??(fn=>run(()=>commit(data=>{fn(storedSession(data,s));})));
  function button(parent,title,fn,icon){
    const b=node("button",undefined,"plannerButton");b.type="button";b.title=title;b.setAttribute("aria-label",title);
    if(icon)b.append(appIcon(icon));else b.textContent=title;
    b.onclick=fn;parent.append(b);return b;
  }
  function select(parent,title,opts,value){
    const label=node("label",title),el=node("select");
    for(const [key,text] of opts)el.add(new Option(text,key));
    if(value!=null)el.value=value;label.append(el);parent.append(label);return el;
  }
  function number(parent,title,value,min,max){
    const label=node("label",title),el=node("input");Object.assign(el,{type:"number",inputMode:"numeric",min,max,value,required:true});label.append(el);parent.append(label);return el;
  }
  function details(parent,title){
    const box=node("details"),body=node("div",undefined,"plannerBar");box.append(node("summary",title),body);parent.append(box);return body;
  }
  function popup(anchor,fill){
    if(localPopover?.anchor===anchor){closeLocalPopover();return;}
    root.querySelector(".plannerPopup")?.remove();
    const panel=node("div",undefined,"plannerPopup");panel.tabIndex=-1;panel.setAttribute("popover","manual");root.append(panel);fill(panel);showLocalPopover(panel,anchor);
  }
  function dot(color){const d=node("span",undefined,"bibDot");d.style.background=bibs[color];return d;}
  function badge(i){const e=node("span",undefined,"teamLabel");if(teams[i])e.append(dot(teams[i].color));e.append(name(i));return e;}
  const heading=node("div",undefined,"plannerHeading");root.append(heading);heading.append(node("h2",!standalone && plannerMode==="teams"?"Teams einteilen":"Turnierplan"));
  const go=mode=>{plannerMode=mode;render();};
  const ctx={root,s,teams,plan,name,edit,button,select,number,details,popup,badge,heading,
    go,changeTeamCount:standalone?.changeTeamCount,redraw:()=>renderTeamPlanner(s,standalone)};
  if(standalone || plannerMode!=="teams"){renderCompetitionPanel(ctx);return;}
  const eligible=s.pupils.filter(([id])=>!participationRestriction(s.entries[id])&&!isSportExempt(id,s.date));
  const excluded=new Set(s.teamExcluded??[]),available=eligible.filter(p=>!excluded.has(p[0]));
  const bar=node("div",undefined,"plannerBar drawOptions");root.append(bar);
  const method=select(bar,"Einteilen nach",[["count","Teamanzahl"],["size","Mannschaftsgröße"]],s.drawOptions?.method);
  const amount=number(bar,"Anzahl",s.drawOptions?.amount??Math.min(teams.length||2,available.length),1,available.length);
  const choices=[["random","Zufällig"],["balanced","Leistungen ausgleichen"]];
  for(const test of testCatalog(state))if(teamRatings(state,s,available.map(p=>p[0]),test.id))choices.push(["test:"+test.id,test.name??test.id]);
  const balance=select(bar,"Auslosung",choices,s.drawOptions?.balance);if(!balance.value)balance.value="random";
  button(heading,teams.length?"Neu auslosen":"Teams auslosen",()=>{
    if(!amount.reportValidity())return;
    const n=+amount.value,count=method.value==="size"?Math.ceil(available.length/n):n;
    const changed=count!==teams.length;
    if(teams.length&&!confirm(plan?(changed?"Die neue Teamanzahl erfordert das Löschen des Spielplans samt Ergebnissen. Fortfahren?":"Teams neu auslosen? Bisherige Ergebnisse bleiben den Teamnummern zugeordnet."):"Freie Teams neu auslosen?"))return;
    edit(record=>{
      const ratings=balance.value==="random"?null:teamRatings(state,s,available.map(p=>p[0]),balance.value.startsWith("test:")?balance.value.slice(5):null);
      record.teams=drawRoster(teams,available,count,ratings);
      record.drawOptions={method:method.value,amount:n,balance:balance.value};
      if(changed)delete record.tournament;
    });
  }).disabled=!available.length;
  root.append(node("p",available.length+" aktive SchülerInnen verfügbar · "+teams.length+" Teams","plannerMeta"));
  const roster=details(root,available.length+" von "+eligible.length+" aktiven Personen ausgewählt");
  roster.className="drawRosterBody";
  roster.parentElement.className="drawRoster";
  roster.parentElement.open=!!keepRoster;
  const actions=node("div",undefined,"drawRosterActions"),list=node("div",undefined,"drawRosterList");
  roster.append(actions,list);
  const locked=new Set(teams.filter(t=>t.locked).flatMap(t=>t.members));
  const selectable=eligible.filter(([id])=>!locked.has(id));
  function update(ids,include){
    const next=new Set(excluded);
    for(const id of ids){if(include)next.delete(id);else next.add(id);}
    edit(record=>{record.teamExcluded=[...next];});
  }
  button(actions,"Alle auswählen",()=>update(eligible.map(([id])=>id),true)).disabled=available.length===eligible.length;
  button(actions,"Auswahl aufheben",()=>update(selectable.map(([id])=>id),false)).disabled=selectable.every(([id])=>excluded.has(id));
  if(eligible.some(([id])=>locked.has(id)))roster.append(node("small","Personen in gesperrten Teams bleiben bei der Auslosung zugeordnet."));
  for(const p of [...eligible].sort(sortPupils)){
    const label=node("label",undefined,"plannerCheck"),box=node("input");
    box.type="checkbox";box.checked=!excluded.has(p[0]);box.disabled=locked.has(p[0]);
    box.onchange=()=>update([p[0]],box.checked);
    label.append(box,pupilName(p));list.append(label);
  }
  function move(id,to,swap){
    const from=teams.findIndex(t=>t.members.includes(id));
    if(from===to||teams[to]?.locked||teams[from]?.locked||!available.some(p=>p[0]===id))return;
    if(plan&&Object.keys(plan.results).length&&!confirm("Aufstellung ändern? Die bisherigen Ergebnisse bleiben bei den jeweiligen Teams."))return;
    edit(record=>{
      transferMember(record.teams,id,from,to,swap);
    });
  }
  const cards=node("div",undefined,"teamCards");root.append(cards);
  function member(p,i){
    const row=node("div",undefined,"plannerMember");row.append(node("span",pupilName(p)+(eligible.some(e=>e[0]===p[0])?"":" · inaktiv")));
    const targets=teams.map((t,j)=>[j,name(j)]).filter(([j])=>j!==i&&!teams[j].locked);
    if(!teams[i]?.locked&&targets.length&&available.some(e=>e[0]===p[0])){
      row.draggable=true;row.ondragstart=e=>e.dataTransfer.setData("text/plain",p[0]);
      const b=button(row,"Einteilung für "+pupilName(p),()=>popup(b,panel=>{
        const to=select(panel,"In Team verschieben",targets),holder=node("div");panel.append(holder);
        function options(){holder.replaceChildren();if(i<0)return;const candidates=available.filter(q=>teams[+to.value].members.includes(q[0]));return select(holder,"Optional tauschen mit",[["","Niemandem"],...candidates.map(q=>[q[0],pupilName(q)])]);}
        let swap=options();to.onchange=()=>swap=options();button(panel,"Übernehmen",()=>move(p[0],+to.value,swap?.value));
      }),"more");
    }return row;
  }
  teams.forEach((t,i)=>{
    const card=node("section",undefined,"teamCard"),head=node("div",undefined,"plannerHeading teamCardHeading");
    const strip=node("div",undefined,"teamStripe");strip.style.background=bibs[t.color];card.append(strip,head);head.append(badge(i),node("small",t.members.length+" Pers."+(t.locked?" · gesperrt":"")));
    const b=button(head,"Team bearbeiten",()=>popup(b,panel=>{
      const label=node("label","Teamname"),input=node("input");input.value=name(i);input.maxLength=60;label.append(input);panel.append(label);
      button(panel,"Namen speichern",()=>edit(r=>r.teams[i].name=input.value.trim()||"Team "+(i+1)));
      const colors=node("div",undefined,"teamColors");panel.append(colors);
      for(const color of Object.keys(bibs)){const c=button(colors,color,()=>edit(r=>r.teams[i].color=color));c.replaceChildren(dot(color));c.setAttribute("aria-pressed",String(t.color===color));}
      button(panel,t.locked?"Team entsperren":"Team sperren",()=>edit(r=>r.teams[i].locked=!t.locked));
    }),"more");
    card.ondragover=e=>{if(!t.locked)e.preventDefault();};card.ondrop=e=>{e.preventDefault();move(e.dataTransfer.getData("text/plain"),i);};
    for(const p of s.pupils.filter(q=>t.members.includes(q[0])).sort(sortPupils))card.append(member(p,i));
    cards.append(card);
  });
  const unassigned=available.filter(p=>!teams.some(t=>t.members.includes(p[0])));
  if(teams.length&&unassigned.length){root.append(node("h3","Noch ohne Team"));for(const p of unassigned)root.append(member(p,-1));}
  if(teams.length>=2)button(root,"Zum Turnierplan",()=>go("tournament")).classList.add("plannerPrimary");
}
