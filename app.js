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
Object.assign(I, { liste: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', aide: 'M12 17v-5M12 8h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z', cherche: 'M20 20l-4.5-4.5M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0z', plus: 'M12 5v14M5 12h14', moins: 'M5 12h14', bas: 'M6 9l6 6 6-6' });
const haut = (titre, o = {}) => `<header class="haut">${o.retour ? `<button class="rond" data-a="retour" data-vers="${o.retour}" aria-label="Retour">${ico(I.retour)}</button>` : ''}${o.logo ? '<img src="icones/icone-192.png" alt="">' : ''}<div class="t"><h1>${esc(titre)}</h1>${o.sous ? `<p class="s" id="sous">${esc(o.sous)}</p>` : ''}</div>${o.droite || ''}</header>`;
const mot = (p, court) => `<section class="carte mot ${court && p.mot.texte.length > 120 ? 'court' : ''}"><small>Le mot de Thomas</small><h2>${esc(p.mot.titre)}</h2><p>${esc(p.mot.texte)}</p>${court && p.mot.texte.length > 120 ? '<button class="lien" data-a="deplier" aria-expanded="false">Lire la suite</button>' : ''}</section>`;
const ligneExo = id => `<button class="carte fiche" data-a="fiche" data-id="${id}" data-cherche="${esc(sansAccent(exo(id).nom + ' ' + exo(id).zone))}"><span><b>${esc(exo(id).nom)}</b><span>${esc(exo(id).zone)}</span></span>${ico(I.suite)}</button>`;
const sansAccent = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/* L'haltère du logo : ses disques montrent l'avancement. */
const haltere = (n, cl = '') => `<svg class="haltere ${cl}" viewBox="0 0 340 150" aria-hidden="true">${[[144, 20, 38, 3], [108, 24, 56, 2], [66, 29, 75, 1]].map(([x, rx, ry, k]) => `<g class="${k <= n ? 'plein' : ''}" style="--k:${k}"><ellipse cx="${170 - x}" cy="75" rx="${rx}" ry="${ry}"/><ellipse cx="${170 + x}" cy="75" rx="${rx}" ry="${ry}"/></g>`).join('')}<ellipse class="poignee-h" cx="170" cy="75" rx="75" ry="16"/></svg>`;
const listeNoms = L => L.map(id => esc(exo(id).nom)).join(', ');

const ecrans = {
  choix() {
    return haut('Bienvenue', { logo: 1 }) + `<div class="corps"><p>À qui est ce téléphone ? Tes kilos et tes répétitions seront enregistrés ici.</p>${Object.entries(P.profils).map(([k, p]) => `<button class="carte profil" data-a="moi" data-k="${k}"><span class="initiale">${esc(p.nom[0])}</span><b>${esc(p.nom)}</b>${ico(I.suite)}</button>`).join('')}<button class="carte profil" data-a="entreeCoach"><span class="initiale">T</span><span><b>Thomas</b><span class="gris">Espace coach</span></span>${ico(I.suite)}</button></div>`;
  },
  accueil() {
    const p = moi(), e = D.encours, suite = p.actif ? prochaine() : null, lettres = Object.keys(p.seances);
    const ordre = suite ? [suite, ...lettres.filter(l => l !== suite)] : [];
    const heros = e ? `<section class="hero bleu seul"><p>En cours</p><h2>Séance ${esc(e.seance)}</h2><p>${pluriel(nbFaites(e), 'série')} sur ${nbTotal(e)}</p><div class="motif">${haltere(Math.round(3 * nbFaites(e) / nbTotal(e)))}</div><button class="btn blanc" data-a="reprendre">Reprendre</button></section>`
      : p.actif ? `<div class="carrousel" role="group" aria-label="Séances">${ordre.map((l, i) => `<section class="hero ${i ? '' : 'bleu'}"><p>${i ? 'Ensuite' : 'Prochaine séance'}</p><h2>Séance ${l}</h2><p>${listeNoms(p.seances[l])}</p><div class="motif">${haltere(3)}</div><button class="btn ${i ? 'clair' : 'blanc'}" data-a="commencer" data-l="${l}">Commencer${i ? ' la séance ' + l : ''}</button></section>`).join('')}</div>`
      : `<section class="hero bleu seul"><p>${esc(p.mot.titre.split(':')[0].trim())}</p><h2>Les machines</h2><p>Réglages, muscle à sentir et erreurs à éviter, machine par machine.</p><div class="motif">${haltere(1)}</div><button class="btn blanc" data-a="aller" data-vers="exercices">Découvrir</button></section>`;
    return `<header class="salut"><div><p>Bonjour</p><h1>${esc(p.nom)}</h1></div><img src="icones/icone-192.png" alt=""></header>` + `<div class="corps">${C.coach ? `<section class="carte mot"><small>Mode coach</small><p>Tu vois l’appli comme ${esc(p.nom)}. Ce que tu notes ici reste sur ton téléphone.</p><button class="btn" data-a="aller" data-vers="coach">Revenir à l’espace coach</button></section>` : ''}${heros}${mot(p, true)}${Object.entries(P.profils).map(([k, q]) => k === D.moi && p.actif ? '' : `<button class="carte fiche" data-a="aller" data-vers="profil-${k}"><b>${k === D.moi ? 'Voir mon programme' : 'Voir le programme de ' + esc(q.nom)}</b>${ico(I.suite)}</button>`).join('')}${partage()}${installer()}<button class="btn nu" data-a="changer">${C.coach ? 'Quitter l’espace de ' + esc(p.nom) : `Ce téléphone est celui de ${esc(p.nom)}. Changer`}</button>${API && !C.coach ? '<button class="btn nu" data-a="aller" data-vers="coach">Espace coach</button>' : ''}</div>`;
  },
  profil(k) {
    const p = P.profils[k]; if (!p) return ecrans.accueil();
    const a = k === D.moi, suite = a && p.actif ? prochaine() : null;
    const s = Object.entries(p.seances).map(([l, L]) => `<section class="carte"><h2>Séance ${l}</h2><ol class="noms">${L.map(id => `<li><button data-a="fiche" data-id="${id}">${esc(exo(id).nom)}</button></li>`).join('')}</ol>${p.actif ? `<p class="gris">${p.series} séries de ${p.repsMin} à ${p.repsMax} répétitions</p>` : ''}${a && p.actif ? `<button class="btn ${l === suite ? '' : 'clair'}" data-a="commencer" data-l="${l}">Commencer la séance ${l}</button>` : ''}</section>`).join('');
    return haut(p.nom, { retour: 'accueil' }) + `<div class="corps">${mot(p)}${p.actif || !a ? '' : '<button class="btn" data-a="aller" data-vers="exercices">Découvrir les machines</button>'}${s}</div>`;
  },
  seance() {
    const e = D.encours; if (!e) return ecrans.accueil();
    const E = etapes();
    return haut('Séance ' + e.seance, { retour: 'accueil', sous: ' ', droite: `<button class="rond surface" data-a="plan" aria-label="Plan de la séance">${ico(I.liste)}</button>` }) +
      `<div class="segments">${E.map((id, i) => `<button data-a="etape" data-i="${i}" aria-label="${esc(nomEtape(id))}"><i><b></b></i></button>`).join('')}</div><div class="pages" id="pages">${E.map(id => `<section class="page" data-etape="${id}" aria-label="${esc(nomEtape(id))}">${pageEtape(id)}</section>`).join('')}</div>`;
  },
  fin() {
    const e = D.encours; if (!e) return ecrans.accueil();
    const min = Math.round(((e.fini || Date.now()) - new Date(e.date)) / 60000);
    return `<header class="haut nue"><button class="rond" data-a="retour" data-vers="seance" aria-label="Retour à la séance">${ico(I.retour)}</button></header><div class="corps"><div class="bilan">${haltere(3, 'monte')}<h1>Séance ${esc(e.seance)} terminée</h1><p>${pluriel(nbFaites(e), 'série')}${min > 0 && min < 240 ? ` en ${min} min` : ''}</p></div>${moi().cardio ? `<label class="carte cardio"><span><b>Il reste le cardio</b><span class="gris">${esc(moi().cardio)}</span></span><input type="checkbox" data-c="cardio" aria-label="Cardio fait" ${e.cardio ? 'checked' : ''}><i class="coche">${ico(I.check)}</i></label>` : ''}<section class="carte"><h2>Comment était la séance ?</h2><div class="choix" role="group" aria-label="Ressenti">${['Facile', 'Bien', 'Dur'].map(r => `<button data-a="ressenti" data-r="${r}" aria-pressed="${e.ressenti === r}">${r}</button>`).join('')}</div><textarea id="note" data-c="note" aria-label="Un mot pour Thomas" placeholder="Un mot pour Thomas : facile, difficile, douloureux…">${esc(e.note)}</textarea></section>${partageActif() ? '<p class="surbleu">Thomas verra cette séance dès qu’elle sera enregistrée.</p>' : '<button class="btn contour" data-a="bilan" data-id="encours">Envoyer mon bilan à Thomas</button>'}<button class="btn blanc" data-a="enregistrer">Enregistrer la séance</button></div>`;
  },
  exercices() {
    const S = moi().seances, tous = [...new Set(Object.values(S).flat())];
    return `<header class="grand"><h1>Exercices</h1></header><div class="corps"><label class="recherche">${ico(I.cherche)}<input id="recherche" type="search" placeholder="Machine ou muscle" aria-label="Chercher une machine ou un muscle" autocomplete="off" enterkeyhint="search"></label><div class="filtres" role="group" aria-label="Filtrer">${['Tout', ...Object.keys(S).map(l => 'Séance ' + l)].map((t, i) => `<button data-a="filtre" data-l="${i ? t.slice(-1) : ''}" aria-pressed="${!i}">${t}</button>`).join('')}</div><div id="fiches" class="fiches">${tous.map(ligneExo).join('')}</div><p id="rien" class="gris centre" hidden>Aucun exercice ne correspond.</p></div>`;
  },
  exo(id) {
    const x = P.exercices[id]; if (!x) return ecrans.exercices();
    return haut(x.nom, { retour: 'exercices', sous: x.zone }) + `<div class="corps"><section class="carte">${contenuFiche(id)}</section></div>`;
  },
  historique() {
    const L = miennes();
    return `<header class="grand"><h1>Historique</h1></header><div class="corps">${L.length ? L.map((s, i) => `<details class="carte seance" ${i ? '' : 'open'}><summary><span><b>${jour(s.date)}</b><span class="gris">Séance ${esc(s.seance)}${s.ressenti ? ', ' + esc(s.ressenti.toLowerCase()) : ''}, ${pluriel(Object.values(s.sets).flat().length, 'série')}${s.cardio ? ', cardio fait' : ''}</span></span>${ico(I.bas)}</summary><div class="detail">${Object.entries(s.sets).map(([id, t]) => `<div class="res"><b>${esc(exo(id).nom)}</b><span>${resume(t)}</span></div>`).join('')}${s.note ? `<p class="citation">${esc(s.note)}</p>` : ''}${partageActif() ? etatEnvoi(s) : `<button class="btn clair" data-a="bilan" data-id="${esc(s.id)}">Envoyer à Thomas</button>`}<button class="btn danger" data-a="supprimer" data-id="${esc(s.id)}">Supprimer</button></div></details>`).join('') : `<section class="carte vide">${haltere(0)}<h2>Aucune séance pour le moment</h2><p class="gris">Tes séances terminées apparaîtront ici.</p></section>`}<section class="carte"><h2>Sauvegarde</h2><p class="gris">${partageActif() ? 'Tes notes sont sur ce téléphone et dans le suivi de Thomas.' : 'Tes notes sont seulement sur ce téléphone. Garde une copie de temps en temps.'}</p><button class="btn clair" data-a="sauver">Sauvegarder mes notes</button><button class="btn nu" data-a="restaurer">Restaurer une sauvegarde</button><input type="file" id="fichier" accept="application/json,.json" hidden></section></div>`;
  }
};
function lienVideo(x) {
  let u; try { u = new URL(x.video || videos[x.nom]); } catch (e) { return ''; }
  return u.protocol === 'https:' && /(^|\.)(youtube\.com|youtu\.be)$/.test(u.hostname) ? u.href : '';
}
function video(x) {
  const u = lienVideo(x);
  return u ? `<a class="video" href="${esc(u)}" target="_blank" rel="noopener"><i>${ico(I.play)}</i><b>Voir la vidéo</b></a>` : '';
}
const resume = t => t.length && t.every(s => s.kg === t[0].kg) ? `${fr(t[0].kg)} kg × ${t.map(s => s.reps).join(', ')}` : t.map(s => `${fr(s.kg)} kg × ${s.reps}`).join(', ');
function contenuFiche(id) {
  const x = exo(id), h = D.moi ? miennes().filter(s => s.sets[id]).slice(0, 6) : [];
  return `${video(x)}<dl class="consignes">${[['À ressentir', x.ressentir], ['Réglage', x.reglage], ['Mouvement', x.mouvement], ['À éviter', x.eviter]].filter(q => q[1]).map(([t, v]) => `<div><dt>${t}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><div class="champs"><label for="reglage">Mes réglages de machine</label><input class="champ" id="reglage" data-c="reglage" data-id="${id}" value="${esc(D.reglages[id])}" placeholder="Exemple : siège 4, dossier 2" autocomplete="off"></div>${h.length ? `<h3>Mes dernières séances</h3>${h.map(s => `<div class="res"><b>${jour(s.date)}</b><span>${resume(s.sets[id])}</span></div>`).join('')}` : ''}`;
}

/* ---------- séance, une étape à la fois ---------- */
const etapes = () => [...(moi().echauffement ? ['echauffement'] : []), ...Object.keys(D.encours.sets)];
const nomEtape = id => id === 'echauffement' ? 'Échauffement' : exo(id).nom;
const part = id => { const e = D.encours; if (id === 'echauffement') return e.echauffement ? 1 : 0; const t = e.sets[id]; return t.filter(s => s.ok).length / t.length; };
const active = id => D.encours.sets[id].findIndex(s => !s.ok);
function valeurs(id, i) {
  const t = D.encours.sets[id], s = t[i], a = derniere(id)[i], prec = [...t.slice(0, i)].reverse().find(q => q.ok);
  return { kg: s.kg !== '' ? s.kg : prec ? prec.kg : a ? fr(a.kg) : '', reps: s.reps !== '' ? s.reps : a ? a.reps : moi().repsMin };
}
function conseil(id) {
  const p = moi(), d = derniere(id);
  if (d.length < p.series || !d.every(s => s.reps >= p.repsMax && s.kg === d[0].kg)) return '';
  return `<p class="conseil">La dernière fois, tu as fait ${p.repsMax} répétitions partout. Si le mouvement est bien maîtrisé, ajoute un cran.</p>`;
}
function pageEtape(id) {
  if (id === 'echauffement') { const f = D.encours.echauffement; return `<div class="carte echauffement">${haltere(f ? 3 : 1)}<h2>Échauffement</h2><p>${esc(moi().echauffement)}</p><button class="btn ${f ? 'clair' : ''}" data-a="chaud">${f ? 'Fait. Passer à la suite' : 'C’est fait'}</button></div>`; }
  const e = D.encours, p = moi(), x = exo(id), t = e.sets[id], k = active(id), E = etapes(), suiv = E[E.indexOf(id) + 1];
  return `<div class="tete"><div><h2>${esc(x.nom)}</h2><p class="gris">${esc(x.zone)}. Objectif : ${p.repsMin} à ${p.repsMax}</p>${D.reglages[id] ? `<p class="gris">Réglages : ${esc(D.reglages[id])}</p>` : ''}</div><button class="rond b grandrond" data-a="fiche" data-id="${id}" aria-label="Technique : ${esc(x.nom)}">${ico(I.aide)}</button></div>${conseil(id)}<div class="series">${t.map((s, i) => s.ok ? serieFaite(id, i) : i === k ? serieActive(id, i) : `<div class="serie venir"><b>Série ${i + 1}</b><span>à venir</span></div>`).join('')}</div>${k < 0 ? `<div class="senti carte">${questionSenti(id)}</div>${suiv ? `<button class="btn" data-a="etape" data-i="${E.indexOf(suiv)}">Suivant : ${esc(nomEtape(suiv).toLowerCase())}</button>` : '<button class="btn" data-a="terminer">Terminer la séance</button>'}` : ''}`;
}
const serieFaite = (id, i) => { const s = D.encours.sets[id][i]; return `<button class="serie faite" data-a="modifier" data-x="${id}" data-n="${i}" aria-label="Série ${i + 1} validée, ${esc(s.kg)} kilos, ${esc(s.reps)} répétitions. Modifier"><b>Série ${i + 1}</b><span>${esc(s.kg)} kg × ${esc(s.reps)}</span><i class="coche">${ico(I.check)}</i></button>`; };
function serieActive(id, i) {
  const v = valeurs(id, i), a = derniere(id)[i], nom = esc(exo(id).nom);
  const bloc = (c, t, val, mode, max) => `<div class="compteur"><label for="${c}-${id}">${t}</label><input id="${c}-${id}" data-c="${c}" inputmode="${mode}" autocomplete="off" maxlength="${max}" value="${esc(val)}" placeholder="0" aria-label="${nom}, série ${i + 1}, ${t.toLowerCase()}"><div><button data-pas="-1" data-pour="${c}" aria-label="Moins, ${t.toLowerCase()}">${ico(I.moins)}</button><button data-pas="1" data-pour="${c}" aria-label="Plus, ${t.toLowerCase()}">${ico(I.plus)}</button></div></div>`;
  return `<div class="serie active" data-x="${id}" data-n="${i}"><div class="ligne"><b>Série ${i + 1}</b><span>${a ? `Dernière fois : ${fr(a.kg)} kg × ${a.reps}` : 'Première fois : commence léger'}</span></div><div class="compteurs">${bloc('kg', 'Kilos', v.kg, 'decimal', 6)}${bloc('reps', 'Répétitions', v.reps, 'numeric', 3)}</div><button class="btn" data-a="cocher">Valider la série ${i + 1}</button></div>`;
}
function questionSenti(id) {
  const v = D.encours.senti[id];
  return `<h3>Tu as senti : ${esc(exo(id).zone.toLowerCase())} ?</h3><div class="choix" role="group" aria-label="Muscle senti">${['Oui', 'Un peu', 'Non'].map(r => `<button data-a="senti" data-id="${id}" data-r="${r}" aria-pressed="${v === r}">${r}</button>`).join('')}</div>${v && v !== 'Oui' ? '<p class="gris">La prochaine fois, allège un peu et revois le réglage dans la fiche technique.</p>' : ''}`;
}
const doux = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
let pageVue = -1;
function majProgression() {
  const E = etapes(), i = D.encours.page || 0;
  document.querySelectorAll('.segments button').forEach((b, k) => { const n = part(E[k]); $('b', b).style.transform = `scaleX(${n})`; b.classList.toggle('plein', n === 1); if (k === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
  const s = $('#sous'); if (s) s.textContent = `Étape ${i + 1} sur ${E.length}, ${pluriel(nbFaites(D.encours), 'série')} sur ${nbTotal(D.encours)}`;
}
function voirPage(i) {
  D.encours.page = pageVue = i; garder();
  document.querySelectorAll('.page').forEach((p, k) => { p.inert = k !== i; });
  majProgression();
}
function ouvrirPages() {
  const c = $('#pages'); if (!c) return;
  const max = etapes().length - 1, i = Math.min(Math.max(D.encours.page || 0, 0), max);
  c.scrollLeft = i * c.clientWidth; voirPage(i);
  let attente = false;
  c.addEventListener('scroll', () => { if (attente) return; attente = true; requestAnimationFrame(() => { attente = false; if (!c.isConnected || !D.encours || !c.clientWidth) return; const k = Math.min(max, Math.max(0, Math.round(c.scrollLeft / c.clientWidth))); if (k !== pageVue) voirPage(k); }); }, { passive: true });
}
addEventListener('resize', () => { const c = $('#pages'); if (c && D.encours) c.scrollLeft = (D.encours.page || 0) * c.clientWidth; });
function allerEtape(i) { const c = $('#pages'); if (!c) return; scrollTo({ top: 0, behavior: doux() }); c.scrollTo({ left: i * c.clientWidth, behavior: doux() }); }
function refairePage(id, anime) { const p = $(`.page[data-etape="${id}"]`); if (!p) return; p.innerHTML = pageEtape(id); if (anime) p.classList.add('anime'); majProgression(); }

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
const htmlPlan = () => `<div class="plan">${etapes().map((id, i) => { const n = part(id); return `<button data-a="planVers" data-i="${i}" ${i === D.encours.page ? 'aria-current="step"' : ''}><b>${esc(nomEtape(id))}</b><span class="${n === 1 ? 'fait' : ''}">${id === 'echauffement' ? (n ? 'fait' : 'à faire') : `${D.encours.sets[id].filter(s => s.ok).length} sur ${D.encours.sets[id].length}`}</span></button>`; }).join('')}</div><button class="btn" data-a="terminer">Terminer la séance</button><button class="btn danger" data-a="abandonner">Abandonner la séance</button>`;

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
const ONGLETS = [['accueil', 'Accueil', I.maison], ['exercices', 'Exercices', I.halt], ['historique', 'Historique', I.hist]];
const PROFONDEUR = { choix: 0, coach: 0, accueil: 0, exercices: 0, historique: 0, seance: 2, fin: 3, reglerexo: 2 };
const positions = {};
let courant = '', nomCourant = '', pile = 0;
function aller(v) { if ('#' + v === location.hash) return afficher(); pile++; location.hash = v; }
function sensVers(nom) {
  const a = PROFONDEUR[nomCourant] ?? 1, b = PROFONDEUR[nom] ?? 1;
  if (a !== b) return b > a ? 'avance' : 'recule';
  const o = ONGLETS.map(q => q[0]), x = o.indexOf(nomCourant), y = o.indexOf(nom);
  return x < 0 || y < 0 ? 'fondu' : y > x ? 'droite' : 'gauche';
}
function afficher(garderPosition) {
  if (!P) return;
  let [nom, arg] = route();
  let pourCoach = ['coach', 'suivi', 'reglerprofil', 'reglerexos', 'reglerexo', 'github'].includes(nom);
  if (!pourCoach && (!D.moi || !P.profils[D.moi])) { nom = C.coach ? 'coach' : 'choix'; pourCoach = !!C.coach; }
  if (!Object.hasOwn(ecrans, nom)) nom = 'accueil';
  if ((nom === 'seance' || nom === 'fin') && !D.encours) nom = 'accueil';
  const cle = nom + (arg || ''), change = cle !== courant;
  if (change && courant) positions[courant] = scrollY;
  if (change && feuille.open) cacherFeuille();
  const y = garderPosition ? scrollY : (nom === 'exercices' ? positions[cle] || 0 : 0);
  const anime = change && courant && document.startViewTransition && !document.hidden && doux() === 'smooth';
  document.documentElement.dataset.sens = sensVers(nom);
  const peindre = () => {
    vue.innerHTML = ecrans[nom](arg); document.body.dataset.ecran = nom;
    if (!onglets.children.length) onglets.innerHTML = '<i class="curseur"></i>' + ONGLETS.map(([k, t, d]) => `<a href="#${k}" data-k="${k}">${ico(d)}${t}</a>`).join('');
    const o = ONGLETS.findIndex(q => q[0] === nom);
    onglets.querySelectorAll('a').forEach(a => a.dataset.k === nom ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    $('.curseur', onglets).style.cssText = o < 0 ? 'opacity:0' : `transform:translateX(${o * 100}%)`;
    onglets.hidden = pourCoach || nom === 'choix' || nom === 'seance' || nom === 'fin';
    scrollTo(0, y); courant = cle; nomCourant = nom; document.title = ($('h1')?.textContent || 'Muscu');
    if (nom === 'seance') ouvrirPages();
    if (change) vue.focus({ preventScroll: true });
    dessinerRepos(); veille();
  };
  if (anime) { const v = document.startViewTransition(peindre); v.ready.catch(() => {}); v.finished.catch(() => {}); } else peindre();
}
addEventListener('hashchange', () => afficher());

/* ---------- repos ---------- */
let audio = null, sonne = false;
const vibrer = m => { try { navigator.vibrate?.(m); } catch (e) { /* pas de vibreur */ } };
function preparerSon() { try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.(); } catch (e) { /* pas de son */ } }
function biper() {
  vibrer([200, 100, 200]);
  if (!audio) return;
  try { [0, .25].forEach(d => { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + d; o.frequency.value = 880; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.3, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .18); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .2); }); } catch (e) { /* pas de son */ }
}
const anneau = () => '<svg class="anneau" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44"/><circle class="reste" cx="50" cy="50" r="44" pathLength="100"/></svg>';
const horloge = r => Math.floor(r / 60) + ':' + String(r % 60).padStart(2, '0');
function suiteTexte() {
  const E = etapes(), id = E[D.encours.page || 0];
  if (id && id !== 'echauffement') { const k = active(id); if (k >= 0) { const v = valeurs(id, k); return `Ensuite : série ${k + 1}, ${v.kg || 0} kg × ${v.reps}`; } }
  const s = E.find(q => q !== 'echauffement' && active(q) >= 0); return s ? 'Ensuite : ' + exo(s).nom.toLowerCase() : 'C’était la dernière série';
}
function dessinerRepos() {
  const f = D.encours?.reposFin, ici = ['seance', 'exo'].includes(route()[0]) && D.encours;
  if (!f || !ici) { barreRepos.hidden = true; if (typeFeuille === 'repos') fermerFeuille(); return; }
  const ms = Math.max(0, f - Date.now()), r = Math.ceil(ms / 1000), fini = r === 0, total = D.encours.reposTotal || moi().repos * 1000;
  if (barreRepos.hidden || barreRepos.dataset.fini !== String(fini)) {
    barreRepos.dataset.fini = String(fini); barreRepos.className = fini ? 'fini' : '';
    barreRepos.innerHTML = fini ? '<div class="infos"><strong>C’est reparti</strong><span>Repos terminé</span></div><button data-a="passer">D’accord</button>' : `<button class="infos" data-a="repos" aria-label="Agrandir le repos">${anneau()}<span><span>Repos</span><strong class="temps" id="temps"></strong></span></button><button data-a="passer">Passer</button>`;
    barreRepos.hidden = false;
    if (fini && typeFeuille === 'repos') fermerFeuille();
  }
  if (!fini) { document.querySelectorAll('.temps').forEach(t => { t.textContent = horloge(r); }); document.querySelectorAll('.reste').forEach(c => { c.style.strokeDashoffset = 100 - Math.min(100, 100 * ms / total); }); }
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
  const go = () => { const p = moi(); D.encours = { id: 's' + Date.now(), qui: D.moi, seance: l, date: new Date().toISOString(), sets: Object.fromEntries(p.seances[l].map(id => [id, Array.from({ length: p.series }, () => ({ kg: '', reps: '', ok: false }))])), senti: {}, reposFin: null, page: 0 }; garder(); aller('seance'); };
  if (!moi().actif) return;
  if (D.encours) demander('Une séance est déjà en cours', `La séance ${D.encours.seance} n’est pas enregistrée.`, [{ nom: 'La reprendre', faire: () => aller('seance') }, { nom: 'L’abandonner et commencer', style: 'danger', faire: go }]); else go();
}
function cocher(carte, clavier) {
  const id = carte.dataset.x, n = +carte.dataset.n, e = D.encours, s = e.sets[id][n], [k, r] = carte.querySelectorAll('input');
  const kg = nombre(k.value), reps = nombre(r.value);
  const okK = k.value.trim() !== '' && kg !== null && kg >= 0 && kg <= 999, okR = reps !== null && Number.isInteger(reps) && reps > 0 && reps <= 100;
  k.classList.toggle('manque', !okK); r.classList.toggle('manque', !okR);
  if (!okK || !okR) { (okK ? r : k).focus(); dire(okK ? 'Note tes répétitions pour valider.' : 'Note tes kilos pour valider.'); return; }
  s.kg = fr(kg); s.reps = String(reps); s.ok = true;
  document.activeElement?.blur?.(); preparerSon(); vibrer(12); sonne = false;
  e.reposTotal = moi().repos * 1000; e.reposFin = nbFaites(e) < nbTotal(e) ? Date.now() + e.reposTotal : null;
  garder(); refairePage(id, true);
  if (clavier) $(`.page[data-etape="${id}"] .btn`)?.focus();
  barreRepos.hidden = true; dessinerRepos();
}
function pas(b) {
  const c = b.closest('.serie'), i = $(`input[data-c="${b.dataset.pour}"]`, c), kg = b.dataset.pour === 'kg', sens = +b.dataset.pas;
  const v = nombre(i.value) ?? 0, n = Math.min(kg ? 999 : 100, Math.max(kg ? 0 : 1, Math.round((v + sens * (kg ? 2.5 : 1)) * 100) / 100));
  if (n === v && i.value !== '') return;
  i.value = fr(n); i.classList.remove('manque'); D.encours.sets[c.dataset.x][+c.dataset.n][b.dataset.pour] = i.value; vibrer(6); garder();
}
const actions = {
  aller: b => aller(b.dataset.vers),
  retour: b => { if (pile > 0) { pile--; history.back(); } else location.replace('#' + b.dataset.vers); },
  moi: b => { D.moi = b.dataset.k; garder(); location.replace('#accueil'); afficher(); },
  changer: () => demander('Changer de personne ?', D.encours ? 'Termine ou abandonne d’abord la séance en cours.' : 'Les notes déjà enregistrées sur ce téléphone sont conservées.', D.encours ? [{ nom: 'D’accord' }] : [{ nom: 'Changer', faire: () => { D.moi = null; garder(); afficher(); } }, { nom: 'Annuler', style: 'nu' }]),
  commencer: b => commencer(b.dataset.l),
  cocher: (b, e) => cocher(b.closest('.serie'), e.detail === 0),
  modifier: b => { const { x, n } = b.dataset; D.encours.sets[x][+n].ok = false; D.encours.reposFin = null; garder(); refairePage(x, true); dessinerRepos(); },
  chaud: () => { D.encours.echauffement = true; vibrer(12); garder(); refairePage('echauffement'); allerEtape(1); },
  etape: b => allerEtape(+b.dataset.i),
  plan: () => ouvrirFeuille('plan', 'Plan de la séance', htmlPlan()),
  planVers: b => fermerFeuille(() => allerEtape(+b.dataset.i)),
  fiche: b => { const x = exo(b.dataset.id); ouvrirFeuille('fiche', x.nom, contenuFiche(b.dataset.id), { sous: x.zone }); },
  fermerFeuille: () => fermerFeuille(),
  repos: () => { ouvrirFeuille('repos', 'Repose-toi', `<div class="grandrepos" data-tirer>${anneau()}<strong class="temps" role="timer"></strong></div><p class="centre">${esc(suiteTexte())}</p><div class="deux"><button class="btn sombre" data-a="moins">− 15 s</button><button class="btn sombre" data-a="plus">+ 15 s</button></div><button class="btn" data-a="passer">Passer le repos</button>`); dessinerRepos(); },
  reprendre: () => aller('seance'),
  deplier: b => { const o = b.closest('.mot').classList.toggle('court'); b.textContent = o ? 'Lire la suite' : 'Réduire'; b.setAttribute('aria-expanded', !o); },
  filtre: b => { b.parentNode.querySelectorAll('button').forEach(q => q.setAttribute('aria-pressed', q === b)); filtrer(); },
  senti: b => { D.encours.senti[b.dataset.id] = b.dataset.r; garder(); b.closest('.senti').innerHTML = questionSenti(b.dataset.id); vibrer(6); },
  terminer: () => fermerFeuille(() => {
    const f = nbFaites(D.encours), t = nbTotal(D.encours);
    if (!f) return demander('Aucune série validée', 'Touche « Valider la série » pour enregistrer une série.', [{ nom: 'Continuer la séance' }, { nom: 'Abandonner', style: 'danger', faire: quitter }]);
    const fin = () => { D.encours.reposFin = null; D.encours.fini = Date.now(); garder(); aller('fin'); };
    if (f < t) demander('Terminer maintenant ?', `Il reste ${pluriel(t - f, 'série')} non ${t - f > 1 ? 'validées' : 'validée'}. Seules les séries validées seront gardées.`, [{ nom: 'Terminer', faire: fin }, { nom: 'Continuer la séance', style: 'nu' }]); else fin();
  }),
  abandonner: () => fermerFeuille(() => demander('Abandonner la séance ?', 'Les séries notées aujourd’hui seront perdues.', [{ nom: 'Continuer la séance' }, { nom: 'Abandonner', style: 'danger', faire: quitter }])),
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

function filtrer() {
  const q = sansAccent($('#recherche').value.trim()), l = $('.filtres [aria-pressed=true]')?.dataset.l, S = moi().seances; let n = 0;
  document.querySelectorAll('#fiches .fiche').forEach(b => { b.hidden = !(b.dataset.cherche.includes(q) && (!l || S[l].includes(b.dataset.id))); if (!b.hidden) n++; });
  $('#rien').hidden = n > 0;
}
document.addEventListener('pointerdown', () => $('#info').classList.remove('on'));
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !dialogue.contains(b)) actions[b.dataset.a]?.(b, e); });
/* + et − : un appui change d'un cran, un appui long fait défiler. */
let repete = null, defile = false;
const stopPas = () => { clearTimeout(repete); repete = null; };
document.addEventListener('pointerdown', e => { const b = e.target.closest('[data-pas]'); if (!b || !e.isPrimary) return; defile = false; stopPas(); const tour = () => { if (!b.isConnected) return stopPas(); defile = true; pas(b); repete = setTimeout(tour, 110); }; repete = setTimeout(tour, 450); });
['pointerup', 'pointercancel', 'pointerleave', 'blur'].forEach(t => addEventListener(t, stopPas));
document.addEventListener('scroll', stopPas, { capture: true, passive: true });
document.addEventListener('click', e => { const b = e.target.closest('[data-pas]'); if (!b) return; if (!defile) pas(b); defile = false; });
document.addEventListener('contextmenu', e => { if (e.target.closest('[data-pas]')) e.preventDefault(); });
onglets.addEventListener('click', e => { if (e.target.closest('a')) pile++; });
document.addEventListener('input', e => {
  if (e.target.id === 'recherche') return filtrer();
  const c = e.target.dataset.c; if (!c) return;
  if (c === 'kg' || c === 'reps') { const r = e.target.closest('.serie'); e.target.classList.remove('manque'); D.encours.sets[r.dataset.x][+r.dataset.n][c] = e.target.value; }
  else if (c === 'reglage') D.reglages[e.target.dataset.id] = e.target.value;
  else if (c === 'note') D.encours.note = e.target.value;
  else if (c === 'cardio') { D.encours.cardio = e.target.checked; vibrer(12); }
  garder();
});
document.addEventListener('change', e => { if (e.target.id === 'fichier' && e.target.files[0]) { restaurer(e.target.files[0]); e.target.value = ''; } if (e.target.id === 'reglage' && $('#pages') && D.encours?.sets[e.target.dataset.id]) refairePage(e.target.dataset.id); });
document.addEventListener('focusin', e => { if (e.target.matches('.compteur input')) e.target.select(); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.compteur input')) { e.preventDefault(); cocher(e.target.closest('.serie'), true); } });
