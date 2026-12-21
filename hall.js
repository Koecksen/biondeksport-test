"use strict";
const hallPlanner=(()=>{
  const el=id=>document.getElementById("hall"+id);
  // Vorläufige Modellmaße in Metern; ein gemeinsamer Schulbestand.
  const hoop={diameter:.80,tube:.02,colors:{Rot:"#c84242",Blau:"#2865ab",Hellblau:"#79c8ec"}};
  const hoopShade=(color,light)=>"#"+[1,3,5].map(offset=>{
    const channel=parseInt(color.slice(offset,offset+2),16);
    return Math.max(0,Math.min(255,Math.round(channel*light))).toString(16).padStart(2,"0");
  }).join("");
  const sharedEquipment=hallCatalog.equipment;
  const types={
    ...Object.fromEntries(Object.entries(sharedEquipment).map(([id,e])=>[id,[e.name,...e.dimensions,e.color]])),
    hoop:["Hula-Hoop-Reifen",hoop.diameter,hoop.diameter,hoop.tube,hoop.colors.Rot],
    foldRed:["Faltmatte groß · Rot",.5,1,.30,"#c84242"],
    foldPairs:["Faltmatte groß · Blau/Gelb",.5,1,.30,"#2865ab"],
    foldMulti:["Faltmatte groß · Bunt",.5,1,.30,"#c84242"],
    foldBlue:["Faltmatte lang – Blau",.5,1,.30,"#23375e"],
    foldGold:["Faltmatte lang – Goldgelb",.5,1,.30,"#d9a932"],
    foldMat:["Faltmatte kurz",.5,1,.18,"#23375e"],
    horse:["Pferd",1.62,.85,1.22,"#aa763e"],
    shortHorse:["Kurzes Pferd",.92,.8,1.15,"#bb874b"],
    buckSmall:["Bock klein",.76,.65,.80,"#bc8549"],
    buckLarge:["Bock groß",.98,.85,1.15,"#b68043"],
    beam:["Balken",5,1,1,"#c9a378"],
    highJump:["Hochsprunganlage",4.55,.58,2.5,"#f0c62b"],
    jumpPost:["Hochsprungsteher",.5,.58,2.5,"#b8bab8"],
    bars2:["Barren 2",3.5,1.4,1.4,"#ad7537"],
    bars1:["Barren 1",3.5,1.4,1.4,"#b97c38"],
    rollLong:["Rollmatte lang",.75,.75,2,"#ce9b39"],
    rollShort:["Rollmatte kurz",.75,.75,2,"#ce9b39"],
    trampoline:["Sprungtuch",4.6,2.7,1,"#345574"],
    miniTramp:["Minitramp",1.12,1.12,.48,"#2854a2"],
    hurdle:["Hürde",1,1.10,.60,"#f0db24"],
    miniBars:["Mini Barren",1,.8,.35,"#bd905d"],
    reuther:["Reutherbrett",1.2,.6,.18,"#b65842"],
    cheese:["Käseblock",2,1,.8,"#f6cf16"],
    mat:["Turnmatte",2,1,.08,"#c33e50"],bench:["Langbank",4,.36,.4,"#dbac69"],
    cone:["Hütchen",.25,.25,.35,"#a42d38"],disc:["Markierungsteller flach",.18,.18,.05,"#4386ce"],discLarge:["Markierungsteller groß",.30,.30,.16,"#ce4141"],box:["Sprungkasten",1.5,.85,1.1,"#bd854c"],
    wall:["Sprossenwand",2.2,.25,2.6,"#ae804d"],pad:["Weichboden",3,2,.3,"#096caf"],landing:["Niedersprungmatte",3,2,.12,"#354d78"],
    player:["Teamposition",.7,.7,.7,"#b84853"],arrow:["Laufpfeil",3,.5,.01,"#334d61"],
    zone:["Zone",4,3,.01,"#4386ce"],station:["Station",1,1,.02,"#295e49"]
  };
  const foldCount=kind=>({foldRed:10,foldPairs:10,foldMulti:10,foldBlue:10,foldGold:10,foldMat:6})[kind]??0;
  const isFullBars=kind=>kind==="bars1"||kind==="bars2";
  const isRoll=k=>k==="rollLong"||k==="rollShort";
  const physical=k=>!["zone","arrow","player","station"].includes(k);
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
  const fresh=()=>({id:crypto.randomUUID(),title:"Neuer Aufbau",notes:"",items:[]});
  let plan=fresh(), base=null, selected=null, tool=null, history=[], drag=null, pending=0;
  const multi=new Set();
  let redo=[];
  const options={zones:true,title:true,stations:true,paths:true,teams:true,materials:true,legend:false,labels:false,notes:true,grid:false};
  const optionNames={zones:"Zonen",title:"Plantitel",stations:"Stationen",paths:"Laufwege",teams:"Teampositionen",materials:"Materialliste",legend:"Legende im PDF",labels:"Objekte im Export beschriften",notes:"Aufbauhinweise",grid:"Meterraster"};
  const finite=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
  const stationFields=[["stationDuration","StationDuration",100],["stationRepetitions","StationRepetitions",100],["stationGuidance","StationGuidance",500]];
  function clearStation(item){
    delete item.stationBinding;delete item.stationFixtures;delete item.libraryStation;delete item.group;delete item.stationName;delete item.task;
    for(const [key] of stationFields)delete item[key];
  }
  // Vorlagen und Zwischenablage haben keine eigene Sportstättenkennung.
  const extent=p=>p.preset==="outdoor"||!p.preset?site.size:[48,27];
  function validate(plans){
    if(plans===undefined)return;
    if(!Array.isArray(plans)||new Set(plans.map(p=>p?.id)).size!==plans.length||!plans.every(p=>
      p&&(p.preset!=="outdoor"||p.outdoorView===undefined||(p.outdoorView&&typeof p.outdoorView==="object"&&!Array.isArray(p.outdoorView)&&
        Object.values(p.outdoorView).every(v=>typeof v==="boolean")))&&(p.stationOrder===undefined||(Array.isArray(p.stationOrder)&&p.stationOrder.every(validId)))&&validId(p.id)&&validText(p.title)&&typeof p.notes==="string"&&p.notes.length<=1500&&Array.isArray(p.items)&&
      new Set(p.items.map(i=>i?.id)).size===p.items.length&&p.items.every(i=>i&&validId(i.id)&&Object.hasOwn(types,i.kind)&&
      (i.locked===undefined||typeof i.locked==="boolean")&&(i.stationName===undefined||validText(i.stationName))&&(i.task===undefined||(typeof i.task==="string"&&i.task.length<=500))&&
      stationFields.every(([key,,limit])=>i[key]===undefined||(typeof i[key]==="string"&&i[key].length<=limit))&&
      (i.moveOrder===undefined||(Number.isSafeInteger(i.moveOrder)&&i.moveOrder>=0))&&(i.group===undefined||validId(i.group))&&(i.kind!=="zone"||(finite(i.length,.25,extent(p)[0])&&finite(i.width,.25,extent(p)[1])))&&
      finite(i.x,0,extent(p)[0])&&finite(i.y,0,extent(p)[1])&&finite(i.angle,-360,360)&&finite(i.z,0,8)&&finite(i.end,0,8)&&
      (i.joints===undefined||(isFullBars(i.kind)&&Array.isArray(i.joints)&&i.joints.length===4&&i.joints.every(v=>finite(v,1.2,8))))&&
      (i.padsFolded===undefined||(i.kind==="bars1"&&typeof i.padsFolded==="boolean"))&&
      (i.beigeUp===undefined||(i.kind==="landing"&&typeof i.beigeUp==="boolean"))&&
      (i.barHeight===undefined||(finite(i.barHeight,.2,2.45)&&["highJump","jumpPost"].includes(i.kind)))&&
      (!foldCount(i.kind)||((i.foldPose===undefined||["stack","flat","fan","custom"].includes(i.foldPose))&&(i.opening===undefined||finite(i.opening,15,165))&&(i.curve===undefined||finite(i.curve,-120,120))&&(i.tilts===undefined||(Array.isArray(i.tilts)&&i.tilts.length===foldCount(i.kind)&&i.tilts.every(v=>finite(v,-90,90))))))&&
      (i.boxParts===undefined||(i.kind==="box"&&Array.isArray(i.boxParts)&&i.boxParts.length===8&&i.boxParts.every(p=>typeof p==="boolean")&&i.boxParts.some(Boolean)))&&
      (i.rollPose===undefined||(isRoll(i.kind)&&["standing","lying","flat"].includes(i.rollPose)))&&
      finite(i.height,.01,8)&&typeof i.label==="string"&&i.label.length<=30&&/^#[0-9a-f]{6}$/i.test(i.color))))
      throw Error("Ungültiger Hallenplan.");
    for(const record of plans)hallLibrary.validateReferences(record);
    // Older plans already store absolute positions and endpoint heights.
    for(const p of plans)for(const i of p.items){
      delete i.link;
      if(i.kind==="cone" && [.23,.42].includes(i.height))i.height=types.cone[3];
      if(i.kind==="foldMat" && i.color==="#b98327"){
        i.kind="foldGold";i.color=types.foldGold[4];
        if(i.tilts)i.tilts.push(0,0,0,0);
        const {length,width,height}=foldingPanels(i);Object.assign(i,{length,width,height});
      }
      if(i.kind==="rollShort" && i.rollPose==="flat" && i.length===6)i.length=9;
      if(isRoll(i.kind) && i.rollPose!=="flat"){
        const lying=i.rollPose==="lying", diameter=types[i.kind][2];
        i.width=diameter;i.length=lying?2:diameter;i.height=lying?diameter:2;
      }
      if(i.kind==="cheese" && i.height===.5 && !p.cheeseHeightUpdated)i.height=types.cheese[3];
    }
    for(const p of plans)if(p.items.some(i=>i.kind==="cheese"))p.cheeseHeightUpdated=true;
  }
  function fitEventPlan(p){
    if(p.preset==="event" && !p.arenaBoundary){
      for(const i of p.items){
        i.x=Math.max(0,Math.min(43,i.x-2.5));
        i.y=Math.max(0,Math.min(22,i.y-2.5));
      }
      p.arenaBoundary=true;
    }
    return p;
  }
  function adopt(p){
    multi.clear();plan=fitEventPlan(structuredClone(p||fresh()));base=p?JSON.stringify(p):null;selected=null;tool=null;history=[];redo=[];
    el("TemplateStatus").textContent="";
    el("TemplateStatus").classList.remove("hallTemplateWarning");
    if(!pending)el("Status").textContent=p?"Lokal gespeichert":"";
  }
  let writes=Promise.resolve();
  function save(template){
    plan.updatedAt=new Date().toISOString();
    if(base===null)plan.createdAt??=plan.updatedAt;
    const snapshot=structuredClone(plan),expected=base;
    base=JSON.stringify(snapshot);pending++;el("Status").textContent="Speichert …";
    writes=writes.then(()=>commit(data=>{
      const plans=data.hallPlans??=[],index=plans.findIndex(p=>p.id===snapshot.id);
      if((index<0?null:JSON.stringify(plans[index]))!==expected)throw Error("Der Plan wurde zwischenzeitlich geändert.");
      if(index<0)plans.push(snapshot);else plans[index]=snapshot;
      data.hallPlans=plans;
      if(template)(data.hallTemplates??=[]).push(template);
    })).then(()=>{el("Status").textContent="Lokal gespeichert";},async err=>{
      await refresh();adopt(state.hallPlans?.find(p=>p.id===snapshot.id));el("Status").textContent=err.message;
    }).finally(()=>{pending--;render();});
  }
  function updateMoveOrder(before){
    const originals=new Map(before.items.map(i=>[i.id,i]));
    const next=before.items.reduce((highest,i)=>Math.max(highest,i.moveOrder||0),0)+1;
    for(const i of plan.items){
      if(!physical(i.kind))continue;
      const prev=originals.get(i.id);
      if(!prev||prev.x!==i.x||prev.y!==i.y)i.moveOrder=next;
      else if(prev.moveOrder!==undefined)i.moveOrder=prev.moveOrder;
      else delete i.moveOrder;
    }
  }
  function change(fn,template){redo=[];history.push(structuredClone(plan));if(history.length>40)history.shift();fn();updateMoveOrder(history.at(-1));save(template);render();}
  const item=()=>plan.items.find(i=>i.id===selected);
  const svgText=(x,y,s,size=16)=>'<text x="'+x+'" y="'+y+'" font-family="Arial,sans-serif" font-size="'+size+'" fill="#173c30">'+escape(s)+'</text>';
  const site=hallCatalog.outdoor;
  const L=()=>plan.preset==="outdoor"?site.size[0]:plan.preset==="school"?24.6:plan.preset==="small"?20:plan.preset==="event"?43:40,W=()=>plan.preset==="outdoor"?site.size[1]:plan.preset==="school"?14:plan.preset==="small"?10:plan.preset==="event"?22:20;
  const areaKeys=["main","small","beach","track"];
  const allAreas={main:true,small:true,beach:true,track:true,football:true,handball:true};
  const areaRects={
    main:site.main,small:site.smallSurface,
    beach:site.sand,track:site.track.rect
  };
  // Only the projection changes. Coordinates always refer to the full site.
  const outdoorFrames=new WeakMap();
  function outdoorFrame(){
    const settings=plan.outdoorView??allAreas;
    if(outdoorFrames.has(settings))return outdoorFrames.get(settings);
    const visible={...allAreas,...settings};
    if(!areaKeys.some(k=>visible[k]))Object.assign(visible,allAreas);
    const full=areaKeys.every(k=>visible[k]);
    const keys=areaKeys.filter(k=>visible[k]);
    const boxes=keys.map(k=>areaRects[k]);
    // Each active surface contributes its own apron. Inactive courts never enter the backdrop.
    const surrounds=full?[[0,0,...site.size]]:keys.map(key=>{
      const [x,y,w,h]=areaRects[key],[l,t,r,b]=site.margins[key];
      return [x-l,y-t,w+l+r,h+t+b];
    });
    if(!full&&visible.track){
      const [x,y]=site.stairs[1];
      if(visible.main)surrounds.push([x,site.main[1]+site.main[3],site.size[0]-x,y-site.main[1]-site.main[3]]);
    }
    if(!full&&visible.beach){
      if(visible.main)surrounds.push([site.sand[0],47,site.sand[2],2]);
      surrounds.push([54,49,6,6]);
    }
    const buildings=visible.main?site.buildings.map(([x,y,w,h,z])=>{
      // End the model at the last adjacent facade bay, with a closed end wall.
      const depth=w<h&&!full&&!visible.track?site.main[1]+site.main[3]+3:h;
      return [x,y,w,depth,z];
    }):[];
    const trees=site.trees.filter(([x,y])=>surrounds.some(([a,b,w,h])=>
      x>=a&&x<=a+w&&y>=b&&y<=b+h));
    const bounds=surrounds.concat(trees.map(([x,y,r])=>[x-r,y-r,2*r,2*r]));
    const left=Math.min(...bounds.map(b=>b[0])),right=Math.max(...bounds.map(b=>b[0]+b[2]));
    const top=Math.min(...bounds.map(b=>b[1])),bottom=Math.max(...bounds.map(b=>b[1]+b[3]));
    const w=right-left,h=bottom-top;
    const frame={visible,full,boxes,surrounds,trees,buildings,x:(left+right)/2,y:(top+bottom)/2,
      scale:Math.min(960/w,488/h)};
    // Fit whole crowns, roofs and fences in each oblique direction, including stepped outlines.
    for(const sign of [1,-1]){
      const points=[];
      function include(x,y,z=0,r=0){
        const u=sign*(.82*x-.57*y),v=sign*(.30*x+.43*y)-.85*z;
        points.push([u-r,v-r],[u+r,v+r]);
      }
      for(const [x,y,l,t] of surrounds){
        for(const a of [x,x+l])for(const b of [y,y+t])include(a,b);
      }
      for(const [x,y,r] of trees)include(x,y,site.dimensions.treeHeight,r);
      for(const [x,y,l,t,z] of buildings){
        for(const a of [x,x+l])for(const b of [y,y+t])include(a,b,z);
      }
      for(const [x,y,u,v,areas] of site.fences)if(areas.some(k=>visible[k])){
        include(x,y,site.dimensions.fenceHeight);
        include(u,v,site.dimensions.fenceHeight);
      }
      const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
      const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
      frame[sign]={x:(x0+x1)/2,y:(y0+y1)/2,scale:Math.min(960/(x1-x0),480/(y1-y0))};
    }
    outdoorFrames.set(settings,frame);
    return frame;
  }
  const outdoors=()=>plan.preset==="outdoor";
  const center=()=>outdoors()?outdoorFrame():{x:L()/2,y:W()/2};
  const scale=()=>outdoors()?outdoorFrame().scale:460/W();
  const planDirection=()=>plan.preset==="small"?-1:1;
  function inView(o){
    if(!outdoors())return true;
    const {full,boxes}=outdoorFrame();
    return full||boxes.some(([x,y,w,h])=>o.x>=x&&o.x<=x+w&&o.y>=y&&o.y<=y+h);
  }
  function insertionCenter(){
    const origin=center();
    if(inView(origin))return origin;
    const [x,y,w,h]=outdoorFrame().boxes[0];
    return {x:x+w/2,y:y+h/2};
  }
  function camera(x,y,z,mode){
    if(mode==="top"){
      const origin=center(),s=planDirection()*scale();
      return [510+(x-origin.x)*s,270+(y-origin.y)*s];
    }
    if(outdoors()){
      const sign=mode==="back"?-1:1,view=outdoorFrame()[sign];
      return [510+view.scale*(sign*(.82*x-.57*y)-view.x),
              270+view.scale*(sign*(.30*x+.43*y)-.85*z-view.y)];
    }
    if(plan.preset==="event"){if(mode==="back"){x=L()-x;y=W()-y;}return [305+13*x-9*y,110+3.3*x+5.6*y-13*z];}
    if(plan.preset==="small"){if(mode==="back"){x=L()-x;y=W()-y;}return [290+32*x-22*y,135+7*x+13*y-23*z];}
    if(plan.preset==="school"){if(mode==="back"){x=L()-x;y=W()-y;}return [340+24*x-19*y,112+6*x+12*y-21*z];}
    if(mode==="back"){x=40-x;y=20-y;}
    return [310+16*x-13*y,40+4.6*x+9*y-18*z];
  }
  const polygon=(points,fill,stroke="#524e3e",width=1)=>'<polygon points="'+points.map(p=>p.join(",")).join(" ")+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'" stroke-linejoin="round"/>';
  const line=(a,b,color,width)=>'<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke="'+color+'" stroke-width="'+width+'"/>';
  function timberRung(a,b){
    return line(a,b,"#926d45",2.5)+line([a[0],a[1]-.55],[b[0],b[1]-.55],"#e4c191",1.2);
  }
  function westWallRungs(height,point){
    let svg="";
    for(let row=0;row<18;row++){
      if(row===2||row===3)continue;
      const z=height-.09-row*(height-.24)/17;
      const recess=(row===1||row===5) ? .045 : 0;
      svg+=timberRung(point(0,z,recess),point(1,z,recess));
    }
    return svg;
  }
  function foldingPanels(item){
    const pose=item.foldPose??"stack",panels=[];
    let x=0,y=0,z=0;
    const count=foldCount(item.kind);
    for(let j=0;j<count;j++){
      const fan=pose==="fan";
      const yaw=fan?((j%2?1:-1)*(90-(item.opening??70)/2)+(j/(count-1)-.5)*(item.curve??0))*Math.PI/180:0;
      const pitch=pose==="custom"?(item.tilts?.[j]??0)*Math.PI/180:0;
      if(pose==="stack"){x=0;z=j*.03;}
      const dx=.5*Math.cos(pitch)*Math.cos(yaw),dy=.5*Math.cos(pitch)*Math.sin(yaw),dz=.5*Math.sin(pitch);
      const across=fan?[0,0,1]:[0,1,0];
      const normal=fan?[-Math.sin(yaw)*.03,Math.cos(yaw)*.03,0]:[-Math.sin(pitch)*.03,0,Math.cos(pitch)*.03];
      const face=[[0,0],[1,0],[1,1],[0,1]].map(([u,v])=>[x+dx*u+across[0]*v,y+dy*u+across[1]*v,z+dz*u+across[2]*v]);
      panels.push([...face,...face.map(p=>p.map((val,k)=>val+normal[k]))]);
      x+=dx;y+=dy;z+=dz;
    }
    const points=panels.flat(),min=[0,1,2].map(k=>Math.min(...points.map(p=>p[k]))),max=[0,1,2].map(k=>Math.max(...points.map(p=>p[k])));
    const origin=[(min[0]+max[0])/2,(min[1]+max[1])/2,min[2]];
    return {panels:panels.map(panel=>panel.map(p=>p.map((v,k)=>v-origin[k]))),length:max[0]-min[0],width:max[1]-min[1],height:max[2]-min[2]};
  }
  function model(i,mode,edit,jumpPart=null,parts=null){
    const l=i.length??types[i.kind][1],w=i.width??types[i.kind][2],a=i.angle*Math.PI/180,co=Math.cos(a),si=Math.sin(a);
    const pt=(x,y,z)=>camera(i.x+x*co-y*si,i.y+x*si+y*co,z+i.z+(i.end-i.z)*(x/l+.5),mode);
    const plate=(x,y,len,wid,bottom,top,fill,slope=0)=>{
      const corners=[[x-len/2,y-wid/2],[x+len/2,y-wid/2],[x+len/2,y+wid/2],[x-len/2,y+wid/2]];
      const up=corners.map(([u,v])=>pt(u,v,top+(u-x)*slope)),down=corners.map(([u,v])=>pt(u,v,bottom+(u-x)*slope));
      let s="";
      if(mode!=="top")for(let j=0;j<4;j++){const k=(j+1)%4;if(up[j][0]>up[k][0])s+=polygon([up[j],up[k],down[k],down[j]],fill)+polygon([up[j],up[k],down[k],down[j]],"rgba(42,40,37,.14)","none");}
      if(mode==="architecture")return s+polygon(up,fill,"#766e60",.65)+polygon(up,"rgba(255,243,216,.12)","none");
      return s+polygon(up,fill,"#595347",.9);
    };
    let s="";const h=i.height,c=i.color;
    if(sharedEquipment[i.kind]){
      const oval=(x,y,z,rx,ry,rz,fill)=>polygon(Array.from({length:28},(_,j)=>{
        const a=j*Math.PI/14;return pt(x+rx*Math.cos(a),y+ry*Math.sin(a),z+rz*Math.sin(a));
      }),fill,"#504d44",.55);
      const rod=(x,y,z,X,Y,Z,color,width)=>line(pt(x,y,z),pt(X,Y,Z),color,width);
      if(i.kind==="agilityLadder"){
        for(const y of [-1,1])s+=plate(0,y*w*.47,l,.025,0,.008,"#343637");
        for(let x=-l/2+.2;x<l/2;x+=.4)s+=plate(x,0,.035,w,.008,h,c);
      }else if(i.kind==="stepper"){
        for(const x of [-l*.34,l*.34]){
          for(let z=0;z<h-.11;z+=.05)s+=plate(x,0,.18,w*.94,z,z+.045,"#d5b73c");
          s+=plate(x,0,.19,w,h-.10,h-.045,"#838590");
        }
        s+=plate(0,0,l,w,h-.05,h,c);
        for(let x=-l*.32;x<l*.34;x+=.035)s+=rod(x,-w*.35,h,x,w*.35,h,"#77698c",.5);
      }else if(i.kind.startsWith("pedalo")){
        const classic=i.kind==="pedaloClassic";
        for(const x of classic?[-l*.24,l*.24]:[0])for(const y of [-1,0,1]){
          const dy=y*w*.43;
          s+=oval(x,dy,h/2,h/2,mode==="top"?.018:0,h/2,"#343438");
          s+=oval(x,dy+.003,h/2,h*.41,mode==="top"?.012:0,h*.41,c);
        }
        for(const y of [-1,1])s+=plate(0,y*w*.22,classic?l*.9:l*.45,w*.35,h*.48,h*.57,classic?"#363738":"#c89e65");
      }else if(i.kind.startsWith("ball")){
        const mid=pt(0,0,h/2),edge=pt(l/2,0,h/2),r=Math.hypot(edge[0]-mid[0],edge[1]-mid[1]);
        const ry=r*w/l;
        s+='<ellipse cx="'+mid[0]+'" cy="'+mid[1]+'" rx="'+r+'" ry="'+ry+'" fill="'+c+'" stroke="#514e48" stroke-width=".6"/>';
        const ink=i.kind==="ballBasket"?"#4a372d":"#efece4";
        if(!["ballPlay","ballMed15","ballMed2","ballMed3"].includes(i.kind))for(const sign of [-1,1]){
          s+='<path d="M '+(mid[0]-r*.78)+' '+(mid[1]+sign*ry*.58)+' Q '+mid[0]+' '+(mid[1]-sign*ry*.25)+' '+(mid[0]+r*.78)+' '+(mid[1]+sign*ry*.58)+'" fill="none" stroke="'+ink+'" stroke-width=".8"/>';
        }
      }else if(i.kind.startsWith("floorGoal")){
        for(const x of [-l/2,l/2])s+=rod(x,-w/2,0,x,-w/2,h,c,3)+rod(x,-w/2,h,x,w/2,.03,c,2);
        for(let x=-l/2;x<=l/2;x+=.075)s+=rod(x,-w/2,h,x,w/2,.03,"#d5d4cb",.7);
        for(let t=0;t<=1;t+=.1)s+=rod(-l/2,(t-.5)*w,h*(1-t),l/2,(t-.5)*w,h*(1-t),"#d5d4cb",.7);
        s+=rod(-l/2,-w/2,h,l/2,-w/2,h,c,i.kind==="floorGoalLarge"?4:2.5);
      }else if(i.kind==="roundnet"){
        for(let j=0;j<20;j++){const a=j*Math.PI/10,x=l*.48*Math.cos(a),y=w*.48*Math.sin(a);
          s+=rod(x,y,h,x,-y,h,"#484a45",.6)+rod(x,y,h,-x,y,h,"#484a45",.6);
          s+=rod(x,y,h,l*.48*Math.cos(a+Math.PI/10),w*.48*Math.sin(a+Math.PI/10),h,j%4?c:"#303235",2);
          if(j%4===0)s+=rod(x,y,0,x,y,h,"#393a39",2.5);
        }
      }else if(i.kind.startsWith("mount")){
        for(const y of [-w*.45,w*.45]){
          s+=rod(-l/2,y,0,-l/2,y,h,c,2)+rod(-l/2,y,0,l/2,y,h*.82,c,2)+rod(-l/2,y,h,l/2,y,h*.82,c,2);
          if(i.kind==="mountBlue")s+=rod(l*.25,y,h*.88,l*.37,y,h*1.1,c,2);
        }
        s+=rod(l/2,-w*.45,h*.82,l/2,w*.45,h*.82,c,2);
        if(i.kind!=="mountBar")s+=plate(-l*.08,0,l*.72,w,h*.75,h*.81,"#bc9668");
      }else if(i.kind==="balanceBoard"){
        s+=plate(0,0,l*.16,w*1.13,0,h*.80,"#343638")+plate(0,0,l,w,h*.80,h,"#be976c");
        s+=plate(0,0,l*.98,w*.97,h,h+.001,c);
        for(let x=-l*.4;x<l*.32;x+=l*.18)s+=rod(x,-w*.36,h+.002,x+l*.1,w*.36,h+.002,"#2b292a",1.5);
      }else if(i.kind==="plasticRod"&&["slalom","hurdle"].includes(i.arrangement)){
        const hurdle=i.arrangement==="hurdle",bar=i.crossHeight??.6;
        const yellow=c.toLowerCase()===sharedEquipment.plasticRod.colors.Gelb;
        const poleColor=yellow?"#986b08":c;
        for(const x of hurdle?[-.55,.55]:[0]){
          s+=oval(x,0,.06,.115,.115,0,"#343637");
          if(yellow&&mode==="top"){
            // The vertical shaft projects to a single point in the top view.
            const [cx,cy]=pt(x,0,1.2);
            s+='<circle cx="'+cx+'" cy="'+cy+'" r="1" fill="'+poleColor+'"/>';
          }else s+=rod(x,0,.06,x,0,1.2,poleColor,2);
          if(hurdle)s+=plate(x,0,.05,.05,bar-.02,bar+.02,"#dfb724");
        }
        if(hurdle)s+=rod(-.6,.02,bar,.6,.02,bar,poleColor,2);
      }else if(i.kind.startsWith("club")&&i.arrangement==="standing"){
        s+=oval(0,0,.02,w/2,w/2,0,c)+rod(0,0,.02,0,0,h,c,2)+oval(0,0,h,w*.3,w*.3,0,c);
        if(mode!=="top")s+=oval(0,0,h*.27,w/2,0,h*.26,c);
      }else if(i.kind==="rodBase")s+=oval(0,0,h,l/2,w/2,0,c)+oval(0,0,h,.02,.02,0,"#171818");
      else if(i.kind.startsWith("club")){
        s+=rod(-l*.4,0,h/2,l*.45,0,h/2,c,1.8)+oval(-l*.21,0,h/2,l*.27,w/2,0,c)+oval(l*.44,0,h/2,w*.32,w*.32,0,c);
      }else{
        s+=plate(0,0,l,w,0,h,c);
        if(i.kind.startsWith("fitnessMat")||i.kind==="carpetTile")for(let x=-l*.46;x<l*.48;x+=.055)s+=rod(x,-w*.46,h,x,w*.46,h,"rgba(50,58,51,.18)",.45);
      }
    }else if(i.kind==="zone"){
      s='<g fill-opacity=".32">'+polygon([pt(-l/2,-w/2,0),pt(l/2,-w/2,0),pt(l/2,w/2,0),pt(-l/2,w/2,0)],c,c,2)+'</g>';
      if(i.label)s+=svgText(...pt(-l*.45,-w*.32,0),i.label,14);
    }else if(i.kind==="bench" && (i.schoolDevice||plan.preset==="school")){
      s+=plate(0,0,2*(.40*l+.09/2),.10,.012,.055,"#a36c37");
      for(const x of [-.40*l,.40*l]){
        for(const side of [-1,1]){
          const face=[[.50,.05],[.48,.26],[.32,.91],[.17,.91],[.32,.22],[.15,.18],[.15,.05]];
          s+=polygon(face.map(([y,z])=>pt(x,side*y*w,z*h)),"#929598","#626569",.55);
          s+=plate(x,side*w*.38,.09,w*.23,0,.018,"#e1d9b1");
        }
        s+=plate(x,0,.055,w*.83,.043,.071,"#82868a");
      }
      s+=plate(0,0,l,w*.81,h-.037,h,c);
      for(const x of [-.40*l,.40*l])for(const y of [-.23*w,.23*w]){
        s+=polygon(Array.from({length:8},(_,k)=>pt(x+.008*Math.cos(k*Math.PI/4),y+.008*Math.sin(k*Math.PI/4),h+.001)),"#50463b","none");
      }
    }else if(i.kind==="bench"){
      for(const x of [-l*.35,l*.35])s+=plate(x,0,.18,w*1.5,0,h*.87,"#596f67");
      s+=plate(0,0,l*.76,.09,h*.28,h*.42,"#ad8156");
      s+=plate(0,0,l,w,h*.87,h,c);
      for(const y of [-w*.44,w*.44])s+=line(pt(-l*.49,y,h),pt(l*.49,y,h),"#e6c59a",.8);
    }else if(i.kind==="wall"){
      for(const x of [-l/2,l/2])s+=plate(x,0,.12,w,0,h,c);
      for(let j=1;j<=9;j++)s+=plate(0,0,l,.09,h*j/10,h*j/10+.05,c);
    }else if(isFullBars(i.kind)){
      const span=l*.61,railY=.245,fixedPad=i.kind==="bars2";
      function emit(x,y,length,width,bottom,top,slope=0){
        if(!parts)return;
        const tilt=(i.end-i.z)/l;
        const z=i.z+(x/l+.5)*(i.end-i.z)+bottom;
        const rise=(slope+tilt)*length/2;
        const bounds={kind:i.kind,x:i.x+x*co-y*si,y:i.y+x*si+y*co,angle:i.angle,
          length,width,z:z-rise,end:z+rise,height:top-bottom};
        parts.push({item:i,anchor:bounds,bounds,part:parts.length,svg:'<g data-item="'+i.id+'">'+s+'</g>'});
        s="";
      }
      for(const x of [-span/2,span/2])s+=plate(x,0,.16,w,0,.065,fixedPad?"#96948b":"#bb2026");
      if(fixedPad){
        for(const y of [-railY,railY])s+=plate(0,y,span,.09,.018,.085,"#8b8a82");
        s+=plate(0,0,span-.16,2*railY-.09,.035,.083,"#92936e");
      }else{
        const padLength=span-.16, hinge=w/4, thickness=.07, base=.035;
        s+=plate(0,0,padLength,2*hinge,base,base+thickness,"#344c69");
        for(const side of [-1,1]){
          const center=side*hinge*(i.padsFolded ? .5 : 1.5);
          const bottom=base+(i.padsFolded?thickness:0);
          s+=plate(0,center,padLength,hinge,bottom,bottom+thickness,"#395477");
          const seam=side*(hinge+(i.padsFolded ? -.012 : .012));
          s+=line(pt(-padLength/2,seam,bottom+thickness),pt(padLength/2,seam,bottom+thickness),"#667d95",.55);
        }
      }
      emit(0,0,span+.16,w,0,fixedPad?.085:i.padsFolded?.175:.105);
      // Render the more distant pair of uprights and its rail first.
      const sides=[-railY,railY].sort((a,b)=>pt(0,a,0)[1]-pt(0,b,0)[1]);
      const joints=i.joints??Array(4).fill(Math.max(1.2,h));
      for(const y of sides){
        const k=y<0?0:2;
        const slope=(joints[k+1]-joints[k])/span,mid=(joints[k]+joints[k+1])/2;
        for(const x of [-span/2,span/2]){
          const joint=joints[k+(x>0?1:0)];
          s+=plate(x,y,.13,.13,.065,.17,fixedPad?"#848078":"#b92329");
          s+=plate(x,y,.055,.055,.17,.92,fixedPad?"#787671":"#bd252a");
          s+=plate(x,y,.072,.072,.91,.98,"#737a7d");
          s+=plate(x,y,.041,.041,.98,joint-.05,"#c9cacc");
          emit(x,y,.13,.13,.065,joint-.05);
        }
        s+=plate(0,y,l,.04,mid-.05,mid,c,slope);
        s+=line(pt(-l/2,y,mid-l*slope/2),pt(l/2,y,mid+l*slope/2),"#e6b878",.65);
        emit(0,y,l,.04,mid-.05,mid,slope);
      }
    }else if(isRoll(i.kind)){
      const pose=i.rollPose||"standing";
      if(pose==="flat")s+=plate(0,0,l,w,0,h,c);
      else{
        const r=w/2,standing=pose==="standing",faces=[];
        const point=(angle,end,radius=r)=>standing
          ? [radius*Math.cos(angle),radius*Math.sin(angle),end]
          : [end-1,radius*Math.cos(angle),r+radius*Math.sin(angle)];
        const project=p=>pt(...p);
        function face(points,fill,stroke=fill){
          const depth=points.reduce((sum,[x,y,z])=>sum+(mode==="top"?z:pt(x,y,0)[1]+z*4),0)/points.length;
          faces.push({depth,svg:polygon(points.map(project),fill,stroke,.35)});
        }
        const angles=Array.from({length:48},(_,k)=>2*Math.PI*k/48);
        for(let j=0;j<angles.length;j++){
          const a=angles[j],b=angles[(j+1)%48];
          for(const [start,end,color] of [[0,.84,c],[.84,.856,"#c93629"],[.856,2,c]])
            face([point(a,start),point(b,start),point(b,end),point(a,end)],color);
          const skin=faces.at(-1);
          const shade=.12*(1+Math.cos(a-.7));
          skin.svg+=polygon([point(a,0),point(b,0),point(b,2),point(a,2)].map(project),"rgba(75,39,10,"+shade+")","none");
          if(j===8){
            skin.svg+=line(project(point(a,.12)),project(point(a,1.98)),"#ad792d",.65);
            skin.svg+=line(project(point(a,.85)),project(point(a+.05,.61)),"#b63222",1.25);
          }
        }
        for(const end of [0,2]){
          face(angles.map(a=>point(a,end)),"#e1b554","#ac8132");
          const cap=faces.at(-1);
          for(let j=1;j<=100;j++){
            const coil=k=>project(point(k*.34,end,r*(.08+.90*k/100)));
            cap.svg+=line(coil(j-1),coil(j),"#b18331",.62);
            if(j>78)cap.svg+=line(project(point((j-1)*.34,end,r*(.09+.90*(j-1)/100))),project(point(j*.34,end,r*(.09+.90*j/100))),"#efd088",.45);
          }
        }
        s+=faces.sort((a,b)=>a.depth-b.depth).map(f=>f.svg).join("");
      }
    }else if(foldCount(i.kind)){
      const {panels}=foldingPanels(i),faces=[];
      for(const [index,panel] of panels.entries()){
        const panelColor=i.kind==="foldPairs"?["#2865ab","#2865ab","#efc52c","#efc52c"][index%4]:
          i.kind==="foldMulti"?["#c84242","#219d98","#2865ab","#efc52c"][index%4]:c;
        const shade=(target,fraction)=>"#"+[1,3,5].map(k=>Math.round(parseInt(panelColor.slice(k,k+2),16)*(1-fraction)+target*fraction).toString(16).padStart(2,"0")).join("");
        const surfaceColor=index%2?shade(255,.09):panelColor;
        const seam=shade(255,.46);
        for(const indices of [[0,1,2,3],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]]){
          const vertices=indices.map(k=>panel[k]);
          const depth=vertices.reduce((sum,[x,y,z])=>sum+(mode==="top"?z:pt(x,y,0)[1]+z*9),0);
          const broad=indices[0]===4||indices[2]===2;
          faces.push({depth,svg:polygon(vertices.map(p=>pt(...p)),broad?surfaceColor:shade(0,.24),seam,broad?.85:.45)});
        }
      }
      s+=faces.sort((a,b)=>a.depth-b.depth).map(face=>face.svg).join("");
      if(mode==="top" && (i.foldPose??"stack")==="stack"){
        const [x,y]=pt(0,0,h);
        s+='<text x="'+x+'" y="'+y+'" text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-size="8" fill="white" stroke="#28303d" stroke-width="1.6" paint-order="stroke">'+panels.length+'</text>';
      }
    }else if(["horse","shortHorse","buckSmall","buckLarge"].includes(i.kind)){
      const horse=i.kind==="horse"||i.kind==="shortHorse",short=i.kind==="shortHorse";
      const bodyL=horse?(short?.82:1.62):.57;
      const top=h*(horse?.89:1),bottom=top-h*.23;
      for(const sx of [-1,1])for(const sy of [-1,1]){
        const foot=[sx*(l/2-.04),sy*(w/2-.04)];
        const end=pt(sx*bodyL*.32,sy*.12,bottom+.035);
        s+=line(pt(...foot,.045),end,horse?(short?"#613e29":"#ba8646"):"#bd2332",3.6);
        if(!horse){
          const toe=pt(...foot,.045);
          const sleeve=toe.map((v,k)=>v+.11*(end[k]-v));
          s+=line(toe,sleeve,"#b5b9b8",2.5);
        }
        s+=plate(...foot,.072,.074,0,.055,short?"#302b29":"#d2c6aa");
      }
      const rim=(length,width,z)=>{
        const pts=[];
        for(const [sx,sy,offset] of [[1,1,0],[-1,1,90],[-1,-1,180],[1,-1,270]]){
          for(let k=0;k<=3;k++){
            const t=(offset+30*k)*Math.PI/180;
            pts.push(pt(sx*(length/2-.055)+.055*Math.cos(t),sy*(width/2-.055)+.055*Math.sin(t),z));
          }
        }
        return pts;
      };
      const rings=[rim(bodyL-.045,.30,bottom),rim(bodyL,.35,top-.038*h),rim(bodyL-.035,.32,top)];
      for(let level=1;level<rings.length;level++){
        const up=rings[level],down=rings[level-1];
        for(let j=0;j<up.length;j++){const k=(j+1)%up.length;if(up[j][0]>up[k][0])s+=polygon([up[j],up[k],down[k],down[j]],c,"#946539",.25);}
      }
      s+=polygon(rings[2],c,"#976939",.5);
      if(horse)for(const x of [-.21,.21]){
        const arch=t=>pt(x,.126*Math.cos(t),top+(h-top)*Math.sin(t));
        for(let k=1;k<=12;k++)s+=line(arch((k-1)*Math.PI/12),arch(k*Math.PI/12),short?"#ecdfb6":"#d0aa67",2.1);
      }
    }else if(i.kind==="beam"){
      for(const x of [-1.52,1.52]){
        s+=plate(x,0,.12,w,0,.055,"#777777");
        s+=plate(x,0,.09,.09,.055,h-.16,"#a2a4a0");
        s+=plate(x,0,.28,.10,h-.19,h-.16,"#626766");
      }
      s+=plate(0,0,l,.10,h-.16,h,c);
    }else if(i.kind==="highJump"||i.kind==="jumpPost"){
      const whole=i.kind==="highJump",y=0,bar=i.barHeight??1.10;
      const support=whole?bar-.03:bar;
      for(const x of (jumpPart===null?(whole?[-2.025,2.025]:[0]):jumpPart==="bar"?[]:[jumpPart])){
        s+=plate(x,y,.50,.065,0,.052,"#af2a28");
        s+=plate(x,y+.13,.065,.32,0,.052,"#b7302b");
        s+=plate(x,y,.055,.055,.052,h,"#b8bab8");
        s+=plate(x,y,.073,.071,support-.045,support,"#777d7e");
        const dir=x>0?-1:1;
        s+=plate(x+dir*.048,y,.10,.052,support-.008,support,"#787c7a");
      }
      if(whole&&(jumpPart===null||jumpPart==="bar")){
        s+=plate(0,y,4,.03,support,bar,"#ffda00");
        s+=line(pt(-2,y,bar),pt(2,y,bar),"#ffda00",.7);
      }
    }else if(i.kind==="miniTramp"){
      const deck=(x,y)=>pt(x*l,y*w,h*(.84+.32*x));
      for(const x of [-.39,.39]){
        const foot=y=>pt(x*l,y*w,.035);
        s+=line(deck(x,-.4),foot(-.34),"#89979c",2.4)+line(foot(-.34),foot(.34),"#89979c",2.4)+line(foot(.34),deck(x,.4),"#89979c",2.4);
      }
      s+=polygon([[-.45,-.5],[.45,-.5],[.5,-.45],[.5,.45],[.45,.5],[-.45,.5],[-.5,.45],[-.5,-.45]].map(([x,y])=>deck(x,y)),c,"#253d69",1);
      const edge=.275;
      s+=polygon([deck(-edge,-edge),deck(edge,-edge),deck(edge,edge),deck(-edge,edge)],"#f4f1e6","#b4b5ac",.8);
      for(let n=-5;n<=5;n++){
        const t=n*edge/6,ink=n===0?"#bc4842":"#cfcfc6",weight=n===0?1:.35;
        s+=line(deck(t,-edge),deck(t,edge),ink,weight)+line(deck(-edge,t),deck(edge,t),ink,weight);
      }
      for(const side of [-1,1])for(const offset of [-.17,0,.17]){
        s+=line(deck(side*(edge+.012),offset-.031),deck(side*(edge+.012),offset+.031),"#d8dbd4",.7);
        s+=line(deck(offset-.031,side*(edge+.012)),deck(offset+.031,side*(edge+.012)),"#d8dbd4",.7);
      }
    }else if(i.kind==="trampoline"){
      const pad=.32,bedL=l-2*pad,bedW=w-2*pad;
      const tube=(a,b)=>line(pt(...a),pt(...b),"#868881",2.3);
      for(const sign of [-1,1]){
        const x=sign*l*.29;
        s+=tube([x,-w*.4,.023],[x,w*.4,.023]);
        for(const y of [-1,1]){
          s+=tube([x,y*w*.4,.023],[x,y*w*.48,h-.06]);
          s+=tube([x,y*w*.4,.05],[sign*l*.47,y*w*.47,h-.06]);
        }
      }
      const surface=(x,y)=>pt(x,y,h-.024);
      s+=polygon([surface(-bedL/2,-bedW/2),surface(bedL/2,-bedW/2),surface(bedL/2,bedW/2),surface(-bedL/2,bedW/2)],"#cabea4","none");
      for(let j=1;j<84;j++){
        const x=bedL*(j/84-.5);
        s+=line(surface(x,-bedW/2),surface(x,bedW/2),"#f2e7cd",.54);
      }
      for(let j=1;j<44;j++){
        const y=bedW*(j/44-.5);
        s+=line(surface(-bedL/2,y),surface(bedL/2,y),"#f2e7cd",.54);
      }
      s+=line(surface(-.24,0),surface(.24,0),"#ae4641",1)+line(surface(0,-.24),surface(0,.24),"#ae4641",1);
      for(const sign of [-1,1]){
        s+=plate(sign*(l-pad)/2,0,pad,w,h-.06,h,c);
        s+=plate(0,sign*(w-pad)/2,bedL,pad,h-.06,h,c);
      }
    }else if(i.kind==="hurdle"){
      const low=h<1,hingeY=(low?-1:1)*(w/2-.025),toeY=-hingeY;
      const tube=(a,b,color,weight)=>line(pt(...a),pt(...b),color,weight);
      for(const x of [-l/2+.015,l/2-.015]){
        s+=tube([x,hingeY,.025],[x,toeY,.025],"#909ca1",2.2);
        s+=tube([x,hingeY,.025],[x,hingeY,h-.025],"#a9b6bc",2.2);
        const [cx,cy]=pt(x,hingeY,.027);
        s+='<circle cx="'+cx+'" cy="'+cy+'" r="2.1" fill="#303438"/>';
      }
      for(const [y,z] of [[toeY,.025],[hingeY,h-.025]]){
        s+=tube([-l/2+.015,y,z],[l/2-.015,y,z],"#bdc4c5",2.4);
        for(let j=0;j<5;j++){
          const start=l*(-.46+.184*j);
          s+=tube([start,y,z],[start+.184*l,y,z],j%2?c:"#828d92",4);
        }
      }
    }else if(i.kind==="miniBars"){
      const metal="#73664f",pad="#322f2a",radius=.022;
      for(const x of [-.39*l,.39*l]){
        for(const y of [-.45*w,.45*w])s+=plate(x,y,.052,.075,0,.008,pad);
        s+=plate(x,0,.05,w,.008,.038,metal);
      }
      const rails=[-.205,.205].sort((a,b)=>pt(0,a,0)[1]-pt(0,b,0)[1]);
      for(const y of rails){
        for(const x of [-.39*l,.39*l]){
          s+=plate(x,y,.032,.032,.038,h-.034,metal);
          if(y>0)s+=plate(x,y+.04,.039,.045,.034,.061,pad);
        }
        const ring=x=>Array.from({length:16},(_,j)=>pt(x,y+radius*Math.cos(j*Math.PI/8),h-radius+radius*Math.sin(j*Math.PI/8)));
        const a=ring(-l/2),b=ring(l/2);
        for(let j=0;j<16;j++){
          const k=(j+1)%16;
          const face=[a[j],a[k],b[k],b[j]];
          const area=face.reduce((sum,p,n)=>{const q=face[(n+1)%4];return sum+p[0]*q[1]-q[0]*p[1];},0);
          if(area>0)s+=polygon(face,c,c,.2);
        }
        s+=polygon(pt(l/2,y,0)[1]>pt(-l/2,y,0)[1]?b:a,"#c99c67","#9b734e",.35);
        s+=line(pt(-l/2,y,h),pt(l/2,y,h),"#dfb787",.55);
      }
    }else if(i.kind==="reuther"){
      s+=plate(0,0,l*.97,w*.91,.008,.027,"#bb905c");
      for(const x of [-.39*l,.39*l])s+=plate(x,0,.08,w*.88,0,.01,"#4b4237");
      const crest=t=>h*(.23+.77*Math.sin(t*Math.PI/2));
      for(const y of [-.34*w,.34*w]){
        const contact=crest(.94)-.014;
        const spring=(t,offset)=>pt((t-.5)*l*.88,y,.027+(contact-.027)*t*t+offset);
        const steps=Array.from({length:13},(_,j)=>j/12);
        s+=polygon(steps.map(t=>spring(t,0)).concat(steps.reverse().map(t=>spring(t,-.008))),"#ab7a48","#855d38",.4);
      }
      const side=y=>Array.from({length:17},(_,j)=>pt((j/16-.5)*l,y,crest(j/16)));
      for(const y of [-w/2,w/2]){
        s+=polygon(side(y).concat(Array.from({length:17},(_,j)=>pt((.5-j/16)*l,y,crest(1-j/16)-.014))),"#d1a26a","#916c43",.45);
      }
      s+=polygon(side(-w/2).concat(side(w/2).reverse()),c,"#994b36",.55);
      const metal=(t,y)=>pt((t-.5)*l,y,crest(t)+.001);
      s+=polygon([metal(.963,-w/2),metal(1,-w/2),metal(1,w/2),metal(.963,w/2)],"#bcb8ab","#89867a",.35);
      for(const y of [-.40,-.27,.27,.40])s+=line(metal(.978,y*w),metal(.985,y*w),"#584e40",.75);
    }else if(i.kind==="cheese"){
      const corners=[[-l/2,-w/2],[l/2,-w/2],[l/2,w/2],[-l/2,w/2]];
      for(let j=0;j<4 && mode!=="top";j++){
        const [x,y]=corners[j],[u,v]=corners[(j+1)%4];
        const face=(t,z)=>pt(x+(u-x)*t,y+(v-y)*t,z);
        if(face(0,h)[0]<=face(1,h)[0])continue;
        s+=polygon([face(0,0),face(1,0),face(1,h),face(0,h)],j%2?"#c81838":"#ae1028","#8d1226",.5);
        s+=line(face(0,.16*h),face(1,.16*h),"#99142b",.55);
        const length=Math.hypot(u-x,v-y);
        for(const t of (j%2?[.17,.83]:[.13,.38,.63,.88])){
          const rim=Array.from({length:16},(_,k)=>face(t+.034*Math.cos(k*Math.PI/8)/length,h*.38+.034*Math.sin(k*Math.PI/8)));
          s+=polygon(rim,"#211e22","none");
        }
        s+=polygon([[.42,.65],[.47,.61],[.53,.61],[.58,.65],[.58,.60],[.53,.56],[.47,.56],[.42,.60]].map(([t,z])=>face(t,z*h)),"#201c20","none");
      }
      s+=polygon(corners.map(([x,y])=>pt(x,y,h)),c,"#cfa917",.65);
    }else if(i.kind==="box" && (i.schoolDevice||plan.preset==="school")){
      const parts=i.boxParts??Array(8).fill(true);
      const step=i.boxParts?.99/7:h*.90/7;
      let stack=0;
      for(let tier=0;tier<7;tier++){
        if(!parts[tier])continue;
        const bottom=stack,top=stack+step;stack=top;
        const footprint=.93;
        const base=footprint*(1-.49*tier/7),rim=footprint*(1-.49*(tier+1)/7);
        const corners=(width,z)=>[[-.625,-width/2],[.625,-width/2],[.625,width/2],[-.625,width/2]].map(([x,y])=>pt(x,y,z));
        const low=corners(base,bottom),high=corners(rim,top);
        for(let j=0;j<4;j++){
          const k=(j+1)%4;
          if(high[j][0]<=high[k][0])continue;
          s+=polygon([low[j],low[k],high[k],high[j]],c,"#855325",.55);
          if(j%2){
            const x=j===1?.625:-.625;
            s+=polygon([[-.38,.02],[.38,.02],[.37,.15],[-.37,.15]].map(([y,z])=>pt(x,y*base,bottom+z*(top-bottom))),"#39281d","none");
            s+=line(pt(x,0,bottom+.02*h),pt(x,0,top-.01*h),tier<3?"#456444":"#8b7762",.7);
          }
        }
        const inner=[[-.60,-rim/2+.023],[.60,-rim/2+.023],[.60,rim/2-.023],[-.60,rim/2-.023]].map(([x,y])=>pt(x,y,top));
        for(let j=0;j<4;j++){const k=(j+1)%4;s+=polygon([high[j],high[k],inner[k],inner[j]],c,"#8b592d",.35);}
      }
      if(parts[7])s+=plate(0,0,1.30,.50,stack,h,"#79503c");
    }else if(i.kind==="box"){
      for(let j=0;j<4;j++)s+=plate(0,0,l-j*.045,w-j*.025,h*j/4,h*(j+1)/4,j===3?"#985c3e":c);
    }else if(i.kind==="landing"||i.kind==="pad"){
      const soft=i.kind==="pad",felt=!soft&&i.beigeUp;
      const face=felt?"#b7a384":soft&&c==="#4e98b5"?"#096caf":c;
      const corners=[[-l/2,-w/2],[l/2,-w/2],[l/2,w/2],[-l/2,w/2]];
      s+=plate(0,0,l,w,0,h,soft?"#204e92":"#a42640");
      for(let j=0;j<4&&mode!=="top";j++){
        const [x,y]=corners[j],[u,v]=corners[(j+1)%4];
        if(pt(x,y,h)[0]<=pt(u,v,h)[0])continue;
        const edge=(t,z)=>pt(x+(u-x)*t,y+(v-y)*t,z);
        s+=line(edge(.015,h*.32),edge(.985,h*.32),soft?"#254579":"#701d33",.45);
        if(!soft){
          const reverseFace=felt?c:"#b7a384";
          s+=polygon([edge(0,0),edge(1,0),edge(1,h*.07),edge(0,h*.07)],reverseFace,"none");
        }
        for(const t of [.25,.75]){
          s+=polygon([edge(t-.045,h*.65),edge(t-.03,h*.42),edge(t+.03,h*.42),edge(t+.045,h*.65)],"none",soft?"#4a9dcb":"#223f60",1);
        }
      }
      s+=polygon(corners.map(([x,y])=>pt(x,y,h)),face,soft?"#22548b":"#764052",.65);
      if(felt){
        const origin=pt(-l/2,-w/2,h),u=pt(l/2,-w/2,h),v=pt(-l/2,w/2,h);
        const matrix=[u[0]-origin[0],u[1]-origin[1],v[0]-origin[0],v[1]-origin[1],...origin];
        let fibers="";
        for(let n=0;n<100;n++){
          const x=((n*37)%101)/104,y=((n*53)%103)/106;
          fibers+="M"+x+" "+y+"l.009 -.003";
        }
        s+='<path transform="matrix('+matrix.join(" ")+')" d="'+fibers+'" stroke="#83725e" opacity=".62" stroke-width=".003" fill="none"/>';
      }
      s+=polygon(corners.map(([x,y])=>pt(x*.978,y*.968,h)),"none",felt?"#99836b":soft?"#387fb3":"#617393",.45);
    }else if(i.kind==="mat"){
      const surface=c==="#377fb5"?types.mat[4]:c;
      s+=plate(0,0,l,w,0,h,"#e4bd26");
      const corners=[[-l/2,-w/2],[l/2,-w/2],[l/2,w/2],[-l/2,w/2]];
      s+=polygon(corners.map(([x,y])=>pt(x,y,h)),surface,"#943340",.5);
    }else if(i.kind==="arrow"){
      s+=polygon([[-.5,-.12],[.18,-.12],[.18,-.5],[.5,0],[.18,.5],[.18,.12],[-.5,.12]].map(([x,y])=>pt(l*x,w*y,.02)),c,c);
    }else if(i.kind==="hoop"&&mode==="top"){
      const [x,y]=pt(0,0,0);
      const width=hoop.tube*scale(),radius=(hoop.diameter-hoop.tube)*scale()/2;
      const circle=(color,stroke)=>'<circle cx="'+x+'" cy="'+y+'" r="'+radius+'" fill="none" stroke="'+color+'" stroke-width="'+stroke+'"/>';
      s+=plan.preset==="event"?circle(c,width):circle(hoopShade(c,.67),width)+circle(c,width*.58);
    }else if(i.kind==="hoop"){
      const radius=(hoop.diameter-hoop.tube)/2,tube=hoop.tube/2,faces=[];
      const vertex=(a,b)=>pt((radius+tube*Math.cos(b))*Math.cos(a),(radius+tube*Math.cos(b))*Math.sin(a),tube*(1+Math.sin(b)));
      for(let j=0;j<40;j++){
        const a=j*Math.PI/20,next=(j+1)*Math.PI/20;
        for(let k=0;k<8;k++){
          const b=k*Math.PI/4,v=(k+1)*Math.PI/4;
          const points=[vertex(a,b),vertex(next,b),vertex(next,v),vertex(a,v)];
          const normal=Math.sin(b+Math.PI/8);
          const light=plan.preset==="event"?1+Math.sin(b+.39)*.12+Math.cos(a)*.045:
            .69+.31*Math.max(0,normal)+.045*Math.cos(a);
          const paint=hoopShade(c,light);
          const depth=pt(radius*Math.cos(a),radius*Math.sin(a),0)[1]+tube*Math.sin(b+.39);
          faces.push({depth,shape:polygon(points,paint,paint,.08)});
        }
      }
      s+=faces.sort((a,b)=>a.depth-b.depth).map(f=>f.shape).join("");
    }else if(i.kind==="cone"||i.kind==="disc"||i.kind==="discLarge"){
      const cone=i.kind==="cone",large=i.kind==="discLarge",outer=.5,inner=cone?.07:large?.095:.17;
      if(cone)s+=plate(0,0,l,w,0,h*.04,c);
      const surface=(a,t)=>{
        const r=outer+(inner-outer)*t;
        return pt(l*r*Math.cos(a),w*r*Math.sin(a),h*(.04+.96*t-(large?.10*t**4*Math.sin(2*a)**2:0)));
      };
      const faces=[];
      for(let k=0;k<24;k++){
        const a=k*Math.PI/12,b=(k+1)*Math.PI/12;
        const face=[surface(a,0),surface(b,0),surface(b,1),surface(a,1)];
        const shade=.12*(1+Math.sin(a));
        let paint=polygon(face,c,c,.14)+polygon(face,"rgba(32,26,28,"+shade+")","none");
        if(cone&&k%6===0){
          for(const cm of [12,21,30]){
            const t=(cm/(100*types.cone[3])-.04)/.96;
            const hole=Array.from({length:14},(_,j)=>surface(a+.13+.12*Math.cos(j*Math.PI/7),t+.045*Math.sin(j*Math.PI/7)));
            paint+=polygon(hole,"#593c3b","none");
          }
        }
        faces.push({depth:(face[0][1]+face[1][1])/2,paint});
      }
      s+=faces.sort((a,b)=>a.depth-b.depth).map(f=>f.paint).join("");
    }else{
      const [u,v]=pt(0,0,h),r=10;
      s+='<circle cx="'+u+'" cy="'+v+'" r="'+r+'" fill="'+c+'" stroke="white"/>';
      if(i.label)s+='<text x="'+u+'" y="'+(v-13)+'" text-anchor="middle" font-family="Arial" font-size="16" font-weight="bold" stroke="white" stroke-width="3" paint-order="stroke">'+escape(i.label)+'</text>';
    }
    if(edit&&(i.id===selected||multi.has(i.id))){
      const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([sx,sy])=>{
        const x=sx*(l/2+.15),y=sy*(w/2+.15);
        return camera(i.x+x*co-y*si,i.y+x*si+y*co,0,mode).join(",");
      });
      const outline='<polygon points="'+corners.join(" ")+'" fill="none" stroke="#164c99" stroke-width="2" stroke-dasharray="4 3" pointer-events="none"/>';
      s=mode==="top"?s+outline:outline+s;
    }
    return '<g data-item="'+i.id+'">'+s+'</g>';
  }
  let editingStation=null;
  function stationGroups(){
    const groups=new Map();
    for(const o of plan.items)if(o.group){
      if(!groups.has(o.group))groups.set(o.group,[]);
      groups.get(o.group).push(o);
    }
    const order=new Map((plan.stationOrder||[]).map((id,n)=>[id,n]));
    return [...groups.values()].filter(items=>items.some(o=>o.stationName)).sort((a,b)=>
      (order.get(a[0].group)??Infinity)-(order.get(b[0].group)??Infinity));
  }
  function stationLabels(mode){
    return stationGroups().map((items,index)=>{
      const station=items.find(o=>o.stationName);
      if(!station)return "";
      items=items.filter(inView);
      if(!items.length)return "";
      const title="Station "+(index+1)+" · "+station.stationName;
      const label=title.length>42?title.slice(0,41)+"…":title;
      const width=label.length*8+18;
      const points=items.flatMap(o=>{
        const halfLength=(o.length??types[o.kind][1])/2,halfWidth=(o.width??types[o.kind][2])/2;
        const angle=o.angle*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
        return [-1,1].flatMap(side=>[-halfWidth,halfWidth].map(y=>{
          const x=side*halfLength;
          return camera(o.x+x*c-y*s,o.y+x*s+y*c,(side<0?o.z:o.end)+o.height,mode);
        }));
      });
      const x=Math.max(4,Math.min(1016-width,points.reduce((v,p)=>v+p[0],0)/points.length-width/2));
      const y=Math.max(2,Math.min(...points.map(p=>p[1]))-33);
      return '<g pointer-events="none" transform="translate('+x+' '+y+')"><title>'+escape(title)+'</title><rect width="'+width+'" height="22" rx="6" fill="#215747"/><text x="9" y="16" fill="white" font-family="Arial,sans-serif" font-size="13">'+escape(label)+'</text></g>';
    }).join("");
  }
  const volleyballSockets=[[12.3,1.9],[12.3,12.1],[.8,7],[12.3,7],[23.8,7]];
  // Stored slots count from west to east. Display numbers start at the east wall.
  const reckSlot=number=>5-number;
  const reckSockets=Array.from({length:5},(_,i)=>[10.3,3.45+i*2.30]);
  const reckHeights={low:1.25, middle:1.65, high:2.35};
  const smallVolleyCentre=10.4;
  const smallNetSockets=[[smallVolleyCentre,.15],[smallVolleyCentre,9.85]];
  const smallReckSockets=Array.from({length:5},(_,i)=>[smallVolleyCentre+3,9.6-i*2.3]);
  function fixedSetup(P,near=()=>true,netLayers=null){
    const small=plan.preset==="small",sockets=small?smallReckSockets:reckSockets;
    let drawing="";
    function post([x,y],height,color){
      drawing+=line(P(x,y),P(x,y,height),color,4);
      drawing+=polygon([P(x-.07,y-.07,height),P(x+.07,y-.07,height),P(x+.07,y+.07,height),P(x-.07,y+.07,height)],color,"#364947",.8);
    }
    function netPart(x,y,length,width,z,height,angle){
      if(!netLayers)return;
      const anchor={kind:"volleyball",x,y,z,end:z,height,length,width,angle};
      netLayers.push({anchor,item:anchor,bounds:anchor,svg:'<g class="netPart">'+drawing+'</g>'});
      drawing="";
    }
    const supports=plan.Net==="cross"?(small?smallNetSockets:volleyballSockets.slice(0,2)):
      !small&&plan.Net==="double"?volleyballSockets.slice(2):[];
    for(let i=1;i<supports.length;i++){
      const [x,y]=supports[i-1],[u,v]=supports[i];
      if(!near(x,y,u,v,"Net-"+plan.Net))continue;
      const at=(t,z)=>P(x+(u-x)*t,y+(v-y)*t,z);
      drawing+='<g><title>Volleyballnetz</title>';
      const span=Math.hypot(u-x,v-y);
      const inset=.45/span;
      const mesh=(t,z)=>at(inset+t*(1-2*inset),z);
      for(const z of [1.25,2.25]){
        drawing+=line(at(0,z),mesh(0,z),"#514c43",1)+line(mesh(1,z),at(1,z),"#514c43",1);
      }
      const cells=Math.round((span-.9)/.14);
      for(let j=0;j<=cells;j++)drawing+=line(mesh(j/cells,1.25),mesh(j/cells,2.25),"#394954",.65);
      for(let j=1;j<7;j++)drawing+=line(mesh(0,1.25+j/7),mesh(1,1.25+j/7),"#394954",.65);
      for(const z of [1.25,2.25]){
        drawing+=line(mesh(0,z),mesh(1,z),"#4c5960",z===2.25?3.4:2);
        drawing+=line(mesh(0,z),mesh(1,z),"#fff6e5",z===2.25?2:1);
      }
      drawing+='</g>';
      netPart((x+u)/2,(y+v)/2,span,.012,1.25,1,Math.atan2(v-y,u-x)*180/Math.PI);
    }
    for(const socket of supports)if(near(...socket,...socket,"Net-"+plan.Net)){
      post(socket,2.35,"#417969");netPart(...socket,.14,.14,0,2.35,0);
    }
    const activePosts=new Set();
    let rails="";
    for(let i=0;i<4;i++){
      if(!plan["Reck"+(i+1)]||!near(...sockets[i],...sockets[i+1],"Reck"+(i+1)))continue;
      activePosts.add(i);activePosts.add(i+1);
      const z=reckHeights[plan["ReckHeight"+(i+1)]]||reckHeights.middle;
      const start=P(...sockets[i],z),end=P(...sockets[i+1],z);
      rails+='<g><title>Reck '+reckSlot(i+1)+'</title>'+line(start,end,"#44525b",3.6)+line(start,end,"#dbe1df",1.6);
      for(const side of [0,1]){
        const [x,y]=sockets[i+side],inward=(side?-1:1)*(small?-1:1);
        const at=(along,across=0,up=0)=>P(x+across,y+inward*along,z+up);
        rails+=line(at(.085),at(.19),"#8f9290",3.8)+line(at(.085,0,.015),at(.19,0,.015),"#d1d1c9",1.5);
        for(const across of [-.045,.045]){
          const contour=points=>points.map(([along,up])=>at(along,across,up).join(",")).join(" L");
          const outer=contour([[.105,.026],[.075,-.034],[-.035,-.034],[-.046,-.018],[-.046,.022],[-.025,.04],[.055,.04]]);
          const slot=contour([[-.028,-.012],[.018,-.012],[.018,.014],[-.028,.014]]);
          rails+='<path d="M'+outer+' Z M'+slot+' Z" fill-rule="evenodd" fill="#b67b38" stroke="#73502e" stroke-width=".48"/>';
        }
      }
      rails+='</g>';
    }
    for(const i of activePosts){
      post(sockets[i],2.43,"#929599");
      drawing+=line(P(...sockets[i],.08),P(...sockets[i],2.39),"#aababb",1.2);
      for(let level=.35;level<2.36;level+=.1){
        const [cx,cy]=P(...sockets[i],level);
        drawing+='<circle cx="'+cx+'" cy="'+cy+'" r=".48" fill="#485052"/>';
      }
    }
    return drawing+rails;
  }
    function basket(P,x,y,nx,ny,main){
      const open=!!plan.Hoops;
      const board=open?(main?1.4:.425):.16;
      const height=open?3.05:(main?3.85:3.55);
      const point=(forward,across,z)=>P(x+nx*forward-ny*across,y+ny*forward+nx*across,z);
      const half=main?.9:.65;
      const brace=(a,b)=>line(point(...a),point(...b),"#863e3a",2.3);
      let shape='<g><title>Basketballkorb</title>';
      for(const side of [-.44,.44]){
        shape+=brace([.04,side,height-1.25],[.04,side,height+.5]);
        shape+=brace([.04,side,height-1.15],[board,side,height+.12]);
        shape+=brace([.04,side,height+.5],[board,side,height+.5]);
      }
      shape+=brace([.04,-.44,height-.85],[.04,.44,height-.85]);
      function boardRect(w,bottom,top,fill,stroke){
        return polygon([point(board,-w,bottom),point(board,w,bottom),point(board,w,top),point(board,-w,top)],fill,stroke,1.2);
      }
      shape+=boardRect(half,height-.15,height+(main?.9:.72),"#faf9f0","#59574f");
      shape+=boardRect(.295,height,height+.45,"none","#66615a");
      const hoop=(angle,r,z)=>point(board+.375+r*Math.cos(angle),r*Math.sin(angle),z);
      for(let k=0;k<12;k++){
        const angle=k*Math.PI/6;
        for(const shift of [-1,1])shape+=line(hoop(angle,.225,height),hoop(angle+shift*Math.PI/6,.13,height-.36),"#c8c7b9",.85);
      }
      const rim=Array.from({length:36},(_,k)=>hoop(k*Math.PI/18,.225,height));
      return shape+polygon(rim,"none","#bd562d",2)+'</g>';
    }
  function southEnd(n){
    const value=plan["SouthEnd"+n];
    if(value===undefined)return ["steep","medium","flat"].includes(plan["SouthAngle"+n])?0:null;
    return finite(value,0,4)?value:null;
  }
  const barsOpen=key=>!!(plan[key]??plan.ClimbBars);
  function floorLight(x,y,length,width,windows){
    const area='<rect x="'+x+'" y="'+y+'" width="'+length+'" height="'+width+'" fill="url(#modelDaylight)"/>';
    let light=area;
    for(let i=0;i<windows;i++){
      const span=length/windows,start=x+(i+.16)*span;
      for(let pane=0;pane<3;pane++){
        const u=start+pane*.19*span;
        light+='<path d="M'+u+' '+y+'h'+(.17*span)+'l'+(.12*span)+' '+(.32*width)+'h-'+(.17*span)+'z" fill="url(#windowLight)"/>';
      }
    }
    return light;
  }
  const parquetPattern='<defs><pattern id="parquet" patternUnits="userSpaceOnUse" width=".8" height=".8"><rect width=".8" height=".8" fill="#e7c99a"/><path d="M0 0l.4 .4 .4-.4 M0 .4l.4 .4 .4-.4" fill="none" stroke="#d7b889" stroke-width=".035"/></pattern></defs>';
  const schoolParquetPattern=parquetPattern.replace("#d7b889","#dec49c").replace('stroke-width=".035"','stroke-width=".023"');
  function eventFloor(project,mode,near,station){
    // Survey coordinates keep the original field centre at (24,13.5).
    const inset=2.5, xmax=inset+L(), ymax=inset+W();
    const P=(x,y,z=0)=>project(x-inset,y-inset,z);
    const top=mode==="top",back=mode==="back",cy=13.5,cx=24;
    const wallY=back?ymax+4:inset,wallX=back?xmax:inset;
    let walls="",stands="",fixtures="";
    function panel(a,b,lo,hi,color){
      return polygon([P(...a,lo),P(...b,lo),P(...b,hi),P(...a,hi)],color,"#939aa0",.6);
    }
    if(!top&&!station){
      const setback=1.6,endWall=wallX+(back?setback:-setback);
      walls+=polygon([P(wallX,inset),P(endWall,inset),P(endWall,ymax),P(wallX,ymax)],"#cabc9f","none");
      const nearEnd=back?inset:xmax,nearSide=back?inset:ymax;
      for(const [a,b] of [[[nearEnd,wallY],[endWall,wallY]],[[endWall,wallY],[endWall,nearSide]]]){
        walls+=panel(a,b,0,2.7,"#354e68")+panel(a,b,2.7,7.6,"#e6e5df");
      }
      for(let x=3;x<xmax;x+=6)walls+=panel([x,wallY],[x+.22,wallY],0,7.6,"#b4b7b6");
      if(!back){
        walls+=panel([22,wallY],[26,wallY],4.2,5.6,"#202b33");
        const t=P(11,wallY,4.6);walls+=svgText(...t,"SPORTHALLE CASINO BADEN",10);
      }else for(let n=0;n<4;n++)stands+=panel([inset,ymax+3.2-n*.42],[xmax,ymax+3.2-n*.42],0,1.9-n*.4,"#415a77");
    }
    const path=d=>'<path d="'+d+'"/>';
    const rect=(x,y,w,h)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'"/>';
    let marks='<g fill="none" stroke-width=".045">';
    const gx=cx-6.7,gy=cy+2.9;
    marks+='<g stroke="#528464">'+rect(gx,gy,13.4,6.1)+path('M'+gx+' '+(gy+.46)+'h13.4 M'+gx+' '+(gy+5.64)+'h13.4 M'+(cx-1.98)+' '+gy+'v6.1 M'+(cx+1.98)+' '+gy+'v6.1')+'</g>';
    marks+='<g stroke="#557caf">'+rect(15,9,18,9)+path("M21 9v9 M27 9v9")+'<path stroke-dasharray=".15 .20" d="M21 7.25V9 M27 7.25V9 M21 18v1.75 M27 18v1.75"/></g>';
    // Two thin parallel strokes with breaks, centred about each cross-court axis.
    for(const x of [10,24,38]){
      marks+='<g stroke="#39383a" stroke-width=".022" stroke-dasharray="2.8 .13">';
      for(const d of [-.032,.032]){
        marks+=rect(x-6.8-d,3.05-d,13.6+2*d,20.9+2*d);
        for(const transform of ['translate('+x+' 3.05)','translate('+x+' 23.95) rotate(180)']){
          const w=2.45+d,r=1.8+d;
          marks+='<g transform="'+transform+'">'+path('M'+(-w)+' 0v5.8h'+(2*w)+'V0 M'+(-r)+' 5.8a'+r+' '+r+' 0 0 0 '+(2*r)+' 0')+'</g>';
        }
      }
      marks+='</g>';
    }
    marks+='<g stroke="#27262a">'+rect(10,6,28,15)+'<circle cx="24" cy="13.5" r="1.8"/>';
    for(const transform of ['translate(10 13.5)','translate(38 13.5) rotate(180)']){
      const arcX=1.575+Math.sqrt(6.75**2-6.6**2);
      marks+='<g transform="'+transform+'">'+path('M0 -6.6H'+arcX+'a6.75 6.75 0 0 1 0 13.2H0')+path("M0 -2.45h5.8v4.9H0 M5.8 -1.8a1.8 1.8 0 0 1 0 3.6 M1.575 -1.25a1.25 1.25 0 0 1 0 2.5")+'</g>';
    }
    marks+='</g><g stroke="#993448">'+rect(4,3.5,40,20)+path("M24 3.5v20");
    for(const transform of ['translate(4 13.5)','translate(44 13.5) rotate(180)']){
      marks+='<g transform="'+transform+'">'+path("M0 -7.5a6 6 0 0 1 6 6v3a6 6 0 0 1 -6 6")+
        '<path stroke-dasharray=".15 .15" d="M2.958 -10A9 9 0 0 1 9 -1.5v3A9 9 0 0 1 2.958 10"/>'+path("M7 -.5v1 M4 -.075v.15")+'</g>';
    }
    marks+='</g></g>';
    const o=P(0,0),u=P(1,0),v=P(0,1);
    const matrix=[u[0]-o[0],u[1]-o[1],v[0]-o[0],v[1]-o[1],...o].join(" ");
    for(const x of top?[inset,xmax]:[wallX]){
      const towardBoard=x<cx?-1:1;
      const goal=(depth,across,height)=>P(x+towardBoard*depth,cy+across,height);
      const bar=(a,b,color,width)=>line(goal(...a),goal(...b),color,width);
      fixtures+='<g><title>Kleinfeld-Fußballtor</title>';
      for(let i=0;i<=20;i++){
        const y=-2.5+i*.25;
        fixtures+=bar([1,y,0],[.65,y,2],"#b8bbb4",.65)+bar([.65,y,2],[0,y,2],"#b8bbb4",.65);
      }
      for(let i=0;i<=8;i++){
        const h=i*.25,d=1-.35*h/2;
        fixtures+=bar([d,-2.5,h],[d,2.5,h],"#b8bbb4",.65);
      }
      for(const y of [-2.5,2.5]){
        for(let row=1;row<8;row++){
          const h=row*.25;
          fixtures+=bar([0,y,h],[1-.175*h,y,h],"#c7cbc6",.62);
        }
        for(let strand=1;strand<5;strand++){
          const f=strand/5;
          fixtures+=bar([f,y,0],[.65*f,y,2],"#c7cbc6",.62);
        }
      }
      fixtures+=bar([1,-2.5,0],[1,2.5,0],"#79847e",1.2);
      for(const y of [-2.5,2.5])fixtures+=bar([0,y,0],[0,y,2],"#fafafa",2)+bar([0,y,0],[1,y,0],"#7f8887",1.2)+bar([1,y,0],[.65,y,2],"#7f8887",1.2)+bar([.65,y,2],[0,y,2],"#7f8887",1.2);
      fixtures+=bar([0,-2.5,2],[0,2.5,2],"#fafafa",2)+'</g>';
    }
    // Main baskets and the stands-side baskets fold up to the ceiling.
    function ceilingBasket(x,y,nx,ny){
      if(near&&!near(x-inset-1,y-inset-1,x-inset+1,y-inset+1,"Hoops"))return "";
      if(!plan.Hoops && (top || nx!==0))return ""; 
      const z=plan.Hoops?3.05:6.8;
      const project=(f,a,h)=>P(x+nx*f-ny*a,y+ny*f+nx*a,h);
      let g='';
      for(const a of [-.52,.52])g+=line(project(-1.1,a,7.4),project(0,a,z+.45),"#324e71",2);
      const board=(a,b)=>project(plan.Hoops?0:-b,a,z+(plan.Hoops?b:0));
      const face=polygon([board(-.9,-.15),board(.9,-.15),board(.9,.9),board(-.9,.9)],"#edf2ef","#465561",1);
      const rearView=!top && plan.Hoops && (back?-1:1)*(nx+ny)<0;
      if(rearView){
        const bracket=line(board(-.48,.25),board(.48,.25),"#42566c",2);
        return '<g><title>Basketballkorb</title>'+face+g+bracket+'</g>';
      }
      g+=face;
      if(plan.Hoops&&!top){
        g+=polygon([board(-.295,0),board(.295,0),board(.295,.45),board(-.295,.45)],"none","#4b5359",.85);
        g+=line(project(0,0,z),project(.16,0,z),"#b35232",1.8);
      }
      const rim=Array.from({length:32},(_,i)=>project(.375+.225*Math.cos(i*Math.PI/16),.225*Math.sin(i*Math.PI/16),z));
      if(plan.Hoops&&!top){
        for(let i=0;i<10;i++){
          const angle=i*Math.PI/5;
          for(const twist of [-.4,.4])g+=line(project(.375+.225*Math.cos(angle),.225*Math.sin(angle),z),project(.375+.13*Math.cos(angle+twist),.13*Math.sin(angle+twist),z-.4),"#e1dfd5",.7);
        }
      }
      return '<g><title>Basketballkorb</title>'+g+polygon(rim,"none","#ad4d37",1.6)+'</g>';
    }
    for(const sign of [1,-1])fixtures+=ceilingBasket(cx-sign*12.8,cy,sign,0);
    for(const x of [10,24,38]){
      if((top||!back)&&(!near||near(x-inset,2.85-inset,x-inset,4-inset,"Hoops")))fixtures+=basket(P,x,2.85,0,1,false);
      if(top||back)fixtures+=ceilingBasket(x,23,0,-1);
    }
    let boards="";
    const ads=["#942731","#171e24","#1d3e73","#eeece3","#214882","#efece4","#121c27","#edece5","#e4c745","#f2eee6","#ece7df","#f4f0e7","#38714c","#245398","#245398"];
    function barrier(a,b,color,glass=false){
      if(top)return line(P(...a),P(...b),glass?"#899ea7":color,3.5);
      const face=panel(a,b,0,1.1,color);
      let part=glass?'<g opacity=".24">'+face+'</g>':face;
      if(glass)part+=line(P(...a),P(...a,1.1),"#718089",1.4)+line(P(...b),P(...b,1.1),"#718089",1.4);
      return part+line(P(...a,1.1),P(...b,1.1),glass?"#9b805a":"#b7b5ae",1.3);
    }
    for(const y of top?[inset,ymax]:[back?ymax:inset]){
      const glass=y===ymax,count=glass?24:ads.length;
      for(let i=0;i<count;i++){
        const x=inset+L()*i/count,end=inset+L()*(i+1)/count;
        boards+=barrier([x,y],[end,y],glass?"#b8ced7":ads[i],glass);
      }
    }
    for(const x of top?[inset,xmax]:[wallX]){
      const colors=x===inset?["#171e24","#eeeae1","#397247","#efeee6"]:["#23518e","#23518e","#f1efe6","#334b39"];
      for(const [a,b] of [[inset,cy-2.5],[cy+2.5,ymax]]){
        for(let i=0;i<4;i++){
          const start=a+(b-a)*i/4,end=a+(b-a)*(i+1)/4;
          boards+=barrier([x,start],[x,end],colors[i]);
        }
      }
    }
    const court='<g transform="matrix('+matrix+')">'+parquetPattern+'<rect x="2.5" y="2.5" width="43" height="22" fill="url(#parquet)"/>'+(mode==="architecture"?floorLight(inset,inset,L(),W(),0):"")+marks+'</g>';
    return station?{court,fixtures:""}:walls+court+stands+boards+fixtures;
  }
  function smallFloor(P,mode,layers,near,station){
    const length=L(),width=W(),mid=width/2,back=mode==="back",top=mode==="top";
    const volleyCentre=smallVolleyCentre;
    const side=back?width:0,end=back?length:0;
    let walls="",fixtures="";
    function panel(a,b,low,high,color){
      return polygon([P(...a,low),P(...b,low),P(...b,high),P(...a,high)],color,"#8a8374",.65);
    }
    function windowBay(a,b){
      walls+=panel(a,b,2.6,4.85,mode==="architecture"?"url(#modelGlass)":"#cee1e0");
      for(let k=1;k<4;k++){
        const x=a[0]+(b[0]-a[0])*k/4,y=a[1]+(b[1]-a[1])*k/4;
        walls+=line(P(x,y,2.6),P(x,y,4.85),"#faf6e8",2);
      }
      walls+=line(P(...a,4.22),P(...b,4.22),"#faf6e8",2);
    }
    if(!top&&!station){
      for(const [a,b,c] of [[[0,side],[length,side],"#92959a"],[[end,0],[end,width],back?"#c09668":"#92959a"]]){
        walls+=panel(a,b,0,2.55,"#738375")+panel(a,b,2.55,5,c);
      }
      if(!back)for(let k=0;k<4;k++){
        const centre=volleyCentre+(k-1.5)*4.8;
        windowBay([centre-1.45,0],[centre+1.45,0]);
      }
      if(!back)for(let k=0;k<3;k++)windowBay([0,.65+k*3.1],[0,2.65+k*3.1]);
      if(back)walls+=panel([end,mid-1.5],[end,mid+1.5],0,2,"#63756a");
    }
    // The south goal outline surrounds a pair of flush equipment-room doors.
    for(const x of station?[]:top?[0,length]:[end]){
      const inset=x===0?.035:-.035;
      if(x===length){
        for(const y of [3.5,5])fixtures+=panel([x,y],[x,y+1.5],0,2,"#697a70");
        fixtures+=panel([x,8.35],[x,9.45],0,2.12,"#56685e");
        fixtures+=line(P(x,9.02,.92),P(x,9.17,.92),"#252f2b",2);
      }
      for(const y of [3.5,6.5])fixtures+=line(P(x+inset,y,0),P(x+inset,y,2),"#eeeedd",2.2);
      fixtures+=line(P(x+inset,3.5,2),P(x+inset,6.5,2),"#eeeedd",2.2);
    }
    function ladder(base,tip,width,height,count,foot=0){
      const [a,b]=base,[c,d]=tip;
      for(let j=0;j<2;j++)fixtures+=line(P(a+j*width[0],b+j*width[1],foot),P(c+j*width[0],d+j*width[1],height),"#855c39",3);
      for(let j=1;j<=count;j++){
        const t=j/(count+1),x=a+(c-a)*t,y=b+(d-b)*t;
        fixtures+=timberRung(P(x,y,foot+t*(height-foot)),P(x+width[0],y+width[1],foot+t*(height-foot)));
      }
    }
    for(let i=0;i<2;i++){
      const foot=southEnd(i+1),y=1+i*.87;
      if(!top&&!back&&!near)continue;
      const rail=4.6;
      const setting=plan["SouthRoll"+(i+1)];
      const fraction=finite(setting,0,100)?setting/100:.5;
      const minReach=Math.sqrt(rail**2-(4.4-(foot??0))**2);
      const reach=foot===null?0:minReach+(rail-minReach)*fraction;
      if(near&&!near(length-.12-reach,y,length,y+.55))continue;
      const pivot=(foot??0)+Math.sqrt(Math.max(0,rail**2-reach**2));
      ladder([length-.12-reach,y],[length-.12,y],[0,.55],pivot,15,foot??0);
    }
    for(const [x,set] of [[2.3,"BarsNorth"],[6.65,"BarsSouth"],[16.6,null]]){
      const wood=set===null;
      const open=wood?plan.WestLadder:barsOpen(set);
      if(!top&&!back&&!near)continue;
      const span=wood?1.56:1.52;
      const offsets=open?[.70,1.20]:[.12,.20];
      if(near&&!near(x,width-offsets[1],x+span,width,set||"WestLadder"))continue;
      for(const endX of [x,x+span]){
        fixtures+=line(P(endX,width-.04,4.45),P(endX,width-offsets[1],4.45),"#873e39",2.5);
      }
      for(const offset of offsets){
        const y=width-offset;
        fixtures+=line(P(x,y,4.45),P(x+span,y,4.45),"#873e39",2.5);
        for(let j=0;j<3;j++){
          if(wood){
            const start=x+j*span/3;
            ladder([start,y],[start,y],[span/3,0],4.45,9);
          }else{
            const start=x+j*span/2;
            fixtures+=line(P(start,y,.08),P(start,y,4.45),"#818786",3);
            const cap=P(start,y,4.45);
            fixtures+='<circle cx="'+cap[0]+'" cy="'+cap[1]+'" r="2" fill="#545e60"/>';
          }
        }
      }
    }
    for(let k=0;k<4;k++)for(let j=0;j<(k===0||k===3?5:4);j++){
      const count=k===0||k===3?5:4;
      const x=volleyCentre+(k-1.5)*4.85-(count*.82-.04)/2+j*.82;
      const open=(j===1||j===2)&&((k===1&&plan.LadderNorth)||(k===2&&plan.LadderSouth));
      if(back&&!open&&!near)continue;
      if(near&&!near(x-.82,.12,x+1.6,open?1.8:.12,open?(k===1?"LadderNorth":"LadderSouth"):undefined))continue;
      const hingeRight=k===1;
      const hinge=x+(3-j)*.82-.04;
      const pos=(t,z,r=0)=>open
        ?P(hingeRight?hinge+r:x-(j-1)*.82-r,.12+(hingeRight?(2-j)*.82+.78*(1-t):(j-1)*.82+.78*t),z)
        :P(x+.78*t,.12-r,z);
      const offset=fixtures.length;
      fixtures+=line(pos(0,0),pos(0,2.5),"#89653d",2)+line(pos(1,0),pos(1,2.5),"#89653d",2);
      fixtures+=westWallRungs(2.5,pos);
      if(open&&layers&&!top){
        collectPanel(layers,hingeRight?hinge:x-(j-1)*.82,.51+(hingeRight?2-j:j-1)*.82,fixtures.slice(offset));fixtures=fixtures.slice(0,offset);
      }
    }
    if(!station){
      for(const x of top||near?[0,length]:[end])if(!near||near(x,mid-1,x+(x===0?2:-2),mid+1,"Hoops"))fixtures+=basket(P,x,mid,x===0?1:-1,0,true);
      for(const y of top||near?[0,width]:[side])for(const x of [volleyCentre-5,volleyCentre+5])if(!near||near(x-.65,y,x+.65,y+(y===0?1:-1),"Hoops"))fixtures+=basket(P,x,y,0,y===0?1:-1,false);
    }
    const o=P(0,0),u=P(1,0),v=P(0,1);
    const matrix=[u[0]-o[0],u[1]-o[1],v[0]-o[0],v[1]-o[1],...o].join(" ");
    let markings='<rect width="20" height="10" fill="url(#parquet)"/><g fill="none" stroke-width=".05">';
    // x increases from the windowed end towards the double doors.
    // In the square-on window-wall photo the blue centre is about 0.4 m
    // closer to the doors than the black centre (using the 3 m attack interval).
    const sideline=.5;
    function path(d,color,attributes=""){
      return '<path d="'+d+'" stroke="'+color+'" '+attributes+'/>';
    }
    const freeThrow=5.35;
    const blue="#294478",black="#242326",orange="#ce7837";
    for(const transform of ["translate(0 0)","translate(20 10) rotate(180)"]){
      markings+='<g transform="'+transform+'">';
      // Only the outer portions curve: the central section joins the free-throw line.
      for(const [radius,dashed] of [[6,false],[9,true]]){
        const join=dashed?radius:freeThrow;
        const sideX=join-radius+Math.sqrt(radius*radius-9);
        const d='M'+sideX+' .5 A'+radius+' '+radius+' 0 0 1 '+join+' 3.5 V6.5 A'+radius+' '+radius+' 0 0 1 '+sideX+' 9.5';
        markings+=path(d,orange,dashed?'stroke-dasharray=".34 .23"':'');
      }
      markings+=path("M7 4.9v.2",orange);
      markings+='</g>';
    }
    // Both sports use the same longitudinal sidelines. Draw them once in black.
    for(const dx of [-9,-3,0,3,9]){
      const centre=dx===0;
      markings+=path('M'+(volleyCentre+dx)+' '+(centre?0:sideline)+'V'+(centre?10:9.5),blue);
    }
    markings+=path("M0 .5h20v9H0z M10 .5v9",black);
    markings+='<circle cx="10" cy="5" r="1.8" stroke="'+black+'"/>';
    for(const transform of ["translate(0 0)","translate(20 10) rotate(180)"]){
      markings+='<g transform="'+transform+'">';
      markings+=path(`M0 2L${freeThrow} 3.2v3.6L0 8 M${freeThrow} 3.2a1.8 1.8 0 0 1 0 3.6`,black);
      markings+=path(`M${freeThrow} 6.8a1.8 1.8 0 0 1 0-3.6`,black,'stroke-dasharray=".34 .29"');
      for(const x of [1.75,2.6,3.45,4.3]){
        const y=2+1.2*x/freeThrow;
        markings+=path('M'+x+' '+y+'l.03 -.13 M'+x+' '+(10-y)+'l.03 .13',black);
      }
      markings+='</g>';
    }
    markings+='</g>';
    for(const [x,y] of smallReckSockets)markings+='<circle cx="'+x+'" cy="'+y+'" r=".08" fill="#c6b89a" stroke="#fff9df" stroke-width=".023"/>';
    for(const [x,y] of smallNetSockets)markings+='<rect x="'+(x-.08)+'" y="'+(y-.08)+'" width=".16" height=".16" fill="#c6b89a" stroke="#fff9df" stroke-width=".023"/>';
    if(mode==="architecture")markings=markings.replace('<g fill="none"',floorLight(0,0,length,width,4)+'<g fill="none"');
    if(top&&!station){
      fixtures+=svgText(450,23,"West · Gerätewand",14)+svgText(450,525,"Ost · Fenster",14);
      const north=P(0,mid),south=P(length,mid);
      for(const [p,angle,label] of [[north,90,"Nord"],[south,-90,"Süd · Eingang"]]){
        fixtures+='<g transform="translate('+(p[0]+(angle<0?-15:18))+' '+p[1]+') rotate('+angle+')" text-anchor="middle">'+svgText(0,0,label,14)+'</g>';
      }
    }
    const court=schoolParquetPattern+'<g transform="matrix('+matrix+')">'+markings+'</g>';
    return station?{court,fixtures}:walls+court+fixtures;
  }
  function schoolFloor(P,mode,architectural=false,layers,near,station){
    // Draw the markings in metres, then project the same artwork into either view.
    const o=P(0,0),u=P(1,0),v=P(0,1);
    const matrix=[u[0]-o[0],u[1]-o[1],v[0]-o[0],v[1]-o[1],...o].join(" ");
    const eastPanels=Array.from({length:8},(_,i)=>1.1+3.05*i);
    let walls="";
    if(mode!=="top"&&!station){
      const end=mode==="front"?0:24.6,side=mode==="front"?0:14;
      function panel(A,B,low,high,color){
        walls+=polygon([P(...A,low),P(...B,low),P(...B,high),P(...A,high)],color,"#94816a",.8);
      }
      for(const [A,B] of [[[end,0],[end,14]],[[0,side],[24.6,side]]]){
        panel(A,B,0,2.6,"#71877f");panel(A,B,2.6,4.9,"#c49862");
      }
      if(architectural){
        panel([0,0],[0,14],0,2.6,"#86988b");
        panel([0,0],[0,14],2.6,4.9,"#c29a70");
        for(let x=.15;x<24.6;x+=.24)walls+=line(P(x,0,2.62),P(x,0,4.88),"#a88159",.45);
        for(let y=.15;y<14;y+=.24)walls+=line(P(0,y,2.62),P(0,y,4.88),"#af8961",.45);
        for(const corners of [[[0,0],[-.18,-.18],[-.18,14],[0,14]],[[0,0],[24.6,0],[24.6,-.18],[-.18,-.18]]]){
          walls+=polygon(corners.map(([x,y])=>P(x,y,4.9)),"#ede2cd","#b7aa92",.6);
        }
      }
      for(let x=.25;x<24;x+=2){
        panel([x,side],[x+1.72,side],3.65,4.85,architectural?"url(#modelGlass)":"#d2e9e9");
        if(architectural){
          walls+=line(P(x+.86,side,3.65),P(x+.86,side,4.85),"#f3eee2",2);
          walls+=line(P(x,side,3.64),P(x+1.72,side,3.64),"#e4d8bc",2.5);
        }
      }
      if(side===14)for(const x of eastPanels){
        panel([x,side],[x+1.6,side],.15,.83,"#cea267");
        for(const offset of [.08,.82])panel([x+offset,side],[x+offset+.68,side],.21,.77,"#b58d54");
      }
      if(end!==0)panel([end,6.4],[end,7.6],0,2.15,"#374b46");

    }
    let floor='<svg width="24.6" height="14" overflow="hidden">'+schoolParquetPattern+'<rect width="24.6" height="14" fill="url(#parquet)"/><g fill="none" stroke-width=".05">';
    if(architectural){
      floor=floor.replace('<g fill="none" stroke-width=".05">',floorLight(0,0,L(),W(),8)+'<g fill="none" stroke-width=".05">');
    }
    // The near red corners rectify to x ≈ 6.75 and 7.25 m, y ≈ 0.95 m.
    // Repeat the same transverse court on both sides of the central aisle.
    floor+='<g stroke="#963b35" stroke-width=".03">';
    for(const x of [1.95,7.25,12.55,17.85]){
      floor+='<rect x="'+x+'" y=".95" width="4.8" height="12.1"/><path d="M'+x+' 7h4.8"/>';
    }
    floor+='</g>';
    const ends=["translate(0 0)","translate(24.6 14) rotate(180)"];
    for(const transform of ends){
      floor+='<g stroke="#edcb2e" transform="'+transform+'">';
      floor+='<path d="M0 -.5a6 6 0 0 1 6 6v3a6 6 0 0 1 -6 6"/>';
      // Only the side wings are dashed. Each ends precisely at a blue corner.
      const wallX=9.3+Math.sqrt(81-5.5**2)-Math.sqrt(81-3**2);
      floor+='<path stroke-dasharray=".15 .15" d="M9.3 2.5A9 9 0 0 0 '+wallX+' 0 M9.3 11.5A9 9 0 0 1 '+wallX+' 14"/>';
      floor+='<path d="M7 6.5v1 M4 6.925v.15"/></g>';
    }
    floor+='<g stroke="#23477e"><rect x="3.3" y="2.5" width="18" height="9"/><path d="M9.3 2.5v9 M12.3 2.5v9 M15.3 2.5v9"/>';
    // Two short blue ticks on one half of each end line, mirrored at the other end.
    for(const transform of ends)floor+='<path transform="'+transform+'" d="M2.95 8.5h.15 M2.95 11.5h.15"/>';
    floor+='</g><g stroke="#232421"><rect x=".2" y=".18" width="24.2" height="13.64"/><path d="M12.3 .18v13.64"/><circle cx="12.3" cy="7" r="1.8"/>';
    for(const transform of ends){
      floor+='<g transform="'+transform+'"><g transform="translate(.2 0)"><path d="M0 4L5.8 5.2v3.6L0 10 M5.8 5.2a1.8 1.8 0 0 1 0 3.6 M0 .75h1.575a6.25 6.25 0 0 1 0 12.5H0"/><path stroke-dasharray=".34 .29" d="M5.8 8.8a1.8 1.8 0 0 1 0-3.6"/>';
      for(const x of [1.75,2.6,3.45,4.3]){
        const y=4+1.2*x/5.8;
        floor+='<path d="M'+x+' '+y+'v-.12 M'+x+' '+(14-y)+'v.12"/>';
      }
      floor+='</g></g>';
    }
    floor+='</g>';
    floor+='</g></svg>';
    // Sleeves are flush floor fittings. Positions are reconstructed relative to the net and centre lines.
    function sleeve([x,y],title,shape){
      return '<g transform="translate('+x+' '+y+')" fill="#d8cbb2" stroke="#fff5de" stroke-width=".025"><title>'+title+'</title>'+shape+'</g>';
    }
    const squares=volleyballSockets.map(p=>sleeve(p,"Volleyball-Bodenhülse",'<rect x="-.08" y="-.08" width=".16" height=".16"/>'));
    const circles=reckSockets.map(p=>sleeve(p,"Reck-Bodenhülse",'<circle r=".08"/>'));
    floor=floor.replace('</svg>',squares.concat(circles).join("")+'</svg>');
    let ladders="";
    function ladder(x,y,dx,dy,westFace=0,slot){
      if(near&&!near(x,y,x+dx,y+dy,slot))return;
      const pos=(t,z)=>P(x+dx*t,y+dy*t,z);
      const offset=ladders.length;
      if(mode==="top"){
        const nx=-dy*.09,ny=dx*.09;
        ladders+=polygon([P(x-nx,y-ny),P(x+dx-nx,y+dy-ny),P(x+dx+nx,y+dy+ny),P(x+nx,y+ny)],"#e8c48c","#775839",1);
        for(let j=1;j<8;j++)ladders+=line(P(x+dx*j/8-nx,y+dy*j/8-ny),P(x+dx*j/8+nx,y+dy*j/8+ny),"#926f46",1);
      }else{
        for(const t of [0,1])ladders+=line(pos(t,0),pos(t,2.5),"#9e7143",3);
        if(westFace){
          const span=Math.hypot(dx,dy);
          ladders+=westWallRungs(2.5,(t,z,r)=>P(x+dx*t+westFace*dy*r/span,y+dy*t-westFace*dx*r/span,z));
        }else for(let j=1;j<=12;j++)ladders+=timberRung(pos(0,j*.2),pos(1,j*.2));
      }
      if(layers&&westFace&&dy&&mode!=="top"){
        collectPanel(layers,x+dx/2,y+dy/2,ladders.slice(offset));ladders=ladders.slice(0,offset);
      }
    }
    // Eight equal bays, with the centre pad aligned to the black halfway line.
    const bayLength=L()/8,padWidth=.76;
    for(let bay=0;bay<8;bay++){
      const span=(bayLength-padWidth)/3;
      const start=bay*bayLength+padWidth/2;
      for(let j=0;j<3;j++){
        const x=start+j*span,width=span-.06;
        // Each marked double panel pivots at the end nearest the halfway line.
        if(bay===2&&j>=1&&plan.LadderSouth){
          const hinge=start+3*span-.06;
          ladder(hinge,.14+hinge-x-width,0,width,-1,"LadderSouth");
        }else if(bay===5&&j<=1&&plan.LadderNorth){
          ladder(start,.14+j*span,0,width,1,"LadderNorth");
        }else if(mode!=="back"||near)ladder(x,.14,width,0,1);
      }
      if(mode==="back"||bay===0||(bay===5&&plan.LadderNorth))continue;
      const mid=bay*bayLength,left=mid-padWidth/2,right=mid+padWidth/2;
      const face=mode==="top"?[P(left,0),P(right,0),P(right,.15),P(left,.15)]:
        [P(left,.08,0),P(right,.08,0),P(right,.08,2.6),P(left,.08,2.6)];
      if(!station)ladders+=polygon(face,"#62776d","#50665c",1);
    }
    if(station)return {court:'<g transform="matrix('+matrix+')">'+floor+'</g>',fixtures:ladders};
    const endsVisible=mode==="top"?[0,L()]:[mode==="front"?0:L()];
    const sidesVisible=mode==="top"?[0,W()]:[mode==="front"?0:W()];
    function handballGoal(end){
      const inward=end===0?1:-1;
      const pt=(d,y,z)=>P(end+inward*d,y,z);
      let g='<g><title>Handballtor '+(end===0?"Süd":"Nord")+'</title>';
      if(end===0){
        for(let j=0;j<=24;j++){
          const y=5.5+j/8;
          g+=line(pt(.04,y,0),pt(.08,y,1.98),"#455f53",.55);
        }
        for(let j=0;j<=16;j++)g+=line(pt(.04+j*.0025,5.5,j/8),pt(.04+j*.0025,8.5,j/8),"#455f53",.55);
      }
      function tube(y,z,dy,dz,n){
        for(let k=0;k<n;k++){
          const a=pt(.19,y+dy*k/n,z+dz*k/n),b=pt(.19,y+dy*(k+1)/n,z+dz*(k+1)/n);
          g+=line(a,b,"#625b52",3.7)+line(a,b,k%2?"#f6f2df":"#a23935",2.8);
        }
      }
      tube(5.5,0,0,2,10);tube(8.5,0,0,2,10);tube(5.5,2,3,0,15);
      return g+'</g>';
    }
    for(const x of endsVisible)ladders+=handballGoal(x);
    for(const x of near?[0,L()]:endsVisible)if(!near||near(x,6,x+(x===0?2:-2),8,"Hoops"))ladders+=basket(P,x,7,x===0?1:-1,0,true);
    for(const y of near?[0,W()]:sidesVisible)for(const x of [6.15,18.45])if(!near||near(x-.65,y,x+.65,y+(y===0?1:-1),"Hoops"))ladders+=basket(P,x,y,0,y===0?1:-1,false);
    if(mode!=="back")for(const start of [1,9])for(let j=0;j<3;j++)ladder(.14,start+j*1.2,0,1.14);
    // +x leads to the entrance (north), y=0 is the long west wall.
    let orientation="";
    if(mode==="top"){
      for(const x of eastPanels)orientation+=polygon([P(x,14),P(x+1.6,14),P(x+1.6,13.88),P(x,13.88)],"#c39860","#967349",1);
      const north=P(24.6,7),south=P(0,7);
      function caption(x,y,angle,text){
        return '<text transform="translate('+x+' '+y+') rotate('+angle+')" text-anchor="middle" fill="#3f514b" font-family="Arial,sans-serif" font-size="13">'+text+'</text>';
      }
      orientation+=caption(510,28,0,"West · Sprossenwand")+caption(north[0]+20,north[1],90,"Nord · Eingang")+
        caption(510,519,0,"Ost · Holzfelder")+caption(south[0]-15,south[1],-90,"Süd");
    }else{
      orientation=svgText(38,24,mode==="front"?"Südwand · Westwand mit Sprossen":"Nordwand mit Eingang · Ostwand",14);
    }
    return walls+'<g transform="matrix('+matrix+')">'+floor+'</g>'+ladders+orientation;
  }
  function ceilingEquipment(P,mode,near=()=>true){
    const top=mode==="top";
    let drawing="";
    function ring(x,y,z,rx,ry){
      const [cx,cy]=P(x,y,z);
      return '<ellipse cx="'+cx+'" cy="'+cy+'" rx="'+rx+'" ry="'+ry+'" fill="none" stroke="#514637" stroke-width="2"/>';
    }
    // Four paired suspension points run across the hall; two straps share each station.
    const small=plan.preset==="small";
    const setting=plan.ringSide??(plan.Rings?"all":"off");
    for(const y of (small?[1.55,3.85,6.15,8.45]:[2.1,5.35,8.65,11.9])){
      const west=small?y>5:y<7;
      const side=west?"west":"east";
      if(setting!=="all"&&setting!==side)continue;
      const x=small?10.4:9.3,z=2.05;
      if(!near(x,y-.52,x+.12,y+.52,"ringSide-"+side))continue;
      drawing+='<g><title>Ringpaar</title>'+line(P(x,y-.52,4.85),P(x,y+.52,4.85),"#813f38",2.5);
      for(const sign of [-1,1]){
        const lateral=y+sign*.22;
        drawing+=line(P(x,y+sign*.44,4.82),P(x+.12,lateral,z),"#786e59",1.4);
        drawing+=ring(x+.12,lateral,z,top?3.3:3.9,top?2.8:5);
      }
      drawing+='</g>';
    }
    if(!plan.Ropes)return drawing;
    const x=small?16.8:15.3;
    if(!near(x,small?.3:8.65,x,small?4.9:13.85,"Ropes"))return drawing;
    drawing+='<g><title>Kletterseile auf Laufschiene</title>'+line(P(x,small?.3:13.85,4.8),P(x,small?4.9:8.65,4.8),"#893f37",3);
    for(let n=0;n<5;n++){
      const y=small?.5+n*1.05:13.15-n*1.1,z=.18;
      if(!near(x,y,x,y,"Ropes"))continue;
      const start=P(x,y,4.75),end=P(x+.08,y+.04,z);
      drawing+=line(start,end,"#ae9160",3.3)+ring(x+.08,y+.04,z,2.3,2);
    }
    drawing+='</g>';
    return drawing;
  }
  function outdoorFloor(P,mode,near=()=>true,requested=null){
    const station=!!requested;
    const d=site.dimensions,top=mode==="top",back=mode==="back";
    const white="#fff6e4",gold="#ffd17a",steel="#415a60";
    const plane=([x,y,w,h],z=0)=>[P(x,y,z),P(x+w,y,z),P(x+w,y+h,z),P(x,y+h,z)];
    const rect=(box,color)=>polygon(plane(box),color,"none");
    const path=(points,color,width=.78,dashed=false)=>
      '<polyline points="'+points.join(" ")+'" fill="none" stroke="'+color+'" stroke-width="'+width+'"'+(dashed?' stroke-dasharray="2.1 2.1"':'')+'/>';
    const arc=(project,x,y,r,start,end)=>Array.from({length:33},(_,i)=>{
      const a=start+(end-start)*i/32;
      return project(x+r*Math.cos(a),y+r*Math.sin(a));
    });
    function block(box,height,side,cap){
      const base=plane(box),roof=plane(box,height);
      let result="";
      if(!top)for(const j of back?[0,3]:[1,2]){
        const k=(j+1)%4;
        result+=polygon([base[j],base[k],roof[k],roof[j]],side,steel,.35);
      }
      return result+polygon(roof,cap,steel,.42);
    }
    const {visible,full,surrounds,trees,buildings}=outdoorFrame();
    let court="",fixtures="";
    for(const box of surrounds)court+=rect(box,"#99b580");
    for(const [a,b,w,h] of surrounds){
      for(const [x,y,l,t] of site.paths){
        const u=Math.max(a,x),v=Math.max(b,y);
        const width=Math.min(a+w,x+l)-u,height=Math.min(b+h,y+t)-v;
        if(width>0&&height>0)court+=rect([u,v,width,height],"#d7d4c9");
      }
    }
    if(visible.main){
      for(const box of site.decks){
        const [x,y,w,h]=box;
        court+=block(box,d.deckHeight,"#986c4d","#dcb486");
        for(let j=.35;j<h;j+=.35)court+=line(P(x,y+j,d.deckHeight),P(x+w,y+j,d.deckHeight),"#a87c59",.45);
      }
    }
    for(const box of site.stairs){
      const [x,y,w,h]=box;
      if(!surrounds.some(([a,b,l,t])=>x>=a&&x+w<=a+l&&y>=b&&y+h<=b+t))continue;
      court+=rect(box,"#ede6d9");
      for(let j=0;j<h;j+=.45)court+=line(P(x,y+j),P(x+w,y+j),"#978f81",.65);
    }
    if(visible.main)court+=rect(site.main,"#be5652");
    const [tx,ty,tw,th]=site.track.rect;
    if(visible.small&&visible.track){
      // The track crosses both sides of the small court. Trace the shared surface once.
      const [x,y,w]=areaRects.small,u=x+w,v=ty+th,end=tx+tw;
      const outline=[[x,y],[u,y],[u,ty],[end,ty],[end,v],[tx,v],[tx,ty],[x,ty]];
      court+=polygon(outline.map(([a,b])=>P(a,b)),"#b8514e","none");
    }else if(visible.small||visible.track){
      court+=rect(visible.small?areaRects.small:site.track.rect,"#b8514e");
    }
    if(visible.track){
      for(let i=0;i<=site.track.lanes;i++){
        const y=ty+i*th/site.track.lanes;
        if(visible.small&&i===site.track.lanes){
          // The yellow sideline supplies the shared segment at the same coordinate.
          const [x,,w]=site.small;
          court+=line(P(tx,y),P(x,y),white,.72)+line(P(x+w,y),P(tx+tw,y),white,.72);
        }else court+=line(P(tx,y),P(tx+tw,y),white,.72);
      }
      for(const x of site.track.ticks)court+=line(P(x,ty),P(x,ty+th),white,.62);
      for(const x of site.track.sprint)court+=line(P(x,ty),P(x,ty+th),white,.95);
    }
    if(visible.main){
      const [lx,ly,lw,lh,r]=site.loop;
      const loop=[];
      for(const [x,y,q] of [[lx+r,ly+r,2],[lx+lw-r,ly+r,3],[lx+lw-r,ly+lh-r,0],[lx+r,ly+lh-r,1]])
        loop.push(...arc(P,x,y,r,q*Math.PI/2,(q+1)*Math.PI/2));
      court+=path([...loop,loop[0]],"#f7c7b9",.85);
    }
    // Lokale Koordinaten: u quer zur Spielrichtung, v ab der jeweiligen Torlinie.
    function goal(at,size,slot){
      const [w,h,depth]=size;
      const a=at(-w/2,0),b=at(w/2,0);
      if(!near(...a,...b,slot))return;
      const pt=(u,v,z)=>P(...at(u,v),z);
      let mesh="";
      for(const u of [-w/2,w/2]){
        mesh+=polygon([pt(u,0,0),pt(u,-depth,0),pt(u,-depth*.55,h),pt(u,0,h)],"#ffffff45",steel,.55);
        mesh+=line(pt(u,0,0),pt(u,0,h),white,1.55);
      }
      for(let i=0;i<=w*3;i++){
        const u=i/3-w/2;
        mesh+=path([pt(u,-depth,0),pt(u,-depth*.55,h),pt(u,0,h)],white,.36);
      }
      mesh+=line(pt(-w/2,0,h),pt(w/2,0,h),steel,2.1)+line(pt(-w/2,0,h),pt(w/2,0,h),white,1.25);
      fixtures+=mesh;
    }
    function pitch(box,kind,slots){
      const [x,y,w,h]=box,across=kind==="hand",soccer=kind==="football";
      const breadth=across?w:h,length=across?h:w;
      const color=soccer?"#16633f":"#ffdf40";
      const marked=kind==="small"||(soccer?visible.football:visible.handball);
      if(marked)court+=polygon(plane(box),"none",color,1);
      for(const side of [0,1]){
        const at=(u,v)=>{
          const a=breadth/2+u,b=side?length-v:v;
          return across?[x+a,y+b]:[x+b,y+a];
        };
        const pt=(u,v,z=0)=>P(...at(u,v),z);
        goal(at,soccer?d.soccerGoal:d.handGoal,slots[side]);
        if(!marked)continue;
        if(!side)court+=line(pt(-breadth/2,length/2),pt(breadth/2,length/2),color,.74);
        if(soccer){
          // Die Kastenecken treffen die gestrichelten Handballbögen.
          const [width,depth]=d.footballBox,half=width/2;
          court+=path([pt(-half,0),pt(-half,depth),pt(half,depth),pt(half,0)],color,1);
          court+=line(pt(-breadth/2,d.footballCross),pt(breadth/2,d.footballCross),color,1);
          court+=path(arc(pt,0,0,d.footballArc,0,Math.PI),color,1);
        }else{
          const half=d.handGoal[0]/2;
          const radii=across?d.handArc:d.smallArc;
          radii.forEach((radius,j)=>{
            const start=Math.acos(Math.min(1,(breadth/2-half)/radius));
            court+=path([...arc(pt,half,0,radius,start,Math.PI/2),...arc(pt,-half,0,radius,Math.PI/2,Math.PI-start)],color,.8,!!j);
          });
          if(across)d.goalMarks.forEach((v,j)=>{const a=j?.5:.1;court+=line(pt(-a,v),pt(a,v),color,.86);});
          else if(near(...at(0,0),...at(0,2),"basket-"+(side?"b":"a"))){
            const z=d.basketHeight;
            fixtures+=line(pt(0,-1.1),pt(0,-1.1,z+.55),steel,1.5)+line(pt(0,-1.1,z+.55),pt(0,1,z+.55),steel,1.4);
            fixtures+=polygon([pt(-.9,1,z-.15),pt(.9,1,z-.15),pt(.9,1,z+1),pt(-.9,1,z+1)],white,steel,1);
            fixtures+=path(arc((u,v)=>pt(u,v,z),0,1.32,.26,0,Math.PI*2),"#da661e",1.25);
          }
        }
      }
    }
    if(visible.main){
      pitch(site.football,"football",["football-a","football-b"]);
      site.handball.forEach((box,i)=>pitch(box,"hand",i?["hand-b1","hand-b2"]:["hand-a1","hand-a2"]));
    }
    if(visible.small)pitch(site.small,"small",["small-a","small-b"]);
    if(visible.beach){
      court+=rect(site.sand,"#ebd3a5")+polygon(plane(site.beach),"none","#427392",1);
      const [bx,by,bw,bh]=site.beach,m=bx+bw/2,z=d.netHeight;
      const n0=by-.5,n1=by+bh+.5;
      const showNet=near(m,n0,m,n1,"beach-net");
      for(const y of [n0,n1])if(showNet||near(m,y,m,y,y===n0?"post-a":"post-b")){
        fixtures+=line(P(m,y),P(m,y,z),steel,2.6)+line(P(m,y),P(m,y,z),gold,1.6);
        fixtures+=polygon(plane([m-.18,y-.18,.36,.36],z),gold,steel,.6);
      }
      if(showNet){
        fixtures+=polygon([P(m,n0,z-1),P(m,n1,z-1),P(m,n1,z),P(m,n0,z)],"#32464c60",steel,.65);
        fixtures+=line(P(m,n0,z),P(m,n1,z),white,1);
      }
    }
    for(const [x,y,u,v,areas] of site.fences){
      if(!full&&!areas.some(key=>visible[key]))continue;
      const h=d.fenceHeight,count=Math.ceil(Math.hypot(u-x,v-y)/3);
      if(station&&!near(x,y,u,v))continue;
      let fence=line(P(x,y),P(u,v),steel,1);
      if(!top){
        fence+=polygon([P(x,y),P(u,v),P(u,v,h),P(x,y,h)],"#44605c1c",steel,.6);
        for(let i=0;i<=count;i++){
          const a=x+(u-x)*i/count,b=y+(v-y)*i/count;
          fence+=line(P(a,b),P(a,b,h),steel,.8);
        }
      }
      const segment='<g opacity="'+(top?.85:.46)+'">'+fence+'</g>';
      if(requested?.has("outdoor/fence"))fixtures+=segment;
      else court+=segment;
    }
    if(!station){
      for(const box of buildings){
        const [x,y,w,h,height]=box;
        const foreground=back?y===0&&w>h:h>w;
        let building=block(box,height,"#a2b3aa","#ccd3ce");
        if(!top&&!foreground)for(let k=2;k<height;k+=3){
          const a=w>h?P(x,y+h,k):P(x,y,k),b=w>h?P(x+w,y+h,k):P(x,y+h,k);
          building+=line(a,b,"#54727a",6)+line(a,b,"#dceae8",1);
        }
        court+='<g opacity="'+(!top&&foreground?.2:1)+'">'+building+'</g>';
      }
      for(const [x,y,radius] of trees){
        const [cx,cy]=P(x,y,d.treeHeight),size=radius*(top?scale():outdoorFrame()[back?-1:1].scale);
        if(!top)court+=line(P(x,y),[cx,cy],"#86644b",2);
        court+='<g opacity="'+(top?.28:.49)+'">';
        for(const [a,b,k,color] of [[0,0,1,"#356748"],[-.28,-.16,.71,"#528458"],[.24,-.31,.59,"#82a662"]])
          court+='<circle cx="'+(cx+a*size)+'" cy="'+(cy+b*size)+'" r="'+(size*k)+'" fill="'+color+'"/>';
        court+='</g>';
      }
    }
    return station?{court,fixtures}:court+fixtures;
  }
  function hallBackdrop(P,mode,layers,near){
    if(plan.preset==="outdoor")return outdoorFloor(P,mode,near);
    const architectural=mode==="architecture";
    return plan.preset==="event"?eventFloor(P,mode,near):plan.preset==="small"?smallFloor(P,mode,layers,near):plan.preset==="school"?schoolFloor(P,architectural?"front":mode,architectural,layers,near):polygon([P(0,0),P(40,0),P(40,20),P(0,20)],"#eed7ad","#987e52",2);
  }
  function setupDetail(i){
    if(i.kind==="hoop")return Object.keys(hoop.colors).find(k=>hoop.colors[k]===i.color)||i.color;
    if(i.kind==="box"){
      const parts=i.boxParts??Array(8).fill(true),n=parts.slice(0,7).filter(Boolean).length;
      return [n?n+" Kastenteile":"",parts[7]?"Deckel":""].filter(Boolean).join(" + ");
    }
    if(isRoll(i.kind))return {standing:"stehend gerollt",lying:"liegend gerollt",flat:"ausgerollt"}[i.rollPose||"standing"];
    if(["highJump","jumpPost","hurdle"].includes(i.kind))return Math.round(100*(i.kind==="hurdle"?i.height:i.barHeight??1.10))+" cm";
    if(isFullBars(i.kind)){
      const pads=i.kind==="bars1"?"Polster "+(i.padsFolded?"eingeklappt":"ausgeklappt"):"";
      const heights=i.joints?"Holmhöhen "+i.joints.map(v=>Math.round(v*100)).join("/")+" cm":"";
      return [pads,heights].filter(Boolean).join(" · ");
    }
    return "";
  }
  function components(items){
    return items.flatMap(i=>{
      if(i.kind!=="plasticRod"||!["slalom","hurdle"].includes(i.arrangement))return [i];
      const kinds=i.arrangement==="slalom"?["plasticRod","rodBase"]:["plasticRod","plasticRod","plasticRod","rodBase","rodBase","rodClip","rodClip"];
      return kinds.map(kind=>({...i,kind,arrangement:undefined,label:"",length:types[kind][1],width:types[kind][2],height:types[kind][3],color:kind===i.kind?i.color:types[kind][4]}));
    });
  }
  function legendItems(items,details=true){
    const unique=new Map();
    for(const item of components(items).filter(i=>physical(i.kind))){
      const combined=item.kind==="hoop"&&!details;
      const name=(combined?"":item.label)||types[item.kind][0],detail=combined?"":setupDetail(item);
      const key=JSON.stringify([item.kind,combined?"":item.color,name,detail]);
      if(!unique.has(key))unique.set(key,{item,name,detail,count:0});
      unique.get(key).count++;
    }
    const entries=[...unique.values()];
    const total=items.filter(i=>i.kind==="hoop").length;
    for(const e of entries)if(details&&e.item.kind==="hoop")e.detail+=" · insgesamt "+total;
    return entries;
  }
  function stationMap(items){
    const floor=hallBackdrop((x,y,z=0)=>camera(x,y,z,"top"),"top");
    const points=items.map(i=>camera(i.x,i.y,0,"top"));
    const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
    return '<svg viewBox="0 0 1020 540" width="172" height="90" aria-label="Lage der Station">'+floor+
      '<rect x="'+(Math.min(...xs)-14)+'" y="'+(Math.min(...ys)-14)+'" width="'+(Math.max(...xs)-Math.min(...xs)+28)+'" height="'+(Math.max(...ys)-Math.min(...ys)+28)+'" rx="8" fill="#087754" fill-opacity=".26" stroke="#07583e" stroke-width="8"/>'+
      points.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="7" fill="#07583e"/>').join("")+'</svg>';
  }
  function legendIcon(item,x=0,y=0){
    const icon=model({...item,x:0,y:0,z:0,end:0,angle:0,label:""},"front",false);
    return '<svg class="legendIcon" x="'+x+'" y="'+y+'" width="40" height="22" aria-hidden="true">'+icon+'</svg>';
  }
  function objectLabels(items,mode){
    if(!options.labels)return "";
    const placed=[];
    return items.map(i=>{
      const [x,y]=camera(i.x,i.y,i.z+i.height,mode);
      const name=i.label||types[i.kind][0];
      const width=name.length*6.6+12;
      const left=Math.max(2,Math.min(1018-width,x-width/2));
      let top=Math.max(2,y-22);
      while(placed.some(b=>left<b.right&&left+width>b.left&&top<b.top+16&&top+16>b.top))top+=17;
      placed.push({left,right:left+width,top});
      return line([x,y],[Math.max(left,Math.min(x,left+width)),top+8],"#68756f",.8)+
        '<rect x="'+left+'" y="'+top+'" width="'+width+'" height="16" rx="4" fill="white" stroke="#c7cfc9"/>'+svgText(left+6,top+12,name,11);
    }).join("");
  }
  // Conservative prisms bound the supported models. A separating plane can
  // prove an order for every shared camera ray, even for an open model.
  // Intersecting prisms alone never establish an occlusion.
  function depthPrism(item,mode){
    const l=item.length??types[item.kind][1],w=item.width??types[item.kind][2];
    const a=item.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    const schoolBox=item.kind==="box"&&(item.schoolDevice||plan.preset==="school");
    const halfLength=schoolBox?Math.max(.65,l/2):l/2;
    const halfWidth=schoolBox?Math.max(.465,w/2):item.kind==="bench"&&!item.schoolDevice&&plan.preset!=="school"?w*.75:w/2;
    const points=[],pixels=[];
    for(const u of [-1,1])for(const v of [-1,1])for(const dz of [0,item.height]){
      const x=item.x+u*halfLength*c-v*halfWidth*s,y=item.y+u*halfLength*s+v*halfWidth*c;
      const z=(item.z+item.end)/2+(item.end-item.z)*u*halfLength/l+dz;
      points.push([x,y,z]);pixels.push(camera(x,y,z,mode));
    }
    const slope=(item.end-item.z)/l;
    return {points,axes:[[c,s,0],[-s,c,0],[-slope*c,-slope*s,1]],
      left:Math.min(...pixels.map(p=>p[0])),right:Math.max(...pixels.map(p=>p[0])),
      top:Math.min(...pixels.map(p=>p[1])),bottom:Math.max(...pixels.map(p=>p[1]))};
  }
  const dot3=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  function viewRay(mode){
    const origin=camera(0,0,0,mode);
    const [x,y,z]=[[1,0,0],[0,1,0],[0,0,1]].map(p=>camera(...p,mode).map((v,k)=>v-origin[k]));
    const det=x[0]*y[1]-y[0]*x[1];
    return [(y[0]*z[1]-z[0]*y[1])/det,(z[0]*x[1]-x[0]*z[1])/det,1];
  }
  function separatedOrder(a,b,ray){
    if(a.top>b.bottom||b.top>a.bottom)return 0;
    let order=0;
    for(const normal of [...a.axes,...b.axes]){
      const direction=dot3(normal,ray);
      if(Math.abs(direction)<1e-8)continue;
      let aMin=Infinity,aMax=-Infinity,bMin=Infinity,bMax=-Infinity;
      for(let j=0;j<8;j++){
        const av=dot3(normal,a.points[j]),bv=dot3(normal,b.points[j]);
        aMin=Math.min(aMin,av);aMax=Math.max(aMax,av);bMin=Math.min(bMin,bv);bMax=Math.max(bMax,bv);
      }
      const side=aMax<=bMin+1e-8?-1:bMax<=aMin+1e-8?1:0;
      if(!side)continue;
      const relation=side*Math.sign(direction);
      if(order&&order!==relation)return 0; // No shared ray can cross both prisms.
      order=relation;
    }
    return order;
  }
  const depthKinds=new Set(["mat","pad","landing","box","beam","bench","cheese"]);
  const solidKinds=new Set(["horse","shortHorse","buckSmall","buckLarge","miniTramp","trampoline","reuther"]);
  function sortSpatialLayers(layers,mode){
    const anchorDepth=i=>camera(i.x,i.y,0,mode)[1];
    // Only complete spatial ties need a canonical visual key. Persisted IDs
    // distinguish instances after all their rendering properties agree.
    const keys=new Map();
    function key(layer){
      if(!keys.has(layer)){
        const item=layer.item;
        const values=Object.keys(item).sort().filter(k=>!["moveOrder","id","group","stationName","task","locked","label"].includes(k)&&!stationFields.some(([key])=>key===k)).map(k=>[k,item[k]]);
        keys.set(layer,JSON.stringify([values,layer.part,item.id]));
      }
      return keys.get(layer);
    }
    layers.sort((a,b)=>Number(b.item.kind==="zone")-Number(a.item.kind==="zone")||
      anchorDepth(a.anchor)-anchorDepth(b.anchor)||Math.min(a.anchor.z,a.anchor.end)-Math.min(b.anchor.z,b.anchor.end)||
      (key(a)<key(b)?-1:key(a)>key(b)?1:0));
    const nodes=layers.map((layer,index)=>({layer,index,after:[],incoming:0}));
    const netPresent=layers.some(l=>l.item.kind==="volleyball");
    const candidates=nodes.filter(n=>(netPresent&&(solidKinds.has(n.layer.item.kind)||isRoll(n.layer.item.kind)||foldCount(n.layer.item.kind)))||n.layer.bounds||depthKinds.has(n.layer.item.kind)||(isRoll(n.layer.item.kind)&&n.layer.item.rollPose==="flat"));
    if(candidates.length<2)return layers;
    for(const n of candidates)n.volume=depthPrism(n.layer.bounds??n.layer.item,mode);
    candidates.sort((a,b)=>a.volume.left-b.volume.left);
    const ray=viewRay(mode);
    for(let i=0;i<candidates.length;i++){
      const a=candidates[i];
      for(let j=i+1;j<candidates.length;j++){
        const b=candidates[j];
        if(b.volume.left>a.volume.right)break;
        const ownBars=a.layer.item===b.layer.item&&isFullBars(a.layer.item.kind);
        const relation=ownBars?Math.sign(a.layer.part-b.layer.part):separatedOrder(a.volume,b.volume,ray);
        if(!relation)continue;
        const far=relation<0?a:b,near=relation<0?b:a;
        far.after.push(near);near.incoming++;
      }
    }
    if(!nodes.some(n=>n.incoming))return layers;
    const ordered=[];
    while(ordered.length<nodes.length){
      // A cycle needs split surfaces. Keep a reproducible fallback inside
      // the unresolved remainder until the surface pass is available.
      const next=nodes.find(n=>!n.done&&n.incoming===0)||nodes.find(n=>!n.done);
      next.done=true;ordered.push(next.layer);
      for(const near of next.after)near.incoming--;
    }
    return ordered;
  }
  let matMaskSequence=0;
  function maskMatBehindPads(drawing,mat,pads,mode){
    // Along a camera ray, the higher point is closer. Project the volume of
    // each pad above the mat surface to hide only the overlapping pixels.
    const level=Math.max(mat.z,mat.end)+mat.height;
    let silhouette="";
    for(const pad of pads){
      const angle=pad.angle*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
      const l=pad.length??types.pad[1],w=pad.width??types.pad[2];
      const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>{
        const x=u*l/2,y=v*w/2,z=u<0?pad.z:pad.end;
        return [pad.x+x*c-y*s,pad.y+x*s+y*c,z];
      });
      const base=corners,top=corners.map(([x,y,z])=>[x,y,z+pad.height]);
      for(const face of [top,base,...base.map((p,j)=>[p,base[(j+1)%4],top[(j+1)%4],top[j]])]){
        const outline=[];
        for(let j=0;j<face.length;j++){
          const a=face[j],b=face[(j+1)%face.length];
          if(a[2]>level)outline.push(camera(...a,mode));
          if((a[2]>level)!==(b[2]>level)){
            const t=(level-a[2])/(b[2]-a[2]);
            outline.push(camera(a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),level,mode));
          }
        }
        if(outline.length>=3)silhouette+=polygon(outline,"black","none");
      }
    }
    if(!silhouette)return drawing;
    const id="matOcclusion"+(++matMaskSequence);
    return '<defs><mask id="'+id+'" maskUnits="userSpaceOnUse" x="-1020" y="-540" width="3060" height="1620"><rect x="-1020" y="-540" width="3060" height="1620" fill="white"/>'+silhouette+'</mask></defs><g mask="url(#'+id+')">'+drawing+'</g>';
  }
  function collectPanel(layers,x,y,svg){
    const anchor={kind:"panel",x,y,z:0,end:0};
    layers.push({item:anchor,anchor,svg});
  }
  function drawObjects(items,mode,edit,panels=[]){
    const layers=[...panels];
    for(const item of items){
      if(mode!=="top"&&isFullBars(item.kind)){
        const parts=[];
        const selection=model(item,mode,edit,null,parts);
        if(edit&&(item.id===selected||multi.has(item.id)))parts[0].svg=selection+parts[0].svg;
        layers.push(...parts);
      }else if(mode!=="top"&&item.kind==="highJump"){
        const angle=item.angle*Math.PI/180;
        for(const part of [-2.025,"bar",2.025]){
          const offset=part==="bar"?0:part;
          const anchor={...item,x:item.x+offset*Math.cos(angle),y:item.y+offset*Math.sin(angle)};
          const bar=item.barHeight??1.10;
          const bounds=part==="bar"?{...anchor,length:4,width:.03,z:item.z+bar-.03,end:item.end+bar-.03,height:.03}:null;
          layers.push({item,anchor,part,bounds});
        }
      }else layers.push({item,anchor:item,part:null});
    }
    const ordered=mode==="top"?layers.sort((a,b)=>Number(b.item.kind==="zone")-Number(a.item.kind==="zone")||
      (a.anchor.moveOrder||0)-(b.anchor.moveOrder||0)||a.anchor.z-b.anchor.z):sortSpatialLayers(layers,mode);
    const pads=items.filter(i=>i.kind==="pad");
    return ordered.map(({item,part,svg})=>{
      if(svg)return svg;
      const drawing=model(item,mode,edit,part);
      return mode!=="top"&&item.kind==="mat"&&pads.length?maskMatBehindPads(drawing,item,pads,mode):drawing;
    }).join("");
  }
  function scene(mode,edit=false){
    const P=(x,y,z=0)=>camera(x,y,z,mode);
    const architectural=mode==="architecture";
    const panels=[];
    let s=hallBackdrop(P,mode,panels);
    if(architectural){
      const footprint=[[0,0],[L(),0],[L(),W()],[0,W()]];
      const outline=z=>footprint.map(([x,y])=>P(x,y,z));
      const cap=outline(0),base=outline(-.55);
      let stage='<defs><radialGradient id="studioPaper"><stop stop-color="#fffdf6"/><stop offset="1" stop-color="#d6dfdb"/></radialGradient><linearGradient id="windowLight" x2="0" y2="1"><stop stop-color="#fff7d9" stop-opacity=".52"/><stop offset="1" stop-color="#fff7da" stop-opacity=".04"/></linearGradient><linearGradient id="modelGlass" x2=".35" y2="1"><stop stop-color="#9dbabd"/><stop offset=".55" stop-color="#e8f3eb"/><stop offset="1" stop-color="#bdd5d5"/></linearGradient><linearGradient id="modelDaylight" x2=".75" y2="1"><stop stop-color="#493722" stop-opacity=".22"/><stop offset=".32" stop-color="#fff7dc" stop-opacity=".32"/><stop offset="1" stop-color="#e3b678" stop-opacity=".12"/></linearGradient><filter id="modelSoft" x="-25%" y="-80%" width="150%" height="260%"><feGaussianBlur stdDeviation="3"/></filter></defs>';
      stage+='<rect width="1020" height="540" fill="url(#studioPaper)"/>';
      stage+='<g transform="translate(8 14)" filter="url(#modelSoft)" opacity=".20">'+polygon(base,"#484237","none")+'</g>';
      for(const j of [1,2]){
        const k=(j+1)%4;
        stage+=polygon([cap[j],cap[k],base[k],base[j]],j===1?"#a6957b":"#c3b49b","none");
      }
      s=stage+s;
    }
    const displayed=plan.items.filter(inView);
    if(edit||options.zones)for(const i of displayed)if(i.kind==="zone")s+=model(i,mode,edit);
    if(options.grid){
      const boxes=outdoors()&&!outdoorFrame().full?outdoorFrame().boxes:[[0,0,L(),W()]];
      for(const [a,b,w,h] of boxes){
        for(let x=Math.floor(a)+1;x<a+w;x++)s+=line(P(x,b),P(x,b+h),"#d2bb96",.7);
        for(let y=Math.floor(b)+1;y<b+h;y++)s+=line(P(a,y),P(a+w,y),"#d2bb96",.7);
      }
    }
    if(!["school","small","event","outdoor"].includes(plan.preset)){
    s+=polygon([P(.3,.3),P(39.7,.3),P(39.7,19.7),P(.3,19.7)],"none","white",2)+line(P(20,.3),P(20,19.7),"white",2);
    const ring=Array.from({length:64},(_,k)=>P(20+3*Math.cos(k*Math.PI/32),10+3*Math.sin(k*Math.PI/32)));
    s+=polygon(ring,"none","white",2);
    }
    const shown=displayed.filter(i=>i.kind!=="zone"&&(physical(i.kind)||edit||({station:options.stations,arrow:options.paths,player:options.teams})[i.kind]));
    if(architectural){
      let shadows="";
      for(const i of shown.filter(o=>physical(o.kind))){
        const a=i.angle*Math.PI/180,l=(i.length??types[i.kind][1])/2,w=(i.width??types[i.kind][2])/2;
        const offset=.1+(i.height+i.z)*.18;
        const shape=[[-l,-w],[l,-w],[l,w],[-l,w]].map(([x,y])=>
          P(i.x+x*Math.cos(a)-y*Math.sin(a)+offset,i.y+x*Math.sin(a)+y*Math.cos(a)+offset));
        shadows+=polygon(shape,"#433b30","none");
      }
      s+='<g opacity=".24" filter="url(#modelSoft)">'+shadows+'</g>';
    }
    const schoolHall=["school","small"].includes(plan.preset);
    const setup=schoolHall?fixedSetup(P,undefined,mode==="top"?null:panels):"";
    s+=drawObjects(shown,mode,edit,panels);
    if(schoolHall)s+=setup+ceilingEquipment(P,mode);
    if(edit||options.stations)s+=stationLabels(mode);
    if(!edit)s+=objectLabels([...displayed.filter(i=>i.kind==="zone"&&options.zones),...shown],mode);
    return s;
  }
  function svg(content,height=540){return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1020 '+height+'" width="1020" height="'+height+'" style="height:auto" role="img" aria-label="Hallenaufbau">'+content+'</svg>';}
  let outdoorDrawingBounds;
  function fitOutdoorEditor(){
    const surface=el("Scene"),image=surface.firstElementChild;
    if(!surface.classList.contains("hallOutdoorFit")||!image||!outdoorDrawingBounds)return;
    const width=surface.clientWidth;
    if(!width)return;
    const top=surface.getBoundingClientRect().top+window.scrollY;
    const bottomGap=12+(document.getElementById("mobileNavigation")?.offsetHeight??0);
    const height=Math.max(170,Math.floor(window.innerHeight-top-bottomGap));
    surface.style.setProperty("--hall-outdoor-height",height+"px");
    const {x,y,width:w,height:h}=outdoorDrawingBounds;
    const pad=9,scale=Math.min(Math.max(1,width-2*pad)/w,Math.max(1,height-2*pad)/h)*hallZoom;
    const vWidth=width/scale,vHeight=height/scale;
    image.setAttribute("viewBox",[x+(w-vWidth)/2,y+(h-vHeight)/2,vWidth,vHeight].join(" "));
  }
  function drawEditorScene(drawing){
    const surface=el("Scene");
    surface.classList.toggle("hallOutdoorFit",outdoors());
    surface.innerHTML=svg(drawing);
    const image=surface.firstElementChild;
    if(outdoors()){
      image.style.removeProperty("height");
      // Keep the pointer-to-metre mapping stable during move, resize and zone creation.
      if(!drag||!outdoorDrawingBounds)outdoorDrawingBounds=image.getBBox();
      fitOutdoorEditor();
    }else if(hallZoom!==1){
      const w=1020/hallZoom,h=540/hallZoom;
      image.setAttribute("viewBox",[(1020-w)/2,(540-h)/2,w,h].join(" "));
    }
  }
  function draw(){
    const mode=el("Camera").value,i=item();
    for(const button of el("CameraButtons").querySelectorAll("button"))button.setAttribute("aria-pressed",button.dataset.camera===(mode==="top"?"top":"front"));
    el("Perspective").disabled=mode==="top";
    el("ZoomValue").value=Math.round(hallZoom*100)+" %";
    el("ZoomOut").disabled=hallZoom===1;el("ZoomIn").disabled=hallZoom===2.5;
    let drawing=scene(mode,true);
    if(i&&inView(i)&&mode==="top"){
      const locked=selectionLocked();
      const [x,y]=camera(i.x,i.y,0,mode),a=(i.angle+(planDirection()<0?180:0))*Math.PI/180,r=(i.length??types[i.kind][1])*scale()/2+22;
      const u=Math.max(16,Math.min(912,x+r*Math.cos(a))),v=Math.max(16,Math.min(523,y+r*Math.sin(a)));
      if(!locked)drawing+=line([x,y],[u,v],"#164c99",1)+'<g data-turn="1" style="cursor:grab"><circle cx="'+u+'" cy="'+v+'" r="12" fill="#164c99"/><text x="'+u+'" y="'+(v+6)+'" text-anchor="middle" fill="white" font-size="19">↻</text></g>';
      const label=locked?"Sperre aufheben":"Position sperren";
      drawing+='<g data-lock="1" transform="translate('+(u+30)+' '+v+')" style="cursor:pointer"><title>'+label+'</title><circle r="12" fill="'+(locked?"#215747":"#fff")+'" stroke="#215747"/><g fill="none" stroke="'+(locked?"white":"#215747")+'" stroke-width="1.8"><rect x="-5" y="-1" width="10" height="8" rx="1.5"/><path d="'+(locked?"M-3 -1v-3a3 3 0 0 1 6 0v3":"M-3 -1v-4a3 3 0 0 1 6 0")+'"/></g></g>';
      for(const [action,offset,title,path,color] of [
        ["duplicate",60,"Auswahl duplizieren","M-5 -6h8v3 M-6 -5v8h3 M-2 -2h8v8h-8z","#215747"],
        ["delete",90,"Auswahl löschen","M-6 -4h12 M-2 -6h4 M-4 -2l1 8h6l1-8 M-1 0v4 M2 0v4","#993f36"]
      ]){
        if(locked&&action==="delete")continue;
        drawing+='<g data-action="'+action+'" transform="translate('+(u+offset)+' '+v+')" style="cursor:pointer"><title>'+title+'</title><circle r="12" fill="white" stroke="'+color+'"/><path d="'+path+'" fill="none" stroke="'+color+'" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></g>';
      }
    }
    if(i?.kind==="zone"&&inView(i)&&!selectionLocked()&&mode==="top"){
      for(const sx of [-1,1])for(const sy of [-1,1]){
        const p=zoneCorner(i,sx,sy),[x,y]=camera(p.x,p.y,0,mode);
        drawing+='<g data-resize="'+sx+','+sy+'" style="cursor:crosshair"><rect x="'+(x-9)+'" y="'+(y-9)+'" width="18" height="18" fill="transparent"/><rect x="'+(x-4)+'" y="'+(y-4)+'" width="8" height="8" fill="white" stroke="#164c99" stroke-width="2"/></g>';
      }
    }
    drawEditorScene(drawing);
  }
  function members(id){
    const i=plan.items.find(o=>o.id===id);
    return i?.group?plan.items.filter(o=>o.group===i.group):i?[i]:[];
  }
  function inspector(){
    const chosenItems=selection();
    el("NewStation").disabled=!chosenItems.length;
    el("TemplateNew").disabled=!templateSources(chosenItems).length;
    for(const entry of el("Stations").querySelectorAll(".hallStationEntry")){
      const active=chosenItems.length===Number(entry.dataset.count)&&chosenItems.every(o=>o.group===entry.dataset.group);
      entry.firstElementChild.setAttribute("aria-pressed",active);
    }
    const panel=el("Inspector");panel.replaceChildren();
    if(!plan.items.length){panel.textContent="Wähle ein Gerät für deinen ersten Aufbau.";return;}
    function field(name,input,target=panel){
      const label=document.createElement("label"),unit=name.match(/ \((m|cm|°)\)$/);
      if(unit&&input.type==="number"){
        const wrap=document.createElement("span"),suffix=document.createElement("span");
        wrap.className="hallMeasure";suffix.textContent=unit[1];suffix.setAttribute("aria-hidden","true");
        input.setAttribute("aria-label",name);
        wrap.append(input,suffix);label.append(name.slice(0,unit.index),wrap);
      }else label.append(name,input);
      target.append(label);
    }
    function section(name,body){
      if(!body.children.length)return;
      const group=document.createElement("section"),title=document.createElement("h3");
      title.textContent=name;group.append(title,body);panel.append(group);
    }
    const actions=document.createElement("div"),config=document.createElement("div"),geometry=document.createElement("div");
    actions.className="hallInspectorActions";geometry.className="hallInspectorGeometry";
    function action(name,fn){
      const icons={"Position sperren":"lock","Sperre aufheben":"unlock","Station erstellen":"station","Station bearbeiten":"edit",
        "Horizontal verteilen":"swap","Vertikal verteilen":"vertical","Gruppieren":"group",
        "Gruppierung aufheben":"ungroup","Duplizieren":"copy","Entfernen":"trash"};
      const b=document.createElement("button");b.innerHTML=uiIcon(icons[name]);b.append(name);b.onclick=fn;
      if(name==="Entfernen")b.className="hallDanger";
      actions.append(b);
    }
    const list=document.createElement("select");list.add(new Option("Objekt wählen",""));
    plan.items.forEach((i,n)=>list.add(new Option((n+1)+". "+types[i.kind][0]+(i.label?" · "+i.label:""),i.id)));
    list.value=selected||"";list.onchange=()=>{multi.clear();selected=list.value;for(const o of members(selected))multi.add(o.id);render();};field("Auswahl",list);
    const i=item();if(!i)return;
    const chosen=plan.items.filter(o=>o.id===selected||multi.has(o.id));
    const locked=selectionLocked();
    const info=document.createElement("div"),name=document.createElement("strong"),dimensions=document.createElement("small");
    info.className="hallDeviceInfo";name.textContent=chosen.length>1?chosen.length+" Objekte ausgewählt":types[i.kind][0];
    const meters=new Intl.NumberFormat("de-AT",{minimumFractionDigits:2,maximumFractionDigits:2});
    if(chosen.length<=1)dimensions.textContent=meters.format(i.length??types[i.kind][1])+" × "+meters.format(i.width??types[i.kind][2])+" m";
    const text=document.createElement("span");
    text.append(name,dimensions);
    const icon=chosen.length>1?null:deviceRows.get(i.kind)?.firstElementChild.querySelector("svg");
    if(icon)info.append(icon.cloneNode(true));
    else info.insertAdjacentHTML("beforeend",uiIcon("group"));
    info.append(text);panel.prepend(info);
    action(locked?"Sperre aufheben":"Position sperren",toggleLock);
    const station=i.stationName&&chosen.every(o=>o.group===i.group)?i:null;
    action(station?"Station bearbeiten":"Station erstellen",()=>openStationDialog(station));
    if(locked){section("Aktionen",actions);return;}
    const configField=(name,input)=>field(name,input,config);
    function choice(title,values,current,apply){
      const select=document.createElement("select");
      for(const [key,name] of values)select.add(new Option(name,key));
      select.value=current;select.onchange=()=>change(()=>apply(select.value));configField(title,select);
    }
    if(i.kind==="plasticRod"||i.kind.startsWith("club")){
      const pole=i.kind==="plasticRod",length=types[i.kind][1],width=types[i.kind][2];
      choice("Aufstellung",pole?[["flat","Einzelstange"],["slalom","Slalomstange mit Fuß"],["hurdle","Steckhürde"]]:[["flat","Liegend"],["standing","Stehend"]],i.arrangement??"flat",value=>{
        i.arrangement=value;i.height=value==="flat"?width:length;
        i.length=value==="flat"||value==="hurdle"?length:pole?.23:width;i.width=value==="flat"?width:pole?.23:width;
      });
      if(i.arrangement==="hurdle")choice("Querlatte",Array.from({length:11},(_,n)=>[String((n+1)/10),(n+1)*10+" cm"]),String(i.crossHeight??.6),v=>i.crossHeight=Number(v));
    }
    const sizes=sharedEquipment[i.kind]?.sizes;
    if(sizes)choice("Größe / Variante",Object.keys(sizes).map(k=>[k,k]),i.ballSize??Object.keys(sizes)[0],k=>{
      i.ballSize=k;i.width=i.height=sizes[k];i.length=i.kind==="ballAmerican"?sizes[k]*1.6:sizes[k];
    });
    if(i.kind==="agilityLadder"||i.kind==="stepper"){
      const ladder=i.kind==="agilityLadder",key=ladder?"length":"height",select=document.createElement("select");
      const values=ladder?[2,4,6,8,10]:[.10,.15,.20];
      for(const value of values)select.add(new Option(ladder?value+" m":Math.round((value-.10)/.05)+" Erhöhungen",String(value)));
      select.value=String(i[key]??types[i.kind][ladder?1:3]);
      select.onchange=()=>change(()=>{i[key]=Number(select.value);});
      configField(ladder?"Auslegelänge":"Aufbau",select);
    }
    if(i.kind==="landing"){
      const side=document.createElement("select");
      side.add(new Option("Blau","blue"));
      side.add(new Option("Beige · strukturiert","beige"));
      side.value=i.beigeUp?"beige":"blue";
      side.onchange=()=>change(()=>{i.beigeUp=side.value==="beige";});
      configField("Oberseite",side);
    }
    if(i.kind==="hurdle"){
      const pose=document.createElement("select");pose.add(new Option("Niedrig · 60 cm","low"));pose.add(new Option("Hoch · 110 cm","high"));
      pose.value=i.height<1?"low":"high";
      pose.onchange=()=>change(()=>{const low=pose.value==="low";i.height=low?.60:1.10;i.width=low?1.10:.60;});
      configField("Aufstellung der Hürde",pose);
    }
    if(foldCount(i.kind)){
      const pose=i.foldPose??"stack";
      function update(values){change(()=>{
        Object.assign(i,values);
        const {length,width,height}=foldingPanels(i);
        Object.assign(i,{length,width,height});
      });}
      const variant=document.createElement("select");
      const longKind=i.kind==="foldGold"?"foldGold":"foldBlue";
      variant.add(new Option(types[longKind][0],longKind));variant.add(new Option("Kurz","foldMat"));
      if(["foldRed","foldPairs","foldMulti"].includes(i.kind))variant.add(new Option(types[i.kind][0],i.kind));
      variant.value=i.kind;variant.onchange=()=>{const kind=variant.value;update({kind,color:types[kind][4],tilts:Array.from({length:foldCount(kind)},(_,k)=>i.tilts?.[k]??0)});};configField("Matte",variant);
      const select=document.createElement("select");
      for(const [key,label] of [["stack","Gefaltet · liegend"],["flat","Ausgebreitet"],["fan","Fächer · stehend"],["custom","Einzelelemente neigen"]])select.add(new Option(label,key));
      select.value=pose;select.onchange=()=>update({foldPose:select.value});configField("Aufbauform",select);
      if(pose==="fan"){
        for(const [key,label,min,max,initial] of [["opening","Öffnung",15,165,70],["curve","Biegung",-120,120,0]]){
          const slider=document.createElement("input"),out=document.createElement("output"),wrap=document.createElement("span");
          Object.assign(slider,{type:"range",min,max,step:5,value:i[key]??initial});slider.setAttribute("aria-label",label);
          slider.oninput=()=>out.textContent=slider.value+"°";slider.oninput();
          slider.onchange=()=>update({[key]:Number(slider.value)});wrap.append(slider,out);configField(label,wrap);
        }
      }
      if(pose==="custom"){
        const angles=i.tilts??Array(foldCount(i.kind)).fill(0);
        angles.forEach((angle,k)=>{
          const picker=document.createElement("select");
          for(const n of [-90,-60,-30,0,30,60,90])picker.add(new Option(n===0?"Flach":n+"°",String(n)));
          picker.value=String(angle);picker.onchange=()=>{const tilts=[...angles];tilts[k]=Number(picker.value);update({tilts});};configField("Element "+(k+1),picker);
        });
      }
    }
    const schoolBox=i.kind==="box" && (i.schoolDevice||plan.preset==="school");
    if(schoolBox){
      const parts=i.boxParts??Array(8).fill(true);
      const group=document.createElement("fieldset"),legend=document.createElement("legend");
      legend.textContent="Kastenteile · "+Math.round(i.height*100)+" cm";group.append(legend);
      group.className="hallBoxParts";
      const countLabel=document.createElement("label"),picker=document.createElement("select");
      countLabel.className="boxCount";
      for(let n=parts[7]?0:1;n<=7;n++)picker.add(new Option(String(n),String(n)));
      picker.value=String(parts.slice(0,7).filter(Boolean).length);
      picker.onchange=()=>applyParts(parts.map((on,k)=>k===7?on:k<Number(picker.value)));
      countLabel.append("Holzteile von unten",picker);group.append(countLabel);
      function applyParts(next){change(()=>{
        const count=next.slice(0,7).filter(Boolean).length;
        Object.assign(i,{boxParts:next,z:0,end:0,height:count*.99/7+(next[7]?.11:0),
          length:next[7]?1.30:1.25,width:Math.max(next[7]?.50:0,count?.93*(1-.49*next.indexOf(true)/7):0)});
      });}
      for(const index of [7,6,5,4,3,2,1,0]){
        const label=document.createElement("label"),input=document.createElement("input");
        input.type="checkbox";input.checked=parts[index];
        input.disabled=input.checked && parts.filter(Boolean).length===1;
        label.className="boxLayer"+(index===7?" boxLid":"");
        label.style.setProperty("--inset",(index===7?5:index)*1.6+"%");
        input.onchange=()=>{const next=[...parts];next[index]=input.checked;applyParts(next);};
        label.append(input,index===7?"Schokolade (Deckel)":"Teil "+(index+1)+(index===0?" (unten)":""));
        group.append(label);
      }
      config.append(group);
    }
    if(isRoll(i.kind)){
      const pose=document.createElement("select");
      for(const [value,text] of [["standing","Eingerollt · stehend"],["lying","Eingerollt · liegend"],["flat","Ausgerollt"]])pose.add(new Option(text,value));
      pose.value=i.rollPose||"standing";
      pose.onchange=()=>change(()=>{
        const d=types[i.kind][1];i.rollPose=pose.value;
        i.length=pose.value==="flat"?(i.kind==="rollLong"?12:9):pose.value==="lying"?2:d;
        i.width=pose.value==="flat"?2:d;
        i.height=pose.value==="flat"?.035:pose.value==="lying"?d:2;
      });configField("Lage der Rollmatte",pose);
    }
    function numeric(label,key,min,max){
      const n=document.createElement("input");Object.assign(n,{type:"number",min,max,step:"any",value:i[key]});
      n.onchange=()=>{if(!n.value||!n.checkValidity()){n.reportValidity();n.value=i[key];return;}
        change(()=>{i[key]=Number(n.value);if(key==="z"&&i.kind!=="bench")i.end=i.z;});};field(label,n,geometry);
    }
    const jump=i.kind==="highJump"||i.kind==="jumpPost";
    if(jump){
      const input=document.createElement("input");Object.assign(input,{type:"number",min:20,max:245,step:1,value:Math.round((i.barHeight??1.10)*100)});
      input.onchange=()=>{if(input.value&&input.checkValidity())change(()=>i.barHeight=input.valueAsNumber/100);else {input.reportValidity();input.value=Math.round((i.barHeight??1.10)*100);}};
      configField(i.kind==="highJump"?"Lattenhöhe (cm)":"Auflagenhöhe (cm)",input);
    }
    numeric("Drehung (°)","angle",-360,360);
    if(i.kind==="zone"){numeric("Länge (m)","length",.25,zoneLimits()[0]);numeric("Breite (m)","width",.25,zoneLimits()[1]);}
    else if(!schoolBox)numeric(i.kind==="bench"?"Höhe Ende A (m)":"Unterkante (m)","z",0,8);
    if(i.kind==="bench")numeric("Höhe Ende B (m)","end",0,8);
    if(isFullBars(i.kind)){
      if(i.kind==="bars1"){
        const pads=document.createElement("select");
        pads.add(new Option("Ausgeklappt","open"));
        pads.add(new Option("Eingeklappt","folded"));
        pads.value=i.padsFolded?"folded":"open";
        pads.onchange=()=>change(()=>{i.padsFolded=pads.value==="folded";});
        configField("Bodenpolster",pads);
      }
      const note=document.createElement("small");
      note.textContent="Freie Holmhöhen für die Planung. Die mechanische Höchststellung ist noch nicht vermessen.";
      config.append(note);
      const joints=i.joints??Array(4).fill(Math.max(1.2,i.height));
      joints.forEach((value,k)=>{
        const n=document.createElement("input");Object.assign(n,{type:"number",min:1.2,max:8,step:"any",value});
        n.onchange=()=>{if(!n.value||!n.checkValidity()){n.reportValidity();n.value=value;return;}
          change(()=>{i.joints=[...joints];i.joints[k]=Number(n.value);i.height=Math.max(...i.joints);});};
        configField("Holm "+(k<2?1:2)+" · Gelenk "+(k%2?"B":"A")+" (m)",n);
      });
    }else if(physical(i.kind)&&!sharedEquipment[i.kind]&&i.kind!=="hoop"&&!isRoll(i.kind)&&!foldCount(i.kind)&&!jump&&!schoolBox&&i.kind!=="hurdle")numeric("Gerätehöhe (m)","height",.01,8);
    if(i.kind==="zone"||i.kind==="station"||i.kind==="player"){
      const t=document.createElement("input");t.maxLength=30;t.value=i.label;t.onchange=()=>change(()=>i.label=t.value);configField("Beschriftung",t);
    }
    const colors={Rot:"#c84242",Orange:"#e47e28",Gelb:"#eac238",Grün:"#41904b",Türkis:"#219d98",Blau:"#4386ce",Violett:"#8052b4",Rosa:"#d06797",Braun:"#906749",Grau:"#697780"};
    const palette=document.createElement("div");palette.className="hallColors";
    const available=sharedEquipment[i.kind]?.colors??(i.kind==="hoop"?hoop.colors:i.kind==="cone"?{Dunkelrot:types.cone[4],"Blasses Orange":"#edb894","Blasses Gelb":"#eddfa3"}:colors);
    for(const [name,color] of Object.entries(available)){
      const b=document.createElement("button");b.title=name;b.setAttribute("aria-label",name);
      b.setAttribute("aria-pressed",String(i.color===color));b.style.setProperty("--swatch",color);
      b.onclick=()=>change(()=>i.color=i.kind!=="hoop"&&physical(i.kind)&&i.color===color?types[i.kind][4]:color);palette.append(b);
    }
    section("Geometrie",geometry);section("Konfiguration",config);
    if((!sharedEquipment[i.kind]||sharedEquipment[i.kind].colors)&&!["foldRed","foldPairs","foldMulti"].includes(i.kind))section("Farbe",palette);
    if(chosen.length>=3){
      for(const [axis,text] of [["x","Horizontal verteilen"],["y","Vertikal verteilen"]]){
        action(text,()=>change(()=>distribute(chosen,axis)));
      }
    }
    if(chosen.length>1&&(!i.group||chosen.some(o=>o.group!==i.group))){
      action("Gruppieren",()=>change(()=>{const group=crypto.randomUUID();for(const o of chosen)o.group=group;}));
    }
    if(chosen.some(o=>o.group)){
      action("Gruppierung aufheben",()=>change(()=>{for(const o of chosen)clearStation(o);}));
    }
    action("Duplizieren",()=>paste(selection()));
    action("Entfernen",removeSelection);
    section("Aktionen",actions);
  }
  let overview=true,archive=false;
  const previews=new Map();
  function home(){
    overview=true;archive=false;page=0;
    el("HomeStatus").textContent="";
  }
  function thumbnail(p){
    const {title,notes,createdAt,updatedAt,archived,...visual}=p;
    const key=JSON.stringify(visual);
    if(previews.get(p.id)?.key===key)return previews.get(p.id).url;
    const current=plan;
    try{
      plan=fitEventPlan(structuredClone(p));
      const url="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg(scene("top")));
      if(previews.size>=96)previews.delete(previews.keys().next().value);
      previews.set(p.id,{key,url});
      return url;
    }finally{plan=current;}
  }
  const hallNames={school:"Turnsaal groß",small:"Turnsaal klein",event:"Veranstaltungshalle",outdoor:"Außensportplatz (vorläufig)"};
  const hallDate=new Intl.DateTimeFormat("de-AT",{dateStyle:"medium"});
  const hallCollator=new Intl.Collator("de-AT",{numeric:true,sensitivity:"base"});
  const pageSize=24;
  let page=0,renameId=null,listView=false;
  try{listView=localStorage.getItem("biondek.hall.view")==="list";}catch{}
  const dateValue=(p,field)=>Date.parse(p[field])||0;
  function openPlan(p){
    adopt(p);overview=false;render();
    if (matchMedia("(max-width: 960px)").matches) el("Present").click();
  }
  async function managePlan(edit){
    el("HomeStatus").textContent="";
    try{await writes;await commit(edit);return true;}
    catch(error){el("HomeStatus").textContent=error.message;return false;}
  }
  function editPlanName(p){
    renameId=p?.id??null;
    el("PlanDialogTitle").textContent=p?"Plan umbenennen":"Neuer Plan";
    el("PresetField").hidden=!!p;
    el("PlanName").setCustomValidity("");
    el("PlanName").value=p?.title??hallNames[el("Preset").value];
    el("PlanDialog").showModal();el("PlanName").select();
  }
  el("Preset").onchange=()=>{el("PlanName").value=hallNames[el("Preset").value];};
  el("PlanName").oninput=()=>el("PlanName").setCustomValidity("");
  el("PlanDialog").querySelector("form").onsubmit=async e=>{
    if(e.submitter?.value==="cancel")return;
    e.preventDefault();
    const input=el("PlanName"),title=input.value.trim();
    if(!title){input.setCustomValidity("Bitte gib einen Plannamen ein.");input.reportValidity();return;}
    el("PlanDialog").close();
    if(renameId){
      const id=renameId;
      await managePlan(data=>{
        const stored=data.hallPlans?.find(p=>p.id===id);
        if(stored&&stored.title!==title){stored.title=title;stored.updatedAt=new Date().toISOString();}
      });
    }else{
      overview=false;adopt();plan.preset=el("Preset").value;
      if(plan.preset==="event")plan.arenaBoundary=true;
      plan.title=title;save();render();
    }
  };
  function renderGallery(plans){
    const active=plans.filter(p=>!p.archived).length;
    el("ActiveTab").textContent="Aktiv ("+active+")";
    el("ArchiveTab").textContent="Archiv ("+(plans.length-active)+")";
    for(const [id,pressed] of [["ActiveTab",!archive],["ArchiveTab",archive],["CardsView",!listView],["ListView",listView]])el(id).setAttribute("aria-pressed",pressed);
    const query=el("Search").value.trim().toLocaleLowerCase("de"),filter=el("Filter").value,sort=el("Sort").value;
    const visible=plans.map((p,index)=>({p,index})).filter(({p})=>!!p.archived===archive&&
      (!filter||p.preset===filter)&&p.title.toLocaleLowerCase("de").includes(query));
    visible.sort((a,b)=>(sort==="name"?hallCollator.compare(a.p.title,b.p.title):dateValue(b.p,sort)-dateValue(a.p,sort))||b.index-a.index);
    const pages=Math.max(1,Math.ceil(visible.length/pageSize));
    page=Math.min(page,pages-1);
    el("Pages").hidden=pages===1;el("Prev").disabled=page===0;el("Next").disabled=page===pages-1;
    el("PageInfo").textContent="Seite "+(page+1)+" von "+pages;
    const gallery=el("Gallery");
    gallery.classList.toggle("hallList",listView);gallery.replaceChildren();
    for(const {p} of visible.slice(page*pageSize,(page+1)*pageSize)){
      const card=document.createElement("article");
      const open=document.createElement("button"),img=document.createElement("img");
      img.src=thumbnail(p);img.alt="";img.loading="lazy";img.className="libPreview";
      const title=document.createElement("strong"),hall=document.createElement("small"),date=document.createElement("small"),body=document.createElement("span");
      title.textContent=p.title;hall.textContent=hallNames[p.preset]??"Standardhalle";
      date.textContent=dateValue(p,"updatedAt")?hallDate.format(new Date(p.updatedAt)):"Änderungsdatum unbekannt";
      body.className="libCardBody";body.append(title,hall,date);
      open.className="hallPlanCard";open.append(img,body);
      open.onclick=()=>openPlan(p);
      const menu=document.createElement("details"),toggle=document.createElement("summary"),actions=document.createElement("div");
      menu.className="hallPlanMenu";toggle.textContent="⋯";toggle.setAttribute("aria-label","Aktionen für "+p.title);
      menu.append(toggle,actions);menu.ontoggle=()=>{
        if(menu.open)for(const other of gallery.querySelectorAll("details[open]"))if(other!==menu)other.open=false;
      };
      for(const [label,action] of [
        ["Öffnen",()=>openPlan(p)],
        ["Umbenennen",()=>editPlanName(p)],
        ["Duplizieren",async()=>{
          const id=crypto.randomUUID();
          if(await managePlan(data=>{
            const stored=data.hallPlans?.find(o=>o.id===p.id);
            if(!stored)return;
            const now=new Date().toISOString();
            data.hallPlans.push({...structuredClone(stored),id,title:stored.title.slice(0,92)+" (Kopie)",archived:false,createdAt:now,updatedAt:now});
          })){
            const copy=state.hallPlans?.find(o=>o.id===id);
            if(copy)openPlan(copy);
          }
        }],
        [p.archived?"Wiederherstellen":"Archivieren",()=>managePlan(data=>{
          const stored=data.hallPlans?.find(o=>o.id===p.id);
          if(stored)stored.archived=!p.archived;
        })],
        ["Löschen",async()=>{
          if(!confirm('„'+p.title+'“ endgültig löschen?'))return;
          if(await managePlan(data=>{
            const index=data.hallPlans?.findIndex(o=>o.id===p.id)??-1;
            if(index>=0)data.hallPlans.splice(index,1);
          }))previews.delete(p.id);
        }]
      ]){
        const button=document.createElement("button");button.textContent=label;
        button.onclick=()=>{menu.open=false;toggle.focus();action();};actions.append(button);
      }
      card.append(open,menu);gallery.append(card);
    }
    if(!visible.length)gallery.textContent=query||filter?"Keine passenden Hallenpläne.":archive?"Das Archiv ist leer.":"Hier erscheinen deine gespeicherten Hallenpläne.";
  }
  el("Back").onclick=()=>{home();render();};
  function showArchive(value){archive=value;page=0;render();}
  el("ActiveTab").onclick=()=>showArchive(false);
  el("ArchiveTab").onclick=()=>showArchive(true);
  for(const id of ["Search","Filter","Sort"])el(id).oninput=()=>{page=0;render();};
  function setListView(value){
    listView=value;
    try{localStorage.setItem("biondek.hall.view",value?"list":"cards");}catch{}
    render();
  }
  el("CardsView").onclick=()=>setListView(false);
  el("ListView").onclick=()=>setListView(true);
  el("Prev").onclick=()=>{page--;render();};
  el("Next").onclick=()=>{page++;render();};
  document.addEventListener("click",e=>{
    if(!e.target.closest?.(".hallPlanMenu"))for(const menu of el("Gallery").querySelectorAll("details[open]"))menu.open=false;
  });
  el("Gallery").addEventListener("keydown",e=>{
    if(e.key!=="Escape")return;
    const menu=e.target.closest("details[open]");
    if(menu){menu.open=false;menu.querySelector("summary").focus();}
  });
  const hallInventory=hallCatalog.inventory;
  const inventoryFor=preset=>preset==="outdoor"?{hoop:hallInventory.school.hoop}:hallInventory[preset];
  function stockFor(kind,inventory){
    if(sharedEquipment[kind])return Number.isInteger(sharedEquipment[kind].stock)?sharedEquipment[kind].stock:null;
    return inventory?.[kind];
  }
  function render(){
    if(!state)return;
    const plans=state.hallPlans||[];
    el("Home").hidden=!overview;el("Editor").hidden=overview;
    if(overview){renderGallery(plans);return;}
    if(!pending&&!drag){const stored=plans.find(p=>p.id===plan.id);
      if(stored&&JSON.stringify(stored)!==base)adopt(stored);
      else if(!stored&&(base!==null||(!plan.items.length&&plans.length)))adopt(plans[0]);
    }
    el("Areas").hidden=!outdoors();
    if(outdoors()){
      const {visible,boxes}=outdoorFrame();
      for(const input of el("Areas").querySelectorAll("input")){
        input.checked=visible[input.value];
        input.disabled=areaKeys.includes(input.value)?input.checked&&boxes.length===1:!visible.main;
      }
    }
    el("Fixed").hidden=!["school","small","event"].includes(plan.preset);
    for(const key of ["RingWest","RingEast","Ropes"])el(key).parentElement && (el(key).parentElement.hidden=plan.preset==="event");
    const school=plan.preset==="school",small=plan.preset==="small",inventory=inventoryFor(plan.preset);
    const used=new Map();
    for(const obj of components(plan.items))used.set(obj.kind,(used.get(obj.kind)||0)+1);
    for(const row of deviceRows.values()){
      const [button,star]=row.children;
      const kind=button.dataset.kind,listed=Object.hasOwn(hallInventory.school,kind);
      const external=!sharedEquipment[kind]&&kind!=="hoop"&&physical(kind) && ((school && !listed)||(small&&!Object.hasOwn(inventory,kind))||(!school&&!small&&listed));
      const key=external?"external":paletteGroups.find(([, , pattern])=>pattern?.test(kind))?.[0]??"signs";
      const parent=deviceGroups.get(key).rows;
      if(row.parentElement!==parent)parent.append(row);
      star.innerHTML=uiIcon("star");
      star.setAttribute("aria-pressed",favorites.has(kind));
      star.setAttribute("aria-label","Favorit: "+types[kind][0]);
      star.title=(favorites.has(kind)?"Aus Favoriten entfernen: ":"Zu Favoriten hinzufügen: ")+types[kind][0];
      button.querySelector(".hallDeviceName").textContent=kind==="box"&&(school||listed&&external)?"Kasten":types[kind][0];
      const qty=button.querySelector(".hallQty"),count=stockFor(kind,inventory);
      const amount=used.get(kind)||0;
      qty.textContent=sharedEquipment[kind]&&!count?amount+" / "+(sharedEquipment[kind].stock??"?"):count?amount+"/"+count:"";qty.hidden=!count&&!sharedEquipment[kind];
      qty.classList.toggle("overStock",!!count&&amount>count);
      qty.title=kind==="hoop"?"Im Plan / gemeinsamer Schulbestand":"Im Plan / Hallenbestand";
      button.title=button.querySelector(".hallDeviceName").textContent;
      button.setAttribute("aria-pressed",String(tool===kind));
    }
    renderDeviceGroups();
    el("Undo").disabled=!history.length;el("Redo").disabled=!redo.length;
    el("LargeSetup").hidden=!school&&!small;
    el("SmallSetup").hidden=!small;
    for(const key of ["BarsNorth","BarsSouth","WestLadder"])el(key).parentElement.hidden=!small;
    for(const n of [1,2]){
      const foot=southEnd(n),roll=el("SouthRoll"+n);
      el("SouthEnd"+n).value=foot??"";
      roll.disabled=foot===null;
      roll.value=plan["SouthRoll"+n]??50;
    }
    for(let i=1;i<=4;i++){
      const height=el("ReckHeight"+i);
      height.value=plan["ReckHeight"+reckSlot(i)]||"middle";
      height.disabled=!plan["Reck"+reckSlot(i)];
      el("Reck"+i).checked=!height.disabled;
    }
    el("NetCross").parentElement.hidden=!school&&!small;
    el("NetDouble").parentElement.hidden=!school;
    for(const [key,section] of [["LadderSouth","südlichen"],["LadderNorth","nördlichen"]]){
      const label=el(key).parentElement;
      label.hidden=!school&&!small;
      label.lastChild.textContent=small?" Sprossenwand · "+section+" Mittelteil ausklappen":" Westwand · "+section+" Abschnitt ausklappen";
    }
    el("NetCross").checked=plan.Net==="cross";
    el("NetDouble").checked=plan.Net==="double";
    for(const key of ["BarsNorth","BarsSouth"])el(key).checked=barsOpen(key);
    for(const key of ["Ropes","Hoops","WestLadder","LadderSouth","LadderNorth"])el(key).checked=!!plan[key];
    const choices=plans.filter(p=>!p.archived||p.id===plan.id);
    if(!choices.some(p=>p.id===plan.id))choices.push(plan);
    el("Plans").replaceChildren(...choices.map(p=>new Option(p.title,p.id)));el("Plans").value=plan.id;
    el("Title").value=plan.title;el("Notes").value=plan.notes;
    const ringSide=plan.ringSide??(plan.Rings?"all":"off");
    el("RingWest").checked=["all","west"].includes(ringSide);
    el("RingEast").checked=["all","east"].includes(ringSide);
    if(!el("TemplatesPanel").hidden)templatePalette();
    stationList();el("Cards").disabled=!stationGroups().length;
    draw();inspector();
  }
  function distribute(items,axis){
    const ordered=[...items].sort((a,b)=>a[axis]-b[axis]);
    const start=ordered[0][axis],step=(ordered.at(-1)[axis]-start)/(ordered.length-1);
    ordered.slice(1,-1).forEach((o,index)=>o[axis]=start+(index+1)*step);
  }
  function setSidebarPanel(name){
    for(const button of el("SidebarContent").querySelectorAll("[data-panel]")){
      const active=button.dataset.panel===name;
      button.setAttribute("aria-pressed",active);
      el(button.dataset.panel+"Panel").hidden=!active;
    }
    if(name==="Templates")templatePalette();
  }
  for(const button of el("SidebarContent").querySelectorAll("[data-panel]"))button.onclick=()=>setSidebarPanel(button.dataset.panel);
  el("TemplateSearch").oninput=templatePalette;
  el("TemplateFilter").onchange=el("TemplateSort").onchange=templatePalette;
  el("NewStation").onclick=()=>openStationDialog();
  el("AllStationCards").onclick=()=>openStationPrint();
  el("CancelStation").onclick=()=>el("StationDialog").close();
  function openStationDialog(info=null){
    const ids=info?null:selection().map(o=>o.id);
    if(!info&&!ids.length)return;
    editingStation={plan:plan.id,group:info?.group,ids};
    el("StationHeading").textContent=info?"Station bearbeiten":"Station erstellen";
    el("StationSubmit").textContent=info?"Änderungen speichern":"Station erstellen";
    el("StationName").value=info?.stationName??"";
    el("StationName").setCustomValidity("");
    el("StationTask").value=info?.task??"";
    for(const [key,field] of stationFields)el(field).value=info?.[key]??"";
    const choices=el("FixtureChoices");choices.replaceChildren();
    for(const slot of hallCatalog.fixtures[plan.preset]||[]){
      const ref=plan.preset+"/"+slot,label=document.createElement("label"),input=document.createElement("input");
      input.type="checkbox";input.value=ref;input.checked=fixtureRefs(info).includes(ref);
      label.append(input,hallLibrary.fixtureLabel(ref)+(hallLibrary.active(plan,ref)?"":" · inaktiv"));choices.append(label);
    }
    el("StationAsTemplate").checked=false;
    el("StationDialog").showModal();
  }
  el("StationName").oninput=()=>el("StationName").setCustomValidity("");
  el("StationForm").onsubmit=e=>{
    e.preventDefault();
    const title=el("StationName").value.trim();
    if(!title){
      el("StationName").setCustomValidity("Bitte gib einen Stationsnamen ein.");
      el("StationName").reportValidity();return;
    }
    const edit=editingStation;
    if(!edit||plan.id!==edit.plan){el("StationDialog").close();return;}
    const items=plan.items.filter(o=>edit.group?o.group===edit.group:edit.ids.includes(o.id));
    if(!items.length){el("StationDialog").close();return;}
    const group=edit.group??crypto.randomUUID();
    const values={group,stationName:title,task:el("StationTask").value,stationFixtures:Array.from(el("FixtureChoices").querySelectorAll(":checked"),c=>c.value)};
    for(const [key,field] of stationFields)values[key]=el(field).value;
    const template=el("StationAsTemplate").checked?{
      id:crypto.randomUUID(),title,notes:values.task,updatedAt:new Date().toISOString(),
      items:items.map(o=>({...structuredClone(o),...values,locked:false}))
    }:undefined;
    el("StationDialog").close();editingStation=null;
    setSidebarPanel("Stations");
    change(()=>{for(const o of items)Object.assign(o,values);},template);
  };
  function stationPreview(items){
    const points=items.map(o=>camera(o.x,o.y,0,"top"));
    const margin=Math.max(...items.map(o=>Math.hypot(o.length??types[o.kind][1],o.width??types[o.kind][2])/2))*scale()+10;
    const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
    const view=[Math.min(...xs)-margin,Math.min(...ys)-margin,Math.max(...xs)-Math.min(...xs)+2*margin,Math.max(...ys)-Math.min(...ys)+2*margin];
    return '<svg viewBox="'+view.join(" ")+'" aria-hidden="true">'+items.map(o=>model(o,"top",false)).join("")+'</svg>';
  }
  function stationList(){
    const box=el("Stations"),groups=stationGroups();box.replaceChildren();
    el("AllStationCards").disabled=!groups.length;
    if(!groups.length)box.textContent="Noch keine Station im Aufbau.";
    groups.forEach((items,index)=>{
      const info=items.find(o=>o.stationName),id=info.group;
      const row=document.createElement("article"),pick=document.createElement("button"),menu=document.createElement("details");
      row.className="hallStationEntry";row.dataset.group=id;row.dataset.count=items.length;pick.className="hallStationPick";
      const names=document.createElement("span"),title=document.createElement("strong"),count=document.createElement("small");
      title.textContent=(index+1)+". "+info.stationName;
      count.textContent=items.length+(items.length===1?" Gerät":" Geräte");
      names.append(title,count);pick.innerHTML=stationPreview(items);pick.append(names);
      pick.onclick=()=>{multi.clear();items.forEach(o=>multi.add(o.id));selected=info.id;tool=null;render();
        el("Stations").querySelectorAll(".hallStationPick")[index]?.focus();};
      const summary=document.createElement("summary"),actions=document.createElement("div");
      summary.innerHTML=uiIcon("dots");summary.title="Stationsaktionen";summary.setAttribute("aria-label","Aktionen für "+info.stationName);
      menu.className="hallStationMenu";menu.append(summary,actions);
      menu.ontoggle=()=>{
        if(menu.open)for(const other of box.querySelectorAll("details[open]"))if(other!==menu)other.open=false;
      };
      function action(label,icon,click,disabled=false){
        const b=document.createElement("button");b.innerHTML=uiIcon(icon);b.append(label);b.disabled=disabled;
        b.onclick=()=>{menu.open=false;summary.focus();click();};actions.append(b);
      }
      function move(delta){
        const ids=groups.map(g=>g[0].group);
        [ids[index],ids[index+delta]]=[ids[index+delta],ids[index]];
        change(()=>plan.stationOrder=ids);
        el("Stations").querySelectorAll("summary")[index+delta]?.focus();
      }
      action("Bearbeiten","edit",()=>openStationDialog(info));
      action("Stationskarte drucken","print",()=>openStationPrint(id));
      action("Nach oben","up",()=>move(-1),index===0);
      action("Nach unten","down",()=>move(1),index===groups.length-1);
      action("Station aufheben","ungroup",()=>change(()=>{
        for(const o of items)clearStation(o);
        plan.stationOrder=(plan.stationOrder??[]).filter(group=>group!==id);
        multi.clear();selected=null;
      }));
      row.append(pick,menu);box.append(row);
    });
  }
  function templateSources(items=selection()){
    const current=items.find(o=>o.id===selected),sources=[];
    const station=items.find(o=>o.group&&o.stationName);
    if(station&&items.every(o=>o.group===station.group)&&members(station.id).length===items.length){
      sources.push({label:"Station · "+station.stationName,title:station.stationName,notes:station.task??"",items});
    }
    if(current&&physical(current.kind)&&(items.length===1||sources.length)){
      const title=types[current.kind][0];
      const device={...current};
      clearStation(device);
      sources.push({label:"Einzelgerät · "+title,title,notes:"",items:[device]});
    }
    return sources;
  }
  function templateKind(template){
    return template.items.length>1||template.items.some(o=>o.stationName)?"station":"device";
  }
  let templateEdit=null;
  function openTemplateDialog(action,template=null){
    const fromSelection=action==="create"||action==="update",sources=fromSelection?templateSources():[];
    if(fromSelection&&!sources.length){
      el("TemplateStatus").textContent="Wähle ein Einzelgerät oder eine vollständige Station im Hallenplan aus.";
      return;
    }
    templateEdit={action,template,sources};
    const titles={create:"Vorlage speichern",rename:"Vorlage umbenennen",update:"Vorlage aktualisieren",remove:"Vorlage löschen"};
    el("TemplateHeading").textContent=titles[action];
    el("TemplateSubmit").textContent=action==="remove"?"Löschen":action==="update"?"Aufbau ersetzen":"Speichern";
    el("TemplateContext").textContent=action==="update"?'Der ausgewählte Aufbau ersetzt die Vorlage „'+template.title+'“.':
      action==="remove"?'„'+template.title+'“ löschen? Bereits eingefügte Aufbauten bleiben erhalten.':"";
    el("TemplateContext").hidden=!el("TemplateContext").textContent;
    el("TemplateSourceField").hidden=!fromSelection;
    el("TemplateSource").replaceChildren(...sources.map((s,index)=>new Option(s.label,index)));
    const name=el("TemplateName"),showName=action==="create"||action==="rename";
    el("TemplateNameField").hidden=!showName;
    name.disabled=!showName;
    name.value=template?.title??sources[0]?.title??"";
    name.setCustomValidity("");
    el("TemplateDialog").showModal();
    if(showName)name.select();
  }
  el("TemplateNew").onclick=()=>openTemplateDialog("create");
  el("TemplateCancel").onclick=()=>el("TemplateDialog").close();
  el("TemplateName").oninput=()=>el("TemplateName").setCustomValidity("");
  el("TemplateSource").onchange=()=>{
    if(templateEdit.action==="create")el("TemplateName").value=templateEdit.sources[el("TemplateSource").value].title;
  };
  async function writeTemplate(edit,message){
    el("TemplateStatus").classList.remove("hallTemplateWarning");
    try{
      await commit(data=>edit(data.hallTemplates??=[]));
      el("TemplateStatus").textContent=message;
    }catch(error){el("TemplateStatus").textContent=error.message;}
  }
  function verifyTemplate(list,template){
    const index=list.findIndex(t=>t.id===template.id);
    if(index<0||JSON.stringify(list[index])!==JSON.stringify(template))throw Error("Die Vorlage wurde inzwischen geändert. Öffne das Menü erneut.");
    return index;
  }
  el("TemplateForm").onsubmit=e=>{
    e.preventDefault();
    const {action,template,sources}=templateEdit;
    const name=el("TemplateName"),title=name.value.trim();
    if(!name.disabled&&!validText(title)){
      name.setCustomValidity("Gib einen Vorlagennamen ein.");name.reportValidity();return;
    }
    const source=sources[el("TemplateSource").value],updatedAt=new Date().toISOString();
    const snapshot=source?{notes:source.notes,items:source.items.map(o=>({...o,locked:false}))}:null;
    el("TemplateDialog").close();
    writeTemplate(list=>{
      if(action==="create"){list.push({id:crypto.randomUUID(),title,updatedAt,...snapshot});return;}
      const index=verifyTemplate(list,template);
      if(action==="remove"){list.splice(index,1);return;}
      list[index]=action==="rename"?{...template,title,updatedAt}:{...template,...snapshot,updatedAt};
    },{create:"Vorlage gespeichert.",rename:"Vorlage umbenannt.",update:"Vorlage aktualisiert.",remove:"Vorlage gelöscht."}[action]);
  };
  function insertTemplate(template,target){
    if(!template.items.length)return;
    const inventory=inventoryFor(plan.preset),counts=new Map(),warnings=[];
    for(const o of components(template.items))if(physical(o.kind))counts.set(o.kind,(counts.get(o.kind)||0)+1);
    for(const [kind,count] of counts){
      const stock=stockFor(kind,inventory),total=components(plan.items).filter(o=>o.kind===kind).length+count;
      if(stock===undefined)warnings.push(types[kind][0]+(inventory?" fehlt im Hallenbestand":" ohne hinterlegten Hallenbestand"));
      else if(stock!==null&&total>stock)warnings.push(types[kind][0]+" "+total+"/"+stock);
    }
    const exceeds=(axis,limit)=>{
      const values=template.items.map(o=>o[axis]);
      return Math.max(...values)-Math.min(...values)>limit;
    };
    if(exceeds("x",L())||exceeds("y",W()))warnings.push("Der Aufbau ragt bei unveränderten Geräteabständen über die Halle hinaus.");
    paste(template.items,target);
    el("TemplateStatus").textContent=warnings.length?"Eingefügt. Hinweise zum Aufbau: "+warnings.join(" · "):"Vorlage eingefügt.";
    el("TemplateStatus").classList.toggle("hallTemplateWarning",!!warnings.length);
  }
  function templatePalette(){
    const box=el("Templates"),query=el("TemplateSearch").value.trim().toLocaleLowerCase("de");
    const kind=el("TemplateFilter").value,recent=el("TemplateSort").value==="recent";
    const templates=(state.hallTemplates??[]).filter(t=>t.title.toLocaleLowerCase("de").includes(query)&&(!kind||templateKind(t)===kind));
    templates.sort((a,b)=>(recent?dateValue(b,"updatedAt")-dateValue(a,"updatedAt"):0)||hallCollator.compare(a.title,b.title));
    box.replaceChildren();
    for(const template of templates){
      const row=document.createElement("article"),preview=document.createElement("div"),meta=document.createElement("div");
      const title=document.createElement("strong"),count=document.createElement("small"),insert=document.createElement("button");
      const menu=document.createElement("details"),summary=document.createElement("summary"),actions=document.createElement("div");
      row.className="hallTemplateCard";row.dataset.template=template.id;
      preview.className="hallTemplatePreview";preview.draggable=!!template.items.length;
      if(template.items.length){
        const drawing=drawObjects(template.items,"front",false)
          .replaceAll('id="','id="tpl-'+template.id+'-').replaceAll("url(#","url(#tpl-"+template.id+"-");
        preview.innerHTML='<svg aria-hidden="true"><g>'+drawing+'</g></svg>';
      }
      preview.ondragstart=e=>{
        e.dataTransfer.setData("application/x-biondek-station",template.id);
        el("Camera").value="top";draw();
      };
      meta.className="hallTemplateMeta";title.textContent=template.title;
      const n=template.items.filter(o=>physical(o.kind)).length;
      count.textContent=(templateKind(template)==="device"?"Einzelgerät":"Station")+" · "+n+(n===1?" Gerät":" Geräte");
      meta.append(title,count);
      insert.className="hallTemplateInsert";insert.textContent="Einfügen";
      insert.setAttribute("aria-label",template.title+" einfügen");
      insert.disabled=!template.items.length;
      insert.onclick=()=>{insertTemplate(template,insertionCenter());
        box.querySelector('[data-template="'+template.id+'"] .hallTemplateInsert')?.focus();};
      menu.className="hallTemplateMenu";summary.innerHTML=uiIcon("dots");
      summary.setAttribute("aria-label","Aktionen für "+template.title);summary.title="Vorlagenaktionen";
      menu.ontoggle=()=>{
        if(menu.open)for(const other of box.querySelectorAll("details[open]"))if(other!==menu)other.open=false;
      };
      function action(label,icon,click){
        const button=document.createElement("button");
        button.innerHTML=uiIcon(icon);button.append(label);
        button.onclick=()=>{menu.open=false;summary.focus();click();};actions.append(button);
      }
      action("Umbenennen","edit",()=>openTemplateDialog("rename",template));
      action("Duplizieren","copy",()=>writeTemplate(list=>{
        const current=list[verifyTemplate(list,template)];
        list.push({...structuredClone(current),id:crypto.randomUUID(),title:current.title.slice(0,92)+" (Kopie)",updatedAt:new Date().toISOString()});
      },"Vorlage dupliziert."));
      action("Mit Auswahl aktualisieren","swap",()=>openTemplateDialog("update",template));
      action("Löschen","trash",()=>openTemplateDialog("remove",template));
      menu.append(summary,actions);row.append(preview,meta,insert,menu);box.append(row);
      const svg=preview.firstElementChild;
      if(svg){
        const b=svg.firstElementChild.getBBox(),margin=Math.max(4,Math.max(b.width,b.height)*.06);
        svg.setAttribute("viewBox",[b.x-margin,b.y-margin,b.width+2*margin,b.height+2*margin].join(" "));
      }
    }
    if(!box.children.length)box.textContent=query||kind?"Keine passenden Vorlagen.":"Noch keine Vorlage gespeichert.";
  }
  function point(ev){
    const surface=el("Scene").firstElementChild,p=new DOMPoint(ev.clientX,ev.clientY).matrixTransform(surface.getScreenCTM().inverse());
    return {x:center().x+planDirection()*(p.x-510)/scale(),y:center().y+planDirection()*(p.y-270)/scale()};
  }
  const snapSteps=[5,10,25,50,100];
  function snapCoordinate(n){
    const cm=snapSteps[Number(el("SnapStep").value)];
    return Math.round(n*100/cm)*cm/100;
  }
  function updateSnapControl(){
    const slider=el("SnapStep"),cm=snapSteps[Number(slider.value)];
    slider.disabled=!el("Snap").checked;
    slider.title="Rasterschrittweite: "+cm+" cm";
  }
  el("SnapStep").oninput=updateSnapControl;
  el("Snap").onchange=updateSnapControl;
  updateSnapControl();
  const zoneLimits=()=>plan.preset==="outdoor"?site.size:[40,20];
  function place(n,limit){return Math.max(0,Math.min(limit,el("Snap").checked?snapCoordinate(n):n));}
  function add(kind,p,size){
    if(!Object.hasOwn(types,kind)||!inView(p))return;
    const i={id:crypto.randomUUID(),kind,x:place(p.x,L()),y:place(p.y,W()),z:0,end:0,height:kind==="bench"&&plan.preset==="school"?.38:types[kind][3],angle:0,color:kind==="bench"&&plan.preset==="school"?"#cb964f":types[kind][4],
      label:kind==="station"?String(1+plan.items.filter(i=>i.kind==="station").length):""};
    if(kind==="box"||kind==="bench")i.schoolDevice=true;
    if(kind==="bench"){i.height=.38;i.color="#cb964f";}
    if(kind==="box"){i.length=1.30;i.width=.93;}
    if(kind==="zone")Object.assign(i,size??{length:4,width:3});
    recent=[kind,...recent.filter(k=>k!==kind)].slice(0,5);storePalette();
    change(()=>{multi.clear();plan.items.push(i);selected=i.id;tool=null;});
  }
  for(const key of ["RingWest","RingEast"])el(key).onchange=()=>change(()=>{
    const west=el("RingWest").checked,east=el("RingEast").checked;
    plan.ringSide=west&&east?"all":west?"west":east?"east":"off";
    plan.Rings=west&&east;
  });
  const uiPaths={
    undo:'m9 6-5 5 5 5 M4 11h11a4 4 0 0 1 0 8h-1',
    redo:'m15 6 5 5-5 5 M20 11H9a4 4 0 0 0 0 8h1',
    magnet:'m6 16 4 4 8-8a5.66 5.66 0 0 0-8-8l-8 8 4 4 8-8a.01.01 0 0 1 0 0 M5 9l4 4m0 0 4 4',
    minus:'M21 21l-4.3-4.3 M12 10H8',
    plus:'M21 21l-4.3-4.3 M12 10H8m2-2v4',
    fit:'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5',
    sidebar:'M3 4h18v16H3z M9 4v16m7-11-3 3 3 3',
    edit:'m4 16-1 5 5-1L20 8l-4-4L4 16m10-10 4 4',
    up:'M12 20V4m-6 6 6-6 6 6',
    down:'M12 4v16m-6-6 6 6 6-6',
    lock:'M6 11h12v10H6z M8 11V7a4 4 0 0 1 8 0v4',
    unlock:'M6 11h12v10H6z M8 11V7a4 4 0 0 1 7.5-2',
    station:'M4 4h16v16H4z M8 12h8m-4-4v8',
    vertical:'m8 7 4-4 4 4m-4-4v18m-4-4 4 4 4-4',
    group:'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5 M8 8h8v8H8z',
    ungroup:'M3 3h7v7H3z M14 14h7v7h-7z',
    copy:'M9 9h12v12H9z M15 5V3H3v12h2',
    trash:'M4 6h16M9 6V3h6v3m3 0-1 15H7L6 6m4 4v7m4-7v7',
    layers:'m3 8 9-5 9 5-9 5-9-5m0 5 9 5 9-5m-18 5 9 5 9-5',
    settings:'M5 5h14v14H5z M8 9h8m-8 3h8m-8 3h5',
    swap:'M17 3l4 4-4 4M3 7h18M7 21l-4-4 4-4m-4 4h18',
    fitView:'M7 3H3v4m14-4h4v4M3 17v4h4m10 0h4v-4M7 12h10M7 9v6m10-6v6',
    minimize:'M3 8h5V3m8 0v5h5M3 16h5v5m8 0v-5h5',
    back:'m12 6-6 6 6 6m-6-6h14',
    print:'M6 9V3h12v6M6 17H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M6 14h12v7H6z',
    download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
    dots:'M5 12h.01M12 12h.01M19 12h.01',
    expand:'M3 4h18v16H3z M9 4v16m4-11 3 3-3 3',
    chevron:'m9 6 6 6-6 6',
    star:'m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9z',
    recent:'M3 12a9 9 0 1 1 2.6 6.4 M3 5v7h7m2-5v5l3 2'
  };
  function uiIcon(name){
    const lens=name==="minus"||name==="plus"?'<circle cx="10" cy="10" r="7"/>':'';
    return '<svg class="hallUiIcon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+lens+'<path d="'+uiPaths[name]+'"/></svg>';
  }
  for(const [id,icon] of [["Undo","undo"],["Redo","redo"],["ZoomOut","minus"],["ZoomIn","plus"],["Fit","fitView"],["Perspective","swap"],["Back","back"],["Print","print"],["Png","download"]])el(id).innerHTML=uiIcon(icon);
  el("EditorMenu").querySelector("summary").innerHTML=uiIcon("dots");
  el("Snap").nextElementSibling.innerHTML=uiIcon("magnet");
  el("Areas").querySelector("summary").insertAdjacentHTML("afterbegin",uiIcon("layers"));
  el("Areas").onchange=({target})=>{
    if(!outdoors()||target.disabled)return;
    const view={...outdoorFrame().visible,[target.value]:target.checked};
    if(!areaKeys.some(key=>view[key]))return;
    if(areaKeys.includes(target.value)){
      hallZoom=1;
      multi.clear();
      selected=null;
    }
    change(()=>{plan.outdoorView=view;});
  };
  el("Fixed").querySelector("summary").insertAdjacentHTML("afterbegin",uiIcon("layers"));
  el("Editor").querySelector(".hallOutputSettings summary").insertAdjacentHTML("afterbegin",uiIcon("settings"));
  const paletteGroups=[
    ["favorites","Favoriten"],["recent","Zuletzt verwendet"],
    ["fitness","Fitness & Koordination",/^(agility|stepper|fitnessMat|balanceBoard|pedalo|carpetTile|plasticRod|woodRod|rodBase|rodClip|club)/],
    ["balls","Bälle & Ballspielgeräte",/^(ball|roundnet|floorGoal)/],
    ["mounts","Sprossenwand-Zubehör",/^mount/],
    ["mats","Matten & Polster",/^(mat$|pad|landing|fold|roll|cheese)/],
    ["gym","Turngeräte",/^(bench|bars|miniBars|beam|wall)/],
    ["jump","Sprunggeräte",/^(horse|shortHorse|buck|box|reuther|miniTramp|trampoline)/],
    ["athletics","Leichtathletik",/^(highJump|jumpPost|hurdle)/],
    ["small","Kleingeräte",/^(cone|disc|hoop)/],["signs","Zonen & Planzeichen"],["external","Geräte anderer Hallen"]
  ];
  let palettePrefs={};
  try{palettePrefs=JSON.parse(localStorage.getItem("biondek.hall.palette"))||{};}catch{}
  const favorites=new Set(Array.isArray(palettePrefs.favorites)?palettePrefs.favorites:[]);
  let recent=Array.isArray(palettePrefs.recent)?palettePrefs.recent.slice(0,5):[];
  let collapsed=palettePrefs.collapsed===true;
  const openGroups=new Set(Array.isArray(palettePrefs.open)?palettePrefs.open:["mats","favorites"]);
  const deviceRows=new Map(),deviceGroups=new Map();
  function storePalette(){
    try{localStorage.setItem("biondek.hall.palette",JSON.stringify({favorites:[...favorites],recent,collapsed,open:[...openGroups]}));}catch{}
  }
  function togglePalette(){
    el("SidebarContent").hidden=collapsed;
    const button=el("PaletteToggle"),label=collapsed?"Gerätepalette ausklappen":"Gerätepalette einklappen";
    button.innerHTML=uiIcon(collapsed?"expand":"sidebar");button.title=label;
    button.setAttribute("aria-label",label);button.setAttribute("aria-expanded",!collapsed);
    el("Sidebar").classList.toggle("hallSidebarCollapsed",collapsed);
  }
  el("PaletteToggle").onclick=()=>{collapsed=!collapsed;togglePalette();storePalette();};
  togglePalette();
  const searchDevice=()=>el("DeviceSearch").value.trim().toLocaleLowerCase("de");
  for(const [key,name] of paletteGroups){
    const details=document.createElement("details"),summary=document.createElement("summary"),rows=document.createElement("div");
    summary.innerHTML=uiIcon(key==="favorites"?"star":key==="recent"?"recent":"chevron");
    summary.append(name);details.append(summary,rows);el("Palette").append(details);
    details.open=openGroups.has(key);
    details.ontoggle=()=>{
      if(searchDevice())return;
      if(details.open===openGroups.has(key))return;
      if(details.open)openGroups.add(key);else openGroups.delete(key);
      storePalette();
    };
    deviceGroups.set(key,{details,rows});
  }
  function renderDeviceGroups(){
    const query=searchDevice();
    for(const [key,{details,rows}] of deviceGroups){
      if(key==="recent"||key==="favorites"){
        const kinds=key==="recent"?recent:[...favorites];
        rows.replaceChildren(...kinds.flatMap(kind=>{
          const row=deviceRows.get(kind);
          if(!row)return [];
          const clone=row.cloneNode(true);
          bindDeviceRow(clone,kind);
          return [clone];
        }));
      }
      let visible=0;
      for(const row of rows.children){
        const {kind}=row.dataset;
        row.hidden=!(row.querySelector(".hallDeviceName").textContent+" "+types[kind][0]+" "+(sharedEquipment[kind]?.aliases??"")).toLocaleLowerCase("de").includes(query);
        if(!row.hidden)visible++;
      }
      details.hidden=visible===0;
      details.open=!!query||openGroups.has(key);
    }
    el("DeviceEmpty").hidden=[...deviceGroups.values()].some(({details})=>!details.hidden);
  }
  el("DeviceSearch").oninput=renderDeviceGroups;
  function bindDeviceRow(row,kind){
    const [button,star]=row.children;
    button.onclick=()=>{tool=tool===kind?null:kind;el("Camera").value="top";render();};
    button.ondragstart=e=>{e.dataTransfer.setData("application/x-biondek-device",kind);e.dataTransfer.effectAllowed="copy";el("Camera").value="top";draw();};
    star.onclick=()=>{
      if(!favorites.delete(kind))favorites.add(kind);
      storePalette();render();
      const original=deviceRows.get(kind).lastElementChild;
      (original.getClientRects().length?original:el("DeviceSearch")).focus();
    };
  }
  let hallZoom=1,lastPerspective="front";
  for(const button of el("CameraButtons").querySelectorAll("button"))button.onclick=()=>{
    el("Camera").value=button.dataset.camera==="top"?"top":lastPerspective;el("Camera").onchange();
  };
  el("Perspective").onclick=()=>{
    if(el("Camera").value==="top")return;
    lastPerspective=lastPerspective==="front"?"back":"front";
    el("Camera").value=lastPerspective;el("Camera").onchange();
  };
  let inspectorCollapsed=false,maximized=false;
  function updateWorkspace(){
    const layout=el("Sidebar").parentElement;
    layout.classList.toggle("hallMaximized",maximized);
    el("Inspector").hidden=inspectorCollapsed;
    el("InspectorPane").classList.toggle("hallInspectorCollapsed",inspectorCollapsed);
    const toggle=el("InspectorToggle"),label=inspectorCollapsed?"Inspektor ausklappen":"Inspektor einklappen";
    toggle.innerHTML=uiIcon(inspectorCollapsed?"expand":"sidebar");
    toggle.title=label;toggle.setAttribute("aria-label",label);toggle.setAttribute("aria-expanded",!inspectorCollapsed);
    const button=el("Maximize"),sizeLabel=maximized?"Seitenleisten wieder anzeigen":"Arbeitsfläche maximieren";
    button.innerHTML=uiIcon(maximized?"minimize":"fit");button.title=sizeLabel;
    button.setAttribute("aria-label",sizeLabel);button.setAttribute("aria-pressed",maximized);
  }
  el("InspectorToggle").onclick=()=>{inspectorCollapsed=!inspectorCollapsed;updateWorkspace();};
  el("Maximize").onclick=()=>{maximized=!maximized;updateWorkspace();};
  updateWorkspace();
  el("EditorMenu").querySelector("div").addEventListener("click",event=>{
    if(event.target.closest("button"))el("EditorMenu").open=false;
  });
  document.addEventListener("click",event=>{
    if(!el("EditorMenu").contains(event.target))el("EditorMenu").open=false;
  });
  el("EditorMenu").onkeydown=event=>{
    if(event.key==="Escape"){el("EditorMenu").open=false;el("EditorMenu").querySelector("summary").focus();}
  };
  function setZoom(value){
    hallZoom=Math.min(2.5,Math.max(1,value));draw();
  }
  el("ZoomOut").onclick=()=>setZoom(hallZoom-.25);
  el("ZoomIn").onclick=()=>setZoom(hallZoom+.25);
  el("Fit").onclick=()=>setZoom(1);
  const surface=el("Scene");
  const fitObserver=new ResizeObserver(fitOutdoorEditor);
  for(const element of [surface,el("Editor").querySelector(".hallViewTools"),
    el("Editor").querySelector(".hallSettings"),el("Editor").querySelector(".hallEditorHead")])fitObserver.observe(element);
  window.addEventListener("resize",fitOutdoorEditor);
  for(const [kind,[name]] of Object.entries(types)){
    const b=document.createElement("button");const icon=model({id:"icon",kind,x:0,y:0,z:0,end:0,angle:0,height:types[kind][3],label:"",color:types[kind][4]},"front",false);
    const iconView=kind==="hoop"?"300 34 20 12":"265 -12 90 72";
    b.innerHTML='<svg aria-hidden="true" width="36" height="30" viewBox="'+iconView+'">'+icon+'</svg>';const label=document.createElement("span"),qty=document.createElement("span");label.className="hallDeviceName";label.textContent=name;qty.className="hallQty";b.append(label,qty);b.draggable=true;b.dataset.kind=kind;
    const row=document.createElement("div"),star=document.createElement("button");
    row.className="hallDeviceRow";row.dataset.kind=kind;star.className="hallFavorite";
    row.append(b,star);deviceRows.set(kind,row);bindDeviceRow(row,kind);
  }
  surface.ondragover=e=>{if(["application/x-biondek-device","application/x-biondek-station"].some(t=>e.dataTransfer.types.includes(t)))e.preventDefault();};
  surface.ondrop=e=>{e.preventDefault();const template=state.hallTemplates?.find(t=>t.id===e.dataTransfer.getData("application/x-biondek-station"));if(template){insertTemplate(template,point(e));return;}add(e.dataTransfer.getData("application/x-biondek-device"),point(e));};
  surface.onpointerdown=e=>{
    if(e.button!==0||drag)return;
    surface.focus({preventScroll:true});
    if(e.target.closest("[data-lock]")){toggleLock();return;}
    const action=e.target.closest("[data-action]")?.dataset.action;
    if(action==="duplicate"){paste(selection());return;}
    if(action==="delete"){removeSelection();return;}
    if(tool==="zone"){
      if(!inView(point(e)))return;
      drag={zone:true,id:e.pointerId,start:point(e)};surface.setPointerCapture(e.pointerId);return;
    }
    if(el("Camera").value==="top"&&tool){add(tool,point(e));return;}
    const handle=e.target.closest("[data-resize]");
    if(handle){
      const [sx,sy]=handle.dataset.resize.split(",").map(Number),zone=item();
      drag={resize:true,id:e.pointerId,before:structuredClone(plan),sx,sy,anchor:zoneCorner(zone,-sx,-sy)};
      surface.setPointerCapture(e.pointerId);return;
    }
    const turn=!!e.target.closest("[data-turn]");
    const hit=turn?selected:e.target.closest("[data-item]")?.dataset.item;
    if(!hit&&!turn&&el("Camera").value==="top"){
      const start=point(e);
      const overlay=document.createElementNS("http://www.w3.org/2000/svg","rect");
      overlay.setAttribute("fill","rgba(41,111,183,.14)");
      overlay.setAttribute("stroke","#296fb7");
      overlay.setAttribute("stroke-dasharray","5 3");
      overlay.setAttribute("pointer-events","none");
      surface.firstElementChild.append(overlay);
      drag={marquee:true,id:e.pointerId,start,overlay,clientX:e.clientX,clientY:e.clientY,
        additive:e.shiftKey||e.metaKey||e.ctrlKey,
        targets:Array.from(surface.querySelectorAll("[data-item]"),g=>({id:g.dataset.item,box:g.getBoundingClientRect()}))};
      surface.setPointerCapture(e.pointerId);
      e.preventDefault();return;
    }
    if(!turn){
      if(e.shiftKey||e.metaKey||e.ctrlKey){
        if(selected)multi.add(selected);
        if(hit){const remove=multi.has(hit);for(const o of members(hit)){if(remove)multi.delete(o.id);else multi.add(o.id);}}
        selected=[...multi].at(-1)||null;draw();inspector();return;
      }
      if(!multi.has(hit))multi.clear();
      selected=hit||null;for(const o of members(hit))multi.add(o.id);
    }
    if(selected&&!selectionLocked()&&el("Camera").value==="top"){
      const p=point(e),i=item();drag={turn,id:e.pointerId,before:structuredClone(plan),dx:i.x-p.x,dy:i.y-p.y};
      surface.setPointerCapture(e.pointerId);
    }
    draw();inspector();
  };
  surface.onpointermove=e=>{
    if(!drag||e.pointerId!==drag.id)return;
    if(drag.marquee){
      const end=point(e),a=camera(drag.start.x,drag.start.y,0,"top"),b=camera(end.x,end.y,0,"top");
      const rect=drag.overlay;
      rect.setAttribute("x",Math.min(a[0],b[0]));rect.setAttribute("y",Math.min(a[1],b[1]));
      rect.setAttribute("width",Math.abs(a[0]-b[0]));rect.setAttribute("height",Math.abs(a[1]-b[1]));
      return;
    }
    if(drag.resize){
      resizeZone(item(),drag.anchor,point(e),drag.sx,drag.sy,el("Snap").checked);draw();return;
    }
    if(drag.zone){
      const z=zoneRect(drag.start,point(e));
      const drawing=scene("top",true)+model({...z,kind:"zone",id:"preview",z:0,end:0,angle:0,height:.01,color:types.zone[4]},"top",false);
      if(outdoors())drawEditorScene(drawing);
      else surface.innerHTML=svg(drawing);
      return;
    }
    const p=point(e),i=item(),origin=drag.before.items.find(o=>o.id===selected);
    const dx=place(p.x+drag.dx,L())-origin.x,dy=place(p.y+drag.dy,W())-origin.y;
    const pointerAngle=Math.atan2(p.y-origin.y,p.x-origin.x)*180/Math.PI;
    const angle=(e.shiftKey?Math.round(pointerAngle/45)*45:pointerAngle)-origin.angle;
    const rad=angle*Math.PI/180;
    for(const o of plan.items.filter(o=>o.id===selected||multi.has(o.id))){
      const b=drag.before.items.find(b=>b.id===o.id),x=b.x-origin.x,y=b.y-origin.y;
      if(drag.turn){o.angle=Math.round(b.angle+angle)%360;}
      o.x=Math.max(0,Math.min(L(),drag.turn?origin.x+x*Math.cos(rad)-y*Math.sin(rad):b.x+dx));
      o.y=Math.max(0,Math.min(W(),drag.turn?origin.y+x*Math.sin(rad)+y*Math.cos(rad):b.y+dy));
    }
    updateMoveOrder(drag.before);
    draw();
  };
  function zoneCorner(zone,sx,sy){
    const a=zone.angle*Math.PI/180,x=sx*zone.length/2,y=sy*zone.width/2;
    return {x:zone.x+x*Math.cos(a)-y*Math.sin(a),y:zone.y+x*Math.sin(a)+y*Math.cos(a)};
  }
  function resizeZone(zone,anchor,p,sx,sy,snap){
    const a=zone.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    const dx=p.x-anchor.x,dy=p.y-anchor.y;
    const dimension=(n,max)=>Math.min(max,Math.max(.25,snap?snapCoordinate(n):n));
    const length=dimension(sx*(dx*c+dy*s),zoneLimits()[0]),width=dimension(sy*(dy*c-dx*s),zoneLimits()[1]);
    const x=anchor.x+(sx*length*c-sy*width*s)/2,y=anchor.y+(sx*length*s+sy*width*c)/2;
    if(x>=0&&x<=L()&&y>=0&&y<=W())Object.assign(zone,{x,y,length,width});
  }
  function zoneRect(start,end){
    const x=place(start.x,L()),y=place(start.y,W()),u=place(end.x,L()),v=place(end.y,W());
    return {x:(x+u)/2,y:(y+v)/2,length:Math.max(.25,Math.abs(x-u)),width:Math.max(.25,Math.abs(y-v))};
  }
  function finish(e){
    if(!drag||e.pointerId!==drag.id)return;
    if(drag.marquee){
      const gesture=drag;drag=null;
      if(e.type!=="pointercancel"){
        if(!gesture.additive){multi.clear();selected=null;}
        else if(selected)multi.add(selected);
        const left=Math.min(gesture.clientX,e.clientX),right=Math.max(gesture.clientX,e.clientX);
        const top=Math.min(gesture.clientY,e.clientY),bottom=Math.max(gesture.clientY,e.clientY);
        if(right-left>=3&&bottom-top>=3){
          for(const {id,box} of gesture.targets){
            if(box.left>=left&&box.right<=right&&box.top>=top&&box.bottom<=bottom){
              for(const member of members(id))multi.add(member.id);
            }
          }
        }
        selected=[...multi].at(-1)||null;
      }
      draw();inspector();return;
    }
    if(drag.zone){
      const rect=zoneRect(drag.start,point(e));drag=null;
      if(e.type==="pointercancel")draw();else add("zone",rect,rect);
      return;
    }
    const before=drag.before;drag=null;
    if(e.type==="pointercancel")plan=before;
    else if(JSON.stringify(plan)!==JSON.stringify(before)){redo=[];history.push(before);if(history.length>40)history.shift();save();}
    render();
  }
  surface.onpointerup=finish;surface.onpointercancel=finish;
  el("Plans").onchange=e=>{el("EditorMenu").open=false;adopt(state.hallPlans?.find(p=>p.id===e.target.value));render();};
  for(let i=1;i<=4;i++){
    const key="ReckHeight"+i;
    el(key).onchange=()=>change(()=>{plan["ReckHeight"+reckSlot(i)]=el(key).value;});
    const toggle=el("Reck"+i);
    toggle.onchange=()=>change(()=>{plan["Reck"+reckSlot(i)]=toggle.checked;});
  }
  for(const n of [1,2]){
    const rollKey="SouthRoll"+n,roll=el(rollKey);
    roll.onchange=()=>change(()=>{plan[rollKey]=Number(roll.value);});
    const key="SouthEnd"+n,input=el(key);
    input.onchange=()=>{
      if(!input.reportValidity()){input.value=southEnd(n)??"";return;}
      change(()=>{plan[key]=input.value===""?null:input.valueAsNumber;});
    };
  }
  for(const key of ["BarsNorth","BarsSouth"])el(key).onchange=()=>change(()=>{plan[key]=el(key).checked;});
  for(const [control,mode] of [["NetCross","cross"],["NetDouble","double"]]){
    el(control).onchange=()=>change(()=>{plan.Net=el(control).checked?mode:"none";});
  }
  for(const key of ["Ropes","Hoops","WestLadder","LadderSouth","LadderNorth"])el(key).onchange=()=>change(()=>{plan[key]=el(key).checked;});
  el("New").onclick=()=>editPlanName();
  el("Copy").onclick=()=>{const copy=structuredClone(plan);copy.id=crypto.randomUUID();copy.title=copy.title.slice(0,90)+" (Kopie)";adopt(copy);base=null;save();render();};
  el("Title").onchange=e=>{const t=e.target.value.trim();if(t)change(()=>plan.title=t);else render();};
  el("Notes").onchange=e=>change(()=>plan.notes=e.target.value);
  function restore(from,to){
    if(!from.length)return;
    to.push(plan);plan=from.pop();multi.clear();selected=null;tool=null;save();render();
  }
  el("Undo").onclick=()=>restore(history,redo);
  el("Redo").onclick=()=>restore(redo,history);
  function toggleLock(){
    const lock=!selectionLocked();change(()=>{for(const o of plan.items)if(o.id===selected||multi.has(o.id))o.locked=lock;});
  }
  function selectionLocked(){return plan.items.some(o=>o.locked&&(o.id===selected||multi.has(o.id)));}
  function selection(){
    const copies=structuredClone(plan.items.filter(o=>o.id===selected||multi.has(o.id)));
    return copies;
  }
  function removeSelection(){
    if(selectionLocked()||(!selected&&!multi.size))return;
    change(()=>{
      plan.items=plan.items.filter(o=>o.id!==selected&&!multi.has(o.id));
      multi.clear();selected=null;
    });
  }
  function paste(items,target){
    if(!items.length)return;
    function shift(axis,limit){
      const values=items.map(o=>o[axis]),lo=Math.min(...values),hi=Math.max(...values);
      return Math.max(-lo,Math.min(limit-hi,target?target[axis]-(lo+hi)/2:.5));
    }
    const dx=shift("x",L()),dy=shift("y",W());
    const groups=new Map();
    const copies=structuredClone(items),ids=new Map(copies.map(o=>[o.id,crypto.randomUUID()]));
    change(()=>{
      multi.clear();tool=null;
      for(const o of copies){
        o.id=ids.get(o.id);
        if(o.group){if(!groups.has(o.group))groups.set(o.group,crypto.randomUUID());o.group=groups.get(o.group);}
        o.x+=dx;o.y+=dy;
        plan.items.push(o);multi.add(o.id);
      }
      selected=copies.at(-1).id;
    });
  }
  function editingPlan(e){
    return !overview&&!el("View").hidden&&!drag&&!document.querySelector("dialog[open]")&&
      !e.target.closest?.('input,textarea,select,[contenteditable="true"]');
  }
  let copiedItems=[];
  for(const type of ["copy","cut"])document.addEventListener(type,e=>{
    if(!editingPlan(e)||window.getSelection()?.toString())return;
    if(type==="cut"&&selectionLocked())return;
    const items=selection();if(!items.length||!e.clipboardData)return;
    copiedItems=items;
    e.clipboardData.setData("text/plain",JSON.stringify({format:"BiondekSport-Geräte",items}));e.preventDefault();
    if(type==="cut")removeSelection();
  });
  document.addEventListener("paste",e=>{
    if(!editingPlan(e))return;
    let payload;
    try{
      payload=JSON.parse(e.clipboardData.getData("text/plain"));
      if(payload?.format!=="BiondekSport-Geräte")return;
      validate([{...fresh(),items:payload.items}]);
    }catch{return;}
    e.preventDefault();paste(payload.items);
  });
  document.addEventListener("keydown",e=>{
    if(!editingPlan(e)||e.altKey)return;
    const key=e.key.toLowerCase(),cmd=e.metaKey||e.ctrlKey;
    // macOS uses Command for native clipboard events. Also accept Control in the planner.
    if(e.ctrlKey&&!e.metaKey&&/Mac/.test(window.navigator?.platform||"")&&(key==="c"||key==="v")){
      if(key==="c"){
        const items=selection();
        if(!items.length)return;
        copiedItems=items;
      }else{
        if(!copiedItems.length)return;
        paste(copiedItems);
      }
    }else if(cmd&&key==="a"){
      multi.clear();for(const o of plan.items)multi.add(o.id);
      selected=plan.items.at(-1)?.id;render();
    }else if(cmd&&key==="d")paste(selection());
    else if(cmd&&key==="z"){if(e.shiftKey)restore(redo,history);else restore(history,redo);}
    else if(cmd&&key==="y")restore(redo,history);
    else if(!cmd&&(key==="backspace"||key==="delete"))removeSelection();
    else return;
    e.preventDefault();
  });
  el("Camera").onchange=()=>{tool=null;render();};
  for(const [key,name] of Object.entries(optionNames)){
    const l=document.createElement("label"),c=document.createElement("input");l.className="hallCheck";c.type="checkbox";c.checked=options[key];
    c.onchange=()=>{options[key]=c.checked;draw();};l.append(c,name);el("Choices").append(l);
  }
  const stationPrintForm=el("StationPrintForm");
  const stationPrintKey="biondek.hall.stationPrint";
  const stationPrintChoices={format:["portrait","landscape"],camera:["front","top","back"],background:["hall","reduced"]};
  const stationPrintSections=["map","materials","task","timing","guidance"];
  let printerCleanup=null;
  function stationPreferences(){
    let stored;
    try{stored=JSON.parse(localStorage.getItem(stationPrintKey));}catch{}
    const prefs={};
    for(const [key,allowed] of Object.entries(stationPrintChoices))prefs[key]=allowed.includes(stored?.[key])?stored[key]:allowed[0];
    for(const key of stationPrintSections)prefs[key]=typeof stored?.[key]==="boolean"?stored[key]:key!=="materials"||options.materials;
    return prefs;
  }
  function openStationPrint(group=""){
    const stations=stationGroups();
    if(!stations.length)return;
    const fields=stationPrintForm.elements;
    fields.station.replaceChildren(new Option("Alle Stationen",""),...stations.map((items,index)=>{
      const info=items.find(o=>o.stationName);
      return new Option((index+1)+". "+info.stationName,info.group);
    }));
    fields.station.value=group;
    const prefs=stationPreferences();
    for(const key of Object.keys(stationPrintChoices))fields[key].value=prefs[key];
    for(const key of stationPrintSections)fields[key].checked=prefs[key];
    el("EditorMenu").open=false;
    el("StationPrintDialog").showModal();
  }
  el("CancelStationPrint").onclick=()=>el("StationPrintDialog").close();
  stationPrintForm.onsubmit=event=>{
    event.preventDefault();
    const fields=stationPrintForm.elements;
    const prefs={};
    for(const key of Object.keys(stationPrintChoices))prefs[key]=fields[key].value;
    for(const key of stationPrintSections)prefs[key]=fields[key].checked;
    try{localStorage.setItem(stationPrintKey,JSON.stringify(prefs));}catch{}
    el("StationPrintDialog").close();
    printHall(prefs,fields.station.value);
  };
  function stationPicture(items,prefs){
    // Use rotated footprints for the spatial fixture search and the actual SVG for the crop.
    const corners=items.flatMap(i=>{
      const a=i.angle*Math.PI/180,l=(i.length??types[i.kind][1])/2,w=(i.width??types[i.kind][2])/2;
      const dx=Math.abs(l*Math.cos(a))+Math.abs(w*Math.sin(a)),dy=Math.abs(l*Math.sin(a))+Math.abs(w*Math.cos(a));
      return [[i.x-dx,i.y-dy],[i.x+dx,i.y+dy]];
    });
    const xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]),margin=.85;
    const left=Math.min(...xs)-margin,right=Math.max(...xs)+margin,top=Math.min(...ys)-margin,bottom=Math.max(...ys)+margin;
    const requested=new Set(items.flatMap(fixtureRefs));
    const near=(x,y,u=x,v=y,slot)=>requested.has(plan.preset+"/"+slot)||Math.min(x,u)<=right&&Math.max(x,u)>=left&&Math.min(y,v)<=bottom&&Math.max(y,v)>=top;
    const mode=prefs.camera,P=(x,y,z=0)=>camera(x,y,z,mode),panels=[],nets=[];
    const schoolHall=["school","small"].includes(plan.preset);
    const {court,fixtures}=plan.preset==="school"?schoolFloor(P,mode,false,panels,near,true):
      plan.preset==="small"?smallFloor(P,mode,panels,near,true):
      plan.preset==="outdoor"?outdoorFloor(P,mode,near,requested):
      plan.preset==="event"?eventFloor(P,mode,near,true):{court:hallBackdrop(P,mode),fixtures:""};
    const fixed=schoolHall?fixedSetup(P,near,nets)+ceilingEquipment(P,mode,near):"";
    const context=prefs.background==="hall"?'<g opacity=".73">'+court+'</g>':"";
    return '<svg class="stationPicture" '+([...requested].some(f=>f.includes("/Net-"))?'data-required-net="true"':'')+' xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Aufbau der Station">'+context+
      '<g class="stationObjects">'+fixtures+fixed+drawObjects(items,mode,false,panels.concat(nets))+objectLabels(items,mode)+'</g></svg>';
  }
  function fixtureRefs(o){
    return (o?.stationFixtures??o?.libraryStation?.fixtures??[]).filter(f=>f.startsWith(plan.preset+"/"));
  }
  function fixtureSummary(items){
    const refs=[...new Set(items.flatMap(fixtureRefs))];
    return refs.length?'<section class="stationSection"><h3>Benötigte Hallengeräte</h3>'+refs.map(ref=>escape(hallLibrary.fixtureLabel(ref)+(hallLibrary.active(plan,ref)?"":" (im Plan inaktiv)"))).join(" · ")+'</section>':"";
  }
  function stationMaterial(items,total=false){
    const materials=new Map();
    for(const entry of legendItems(items,options.legend)){
      const key=options.legend?entry:JSON.stringify([entry.item.kind,entry.name,entry.detail]);
      if(materials.has(key))materials.get(key).count+=entry.count;
      else materials.set(key,entry);
    }
    if(!materials.size)return "";
    return '<section class="stationSection"><h3>'+(total?(options.legend?"Gesamtmaterial und Legende":"Gesamtmaterialliste"):(options.legend?"Material und Legende":"Material"))+'</h3><div class="stationEntries">'+
      [...materials.values()].map(({item,name,count,detail})=>
        '<div class="stationEntry">'+(options.legend?legendIcon(item):"")+'<span><b>'+count+' ×</b> '+escape(name)+
        (detail?'<small>'+escape(detail)+'</small>':"")+'</span></div>').join("")+'</div></section>';
  }
  function stationCards(group,prefs){
    const stations=stationGroups();
    function note(visible,label,value){
      return visible&&value?.trim()?'<section class="stationSection"><h3>'+label+'</h3><p>'+escape(value)+'</p></section>':"";
    }
    return stations.map((items,index)=>{
      const info=items.find(o=>o.stationName),number=index+1;
      if(group&&info.group!==group)return "";
      const timing=[["Dauer",info.stationDuration],["Wiederholungen",info.stationRepetitions]]
        .filter(([,value])=>value?.trim()).map(([label,value])=>'<span><b>'+label+'</b> '+escape(value)+'</span>').join("");
      const task=note(prefs.task,"Arbeitsauftrag",info.task);
      const guidance=note(prefs.guidance,"Hinweise zu Sicherheit, Differenzierung und Organisation",info.stationGuidance);
      const schedule=prefs.timing&&timing?'<div class="stationTiming">'+timing+'</div>':"";
      const brief=!task&&!guidance&&!schedule;
      return '<article class="hallCard'+(brief?" stationBrief":"")+'"><header class="stationHeadingRow"><div><p>'+escape(plan.title)+'</p><h2>Station '+number+
        ' · '+escape(info.stationName)+'</h2></div>'+(prefs.map?stationMap(items):"")+'</header>'+
        stationPicture(items,prefs)+schedule+task+(prefs.materials?stationMaterial(items)+fixtureSummary(items):"")+guidance+
        '<footer class="stationFooter">Station '+number+' von '+stations.length+'</footer></article>';
    }).join("");
  }
  el("Cards").onclick=()=>openStationPrint();
  el("Print").onclick=()=>openOutput("pdf");
  function printHall(prefs,group,combined){
    printerCleanup?.();
    const paper=document.createElement("div"),pageStyle=document.createElement("style"),title=document.title;
    paper.id="hallPaper";
    const format=prefs.format==="landscape"?"landscape":"portrait";
    const size=combined?.size==="A3"?"A3":"A4";
    paper.classList.add("stationPrint",format,size.toLowerCase());
    if(combined)paper.classList.add("worksheet");
    paper.innerHTML=combined?(combined.html+(combined.cards?stationCards(group,prefs):"")):stationCards(group,prefs);
    if(!paper.firstElementChild)return;
    pageStyle.textContent="@media print {@page {size:"+size+" "+format+";margin:13mm}}";
    document.head.append(pageStyle);
    document.title="BiondekSport · "+(combined?plan.title:"Stationskarten");
    // SVG paint servers must stay unique alongside the editor and the other cards.
    let imageIndex=0;
    for(const image of paper.querySelectorAll(":scope > svg, article > svg, .stationHeadingRow > svg")){
      const prefix="hallPrint"+imageIndex+++"-";
      image.innerHTML=image.innerHTML.replace(/\bid="([^"]+)"/g,(_,id)=>'id="'+prefix+id+'"').replace(/url\(#([^)]+)\)/g,(_,id)=>'url(#'+prefix+id+')');
    }
    document.body.append(paper);
    for(const image of paper.querySelectorAll(".hallOverviewPage > svg"))image.setAttribute("viewBox",drawingBounds(image).join(" "));
    for(const icon of paper.querySelectorAll(".legendIcon")){
      const b=icon.firstElementChild.getBBox();
      icon.setAttribute("viewBox",[b.x-2,b.y-2,b.width+4,b.height+4].join(" "));
    }
    for(const svg of paper.querySelectorAll(".stationPicture")){
      // Limit a net crossing the station to the crop without zooming out on its full width.
      const nets=svg.querySelectorAll(".netPart");
      for(const net of nets)if(!svg.dataset.requiredNet)net.style.display="none";
      const b=svg.querySelector(".stationObjects").getBBox();
      for(const net of nets)net.style.removeProperty("display");
      const minimum=32,padding=Math.max(9,Math.max(b.width,b.height)*.045);
      const width=Math.max(minimum,b.width)+2*padding,height=Math.max(minimum,b.height)+2*padding;
      svg.setAttribute("viewBox",[b.x+(b.width-width)/2,b.y+(b.height-height)/2,width,height].join(" "));
      svg.style.setProperty("--station-image-ratio",width+" / "+height);
    }
    printerCleanup=()=>{
      paper.remove();
      pageStyle.remove();
      document.title=title;
      window.removeEventListener("afterprint",printerCleanup);
      printerCleanup=null;
    };
    window.addEventListener("afterprint",printerCleanup);
    window.print();
  }
  const outputModes={top:"2D · Draufsicht",front:"3D",back:"3D · Gegenseite"};
  const outputForm=el("OutputForm"),outputFields=outputForm.elements;
  function cleanScene(mode,labels){
    const previous=options.stations;
    try{options.stations=labels;return scene(mode);}
    finally{options.stations=previous;}
  }
  function drawingBounds(image){
    const b=image.querySelector(".hallOutputDrawing").getBBox(),pad=10;
    return [b.x-pad,b.y-pad,b.width+2*pad,b.height+2*pad];
  }
  function outputHeading(prefs,label){
    return '<header class="hallOutputHeading">'+(prefs.title?'<h2>'+escape(plan.title)+'</h2><p>'+escape(hallNames[plan.preset]??"Hallenplan")+'</p>':"")+
      (label?'<p>'+escape(label)+'</p>':"")+'</header>';
  }
  function printOverview(prefs){
    const modes=prefs.camera==="all"?Object.keys(outputModes):prefs.camera==="none"?[]:[prefs.camera];
    const views=modes.map(mode=>'<article class="hallOutputPage hallOverviewPage">'+outputHeading(prefs,modes.length>1?outputModes[mode]:"")+
      svg('<g class="hallOutputDrawing">'+cleanScene(mode,prefs.stations)+'</g>')+'</article>');
    const parts=(prefs.materials?stationMaterial(plan.items,true):"")+(prefs.fixtures?fixtureSummary(plan.items):"")+
      (prefs.notes&&plan.notes.trim()?'<section class="stationSection"><h3>Aufbauhinweise</h3><p>'+escape(plan.notes)+'</p></section>':"");
    return views.join("")+(parts?'<article class="hallOutputPage hallCard">'+outputHeading(prefs,"Aufbau und Material")+parts+'</article>':"");
  }
  function outputKind(){
    const pdf=outputFields.kind.value==="pdf";
    for(const field of outputForm.querySelectorAll("[data-output]"))field.hidden=field.dataset.output!==(pdf?"pdf":"png");
    for(const opt of outputFields.camera.options)opt.hidden=!pdf&&!outputModes[opt.value];
    if(!pdf&&!outputModes[outputFields.camera.value])outputFields.camera.value="top";
    el("SubmitOutput").textContent=pdf?"Drucken / PDF sichern":"PNG herunterladen";
  }
  function openOutput(kind){
    outputFields.kind.value=kind;
    outputFields.camera.value=outputModes[el("Camera").value]?el("Camera").value:"top";
    for(const key of ["title","stations","materials","notes"])outputFields[key].checked=options[key];
    const stations=stationGroups();
    outputFields.station.replaceChildren(new Option("Keine","none"),...(stations.length?[new Option("Alle Stationen","all")]:[]),
      ...stations.map((items,index)=>{const s=items.find(i=>i.stationName);return new Option((index+1)+". "+s.stationName,s.group);}));
    el("OutputStatus").hidden=true;outputKind();el("OutputDialog").showModal();
  }
  outputFields.kind.onchange=outputKind;
  el("Png").onclick=()=>openOutput("png");
  el("CancelOutput").onclick=()=>el("OutputDialog").close();
  function libraryDrawing(record) {
    const previous=plan;
    const holder=document.createElement("div");
    holder.style.cssText="position:absolute;left:-100000px;visibility:hidden";
    try {
      plan=fitEventPlan(structuredClone(record));
      holder.innerHTML=svg('<g class="hallOutputDrawing">'+cleanScene("top",true)+'</g>');
      document.body.append(holder);
      const drawing=holder.firstElementChild;
      drawing.setAttribute("viewBox",drawingBounds(drawing).join(" "));
      return drawing.outerHTML;
    } finally {holder.remove();plan=previous;}
  }
  function libraryDeviceIcon(kind) {
    return deviceRows.get(kind)?.firstElementChild.querySelector("svg");
  }
  function libraryDevices(items) {
    const counts=new Map();
    for(const {kind} of components(items)) if(physical(kind)) counts.set(kind,(counts.get(kind)||0)+1);
    return [...counts].map(([kind,count])=>({name:types[kind][0],count,
      image:libraryDeviceIcon(kind)?.outerHTML || ""}));
  }
  async function exportPng(prefs){
    const holder=document.createElement("div");holder.id="hallPaper";
    holder.innerHTML=svg('<g class="hallOutputDrawing">'+cleanScene(prefs.camera,prefs.stations)+'</g>');
    document.body.append(holder);
    let source;
    try{
      const image=holder.firstElementChild;
      const [x,y,w,h]=drawingBounds(image),extra=prefs.title?53:0;
      image.setAttribute("viewBox",[x,y-extra,w,h+extra].join(" "));
      image.setAttribute("width",w);image.setAttribute("height",h+extra);image.removeAttribute("style");
      if(prefs.title)image.insertAdjacentHTML("beforeend",svgText(x+8,y-28,plan.title,20)+svgText(x+8,y-9,hallNames[plan.preset]??"Hallenplan",14));
      if(prefs.background==="white")image.insertAdjacentHTML("afterbegin",'<rect x="'+x+'" y="'+(y-extra)+'" width="'+w+'" height="'+(h+extra)+'" fill="white"/>');
      source=image.outerHTML;
    }finally{holder.remove();}
    const img=new Image(),url=URL.createObjectURL(new Blob([source],{type:"image/svg+xml;charset=utf-8"}));
    try{
      img.src=url;await img.decode();
      const canvas=document.createElement("canvas");canvas.width=3600;canvas.height=Math.round(3600*img.naturalHeight/img.naturalWidth);
      canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve));
      if(!blob)throw Error("PNG konnte nicht erzeugt werden.");
      const a=document.createElement("a");a.href=URL.createObjectURL(blob);
      a.download=plan.title.replace(/[\\/:*?"<>|]/g,"-")+" – "+outputModes[prefs.camera]+".png";
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    }finally{URL.revokeObjectURL(url);}
  }
  outputForm.onsubmit=event=>{
    event.preventDefault();
    const prefs=Object.fromEntries(new FormData(outputForm));
    const status=el("OutputStatus");
    status.hidden=true;
    if(prefs.kind==="png"){
      el("SubmitOutput").disabled=true;
      exportPng(prefs).then(()=>el("OutputDialog").close()).catch(error=>{
        status.hidden=false;status.textContent=error.message;
      }).finally(()=>{el("SubmitOutput").disabled=false;});
      return;
    }
    const html=printOverview(prefs),cards=prefs.station!=="none";
    if(!html&&!cards){status.hidden=false;status.textContent="Wähle mindestens einen Inhalt für die Ausgabe.";return;}
    el("OutputDialog").close();
    printHall({...stationPreferences(),format:prefs.format},prefs.station==="all"?"":prefs.station,{html,cards,size:prefs.size});
  };
  function drawPresentation(){
    const target=el("PresentationScene");
    target.innerHTML=svg('<g class="hallOutputDrawing">'+cleanScene(el("PresentationCamera").value,el("PresentationLabels").checked)+'</g>');
    const image=target.firstElementChild;
    image.setAttribute("viewBox",drawingBounds(image).join(" "));
  }
  el("PresentationCamera").onchange=el("PresentationLabels").onchange=drawPresentation;
  el("Present").onclick=()=>{
    el("EditorMenu").open=false;
    el("PresentationCamera").value=outputModes[el("Camera").value]?el("Camera").value:"top";
    el("PresentationLabels").checked=options.stations;
    el("Presentation").showModal();drawPresentation();
  };
  el("Exit").onclick=()=>el("Presentation").close();
  document.getElementById("tabHall").onclick=()=>showView("hall");
  let catalogRows=[],linkedEntry=null,linkRequest=0;
  const fieldLabels={stationName:"Stationsname",task:"Arbeitsauftrag",stationDuration:"Dauer",stationRepetitions:"Wiederholungen",stationGuidance:"Sicherheit, Differenzierung und Organisation"};
  const bindingOf=o=>o.stationBinding??o.libraryStation;
  function linkAction(label,fn){
    const button=document.createElement("button");button.type="button";button.textContent=label;
    button.onclick=()=>Promise.resolve().then(fn).catch(e=>{el("LinkStatus").textContent=e.message;});return button;
  }
  function entryChoices(){
    const term=el("FindEntry").value.trim().toLocaleLowerCase("de");
    el("Entry").replaceChildren(...catalogRows.filter(r=>r.title.toLocaleLowerCase("de").includes(term)).map(r=>new Option(r.title,r.id)));
    el("Bind").disabled=!el("Entry").value;
  }
  async function showLinks(active){
    const request=++linkRequest;linkedEntry=null;
    const origin=plan.libraryOrigin,links=plan.libraryLinks||[],box=el("Linked");
    el("Origin").textContent=origin?"Ursprünglicher Aufbau · "+origin.entryId+" / "+origin.planId+" · Inhaltsversion "+origin.version:"Persönlicher Hallenplan";
    box.replaceChildren();
    function open(id){return linkAction("Öffnen",async()=>{await writes;await teachingLibrary.openById(id);el("LinkDialog").close();});}
    if(origin)el("Origin").append(" ",open(origin.entryId));
    for(const ref of links){
      const row=document.createElement("div");row.className="hallLinkRow";row.append("Verknüpft · "+(catalogRows.find(r=>r.id===ref.entryId)?.title||ref.entryId)+" ",open(ref.entryId),
        ...(links.length>1?[linkAction("Für Stationen wählen",()=>showLinks(ref.entryId))]:[]),linkAction("Ersetzen",async()=>{
          const data=await hallLibrary.entry(el("Entry").value);
          change(()=>{plan.libraryLinks=links.filter(r=>r.entryId!==ref.entryId&&r.entryId!==data.id).concat({entryId:data.id,version:data.version});});await showLinks(data.id);
        }),linkAction("Lösen",()=>{change(()=>{plan.libraryLinks=links.filter(r=>r.entryId!==ref.entryId);});return showLinks();}));
      box.append(row);
    }
    const id=active||links[0]?.entryId||origin?.entryId;
    el("LocalStation").replaceChildren(...stationGroups().map(group=>new Option(group.find(o=>o.stationName).stationName,group[0].group)));
    el("RemoteStation").replaceChildren();el("Assign").disabled=true;el("Editorial").disabled=true;
    if(!id)return;
    const data=await hallLibrary.entry(id);if(request!==linkRequest)return;
    linkedEntry=data;el("LinkStatus").textContent="Für Zuordnung und Export: "+data.title;
    el("RemoteStation").replaceChildren(...(data.stations||[]).map(b=>new Option(b.title,b.id)));
    el("Assign").disabled=!el("LocalStation").value||!el("RemoteStation").value;el("Editorial").disabled=false;
    el("LocalStation").onchange();
  }
  el("LocalStation").onchange=()=>{
    const ref=bindingOf(plan.items.find(o=>o.group===el("LocalStation").value)||{});
    if(ref?.entryId===linkedEntry?.id&&ref)el("RemoteStation").value=ref.stationId;
  };
  el("Link").onclick=()=>run(async()=>{
    el("EditorMenu").open=false;el("LinkStatus").textContent="";
    catalogRows=(await (await fetch("library/index.json")).json()).entries;
    el("FindEntry").value="";entryChoices();el("FieldChoices").replaceChildren();
    for(const [key,name] of Object.entries(fieldLabels)){
      const label=document.createElement("label"),c=document.createElement("input");c.type="checkbox";c.value=key;
      label.append(c,name);el("FieldChoices").append(label);
    }
    el("LinkDialog").showModal();await showLinks();
  });
  el("FindEntry").oninput=entryChoices;
  el("Bind").onclick=()=>run(async()=>{
    const data=await hallLibrary.entry(el("Entry").value);
    change(()=>{plan.libraryLinks=(plan.libraryLinks||[]).filter(r=>r.entryId!==data.id).concat({entryId:data.id,version:data.version});});await showLinks(data.id);
  });
  el("Assign").onclick=()=>{
    const block=linkedEntry?.stations?.find(b=>b.id===el("RemoteStation").value);
    const group=plan.items.filter(o=>o.group===el("LocalStation").value);
    if(!block||!group.length)return;
    const all=hallLibrary.stationInfo(block),values={};
    for(const input of el("FieldChoices").querySelectorAll(":checked"))if(all[input.value])values[input.value]=all[input.value];
    for(const [key,value] of Object.entries(values)){
      const limit=key==="stationName"?100:key==="task"?500:stationFields.find(f=>f[0]===key)[2];
      if(value.length>limit){el("LinkStatus").textContent=fieldLabels[key]+" überschreitet die Feldlänge.";return;}
    }
    if(group.some(o=>Object.keys(values).some(k=>o[k]&&o[k]!==values[k]))&&!confirm("Vorhandene persönliche Angaben in den ausgewählten Feldern überschreiben?"))return;
    change(()=>{for(const o of group)Object.assign(o,values,{stationBinding:{entryId:linkedEntry.id,version:linkedEntry.version,stationId:block.id}});});
    el("LinkStatus").textContent="Zuordnung gespeichert.";
  };
  function editorialSetup(data){
    const preset=plan.preset,slots=hallCatalog.fixtures[preset];
    if(!slots)throw Error("Für diese Halle fehlt eine redaktionelle Hallenkennung.");
    const slug=id=>/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(id)&&!id.startsWith("uid-")?id:"uid-"+Array.from(id,c=>c.charCodeAt(0).toString(16).padStart(2,"0")).join("");
    const settings=Object.fromEntries(hallCatalog.settingFields.filter(k=>plan[k]!==undefined).map(k=>[k,plan[k]]));
    if(plan.Rings&&settings.ringSide===undefined)settings.ringSide="all";
    if(preset==="small"&&plan.ClimbBars)for(const key of ["BarsNorth","BarsSouth"])settings[key]??=true;
    const used=new Set();
    const stations=stationGroups().map(group=>{
      const o=group.find(i=>i.stationName),r=bindingOf(o);
      if(r?.entryId!==data.id||!data.stations?.some(b=>b.id===r.stationId)||used.has(r.stationId))throw Error("Stationszuordnung fehlt oder ist doppelt: "+o.stationName);
      used.add(r.stationId);const fixtures=[...new Set(group.flatMap(fixtureRefs))];
      for(const f of fixtures)if(!hallLibrary.active(plan,f))throw Error("Benötigte Fixanlage inaktiv: "+hallLibrary.fixtureLabel(f));
      return {stationId:r.stationId,group:slug(o.group),fixtures};
    });
    const items=plan.items.map(o=>{
      if(o.x>L()||o.y>W())throw Error("Gerät außerhalb der Halle: "+types[o.kind][0]);
      if(hallInventory[preset]&&physical(o.kind)&&o.kind!=="hoop"&&!Object.hasOwn(hallInventory[preset],o.kind))throw Error("Gerät fehlt im Halleninventar: "+types[o.kind][0]);
      const fields=Object.fromEntries(hallCatalog.itemFields.filter(k=>o[k]!==undefined).map(k=>[k,o[k]]));
      fields.id=slug(o.id);if(o.group)fields.group=slug(o.group);return fields;
    });
    return {planId:slug(plan.id),preset,settings,items,stations,notes:plan.notes};
  }
  el("Editorial").onclick=()=>{
    try{
      const data=editorialSetup(linkedEntry),url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
      const a=document.createElement("a");a.href=url;a.download=data.planId+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
      el("LinkStatus").textContent="Aufbauvariante für "+linkedEntry.title+" exportiert.";
    }catch(error){el("LinkStatus").textContent=error.message;}
  };
  function setupOverview(setup) {
    const placements = new Map();
    for (const {kind} of components(setup.items)) {
      if (physical(kind)) placements.set(kind, (placements.get(kind) || 0) + 1);
    }
    const inventory = inventoryFor(setup.preset);
    return {
      hallName:hallNames[setup.preset],
      inventoryKnown:!!hallInventory[setup.preset],
      devices:[...placements].map(([kind,count])=>({
        name:types[kind][0], count, stock:stockFor(kind,inventory)
      }))
    };
  }
  return {validate,render,home,openPlan,thumbnail,setupOverview,libraryDrawing,libraryDevices,libraryDeviceIcon};
})();
