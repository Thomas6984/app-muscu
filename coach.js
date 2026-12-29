'use strict';
/* Partage des séances avec Thomas (sur accord de chacune) et espace coach. */
let API = '';
const CLE_COACH = 'muscu:coach', CLE_PROG = 'muscu:programme';
let C = { code: null, brouillon: null }, recues = null, erreurCoach = '', occupe = false;
const copie = o => JSON.parse(JSON.stringify(o));
const stocker = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
const relire = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };

async function api(corps) {
  const a = new AbortController(), t = setTimeout(() => a.abort(), 25000);
  try {
    // Corps en texte simple : Google refuse les autres formats depuis une autre adresse.
    const r = await fetch(API, { method: 'POST', body: JSON.stringify(corps), signal: a.signal, redirect: 'follow' });
    if (!r.ok) throw new Error('reseau');
    const j = await r.json();
    if (j.erreur) throw new Error(j.erreur);
    return j;
  } finally { clearTimeout(t); }
}
const raison = e => e.message === 'code' ? 'Ce code n’est pas reconnu.' : e.message === 'serveur' || e.message === 'refusé' ? 'Le serveur a refusé la demande. Réessaie dans un instant.' : 'Pas de réponse. Vérifie ta connexion, puis réessaie.';

/* ---------- contrôle du programme ---------- */
const borne = (v, a, b) => { const n = nombre(v); return n !== null && Number.isInteger(n) && n >= a && n <= b; };
function defauts(p) {
  const L = [];
  if (!p || typeof p !== 'object' || !p.exercices || !p.profils) return ['Le programme est incomplet.'];
  for (const [id, x] of Object.entries(p.exercices)) {
    if (!/^[a-z0-9-]{1,40}$/.test(id) || !x || !String(x.nom || '').trim()) L.push('Un exercice n’a pas de nom.');
    else if (x.video && !lienVideo(x)) L.push(`${x.nom} : le lien vidéo doit venir de YouTube.`);
  }
  for (const [k, q] of Object.entries(p.profils)) {
    if (!/^[a-z]{1,20}$/.test(k) || !q?.nom || !q.mot || !q.seances) { L.push('Un profil est incomplet.'); continue; }
    for (const [l, ids] of Object.entries(q.seances)) if (!/^[A-Z]$/.test(l) || !Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length || ids.some(i => !p.exercices[i])) L.push(`${q.nom} : la séance ${l} doit contenir au moins un exercice, sans doublon.`);
    if (!q.actif) continue;
    if (!borne(q.series, 1, 6)) L.push(`${q.nom} : indique entre 1 et 6 séries.`);
    if (!borne(q.repsMin, 1, 30) || !borne(q.repsMax, 1, 30) || +q.repsMin > +q.repsMax) L.push(`${q.nom} : vérifie les répétitions (de 1 à 30, le minimum avant le maximum).`);
    if (!borne(q.repos, 15, 300)) L.push(`${q.nom} : le repos doit être entre 15 et 300 secondes.`);
  }
  return [...new Set(L)];
}
function mettreEnPlace(p) {
  for (const q of Object.values(p.profils)) { for (const c of ['series', 'repsMin', 'repsMax', 'repos']) if (q[c] !== undefined) q[c] = nombre(q[c]) ?? undefined; q.echauffement ||= ''; q.cardio ||= ''; }
  return p;
}

