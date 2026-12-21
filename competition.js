"use strict";
const competitionFormats={...formats,cup:"K.-o.",groups:"Gruppenphase mit K.-o.",placement:"Gruppenphase mit Platzierungsspielen",doublecup:"Doppel-K.-o.",swiss:"Schweizer System (Schulvariante)",ladder:"Auf- und Abstieg",king:"King of the Court",manual:"Eigener Spielplan"};
function standings(ids,games,p){
  const rows=new Map(ids.map(id=>[id,{id,played:0,wins:0,draws:0,losses:0,for:0,against:0,diff:0,points:0}]));
  for(const {a,b,result} of games){
    if(!result)continue;
    for(const [id,x,y] of [[a,...result],[b,result[1],result[0]]]){
      const r=rows.get(id),outcome=x>y?"wins":x===y?"draws":"losses";
      r.played++;r[outcome]++;r.for+=x;r.against+=y;r.diff+=x-y;r.points+=p.points?.[outcome]??{wins:3,draws:1,losses:0}[outcome];
    }
  }
  return [...rows.values()].sort((a,b)=>b.points-a.points || (p.tie==="wins"?b.wins-a.wins:0) || b.diff-a.diff || b.for-a.for || ids.indexOf(a.id)-ids.indexOf(b.id));
}
function shortRoundLimit(teamCount) {
  return teamCount===2?1:Math.max(2,teamCount-2);
}
function shortRotationGames(ids,rounds,opponents) {
  const limit=Math.min(rounds,opponents,shortRoundLimit(ids.length));
  return leagueGames(ids,"",false).filter(game=>Number(game.label.slice(6))<=limit);
}

function suggestShortTournament(ids,fields,gameSeconds,pauseSeconds,targetSeconds) {
  if(ids.length<2 || ![fields,gameSeconds,pauseSeconds,targetSeconds].every(Number.isInteger) ||
     fields<1 || fields>32 || gameSeconds<1 || pauseSeconds<0 || targetSeconds<1)return null;
  let suggestion=null;
  const maxRounds=shortRoundLimit(ids.length);
  for(let rounds=1;rounds<=maxRounds;rounds++){
    // With an odd number of teams, start at two rounds so everyone plays.
    if(ids.length%2 && rounds===1)continue;
    const games=shortRotationGames(ids,rounds,rounds);
    const slots=competitionSlots(games,fields).length;
    const pauses=(slots-1)*pauseSeconds;
    const seconds=Math.min(gameSeconds,Math.floor((targetSeconds-pauses)/slots));
    if(seconds<1)break;
    // Keep the intended game time where possible. Shorten it only if the
    // smallest schedule in which every team plays otherwise cannot fit.
    if(seconds<gameSeconds && suggestion)break;
    const counts=new Map(ids.map(id=>[id,0]));
    for(const {a,b} of games){counts.set(a,counts.get(a)+1);counts.set(b,counts.get(b)+1);}
    suggestion={rounds,slots,gameSeconds:seconds,totalSeconds:slots*seconds+pauses,
      matches:games.length,minGames:Math.min(...counts.values()),maxGames:Math.max(...counts.values())};
    if(seconds<gameSeconds)break;
  }
  return suggestion;
}

