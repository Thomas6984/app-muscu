'use strict';
/* Carnet de musculation. Le programme est dans programme.json ; les notes restent sur le téléphone. */
const CLE = 'muscu:v1';
const $ = (s, r = document) => r.querySelector(s);
const vue = $('#vue'), barreRepos = $('#repos'), onglets = $('#onglets'), dialogue = $('#dialogue');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ico = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const I = { retour: 'M15 5l-7 7 7 7', suite: 'M9 5l7 7-7 7', check: 'M5 12.5l4.5 4.5L19 7.5', maison: 'M4 11l8-7 8 7v9H4z', halt: 'M2 12h20M6 6v12M18 6v12', hist: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z', play: 'M8 5l11 7-11 7z' };

let P = null, videos = {}, BIBLIO = {}; // BIBLIO : exercices disponibles pour composer un programme
let D = { moi: null, seances: [], encours: null, reglages: {}, code: null, codeQui: null, aSupprimer: [] };

/* ---------- données ---------- */
function lire() {
  try { const x = JSON.parse(localStorage.getItem(CLE)); if (valide(x)) D = { ...D, ...x }; } catch (e) { /* stockage illisible : on repart à vide */ }
}
function valide(x) { return !!x && typeof x === 'object' && Array.isArray(x.seances) && x.seances.every(s => s && typeof s.sets === 'object' && s.sets && typeof s.date === 'string'); }
function garder() {
  try { localStorage.setItem(CLE, JSON.stringify(D)); return true; }
  catch (e) { dire('Impossible d’enregistrer sur ce téléphone.'); return false; }
}
const nombre = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const fr = n => String(n).replace('.', ',');
const ANCIENS = { 'incline-barre': 'Développé incliné barre', 'curl-pupitre': 'Curl pupitre barre', 'incline-halteres': 'Développé incliné haltères', elevations: 'Élévations latérales machine', incline: 'Développé incliné machine', biceps: 'Biceps à la poulie' }; /* noms des exercices retirés, pour les séances déjà notées */
const exo = id => P.exercices[id] || BIBLIO[id] || { nom: ANCIENS[id] || id, zone: '' };
const moi = () => P.profils[D.moi];
/* Objectif d'un exercice : le réglage général du profil, sauf ce que Thomas a précisé pour cet exercice. */
function dose(p, id) { const o = p.doses?.[id] || {}; return Object.fromEntries(['series', 'repsMin', 'repsMax', 'repos'].map(c => [c, nombre(o[c]) ?? nombre(p[c])])); }
const fourchette = q => q.repsMin === q.repsMax ? `${q.repsMax}` : `${q.repsMin} à ${q.repsMax}`;
const CLE_THEME = 'muscu:theme'; // lu aussi dans index.html, avant l'affichage
const theme = () => { try { const t = localStorage.getItem(CLE_THEME); return t === 'clair' || t === 'sombre' ? t : 'auto'; } catch (e) { return document.documentElement.dataset.theme || 'auto'; } };
function couleurBarre() { const c = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim(); document.querySelectorAll('meta[name=theme-color]').forEach(m => { m.content = c; }); }
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', couleurBarre); couleurBarre();
const miennes = () => D.seances.filter(s => s.qui === D.moi).sort((a, b) => a.date < b.date ? 1 : -1);
const derniere = id => miennes().find(s => s.sets[id] && s.sets[id].length)?.sets[id] || [];
function prochaine() {
  const lettres = Object.keys(moi().seances), d = miennes()[0];
  return d ? lettres[(lettres.indexOf(d.seance) + 1) % lettres.length] : lettres[0];
}
const jour = iso => { const t = new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); return t[0].toUpperCase() + t.slice(1); };
const nbFaites = e => Object.values(e.sets).flat().filter(s => s.ok).length;
const nbTotal = e => Object.values(e.sets).flat().length;
const pluriel = (n, m) => `${n} ${m}${n > 1 ? 's' : ''}`;

/* ---------- messages ---------- */
let finInfo;
function dire(t) { const i = $('#info'); i.textContent = t; i.classList.add('on'); clearTimeout(finInfo); finInfo = setTimeout(() => i.classList.remove('on'), 3200); }
function demander(titre, texte, choix) {
  dialogue.innerHTML = `<h2>${esc(titre)}</h2><p>${esc(texte)}</p>` + choix.map((c, i) => `<button class="btn ${c.style || ''}" data-i="${i}">${esc(c.nom)}</button>`).join('');
  dialogue.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; dialogue.close(); choix[+b.dataset.i].faire?.(); };
  dialogue.showModal();
}

/* ---------- morceaux d'écran ---------- */
const sansAccent = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const haut = (titre, o = {}) => `<header class="haut">${o.retour ? `<button class="rond" data-a="retour" data-vers="${o.retour}" aria-label="Retour">${ico(I.retour)}</button>` : ''}${o.logo ? '<img src="icones/icone-192.png" alt="">' : ''}<div class="t"><h1>${esc(titre)}</h1>${o.sous ? `<p class="s" id="sous">${esc(o.sous)}</p>` : ''}</div>${o.droite || ''}</header>`;
const mot = p => `<section class="carte mot"><small>Le mot de Thomas</small><h2>${esc(p.mot.titre)}</h2><p>${esc(p.mot.texte)}</p></section>`;
const ligneExo = (id, sous, titre) => `<button data-a="fiche" data-id="${id}" data-cherche="${esc(sansAccent(exo(id).nom + ' ' + exo(id).zone))}">${vignette(id)}<span class="nomexo"><b>${esc(titre || exo(id).nom)}</b><span>${esc(typeof sous === 'string' ? sous : exo(id).zone)}</span></span>${ico(I.suite)}</button>`;

