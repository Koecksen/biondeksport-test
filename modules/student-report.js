"use strict";

// Screen preview and PDF share paginated, high-resolution A4 sheets. No school records leave the device.
// Keep common European names searchable with the existing PDF standard fonts.
function studentReportTextHex(value) {
  const extra="€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";
  const codes=[128,130,131,132,133,134,135,136,137,138,139,140,142,145,146,147,148,149,150,151,152,153,154,155,156,158,159];
  const encoded=[];
  for(const char of String(value).normalize("NFC").replaceAll("→","–").replaceAll("−","–").replaceAll(" "," ")){
    const code=char.charCodeAt(0);
    if((code>=32 && code<=126)||(code>=160 && code<=255))encoded.push(code);
    else if(extra.includes(char))encoded.push(codes[extra.indexOf(char)]);
    else return null;
  }
  return encoded.map(code=>code.toString(16).padStart(2,"0")).join("");
}
function studentReportPages(name,summary,options,createCanvas=()=>document.createElement("canvas")) {
  const pages=[],green="#155641",ink="#202824",muted="#53635b";
  const height=1123,width=794,margin=50,limit=height-76;
  let ctx,y,sheet;
  const rgb=color=>[1,3,5].map(i=>(parseInt(color.slice(i,i+2),16)/255).toFixed(3)).join(" ");
  function paint(command){sheet.commands.push(command);}
  function rect(x,top,w,h,color){
    ctx.fillStyle=color;ctx.fillRect(x,top,w,h);
    paint(rgb(color)+" rg "+[x,top,w,h].join(" ")+" re f");
  }
  function text(value,x,top,size=14,color=ink,weight=400,align="left"){
    ctx.font=(weight>=600?700:400)+" "+size+"px Arial,sans-serif";
    ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(String(value),x,top);
    // Standard PDF fonts use WinAnsi. Preserve other scripts using the original raster sheet.
    const hex=studentReportTextHex(value);
    if(hex===null){sheet.raster=true;return;}
    const start=x-ctx.measureText(String(value)).width*(align==="right"?1:align==="center"?.5:0);
    paint("BT /"+(weight>=600?"B":"R")+" "+size+" Tf "+rgb(color)+" rg 1 0 0 -1 "+start+" "+top+" Tm <"+hex+"> Tj ET");
  }
  function rule(top,color="#dfe4e0",depth=1){
    rect(margin,top,width-2*margin,depth,color);
  }
  function wrap(value,size,max){
    ctx.font='700 '+size+'px Arial,sans-serif';
    const lines=[];
    let line="";
    for(const ch of String(value)){
      if(line && ctx.measureText(line+ch).width>max){
        const split=line.lastIndexOf(" ");
        if(split>line.length/2){lines.push(line.slice(0,split));line=line.slice(split+1);}
        else{lines.push(line);line="";}
      }
      line+=ch;
    }
    return [...lines,line];
  }
  function page(){
    const canvas=createCanvas();
    sheet=canvas;sheet.commands=[];
    canvas.width=width*2;canvas.height=height*2;pages.push(canvas);
    ctx=canvas.getContext("2d");ctx.scale(2,2);
    ctx.fillStyle="white";ctx.fillRect(0,0,width,height);
    rule(40,green,3);
    text("BiondekSport",margin,72,19,green,600);
    text("BG/BRG Biondekgasse   /   "+pupilYearText(summary.year),744,72,14,muted,500,"right");
    if(pages.length===1)text("Dein sportliches Jahr",margin,112,29,green,600);
    y=pages.length===1?143:99;
    const size=pages.length===1?21:17;
    for(const line of wrap(name,size,690)){text(line,margin,y,size,ink,600);y+=size+5;}
    text([summary.classes,pupilYearText(summary.year)].filter(Boolean).join("  ·  "),margin,y-3,14,muted);
    y+=22;
    rule(1060);text("BiondekSport   /   "+pupilYearText(summary.year),margin,1084,12,muted);
    text("Seite "+pages.length,744,1084,12,muted,400,"right");
  }
  function ensure(space){if(y+space>limit)page();}
  function normBadge(level,x,baseline){
    const index=fitLevels.indexOf(level);
    if(index<0)return;
    const foreground=["#155aa3","#196836","#805f00","#994500","#a52633"];
    const background=["#dcecff","#d9f0df","#fff0a8","#ffe1bf","#ffdade"];
    ctx.font="400 12px Arial,sans-serif";
    rect(x,baseline-13,ctx.measureText(level).width+12,18,background[index]);
    text(level,x+6,baseline,12,foreground[index]);
  }
  function chart(test,rows,x,top,w,h){
    const {lo,hi,ticks}=pupilDetailScale(test,rows);
    const lower=lowerTestValue(test), labeled=w>300;
    const plotY=value=>top+h*(lower?value-lo:hi-value)/(hi-lo);
    const start=Date.parse(rows[0].date),span=Date.parse(rows.at(-1).date)-start;
    const points=rows.map(r=>[
      x+(span?w*(Date.parse(r.date)-start)/span:w/2),plotY(r.value)
    ].map(value=>Math.round(value*100)/100));
    
    const plotTicks=labeled?ticks.filter((_,i)=>h>=100 || i===0 || i===Math.floor(ticks.length/2) || i===ticks.length-1):[lo,(lo+hi)/2,hi];
    for(const value of plotTicks){
      const pos=plotY(value);
      rect(x,pos,w,1,"#dfe4e0");
      if(labeled)text(formatTestValue(test,value),x-10,pos+4,12,muted,400,"right");
    }
    ctx.strokeStyle=green;ctx.lineWidth=2;ctx.beginPath();
    for(const [a,b] of points)ctx.lineTo(a,b);
    ctx.stroke();
    paint(rgb(green)+" RG 2 w "+points.map(([a,b],i)=>a+" "+b+(i?" l":" m")).join(" ")+" S");
    paint(rgb(green)+" rg");
    ctx.fillStyle=green;
    for(const [a,b] of points){ctx.beginPath();ctx.arc(a,b,2.7,0,Math.PI*2);ctx.fill();
      paint(`${a-3} ${b} m ${a-3} ${b-4} ${a+3} ${b-4} ${a+3} ${b} c ${a+3} ${b+4} ${a-3} ${b+4} ${a-3} ${b} c f`);
    }
    if(labeled){
      text("Detailmaßstab"+(lower?" · kleinere Werte oben":""),x,top-10,12,muted);
      if(!span){text(prettyDate(rows[0].date),x,top+h+20,12,muted);return;}
      text(prettyDate(rows[0].date),x,top+h+20,12,muted);
      text(prettyDate(rows.at(-1).date),x+w,top+h+20,12,muted,400,"right");
    }
  }
  page();
  const metrics=summary.metrics.filter((_,i)=>[options.attendance,options.active??options.attendance,options.records,options.progress][i]!==false);
  if(metrics.length)rect(margin,y-17,694,83,"#eef5f1");
  metrics.forEach(([label,value,detail],i)=>{
    const x=margin+9+i*694/metrics.length;
    text(label,x,y+3,13,muted);text(value,x,y+32,23,green,600);text(detail,x,y+52,12,muted);
  });
  if(metrics.length)y+=94;
  const items=options.performances===false?[]:[...summary.tests].sort((a,b)=>a.category.localeCompare(b.category,"de"));
  const featured=!options.full && items.length===1;
  const chartPairs=options.full && items.length>=4;
  const spacious=!options.full && items.length<=4;
  const progress=summary.tests.filter(t=>Number.isFinite(t.d.percent)).sort((a,b)=>b.d.percent-a.d.percent);
  if(options.progress!==false && progress.length && (options.full || spacious) && !featured){
    const extent=Math.max(5,...progress.map(t=>Math.abs(t.d.percent)));
    function progressTitle(){
      text("Entwicklung seit der ersten Messung",margin,y,16,green,600);
      for(const x of chartPairs?[290,642]:[470])text("0 %",x,y,12,muted,400,"center");y+=25;
    }
    progressTitle();
    for(let i=0;i<progress.length;i+=chartPairs?2:1){
      const pair=progress.slice(i,i+(chartPairs?2:1)).map(({test,d})=>({d,lines:wrap(test.name,13,chartPairs?188:290)}));
      const height=Math.max(...pair.map(item=>item.lines.length))*17+6;
      if(y+height+10>limit){page();progressTitle();}
      pair.forEach(({d,lines},col)=>{
        const x=margin+col*352,zero=chartPairs?x+240:470;
        const w=(chartPairs?43:120)*Math.abs(d.percent)/extent;
        rect(zero,y-14,1,18,muted);
        rect(zero-(d.percent<0?w:0),y-10,w,9,d.percent<0?"#97462e":green);
        text(pupilPercent(d.percent),chartPairs?x+338:744,y,13,ink,500,"right");
        lines.forEach((line,index)=>text(line,x,y+17*index,13));
      });
      y+=height;
    }
    y+=12;
  }
  if(!options.full && !featured && items.some(item=>item.rows.length>1)){
    text("Verläufe im Detailmaßstab · bei Zeiten liegen schnellere Werte oben",margin,y,12,muted);
    y+=22;
  }
  if(!summary.tests.length)text("Für dieses Schuljahr liegen keine Messwerte vor.",margin,y);
  function printHighlights(){
  const highlights=summary.highlights.filter(h=>options.progress!==false && (options.norms || h[1]!=="Normwertentwicklung") && (options.records!==false || !/rekord/i.test(h[1])));
  if(highlights.length){
    const lines=highlights.flatMap(([n,label,v])=>wrap(n+"  ·  "+label+"  ·  "+v,14,685));
    ensure(36+lines.length*22);rect(margin,y-20,694,32+lines.length*22,"#eef5f1");rect(margin,y-20,4,32+lines.length*22,green);
    text("Persönliche Fortschritte",margin+12,y,17,green,600);y+=26;
    for(const line of lines){ensure(22);text(line,margin+12,y,14);y+=22;}
  }
  }
  if(options.full && items.length>4)printHighlights();
  let category;
  for(const [index,item] of items.entries()){
    const {test,rows,d,history}=item;
    const values=[["Start",d.first],["Zuletzt",d.last]];
    if(test.resultKind!=="pass")values.push([options.records!==false && d.lifetime.value===d.best.value?"Jahres- & pers. Bestwert":"Jahresbestwert",d.best]);
    const lines=wrap(test.name,17,495);
    const norm=options.norms && fitLevels.includes(d.last.level)?d.last.level:null;
    const trend=options.progress===false?"":pupilTrendText(test,d);
    const trendLines=trend?wrap(trend,14,norm?525:680):[];
    const long=options.long && options.progress!==false && history.length>rows.length && test.resultKind!=="pass";
    const info=long?["Erste Messung ("+prettyDate(history[0].date)+", "+formatTestValue(test,history[0].value)+") bis letzte ("+prettyDate(d.last.date)+", "+formatTestValue(test,d.last.value)+") · "+pupilTrendText(test,pupilDevelopment(test,history,history))]:[];
    if(options.records!==false && test.resultKind!=="pass" && d.lifetime.value!==d.best.value)info.unshift("Persönlicher Bestwert · "+formatTestValue(test,d.lifetime.value)+" · "+prettyDate(d.lifetime.date));
    if(options.long && options.records!==false && test.resultKind!=="pass" && history.length>rows.length){
      const years=[...new Set(history.map(r=>r.year))];
      info.push("Jahresbestwerte · "+years.map(year=>pupilYearText(year)+" "+formatTestValue(test,bestMark(test,history.filter(r=>r.year===year)).value)).join("  /  "));
    }
    const extra=info.flatMap(v=>wrap(v,13,680));
    const chartHeight=rows.length>6?124:57;
    const heroHeight=rows.length>1?267:105;
    const pad=featured?35:spacious?8:0;
    const block=lines.length*22+60+pad+trendLines.length*18+extra.length*18+(norm && !trend?18:0)+(featured?heroHeight:0);
    const needed=block+(options.full? (rows.length>1?chartHeight+43:0)+22+Math.min(5,rows.length)*19+12:0);
    if(!options.full && items.length>=7 && index===Math.ceil(items.length/2) && pages.length===1 && y+(items.length-index)*block>limit){page();category=null;}
    if(y+needed+(category===item.category?0:26)>limit){page();category=null;}
    if(category!==item.category){
      category=item.category;text(category,margin,y,16,green,600);y+=26;
    }
    rule(y-12);
    if(featured)rect(margin,y+20,694,heroHeight+97,"#f4f8f6");
    text(rows.length+" Mess. · "+prettyDate(d.last.date),744,y+10,13,muted,400,"right");
    for(const line of lines){text(line,margin,y+10,17,ink,600);y+=22;}
    values.forEach(([label,row],i)=>{
      const x=featured?margin+18+i*222:margin+i*175;
      text(label,x,y+9,12,muted);
      text(formatTestValue(test,row.value),x,y+(featured?53:31),featured?(label==="Zuletzt"?38:25):label==="Zuletzt"?21:16,label==="Zuletzt"?green:ink,label==="Zuletzt"?600:400);
    });
    if(!options.full && !featured && rows.length>1)chart(test,rows,564,y-4,174,38+pad);
    y+=54+pad;
    if(norm)normBadge(norm,featured?610:620,y);
    for(const line of trendLines){text(line,margin+(featured?18:0),y,featured?18:14,d.delta>0?green:d.delta<0?"#97462e":ink,featured?600:400);y+=18;}
    if(norm && !trend)y+=18;
    if(featured){
      if(rows.length>1){
        chart(test,rows,margin+90,y+25,576,180);
        y+=heroHeight;
      }else y+=35;
    }
    for(const line of extra){text(line,margin,y,13,muted);y+=18;}
    y+=6;
    if(options.full){
      if(rows.length>1){chart(test,rows,190,y+7,545,chartHeight);y+=chartHeight+43;}
      function header(){
        text("Messdatum",margin,y,13,muted);text("Leistung",213,y,13,muted);if(options.norms)text("Norm",315,y,13,muted);
        if(options.progress!==false)text("Entwicklung seit Start",410,y,13,muted);y+=22;
      }
      if(y+52>limit){page();for(const line of lines){text(line,margin,y,16,ink,600);y+=22;}}
      header();
      let pageEnd=Math.floor((limit-y-26)/19)+1;
      for(const [index,row] of rows.entries()){
        if(index===pageEnd){
          page();
          for(const line of lines){text(line,margin,y,16,ink,600);y+=22;}
          header();
          const capacity=Math.floor((limit-y-26)/19)+1;
          const remaining=rows.length-index;
          pageEnd=index+Math.ceil(remaining/Math.ceil(remaining/capacity));
        }
        text(prettyDate(row.date)+(row.time?" · "+row.time:""),margin,y);
        text(formatTestValue(test,row.value),213,y,13);if(options.norms)normBadge(row.level,315,y);
        const change=row===d.first?"Ausgangswert":test.resultKind==="pass"?"—":pupilTrendText(test,pupilDevelopment(test,[d.first,row],[d.first,row]));
        text((options.progress===false?"":change)+(options.records!==false && d.events.has(row)?" · Rekord":""),410,y,13);
        y+=19;
      }
      y+=12;
    }
  }
  if(!options.full || items.length<=4)printHighlights();
  return pages;
}

