"use strict";

// Gemeinsame Darstellungsbereiche, unabhängig von den Klug-&-Fit-Normwerten.
const chartRanges={
  sprint60:[7,15,2], longjump:[0,600,100], throw:[0,60,10], run8:[0,2500,500],
  kfSprint:[2,7,1], kfSprung:[0,250,50], kfHang:[0,25,5],
  kfBumerang:[10,35,5], kfLauf:[0,2500,500]
};
function chartScale(test,sessions) {
  if (test.resultKind==="points"){
    const {min,max}=test.points;
    const ticks=Array.from({length:6},(_,i)=>i===0?min:i===5?max:Number((min+(max-min)*(i/5)).toPrecision(12)));
    return {lo:min,hi:max,ticks:[...new Set(ticks.filter(v=>v>=min&&v<=max))]};
  }
  if (test.resultKind==="pass") return {lo:0,hi:1,ticks:[0,1]};
  const preset=Object.hasOwn(chartRanges,test.id) ? chartRanges[test.id] : [0,0,0];
  let [lo,hi,step]=preset;
  for (const session of sessions) {
    if (session.cancelled) continue;
    for (const value of Object.values(session.results?.[test.id] ?? {})) {
      lo=Math.min(lo,value); hi=Math.max(hi,value);
    }
  }
  if (!step || (hi-lo)/step>8) {
    const target=(hi-lo)/5 || 1;
    const power=10**Math.floor(Math.log10(target)) || Number.MIN_VALUE;
    step=([1,2,5,10].find(n=>n*power>=target) ?? 10)*power;
  }
  const origin=preset[0];
  const start=Math.floor((lo-origin)/step);
  const end=Math.max(start+1,Math.ceil((hi-origin)/step));
  const ticks=Array.from({length:end-start+1},(_,i)=>Math.max(0,Number((origin+(start+i)*step).toPrecision(12))));
  return {lo:ticks[0],hi:ticks.at(-1),ticks};
}
let statisticsPerson, statisticsTest, statisticsYears;
function renderStatistics(id,byTest=pupilMeasurements(state,id)) {
  const tests=testCatalog(state).filter(t=>byTest.has(t.id));
  if (statisticsPerson!==id) {
    $("periodA").value=""; $("periodB").value=""; $("periodCompare").open=false;
    statisticsPerson=id; statisticsTest=null; statisticsYears=null;
  }
  const picker=$("statisticsTest");
  const test=tests.find(t=>t.id===statisticsTest) ?? tests[0];
  picker.replaceChildren(...tests.map(t=>new Option(t.name,t.id)));
  $("statisticsControls").hidden=!test;
  const output=$("statisticsChart");
  output.replaceChildren();
  $("periodCompare").hidden=!test;
  if (!test) {output.append(node("p","Für diese Person sind noch keine Leistungen eingetragen."));return;}
  picker.value=statisticsTest=test.id;
  picker.onchange=()=>{statisticsTest=picker.value;renderStatistics(id,byTest);};
  const all=byTest.get(test.id);

  const invertedAxis=lowerTestValue(test);

  const years=[...new Set([...byTest.values()].flat().map(r=>r.year))].sort((a,b)=>a-b);
  preparePeriodComparison(tests,byTest,years);
  const filters=$("statisticsYears");
  filters.replaceChildren(node("legend","Schuljahre"));
  for(const [text,selection] of [["Alle Jahre",null],["Aktuelles Jahr",new Set([schoolYearOf(todayLocal())])]]){
    const button=node("button",text);
    button.onclick=()=>{statisticsYears=selection;renderStatistics(id,byTest);};
    filters.append(button);
  }
  const chooser=node("details"),selectionLabel=node("summary");
  chooser.append(selectionLabel);filters.append(chooser);
  for (const year of years) {
    const label=node("label"), box=node("input");
    box.type="checkbox"; box.checked=statisticsYears===null || statisticsYears.has(year);
    box.onchange=()=>{
      if (statisticsYears===null) statisticsYears=new Set(years);
      if (box.checked) statisticsYears.add(year); else statisticsYears.delete(year);
      draw();
    };
    label.append(box,node("span",year+"/"+String(year+1).slice(-2)));chooser.append(label);
  }
  const toggle=$("statisticsMean");
  toggle.onchange=draw;
  const scale=node("select"),large=node("button","Vergrößern"),reference=node("label","Normgrenzen"),showNorm=node("input");
  showNorm.type="checkbox";reference.className="chartNormToggle";reference.prepend(showNorm);
  scale.add(new Option("Standardmaßstab","fixed"));scale.add(new Option("Detailmaßstab","detail"));
  scale.setAttribute("aria-label","Diagrammmaßstab");
  scale.onchange=showNorm.onchange=e=>{draw();e.currentTarget.focus({preventScroll:true});};
  function meanText(r) {
    if (r.mean===null) return "Kein Vergleichswert";
    const value=test.resultKind==="pass" ? (100*r.mean).toLocaleString("de-AT",{maximumFractionDigits:1})+" % bestanden" : formatTestValue(test,Number(r.mean.toFixed(2)));
    return "Ø "+r.cls+" · "+value+" ("+r.count+" Personen)";
  }
  function draw() {
    selectionLabel.textContent=statisticsYears===null?"Jahre auswählen":([...statisticsYears].sort().map(pupilYearText).join(", ")||"Jahre auswählen");
    output.replaceChildren();
    const rows=all.filter(r=>statisticsYears===null || statisticsYears.has(r.year)).sort((a,b)=>a.date.localeCompare(b.date));
    if (!rows.length) {output.append(node("p",statisticsYears?.size===0 ? "Wähle mindestens ein Schuljahr aus." : "Für diesen Test liegen in den gewählten Schuljahren keine Messwerte vor."));return;}
    const caption=node("h3",test.name+" · "+[...new Set(rows.map(r=>r.year))].map(pupilYearText).join(", ")+" · "+rows.length+(rows.length===1 ? " Messwert" : " Messwerte"));
    output.append(caption);
    const best=bestMark(test,rows);
    const firstValue=rows[0].value,latest=rows.at(-1).value;
    const development=pupilDevelopment(test,all,rows);
    const summary=node("div",undefined,"trendSummary");
    const facts=[["Erster Wert",formatTestValue(test,firstValue)],["Letzter Wert",formatTestValue(test,latest)]];
    if (rows.length>1 && test.resultKind!=="pass") facts.push(["Entwicklung",pupilTrendText(test,development)]);
    if (best && test.resultKind!=="pass") facts.push(["PB im Zeitraum",formatTestValue(test,best.value)+" · "+prettyDate(best.date)]);
    for (const [label,value] of facts) {
      const cell=node("div");
      if(label==="Letzter Wert")cell.className="statLatest";
      if(label==="Entwicklung")cell.dataset.trend=development.delta>0?"up":development.delta<0?"down":"flat";
      cell.append(node("small",label),node("strong",value));summary.append(cell);
    }
    output.append(summary);
    if(test.resultKind!=="pass"){
      const pb=development.lifetime;
      output.append(node("p","Persönlicher Bestwert bis "+prettyDate(development.last.date)+" · "+formatTestValue(test,pb.value)+" am "+prettyDate(pb.date)));
    }
    const toolbar=node("div",undefined,"pupilToolbar chartTools");
    const profile=state.fitPeople?.[id],key=testNormKey(test);
    const age=profile?.birth && fitAgeAt(profile,rows[0].date);
    const cells=key && profile?.sex && age===fitAgeAt(profile,rows.at(-1).date) && fitNorms[key][profile.sex]?.[age-10];
    const limits=cells?fitReferenceBoundaries(key,cells,invertedAxis):[];
    const usable=limits.length>0;
    if(!usable)showNorm.checked=false;
    toolbar.append(scale,large);if(usable)toolbar.append(reference);
    if(rows.length>1)output.append(toolbar);
    const samples=rows.concat(toggle.checked?rows.filter(r=>r.mean!==null).map(r=>({value:r.mean})):[]);
    if(showNorm.checked)samples.push(...limits.map(value=>({value})));
    const {lo,hi,ticks}=(scale.value==="detail"?pupilDetailScale:pupilScale)(test,samples);
    const narrow=window.matchMedia("(max-width: 600px)").matches;
    const width=narrow?340:710, left=test.resultKind==="pass"?125:70, right=width-48;
    const chart=document.createElementNS("http://www.w3.org/2000/svg","svg");
    chart.setAttribute("viewBox","0 0 "+width+" 236");chart.setAttribute("role","img");
    chart.setAttribute("aria-label",test.name+" im Zeitverlauf, "+prettyDate(rows[0].date)+" bis "+prettyDate(rows.at(-1).date));
    function mark(tag,attrs,label) {
      const el=document.createElementNS(chart.namespaceURI,tag);
      for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
      if (label!==undefined) el.textContent=label;
      chart.append(el);return el;
    }
    const first=Date.parse(rows[0].date),last=Date.parse(rows.at(-1).date);
    const x=date=>first===last ? (left+right)/2 : left+(right-left)*(Date.parse(date)-first)/(last-first);
    const y=value=>invertedAxis ? 37+146*(value-lo)/(hi-lo) : 183-146*(value-lo)/(hi-lo);
    for (const value of ticks) {
      mark("line",{x1:left,x2:right,y1:y(value),y2:y(value),stroke:"#c5d2cb"});
      mark("text",{x:left-7,y:y(value)+4,"text-anchor":"end"},test.resultKind==="pass" || test.timeFormat ? formatTestValue(test,value) : value.toLocaleString("de-AT",{maximumFractionDigits:4}));
    }
    if (test.resultKind!=="pass") mark("text",{x:left,y:19},invertedAxis ? displayUnit(test)+" · kleiner ist besser" : displayUnit(test));
    if(showNorm.checked){
      for(const value of limits)mark("line",{x1:left,x2:right,y1:y(value),y2:y(value),stroke:"#527567","stroke-dasharray":"2 4"});
      output.append(node("small","Gepunktet · Übergänge der gerundeten Klug-&-Fit-Werte · "+age+" Jahre"));
    }
    const dates=new Set([rows[0].date,rows.at(-1).date]);
    let lastYearX=left+(invertedAxis?170:0);
    for(const [i,r] of rows.entries()){
      const pos=x(r.date);
      if(pos-lastYearX>85 && pos<=right && r.year!==rows[i-1]?.year && r.year!==rows[0].year){
        mark("text",{x:pos,y:19,"text-anchor":"middle",class:"yearLabel"},pupilYearText(r.year));lastYearX=pos;
      }
      if([...dates].every(day=>Math.abs(pos-x(day))>95))dates.add(r.date);
    }
    for(let i=1;i<rows.length;i++){
      const before=rows[i-1],after=rows[i];
      if(after.year!==before.year){
        const boundary=x(schoolStart(before.year+1));
        mark("line",{x1:boundary,x2:boundary,y1:30,y2:189,stroke:"#899b91","stroke-dasharray":"3 4"});
      }
      if(after.year-before.year<=1)mark("line",{x1:x(before.date),y1:y(before.value),x2:x(after.date),y2:y(after.value),stroke:"#155641","stroke-width":2});
    }
    if (toggle.checked) {
      let previous;
      for (const r of rows) {
        if (r.mean===null) {previous=null;continue;}
        if (previous && previous.cls===r.cls && r.year-previous.year<=1) mark("line",{x1:x(previous.date),y1:y(previous.mean),x2:x(r.date),y2:y(r.mean),stroke:"#a55419","stroke-width":3,"stroke-dasharray":"7 5"});
        const dot=mark("rect",{x:x(r.date)-4,y:y(r.mean)-4,width:8,height:8,fill:"#a55419"});
        const title=document.createElementNS(chart.namespaceURI,"title");title.textContent=meanText(r);dot.append(title);
        previous=r;
      }
      const available=rows.filter(r=>r.mean!==null).length;
      output.append(node("p",available ? "Grün · Einzelleistung. Orange gestrichelt · Mittel je Klasse und Einheit, eine Messung pro Person einschließlich eigener Leistung, mindestens fünf Personen."+(available<rows.length ? " · Lücken bei fehlenden Vergleichswerten" : "") : "Für den Klassenvergleich braucht es mindestens fünf Personen mit Messwert derselben Klasse in derselben Einheit."));
    }
    const isFit=!!testNormKey(test);
    const readout=node("p","Messpunkt für Datum und Wert auswählen.","pupilReadout");readout.setAttribute("aria-live","polite");
    const tips=[],labels=[];
    for (const [i,r] of rows.entries()) {
      const point=mark("circle",{cx:x(r.date),cy:y(r.value),r:toggle.checked ? 3 : 5,fill:"#185741"});
      if (isFit) point.setAttribute("class","fitDot "+fitClass(r.level));
      const title=document.createElementNS(chart.namespaceURI,"title");
      title.textContent=prettyDate(r.date)+" · "+r.cls+" · "+formatTestValue(test,r.value)+(isFit ? " · "+r.level : "");point.append(title);
      const pb=test.resultKind!=="pass" && r.value===best.value;
      if(pb || r===rows[0] || r===rows.at(-1)) {
        point.setAttribute("r",pb?7:5);point.setAttribute("stroke",pb?"#855d1d":"#155641");
        point.setAttribute("stroke-width",pb?3:1);
      }
      const target=mark("circle",{cx:x(r.date),cy:y(r.value),r:10,fill:"transparent",tabindex:0});
      const change=r===rows[0] || test.resultKind==="pass"?"":" · "+pupilTrendText(test,pupilDevelopment(test,[rows[0],r],[rows[0],r]));
      const prior=i>1 && test.resultKind!=="pass"?" · Zum Vorwert "+pupilTrendText(test,pupilDevelopment(test,[rows[i-1],r],[rows[i-1],r])):"";
      const detail=title.textContent+(change?" · Seit Start "+change.slice(3):"")+prior+(pb?" · Persönliche Bestleistung im Zeitraum":"")+(toggle.checked?" · "+meanText(r):"");
      tips.push({x:x(r.date),y:y(r.value),detail});
      target.setAttribute("aria-label",detail);
      target.onfocus=target.onclick=target.onpointerenter=()=>{readout.textContent=detail;};
    }
    if(test.resultKind!=="pass")for(const r of new Set([rows.at(-1),rows[0],best,...(rows.length<7?rows:[])])){
      const value=formatTestValue(test,r.value),half=value.length*3.8,a=Math.max(left+half,x(r.date));
      if(a+half>width || a-half<left-10)continue;
      for(const b of [y(r.value)-13,y(r.value)+22]){
        if(b<35 || b>193 || labels.some(p=>Math.abs(p.a-a)<p.half+half && Math.abs(p.b-b)<17) || tips.some(p=>Math.abs(p.x-a)<half+5 && Math.abs(p.y-b+4)<13))continue;
        labels.push({a,b,half});mark("text",{x:a,y:b,"text-anchor":"middle",class:"pointLabel","pointer-events":"none"},value);break;
      }
    }
    function nearest(e){
      const matrix=chart.getScreenCTM();if(!matrix)return;
      const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
      let distance=32,tip;
      for(const t of tips){const n=Math.hypot(p.x-t.x,p.y-t.y);if(n<distance){distance=n;tip=t;}}
      if(tip)readout.textContent=tip.detail;
    }
    chart.onclick=nearest;chart.onpointermove=e=>{if(e.pointerType==="mouse")nearest(e);};
    large.onclick=()=>{
      const dialog=node("dialog",undefined,"pupilLarge"),close=node("button","Zurück zur Statistik");
      close.onclick=()=>dialog.close();dialog.append(close,node("h2",test.name),node("p",scale.selectedOptions[0].text),chart,readout);
      output.append(dialog);dialog.onclose=()=>{dialog.before(chart,readout);dialog.remove();large.focus();};dialog.showModal();
    };
    for (const date of dates) mark("text",{x:x(date),y:215,"text-anchor":"middle"},prettyDate(date));
    if(rows.length>1)output.append(chart,readout);
    else output.append(node("p","Für eine Entwicklung ist eine zweite Messung erforderlich."));
    const progress=[];
    for(const t of tests){
      const series=byTest.get(t.id),selected=series.filter(r=>statisticsYears===null || statisticsYears.has(r.year));
      if(selected.length>1)progress.push({test:t,category:categoryFor(state,t),d:pupilDevelopment(t,series,selected)});
    }
    if(progress.some(e=>Number.isFinite(e.d.percent))){
      const overview=pupilProgress(progress);
      overview.firstElementChild.textContent="Entwicklung aller Tests im gewählten Zeitraum";
      output.append(overview);
    }
    if(isFit)output.append(pupilNormReference(state.fitPeople?.[id],test,development));
    if(years.length>1)output.append(pupilAnnualComparison(test,all,statisticsYears));
    if(rows.length>1 && test.resultKind!=="pass")output.append(node("small","Ockerfarbener Ring · persönliche Bestleistung im Zeitraum"));
    const details=node("details"),list=node("ul");
    details.append(node("summary","Einzelwerte anzeigen"),list);
    for (const r of rows) list.append(node("li",prettyDate(r.date)+" · "+r.cls+" · "+formatTestValue(test,r.value)+(isFit ? " · "+r.level : "")+(toggle.checked ? " · "+meanText(r) : "")));
    output.append(details);
  }
  draw();
}

