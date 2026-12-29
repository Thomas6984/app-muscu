/**
 * Suivi muscu : reçoit les séances et garde le programme, dans TON Google Drive.
 * 1. Choisis la fonction « installer » en haut, puis Exécuter.
 * 2. Déployer > Nouveau déploiement > Application Web. Exécuter en tant que : Moi. Accès : Tout le monde.
 * Les codes secrets sont créés ici et écrits dans l'onglet « Codes » de la feuille « Suivi muscu ».
 */
const PERSONNES = ['christine', 'fanny'];
const TITRES = ['Identifiant', 'Personne', 'Date', 'Séance', 'Détail', 'Cardio', 'Ressenti', 'Mot', 'Données'];

function installer() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('FEUILLE'), ss;
  if (id) ss = SpreadsheetApp.openById(id);
  else {
    ss = SpreadsheetApp.create('Suivi muscu');
    ss.getSheets()[0].setName('Séances').appendRow(TITRES);
    ss.insertSheet('Codes');
    ss.insertSheet('Programme');
    props.setProperty('FEUILLE', ss.getId());
  }
  if (!props.getProperty('CODES')) nouveauxCodes();
  Logger.log('Tout est prêt. Tes codes sont dans l’onglet « Codes » : ' + ss.getUrl());
}

/** À lancer seulement si un code a fuité : les anciens codes cessent de fonctionner. */
function nouveauxCodes() {
  const props = PropertiesService.getScriptProperties(), codes = {};
  PERSONNES.concat('coach').forEach(function (p) { codes[p] = tirerCode(); });
  props.setProperty('CODES', JSON.stringify(codes));
  const f = SpreadsheetApp.openById(props.getProperty('FEUILLE')).getSheetByName('Codes');
  f.clear();
  f.appendRow(['Personne', 'Code']);
  Object.keys(codes).forEach(function (p) { f.appendRow([p, "'" + codes[p].slice(0, 4) + '-' + codes[p].slice(4)]); });
}

function tirerCode() {
  const lettres = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', hex = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  let c = '';
  // Les positions 12 et 16 d'un identifiant sont fixes : on les évite.
  [0, 2, 4, 6, 8, 18, 20, 22].forEach(function (i) { c += lettres[parseInt(hex.substr(i, 2), 16) % lettres.length]; });
  return c;
}

function doGet() { return repondre({ ok: true }); }

function doPost(e) {
  try {
    const q = JSON.parse(e.postData.contents);
    const qui = reconnaitre(q.code);
    if (!qui) { Utilities.sleep(800); return repondre({ erreur: 'code' }); }
    const coach = qui === 'coach';
    if (q.action === 'entrer') return repondre({ qui: qui });
    if (q.action === 'programme') return repondre({ programme: lireProgramme() });
    if (q.action === 'lire') return repondre({ seances: lireSeances(coach ? null : qui) });
    if (q.action === 'publier' && coach) return repondre(publier(q.programme));
    if (q.action === 'envoyer' && !coach) return repondre(avecVerrou(function () { return enregistrer(qui, q.seances); }));
    if (q.action === 'supprimer' && !coach) return repondre(avecVerrou(function () { return supprimer(qui, q.ids); }));
    return repondre({ erreur: 'refusé' });
  } catch (err) {
    console.error(err);
    return repondre({ erreur: 'serveur' });
  }
}

function repondre(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function feuille(nom) { return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('FEUILLE')).getSheetByName(nom); }

function reconnaitre(code) {
  const c = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const codes = JSON.parse(PropertiesService.getScriptProperties().getProperty('CODES') || '{}');
  return c.length === 8 ? Object.keys(codes).filter(function (p) { return codes[p] === c; })[0] || null : null;
}

function avecVerrou(f) {
  const v = LockService.getScriptLock();
  v.waitLock(15000);
  try { const r = f(); SpreadsheetApp.flush(); return r; } finally { v.releaseLock(); }
}

