'use strict';
/* Carnet de musculation. Le programme est dans programme.json ; les notes restent sur le téléphone. */
const CLE = 'muscu:v1';
const $ = (s, r = document) => r.querySelector(s);
const vue = $('#vue'), barreRepos = $('#repos'), onglets = $('#onglets'), dialogue = $('#dialogue');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ico = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const I = { retour: 'M15 5l-7 7 7 7', suite: 'M9 5l7 7-7 7', check: 'M5 12.5l4.5 4.5L19 7.5', maison: 'M4 11l8-7 8 7v9H4z', halt: 'M2 12h20M6 6v12M18 6v12', hist: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z', play: 'M8 5l11 7-11 7z' };

let P = null, videos = {};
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
const exo = id => P.exercices[id] || { nom: id, zone: '' };
const moi = () => P.profils[D.moi];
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
const haut = (titre, o = {}) => `<header class="haut">${o.retour ? `<button class="rond" data-a="retour" data-vers="${o.retour}" aria-label="Retour">${ico(I.retour)}</button>` : ''}${o.logo ? '<img src="icones/icone-192.png" alt="">' : ''}<div class="t"><h1>${esc(titre)}</h1>${o.sous ? `<p class="s" id="sous">${esc(o.sous)}</p>` : ''}</div>${o.droite || ''}</header>`;
const mot = p => `<section class="carte mot"><small>Le mot de Thomas</small><h2>${esc(p.mot.titre)}</h2><p>${esc(p.mot.texte)}</p></section>`;
const ligneExo = id => `<button data-a="aller" data-vers="exo-${id}"><span><b>${esc(exo(id).nom)}</b><span>${esc(exo(id).zone)}</span></span>${ico(I.suite)}</button>`;

const ecrans = {
  choix() {
    return haut('Bienvenue', { logo: 1 }) + `<div class="corps"><p>À qui est ce téléphone ? Tes kilos et tes répétitions seront enregistrés ici.</p>${Object.entries(P.profils).map(([k, p]) => `<button class="carte profil" data-a="moi" data-k="${k}"><span class="initiale">${esc(p.nom[0])}</span><b>${esc(p.nom)}</b>${ico(I.suite)}</button>`).join('')}<button class="carte profil" data-a="entreeCoach"><span class="initiale">T</span><span><b>Thomas</b><span class="gris">Espace coach</span></span>${ico(I.suite)}</button></div>`;
  },
  accueil() {
    const ordre = Object.keys(P.profils).sort((a, b) => (b === D.moi) - (a === D.moi));
    return haut('Muscu', { logo: 1 }) + `<div class="corps">${C.coach ? `<section class="carte mot"><small>Mode coach</small><p>Tu vois l’appli comme ${esc(moi().nom)}. Ce que tu notes ici reste sur ton téléphone.</p><button class="btn" data-a="aller" data-vers="coach">Revenir à l’espace coach</button></section>` : ''}${D.encours ? `<section class="carte"><h2>Séance ${esc(D.encours.seance)} en cours</h2><p class="gris">${pluriel(nbFaites(D.encours), 'série')} sur ${nbTotal(D.encours)}</p><button class="btn" data-a="aller" data-vers="seance">Reprendre</button></section>` : ''}${ordre.map(k => { const p = P.profils[k], a = k === D.moi; return `<button class="carte profil" data-a="aller" data-vers="profil-${k}"><span class="initiale">${esc(p.nom[0])}</span><span><b>${esc(p.nom)}</b><span class="gris">${a ? (p.actif ? 'Prochaine séance : ' + prochaine() : esc(p.mot.titre)) : 'Voir son programme'}</span></span>${ico(I.suite)}</button>`; }).join('')}${partage()}${installer()}<button class="btn nu" data-a="changer">${C.coach ? 'Quitter l’espace de ' + esc(moi().nom) : `Ce téléphone est celui de ${esc(moi().nom)}. Changer`}</button>${API && !C.coach ? '<button class="btn nu" data-a="aller" data-vers="coach">Espace coach</button>' : ''}</div>`;
  },
  profil(k) {
    const p = P.profils[k]; if (!p) return ecrans.accueil();
    const a = k === D.moi, suite = a && p.actif ? prochaine() : null;
    const s = Object.entries(p.seances).map(([l, L]) => `<section class="carte"><h2>Séance ${l}</h2><p class="gris">${L.map(id => esc(exo(id).nom)).join(', ')}</p>${p.actif ? `<p class="gris">${p.series} séries de ${p.repsMin} à ${p.repsMax} répétitions</p>` : ''}${a && p.actif ? `<button class="btn ${l === suite ? '' : 'clair'}" data-a="commencer" data-l="${l}">Commencer la séance ${l}</button>` : ''}</section>`).join('');
    return haut(p.nom, { retour: 'accueil' }) + `<div class="corps">${mot(p)}${p.actif ? '' : '<button class="btn" data-a="aller" data-vers="exercices">Découvrir les machines</button>'}${s}</div>`;
  },
  seance() {
    const e = D.encours; if (!e) return ecrans.accueil();
    const p = moi();
    return haut('Séance ' + e.seance, { retour: 'accueil', sous: `${pluriel(nbFaites(e), 'série')} sur ${nbTotal(e)}`, droite: '<button class="btn court" data-a="terminer">Terminer</button>' }) +
      `<div class="corps">${p.echauffement ? `<section class="carte"><label class="case"><input type="checkbox" data-c="echauffement" ${e.echauffement ? 'checked' : ''}><span>Échauffement : ${esc(p.echauffement)}</span></label></section>` : ''}${Object.keys(e.sets).map(carteExo).join('')}<button class="btn" data-a="terminer">Terminer la séance</button><button class="btn danger" data-a="abandonner">Abandonner la séance</button></div>`;
  },
  fin() {
    const e = D.encours; if (!e) return ecrans.accueil();
    return haut(`Séance ${e.seance} terminée`, { retour: 'seance' }) + `<div class="corps"><section class="carte"><h2>Il reste le cardio</h2><p>${esc(moi().cardio)}</p><label class="case"><input type="checkbox" data-c="cardio" ${e.cardio ? 'checked' : ''}><span>Cardio fait</span></label></section><section class="carte"><h2>Comment était la séance ?</h2><div class="choix" role="group" aria-label="Ressenti">${['Facile', 'Bien', 'Dur'].map(r => `<button data-a="ressenti" data-r="${r}" aria-pressed="${e.ressenti === r}">${r}</button>`).join('')}</div></section><section class="carte"><h2><label for="note">Un mot pour Thomas</label></h2><textarea id="note" data-c="note" placeholder="Ce qui a été facile, difficile ou douloureux">${esc(e.note)}</textarea></section>${partageActif() ? '<p class="gris">Thomas verra cette séance dès qu’elle sera enregistrée.</p>' : '<button class="btn clair" data-a="bilan" data-id="encours">Envoyer mon bilan à Thomas</button>'}<button class="btn" data-a="enregistrer">Enregistrer la séance</button></div>`;
  },
  exercices() {
    return haut('Exercices') + `<div class="corps">${Object.entries(moi().seances).map(([l, L]) => `<p class="sec">Séance ${l}</p><section class="carte liste">${L.map(ligneExo).join('')}</section>`).join('')}</div>`;
  },
  exo(id) {
    const x = P.exercices[id]; if (!x) return ecrans.exercices();
    const h = miennes().filter(s => s.sets[id]).slice(0, 6);
    return haut(x.nom, { retour: 'exercices', sous: x.zone }) + `<div class="corps">${video(x)}${[['À ressentir', x.ressentir], ['Réglage', x.reglage], ['Mouvement', x.mouvement], ['À éviter', x.eviter]].map(([t, v]) => `<section class="carte" style="gap:4px"><h3>${t}</h3><p>${esc(v)}</p></section>`).join('')}<section class="carte"><h3><label for="reglage">Mes réglages de machine</label></h3><input class="champ" id="reglage" data-c="reglage" data-id="${id}" value="${esc(D.reglages[id])}" placeholder="Exemple : siège 4, dossier 2" autocomplete="off"></section>${h.length ? `<section class="carte"><h3>Mes dernières séances</h3>${h.map(s => `<p><span class="gris">${jour(s.date)}</span><br>${resume(s.sets[id])}</p>`).join('')}</section>` : ''}</div>`;
  },
  historique() {
    const L = miennes();
    return haut('Historique') + `<div class="corps">${L.length ? L.map(s => `<section class="carte"><div class="tete"><div><h2>${jour(s.date)}</h2><p class="gris">Séance ${esc(s.seance)}${s.ressenti ? ', ' + s.ressenti.toLowerCase() : ''}${s.cardio ? ', cardio fait' : ''}</p></div></div>${Object.entries(s.sets).map(([id, t]) => `<p><b>${esc(exo(id).nom)}</b><br>${resume(t)}</p>`).join('')}${s.note ? `<p class="gris">${esc(s.note)}</p>` : ''}${partageActif() ? etatEnvoi(s) : `<button class="btn clair" data-a="bilan" data-id="${esc(s.id)}">Envoyer à Thomas</button>`}<button class="btn danger" data-a="supprimer" data-id="${esc(s.id)}">Supprimer</button></section>`).join('') : '<section class="carte"><h2>Aucune séance pour le moment</h2><p class="gris">Tes séances terminées apparaîtront ici.</p></section>'}<section class="carte"><h2>Sauvegarde</h2><p class="gris">${partageActif() ? 'Tes notes sont sur ce téléphone et dans le suivi de Thomas.' : 'Tes notes sont seulement sur ce téléphone. Garde une copie de temps en temps.'}</p><button class="btn clair" data-a="sauver">Sauvegarder mes notes</button><button class="btn nu" data-a="restaurer">Restaurer une sauvegarde</button><input type="file" id="fichier" accept="application/json,.json" hidden></section></div>`;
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
const resume = t => t.map(s => `${fr(s.kg)} kg × ${s.reps}`).join(', ');

function conseil(id) {
  const p = moi(), d = derniere(id);
  if (d.length < p.series || !d.every(s => s.reps >= p.repsMax && s.kg === d[0].kg)) return '';
  return `<p class="conseil">La dernière fois, tu as fait ${p.repsMax} répétitions partout. Si le mouvement est bien maîtrisé, ajoute un cran.</p>`;
}
function carteExo(id) {
  const e = D.encours, p = moi(), x = exo(id), av = derniere(id);
  const rangs = e.sets[id].map((s, i) => {
    const a = av[i];
    return `<div class="serie ${s.ok ? 'faite' : ''}" data-x="${id}" data-n="${i}"><span class="num">${i + 1}</span><span class="av">${a ? `${fr(a.kg)} × ${a.reps}` : 'aucune'}</span><input data-c="kg" inputmode="decimal" autocomplete="off" maxlength="6" value="${esc(s.kg)}" placeholder="${a ? fr(a.kg) : 'kg'}" aria-label="${esc(x.nom)}, série ${i + 1}, kilos"><input data-c="reps" inputmode="numeric" autocomplete="off" maxlength="3" value="${esc(s.reps)}" placeholder="${a ? a.reps : 'reps'}" aria-label="${esc(x.nom)}, série ${i + 1}, répétitions"><button class="coche" data-a="cocher" aria-pressed="${!!s.ok}" aria-label="Valider la série ${i + 1}">${ico(I.check)}</button></div>`;
  }).join('');
  return `<section class="carte" id="x-${id}"><div class="tete"><div><h2>${esc(x.nom)}</h2><p class="gris">${esc(x.zone)}. Objectif : ${p.repsMin} à ${p.repsMax}</p>${D.reglages[id] ? `<p class="gris">Réglages : ${esc(D.reglages[id])}</p>` : ''}</div><button class="rond b" data-a="aller" data-vers="exo-${id}" aria-label="Technique et vidéo : ${esc(x.nom)}">${ico(I.play)}</button></div>${conseil(id)}<div><div class="serie titres" aria-hidden="true"><span>Série</span><span>Dernière fois</span><span>Kilos</span><span>Reps</span><span></span></div>${rangs}</div><div class="senti" ${e.sets[id].every(s => s.ok) ? '' : 'hidden'}>${questionSenti(id)}</div></section>`;
}
function questionSenti(id) {
  const v = D.encours.senti[id];
  return `<p style="margin-bottom:8px;font-weight:600">Tu as senti : ${esc(exo(id).zone.toLowerCase())} ?</p><div class="choix" role="group" aria-label="Muscle senti">${['Oui', 'Un peu', 'Non'].map(r => `<button data-a="senti" data-id="${id}" data-r="${r}" aria-pressed="${v === r}">${r}</button>`).join('')}</div>${v && v !== 'Oui' ? '<p class="gris" style="margin-top:8px">La prochaine fois, allège un peu et revois le réglage avec la vidéo.</p>' : ''}`;
}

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
  if (!pourCoach && (!D.moi || !P.profils[D.moi])) { nom = C.coach ? 'coach' : 'choix'; pourCoach = !!C.coach; }
  if (!Object.hasOwn(ecrans, nom)) nom = 'accueil';
  if ((nom === 'seance' || nom === 'fin') && !D.encours) nom = 'accueil';
  const cle = nom + (arg || ''), change = cle !== courant;
  if (change && courant) positions[courant] = scrollY;
  const y = garderPosition ? scrollY : (nom === 'seance' || nom === 'exercices' ? positions[cle] || 0 : 0);
  const peindre = () => {
    vue.innerHTML = ecrans[nom](arg);
    const o = [['accueil', 'Accueil', I.maison], ['exercices', 'Exercices', I.halt], ['historique', 'Historique', I.hist]];
    onglets.innerHTML = o.map(([k, t, d]) => `<a href="#${k}" ${k === nom ? 'aria-current="page"' : ''}>${ico(d)}${t}</a>`).join('');
    onglets.hidden = pourCoach || nom === 'choix' || nom === 'seance' || nom === 'fin';
    scrollTo(0, y); courant = cle; document.title = ($('h1')?.textContent || 'Muscu');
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
function dessinerRepos() {
  const f = D.encours?.reposFin, ici = ['seance', 'exo'].includes(route()[0]) && D.encours;
  if (!f || !ici) { barreRepos.hidden = true; return; }
  const r = Math.max(0, Math.ceil((f - Date.now()) / 1000)), fini = r === 0;
  if (barreRepos.hidden || barreRepos.dataset.fini !== String(fini)) {
    barreRepos.dataset.fini = String(fini); barreRepos.className = fini ? 'fini' : '';
    barreRepos.innerHTML = fini ? '<div><strong style="font-size:20px">C’est reparti</strong>Repos terminé</div><button data-a="passer">D’accord</button>' : '<div>Repos<strong id="temps"></strong></div><button data-a="moins" aria-label="Retirer 15 secondes">− 15 s</button><button data-a="plus" aria-label="Ajouter 15 secondes">+ 15 s</button><button data-a="passer">Passer</button>';
    barreRepos.hidden = false;
    if (route()[0] === 'exo') barreRepos.style.bottom = onglets.offsetHeight + 'px'; else barreRepos.style.bottom = '';
  }
  if (!fini) $('#temps').textContent = Math.floor(r / 60) + ':' + String(r % 60).padStart(2, '0');
  else if (!sonne) { sonne = true; if (Date.now() - f < 5000) biper(); }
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
  const go = () => { const p = moi(); D.encours = { id: 's' + Date.now(), qui: D.moi, seance: l, date: new Date().toISOString(), sets: Object.fromEntries(p.seances[l].map(id => [id, Array.from({ length: p.series }, () => ({ kg: '', reps: '', ok: false }))])), senti: {}, reposFin: null }; positions.seance = 0; garder(); aller('seance'); };
  if (!moi().actif) return;
  if (D.encours) demander('Une séance est déjà en cours', `La séance ${D.encours.seance} n’est pas enregistrée.`, [{ nom: 'La reprendre', faire: () => aller('seance') }, { nom: 'L’abandonner et commencer', style: 'danger', faire: go }]); else go();
}
function cocher(rang) {
  const id = rang.dataset.x, n = +rang.dataset.n, s = D.encours.sets[id][n], a = derniere(id)[n], [k, r] = rang.querySelectorAll('input');
  if (s.ok) { s.ok = false; D.encours.reposFin = null; }
  else {
    const prec = n > 0 ? D.encours.sets[id][n - 1] : null;
    const kg = nombre(s.kg) ?? a?.kg ?? (prec?.ok ? nombre(prec.kg) : null), reps = nombre(s.reps) ?? a?.reps ?? null;
    const okK = kg !== null && kg >= 0 && kg <= 999, okR = reps !== null && Number.isInteger(reps) && reps > 0 && reps <= 100;
    k.classList.toggle('manque', !okK); r.classList.toggle('manque', !okR);
    if (!okK || !okR) { (okK ? r : k).focus(); dire(okK ? 'Note tes répétitions pour valider.' : 'Note tes kilos pour valider.'); return; }
    s.kg = fr(kg); s.reps = String(reps); s.ok = true; k.value = s.kg; r.value = s.reps;
    document.activeElement?.blur?.(); preparerSon(); sonne = false;
    D.encours.reposFin = nbFaites(D.encours) < nbTotal(D.encours) ? Date.now() + moi().repos * 1000 : null;
  }
  garder();
  rang.classList.toggle('faite', s.ok); $('.coche', rang).setAttribute('aria-pressed', s.ok);
  $('#sous').textContent = `${pluriel(nbFaites(D.encours), 'série')} sur ${nbTotal(D.encours)}`;
  $('.senti', rang.closest('.carte')).hidden = !D.encours.sets[id].every(q => q.ok);
  barreRepos.hidden = true; dessinerRepos();
}
const actions = {
  aller: b => aller(b.dataset.vers),
  retour: b => { if (pile > 0) { pile--; history.back(); } else location.replace('#' + b.dataset.vers); },
  moi: b => { D.moi = b.dataset.k; garder(); location.replace('#accueil'); afficher(); },
  changer: () => demander('Changer de personne ?', D.encours ? 'Termine ou abandonne d’abord la séance en cours.' : 'Les notes déjà enregistrées sur ce téléphone sont conservées.', D.encours ? [{ nom: 'D’accord' }] : [{ nom: 'Changer', faire: () => { D.moi = null; garder(); afficher(); } }, { nom: 'Annuler', style: 'nu' }]),
  commencer: b => commencer(b.dataset.l),
  cocher: b => cocher(b.closest('.serie')),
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
  plus: () => { D.encours.reposFin += 15000; garder(); dessinerRepos(); },
  moins: () => { D.encours.reposFin = Math.max(Date.now(), D.encours.reposFin - 15000); garder(); dessinerRepos(); },
  sauver, restaurer: () => $('#fichier').click(),
  installer: async () => { const i = invite; invite = null; if (i) { await i.prompt(); afficher(); } }
};
function quitter() { D.encours = null; garder(); pile = 0; location.replace('#accueil'); }

document.addEventListener('pointerdown', () => $('#info').classList.remove('on'));
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !dialogue.contains(b)) actions[b.dataset.a]?.(b); });
onglets.addEventListener('click', e => { if (e.target.closest('a')) pile++; });
document.addEventListener('input', e => {
  const c = e.target.dataset.c; if (!c) return;
  if (c === 'kg' || c === 'reps') {
    const r = e.target.closest('.serie'), s = D.encours.sets[r.dataset.x][+r.dataset.n];
    e.target.classList.remove('manque'); s[c] = e.target.value;
    if (s.ok) { s.ok = false; r.classList.remove('faite'); $('.coche', r).setAttribute('aria-pressed', false); $('#sous').textContent = `${pluriel(nbFaites(D.encours), 'série')} sur ${nbTotal(D.encours)}`; $('.senti', r.closest('.carte')).hidden = true; }
  } else if (c === 'reglage') D.reglages[e.target.dataset.id] = e.target.value;
  else if (c === 'note') D.encours.note = e.target.value;
  else if (c === 'cardio' || c === 'echauffement') D.encours[c] = e.target.checked;
  garder();
});
document.addEventListener('change', e => { if (e.target.id === 'fichier' && e.target.files[0]) { restaurer(e.target.files[0]); e.target.value = ''; } });
document.addEventListener('focusin', e => { if (e.target.matches('.serie input')) e.target.select(); });