/* ---------- partage côté cliente ---------- */
const partageActif = () => !!API && !!D.code && D.codeQui === D.moi;
function partage() {
  if (!API || !moi()) return '';
  if (partageActif()) return '<section class="carte"><h2>Partage avec Thomas activé</h2><p class="gris">Il voit tes séances enregistrées : kilos, répétitions, muscle senti, cardio, ressenti et mots.</p><button class="btn nu" data-a="arreterPartage">Arrêter le partage</button></section>';
  return `<section class="carte"><h2>Partager avec Thomas</h2><p>Avec le code qu’il t’a donné, Thomas verra tes séances enregistrées : kilos, répétitions, muscle senti, cardio, ressenti et mots. Tu peux arrêter quand tu veux.</p><label class="gris" for="code">Ton code</label><input class="champ code" id="code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" placeholder="ABCD-EFGH"><button class="btn" data-a="activerPartage">Activer le partage</button></section>`;
}
const etatEnvoi = s => !partageActif() ? '' : `<p class="gris">${s.envoye ? 'Envoyée à Thomas' : 'Sera envoyée à Thomas dès que le réseau revient'}</p>`;

async function activerPartage() {
  const champ = $('#code'), code = champ.value.trim();
  if (code.replace(/[^a-z0-9]/gi, '').length !== 8) { champ.focus(); return dire('Le code contient 8 lettres ou chiffres.'); }
  if (occupe) return; occupe = true; dire('Vérification du code…');
  try {
    const { qui } = await api({ action: 'entrer', code });
    if (qui === 'coach') return dire('Ce code ouvre l’espace coach, en bas de cette page.');
    if (qui !== D.moi) return dire('Ce code n’est pas celui de ' + moi().nom + '.');
    D.code = code; D.codeQui = qui;
    const { seances } = await api({ action: 'lire', code });
    const connues = new Set(D.seances.map(s => s.id));
    for (const s of seances) if (!connues.has(s.id) && !D.aSupprimer.includes(s.id)) D.seances.push({ ...s, envoye: true });
    garder(); afficher(true); dire('Partage activé.');
  } catch (e) { D.code = D.codeQui = null; dire(raison(e)); }
  finally { occupe = false; }
  synchroniser();
}
let synchro = false;
async function synchroniser() {
  if (synchro || !API || !D.code) return;
  synchro = true;
  const code = D.code, qui = D.codeQui; let change = false;
  try {
    if (D.aSupprimer.length) { const ids = [...D.aSupprimer]; await api({ action: 'supprimer', code, ids }); D.aSupprimer = D.aSupprimer.filter(i => !ids.includes(i)); garder(); }
    const att = D.seances.filter(s => s.qui === qui && !s.envoye).slice(0, 20);
    if (att.length) {
      const { recus } = await api({ action: 'envoyer', code, seances: att.map(s => ({ ...s, noms: Object.fromEntries(Object.keys(s.sets).map(i => [i, exo(i).nom])) })) });
      for (const s of D.seances) if (recus.includes(s.id)) { s.envoye = true; change = true; }
      garder();
    }
    change = await chargerProgramme(code) || change;
  } catch (e) {
    if (e.message === 'code' && D.code === code) { D.code = D.codeQui = null; garder(); change = true; dire('Ton code a changé. Demande le nouveau à Thomas.'); }
  } finally { synchro = false; }
  if (change && ['accueil', 'profil', 'historique', 'exercices'].includes(route()[0]) && !dialogue.open && !document.activeElement?.matches('input,textarea')) afficher(true);
}
async function chargerProgramme(code) {
  const { programme } = await api({ action: 'programme', code });
  if (!programme || defauts(programme).length || JSON.stringify(programme) === JSON.stringify(relire(CLE_PROG))) return false;
  stocker(CLE_PROG, programme); P = mettreEnPlace(programme); return true;
}
addEventListener('online', () => synchroniser());
document.addEventListener('visibilitychange', () => { if (!document.hidden) synchroniser(); });