// Keep the original JPEG path for sheets with characters outside WinAnsi.
async function studentReportBlob(pages){
  const sheets=[];
  for(const canvas of pages){
    if(canvas.commands && !canvas.raster){sheets.push(canvas);continue;}
    const image=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.94));
    if(!image)throw Error("PDF konnte nicht erstellt werden.");
    sheets.push({bytes:new Uint8Array(await image.arrayBuffer()),width:canvas.width,height:canvas.height});
  }
  return studentPDF(sheets);
}
function studentPDF(images){
  const encoder=new TextEncoder(),parts=[],offsets=[0];
  let length=0;
  function put(value){
    const bytes=typeof value==="string"?encoder.encode(value):value;
    parts.push(bytes);length+=bytes.length;
  }
  function object(id,body,bytes){
    offsets[id]=length;put(id+" 0 obj\n"+body);
    if(bytes){put("\nstream\n");put(bytes);put("\nendstream");}
    put("\nendobj\n");
  }
  put("%PDF-1.4\n");
  object(1,"<< /Type /Catalog /Pages 2 0 R >>");
  object(2,"<< /Type /Pages /Count "+images.length+" /Kids ["+images.map((_,i)=>(3+3*i)+" 0 R").join(" ")+"] >>");
  const font=3+3*images.length;
  for(const [i,name] of ["Helvetica","Helvetica-Bold"].entries())object(font+i,"<< /Type /Font /Subtype /Type1 /BaseFont /"+name+" /Encoding /WinAnsiEncoding >>");
  images.forEach(({bytes,width,height,commands},i)=>{
    const page=3+i*3;
    if(commands){
      const content=encoder.encode("q 0.74972 0 0 -0.74968 0 841.89 cm\n"+commands.join("\n")+"\nQ");
      object(page,"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /R "+font+" 0 R /B "+(font+1)+" 0 R >> >> /Contents "+(page+2)+" 0 R >>");
      object(page+1,"null");
      object(page+2,"<< /Length "+content.length+" >>",content);return;
    }
    object(page,"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Sheet "+(page+1)+" 0 R >> >> /Contents "+(page+2)+" 0 R >>");
    object(page+1,"<< /Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /BitsPerComponent 8 /Width "+width+" /Height "+height+" /Filter /DCTDecode /Length "+bytes.length+" >>",bytes);
    const content=encoder.encode("q 595.28 0 0 841.89 0 0 cm /Sheet Do Q");
    object(page+2,"<< /Length "+content.length+" >>",content);
  });
  const start=length;
  put("xref\n0 "+offsets.length+"\n0000000000 65535 f \n");
  for(const offset of offsets.slice(1))put(String(offset).padStart(10,"0")+" 00000 n \n");
  put("trailer\n<< /Size "+offsets.length+" /Root 1 0 R >>\nstartxref\n"+start+"\n%%EOF");
  return new Blob(parts,{type:"application/pdf"});
}
function openStudentReport(id,name,years,year,records,mode){
  closeLocalPopover(false);
  const dialog=$("pupilAnnual"),content=$("pupilAnnualContent"),picker=$("reportYear");
  picker.replaceChildren(...years.map(y=>new Option(pupilYearText(y),y)));picker.value=year;
  $("reportMode").value=mode;
  function refresh(){
    const summary=pupilYearSummary(state,id,Number(picker.value),records);
    const present=$("reportMode").value==="present";
    const options={active:$("reportActive").checked,progress:$("reportProgress").checked,records:$("reportRecords").checked,performances:$("reportTests").checked,attendance:$("reportAttendance").checked,norms:$("reportNorms").checked,long:$("reportLong").checked,full:$("reportMode").value==="full"};
    content.replaceChildren();dialog.scrollTop=0;
    if(!options.attendance && !options.active && !options.progress && !options.performances && !options.records){
      content.append(node("p","Bitte mindestens einen Inhalt wählen."));
      $("pupilAnnualPrint").hidden=$("pupilPDF").hidden=true;return;
    }
    $("pupilAnnualPrint").hidden=$("pupilPDF").hidden=present;
    if(present){
      options.expand=(test,rows,d,history)=>{
        const view=node("dialog",undefined,"pupilLarge"),close=node("button","Zurück zum Jahresgespräch");
        close.onclick=()=>view.close();view.onclose=()=>view.remove();
        view.append(close,node("h2",test.name),node("strong",formatTestValue(test,d.last.value)));
        if(rows.length>1)view.append(pupilSpark(rows,test,options.records && test.resultKind!=="pass"?d.lifetime:null));
        if(options.progress)view.append(node("p",pupilTrendText(test,d)));
        for(const row of rows)view.append(node("p",prettyDate(row.date)+" · "+formatTestValue(test,row.value)+(options.norms && fitLevels.includes(row.level)?" · "+row.level:"")));
        if(options.long && options.records)view.append(pupilAnnualComparison(test,history,null));
        dialog.append(view);view.showModal();
      };
      content.append(node("strong","BiondekSport · "+pupilYearText(summary.year),"annualBrand"),node("h1","Dein sportliches Jahr"),node("h2",[name,summary.classes].filter(Boolean).join(" · ")),pupilDashboard(summary,null,"category","",options));
    }else{
      const pages=studentReportPages(name,summary,options);
      pages.forEach((canvas,i)=>canvas.setAttribute("aria-label","Bericht · Seite "+(i+1)));
      content.append(...pages);
    }
  }
  dialog.onchange=refresh;
  $("pupilAnnualPrint").onclick=()=>window.print();
  const error=node("p");error.setAttribute("role","alert");content.before(error);
  $("pupilPDF").onclick=async()=>{
    error.textContent="";
    try{
      const fileName=["BiondekSport",name, picker.value,$("reportMode").value==="full"?"Ausfuehrlich":"Kompakt"].join("-").replace(/[^a-zA-Z0-9äöüÄÖÜß-]+/g,"-")+".pdf";
      const blob=await studentReportBlob(content.querySelectorAll("canvas"));
      const file=typeof File==="function"?new File([blob],fileName,{type:blob.type}):null;
      if(file && navigator.maxTouchPoints && navigator.canShare?.({files:[file]})){
        try{await navigator.share({files:[file]});return;}catch(e){if(e.name==="AbortError")return;}
      }
      const url=URL.createObjectURL(blob),link=node("a");
      link.href=url;link.download=fileName;document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
    }catch(e){error.textContent="PDF konnte nicht gesichert werden. Bitte Drucken verwenden. "+e.message;}
  };
  $("pupilAnnualClose").onclick=()=>dialog.close();
  dialog.onclose=()=>{error.remove();content.replaceChildren();dialog.onchange=null;};
  refresh();dialog.showModal();
}
