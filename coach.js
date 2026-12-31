'use strict';
/* Partage des séances avec Thomas (sur accord de chacune) et espace coach. */
let API = '';
const DEPOT = 'https://api.github.com/repos/Thomas6984/app-muscu/contents/programme.json';
const CLE_GITHUB = 'muscu:github', CLE_COACH = 'muscu:coach', CLE_PROG = 'muscu:programme';
let C = { code: null, brouillon: null, base: null, coach: false }, recues = null, erreurCoach = '', occupe = false;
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
    for (const id of new Set(Object.values(q.seances).flat())) {
      const o = q.doses?.[id]; if (!o) continue;
      const d = dose(q, id), n = `${q.nom}, ${p.exercices[id]?.nom}`;
      if (Object.values(o).some(v => String(v ?? '').trim() && nombre(v) === null) || !borne(d.series, 1, 6) || !borne(d.repsMin, 1, 30) || !borne(d.repsMax, 1, 30) || d.repsMin > d.repsMax || !borne(d.repos, 15, 300)) L.push(`${n} : vérifie les séries (1 à 6), les répétitions (1 à 30, le minimum avant le maximum) et le repos (15 à 300 secondes).`);
    }
  }
  return [...new Set(L)];
}
/* Ne garde que les réglages remplis, pour des exercices encore au programme. */
function rangerDoses(q) {
  const ids = new Set(Object.values(q.seances).flat()), D2 = {};
  for (const [id, o] of Object.entries(q.doses || {})) { const v = Object.fromEntries(Object.entries(o || {}).map(([c, x]) => [c, nombre(x)]).filter(([c, x]) => x !== null && ['series', 'repsMin', 'repsMax', 'repos'].includes(c))); if (ids.has(id) && Object.keys(v).length) D2[id] = v; }
  if (Object.keys(D2).length) q.doses = D2; else delete q.doses;
}
const resumeDose = (p, id) => { const d = dose(p, id); return `${d.series ?? '?'} × ${d.repsMin === d.repsMax ? d.repsMax ?? '?' : `${d.repsMin ?? '?'}-${d.repsMax ?? '?'}`}, repos ${d.repos ? dureeRepos(d.repos) : '?'}`; };
function mettreEnPlace(p) {
  for (const q of Object.values(p.profils)) { for (const c of ['series', 'repsMin', 'repsMax', 'repos']) if (q[c] !== undefined) q[c] = nombre(q[c]) ?? undefined; q.echauffement ||= ''; q.cardio ||= ''; rangerDoses(q); }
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
const vueCoach = () => API ? !!C.code && C.role === 'coach' : !!C.coach && !D.moi; // ce téléphone est celui du coach
const acces = () => API ? !!C.code : !!C.coach;
function modifier(f) { if (!C.brouillon) { C.brouillon = copie(P); C.base = JSON.stringify(P); } f(C.brouillon); garderCoach(); const b = $('#publier'); if (b) b.hidden = false; }
const barrePublier = () => `<div id="publier" class="publier" ${C.brouillon ? '' : 'hidden'}><button class="btn nu" data-a="annulerBrouillon">Annuler</button><button class="btn" data-a="publier">Publier</button></div>`;
const champ = (chemin, nom, v, o = {}) => { const id = 'c-' + chemin.replace(/\W/g, '-'); return `<div class="champs"><label for="${id}">${esc(nom)}</label>${o.long ? `<textarea id="${id}" data-b="${chemin}" maxlength="${o.max || 1500}">${esc(v)}</textarea>` : `<input class="champ" id="${id}" data-b="${chemin}" value="${esc(v)}" ${o.num ? 'inputmode="numeric" maxlength="3" data-num="1"' : `maxlength="${o.max || 200}"`} ${o.url ? 'inputmode="url" autocapitalize="off"' : ''} placeholder="${esc(o.ex)}" autocomplete="off">`}</div>`; };
const seancesDe = k => (recues || []).filter(s => s.qui === k && s.sets).sort((a, b) => a.date < b.date ? 1 : -1);
const attente = () => erreurCoach ? `<section class="carte"><p>${esc(erreurCoach)}</p><button class="btn clair" data-a="actualiser">Réessayer</button></section>` : '<section class="carte"><p class="gris">Chargement des séances…</p></section>';

Object.assign(ecrans, {
  coach() {
    if (!API && !C.coach) return ecrans.choix();
    if (API && !C.code) return haut('Espace coach', { retour: 'accueil' }) + '<div class="corps"><section class="carte"><h2>Réservé à Thomas</h2><label class="gris" for="codecoach">Code coach</label><input class="champ code" id="codecoach" type="password" autocomplete="off" autocapitalize="characters" maxlength="12"><button class="btn" data-a="entrerCoach">Entrer</button></section></div>';
    return haut('Espace coach', { logo: 1, droite: API ? '<button class="btn court clair" data-a="actualiser">Actualiser</button>' : '' }) + `<div class="corps avecbarre">${API && !recues ? attente() : ''}${Object.entries(B().profils).map(([k, p]) => { const L = seancesDe(k), d = L[0]; return `<section class="carte"><h2>${esc(p.nom)}</h2><p class="gris">${p.actif ? 'Séances ouvertes' : 'Séances fermées'}${recues ? `. ${d ? `${pluriel(L.length, 'séance')} reçue${L.length > 1 ? 's' : ''}, la dernière ${jour(d.date).toLowerCase()}` : 'Aucune séance reçue'}` : ''}</p>${API ? `<button class="btn" data-a="aller" data-vers="suivi-${k}">Voir ses séances</button>` : ''}<button class="btn ${API ? 'clair' : ''}" data-a="aller" data-vers="reglerprofil-${k}">Modifier son programme</button>${C.coach ? `<button class="btn clair" data-a="voirComme" data-k="${k}">Voir l’appli comme elle</button>` : ''}</section>`; }).join('')}<section class="carte"><h2>Exercices et vidéos</h2><p class="gris">Consignes, liens YouTube et nouveaux exercices.</p><button class="btn clair" data-a="aller" data-vers="reglerexos">Modifier les exercices</button></section>${API ? '' : `<section class="carte"><h2>Publication</h2><p class="gris">${relire(CLE_GITHUB) ? 'Publication directe activée : tes changements arrivent sur leurs téléphones en quelques minutes.' : 'Active la publication directe une seule fois, et tes changements partiront d’ici.'}</p><button class="btn clair" data-a="aller" data-vers="github">${relire(CLE_GITHUB) ? 'Gérer l’accès' : 'Activer la publication directe'}</button></section>${installer()}`}</div>${barrePublier()}`;
  },
  suivi(k) {
    const p = B().profils[k]; if (!p || !acces()) return ecrans.coach();
    if (!API) return ecrans.coach();
    const L = seancesDe(k), ev = {};
    for (const s of [...L].reverse()) for (const [id, t] of Object.entries(s.sets)) (ev[id] ??= []).push(Math.max(...t.map(q => q.kg)));
    const lignes = Object.entries(ev).filter(([, t]) => t.length > 1);
    return haut('Séances de ' + p.nom, { retour: 'coach' }) + `<div class="corps">${!recues ? attente() : !L.length ? '<section class="carte"><h2>Aucune séance reçue</h2><p class="gris">Ses séances apparaîtront ici quand elle aura activé le partage avec son code et enregistré une séance.</p></section>' : `${lignes.length ? `<section class="carte"><h2>Évolution des charges</h2>${lignes.map(([id, t]) => `<p><b>${esc(exo(id).nom)}</b><br>${fr(t[0])} kg au début, ${fr(t.at(-1))} kg la dernière fois</p>`).join('')}</section>` : ''}${L.map(s => `<section class="carte"><h2>${jour(s.date)}</h2><p class="gris">Séance ${esc(s.seance)}${s.ressenti ? ', ' + esc(s.ressenti.toLowerCase()) : ''}${s.cardio ? ', cardio fait' : ', cardio non fait'}</p>${s.note ? `<p class="conseil">${esc(s.note)}</p>` : ''}${Object.entries(s.sets).map(([id, t]) => `<p><b>${esc(exo(id).nom)}</b><br>${resume(t)}${s.senti?.[id] ? `<br><span class="gris">Muscle senti : ${esc(s.senti[id].toLowerCase())}</span>` : ''}</p>`).join('')}</section>`).join('')}`}</div>`;
  },
  reglerprofil(k) {
    const p = B().profils[k]; if (!p || !acces()) return ecrans.coach();
    const b = `profils.${k}.`;
    return haut('Programme de ' + p.nom, { retour: 'coach' }) + `<div class="corps avecbarre"><section class="carte"><h2>Ton mot</h2>${champ(b + 'mot.titre', 'Titre', p.mot.titre)}${champ(b + 'mot.texte', 'Message', p.mot.texte, { long: 1 })}</section><section class="carte"><h2>${p.actif ? 'Séances ouvertes' : 'Séances fermées'}</h2><p class="gris">${p.actif ? 'Elle peut commencer ses séances.' : 'Elle voit les fiches, mais ne peut pas commencer de séance.'}</p><button class="btn clair" data-a="ouvrir" data-k="${k}">${p.actif ? 'Fermer ses séances' : 'Ouvrir ses séances'}</button></section>${p.actif ? `<section class="carte"><h2>Objectifs de base</h2><p class="gris">Valables pour tous les exercices. Pour en régler un à part, touche son nom dans la séance.</p><div class="deux">${champ(b + 'series', 'Séries', p.series, { num: 1 })}${champ(b + 'repos', 'Repos (secondes)', p.repos, { num: 1 })}${champ(b + 'repsMin', 'Répétitions, minimum', p.repsMin, { num: 1 })}${champ(b + 'repsMax', 'Répétitions, maximum', p.repsMax, { num: 1 })}</div>${champ(b + 'echauffement', 'Échauffement', p.echauffement)}${champ(b + 'cardio', 'Fin de séance', p.cardio)}</section>` : ''}${Object.entries(p.seances).map(([l, L]) => `<section class="carte"><h2>Séance ${l}</h2><div class="ordre" data-k="${k}" data-l="${l}">${L.map((id, i) => `<div><button class="poignee" data-n="${i}" aria-label="Déplacer ${esc(B().exercices[id]?.nom)}, position ${i + 1} sur ${L.length}. Flèches haut et bas au clavier.">${ico('M5 8h14M5 12h14M5 16h14')}</button>${p.actif ? `<button class="dose" data-a="doser" data-k="${k}" data-id="${id}"><b>${esc(B().exercices[id]?.nom)}</b><span class="${Object.keys(p.doses?.[id] || {}).length ? 'perso' : ''}">${resumeDose(p, id)}</span></button>` : `<span>${esc(B().exercices[id]?.nom)}</span>`}<button class="rond" data-a="remplacer" data-k="${k}" data-l="${l}" data-n="${i}" aria-label="Remplacer ${esc(B().exercices[id]?.nom)}">${ico('M4 8h15l-4-4M20 16H5l4 4')}</button><button class="rond rouge" data-a="retirer" data-k="${k}" data-l="${l}" data-n="${i}" aria-label="Retirer ${esc(B().exercices[id]?.nom)}">${ico('M6 6l12 12M18 6L6 18')}</button></div>`).join('')}</div><button class="btn clair" data-a="ajouter" data-k="${k}" data-l="${l}">Ajouter un exercice</button></section>`).join('')}</div>${barrePublier()}`;
  },
  reglerexos() {
    if (!acces()) return ecrans.coach();
    return haut('Exercices', { retour: 'coach' }) + `<div class="corps avecbarre"><section class="carte liste">${Object.entries(B().exercices).map(([id, x]) => `<button data-a="aller" data-vers="reglerexo-${id}">${vignette(id)}<span class="nomexo"><b>${esc(x.nom || 'Sans nom')}</b><span>${lienVideo(x) ? 'Vidéo ajoutée' : 'Sans vidéo'}</span></span>${ico(I.suite)}</button>`).join('')}</section><button class="btn clair" data-a="nouvelExo">Créer un exercice</button><h2 class="bib">Bibliothèque</h2><p class="gris">Touche un exercice pour voir sa fiche. Pour l’utiliser, ouvre le programme de Christine ou de Fanny, puis « Ajouter » ou le bouton de remplacement.</p>${chercheur()}${groupesExo(id => !B().exercices[id], 'fiche')}</div>${barrePublier()}`;
  },
  reglerexo(id) {
    const x = B().exercices[id]; if (!x || !acces()) return ecrans.coach();
    const b = `exercices.${id}.`;
    return haut(x.nom || 'Nouvel exercice', { retour: 'reglerexos' }) + `<div class="corps avecbarre"><section class="carte">${champ(b + 'nom', 'Nom', x.nom, { max: 60 })}${champ(b + 'zone', 'Muscles', x.zone, { max: 60 })}${champ(b + 'video', 'Lien YouTube', x.video || videos[x.nom], { url: 1, ex: 'https://youtu.be/…' })}</section><section class="carte">${champ(b + 'ressentir', 'À ressentir', x.ressentir, { long: 1, max: 400 })}${champ(b + 'reglage', 'Réglage', x.reglage, { long: 1, max: 400 })}${champ(b + 'mouvement', 'Mouvement', x.mouvement, { long: 1, max: 400 })}${champ(b + 'eviter', 'À éviter', x.eviter, { long: 1, max: 400 })}</section></div>${barrePublier()}`;
  },
  github() {
    if (!acces()) return ecrans.coach();
    const ok = !!relire(CLE_GITHUB);
    return haut('Publication directe', { retour: 'coach' }) + `<div class="corps"><section class="carte"><h2>${ok ? 'Activée sur cet appareil' : 'À faire une seule fois'}</h2>${ok ? '<p>Quand tu touches Publier, le programme est mis à jour dans ton dépôt GitHub.</p><button class="btn danger" data-a="retirerGithub">Retirer l’accès de cet appareil</button>' : '<ol class="etapes"><li>Ouvre la page GitHub ci-dessous, connecté à ton compte.</li><li>Donne un nom, par exemple « appli muscu », et une date d’expiration.</li><li>Repository access : « Only select repositories », puis app-muscu.</li><li>Permissions : ajoute « Contents », puis règle-le sur « Read and write ».</li><li>Touche « Generate token », copie-le et colle-le ici.</li></ol><a class="btn clair" href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Ouvrir la page GitHub</a><label class="gris" for="jeton">Ton token</label><input class="champ" id="jeton" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…"><button class="btn" data-a="garderGithub">Activer</button>'}</section><section class="carte"><h3>À savoir</h3><p class="gris">Le token reste sur cet appareil et permet de modifier ce dépôt. Ne le colle nulle part ailleurs, même pas dans une conversation. Tu peux le supprimer à tout moment sur GitHub.</p></section></div>`;
  }
});

/* ---------- choix d'un exercice ---------- */
const GROUPES = ['Fessiers', 'Quadriceps', 'Ischios', 'Adducteurs', 'Mollets', 'Dos', 'Lombaires', 'Pectoraux', 'Épaules', 'Biceps', 'Triceps', 'Abdos', 'Autres'];
let choix = null;
const chercheur = () => `<label class="recherche">${ico(I.cherche)}<input id="recherche" type="search" placeholder="Exercice ou muscle" aria-label="Chercher un exercice ou un muscle" autocomplete="off" enterkeyhint="search"></label>`;
function groupesExo(garde, action, premier) {
  const T = Object.entries({ ...BIBLIO, ...B().exercices }).filter(([id, x]) => x.type !== 'cardio' && garde(id)), de = x => GROUPES.includes(x.groupe) ? x.groupe : 'Autres';
  return [...GROUPES].sort((a, b) => (b === premier) - (a === premier)).map(g => { const L = T.filter(([, x]) => de(x) === g); return L.length ? `<div class="groupe"><p class="sec">${g}</p><section class="carte liste">${L.map(([id, x]) => `<button data-a="${action}" data-id="${id}" data-cherche="${esc(sansAccent(`${x.nom} ${x.zone} ${g}`))}">${vignette(id).replace('<img ', '<img loading="lazy" ')}<span class="nomexo"><b>${esc(x.nom || 'Sans nom')}</b><span>${esc(x.zone)}</span></span>${ico(action === 'fiche' ? I.suite : 'M12 5v14M5 12h14')}</button>`).join('')}</section></div>` : ''; }).join('') + '<p id="rien" class="gris" hidden>Aucun exercice ne correspond.</p>';
}
function choisirExo(titre, k, l, n) {
  const deja = B().profils[k].seances[l]; choix = { k, l, n };
  ouvrirFeuille('choix', titre, chercheur() + groupesExo(id => !deja.includes(id), 'prendreExo', B().exercices[deja[n]]?.groupe));
}

/* ---------- publication ---------- */
const enBase64 = t => { let s = ''; for (const o of new TextEncoder().encode(t)) s += String.fromCharCode(o); return btoa(s); };
const deBase64 = t => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g, '')), x => x.charCodeAt(0)));
async function appelGithub(o = {}) {
  const a = new AbortController(), t = setTimeout(() => a.abort(), 20000);
  try {
    const r = await fetch(DEPOT + (o.method ? '' : '?ref=main'), { ...o, signal: a.signal, cache: 'no-store', headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + relire(CLE_GITHUB) } });
    if (!r.ok) throw new Error('github' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}
async function publierGithub(p, forcer) {
  const f = await appelGithub();
  if (!forcer) { let enLigne = null; try { enLigne = JSON.stringify(JSON.parse(deBase64(f.content))); } catch (e) { /* fichier illisible : on demande */ } if (enLigne !== C.base) throw new Error('change'); }
  await appelGithub({ method: 'PUT', body: JSON.stringify({ message: 'Programme mis à jour depuis l’espace coach', content: enBase64(JSON.stringify(p, null, 2) + '\n'), sha: f.sha, branch: 'main' }) });
}
const raisonGithub = e => e.message === 'github401' ? 'GitHub refuse ce token. Il a peut-être expiré : retire l’accès, puis crées-en un nouveau.' : ['github403', 'github404'].includes(e.message) ? 'Ce token n’a pas le droit de modifier app-muscu. Vérifie « Contents : Read and write ».' : e.message === 'github409' ? 'Une autre modification est en cours. Réessaie dans un instant.' : 'Pas de réponse de GitHub. Vérifie ta connexion, puis réessaie.';
async function copierProgramme(p) {
  const t = 'Mets ce programme en ligne dans app-muscu (programme.json) :\n' + JSON.stringify(p);
  try { await navigator.clipboard.writeText(t); dire('Copié. Colle-le dans ta conversation avec Claude.'); }
  catch (e) { envoyer(t); }
}

async function actualiser() {
  if (!C.code || occupe) return;
  occupe = true; erreurCoach = '';
  try { recues = (await api({ action: 'lire', code: C.code })).seances; await chargerProgramme(C.code); }
  catch (e) { erreurCoach = raison(e); if (e.message === 'code') { C.code = null; recues = null; garderCoach(); } dire(erreurCoach); }
  finally { occupe = false; }
  if (['coach', 'suivi'].includes(route()[0])) afficher(true);
}
async function mettreEnLigne(p, forcer) {
  if (occupe) return;
  occupe = true; dire('Publication…');
  try {
    if (API) await api({ action: 'publier', code: C.code, programme: p }); else await publierGithub(p, forcer);
    P = p; if (API) stocker(CLE_PROG, p);
    C.brouillon = C.base = null; garderCoach(); afficher(true);
    dire(API ? 'Publié. Elles le verront à la prochaine ouverture avec du réseau.' : 'Publié. En ligne dans quelques minutes.');
  } catch (e) {
    if (e.message === 'change') demander('Le programme en ligne a changé', 'Il a été modifié ailleurs depuis le début de tes changements. Publier le remplacera par ta version.', [{ nom: 'Garder mes changements pour plus tard' }, { nom: 'Remplacer', style: 'danger', faire: () => mettreEnLigne(p, true) }]);
    else if (API) dire(raison(e)); else demander('Pas encore publié', raisonGithub(e) + ' Tes changements sont gardés sur cet appareil.', [{ nom: 'D’accord' }]);
  } finally { occupe = false; }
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
    if (ok) { C.code = code; C.role = 'coach'; garderCoach(); afficher(); actualiser(); }
  },
  sortirCoach: () => demander('Quitter l’espace coach ?', C.brouillon ? 'Tes modifications non publiées seront perdues.' : API ? 'Il faudra saisir ton code pour y revenir.' : 'La publication directe sera aussi retirée de cet appareil.', [{ nom: 'Rester' }, { nom: 'Quitter', style: 'danger', faire: () => { C = { code: null, brouillon: null, base: null, coach: false }; recues = null; stocker(CLE_COACH, null); stocker(CLE_GITHUB, null); if (!API) { D.moi = null; garder(); } location.replace('#accueil'); afficher(); } }]),
  actualiser: () => { dire('Actualisation…'); actualiser(); },
  annulerBrouillon: () => demander('Annuler tes modifications ?', 'Le programme publié ne change pas.', [{ nom: 'Continuer à modifier' }, { nom: 'Annuler les modifications', style: 'danger', faire: () => { C.brouillon = C.base = null; garderCoach(); if (route()[0] === 'reglerexo' && !P.exercices[route()[1]]) location.replace('#reglerexos'); else afficher(true); } }]),
  publier: async () => {
    if (!C.brouillon || occupe) return;
    const p = mettreEnPlace(copie(C.brouillon)), L = defauts(p);
    if (L.length) return demander('À corriger avant de publier', L.join(' '), [{ nom: 'D’accord' }]);
    p.version = (nombre(P.version) || 0) + 1;
    if (!API && !relire(CLE_GITHUB)) return demander('Comment publier ?', 'Active la publication directe une fois pour toutes, ou copie tes changements et colle-les dans ta conversation avec Claude.', [{ nom: 'Activer la publication directe', faire: () => aller('github') }, { nom: 'Copier pour Claude', style: 'clair', faire: () => copierProgramme(p) }, { nom: 'Plus tard', style: 'nu' }]);
    mettreEnLigne(p);
  },
  entreeCoach: () => { if (API) { if (C.code) C.role = 'coach'; } else { C.coach = true; D.moi = null; garder(); } garderCoach(); location.replace('#coach'); afficher(); if (API && C.code && !recues) actualiser(); },
  voirComme: b => {
    const k = b.dataset.k, go = () => { D.moi = k; D.encours = null; garder(); aller('accueil'); afficher(); };
    if (D.encours && D.encours.qui !== k) demander('Une séance d’essai est en cours', 'Elle sera effacée si tu changes de personne.', [{ nom: 'La garder' }, { nom: 'L’effacer et continuer', style: 'danger', faire: go }]);
    else { D.moi = k; garder(); aller('accueil'); afficher(); }
  },
  garderGithub: () => {
    const v = $('#jeton').value.trim();
    if (!/^(github_pat_|ghp_)\w{20,}$/.test(v)) return dire('Ce n’est pas un token GitHub. Il commence par github_pat_.');
    stocker(CLE_GITHUB, v); afficher(true); dire('Publication directe activée.');
  },
  retirerGithub: () => { stocker(CLE_GITHUB, null); afficher(true); dire('Accès retiré. Pense à supprimer aussi le token sur GitHub.'); },
  ouvrir: b => {
    const k = b.dataset.k, p = B().profils[k];
    if (p.actif) { modifier(q => { q.profils[k].actif = false; }); return afficher(true); }
    demander('Ouvrir ses séances ?', 'Confirme qu’elle a un avis médical favorable pour s’entraîner, puis règle ses objectifs en suivant les limites données.', [{ nom: 'Je confirme, ouvrir', faire: () => { modifier(q => { q.profils[k].actif = true; }); afficher(true); } }, { nom: 'Pas encore', style: 'nu' }]);
  },
  doser: b => {
    const { k, id } = b.dataset, p = B().profils[k], o = p.doses?.[id] || {};
    const c = (cle, nom) => `<div class="champs"><label for="d-${cle}">${nom}</label><input class="champ" id="d-${cle}" data-d="${cle}" data-k="${k}" data-id="${id}" value="${esc(o[cle])}" placeholder="${esc(p[cle])}" inputmode="numeric" maxlength="3" autocomplete="off"></div>`;
    ouvrirFeuille('dose', B().exercices[id].nom, `<div class="deux">${c('series', 'Séries')}${c('repos', 'Repos (secondes)')}${c('repsMin', 'Répétitions, minimum')}${c('repsMax', 'Répétitions, maximum')}</div><p class="gris">Une case vide garde l’objectif de base, affiché en gris.</p><button class="btn" data-a="fermerDose">Valider</button><button class="btn nu" data-a="viderDose" data-k="${k}" data-id="${id}">Revenir aux objectifs de base</button>`);
  },
  fermerDose: () => fermerFeuille(),
  viderDose: b => { modifier(q => { const d = q.profils[b.dataset.k].doses; if (d) delete d[b.dataset.id]; }); fermerFeuille(); },
  retirer: b => { const { k, l, n } = b.dataset; modifier(q => { q.profils[k].seances[l].splice(+n, 1); }); afficher(true); },
  ajouter: b => { const { k, l } = b.dataset; choisirExo('Ajouter à la séance ' + l, k, l, null); },
  remplacer: b => { const { k, l, n } = b.dataset; choisirExo('Remplacer ' + (B().exercices[B().profils[k].seances[l][+n]]?.nom || 'l’exercice'), k, l, +n); },
  prendreExo: b => {
    const { k, l, n } = choix || {}, id = b.dataset.id; if (!k) return; choix = null;
    fermerFeuille(() => {
      modifier(q => { q.exercices[id] ??= copie(BIBLIO[id]); const L = q.profils[k].seances[l]; if (L.includes(id)) return; n === null ? L.push(id) : L.splice(n, 1, id); });
      afficher(true); dire(n === null ? 'Exercice ajouté. Pense à publier.' : 'Exercice remplacé. Pense à publier.');
    });
  },
  nouvelExo: () => { const id = 'ex' + Date.now().toString(36); modifier(q => { q.exercices[id] = { nom: '', zone: '', ressentir: '', reglage: '', mouvement: '', eviter: '' }; }); aller('reglerexo-' + id); }
});
document.addEventListener('input', e => {
  const d = e.target.dataset;
  if (d.d) { modifier(q => { const T = (q.profils[d.k].doses ??= {}), o = (T[d.id] ??= {}); if (e.target.value.trim()) o[d.d] = e.target.value.trim(); else delete o[d.d]; if (!Object.keys(o).length) delete T[d.id]; }); return; }
  const c = d.b; if (!c) return;
  modifier(q => { const t = c.split('.'), f = t.pop(); t.reduce((o, x) => o[x], q)[f] = e.target.dataset.num ? (nombre(e.target.value) ?? '') : e.target.value.trim(); });
});