/* ---------- espace coach ---------- */
const garderCoach = () => stocker(CLE_COACH, C);
const B = () => C.brouillon || P;
function modifier(f) { C.brouillon ??= copie(P); f(C.brouillon); garderCoach(); const b = $('#publier'); if (b) b.hidden = false; }
const barrePublier = () => `<div id="publier" class="publier" ${C.brouillon ? '' : 'hidden'}><button class="btn nu" data-a="annulerBrouillon">Annuler</button><button class="btn" data-a="publier">Publier</button></div>`;
const champ = (chemin, nom, v, o = {}) => { const id = 'c-' + chemin.replace(/\W/g, '-'); return `<div class="champs"><label for="${id}">${esc(nom)}</label>${o.long ? `<textarea id="${id}" data-b="${chemin}" maxlength="${o.max || 1500}">${esc(v)}</textarea>` : `<input class="champ" id="${id}" data-b="${chemin}" value="${esc(v)}" ${o.num ? 'inputmode="numeric" maxlength="3" data-num="1"' : `maxlength="${o.max || 200}"`} ${o.url ? 'inputmode="url" autocapitalize="off"' : ''} placeholder="${esc(o.ex)}" autocomplete="off">`}</div>`; };
const seancesDe = k => (recues || []).filter(s => s.qui === k && s.sets).sort((a, b) => a.date < b.date ? 1 : -1);
const attente = () => erreurCoach ? `<section class="carte"><p>${esc(erreurCoach)}</p><button class="btn clair" data-a="actualiser">Réessayer</button></section>` : '<section class="carte"><p class="gris">Chargement des séances…</p></section>';

