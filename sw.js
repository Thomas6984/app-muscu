/* Réseau d'abord, copie locale si la salle n'a pas de réseau. À chaque mise à jour, augmenter VERSION ici et ?v= dans index.html. */
const VERSION = 'muscu-13';
const DESSINS = ['presse', 'tirage-vertical', 'pec-deck', 'leg-curl', 'elevations-halteres', 'triceps', 'hip-thrust', 'tirage-horizontal', 'incline-machine', 'extension', 'crunch', 'pupitre-machine', 'rameur', 'velo-tapis'].flatMap(d => [`dessins/${d}-1.webp`, `dessins/${d}-2.webp`]);
const FICHIERS = [...DESSINS, './', 'index.html', 'style.css', 'app.js', 'coach.js', 'config.json', 'programme.json', 'videos.json', 'bibliotheque.json', 'manifest.webmanifest', 'polices/lexend.woff2', 'icones/icone-192.png', 'icones/icone-512.png', 'icones/apple-touch-icon-2.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
// D'autres applis partagent la même adresse : on ne supprime que nos anciennes copies.
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('muscu-') && n !== VERSION).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION), copie = await c.match(e.request, { ignoreSearch: true });
    // no-cache : sans lui, le navigateur peut rendre l'ancien code pendant 10 minutes, avec le nouveau programme.
    const reseau = fetch(e.request.url, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(u.origin + u.pathname, r.clone()); return r; });
    if (!copie) return reseau;
    reseau.catch(() => {});
    return Promise.race([reseau.catch(() => copie), new Promise(f => setTimeout(() => f(copie), 2500))]);
  })());
});
