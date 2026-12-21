importScripts("./core/version.js");
importScripts("./library/offline.js");
importScripts("./library/drafts-offline.js");
const local = ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname);
const previews = local ? draftAssets : {revision:"public",files:[]};
// Let the browser activate updates only after all old clients have closed.
const scopePath = self.registration ? new URL(self.registration.scope).pathname : "/";
const cachePrefix = "biondeksport-prototyp-" + (scopePath === "/" ? "" : encodeURIComponent(scopePath)+"-") + "v";
const cacheName = cachePrefix + APP_VERSION + "-profile-" + libraryAssets.revision + "-" + previews.revision;
const files = ["./modules/offers-research.js", "./assets/offers/01-klettern-berg.svg", "./assets/offers/02-wassersport.svg", "./assets/offers/03-wintersport.svg", "./assets/offers/04-ballsport.svg", "./assets/offers/05-rueckschlagspiele-tennisschlaeger.svg", "./assets/offers/06-outdoor.svg", "./assets/offers/07-kampfsport.svg", "./assets/offers/08-tanz.svg", "./assets/offers/09-fitness.svg", "./assets/offers/10-radsport.svg", "./assets/offers/11-trendsport.svg", "./assets/offers/12-sonstige.svg", "./modules/offers.js", "./styles/offers.css", "./modules/mobile.js", "./styles/mobile.css", "./modules/student-report.js", "./modules/student-development.js", "./styles/students.css", "./styles/groups.css", "./styles/lesson.css", "./modules/home.js", "./styles/home.css", "./modules/library-print.js", "./styles/library-print.css", "./library/offline.js", "./modules/library.js", "./modules/hall-library.js", "./styles/library.css", "./", "./index.html", "./app.js", "./core/demo.js", "./modules/students.js", "./core/version.js", "./core/dom.js", "./core/model.js", "./core/storage.js", "./core/offline.js", "./modules/transfer.js", "./styles/theme.css", "./teams.js", "./competition.js", "./tournament-ui.js", "./styles/planner.css", "./styles/test-catalog.css", "./modules/test-catalog.js", "./hall.js", "./hall.css", "./timer-audio.js", "./audio/timer/Boxgong-B.wav", "./audio/timer/Countdown-Piep-A.wav", "./audio/timer/Dreifachgong-B.wav", "./audio/timer/LICENSES.md", "./audio/timer/Trillerpfeife-B.wav",  "./timers.js", "./styles/timers.css", "./klugfit.js", "./performances.js", "./schedule.js", "./views.js", "./dashboard.js", "./groups.js", "./statistics.js", "./lists.js", "./vendor/jszip.min.js", "./style.css", "./app.webmanifest", "./icon-192.png", "./icon-512.png"];
self.addEventListener("install", event => event.waitUntil(
  caches.open(cacheName).then(cache => cache.addAll(files.concat(libraryAssets.files, previews.files).map(path => new Request(path,{cache:"reload"}))))
));
self.addEventListener("activate", event => event.waitUntil((async () => {
  await self.clients.claim();
  // Only caches created by this application. Never touch IndexedDB.
  const names = await caches.keys();
  const previous = names.filter(name => name.startsWith(cachePrefix) && /^\d+-profile-/.test(name.slice(cachePrefix.length)) && name !== cacheName);
  await Promise.allSettled(previous.map(name => caches.delete(name)));
})()));
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET" || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(caches.open(cacheName).then(async cache => {
    const hit = await cache.match(event.request) || (event.request.mode === "navigate" && await cache.match("./"));
    return hit || fetch(event.request);
  }));
});
