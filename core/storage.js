"use strict";
let db;
function openDatabase() {
  return new Promise((resolve,reject) => {
    const req = indexedDB.open("biondeksport-prototyp",1);
    req.onupgradeneeded = () => req.result.createObjectStore("data");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
let activeWrites = 0;
function transaction(edit) {
  if (edit) activeWrites++;
  const result = runTransaction(edit);
  return edit ? result.finally(() => { activeWrites--; }) : result;
}
function runTransaction(edit) {
  return new Promise((resolve,reject) => {
    const tx = db.transaction("data", edit ? "readwrite" : "readonly");
    const table = tx.objectStore("data");
    const req = table.get("work");
    let result, failure;
    req.onsuccess = () => {
      try {
        result = validate(req.result ?? empty());
        if (edit) { result = edit(result) ?? result; table.put(validate(result),"work"); }
      } catch (err) { failure = err; tx.abort(); }
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure || tx.error || Error("Speichern fehlgeschlagen."));
  });
}
