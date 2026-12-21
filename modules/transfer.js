"use strict";
function setupTransfer() {
  let pending, importBase;
  $("transfer").onclick = () => {
    pending = null; $("loadFile").value = ""; $("preview").textContent = ""; $("apply").hidden = true; $("files").showModal();
  };
  async function backup() {
    if (pendingResultWrites.size) await Promise.all(pendingResultWrites);
    if (contentDrafts.size || document.querySelector("#resultList :invalid")) {
      throw Error("Bitte zuerst ungespeicherte Eingaben prüfen.");
    }
    const data = await transaction();
    const exported={...data,sportOffers:data.sportOffers??{version:1,items:[],categories:[]},standaloneTournaments:data.standaloneTournaments??[]};
    const stamp = new Date().toISOString().replace(/[:.]/g,"-");
    const file = new File([JSON.stringify(exported,null,2)],"BiondekSport-Sicherung-"+stamp+".json",{type:"application/json"});
    if (file.size > 16000000) alert("Diese Sicherung überschreitet die Importgrenze von 16 MB.");
    return file;
  }
  const share = $("shareBackup");
  if (share && navigator.canShare && navigator.maxTouchPoints) {
    share.hidden = false;
    share.onclick = () => run(async () => {
      const files = [await backup()];
      if (!navigator.canShare({files})) throw Error("Teilen nicht verfügbar. Bitte Datei exportieren.");
      try { await navigator.share({files}); }
      catch (error) { if (error.name !== "AbortError") throw error; }
    });
  }
  $("saveFile").onclick = () => run(async () => {
    const file = await backup();
    const url = URL.createObjectURL(file);
    const link = node("a"); link.href = url;
    link.download = file.name;
    document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url),60000);
  });
  $("loadFile").onchange = () => run(async () => {
    const file = $("loadFile").files[0];
    pending = null; $("apply").hidden = true; $("preview").textContent = "";
    if (!file) return;
    if (file.size > 16000000) throw Error("Datei zu groß.");
    const raw = JSON.parse(await file.text());
    const legacyTournaments = raw?.standaloneTournaments===undefined;
    const legacyOffers = raw?.sportOffers===undefined;
    const legacyTimers = raw?.timerTemplates===undefined;
    const data = validate(raw);
    const local = await transaction();
    if ($("loadFile").files[0] !== file) return;
    if (legacyOffers && local.sportOffers) data.sportOffers=local.sportOffers;
    if (data.sportOffers && local.sportOffers?.rotpunktReferenceInstalled===true) {
      data.sportOffers.rotpunktReferenceInstalled=true;
    }
    if (data.sportOffers && local.sportOffers?.researchR01Installed===true) data.sportOffers.researchR01Installed=true;
    if (legacyTimers && local.timerTemplates) data.timerTemplates=local.timerTemplates;
    if (legacyTournaments && local.standaloneTournaments) data.standaloneTournaments=local.standaloneTournaments;
    pending = data; importBase = JSON.stringify(local);
    const counts=d=>[
      ["Externe Sportangebote",d.sportOffers?.items],["Hallenpläne",d.hallPlans],["Stationsvorlagen",d.hallTemplates],
      ["Timer-Vorlagen",d.timerTemplates?.items],["Eigenständige Turniere",d.standaloneTournaments],["Gruppen",d.groups],["Einheiten",d.sessions]
    ].map(([label,entries])=>label+": "+(entries?.length??0)).join(", ");
    $("preview").textContent="Vorhanden – "+counts(local)+". Importdatei – "+counts(data)+". Die Übernahme ersetzt den gesamten Arbeitsstand einschließlich Personen, Anwesenheit, Leistungen und persönlichen Einstellungen.";
    if (legacyOffers) $("preview").textContent+=" Ältere Sicherung ohne Sportangebote. Lokale Angebote bleiben erhalten.";
    if (legacyTimers) $("preview").textContent+=" Ältere Sicherung ohne Timer-Vorlagen. Lokale Vorlagen bleiben erhalten.";
    if (legacyTournaments && local.standaloneTournaments?.length) $("preview").textContent+=" Ältere Sicherung ohne eigenständige Turniere. Lokale Turniere bleiben erhalten.";
    $("apply").hidden = false;
  });
  $("apply").onclick = () => run(async () => {
    const replacement=pending, expected=importBase;
    if (!replacement || !window.confirm($("preview").textContent+" Jetzt vollständig ersetzen?")) return;
    await commit(current => {
      if (JSON.stringify(current) !== expected) throw Error("Lokaler Stand verändert. Bitte Datei erneut auswählen.");
      return replacement;
    });
    $("files").close();
  });
}