function bestMark(test,rows) {
  const lower=lowerTestValue(test);
  return rows.reduce((best,row)=>!best || (lower ? row.value<best.value : row.value>best.value) ? row : best,null);
}
function preparePeriodComparison(tests,byTest,years) {
  const mode=$("periodMode"), a=$("periodA"), b=$("periodB");
  const yearLabel=y=>y+"/"+String(y+1).slice(-2);
  function fill(select,available,fallback) {
    const previous=Number(select.value);
    select.replaceChildren(...available.map(y=>new Option(yearLabel(y),String(y))));
    select.value=String(available.includes(previous) ? previous : fallback);
  }
  fill(a,years,years.at(-1));
  function drawComparison() {
    const annual=mode.value==="year", first=Number(a.value);
    const other=years.filter(y=>y!==first);
    fill(b,other,other.at(-1));
    $("periodBLabel").hidden=!annual;
    const second=Number(b.value);
    const out=$("periodTable");out.replaceChildren();
    $("periodHint").textContent=annual ? "Verglichen wird die beste Leistung je Test und Schuljahr." : "Beste Leistung je Test im Herbst (September–Jänner) und Frühjahr (Februar–August).";
    if (annual && !other.length) {out.append(node("p","Für den Jahresvergleich fehlen Ergebnisse aus einem zweiten Schuljahr."));return;}
    const table=node("table"),header=node("tr");
    header.append(...["Test",annual ? yearLabel(first) : "Herbst",annual ? yearLabel(second) : "Frühjahr","Veränderung"].map(t=>node("th",t)));table.append(header);
    for (const test of tests) {
      const rows=byTest.get(test.id);
      const autumn=r=>Number(r.date.slice(5,7))>=9 || Number(r.date.slice(5,7))===1;
      const start=bestMark(test,rows.filter(r=>r.year===first && (annual || autumn(r))));
      const end=bestMark(test,rows.filter(r=>r.year===(annual ? second : first) && (annual || !autumn(r))));
      if (!start && !end) continue;
      const row=node("tr");
      let delta="—";
      if (start && end) {
        const change=end.value-start.value;
        if (change===0) delta="gleich";
        else if (test.resultKind==="pass") delta=formatTestValue(test,end.value);
        else delta=pupilTrendText(test,pupilDevelopment(test,[start,end],[start,end]));
      }
      row.append(node("th",test.name),node("td",start ? formatTestValue(test,start.value) : "—",fitClass(start?.level)),node("td",end ? formatTestValue(test,end.value) : "—",fitClass(end?.level)),node("td",delta));table.append(row);
    }
    out.append(table);
  }
  mode.onchange=a.onchange=b.onchange=drawComparison;
  drawComparison();
}

