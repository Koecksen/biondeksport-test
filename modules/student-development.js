"use strict";

// Stored results already use the test's base unit, including entries made in laps or mm:ss.
function pupilMeasurements(data,id) {
  const tests=new Map(testCatalog(data).map(t=>[t.id,t]));
  const groups=new Map(data.groups.map(g=>[g.id,g]));
  const records=new Map();
  for (const session of data.sessions) {
    if (session.cancelled) continue;
    const pupil=session.pupils.find(p=>p[0]===id);
    if (!pupil) continue;
    for (const [key,values] of Object.entries(session.results??{})) {
      const test=tests.get(key);
      if (!test || !values || !groups.has(session.groupId)) continue;
      const valid=pid=>Object.hasOwn(values,pid) && (test.resultKind==="points"?validPointValue(test,values[pid]):Number.isFinite(values[pid]) && values[pid]>=0) &&
        (test.resultKind!=="pass" || [0,1].includes(values[pid]));
      if(!valid(id))continue;
      // Use the historical roster, never a filtered directory or the current class.
      const ids=new Set(session.pupils.filter(([pid,cls])=>cls && cls===pupil[1] && valid(pid)).map(p=>p[0]));
      const marks=Array.from(ids,pid=>values[pid]);
      const time=session.slotId ? /(?:Planstunde |Stunde · )(\d\d:\d\d)/.exec(session.title)?.[1] : undefined;
      const row={time,sessionId:session.id,value:values[id],date:session.date,year:groups.get(session.groupId).schoolYear,cls:pupil[1],
        count:marks.length,mean:marks.length>=5 ? marks.reduce((a,b)=>a+b,0)/marks.length : null,
        level:fitRating(data,test,session,id,values[id])};
      if (!records.has(key)) records.set(key,[]);
      records.get(key).push(row);
    }
  }
  for (const rows of records.values()) {
    rows.sort((a,b)=>a.date.localeCompare(b.date));
    // Keep untimed entries in their original slots. Only sort known times within each date.
    for(let start=0;start<rows.length;) {
      let end=start+1;
      while(end<rows.length && rows[end].date===rows[start].date)end++;
      if(end>start+1){
        const timed=rows.slice(start,end).filter(r=>r.time).sort((a,b)=>a.time.localeCompare(b.time));
        let index=0;
        for(let i=start;i<end;i++)if(rows[i].time)rows[i]=timed[index++];
      }
      start=end;
    }
  }
  return records;
}
function pupilDevelopment(test,all,rows) {
  const first=rows[0],last=rows.at(-1),metric=test.resultKind!=="pass";
  const delta=metric && rows.length>=2 ? (last.value-first.value)*(lowerTestValue(test)?-1:1) : null;
  let previous=null;
  const events=new Set();
  const included=new Set(rows);
  for (const row of all) {
    if (!previous || bestMark(test,[previous,row])===row) {
      if (previous && metric && included.has(row)) events.add(row);
      previous=row;
    }
    if(row===last)break;
  }
  return {first,last,delta,percent:delta!==null && first.value!==0 ? 100*delta/Math.abs(first.value) : null,
    best:bestMark(test,rows),lifetime:previous,records:events.size,events};
}
function pupilParticipation(data,id,year,today,extra=null) {
  const groups=new Set(data.groups.filter(g=>g.schoolYear===year).map(g=>g.id));
  const result={total:0,present:0,active:0};
  for (const s of data.sessions) {
    if (!groups.has(s.groupId) || !s.reviewed || s.cancelled || s.date>today || (s.pupils && !s.pupils.some(p=>p[0]===id)) || !s.entries?.[id]) continue;
    const counts=attendanceCounts([[id]],s.entries);
    if(extra && s.entries[id].kit)extra.kit++;
    if(extra?.months){
      const month=extra.months[s.date.slice(0,7)]??={total:0,present:0,active:0,kit:0};
      month.total++;month.present+=counts.present;month.active+=counts.active;
      if(s.entries[id].kit)month.kit++;
    }
    result.total++; result.present+=counts.present; result.active+=counts.active;
  }
  return result;
}
const pupilYearText=y=>y+"/"+String(y+1).slice(-2);
function pupilPercent(percent) {
  if(percent===null || !Number.isFinite(percent))return "";
  if(!percent)return "0 %";
  const size=Math.abs(percent);
  return (percent>0?"+":"−")+(size<0.05?"< 0,1":size.toLocaleString("de-AT",{maximumFractionDigits:1}))+" %";
}
function pupilTrendText(test,d) {
  if (d.delta===null) return test.resultKind==="pass" ? "Bestanden-Status" : "Erste Messung · Vergleich ab zwei Werten";
  if (!d.delta) return "Unverändert";
  const n=Math.abs(d.last.value-d.first.value), up=d.last.value>d.first.value;
  const suffix=["s","min","h"].includes(test.unit) && lowerTestValue(test) ? (up?"langsamer":"schneller") :
    ["cm","m","km"].includes(test.unit) ? (up?"weiter":"kürzer") : (up?"mehr":"weniger");
  const amount=test.resultKind==="points"?pointsText(Number(n.toPrecision(12)))+" Pkt.":formatTestValue(test,Number(n.toPrecision(12)));
  return [pupilPercent(d.percent),amount+" "+suffix].filter(Boolean).join(" · ");
}
function pupilDetailScale(test,rows){
  if(test.resultKind==="pass"||test.resultKind==="points")return pupilScale(test,rows);
  const values=rows.map(r=>r.value),min=Math.min(...values),max=Math.max(...values);
  // A minimum 10% window keeps near-constant performances visually quiet.
  const span=Math.max((max-min)*1.3,max*.1,0.01);
  const target=span/4,power=10**Math.floor(Math.log10(target));
  const step=([1,2,2.5,5,10].find(n=>n*power>=target)??10)*power;
  const bottom=Math.max(0,Math.floor((min+max-span)/2/step));
  const top=Math.max(bottom+4,Math.ceil(max/step));
  const ticks=Array.from({length:top-bottom+1},(_,i)=>Number(((bottom+i)*step).toPrecision(12)));
  return {lo:ticks[0],hi:ticks.at(-1),ticks};
}
function pupilSpark(rows,test,pb) {
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("class","pupilSpark");svg.setAttribute("viewBox","0 0 124 54");
  svg.setAttribute("aria-label","Detailmaßstab je Test · "+rows.length+" Messungen");svg.setAttribute("role","img");
  const times=rows.map(r=>Date.parse(r.date));
  const {lo:low,hi:high}=pupilDetailScale(test,rows);
  const points=rows.map((r,i)=>{
    const x=times.at(-1)===times[0]?62:6+112*(times[i]-times[0])/(times.at(-1)-times[0]);
    const y=high===low?18:6+42*(lowerTestValue(test)?r.value-low:high-r.value)/(high-low);
    return [x,y];
  });
  const line=document.createElementNS(svg.namespaceURI,"polyline");
  line.setAttribute("points",points.map(p=>p.join(",")).join(" "));svg.append(line);
  for (const [i,[x,y]] of points.entries()) {
    const dot=document.createElementNS(svg.namespaceURI,"circle");
    dot.setAttribute("cx",x);dot.setAttribute("cy",y);dot.setAttribute("r",i===points.length-1?4:2.6);
    if(rows[i]===pb){dot.setAttribute("stroke","#956217");dot.setAttribute("stroke-width",2);}
    svg.append(dot);
  }
  return svg;
}
function pupilScale(test,rows) {
  return chartScale(test,rows.map(r=>({results:{[test.id]:{value:r.value}}})));
}
function pupilYearSummary(data,id,year,records,today=todayLocal()) {
  const tests=[], extra={kit:0,months:{}};
  const attendance=pupilParticipation(data,id,year,today,extra);
  const classes=new Set();
  for(const s of data.sessions){
    if(s.cancelled || !s.pupils || schoolYearOf(s.date)!==year)continue;
    const pupil=s.pupils.find(p=>p[0]===id);
    if(pupil)classes.add(pupil[1]);
  }
  if(!classes.size)for(const g of data.groups){
    const pupil=g.schoolYear===year && g.pupils.find(p=>p[0]===id);
    if(pupil)classes.add(pupil[1]);
  }
  for(const test of testCatalog(data)){
    const all=records.get(test.id)??[];
    const rows=all.filter(r=>r.year===year);
    if(!rows.length)continue;
    const d=pupilDevelopment(test,all,rows);
    tests.push({test,rows,d,category:categoryFor(data,test),history:all.filter(r=>r.year<=year)});
  }
  const comparable=tests.filter(item=>item.d.delta!==null);
  const improved=comparable.filter(item=>item.d.delta>0);
  const recordTests=tests.filter(item=>item.d.records);
  const count=recordTests.reduce((n,item)=>n+item.d.records,0);
  const rate=(value,base)=>base?Math.round(value/base*100)+" %":"—";
  const {present,total,active}=attendance;
  const metrics=[
    ["Anwesenheit",rate(present,total),total?present+" von "+total+" geprüft":"Keine Kontrolle","today"],
    ["Aktive Teilnahme",rate(active,present),present?active+" von "+present+" Anwesenden aktiv":"Keine Anwesenheit","present"],
    ["Neue persönliche Rekorde",tests.some(t=>t.test.resultKind!=="pass" && t.history.length>1)?count:"—",count?"in "+recordTests.length+(recordTests.length===1?" Disziplin":" Disziplinen"):"Über alle Jahre","trophy"],
    ["Verbessert",comparable.length?improved.length+" von "+comparable.length:"—",comparable.length?"vergleichbare Tests":"Zwei Werte nötig","tests"]
  ];
  const highlights=[];
  const leader=improved.filter(t=>t.d.percent>0).sort((a,b)=>b.d.percent-a.d.percent)[0];
  if(leader)highlights.push([leader.test.name,"Größte Verbesserung",pupilTrendText(leader.test,leader.d)]);
  for(const {test,d} of tests){
    const first=fitLevels.indexOf(d.first.level),last=fitLevels.indexOf(d.last.level);
    if(last>=0 && first>last)highlights.push([test.name,"Normwertentwicklung",d.first.level+" → "+d.last.level]);
  }
  for(const {test,d} of recordTests.sort((a,b)=>b.d.records-a.d.records))
    highlights.push([test.name,d.records===1?"Neuer Rekord":d.records+" neue Rekorde",formatTestValue(test,d.lifetime.value)]);
  return {year,tests,metrics,attendance,months:extra.months,kit:extra.kit,classes:[...classes].join(" / "),highlights:highlights.slice(0,3)};
}
function pupilProgress(entries,expanded=false) {
  const panel=node("details",undefined,"pupilBreakdown progressPanel");
  panel.open=expanded;
  panel.append(node("summary","Sportliche Entwicklung · Start bis zuletzt"));
  const items=entries.filter(e=>Number.isFinite(e.d.percent));
  if(!items.length){panel.append(node("p","Für Prozentwerte braucht es zwei Messungen und einen Startwert über null."));return panel;}
  const limit=Math.max(5,Math.ceil(Math.max(...items.map(e=>Math.abs(e.d.percent)))/5)*5);
  const order=node("select"),body=node("div");
  order.setAttribute("aria-label","Fortschritte sortieren");
  order.add(new Option("Größte Verbesserung","change"));order.add(new Option("Kategorien","category"));
  function redraw(){
    body.replaceChildren();
    let group;
    for(const {test,d,category} of items.sort((a,b)=>(order.value==="category" && collator.compare(a.category,b.category)) || b.d.percent-a.d.percent)){
      if(order.value==="category" && group!==category){group=category;body.append(node("h4",category));}
      const row=node("div",undefined,"changeLine"),bar=node("div",undefined,"changeTrack"),fill=node("i");
      fill.style.width=50*Math.abs(d.percent)/limit+"%";
      fill.dataset.negative=String(d.percent<0);bar.append(fill);
      row.append(node("span",test.name),node("strong",pupilTrendText(test,d)),bar);body.append(row);
    }
  }
  order.onchange=e=>{e.stopPropagation();redraw();};redraw();
  const axis=node("div",undefined,"changeAxis");
  axis.append(node("span","−"+limit+" %"),node("span","0"),node("span","+"+limit+" %"));
  panel.append(order,body,axis);return panel;
}
function pupilDashboard(summary,openTest,order="category",filter="",options={}) {
  const section=node("div",undefined,"pupilDashboard");
  const presentation=!openTest;
  const metrics=node("div",undefined,"pupilMetrics");
  for(const [label,value,detail,icon] of summary.metrics){
    if(presentation && (["today","present"].includes(icon) || (icon==="trophy" && options.records===false) || (icon==="tests" && options.progress===false)))continue;
    const box=node("div"),title=node("small",label);
    if(icon==="trophy")box.title="Nur neue Bestleistungen über alle bisherigen Schuljahre. Die erste Messung und Gleichstände zählen nicht.";
    title.prepend(appIcon(icon));box.append(title,node("strong",value),node("small",detail));metrics.append(box);
  }
  if(presentation && options.progress!==false){
    const metric=summary.metrics[3];
    if(metric[1]!=="—")section.append(node("h2","In "+metric[1]+" vergleichbaren Disziplinen verbessert."));
  }
  if(!presentation){
    section.append(node("p","Kennzahlen · gesamtes Schuljahr "+pupilYearText(summary.year),"pupilScope"),metrics);
    if(filter)section.append(node("p","Testfilter aktiv · Karten und Fortschritte gefiltert. Jahresgespräch und Jahresbericht zeigen das ganze Schuljahr.","pupilScope"));
  }
  let entries=summary.tests.filter(({d})=>!filter || (filter==="up"?d.delta>0:filter==="pb"?d.records:d.delta!==null));
  if(order==="name")entries.sort((a,b)=>collator.compare(a.test.name,b.test.name));
  if(order==="recent")entries.sort((a,b)=>b.d.last.date.localeCompare(a.d.last.date));
  if(order==="change")entries.sort((a,b)=>(b.d.percent??-Infinity)-(a.d.percent??-Infinity));
  if(options.progress!==false && entries.some(e=>Number.isFinite(e.d.percent)))section.append(pupilProgress(entries,presentation));
  const categories=options.performances===false?[]:order==="category"?catalogCategories(state).filter(c=>entries.some(e=>e.category===c)):["Leistungen"];
  const performanceHeading=node("h2","Deine Leistungen");
  if(presentation && categories.length)section.append(performanceHeading);
  for(const category of categories){
    const grid=node("div",undefined,"pupilTestGrid");
    section.append(node("h3",category),grid);
    for(const {test,rows,d,history} of entries){
      if(order==="category" && categoryFor(state,test)!==category)continue;
      const card=node(openTest || options.expand?"button":"article",undefined,"pupilTestCard");
      if(openTest)card.onclick=()=>openTest(test.id);
      else if(options.expand)card.onclick=()=>options.expand(test,rows,d,history);
      card.append(node("span",test.name,"pupilTestName"),node("strong",formatTestValue(test,d.last.value)));
      if(rows.length>1)card.append(pupilSpark(rows,test,options.records!==false && test.resultKind!=="pass"?d.lifetime:null));
      const trend=node("span",pupilTrendText(test,d),"pupilTrend");
      trend.dataset.direction=d.delta>0?"up":d.delta<0?"down":"flat";
      if(d.delta)trend.prepend(appIcon(d.delta>0?"rise":"fall"));
      if(options.progress!==false)card.append(trend);
      if(test.resultKind!=="pass" && rows.length>1){
        const best=node("small","Start "+formatTestValue(test,d.first.value)+" · ");
        best.append(document.createTextNode(d.best.value===d.last.value?"Jahresbestwert erreicht":"Jahresbestwert "+formatTestValue(test,d.best.value)));
        card.append(best);
      }
      if(options.records!==false && test.resultKind!=="pass"){
        const pb=node("small",d.lifetime.value===d.best.value?"Persönlicher Bestwert"+(d.records?" · "+d.records+(d.records===1?" neuer Rekord":" neue Rekorde"):""):"Bisheriger Rekord "+formatTestValue(test,d.lifetime.value),"pupilPB");
        pb.prepend(appIcon("trophy"));card.append(pb);
      }
      card.append(node("small",prettyDate(d.last.date)+" · "+rows.length+(rows.length===1?" Messung":" Messungen")));
      if(options.norms!==false && fitLevels.includes(d.last.level)){
        const start=fitLevels.includes(d.first.level) && d.first.level!==d.last.level?d.first.level+" → ":"";
        card.append(node("span","Norm · "+start+d.last.level,"fitBadge "+fitClass(d.last.level)));
      }
      if(options.long && options.progress!==false && history.length>rows.length && test.resultKind!=="pass")
        card.append(node("small","Seit "+pupilYearText(history[0].year)+" · "+pupilTrendText(test,pupilDevelopment(test,history,history))));
      grid.append(card);
    }
  }
  if(!presentation){
    const missing=testCatalog(state).filter(t=>!t.deleted && !summary.tests.some(e=>e.test.id===t.id));
    if(missing.length){
      const extra=node("details",undefined,"pupilBreakdown");
      extra.append(node("summary","Ohne Messung im Schuljahr ("+missing.length+")"),node("p",missing.map(t=>t.name).join(" · ")));
      section.append(extra);
    }
  }
  if(entries.some(e=>e.rows.length>1) && options.performances!==false)section.append(node("small","Kurven mit eigener Skala je Test · höhere Punkte zeigen bessere Leistungen."));
  if(!entries.length)section.append(node("p",summary.tests.length?"Keine Tests für diese Auswahl.":"Für dieses Schuljahr liegen keine Messwerte vor."));
  const highlights=summary.highlights.filter(h=>entries.some(e=>e.test.name===h[0]) && (options.norms!==false||h[1]!=="Normwertentwicklung") && (options.records!==false||!/rekord/i.test(h[1])));
  if(options.progress!==false && highlights.length){
    section.append(node("h3",presentation?"Deine Fortschritte":"Besondere Fortschritte"));
    const grid=node("div",undefined,"pupilHighlights");
    for(const [name,label,value] of highlights){
      const box=node("article"),title=node("small",label);
      title.prepend(appIcon(/rekord/i.test(label)?"trophy":"rise"));
      box.append(title,node("b",name));
      if(label==="Normwertentwicklung"){
        const [start,end]=value.split(" → ");
        const levels=node("div");levels.append(node("span",start,"fitBadge "+fitClass(start))," → ",node("span",end,"fitBadge "+fitClass(end)));box.append(levels);
      }else box.append(node("span",value));
      grid.append(box);
    }
    if(presentation){
      const heading=section.lastElementChild;
      if(categories.length)performanceHeading.before(heading,grid);else section.append(grid);
    }else section.append(grid);
  }
  if(!presentation){
    const details=node("details",undefined,"pupilBreakdown"),a=summary.attendance;
    details.append(node("summary","Anwesenheit und Teilnahme im Detail"),
      node("p",a.total+" geprüfte Unterrichtseinheiten · "+a.present+" anwesend · "+(a.total-a.present)+" abwesend"),
      node("p","Davon anwesend und aktiv "+a.active+" · nicht aktiv "+(a.present-a.active)),
      node("p","Turnzeug vergessen · "+summary.kit+" Einheiten (separat erfasst)"));
    for(const key of Object.keys(summary.months).sort()){
      const m=summary.months[key],month=node("article",undefined,"monthLine");
      month.append(node("b",new Date(key+"-01T12:00").toLocaleDateString("de-AT",{month:"long",year:"numeric"})));
      for(const [label,n,total] of [["Anwesend",m.present,m.total],["Aktiv",m.active,m.present]]){
        const field=node("label",label+" "+n+" von "+total);
        if(total){const meter=node("progress");meter.max=total;meter.value=n;field.append(meter);}
        month.append(field);
      }
      month.append(node("small","Turnzeug vergessen "+m.kit));details.append(month);
    }
    section.append(details);
  }else{
    if(options.records!==false)section.append(node("h3","Neue persönliche Rekorde · "+summary.metrics[2][1]+" · "+summary.metrics[2][2]));
    const more=node("div",undefined,"pupilMetrics");
    summary.metrics.slice(0,2).forEach(([label,value,detail],i)=>{
      if((i?options.active:options.attendance)===false)return;
      const box=node("div");box.append(node("small",label),node("strong",value),node("small",detail));more.append(box);
    });
    if(more.childElementCount)section.append(more);
  }
  return section;
}
