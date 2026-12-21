"use strict";
function addAutumnDemoResults(data) {
  if (data.autumnDemoResults2026) return;
  const group=data.groups.find(g=>g.id===demoId && g.schoolYear===2026);
  if (!group) return;
  const ids=["a1","a2","b1"];
  const pupils=group.pupils.filter(p=>ids.includes(p[0]) && demoPupils.some(d=>d[0]===p[0] && d[2]===p[2] && d[3]===p[3]));
  if (!pupils.length) return;
  const sessions=[
    ["2026-09-15","sprint60",[9.8,10.2,9.5]],
    ["2026-09-22","longjump",[304,283,320]],
    ["2026-09-29","throw",[21,18.5,24]],
    ["2026-10-13","run8",[1320,1280,1440]],
    ["2026-11-03","longjump",[316,295,327]],
    ["2026-11-10","sprint60",[9.6,10.0,9.4]]
  ];
  for (const [date,test,values] of sessions) {
    const session=newSession({...group,pupils},date,"Leichtathletik · Beispieldaten");
    session.results={[test]:Object.fromEntries(pupils.map(([id])=>[id,values[ids.indexOf(id)]]))};
    data.sessions.push(session);
  }
  data.autumnDemoResults2026=true;
}
function addEmilDemoHistory(data) {
  if (data.emilDemoHistory2026) return;
  addAutumnDemoResults(data);
  const current=data.groups.find(g=>g.id===demoId && g.schoolYear===2026);
  const emil=current?.pupils.find(p=>p[0]==="a1" && p[2]==="Aigner" && p[3]==="Emil");
  if (!emil) return;
  function record(group,pupil,date,marks) {
    const session=newSession({...group,pupils:[pupil]},date,"Leichtathletik · Beispieldaten");
    session.results=Object.fromEntries(Object.entries(marks).map(([test,value])=>[test,{[pupil[0]]:value}]));
    data.sessions.push(session);
  }
  for (const [year,cls,autumn,spring] of [
    [2024,"4A (VS)",[10.9,251,15,1080],[10.6,267,17,1160]],
    [2025,"1A",[10.4,276,18,1200],[10.0,293,20,1280]]
  ]) {
    const pupil=[emil[0],cls,emil[2],emil[3]];
    const group={id:crypto.randomUUID(),schoolYear:year,name:"Leichtathletik "+cls+" · Demo",pupils:[pupil]};
    data.groups.push(group);
    for (const [month,marks] of [[year+"-09",autumn],[(year+1)+"-05",spring]]) {
      record(group,pupil,month+"-16",{sprint60:marks[0],longjump:marks[1]});
      record(group,pupil,month+"-22",{throw:marks[2],run8:marks[3]});
    }
  }
  record(current,emil,"2026-11-17",{throw:23,run8:1360});
  data.emilDemoHistory2026=true;
}
function addEmilFitExamples(data) {
  if (data.emilFitExamples2026) return;
  const group=data.groups.find(g=>g.id===demoId && g.schoolYear===2026);
  const pupil=group?.pupils.find(p=>p[0]==="a1" && p[2]==="Aigner" && p[3]==="Emil");
  if (!pupil) return;
  const profile=((data.fitPeople ??={}).a1 ??={});
  profile.birth ??="2014-04-18";
  profile.sex ??="M";
  for (const [date,time] of [["2026-09-18",4.6],["2026-10-02",4.4],["2026-10-16",4.1],["2026-11-06",3.8],["2026-11-20",3.6]]) {
    const session=newSession({...group,pupils:[pupil]},date,"Klug & Fit · Beispieldaten");
    session.results={kfSprint:{a1:time}};
    data.sessions.push(session);
  }
  data.emilFitExamples2026=true;
}
function enterAthleticsYear(data){
  if(data.athleticsYearEntered)return;
  for(const group of data.groups){
    if(!group.pupils.length)continue;
    for(let m=0;m<10;m++){
      const month=(8+m)%12+1,year=group.schoolYear+(m>=4?1:0);
      const date=year+"-"+String(month).padStart(2,"0")+"-15";
      const session=newSession(group,date,"Leichtathletik · simulierte Testreihe");
      session.results={};
      for(const [k,test] of standardTests.slice(0,4).entries()){
        const values={};
        for(const [id] of group.pupils){
          const seed=Array.from(group.id+id+k).reduce((h,c)=>(Math.imul(h,31)+c.charCodeAt(0))>>>0,17);
          const level=(seed%997)/83,noise=Math.sin(level*3+m*2+k+seed%7);
          const value=[11.2-level*.12-m*.05+noise*.22,300+level*7+m*3+noise*12,20+level*.8+m*.4+noise*2,1320+level*34+m*12+noise*55][k];
          values[id]=Number(value.toFixed(k===0?2:0));
        }
        session.results[test.id]=values;
      }
      data.sessions.push(session);
    }
  }
  data.athleticsYearEntered=true;
}