/* ---------- déplacer un exercice en le glissant ---------- */
feuille.addEventListener('close', () => { if (route()[0] === 'reglerprofil') afficher(true); });
function deplacer(zone, de, vers) {
  const { k, l } = zone.dataset; if (de === vers) return;
  modifier(q => { const L = q.profils[k].seances[l]; L.splice(vers, 0, ...L.splice(de, 1)); }); afficher(true);
}
let glisse = null;
document.addEventListener('pointerdown', e => {
  const p = e.target.closest('.poignee'); if (!p || !e.isPrimary || glisse) return;
  const zone = p.closest('.ordre'), rangs = [...zone.children]; e.preventDefault();
  glisse = { p, zone, rangs, de: +p.dataset.n, vers: +p.dataset.n, y: e.clientY, h: rangs[0].offsetHeight };
  p.setPointerCapture(e.pointerId); rangs[glisse.de].classList.add('leve'); zone.classList.add('glisse');
});
document.addEventListener('pointermove', e => {
  if (!glisse || !e.isPrimary) return;
  const { rangs, de, y, h } = glisse, max = rangs.length - 1, d = Math.max(-de * h - 12, Math.min((max - de) * h + 12, e.clientY - y));
  const v = Math.max(0, Math.min(max, de + Math.round(d / h)));
  rangs[de].style.transform = `translateY(${d}px)`;
  if (v !== glisse.vers) vibrer(6);
  glisse.vers = v;
  rangs.forEach((r, i) => { if (i !== de) r.style.transform = i > de && i <= v ? `translateY(${-h}px)` : i < de && i >= v ? `translateY(${h}px)` : ''; });
});
const poser = e => { if (!glisse || !e.isPrimary) return; const g = glisse; glisse = null; g.zone.classList.remove('glisse'); g.rangs.forEach(r => { r.style.transform = ''; r.classList.remove('leve'); }); if (e.type === 'pointerup') deplacer(g.zone, g.de, g.vers); };
document.addEventListener('pointerup', poser); document.addEventListener('pointercancel', poser);
document.addEventListener('keydown', e => {
  const p = e.target.closest?.('.poignee'), s = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!p || !s) return;
  e.preventDefault(); const zone = p.closest('.ordre'), de = +p.dataset.n, v = de + s, { k, l } = zone.dataset;
  if (v < 0 || v >= zone.children.length) return;
  deplacer(zone, de, v); $(`.ordre[data-k="${k}"][data-l="${l}"] .poignee[data-n="${v}"]`)?.focus();
});

