"use strict";
function csvRows(text) {
  text = text.replace(/^\uFEFF/, "");
  const header = text.trimStart().split(/[\r\n]/,1)[0];
  const delimiter = [";",",","\t"].find(c => header.includes(c)) || ";";
  const rows = [];
  let row = [], value = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i+1] === '"') { value += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && c === delimiter) { row.push(value); value = ""; }
    else if (!quoted && (c === "\n" || c === "\r")) {
      if (c === "\r" && text[i+1] === "\n") i++;
      row.push(value); rows.push(row); row = []; value = "";
    } else value += c;
  }
  if (quoted) throw Error("Offene Anführungszeichen in der CSV-Datei.");
  row.push(value); rows.push(row);
  return rows;
}
async function excelRows(bytes) {
  const zip = await JSZip.loadAsync(bytes);
  async function xml(path) {
    const file = zip.file(path);
    if (!file || file._data?.uncompressedSize > 16000000) throw Error("Excel-Datei unvollständig oder zu groß.");
    const document = new DOMParser().parseFromString(await file.async("string"),"application/xml");
    if (document.getElementsByTagName("parsererror").length) throw Error("Beschädigtes Excel-Arbeitsblatt.");
    return document;
  }
  const all = (node,tag) => Array.from(node.getElementsByTagNameNS("*",tag));
  const book = await xml("xl/workbook.xml");
  const rels = all(await xml("xl/_rels/workbook.xml.rels"),"Relationship");
  const pathOf = rel => new URL(rel.getAttribute("Target"),"https://workbook.invalid/xl/workbook.xml").pathname.slice(1);
  const first = all(book,"sheet")[0];
  const rel = rels.find(r => r.getAttribute("Id") === first?.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships","id"));
  if (!rel || !rel.getAttribute("Type").endsWith("/worksheet")) throw Error("Das erste Excel-Blatt muss eine Schülerliste enthalten.");
  const stringsRel = rels.find(r => r.getAttribute("Type").endsWith("/sharedStrings"));
  const words = node => all(node,"t").map(t=>t.textContent).join("");
  const strings = stringsRel ? all(await xml(pathOf(stringsRel)),"si").map(words) : [];
  const date1904=["1","true"].includes(all(book,"workbookPr")[0]?.getAttribute("date1904"));
  const rows=all(await xml(pathOf(rel)),"row").map(row => {
    const values = [];
    for (const cell of all(row,"c")) {
      const col = /^([A-Z]+)/.exec(cell.getAttribute("r") || "");
      const index = col ? [...col[1]].reduce((n,c)=>26*n+c.charCodeAt(0)-64,0)-1 : values.length;
      if(index > 16383) throw Error("Ungültige Excel-Spalte.");
      const raw = all(cell,"v")[0]?.textContent ?? "";
      const kind = cell.getAttribute("t");
      values[index] = kind === "s" ? (raw===""?"":strings[Number(raw)]??"") : kind === "inlineStr" ? words(cell) :
        (!kind || kind==="n") && raw!=="" && Number.isFinite(Number(raw)) ? Number(raw) : raw;
    }
    return values;
  });
  return {rows,date1904};
}
const rosterImportFields=[
  ["first","Vorname",["vorname","vornamen","rufname","schülervorname","schuelervorname","first name","firstname","given name","givenname"]],
  ["last","Nachname",["nachname","familienname","zuname","name","schülernachname","schuelernachname","last name","lastname","surname","familyname"]],
  ["sex","Geschlecht",["geschlecht","geschl","geschl m w","geschlecht m w","m/w","w/m","sex","gender"]],
  ["birth","Geburtsdatum",["geburtsdatum","geburtsdat","gebdatum","gebdat","geburtsdatum tt mm jjjj","birth date","geburtstag","geb","date of birth","birthdate","birthday","dob"]],
  ["cls","Klasse",["klasse","klassenbezeichnung","klassename","klassennamen","class","class name","jahrgang klasse"]]
];
const rosterCell=value=>String(value??"").trim();
const rosterHeader=value=>rosterCell(value).normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]/g,"");
function detectRosterColumns(header) {
  return Object.fromEntries(rosterImportFields.map(([key,,aliases])=>{
    const candidates=header.flatMap((value,i)=>aliases.some(alias=>rosterHeader(alias)===rosterHeader(value))?[i]:[]);
    return [key,candidates.length===1?candidates[0]:-1];
  }));
}
function rosterBirth(value,date1904=false) {
  let iso;
  if(typeof value==="number"){
    // Excel's 1900 calendar contains a fictitious leap day at serial 60.
    if(!Number.isFinite(value)||value<0)return "";
    const serial=Math.floor(value);
    if(!date1904&&serial===60)return "";
    const base=date1904?Date.UTC(1904,0,1):Date.UTC(1899,11,serial<60?31:30);
    const date=new Date(base+serial*86400000);
    iso=Number.isFinite(date.getTime())?date.toISOString().slice(0,10):"";
  }else{
    const text=rosterCell(value);
    const match=/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text);
    iso=match?match[3]+"-"+match[2].padStart(2,"0")+"-"+match[1].padStart(2,"0"):text;
    if(/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?Z?$/.test(iso))iso=iso.slice(0,10);
  }
  return validDate(iso)&&iso<=todayLocal()?iso:"";
}
function mapRosterRows(rows,columns,date1904=false) {
  return rows.map(row=>{
    const values={},issues={};
    for(const [key] of rosterImportFields){
      const index=columns[key],raw=index>=0?row[index]:undefined,text=rosterCell(raw);
      let value=text;
      if(key==="sex"){const key=rosterHeader(text);value=["m","mannlich","male"].includes(key)?"M":["w","weiblich","female","f"].includes(key)?"W":"";}
      else if(key==="birth")value=rosterBirth(raw,date1904);
      else if(text.length>100)value="";
      values[key]=value;
      if(!value)issues[key]=text?"Ungültig: "+text:"Fehlt";
    }
    return {values,issues};
  });
}
async function readRosterFile(file) {
  if (file.size > 8000000) throw Error("Liste zu groß (maximal 8 MB).");
  const bytes = await file.arrayBuffer();
  let rows,date1904=false;
  if (/\.xlsx$/i.test(file.name)) ({rows,date1904}=await excelRows(bytes));
  else if (/\.csv$/i.test(file.name)) {
    let text;
    try { text = new TextDecoder("utf-8",{fatal:true}).decode(bytes); }
    catch { text = new TextDecoder("windows-1252").decode(bytes); }
    rows = csvRows(text);
  } else throw Error("Bitte eine .xlsx- oder .csv-Datei wählen.");
  const nonempty = rows.filter(row => row.some(v => rosterCell(v)));
  if (!nonempty.length) throw Error("Die Liste enthält keine Personen.");
  return {rows:nonempty,date1904};
}