function pupilAnnualComparison(test,all,selected) {
  const box=node("section",undefined,"pupilYears");
  box.append(node("h3","Jahresvergleich"));
  const years=selected?[...selected].sort((a,b)=>a-b):[...new Set(all.map(r=>r.year))];
  const considered=all.filter(r=>years.includes(r.year));
  const max=Math.max(1,...considered.map(r=>r.value));
  const lifetime=bestMark(test,all.filter(r=>r.year<=years.at(-1)));
  if(lowerTestValue(test))box.append(node("small","Zeit in Originaleinheiten · kürzer ist besser"));
  let previous,first;
  for(let year=years[0];year<=years.at(-1);year++){
    const rows=all.filter(r=>r.year===year);
    const line=node("article");
    const current=year===schoolYearOf(todayLocal());
    line.classList.toggle("currentYear",current);
    line.append(node("b",pupilYearText(year)+(current?" · laufend":"")));
    if(!rows.length || !years.includes(year)){
      line.append(node("span",!rows.length?"Keine Messungen":"Nicht ausgewählt"));
      previous=null;
    }else{
      const d=pupilDevelopment(test,all,rows);
      const value=r=>formatTestValue(test,r.value);
      line.append(node("span",value(d.first)+" → "+value(d.last)+" · "+rows.length+" Messungen"));
      if(test.resultKind!=="pass"){
        line.append(node("span","Jahresbestwert "+value(d.best)),node("small","Start bis Ende · "+pupilTrendText(test,d)));
        const bar=node("div",undefined,"yearTrack"),fill=node("i");
        fill.style.width=100*d.best.value/max+"%";bar.append(fill);line.append(bar);
        if(d.best.value===lifetime.value)line.append(node("small","Persönlicher Bestwert","pupilPB"));
        if(previous)line.append(node("small","Bestwert zum Vorjahr · "+pupilTrendText(test,pupilDevelopment(test,[previous,d.best],[previous,d.best]))));
        first??=d.best;
        previous=d.best;
      }
    }
    box.append(line);
  }
  if(first && previous && first!==previous)box.append(node("p","Erster bis letzter Jahresbestwert · "+pupilTrendText(test,pupilDevelopment(test,[first,previous],[first,previous]))));
  return box;
}
function pupilNormReference(profile,test,d) {
  const section=node("section",undefined,"pupilNorm");
  section.append(node("h3","Normwerte · Klug & Fit"));
  if(!profile?.birth || !profile.sex)return node("p","Keine passende Alters- und Geschlechtszuordnung verfügbar.");
  const ref=row=>fitAgeAt(profile,row.date);
  const rows=d.first===d.last?[d.last]:[d.first,d.last];
  if(fitLevels.includes(d.last.level)){
    const segments=node("div",undefined,"normSegments");
    for(const level of [...fitLevels].reverse()){
      const cell=node("span",(level===d.last.level?"✓ ":"")+level,"fitBadge "+fitClass(level));
      cell.classList.toggle("chosen",level===d.last.level);segments.append(cell);
    }
    section.append(segments);
  }
  if(d.delta!==null)section.append(node("p",pupilTrendText(test,d)));
  for(const row of rows){
    const label=node("p",prettyDate(row.date)+" · "+ref(row)+" Jahre · ");
    label.append(node("span",row.level,"fitBadge "+fitClass(row.level)));section.append(label);
  }
  if(ref(d.first)!==ref(d.last))section.append(node("small","Die Altersgruppe hat gewechselt. Es gelten andere Grenzwerte."));
  for(const age of new Set(rows.map(ref))){
    const cells=fitNorms[testNormKey(test)][profile.sex][age-10];
    if(!cells)continue;
    const details=node("details");
    details.append(node("summary","Grenzwerte · "+age+" Jahre · "+(profile.sex==="M"?"männlich":"weiblich")+" · "+displayUnit(test)));
    cells.forEach((value,i)=>{
      const row=node("div",undefined,"fitBadge "+fitClass(fitLevels[i]));
      if(age===ref(d.last) && fitLevels[i]===d.last.level)row.classList.add("chosen");
      row.append(node("span",fitLevels[i]),node("strong",value+" "+displayUnit(test)));details.append(row);
    });
    section.append(details);
  }
  const link=node("a","Quelle · Klug & Fit");link.href=fitNormSource;link.target="_blank";link.rel="noopener";
  section.append(link);return section;
}