/* ---------- démarrage ---------- */
(async () => {
  lire();
  D.aSupprimer ??= []; const k = relire(CLE_COACH); if (k && typeof k === 'object') C = { code: k.code || null, brouillon: k.brouillon || null, base: k.base || null, coach: k.coach === true, role: k.role ?? (k.code && !D.moi ? 'coach' : null) };
  const charger = async f => { const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw 0; return r.json(); };
  try { P = await charger('programme.json'); }
  catch (e) { vue.innerHTML = '<div class="corps"><section class="carte"><h2>Le programme ne se charge pas</h2><p>Vérifie ta connexion, puis réessaie.</p><button class="btn" onclick="location.reload()">Réessayer</button></section></div>'; return; }
  try { BIBLIO = await charger('bibliotheque.json'); } catch (e) { /* le programme fonctionne sans elle */ }
  try { videos = await charger('videos.json'); } catch (e) { /* les consignes restent lisibles sans vidéo */ }
  try { const u = (await charger('config.json')).api; if (/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u)) API = u; } catch (e) { /* appli locale */ }
  const publie = API ? relire(CLE_PROG) : null;
  if (publie && !defauts(publie).length) P = mettreEnPlace(publie);
  if (C.brouillon && !(C.brouillon.profils && C.brouillon.exercices)) C.brouillon = null;
  if (API) C.coach = false;
  if (D.encours && !(P.profils[D.encours.qui] && D.encours.qui === D.moi)) D.encours = null;
  afficher(); synchroniser(); if (API && C.code) actualiser();
  navigator.storage?.persist?.().catch(() => {});
  // Les dessins ajoutés depuis la bibliothèque sont chargés d'avance, pour la salle sans réseau.
  if (D.moi && P.profils[D.moi]) for (const id of Object.values(P.profils[D.moi].seances).flat()) if (!DESSINS.includes(id) && aDessin(id)) for (const n of [1, 2]) new Image().src = `dessins/${id}-${n}.webp`;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
