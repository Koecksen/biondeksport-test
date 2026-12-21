"use strict";
async function prepareOffline() {
  try {
    const workers = navigator.serviceWorker;
    if (!workers) throw Error("Service Worker fehlt");
    let controller=workers.controller;
    let updateReady=false;
    let waiting=false;
    const showStatus=()=>{
      if (waiting) {
        const info=node("button","Update verfügbar · v"+APP_VERSION);
        info.onclick=()=>{
          const busy=activeWrites || pendingResultWrites.size || contentDrafts.size ||
            document.querySelector("#resultList :invalid");
          alert(busy ? "Bitte zuerst alle Eingaben prüfen und das Speichern abwarten." :
            "Eingaben abschließen und Uhren beenden. Dann alle BiondekSport-Fenster und Tabs schließen und die App erneut öffnen.");
        };
        $("offline").replaceChildren(info);
      } else if (updateReady) {
        const refresh=node("button","Neue Version öffnen");
        refresh.onclick=()=>{
          if (activeWrites || pendingResultWrites.size || contentDrafts.size ||
              document.querySelector("#resultList :invalid")) {
            alert("Bitte zuerst alle Eingaben prüfen und das Speichern abwarten.");
            return;
          }
          if (confirm("Jetzt neu laden? Offene Formulare und laufende Uhren gehen verloren. Gespeicherte Daten bleiben erhalten.")) location.reload();
        };
        $("offline").replaceChildren(refresh);
      } else if (workers.controller) $("offline").textContent="Offline bereit · Version "+APP_VERSION;
    };
    workers.addEventListener("controllerchange",()=>{
      if (controller && controller!==workers.controller) updateReady=true;
      waiting=false;
      controller=workers.controller;
      showStatus();
    });
    showStatus();
    const registration=await workers.register("./sw.js",{updateViaCache:"none"});
    const checkUpdate=()=>registration.update().catch(()=>{});
    window.addEventListener("focus",checkUpdate);
    window.addEventListener("online",checkUpdate);
    checkUpdate();
    function monitor() {
      const installing=registration.installing;
      const sync=()=>{
        waiting=Boolean(workers.controller && registration.waiting);
        if (installing?.state==="redundant" && !workers.controller) {
          $("offline").textContent="Offline-Einrichtung fehlgeschlagen · Bitte neu laden";
        } else showStatus();
      };
      installing?.addEventListener("statechange",sync);
      sync();
    }
    registration.addEventListener?.("updatefound",monitor);
    monitor();
  } catch { if (!navigator.serviceWorker?.controller) $("offline").textContent = "Offline nicht eingerichtet · Version "+APP_VERSION; }
}