function lireSeances(qui) {
  const f = feuille('Séances'), n = f.getLastRow() - 1;
  if (n < 1) return [];
  return f.getRange(2, 1, n, TITRES.length).getValues()
    .filter(function (l) { return l[0] && (!qui || l[1] === qui); })
    .map(function (l) { try { return JSON.parse(l[8]); } catch (err) { return null; } })
    .filter(Boolean);
}

function enregistrer(qui, seances) {
  if (!Array.isArray(seances) || seances.length > 20) return { erreur: 'refusé' };
  const f = feuille('Séances'), n = f.getLastRow() - 1;
  const ids = n > 0 ? f.getRange(2, 1, n, 2).getValues() : [], faits = [];
  seances.forEach(function (brut) {
    const s = propre(qui, brut);
    if (!s) return;
    const ligne = [s.id, qui, new Date(s.date), s.seance, detail(brut.noms, s), s.cardio ? 'oui' : 'non', s.ressenti, texte(s.note), JSON.stringify(s)];
    let i = -1;
    ids.forEach(function (l, k) { if (l[0] === s.id) i = k; });
    if (i >= 0 && ids[i][1] !== qui) return;
    if (i >= 0) f.getRange(i + 2, 1, 1, ligne.length).setValues([ligne]);
    else { f.appendRow(ligne); ids.push([s.id, qui]); }
    faits.push(s.id);
  });
  return { recus: faits };
}

function supprimer(qui, liste) {
  if (!Array.isArray(liste)) return { erreur: 'refusé' };
  const f = feuille('Séances');
  for (let i = f.getLastRow(); i >= 2; i--) {
    const l = f.getRange(i, 1, 1, 2).getValues()[0];
    if (l[1] === qui && liste.indexOf(l[0]) >= 0) f.deleteRow(i);
  }
  return { ok: true };
}

/** Ne garde que ce qui est attendu, avec des limites. */
function propre(qui, s) {
  if (!s || !/^s\d{10,16}$/.test(s.id) || isNaN(new Date(s.date)) || !s.sets || typeof s.sets !== 'object') return null;
  const sets = {}, senti = {};
  Object.keys(s.sets).slice(0, 20).forEach(function (x) {
    if (!/^[a-z0-9-]{1,40}$/.test(x) || !Array.isArray(s.sets[x])) return;
    const t = s.sets[x].slice(0, 10).map(function (q) { return { kg: Number(q.kg), reps: Number(q.reps) }; })
      .filter(function (q) { return q.kg >= 0 && q.kg <= 999 && q.reps > 0 && q.reps <= 100; });
    if (t.length) sets[x] = t;
    const v = s.senti && s.senti[x];
    if (['Oui', 'Un peu', 'Non'].indexOf(v) >= 0) senti[x] = v;
  });
  return { id: s.id, qui: qui, seance: String(s.seance).slice(0, 10), date: new Date(s.date).toISOString(), sets: sets, senti: senti, cardio: !!s.cardio, ressenti: ['Facile', 'Bien', 'Dur'].indexOf(s.ressenti) >= 0 ? s.ressenti : '', note: String(s.note || '').slice(0, 1500) };
}
function texte(t) { return /^[=+\-@\t\r]/.test(t) ? "'" + t : t; }
function detail(noms, s) {
  return texte(Object.keys(s.sets).map(function (x) {
    const nom = noms && typeof noms[x] === 'string' ? noms[x].slice(0, 60) : x;
    return nom + ' : ' + s.sets[x].map(function (q) { return String(q.kg).replace('.', ',') + ' kg × ' + q.reps; }).join(', ');
  }).join('\n'));
}

function lireProgramme() {
  const v = feuille('Programme').getRange('A1').getValue();
  try { return v ? JSON.parse(v) : null; } catch (err) { return null; }
}
function publier(p) {
  const t = JSON.stringify(p || null);
  if (!p || !p.profils || !p.exercices || t.length > 45000) return { erreur: 'refusé' };
  feuille('Programme').getRange('A1').setValue(t);
  return { ok: true };
}