Object.assign(ecrans, {
  coach() {
    if (!API) return haut('Espace coach', { retour: 'accueil' }) + '<div class="corps"><section class="carte"><h2>Pas encore connecté</h2><p>L’espace coach s’ouvrira quand la feuille de suivi de Thomas sera reliée à l’appli.</p></section></div>';
    if (!C.code) return haut('Espace coach', { retour: 'accueil' }) + '<div class="corps"><section class="carte"><h2>Réservé à Thomas</h2><label class="gris" for="codecoach">Code coach</label><input class="champ code" id="codecoach" type="password" autocomplete="off" autocapitalize="characters" maxlength="12"><button class="btn" data-a="entrerCoach">Entrer</button></section></div>';
    return haut('Espace coach', { retour: 'accueil', droite: '<button class="btn court clair" data-a="actualiser">Actualiser</button>' }) + `<div class="corps avecbarre">${recues ? '' : attente()}${Object.entries(B().profils).map(([k, p]) => { const L = seancesDe(k), d = L[0]; return `<section class="carte"><h2>${esc(p.nom)}</h2><p class="gris">${p.actif ? 'Séances ouvertes' : 'Séances fermées'}${recues ? `. ${d ? `${pluriel(L.length, 'séance')} reçue${L.length > 1 ? 's' : ''}, la dernière ${jour(d.date).toLowerCase()}` : 'Aucune séance reçue'}` : ''}</p><button class="btn" data-a="aller" data-vers="suivi-${k}">Voir ses séances</button><button class="btn clair" data-a="aller" data-vers="reglerprofil-${k}">Modifier son programme</button></section>`; }).join('')}<section class="carte"><h2>Exercices et vidéos</h2><p class="gris">Consignes, liens YouTube et nouveaux exercices.</p><button class="btn clair" data-a="aller" data-vers="reglerexos">Modifier les exercices</button></section><button class="btn nu" data-a="sortirCoach">Quitter l’espace coach sur cet appareil</button></div>${barrePublier()}`;
  },
  suivi(k) {
    const p = B().profils[k]; if (!p || !C.code) return ecrans.coach();
    const L = seancesDe(k), ev = {};
    for (const s of [...L].reverse()) for (const [id, t] of Object.entries(s.sets)) (ev[id] ??= []).push(Math.max(...t.map(q => q.kg)));
    const lignes = Object.entries(ev).filter(([, t]) => t.length > 1);
    return haut('Séances de ' + p.nom, { retour: 'coach' }) + `<div class="corps">${!recues ? attente() : !L.length ? '<section class="carte"><h2>Aucune séance reçue</h2><p class="gris">Ses séances apparaîtront ici quand elle aura activé le partage avec son code et enregistré une séance.</p></section>' : `${lignes.length ? `<section class="carte"><h2>Évolution des charges</h2>${lignes.map(([id, t]) => `<p><b>${esc(exo(id).nom)}</b><br>${fr(t[0])} kg au début, ${fr(t.at(-1))} kg la dernière fois</p>`).join('')}</section>` : ''}${L.map(s => `<section class="carte"><h2>${jour(s.date)}</h2><p class="gris">Séance ${esc(s.seance)}${s.ressenti ? ', ' + esc(s.ressenti.toLowerCase()) : ''}${s.cardio ? ', cardio fait' : ', cardio non fait'}</p>${s.note ? `<p class="conseil">${esc(s.note)}</p>` : ''}${Object.entries(s.sets).map(([id, t]) => `<p><b>${esc(exo(id).nom)}</b><br>${resume(t)}${s.senti?.[id] ? `<br><span class="gris">Muscle senti : ${esc(s.senti[id].toLowerCase())}</span>` : ''}</p>`).join('')}</section>`).join('')}`}</div>`;
  },
  reglerprofil(k) {
    const p = B().profils[k]; if (!p || !C.code) return ecrans.coach();
    const b = `profils.${k}.`;
    return haut('Programme de ' + p.nom, { retour: 'coach' }) + `<div class="corps avecbarre"><section class="carte"><h2>Ton mot</h2>${champ(b + 'mot.titre', 'Titre', p.mot.titre)}${champ(b + 'mot.texte', 'Message', p.mot.texte, { long: 1 })}</section><section class="carte"><h2>${p.actif ? 'Séances ouvertes' : 'Séances fermées'}</h2><p class="gris">${p.actif ? 'Elle peut commencer ses séances.' : 'Elle voit les fiches, mais ne peut pas commencer de séance.'}</p><button class="btn clair" data-a="ouvrir" data-k="${k}">${p.actif ? 'Fermer ses séances' : 'Ouvrir ses séances'}</button></section>${p.actif ? `<section class="carte"><h2>Objectifs</h2><div class="deux">${champ(b + 'series', 'Séries', p.series, { num: 1 })}${champ(b + 'repos', 'Repos (secondes)', p.repos, { num: 1 })}${champ(b + 'repsMin', 'Répétitions, minimum', p.repsMin, { num: 1 })}${champ(b + 'repsMax', 'Répétitions, maximum', p.repsMax, { num: 1 })}</div>${champ(b + 'echauffement', 'Échauffement', p.echauffement)}${champ(b + 'cardio', 'Fin de séance', p.cardio)}</section>` : ''}${Object.entries(p.seances).map(([l, L]) => `<section class="carte"><h2>Séance ${l}</h2><div class="ordre">${L.map((id, i) => `<div><span>${esc(B().exercices[id]?.nom)}</span><button class="rond" data-a="bouger" data-k="${k}" data-l="${l}" data-n="${i}" data-s="-1" ${i ? '' : 'disabled'} aria-label="Monter ${esc(B().exercices[id]?.nom)}">${ico('M6 15l6-6 6 6')}</button><button class="rond" data-a="bouger" data-k="${k}" data-l="${l}" data-n="${i}" data-s="1" ${i < L.length - 1 ? '' : 'disabled'} aria-label="Descendre ${esc(B().exercices[id]?.nom)}">${ico('M6 9l6 6 6-6')}</button><button class="rond rouge" data-a="retirer" data-k="${k}" data-l="${l}" data-n="${i}" aria-label="Retirer ${esc(B().exercices[id]?.nom)}">${ico('M6 6l12 12M18 6L6 18')}</button></div>`).join('')}</div><button class="btn clair" data-a="ajouter" data-k="${k}" data-l="${l}">Ajouter un exercice</button></section>`).join('')}</div>${barrePublier()}`;
  },
  reglerexos() {
    if (!C.code) return ecrans.coach();
    return haut('Exercices', { retour: 'coach' }) + `<div class="corps avecbarre"><section class="carte liste">${Object.entries(B().exercices).map(([id, x]) => `<button data-a="aller" data-vers="reglerexo-${id}"><span><b>${esc(x.nom || 'Sans nom')}</b><span>${lienVideo(x) ? 'Vidéo ajoutée' : 'Sans vidéo'}</span></span>${ico(I.suite)}</button>`).join('')}</section><button class="btn clair" data-a="nouvelExo">Créer un exercice</button></div>${barrePublier()}`;
  },
  reglerexo(id) {
    const x = B().exercices[id]; if (!x || !C.code) return ecrans.coach();
    const b = `exercices.${id}.`;
    return haut(x.nom || 'Nouvel exercice', { retour: 'reglerexos' }) + `<div class="corps avecbarre"><section class="carte">${champ(b + 'nom', 'Nom', x.nom, { max: 60 })}${champ(b + 'zone', 'Muscles', x.zone, { max: 60 })}${champ(b + 'video', 'Lien YouTube', x.video || videos[x.nom], { url: 1, ex: 'https://youtu.be/…' })}</section><section class="carte">${champ(b + 'ressentir', 'À ressentir', x.ressentir, { long: 1, max: 400 })}${champ(b + 'reglage', 'Réglage', x.reglage, { long: 1, max: 400 })}${champ(b + 'mouvement', 'Mouvement', x.mouvement, { long: 1, max: 400 })}${champ(b + 'eviter', 'À éviter', x.eviter, { long: 1, max: 400 })}</section></div>${barrePublier()}`;
  }
});

