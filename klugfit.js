// Normtabellen: Klug & Fit, Testbeschreibungen Gesamt. Altersreihen 10 bis 15.
const fitNorms={
  "kfSprint": {
    "M": [
      ["< 3,9", "3,9–3,9", "4,0–4,3", "4,4–4,5", "> 4,5"],
      ["< 3,8", "3,8–3,9", "4,0–4,3", "4,4–4,5", "> 4,5"],
      ["< 3,7", "3,7–3,8", "3,9–4,2", "4,3–4,4", "> 4,4"],
      ["< 3,7", "3,7–3,8", "3,9–4,2", "4,3–4,4", "> 4,4"],
      ["< 3,5", "3,5–3,6", "3,7–4,0", "4,1–4,2", "> 4,2"],
      ["< 3,4", "3,4–3,5", "3,6–3,9", "4,0–4,1", "> 4,1"]
    ],
    "W": [
      ["< 4,1", "4,1–4,2", "4,3–4,5", "4,6–4,7", "> 4,7"],
      ["< 4,0", "4,0–4,1", "4,2–4,4", "4,5–4,6", "> 4,6"],
      ["< 3,8", "3,8–3,9", "4,0–4,3", "4,4–4,5", "> 4,5"],
      ["< 3,8", "3,8–3,9", "4,0–4,3", "4,4–4,5", "> 4,5"],
      ["< 3,7", "3,7–3,8", "3,9–4,2", "4,3–4,4", "> 4,4"],
      ["< 3,7", "3,7–3,8", "3,9–4,2", "4,3–4,4", "> 4,4"]
    ]
  },
  "kfSprung": {
    "M": [
      ["> 183,4", "173,2–183,4", "152,8–173,1", "142,5–152,7", "< 142,5"],
      ["> 180,3", "170,1–180,3", "149,4–170,0", "139,1–149,3", "< 139,1"],
      ["> 186,8", "175,1–186,8", "151,7–175,0", "140,0–151,6", "< 140,0"],
      ["> 194,0", "181,1–194,0", "154,9–181,0", "141,8–154,8", "< 141,8"],
      ["> 209,1", "195,3–209,1", "167,4–195,2", "153,4–167,3", "< 153,4"],
      ["> 220,2", "207,0–220,2", "180,5–206,9", "167,2–180,4", "< 167,2"]
    ],
    "W": [
      ["> 163,4", "154,2–163,4", "135,6–154,1", "126,3–135,5", "< 126,3"],
      ["> 171,2", "160,9–171,2", "140,2–160,8", "129,8–140,1", "< 129,8"],
      ["> 178,2", "167,1–178,2", "144,7–167,0", "133,4–144,6", "< 133,4"],
      ["> 181,7", "169,9–181,7", "145,9–169,8", "134,0–145,8", "< 134,0"],
      ["> 188,8", "176,7–188,8", "152,3–176,6", "140,1–152,2", "< 140,1"],
      ["> 190,6", "177,8–190,6", "152,0–177,7", "139,0–151,9", "< 139,0"]
    ]
  },
  "kfHang": {
    "M": [
      ["> 13,5", "11,5–13,5", "7,3–11,4", "5,2–7,2", "< 5,2"],
      ["> 13,5", "11,6–13,5", "7,5–11,5", "5,4–7,4", "< 5,4"],
      ["> 14,8", "12,6–14,8", "8,2–12,5", "6,0–8,1", "< 6,0"],
      ["> 15,0", "12,9–15,0", "8,4–12,8", "6,2–8,3", "< 6,2"],
      ["> 15,3", "13,2–15,3", "8,7–13,1", "6,4–8,6", "< 6,4"],
      ["> 15,3", "13,2–15,3", "8,6–13,1", "6,3–8,5", "< 6,3"]
    ],
    "W": [
      ["> 11,4", "9,6–11,4", "5,6–9,5", "3,6–5,5", "< 3,6"],
      ["> 12,4", "10,5–12,4", "6,6–10,4", "4,7–6,5", "< 4,7"],
      ["> 13,7", "11,6–13,7", "7,4–11,5", "5,2–7,3", "< 5,2"],
      ["> 13,5", "11,4–13,5", "7,1–11,3", "5,0–7,0", "< 5,0"],
      ["> 13,0", "10,9–13,0", "6,6–10,8", "4,5–6,5", "< 4,5"],
      ["> 13,0", "10,7–13,0", "5,9–10,6", "3,5–5,8", "< 3,5"]
    ]
  },
  "kfBumerang": {
    "M": [
      ["< 14,4", "14,4–15,8", "15,9–18,9", "19,0–20,4", "> 20,4"],
      ["< 14,3", "14,3–15,8", "15,9–18,8", "18,9–20,3", "> 20,3"],
      ["< 14,1", "14,1–15,7", "15,8–19,2", "19,3–20,9", "> 20,9"],
      ["< 13,9", "13,9–15,7", "15,8–19,4", "19,5–21,2", "> 21,2"],
      ["< 13,5", "13,5–14,9", "15,0–18,1", "18,2–19,6", "> 19,6"],
      ["< 13,1", "13,1–14,5", "14,6–17,5", "17,6–18,9", "> 18,9"]
    ],
    "W": [
      ["< 15,9", "15,9–17,5", "17,6–20,9", "21,0–22,6", "> 22,6"],
      ["< 15,5", "15,5–16,9", "17,0–19,8", "19,9–21,3", "> 21,3"],
      ["< 15,3", "15,3–16,9", "17,0–20,2", "20,3–21,9", "> 21,9"],
      ["< 15,1", "15,1–16,8", "16,9–20,2", "20,3–22,0", "> 22,0"],
      ["< 14,8", "14,8–16,4", "16,5–19,7", "19,8–21,3", "> 21,3"],
      ["< 15,3", "15,3–16,8", "16,9–19,9", "20,0–21,4", "> 21,4"]
    ]
  },
  "kfLauf": {
    "M": [
      ["> 1758", "1655–1758", "1447–1654", "1343–1446", "< 1343"],
      ["> 1740", "1634–1740", "1419–1633", "1311–1418", "< 1311"],
      ["> 1757", "1638–1757", "1399–1637", "1280–1398", "< 1280"],
      ["> 1763", "1640–1763", "1393–1639", "1270–1392", "< 1270"],
      ["> 1808", "1681–1808", "1425–1680", "1297–1424", "< 1297"],
      ["> 1827", "1708–1827", "1469–1707", "1349–1468", "< 1349"]
    ],
    "W": [
      ["> 1538", "1455–1538", "1286–1454", "1201–1285", "< 1201"],
      ["> 1571", "1487–1571", "1315–1486", "1229–1314", "< 1229"],
      ["> 1598", "1501–1598", "1305–1500", "1206–1304", "< 1206"],
      ["> 1613", "1510–1613", "1301–1509", "1196–1300", "< 1196"],
      ["> 1593", "1496–1593", "1300–1495", "1202–1299", "< 1202"],
      ["> 1570", "1477–1570", "1289–1476", "1195–1288", "< 1195"]
    ]
  }
};
const fitLevels=["super","gut","passabel","bitte üben","fleißig üben"];
function fitClass(level) {
  const i=fitLevels.indexOf(level);
  return i<0 ? "neutral" : "fitLevel"+i;
}
const fitNormId=id=>id==="run8"?"kfLauf":id;
const testNormKey=test=>{
  const id=test.normId??fitNormId(test.id);
  return Object.hasOwn(fitNorms,id)?id:null;
};
const fitNormSource="https://www.klugundfit.at/fileadmin/kuf/testbeschreibungen/downloads_testbeschreibungen/testbeschreibungen_gesamt.pdf";
function fitAgeAt(person,date) {
  return Number(date.slice(0,4))-Number(person.birth.slice(0,4))-Number(date.slice(5)<person.birth.slice(5));
}
function fitRating(data,test,session,id,value) {
  if (!testNormKey(test) || value===undefined) return "";
  const person=data.fitPeople?.[id] ?? {};
  if (!person.sex || !person.birth) return "Für die Einstufung M/W und Geburtsdatum ergänzen";
  const age=fitAgeAt(person,session.date);
  if (age<10 || age>15) return "Keine Altersnorm ("+age+" Jahre)";
  const cells=fitNorms[testNormKey(test)][person.sex][age-10];
  const score=testNormKey(test)==="kfLauf" ? Math.round(value) : Math.round((value+Number.EPSILON)*10)/10;
  const hits=cells.map((cell,i)=>{
    const numbers=cell.replaceAll(",",".").match(/\d+(?:\.\d+)?/g).map(Number);
    const matches=cell.startsWith("<") ? score<numbers[0] : cell.startsWith(">") ? score>numbers[0] : score>=numbers[0] && score<=numbers.at(-1);
    return matches ? fitLevels[i] : "";
  }).filter(Boolean);
  return hits.length===1 ? hits[0] : "Normgrenze nicht eindeutig";
}
// Find transitions on the same rounded score grid used by fitRating.
function fitReferenceBoundaries(key,cells,lower){
  const factor=key==="kfLauf"?1:10;
  const ranges=cells.map(cell=>{
    const numbers=cell.replaceAll(",",".").match(/\d+(?:\.\d+)?/g).map(n=>Math.round(Number(n)*factor));
    return cell.startsWith("<")?[-Infinity,numbers[0]-1]:cell.startsWith(">")?[numbers[0]+1,Infinity]:[numbers[0],numbers.at(-1)];
  });
  if(!lower)ranges.reverse();
  const boundaries=[];
  for(let i=1;i<ranges.length;i++){
    const left=ranges[i-1][1],right=ranges[i][0];
    if(right!==left+1)return [];
    boundaries.push((left+.5)/factor);
  }
  return boundaries;
}
function fitSelect(label,options,value) {
  const field=node("label",label), select=node("select");
  select.replaceChildren(...options.map(([id,text])=>new Option(text,id)));
  select.value=value; field.append(select);
  return [field,select];
}
function fitPersonFields(id) {
  const info=state.fitPeople?.[id] ?? {};
  const box=node("div",undefined,"fitPerson");
  const [sexLabel,sex]=fitSelect("Geschlecht",[["","Offen"],["M","M · Männlich"],["W","W · Weiblich"]],info.sex ?? "");
  const dateLabel=node("label","Geburtsdatum"), birth=node("input");
  birth.type="date"; birth.value=info.birth ?? "";
  dateLabel.append(birth);box.append(sexLabel,dateLabel);
  function save(key,value) {
    return run(()=>commit(data=>{
      const profile=((data.fitPeople ??={})[id] ??={});
      if (value) profile[key]=value; else delete profile[key];
    }));
  }
  sex.onchange=()=>save("sex",sex.value);
  birth.onchange=()=>save("birth",birth.value);
  return box;
}