function competition(p,count){
  if(p.version!==2){
    const view=legacyTournamentView(p,count);
    for(const t of view.tables)t.rows=standings(t.rows.map(r=>r.id).sort((a,b)=>a-b),view.games.filter(g=>!g.ko && t.rows.some(r=>r.id===g.a)),p);
    return view;
  }
  const ids=p.ids,games=[],tables=[],phases=[];
  function game(a,b,label,ko=false){
    const key=games.length+"-"+a+"-"+b,result=p.results[key];
    const g={a,b,label,ko,key,result};games.push(g);return g;
  }
  function roundRobin(group,title,twice){
    const rounds=leagueGames(group,title,twice);
    return rounds.map(g=>game(g.a,g.b,g.label));
  }
  function bracket(seeds,places){
    let size=2**Math.ceil(Math.log2(seeds.length)),byes=size-seeds.length;
    const padded=seeds.slice(0,byes).flatMap(id=>[id,null]).concat(seeds.slice(byes));
    let blocks=[{seeds:padded,refs:[],rank:1}];
    while(size>1){
      const next=[];
      for(const block of blocks){
        const winners=[],losers=[],winRefs=[],lossRefs=[];
        for(let i=0;i<size;i+=2){
          const [a,b]=block.seeds.slice(i,i+2);
          if(a===null||b===null){winners.push(a===null?b:a);losers.push(null);winRefs.push(block.refs[a===null?i+1:i]);lossRefs.push(null);continue;}
          const label=block.rank===1?({2:"Finale",4:"Halbfinale",8:"Viertelfinale"}[size]??"Runde der "+size):size===2?"Spiel um Platz "+block.rank:"Plätze "+block.rank+"–"+Math.min(seeds.length,block.rank+size-1);
          const g=game(a,b,label,true);g.sources=block.refs.slice(i,i+2);
          winRefs.push({key:g.key,win:true});lossRefs.push({key:g.key,win:false});
          winners.push(g.result?(g.result[0]>g.result[1]?a:b):undefined);
          losers.push(g.result?(g.result[0]>g.result[1]?b:a):undefined);
        }
        next.push({seeds:winners,refs:winRefs,rank:block.rank});
        if(places==="all" || (places==="bronze"&&size===4&&block.rank===1))next.push({seeds:losers,refs:lossRefs,rank:block.rank+size/2});
      }
      blocks=next;size/=2;
    }
    return blocks[0].seeds[0];
  }
  let winner;
  if(["league","double","short"].includes(p.format)){
    if(p.format==="short"){
      const schedule=p.shortRotation
        ?shortRotationGames(ids,p.rounds,p.opponents)
        :shortGames(ids.map((_,i)=>i),p.rounds,p.opponents).map(g=>({...g,a:ids[g.a],b:ids[g.b]}));
      for(const g of schedule)game(g.a,g.b,g.label);
    }
    else roundRobin(ids,"",p.format==="double");
  }else if(p.format==="cup")winner=bracket(ids,p.places);
  else if(["groups","placement"].includes(p.format)){
    for(let i=0;i<p.groups;i++){
      const group=ids.filter((_,j)=>j%p.groups===i),name="Gruppe "+String.fromCharCode(65+i);
      const played=roundRobin(group,name+" · ",!!p.groupReturn),rows=standings(group,played,p);
      tables.push({name,rows,qualify:p.format==="groups"?p.qualify:0});
      phases.push(rows.map(r=>played.every(g=>g.result)?r.id:undefined));
    }
    if(p.format==="groups"){
      const seeds=[];
      for(let rank=0;rank<p.qualify;rank++)for(let j=0;j<p.groups;j++)seeds.push(phases[(j+rank)%p.groups][rank]);
      if(p.groups===2&&p.qualify===2)[seeds[1],seeds[2]]=[seeds[2],seeds[1]];
      winner=bracket(seeds,p.places);
    }else{
      for(let rank=0;rank<Math.max(...phases.map(a=>a.length));rank++){
        const rivals=phases.filter(a=>rank<a.length).map(a=>a[rank]);
        if(rivals.length>1){
          const name="Platzierungsrunde "+(rank+1);
          const actual=leagueGames(rivals.map((_,i)=>i),name+" · ",false).map(g=>game(rivals[g.a],rivals[g.b],g.label));
          if(rivals.every(Number.isInteger))tables.push({name,rows:standings(rivals,actual,p)});
        }
      }
    }
  }else if(p.format==="swiss"){
    // Each circle-method round is a disjoint matching. Choosing among unused
    // matchings guarantees no rematches or repeated byes, even in long events.
    const options=new Map(),byes=[];
    for(const g of leagueGames(ids,"",false)){
      if(!options.has(g.label))options.set(g.label,[]);
      options.get(g.label).push(g);
    }
    const rankings=()=>standings(ids,games,p).map(row=>{
      row.points+=byes.filter(id=>id===row.id).length*p.points.wins;return row;
    }).sort((a,b)=>b.points-a.points||(p.tie==="wins"?b.wins-a.wins:0)||b.diff-a.diff||b.for-a.for||ids.indexOf(a.id)-ids.indexOf(b.id));
    for(let i=1;i<=p.rounds;i++){
      const rows=rankings(),points=new Map(rows.map(r=>[r.id,r.points]));
      const cost=pairs=>pairs.reduce((sum,g)=>sum+Math.abs(points.get(g.a)-points.get(g.b)),0);
      const [key,pairs]=[...options].sort((a,b)=>cost(a[1])-cost(b[1]))[0];
      options.delete(key);
      const played=pairs.map(g=>game(g.a,g.b,"Runde "+i));
      if(!played.every(g=>g.result))break;
      const bye=ids.find(id=>!pairs.some(g=>g.a===id||g.b===id));if(bye!==undefined)byes.push(bye);
    }
    tables.push({name:"Tabelle",rows:rankings()});
  }else if(p.format==="doublecup"){
    const losses=new Map(ids.map(id=>[id,0])),byes=new Map(ids.map(id=>[id,0])),last=new Map();
    for(let r=1;;r++){
      const alive=ids.filter(id=>losses.get(id)<2);
      if(alive.length===1){winner=alive[0];break;}
      const groups=alive.length===2?[alive]:[alive.filter(id=>losses.get(id)===0),alive.filter(id=>losses.get(id)===1)];
      const current=[];
      groups.forEach((pool,i)=>{
        pool.sort((a,b)=>byes.get(b)-byes.get(a));
        if(pool.length%2){const id=pool.pop();byes.set(id,byes.get(id)+1);}
        for(let j=0;j<pool.length;j+=2){
          const a=pool[j],b=pool[j+1];
          const label=alive.length===2?(losses.get(a)===losses.get(b)?"Entscheidungsspiel":"Finale"):(i?"Verliererrunde ":"Gewinnerrunde ")+r;
          const g=game(a,b,label,true);g.sources=[last.get(a),last.get(b)];current.push(g);
        }
      });
      if(!current.length||current.some(g=>!g.result))break;
      for(const g of current){
        const left=g.result[0]>g.result[1],loser=left?g.b:g.a;
        losses.set(loser,losses.get(loser)+1);last.set(loser,{key:g.key,win:false});last.set(left?g.a:g.b,{key:g.key,win:true});
      }
    }
  }else if(p.format==="manual"){
    p.pairs.forEach(([a,b],i)=>game(a,b,"Begegnung "+(i+1)));
  }else{
    let queue=[...ids];
    for(let r=1;r<=p.rounds;r++){
      const courts=p.format==="king"?1:Math.min(p.fields,Math.floor(ids.length/2));
      const played=Array.from({length:courts},(_,i)=>game(queue[2*i],queue[2*i+1],"Runde "+r));
      if(!played.every(g=>g.result))break;
      const wins=[],losses=[];
      for(const g of played){
        const left=g.result[0]>=g.result[1];wins.push(left?g.a:g.b);losses.push(left?g.b:g.a);
      }
      const waiting=queue.slice(courts*2);
      if(p.format==="king")queue=[wins[0],...waiting,losses[0]];
      else{
        const bottom=waiting.length?waiting.shift():losses[courts-1];
        queue=Array.from({length:courts},(_,i)=>[i===0?wins[0]:losses[i-1],i===courts-1?bottom:wins[i+1]]).flat();
        queue.push(...waiting);if(bottom!==losses[courts-1])queue.push(losses[courts-1]);
      }
    }
  }
  if(!tables.length && !["cup","doublecup"].includes(p.format))tables.push({name:"Tabelle",rows:standings(ids,games,p)});
  return {games,tables,winner};
}
function competitionSlots(games,fields){
  const slots=[];
  for(const g of games){
    let slot=slots.at(-1);
    if(!slot || slot.length===fields || slot[0].label!==g.label || slot.some(m=>[g.a,g.b].some(id=>Number.isInteger(id)&&(id===m.a||id===m.b))))slots.push(slot=[]);
    slot.push(g);
  }
  return slots;
}
function setScore(lines,p){
  let a=0,b=0;
  for(const [x,y] of lines){
    const target=a+b===2*(p.toWin-1)?p.decider:p.target;
    if(a===p.toWin||b===p.toWin||![x,y].every(n=>Number.isSafeInteger(n)&&n>=0)||Math.max(x,y)<target||Math.abs(x-y)<2||Math.max(x,y)>target&&Math.abs(x-y)!==2)return null;
    if(x>y)a++;else b++;
  }
  return a===p.toWin||b===p.toWin?[a,b]:null;
}
function validateCompetition(p,count){
  const fail=()=>{throw Error("Ungültiger Turnierplan.");};
  const int=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
  if(!Object.hasOwn(competitionFormats,p.format)||!Array.isArray(p.ids)||p.ids.length<2||new Set(p.ids).size!==p.ids.length||p.ids.some(i=>!int(i,0,count-1))||!int(p.fields,1,32)||!int(p.minutes,1,180)||!int(p.pause,0,60)||!["score","outcome","decisive","sets"].includes(p.mode)||!p.results||typeof p.results!=="object"||Array.isArray(p.results))fail();
  if(["ladder","short","king"].includes(p.format)&&!int(p.rounds,1,100))fail();
  if(p.format==="swiss"&&!int(p.rounds,1,p.ids.length-1+p.ids.length%2))fail();
  if(p.format==="short"&&(!int(p.opponents,1,p.ids.length-1) ||
      (p.shortRotation!==undefined && typeof p.shortRotation!=="boolean") ||
      (p.shortTargetMinutes!==undefined && (!Number.isSafeInteger(p.shortTargetMinutes) || p.shortTargetMinutes<1))))fail();
  if(["groups","placement"].includes(p.format)&&(!int(p.groups,2,Math.floor(p.ids.length/2))||(p.format==="groups"&&!int(p.qualify,1,Math.floor(p.ids.length/p.groups)))))fail();
  if(p.format==="manual"&&(!Array.isArray(p.pairs)||!p.pairs.length||p.pairs.some(pair=>!Array.isArray(pair)||pair.length!==2||pair[0]===pair[1]||pair.some(id=>!p.ids.includes(id)))))fail();
  if(p.mode==="sets"&&(!int(p.toWin,1,5)||!int(p.target,2,99)||!int(p.decider,2,99)))fail();
  if(!p.points||["wins","draws","losses"].some(k=>!int(p.points[k],0,99)))fail();
  const valid=new Map(competition(p,count).games.map(g=>[g.key,g]));
  for(const [key,v] of Object.entries(p.results)){
    const g=valid.get(key);
    if(!g||!Number.isInteger(g.a)||!Number.isInteger(g.b)||!Array.isArray(v)||v.length!==2||v.some(x=>!int(x,0,999999))||((g.ko||p.mode==="decisive")&&v[0]===v[1])||(["decisive","outcome"].includes(p.mode)&&v.some(x=>x>1)))fail();
    if(p.mode==="sets"&&JSON.stringify(setScore(p.sets?.[key]??[],p))!==JSON.stringify(v))fail();
  }
}