async function actualiser() {
  if (!C.code || occupe) return;
  occupe = true; erreurCoach = '';
  try { recues = (await api({ action: 'lire', code: C.code })).seances; await chargerProgramme(C.code); }
  catch (e) { erreurCoach = raison(e); if (e.message === 'code') { C.code = null; recues = null; garderCoach(); } dire(erreurCoach); }
  finally { occupe = false; }
  if (['coach', 'suivi'].includes(route()[0])) afficher(true);
}
Object.assign(actions, {
  activerPartage,
  arreterPartage: () => demander('Arrêter le partage ?', 'Thomas ne recevra plus tes prochaines séances. Il garde celles déjà envoyées ; demande-lui de les effacer si tu le souhaites.', [{ nom: 'Continuer à partager' }, { nom: 'Arrêter', style: 'danger', faire: () => { D.code = D.codeQui = null; garder(); afficher(true); } }]),
  entrerCoach: async () => {
    const code = $('#codecoach').value.trim(); if (!code || occupe) return;
    occupe = true; dire('Vérification du code…');
    let ok = false;
    try { ok = (await api({ action: 'entrer', code })).qui === 'coach'; dire(ok ? 'Bienvenue.' : 'Ce code n’est pas celui du coach.'); }
    catch (e) { dire(raison(e)); } finally { occupe = false; }
    if (ok) { C.code = code; garderCoach(); afficher(); actualiser(); }
  },
  sortirCoach: () => demander('Quitter l’espace coach ?', C.brouillon ? 'Tes modifications non publiées seront perdues.' : 'Il faudra saisir ton code pour y revenir.', [{ nom: 'Rester' }, { nom: 'Quitter', style: 'danger', faire: () => { C = { code: null, brouillon: null }; recues = null; stocker(CLE_COACH, null); location.replace('#accueil'); } }]),
  actualiser: () => { dire('Actualisation…'); actualiser(); },
  annulerBrouillon: () => demander('Annuler tes modifications ?', 'Le programme publié ne change pas.', [{ nom: 'Continuer à modifier' }, { nom: 'Annuler les modifications', style: 'danger', faire: () => { C.brouillon = null; garderCoach(); if (route()[0] === 'reglerexo' && !P.exercices[route()[1]]) location.replace('#reglerexos'); else afficher(true); } }]),
  publier: async () => {
    if (!C.brouillon || occupe) return;
    const p = mettreEnPlace(copie(C.brouillon)), L = defauts(p);
    if (L.length) return demander('À corriger avant de publier', L.join(' '), [{ nom: 'D’accord' }]);
    occupe = true; dire('Publication…');
    try { p.version = (nombre(P.version) || 0) + 1; await api({ action: 'publier', code: C.code, programme: p }); P = p; stocker(CLE_PROG, p); C.brouillon = null; garderCoach(); afficher(true); dire('Publié. Elles le verront à la prochaine ouverture avec du réseau.'); }
    catch (e) { dire(raison(e)); } finally { occupe = false; }
  },
  ouvrir: b => {
    const k = b.dataset.k, p = B().profils[k];
    if (p.actif) { modifier(q => { q.profils[k].actif = false; }); return afficher(true); }
    demander('Ouvrir ses séances ?', 'Confirme qu’elle a un avis médical favorable pour s’entraîner, puis règle ses objectifs en suivant les limites données.', [{ nom: 'Je confirme, ouvrir', faire: () => { modifier(q => { q.profils[k].actif = true; }); afficher(true); } }, { nom: 'Pas encore', style: 'nu' }]);
  },
  bouger: b => { const { k, l, n, s } = b.dataset; modifier(q => { const L = q.profils[k].seances[l], i = +n, j = i + +s; [L[i], L[j]] = [L[j], L[i]]; }); afficher(true); },
  retirer: b => { const { k, l, n } = b.dataset; modifier(q => { q.profils[k].seances[l].splice(+n, 1); }); afficher(true); },
  ajouter: b => {
    const { k, l } = b.dataset, deja = B().profils[k].seances[l], L = Object.entries(B().exercices).filter(([id]) => !deja.includes(id));
    demander('Ajouter à la séance ' + l, 'Choisis un exercice.', [...L.map(([id, x]) => ({ nom: x.nom || 'Sans nom', style: 'clair', faire: () => { modifier(q => { q.profils[k].seances[l].push(id); }); afficher(true); } })), { nom: 'Fermer', style: 'nu' }]);
  },
  nouvelExo: () => { const id = 'ex' + Date.now().toString(36); modifier(q => { q.exercices[id] = { nom: '', zone: '', ressentir: '', reglage: '', mouvement: '', eviter: '' }; }); aller('reglerexo-' + id); }
});
document.addEventListener('input', e => {
  const c = e.target.dataset.b; if (!c) return;
  modifier(q => { const t = c.split('.'), f = t.pop(); t.reduce((o, x) => o[x], q)[f] = e.target.dataset.num ? (nombre(e.target.value) ?? '') : e.target.value.trim(); });
});

/* ---------- démarrage ---------- */
(async () => {
  lire();
  D.aSupprimer ??= []; const k = relire(CLE_COACH); if (k && typeof k === 'object') C = { code: k.code || null, brouillon: k.brouillon || null };
  const charger = async f => { const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw 0; return r.json(); };
  try { P = await charger('programme.json'); }
  catch (e) { vue.innerHTML = '<div class="corps"><section class="carte"><h2>Le programme ne se charge pas</h2><p>Vérifie ta connexion, puis réessaie.</p><button class="btn" onclick="location.reload()">Réessayer</button></section></div>'; return; }
  try { videos = await charger('videos.json'); } catch (e) { /* les consignes restent lisibles sans vidéo */ }
  try { const u = (await charger('config.json')).api; if (/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u)) API = u; } catch (e) { /* appli locale */ }
  const publie = API ? relire(CLE_PROG) : null;
  if (publie && !defauts(publie).length) P = mettreEnPlace(publie);
  if (C.brouillon && !(C.brouillon.profils && C.brouillon.exercices)) C.brouillon = null;
  if (D.encours && !(P.profils[D.encours.qui] && D.encours.qui === D.moi)) D.encours = null;
  afficher(); synchroniser(); if (API && C.code) actualiser();
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