/* Dessins des machines : RepDB (repdb.co), usage gratuit dans une appli avec mention. Deux positions par exercice. La presse inclinée est un dessin fait pour l'appli. */
const DESSINS = ['presse', 'tirage-vertical', 'pec-deck', 'leg-curl', 'elevations-halteres', 'triceps', 'hip-thrust', 'tirage-horizontal', 'incline-machine', 'extension', 'crunch', 'pupitre-machine', 'rameur', 'velo-tapis'];
const NOTES_DESSIN = { 'incline-machine': 'Ta machine peut avoir une forme différente. Le mouvement est le même.', 'hip-thrust': 'Ta machine peut avoir une forme différente. Le mouvement est le même.', 'pupitre-machine': 'Ta machine peut avoir une pile de poids à la place des disques. Le mouvement est le même.' };
const aDessin = id => DESSINS.includes(id) || Object.hasOwn(BIBLIO, id);
const FIXES = ['velo-tapis', 'hack-squat', 'adduction']; // deux vues différentes : côte à côte, sans animation
const vignette = (id, cl = '') => aDessin(id) ? `<img class="vignette ${cl}" src="dessins/${id}-1.webp" alt="" width="56" height="56" decoding="async">` : `<span class="vignette vide ${cl}">${ico(I.halt)}</span>`;
const demo = id => aDessin(id) ? `<figure class="demo ${FIXES.includes(id) ? 'fixe' : ''}"><div role="img" aria-label="${esc(exo(id).nom)}${id === 'velo-tapis' ? '' : ' : position de départ, puis position d’arrivée'}"><img src="dessins/${id}-1.webp" alt="" width="480" height="480"><img src="dessins/${id}-2.webp" alt="" width="480" height="480"></div>${NOTES_DESSIN[id] ? `<figcaption>${NOTES_DESSIN[id]}</figcaption>` : ''}</figure>` : '';
const credit = '<p class="credit">Dessins : <a href="https://repdb.co" target="_blank" rel="noopener">Exercise data by RepDB (repdb.co)</a></p>';
const dureeRepos = s => s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ' ' + s % 60 : ''}`;
Object.assign(I, { regler: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.5v5M8 14.5v5',montre: 'M12 9v4l2.5 1.5M9 2h6M20 13a8 8 0 1 1-16 0 8 8 0 0 1 16 0z', aide: 'M12 17v-5M12 8h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z', cherche: 'M20 20l-4.5-4.5M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0z', bas: 'M6 9l6 6 6-6' });
/* Échauffement et cardio : le texte vient du profil, la fiche et la vidéo des exercices « rameur » et « velo-tapis ». */
const autour = (c, p) => { const [id, titre] = c === 'cardio' ? ['velo-tapis', 'Cardio'] : ['rameur', 'Échauffement']; return p[c] ? { id, titre, texte: p[c] } : null; };
const ligneAutour = (c, p) => { const q = autour(c, p); return q ? ligneExo(q.id, q.texte, q.titre) : ''; };
const carteAutour = (c, p) => { const q = autour(c, p); return q ? `<section class="carte exercice autour"><button class="entete" data-a="fiche" data-id="${q.id}" aria-label="Voir la technique : ${esc(exo(q.id).nom)}">${vignette(q.id)}<span><b>${q.titre}</b><span class="gris">${esc(q.texte)}</span></span>${ico(I.suite)}</button><label class="case"><input type="checkbox" data-c="${c}" ${D.encours[c] ? 'checked' : ''}><span>${q.titre} fait</span></label></section>` : ''; };
const ecrans = {
  choix() {
    const deja = vueCoach() || moi();
    return haut(deja ? 'Changer de profil' : 'Bienvenue', deja ? { retour: 'parametres' } : { logo: 1 }) + `<div class="corps"><p>À qui est ce téléphone ? Tes kilos et tes répétitions seront enregistrés ici.</p>${Object.entries(P.profils).map(([k, p]) => `<button class="carte profil" data-a="moi" data-k="${k}"><span class="initiale">${esc(p.nom[0])}</span><b>${esc(p.nom)}</b>${ico(I.suite)}</button>`).join('')}<button class="carte profil" data-a="entreeCoach"><span class="initiale">T</span><span><b>Thomas</b><span class="gris">Espace coach</span></span>${ico(I.suite)}</button></div>`;
  },
  accueil() {
    const ordre = Object.keys(P.profils).sort((a, b) => (b === D.moi) - (a === D.moi));
    return haut('Muscu', { logo: 1 }) + `<div class="corps">${C.coach ? `<section class="carte mot"><small>Mode coach</small><p>Tu vois l’appli comme ${esc(moi().nom)}. Ce que tu notes ici reste sur ton téléphone.</p><button class="btn" data-a="aller" data-vers="coach">Revenir à l’espace coach</button></section>` : ''}${D.encours ? `<section class="carte"><h2>Séance ${esc(D.encours.seance)} en cours</h2><p class="gris">${pluriel(nbFaites(D.encours), 'série')} sur ${nbTotal(D.encours)}</p><button class="btn" data-a="aller" data-vers="seance">Reprendre</button></section>` : ''}${ordre.map(k => { const p = P.profils[k], a = k === D.moi; return `<button class="carte profil" data-a="aller" data-vers="profil-${k}"><span class="initiale">${esc(p.nom[0])}</span><span><b>${esc(p.nom)}</b><span class="gris">${a ? (p.actif ? 'Prochaine séance : ' + prochaine() : esc(p.mot.titre)) : 'Voir son programme'}</span></span>${ico(I.suite)}</button>`; }).join('')}${partageActif() ? '' : partage()}${installer()}</div>`;
  },
  parametres() {
    const c = vueCoach(), nom = c ? 'Thomas' : moi().nom, t = theme();
    return haut('Paramètres') + `<div class="corps${c ? ' avecbarre' : ''}"><section class="carte"><h2>Profil</h2><div class="tete qui"><span class="initiale">${esc(nom[0])}</span><div><b>${esc(nom)}</b><p class="gris">${c ? 'Coach' : 'Ses séances sont notées sur ce téléphone'}</p></div></div><button class="btn clair" data-a="changer">Changer de profil</button></section><section class="carte"><h2 id="app">Apparence</h2><div class="choix" role="group" aria-labelledby="app">${[['clair', 'Clair'], ['sombre', 'Sombre'], ['auto', 'Auto']].map(([k, n]) => `<button data-a="theme" data-k="${k}" aria-pressed="${t === k}">${n}</button>`).join('')}</div><p class="gris">Auto suit le réglage de ton téléphone.</p></section>${c ? '' : partage()}${installer()}${acces() ? '<button class="btn danger" data-a="sortirCoach">Se déconnecter de l’espace coach</button>' : ''}</div>`;
  },
  profil(k) {
    const p = P.profils[k]; if (!p) return ecrans.accueil();
    const a = k === D.moi, suite = a && p.actif ? prochaine() : null;
    const s = Object.entries(p.seances).map(([l, L]) => `<section class="carte programme"><div class="tete"><div><h2>Séance ${l}</h2><p class="gris">${pluriel(L.length, 'exercice')}${l === suite ? '. La prochaine' : ''}</p></div></div>${a && p.actif ? `<button class="btn ${l === suite ? '' : 'clair'}" data-a="commencer" data-l="${l}">Commencer la séance ${l}</button>` : ''}<div class="machines">${ligneAutour('echauffement', p)}${L.map(id => ligneExo(id, p.actif ? (q => `${pluriel(q.series, 'série')}, ${fourchette(q)} répétitions`)(dose(p, id)) : exo(id).zone)).join('')}${ligneAutour('cardio', p)}</div></section>`).join('');
    return haut(p.nom, { retour: 'accueil' }) + `<div class="corps">${mot(p)}${p.actif ? '' : '<button class="btn" data-a="aller" data-vers="exercices">Découvrir les machines</button>'}${s}${credit}</div>`;
  },
  seance() {
    const e = D.encours; if (!e) return ecrans.accueil();
    const p = moi();
    return haut('Séance ' + e.seance, { retour: 'accueil', droite: '<button class="btn court" data-a="terminer">Terminer</button><i class="avance"><b id="avance"></b></i>' }) +
      `<div class="stats"><div><span>Durée</span><b id="duree"></b></div><div><span>Séries</span><b id="faites"></b></div><div><span>Exercices</span><b id="finis"></b></div></div><div class="corps">${carteAutour('echauffement', p)}${Object.keys(e.sets).map(carteExo).join('')}${carteAutour('cardio', p)}<button class="btn" data-a="terminer">Terminer la séance</button><button class="btn danger" data-a="abandonner">Abandonner la séance</button></div>`;
  },
  fin() {
    const e = D.encours; if (!e) return ecrans.accueil();
    return haut(`Séance ${e.seance} terminée`, { retour: 'seance' }) + `<div class="corps">${e.cardio ? '' : carteAutour('cardio', moi())}<section class="carte"><h2>Comment était la séance ?</h2><div class="choix" role="group" aria-label="Ressenti">${['Facile', 'Bien', 'Dur'].map(r => `<button data-a="ressenti" data-r="${r}" aria-pressed="${e.ressenti === r}">${r}</button>`).join('')}</div></section><section class="carte"><h2><label for="note">Un mot pour Thomas</label></h2><textarea id="note" data-c="note" placeholder="Ce qui a été facile, difficile ou douloureux">${esc(e.note)}</textarea></section>${partageActif() ? '<p class="gris">Thomas verra cette séance dès qu’elle sera enregistrée.</p>' : '<button class="btn clair" data-a="bilan" data-id="encours">Envoyer mon bilan à Thomas</button>'}<button class="btn" data-a="enregistrer">Enregistrer la séance</button></div>`;
  },
  exercices() {
    return haut('Exercices') + `<div class="corps"><label class="recherche">${ico(I.cherche)}<input id="recherche" type="search" placeholder="Machine ou muscle" aria-label="Chercher une machine ou un muscle" autocomplete="off" enterkeyhint="search"></label>${Object.entries(moi().seances).map(([l, L]) => `<div class="groupe"><p class="sec">Séance ${l}</p><section class="carte liste">${L.map(id => ligneExo(id)).join('')}</section></div>`).join('')}${moi().echauffement || moi().cardio ? `<div class="groupe"><p class="sec">Échauffement et cardio</p><section class="carte liste">${['echauffement', 'cardio'].map(c => autour(c, moi())).filter(Boolean).map(q => ligneExo(q.id)).join('')}</section></div>` : ''}<p id="rien" class="gris" hidden>Aucun exercice ne correspond.</p>${credit}</div>`;
  },
  exo(id) {
    const x = P.exercices[id]; if (!x) return ecrans.exercices();
    return haut(x.nom, { retour: 'exercices', sous: x.zone }) + `<div class="corps"><section class="carte">${contenuFiche(id)}</section></div>`;
  },
  historique() {
    const L = miennes();
    return haut('Historique') + `<div class="corps">${L.length ? L.map((s, i) => `<details class="carte seance" ${i ? '' : 'open'}><summary><span><b>${jour(s.date)}</b><span class="gris">Séance ${esc(s.seance)}${s.ressenti ? ', ' + esc(s.ressenti.toLowerCase()) : ''}, ${pluriel(Object.values(s.sets).flat().length, 'série')}${s.cardio ? ', cardio fait' : ''}</span></span>${ico(I.bas)}</summary><div class="detail">${Object.entries(s.sets).map(([id, t]) => `<div class="res"><b>${esc(exo(id).nom)}</b><span>${resume(t)}</span></div>`).join('')}${s.note ? `<p class="gris">${esc(s.note)}</p>` : ''}${partageActif() ? etatEnvoi(s) : `<button class="btn clair" data-a="bilan" data-id="${esc(s.id)}">Envoyer à Thomas</button>`}<button class="btn danger" data-a="supprimer" data-id="${esc(s.id)}">Supprimer</button></div></details>`).join('') : '<section class="carte"><h2>Aucune séance pour le moment</h2><p class="gris">Tes séances terminées apparaîtront ici.</p></section>'}<section class="carte"><h2>Sauvegarde</h2><p class="gris">${partageActif() ? 'Tes notes sont sur ce téléphone et dans le suivi de Thomas.' : 'Tes notes sont seulement sur ce téléphone. Garde une copie de temps en temps.'}</p><button class="btn clair" data-a="sauver">Sauvegarder mes notes</button><button class="btn nu" data-a="restaurer">Restaurer une sauvegarde</button><input type="file" id="fichier" accept="application/json,.json" hidden></section></div>`;
  }
};
function lienVideo(x) {
  let u; try { u = new URL(x.video || videos[x.nom]); } catch (e) { return ''; }
  return u.protocol === 'https:' && /(^|\.)(youtube\.com|youtu\.be)$/.test(u.hostname) ? u.href : '';
}
function video(x) {
  const u = lienVideo(x);
  return u ? `<a class="carte video" href="${esc(u)}" target="_blank" rel="noopener"><i>${ico(I.play)}</i><b>Voir la vidéo sur YouTube</b></a>` : '';
}
const resume = t => t.length && t.every(s => s.kg === t[0].kg) ? `${fr(t[0].kg)} kg × ${t.map(s => s.reps).join(', ')}` : t.map(s => `${fr(s.kg)} kg × ${s.reps}`).join(', ');
function contenuFiche(id) {
  const x = exo(id), h = D.moi ? miennes().filter(s => s.sets[id]).slice(0, 10) : [];
  const technique = `${video(x)}<dl class="consignes">${[['À ressentir', x.ressentir], ['Réglage', x.reglage], ['Mouvement', x.mouvement], ['À éviter', x.eviter]].filter(q => q[1]).map(([t, v]) => `<div><dt>${t}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><div class="champs"><label for="reglage">Mes réglages de machine</label><input class="champ" id="reglage" data-c="reglage" data-id="${id}" value="${esc(D.reglages[id])}" placeholder="Exemple : siège 4, dossier 2" autocomplete="off" maxlength="80"></div>`;
  if (x.type === 'cardio') return `${demo(id)}<div class="volet">${technique}</div>`;
  const histoire = h.length ? h.map(s => `<div class="res"><b>${jour(s.date)}</b><span>${resume(s.sets[id])}</span></div>`).join('') : '<p class="gris">Tes séances avec cette machine apparaîtront ici.</p>';
  return `${demo(id)}<div class="volets" role="tablist" aria-label="${esc(x.nom)}"><button role="tab" id="t-tech" aria-controls="v-tech" aria-selected="true" data-a="volet">Technique</button><button role="tab" id="t-hist" aria-controls="v-hist" aria-selected="false" tabindex="-1" data-a="volet">Historique</button></div><div role="tabpanel" id="v-tech" aria-labelledby="t-tech" class="volet">${technique}</div><div role="tabpanel" id="v-hist" aria-labelledby="t-hist" class="volet" hidden>${histoire}</div>`;
}

function conseil(id) {
  const p = dose(moi(), id), d = derniere(id);
  if (d.length < p.series || !d.every(s => s.reps >= p.repsMax && s.kg === d[0].kg)) return '';
  return `<p class="conseil">La dernière fois, tu as fait ${p.repsMax} répétitions partout. Si le mouvement est bien maîtrisé, ajoute un cran.</p>`;
}
/* Ce qui sera noté si elle valide sans rien écrire : la charge du jour, sinon celle de la dernière fois. */
function propose(id, i) {
  const t = D.encours.sets[id], a = derniere(id)[i], avant = [...t.slice(0, i)].reverse(), k = avant.find(s => nombre(s.kg) !== null), r = avant.find(s => s.ok);
  return { kg: k ? nombre(k.kg) : a?.kg ?? null, reps: a?.reps ?? (r ? nombre(r.reps) : null) };
}
function carteExo(id) {
  const e = D.encours, q0 = dose(moi(), id), x = exo(id), av = derniere(id);
  const rangs = e.sets[id].map((s, i) => {
    const a = av[i], q = propose(id, i);
    return `<div class="serie ${s.ok ? 'faite' : ''}" data-x="${id}" data-n="${i}"><span class="num">${i + 1}</span>${a ? `<button class="av" data-a="recopier" aria-label="Recopier la dernière fois : ${fr(a.kg)} kilos, ${a.reps} répétitions">${fr(a.kg)} × ${a.reps}</button>` : '<span class="av">aucune</span>'}<input data-c="kg" inputmode="decimal" enterkeyhint="next" autocomplete="off" maxlength="6" value="${esc(s.kg)}" placeholder="${q.kg !== null ? fr(q.kg) : 'kg'}" aria-label="${esc(x.nom)}, série ${i + 1}, kilos"><input data-c="reps" inputmode="numeric" enterkeyhint="done" autocomplete="off" maxlength="3" value="${esc(s.reps)}" placeholder="${q.reps ?? 'reps'}" aria-label="${esc(x.nom)}, série ${i + 1}, répétitions"><button class="coche" data-a="cocher" aria-pressed="${!!s.ok}" aria-label="Valider la série ${i + 1}">${ico(I.check)}</button></div>`;
  }).join('');
  return `<section class="carte exercice" id="x-${id}"><button class="entete" data-a="fiche" data-id="${id}" aria-label="Voir la technique : ${esc(x.nom)}">${vignette(id)}<span><b>${esc(x.nom)}</b><span class="gris">${esc(x.zone)}. Objectif : ${fourchette(q0)}</span></span>${ico(I.suite)}</button><input class="noteexo" data-c="reglage" data-id="${id}" value="${esc(D.reglages[id])}" placeholder="Ajoute tes réglages : siège, dossier…" aria-label="Mes réglages, ${esc(x.nom)}" autocomplete="off" maxlength="80"><p class="tempsrepos">${ico(I.montre)}Repos : ${dureeRepos(q0.repos)}</p>${conseil(id)}<div><div class="serie titres" aria-hidden="true"><span>Série</span><span>Dernière fois</span><span>Kilos</span><span>Reps</span><span></span></div>${rangs}</div><div class="senti" ${e.sets[id].every(s => s.ok) ? '' : 'hidden'}>${questionSenti(id)}</div></section>`;
}
/* Met à jour ce qui dépend des séries sans redessiner l'écran : rien ne bouge sous le doigt. */
function majSeance() {
  const e = D.encours; if (!e || !$('#avance')) return;
  const min = Math.floor((Date.now() - new Date(e.date)) / 60000), S = Object.values(e.sets), ecrire = (id, t) => { const q = $(id); if (q.textContent !== t) q.textContent = t; };
  ecrire('#duree', min < 60 ? min + ' min' : min < 600 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}` : '–');
  ecrire('#faites', `${nbFaites(e)} sur ${nbTotal(e)}`); ecrire('#finis', `${S.filter(t => t.every(s => s.ok)).length} sur ${S.length}`);
  $('#avance').style.transform = `scaleX(${nbFaites(e) / nbTotal(e)})`;
}
function rangSuivant() {
  const e = D.encours, L = Object.keys(e.sets), id = [e.dernier, ...L].find(q => e.sets[q]?.some(s => !s.ok));
  return id ? $(`.serie[data-x="${id}"][data-n="${e.sets[id].findIndex(s => !s.ok)}"]`) : null;
}
function majRangs(id) {
  const e = D.encours, s = rangSuivant();
  document.querySelectorAll('.serie.suivante').forEach(q => q !== s && q.classList.remove('suivante')); s?.classList.add('suivante');
  document.querySelectorAll(id ? `.serie[data-x="${id}"]` : '.serie[data-x]').forEach(q => { const n = +q.dataset.n, d = e.sets[q.dataset.x][n], h = propose(q.dataset.x, n), [k, r] = q.querySelectorAll('input'); if (!d.ok) { k.placeholder = h.kg !== null ? fr(h.kg) : 'kg'; r.placeholder = h.reps ?? 'reps'; } });
  majSeance();
}
/* Garde la prochaine ligne visible au-dessus de la barre de repos. */
function garderVisible(el) {
  if (!el) return;
  const bas = innerHeight - (barreRepos.hidden ? 0 : barreRepos.offsetHeight) - 16, q = el.getBoundingClientRect();
  if (q.bottom > bas) scrollBy({ top: q.bottom - bas, behavior: doux() });
}
function questionSenti(id) {
  const v = D.encours.senti[id];
  return `<p style="margin-bottom:8px;font-weight:600">Tu as senti : ${esc(exo(id).zone.toLowerCase())} ?</p><div class="choix" role="group" aria-label="Muscle senti">${['Oui', 'Un peu', 'Non'].map(r => `<button data-a="senti" data-id="${id}" data-r="${r}" aria-pressed="${v === r}">${r}</button>`).join('')}</div>${v && v !== 'Oui' ? '<p class="gris" style="margin-top:8px">La prochaine fois, allège un peu et revois le réglage avec la vidéo.</p>' : ''}`;
}

const doux = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
/* ---------- feuilles qui montent du bas ---------- */
const feuille = $('#feuille'); let suiteFeuille = null, typeFeuille = '', fermeture = false;
function ouvrirFeuille(type, titre, html, o = {}) {
  const deja = feuille.open;
  feuille.className = type === 'repos' ? 'sombre' : ''; typeFeuille = type;
  feuille.innerHTML = `<div class="prise" data-tirer><i></i><div class="ftitre"><h2 id="ftitre">${esc(titre)}</h2><button class="rond" data-a="fermerFeuille" aria-label="Fermer">${ico('M6 6l12 12M18 6L6 18')}</button></div>${o.sous ? `<p class="gris">${esc(o.sous)}</p>` : ''}</div><div class="fcorps">${html}</div>`;
  if (deja) return;
  history.pushState({ feuille: 1 }, '', location.href);
  feuille.showModal(); feuille.style.transform = ''; feuille.getBoundingClientRect(); feuille.classList.add('ouverte');
}
function cacherFeuille() {
  if (!feuille.open) return;
  feuille.classList.remove('ouverte'); feuille.style.transform = ''; typeFeuille = '';
  setTimeout(() => { if (!feuille.classList.contains('ouverte') && feuille.open) feuille.close(); }, doux() === 'auto' ? 0 : 260);
}
function fermerFeuille(suite) { if (!feuille.open || !feuille.classList.contains('ouverte')) return suite?.(); if (suite) suiteFeuille = suite; if (fermeture) return; fermeture = true; history.back(); }
addEventListener('popstate', () => { fermeture = false; if (!feuille.open || history.state?.feuille) return; cacherFeuille(); const s = suiteFeuille; suiteFeuille = null; s?.(); });
feuille.addEventListener('cancel', e => { e.preventDefault(); fermerFeuille(); });
feuille.addEventListener('click', e => { if (e.target === feuille && e.detail && e.clientY < feuille.getBoundingClientRect().top) fermerFeuille(); });
/* Tirer vers le bas pour fermer : la distance ou la vitesse suffit. */
let tire = null;
feuille.addEventListener('pointerdown', e => { if (tire || !e.isPrimary || !e.target.closest('[data-tirer]') || e.target.closest('button,a,input')) return; tire = { y: e.clientY, t: e.timeStamp, d: 0 }; feuille.setPointerCapture(e.pointerId); feuille.classList.add('tiree'); });
feuille.addEventListener('pointermove', e => { if (!tire || !e.isPrimary) return; const d = e.clientY - tire.y; tire.d = d; feuille.style.transform = `translateY(${d > 0 ? d : d / 6}px)`; });
const lacher = e => { if (!tire || !e.isPrimary) return; const { d, t } = tire, v = d / Math.max(1, e.timeStamp - t); tire = null; feuille.classList.remove('tiree'); if (e.type === 'pointerup' && (d > 110 || (d > 24 && v > .5))) fermerFeuille(); else feuille.style.transform = ''; };
feuille.addEventListener('pointerup', lacher); feuille.addEventListener('pointercancel', lacher);

/* ---------- installation ---------- */
let invite = null;
const installee = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function installer() {
  if (installee()) return '';
  if (invite) return '<section class="carte"><h2>Ajoute l’appli à ton téléphone</h2><button class="btn clair" data-a="installer">Installer</button></section>';
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  return `<section class="carte"><h2>Ajoute l’appli à ton téléphone</h2><p class="gris">${ios ? 'Dans Safari, touche le bouton Partager, puis « Sur l’écran d’accueil ». Fais-le avant ta première séance.' : 'Ouvre le menu du navigateur, puis choisis « Installer l’application » ou « Ajouter à l’écran d’accueil ».'}</p></section>`;
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); invite = e; if (route()[0] === 'accueil') afficher(); });
addEventListener('appinstalled', () => { invite = null; if (route()[0] === 'accueil') afficher(); });

/* ---------- navigation ---------- */
const route = () => { const h = location.hash.slice(1) || 'accueil', i = h.indexOf('-'); return i < 0 ? [h] : [h.slice(0, i), h.slice(i + 1)]; };
const positions = {};
let courant = '', pile = 0;
function aller(v) { if ('#' + v === location.hash) return afficher(); pile++; location.hash = v; }
function afficher(garderPosition) {
  if (!P) return;
  let [nom, arg] = route();
  let pourCoach = ['coach', 'suivi', 'reglerprofil', 'reglerexos', 'reglerexo', 'github'].includes(nom);
  // Le profil choisi est retenu : on ne repose la question que si aucun n'est enregistré.
  if (!pourCoach && !['choix', 'parametres'].includes(nom) && vueCoach()) { nom = 'coach'; pourCoach = true; }
  if (!pourCoach && !vueCoach() && !moi()) nom = 'choix';
  if (!Object.hasOwn(ecrans, nom)) nom = 'accueil';
  if ((nom === 'seance' || nom === 'fin') && !D.encours) nom = 'accueil';
  const cle = nom + (arg || ''), change = cle !== courant;
  if (change && courant) positions[courant] = scrollY;
  if (change && feuille.open) cacherFeuille();
  const y = garderPosition ? scrollY : (nom === 'seance' || nom === 'exercices' ? positions[cle] || 0 : 0);
  const peindre = () => {
    vue.innerHTML = ecrans[nom](arg); document.body.dataset.ecran = nom;
    const o = [['accueil', 'Accueil', I.maison], ['exercices', 'Exercices', I.halt], ['historique', 'Historique', I.hist], ['parametres', 'Paramètres', I.regler]];
    if (vueCoach()) o.splice(0, 3, ['coach', 'Clientes', I.maison], ['reglerexos', 'Exercices', I.halt]);
    onglets.style.gridTemplateColumns = `repeat(${o.length},1fr)`;
    onglets.innerHTML = o.map(([k, t, d]) => `<a href="#${k}" ${k === nom ? 'aria-current="page"' : ''}>${ico(d)}${t}</a>`).join('');
    onglets.hidden = (pourCoach && !(vueCoach() && (nom === 'coach' || nom === 'reglerexos'))) || nom === 'choix' || nom === 'seance' || nom === 'fin';
    scrollTo(0, y); courant = cle; document.title = ($('h1')?.textContent || 'Muscu');
    if (nom === 'seance' && D.encours) majRangs();
    dessinerRepos(); veille();
  };
  if (change && courant && document.startViewTransition && !document.hidden) { const v = document.startViewTransition(peindre); v.ready.catch(() => {}); v.finished.catch(() => {}); } else peindre();
}
addEventListener('hashchange', () => afficher());

/* ---------- repos ---------- */
let audio = null, sonne = false;
function preparerSon() { try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.(); } catch (e) { /* pas de son */ } }
function biper() {
  navigator.vibrate?.([200, 100, 200]);
  if (!audio) return;
  try { [0, .25].forEach(d => { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + d; o.frequency.value = 880; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.3, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .18); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .2); }); } catch (e) { /* pas de son */ }
}
const anneau = () => '<svg class="anneau" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44"/><circle class="reste" cx="50" cy="50" r="44" pathLength="100"/></svg>';
const vibrer = m => { try { navigator.vibrate?.(m); } catch (e) { /* pas de vibreur */ } };
function suiteTexte() {
  const q = rangSuivant(); if (!q) return '';
  const id = q.dataset.x, n = +q.dataset.n, s = D.encours.sets[id][n], h = propose(id, n), kg = nombre(s.kg) ?? h.kg, reps = nombre(s.reps) ?? h.reps;
  return `Ensuite : ${exo(id).nom.toLowerCase()}, série ${n + 1}${kg !== null ? `, ${fr(kg)} kg` : ''}${reps ? ` × ${reps}` : ''}`;
}
function dessinerRepos() {
  majSeance();
  const f = D.encours?.reposFin, ici = ['seance', 'exo'].includes(route()[0]) && D.encours;
  if (!f || !ici) { barreRepos.hidden = true; if (typeFeuille === 'repos') fermerFeuille(); return; }
  const ms = Math.max(0, f - Date.now()), r = Math.ceil(ms / 1000), fini = r === 0, total = D.encours.reposTotal || moi().repos * 1000;
  if (barreRepos.hidden || barreRepos.dataset.fini !== String(fini)) {
    barreRepos.dataset.fini = String(fini); barreRepos.className = fini ? 'fini' : '';
    barreRepos.innerHTML = fini ? '<div><strong style="font-size:20px">C’est reparti</strong>Repos terminé</div><button data-a="passer">D’accord</button>' : '<i class="fil"><b id="fil"></b></i><button class="grandir" data-a="repos" aria-label="Agrandir le repos">Repos<strong class="temps" id="temps"></strong></button><button data-a="moins" aria-label="Retirer 15 secondes">− 15 s</button><button data-a="plus" aria-label="Ajouter 15 secondes">+ 15 s</button><button data-a="passer">Passer</button>';
    barreRepos.hidden = false; barreRepos.style.bottom = route()[0] === 'exo' ? onglets.offsetHeight + 'px' : '';
    if (fini && typeFeuille === 'repos') fermerFeuille();
  }
  if (!fini) {
    const p = Math.min(1, ms / total), t = Math.floor(r / 60) + ':' + String(r % 60).padStart(2, '0');
    document.querySelectorAll('.temps').forEach(q => { q.textContent = t; }); $('#fil').style.transform = `scaleX(${p})`;
    document.querySelectorAll('.reste').forEach(c => { c.style.strokeDashoffset = 100 - 100 * p; });
  } else if (!sonne) { sonne = true; if (Date.now() - f < 5000) biper(); }
}
setInterval(dessinerRepos, 250);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { dessinerRepos(); veille(); } });

let verrou = null;
async function veille() {
  const veut = !!D.encours && route()[0] === 'seance' && !document.hidden;
  try {
    if (veut && !verrou && navigator.wakeLock) { verrou = await navigator.wakeLock.request('screen'); verrou.addEventListener('release', () => { verrou = null; }); }
    else if (!veut && verrou) { const v = verrou; verrou = null; await v.release(); }
  } catch (e) { verrou = null; }
}

/* ---------- bilan et sauvegarde ---------- */
function setsFaits(e) { const o = {}; for (const [id, t] of Object.entries(e.sets)) { const f = t.filter(s => s.ok !== false).map(s => ({ kg: nombre(s.kg), reps: nombre(s.reps) })); if (f.length) o[id] = f; } return o; }
function texteBilan(s) {
  const L = [`${P.profils[s.qui].nom}, séance ${s.seance}, ${jour(s.date).toLowerCase()}`];
  for (const [id, t] of Object.entries(s.sets)) L.push(`${exo(id).nom} : ${resume(t)}${s.senti?.[id] ? `. Muscle senti : ${s.senti[id].toLowerCase()}` : ''}`);
  L.push('Cardio : ' + (s.cardio ? 'fait' : 'non fait'));
  if (s.ressenti) L.push('Ressenti : ' + s.ressenti.toLowerCase());
  if (s.note) L.push('Mot : ' + s.note);
  return L.join('\n');
}
async function envoyer(texte) {
  if (navigator.share) { try { await navigator.share({ text: texte }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(texte); dire('Bilan copié. Colle-le dans un message à Thomas.'); }
  catch (e) { dialogue.innerHTML = `<h2>Copie ton bilan</h2><textarea readonly rows="9">${esc(texte)}</textarea><button class="btn" data-i="0">Fermer</button>`; dialogue.onclick = ev => { if (ev.target.closest('[data-i]')) dialogue.close(); }; dialogue.showModal(); $('textarea', dialogue).select(); }
}
async function sauver() {
  const f = new File([JSON.stringify({ moi: D.moi, seances: D.seances, reglages: D.reglages })], `muscu-${D.moi}.json`, { type: 'application/json' });
  if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const u = URL.createObjectURL(f), a = document.createElement('a'); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); dire('Sauvegarde téléchargée.');
}
async function restaurer(f) {
  try {
    const x = JSON.parse(await f.text()); if (!valide(x) || !P.profils[x.moi]) throw 0;
    demander('Remplacer les notes de ce téléphone ?', `La sauvegarde de ${P.profils[x.moi].nom} contient ${pluriel(x.seances.length, 'séance')}.`, [{ nom: 'Remplacer', faire: () => { D = { ...D, moi: x.moi, seances: x.seances, encours: null, reglages: x.reglages || {} }; garder(); afficher(); dire('Notes restaurées.'); } }, { nom: 'Annuler', style: 'nu' }]);
  } catch (e) { dire('Ce fichier n’est pas une sauvegarde valide.'); }
}

/* ---------- actions ---------- */
function commencer(l) {
  const go = () => { const p = moi(); D.encours = { id: 's' + Date.now(), qui: D.moi, seance: l, date: new Date().toISOString(), sets: Object.fromEntries(p.seances[l].map(id => [id, Array.from({ length: dose(p, id).series }, () => ({ kg: '', reps: '', ok: false }))])), senti: {}, reposFin: null }; positions.seance = 0; garder(); aller('seance'); };
  if (!moi().actif) return;
  if (D.encours) demander('Une séance est déjà en cours', `La séance ${D.encours.seance} n’est pas enregistrée.`, [{ nom: 'La reprendre', faire: () => aller('seance') }, { nom: 'L’abandonner et commencer', style: 'danger', faire: go }]); else go();
}
function cocher(rang) {
  const id = rang.dataset.x, n = +rang.dataset.n, e = D.encours, s = e.sets[id][n], h = propose(id, n), [k, r] = rang.querySelectorAll('input');
  if (s.ok) { s.ok = false; e.reposFin = null; }
  else {
    const kg = String(s.kg).trim() ? nombre(s.kg) : h.kg, reps = String(s.reps).trim() ? nombre(s.reps) : h.reps;
    const okK = kg !== null && kg >= 0 && kg <= 999, okR = reps !== null && Number.isInteger(reps) && reps > 0 && reps <= 100;
    k.classList.toggle('manque', !okK); r.classList.toggle('manque', !okR);
    if (!okK || !okR) { (okK ? r : k).focus(); dire(okK ? 'Note tes répétitions pour valider.' : 'Note tes kilos pour valider.'); return; }
    s.kg = fr(kg); s.reps = String(reps); s.ok = true; k.value = s.kg; r.value = s.reps;
    document.activeElement?.blur?.(); preparerSon(); vibrer(12); sonne = false;
    e.reposTotal = dose(moi(), id).repos * 1000; e.reposFin = nbFaites(e) < nbTotal(e) ? Date.now() + e.reposTotal : null;
  }
  e.dernier = id; garder();
  const carte = rang.closest('.carte'), fini = e.sets[id].every(q => q.ok);
  rang.classList.toggle('faite', s.ok); $('.coche', rang).setAttribute('aria-pressed', s.ok); $('.senti', carte).hidden = !fini;
  majRangs(id); barreRepos.hidden = true; dessinerRepos();
  if (s.ok) garderVisible(fini ? $('.senti', carte) : rangSuivant());
}
const actions = {
  aller: b => aller(b.dataset.vers),
  retour: b => { if (pile > 0) { pile--; history.back(); } else location.replace('#' + b.dataset.vers); },
  theme: b => { const k = b.dataset.k, r = document.documentElement; try { k === 'auto' ? localStorage.removeItem(CLE_THEME) : localStorage.setItem(CLE_THEME, k); } catch (e) { /* gardé jusqu'à la fermeture */ } if (k === 'auto') delete r.dataset.theme; else r.dataset.theme = k; couleurBarre(); b.parentNode.querySelectorAll('button').forEach(q => q.setAttribute('aria-pressed', q === b)); },
  moi: b => { D.moi = b.dataset.k; if (API) C.role = null; else C.coach = false; garderCoach(); garder(); location.replace('#accueil'); afficher(); },
  changer: () => D.encours ? demander('Une séance est en cours', 'Termine-la ou abandonne-la avant de changer de profil.', [{ nom: 'D’accord' }]) : aller('choix'),
  commencer: b => commencer(b.dataset.l),
  cocher: b => cocher(b.closest('.serie')),
  recopier: b => {
    const g = b.closest('.serie'), id = g.dataset.x, n = +g.dataset.n, s = D.encours.sets[id][n], a = derniere(id)[n], [k, r] = g.querySelectorAll('input');
    if (s.ok || !a) return;
    s.kg = k.value = fr(a.kg); s.reps = r.value = String(a.reps); [k, r].forEach(q => q.classList.remove('manque')); vibrer(6); garder(); majRangs(id);
  },
  fiche: b => { const x = exo(b.dataset.id); ouvrirFeuille('fiche', x.nom, contenuFiche(b.dataset.id), { sous: x.zone }); },
  fermerFeuille: () => fermerFeuille(),
  volet: b => { b.parentNode.querySelectorAll('button').forEach(q => { const o = q === b; q.setAttribute('aria-selected', o); q.tabIndex = o ? 0 : -1; $('#' + q.getAttribute('aria-controls')).hidden = !o; }); },
  repos: () => { ouvrirFeuille('repos', 'Repose-toi', `<div class="grandrepos" data-tirer>${anneau()}<strong class="temps" role="timer"></strong></div><p class="centre">${esc(suiteTexte())}</p><div class="deux"><button class="btn sombre" data-a="moins">− 15 s</button><button class="btn sombre" data-a="plus">+ 15 s</button></div><button class="btn" data-a="passer">Passer le repos</button>`); dessinerRepos(); },
  senti: b => { D.encours.senti[b.dataset.id] = b.dataset.r; garder(); b.closest('.senti').innerHTML = questionSenti(b.dataset.id); },
  terminer: () => {
    const f = nbFaites(D.encours), t = nbTotal(D.encours);
    if (!f) return demander('Aucune série validée', 'Touche la coche à droite d’une série pour l’enregistrer.', [{ nom: 'Continuer la séance' }, { nom: 'Abandonner', style: 'danger', faire: quitter }]);
    const fin = () => { D.encours.reposFin = null; garder(); aller('fin'); };
    if (f < t) demander('Terminer maintenant ?', `Il reste ${pluriel(t - f, 'série')} non ${t - f > 1 ? 'validées' : 'validée'}. Seules les séries validées seront gardées.`, [{ nom: 'Terminer', faire: fin }, { nom: 'Continuer la séance', style: 'nu' }]); else fin();
  },
  abandonner: () => demander('Abandonner la séance ?', 'Les séries notées aujourd’hui seront perdues.', [{ nom: 'Continuer la séance' }, { nom: 'Abandonner', style: 'danger', faire: quitter }]),
  ressenti: b => { D.encours.ressenti = b.dataset.r; garder(); b.parentNode.querySelectorAll('button').forEach(q => q.setAttribute('aria-pressed', q === b)); },
  enregistrer: () => {
    const e = D.encours; if (!e) return;
    D.seances.push({ id: e.id, qui: e.qui, seance: e.seance, date: e.date, sets: setsFaits(e), senti: e.senti, ressenti: e.ressenti || '', cardio: !!e.cardio, note: (e.note || '').trim() });
    D.encours = null; if (!garder()) { D.seances.pop(); D.encours = e; return; }
    pile = 0; location.replace('#historique'); dire('Séance enregistrée. Repose-toi au moins un jour avant la prochaine.'); synchroniser();
  },
  bilan: b => { const s = b.dataset.id === 'encours' ? { ...D.encours, sets: setsFaits(D.encours) } : D.seances.find(q => q.id === b.dataset.id); if (s) envoyer(texteBilan(s)); },
  supprimer: b => demander('Supprimer cette séance ?', partageActif() ? 'Elle disparaîtra de ton historique et du suivi de Thomas.' : 'Elle disparaîtra de ton historique.', [{ nom: 'Garder' }, { nom: 'Supprimer', style: 'danger', faire: () => { const s = D.seances.find(q => q.id === b.dataset.id); if (s?.envoye) D.aSupprimer.push(s.id); D.seances = D.seances.filter(q => q !== s); garder(); afficher(true); synchroniser(); } }]),
  passer: () => { if (D.encours) { D.encours.reposFin = null; garder(); } dessinerRepos(); },
  plus: () => { D.encours.reposFin += 15000; D.encours.reposTotal = Math.max(D.encours.reposTotal || 0, D.encours.reposFin - Date.now()); garder(); dessinerRepos(); },
  moins: () => { D.encours.reposFin = Math.max(Date.now(), D.encours.reposFin - 15000); garder(); dessinerRepos(); },
  sauver, restaurer: () => $('#fichier').click(),
  installer: async () => { const i = invite; invite = null; if (i) { await i.prompt(); afficher(); } }
};
function quitter() { D.encours = null; garder(); pile = 0; location.replace('#accueil'); }

document.addEventListener('pointerdown', () => $('#info').classList.remove('on'));
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !dialogue.contains(b)) actions[b.dataset.a]?.(b); });
onglets.addEventListener('click', e => { if (e.target.closest('a')) pile++; });
document.addEventListener('input', e => {
  if (e.target.id === 'recherche') {
    const mots = sansAccent(e.target.value).split(/\s+/).filter(Boolean); let n = 0;
    const zone = e.target.closest('dialog') || vue;
    zone.querySelectorAll('.groupe').forEach(g => { let k = 0; g.querySelectorAll('[data-cherche]').forEach(b => { b.hidden = !mots.every(m => b.dataset.cherche.includes(m)); if (!b.hidden) k++; }); g.hidden = !k; n += k; });
    $('#rien', zone).hidden = n > 0; return;
  }
  const c = e.target.dataset.c; if (!c) return;
  if (c === 'kg' || c === 'reps') {
    const r = e.target.closest('.serie'), s = D.encours.sets[r.dataset.x][+r.dataset.n];
    e.target.classList.remove('manque'); s[c] = e.target.value;
    if (s.ok) { s.ok = false; r.classList.remove('faite'); $('.coche', r).setAttribute('aria-pressed', false); $('.senti', r.closest('.carte')).hidden = true; }
    majRangs(r.dataset.x);
  } else if (c === 'reglage') { const id = e.target.dataset.id, q = $(`#x-${id} .noteexo`); D.reglages[id] = e.target.value; if (q && q !== e.target) q.value = e.target.value; }
  else if (c === 'note') D.encours.note = e.target.value;
  else if (c === 'cardio' || c === 'echauffement') D.encours[c] = e.target.checked;
  garder();
});
document.addEventListener('change', e => { if (e.target.id === 'fichier' && e.target.files[0]) { restaurer(e.target.files[0]); e.target.value = ''; } });
document.addEventListener('focusin', e => { if (e.target.matches('.serie input')) e.target.select(); });
/* Clavier du téléphone : « suivant » passe aux répétitions, puis « OK » valide la série. */
document.addEventListener('keydown', e => {
  if (e.target.matches?.('.volets [role=tab]') && /^Arrow(Left|Right)$/.test(e.key)) { const q = e.target.nextElementSibling || e.target.previousElementSibling; q.focus(); q.click(); return; }
  if (e.key !== 'Enter' || !e.target.matches('.serie input')) return;
  e.preventDefault(); const g = e.target.closest('.serie');
  if (e.target.dataset.c === 'kg') g.querySelectorAll('input')[1].focus(); else if (!D.encours.sets[g.dataset.x][+g.dataset.n].ok) cocher(g);
});
