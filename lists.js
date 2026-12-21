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
  return all(await xml(pathOf(rel)),"row").map(row => {
    const values = [];
    for (const cell of all(row,"c")) {
      const col = /^([A-Z]+)/.exec(cell.getAttribute("r") || "");
      const index = col ? [...col[1]].reduce((n,c)=>26*n+c.charCodeAt(0)-64,0)-1 : values.length;
      if(index > 16383) throw Error("Ungültige Excel-Spalte.");
      const raw = all(cell,"v")[0]?.textContent ?? "";
      const kind = cell.getAttribute("t");
      values[index] = kind === "s" ? strings[Number(raw)] : kind === "inlineStr" ? words(cell) : raw;
    }
    return values;
  });
}
async function readRosterFile(file) {
  if (file.size > 8000000) throw Error("Liste zu groß (maximal 8 MB).");
  const bytes = await file.arrayBuffer();
  let rows;
  if (/\.xlsx$/i.test(file.name)) rows = await excelRows(bytes);
  else if (/\.csv$/i.test(file.name)) {
    let text;
    try { text = new TextDecoder("utf-8",{fatal:true}).decode(bytes); }
    catch { text = new TextDecoder("windows-1252").decode(bytes); }
    rows = csvRows(text);
  } else throw Error("Bitte eine .xlsx- oder .csv-Datei wählen.");
  const nonempty = rows.filter(row => row.some(v => v?.trim()));
  const header = (nonempty.shift() || []).map(v => v.trim().toLowerCase());
  const columns = ["klasse","nachname","vorname"].map(key=>header.indexOf(key));
  if (columns.includes(-1)) throw Error("Erwartete Überschriften: Nachname, Vorname, Klasse.");
  if (!nonempty.length) throw Error("Die Liste enthält keine Personen.");
  return nonempty.map((row,i) => {
    const fields = columns.map(c=>(row[c] || "").trim());
    if (!fields.every(v=>v && v.length<=100)) throw Error("Person "+(i+1)+": Klasse, Nachname und Vorname vollständig angeben (je max. 100 Zeichen).");
    return fields;
  });
}
