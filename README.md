# Muscu

Carnet de musculation installable sur téléphone.

- `videos.json` : un lien YouTube par exercice, entre les guillemets. Sans lien, le bouton vidéo n'apparaît pas.
- `programme.json` : exercices, consignes, séances et mot affiché en haut de chaque espace.
- `config.json` : adresse du serveur de suivi (`serveur/Code.gs`, à installer dans Google Apps Script). Vide : l’appli marche sans partage.
- `sw.js` et `index.html` : à chaque mise à jour du code, augmenter `VERSION` et les trois `?v=` avec le même numéro.

Les notes restent sur chaque téléphone, sauf si la personne active le partage avec son code. Les codes ne sont jamais dans ce dépôt. Ce dépôt est public : n'y écrire aucune information personnelle ou de santé.

## Dessins

La presse inclinée (`incline-machine`) est un dessin fait pour l'appli. Les autres dessins du dossier `dessins/` viennent de RepDB : Exercise data by [RepDB (repdb.co)](https://repdb.co). Ils ont été redimensionnés et leur fond uniformisé. Leur licence permet de les utiliser dans l'appli avec cette mention, mais pas de les redistribuer comme collection.

## Bibliothèque

`bibliotheque.json` contient les exercices proposés dans l'espace coach. Un exercice n'apparaît chez une cliente que s'il est ajouté à une de ses séances, puis publié.
