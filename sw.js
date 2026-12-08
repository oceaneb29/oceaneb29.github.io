/* Fichier généré par build.mjs : cache hors connexion du site. */
const VERSION = "497e13fae3";
const FILES = ["./","assets/app.js","assets/icon-180.png","assets/icon-512.png","assets/icon.svg","assets/style.css","chapitre.html","data/adn/a1.js","data/adn/a2.js","data/adn/a3.js","data/adn/h7.js","data/adn/h8.js","data/adn/h9.js","data/adn/v4.js","data/adn/v5.js","data/adn/v6.js","data/anat/cou.js","data/anat/mi.js","data/anat/ms.js","data/anat/rachis.js","data/anat/tete1.js","data/anat/tete2.js","data/biocell/h1.js","data/biocell/h10.js","data/biocell/h12.js","data/biocell/h14.js","data/biocell/h3.js","data/biocell/h5.js","data/biocell/h7.js","data/biocell/h8.js","data/biochimie/b1.js","data/biochimie/b3.js","data/biochimie/b4.js","data/biochimie/b5.js","data/biochimie/b6.js","data/biochimie/b7.js","data/comm/adh.js","data/comm/conj.js","data/comm/epi.js","data/comm/muscle.js","data/comm/s1.js","data/comm/s2.js","data/genetique/g1.js","data/genetique/g2.js","data/genetique/g3.js","data/genetique/g4.js","data/genetique/g5.js","data/genetique/g6.js","data/genetique/g7.js","data/genetique/g8.js","data/histo/os.js","data/histo/tc.js","data/histo/te.js","data/lipides/l1.js","data/lipides/l2.js","data/matieres.js","data/microbio/m1.js","data/microbio/m3.js","data/microbio/m4.js","data/microbio/m5.js","data/microbio/m6.js","data/pharmaco/ph1.js","data/pharmaco/ph2.js","data/pharmaco/ph3.js","data/transport/tm1.js","data/transport/tm2.js","data/transport/tm3.js","data/transversal/liens.js","examen.html","index.html","manifest.webmanifest","matiere.html","suivi.html"];
self.addEventListener("install", e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// Réseau d'abord (contenu à jour), cache si hors connexion
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const cp = r.clone(); caches.open(VERSION).then(c => c.put(e.request, cp)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match("./index.html"))));
});
