# Mes révisions · Sciences biomédicales (UNIGE)

Site de révision statique, hébergé sur GitHub Pages. Aucun outil à installer : ce sont des fichiers HTML, CSS et JS.

## Organisation

- `index.html` : accueil, la liste des matières et une recherche dans toutes les notions
- `matiere.html?m=<id>` : les chapitres d'une matière
- `chapitre.html?m=<id>&c=<id>` : un chapitre, avec 4 onglets
  - **Apprendre** : les notions, avec un mode mémoire qui cache les réponses
  - **Cartes** : cartes mémoire à retourner
  - **S'interroger** : QCM (une ou plusieurs réponses) et questions ouvertes
  - **Bilan** : maîtrise par thème
- `data/matieres.js` : la liste des matières et chapitres
- `data/<matiere>/<chapitre>.js` : le contenu d'un chapitre

La progression est gardée dans le navigateur (localStorage), sur chaque appareil séparément.

## Ajouter un chapitre

1. Créer `data/<matiere>/<chapitre>.js` sur le modèle d'un chapitre existant.
2. L'ajouter dans `data/matieres.js` avec son `nbQuestions`.

Format d'une question QCM : `{ id, t, q, choices: [...], answer: 0 }` (ou `answer: [0, 2]` si plusieurs bonnes réponses), `expl` pour l'explication.
Format d'une question ouverte : `{ id, t, q, pts: [...], model: "..." }`.

Dans les textes : `**gras**`, `*italique*`.

Compléments possibles dans un chapitre :
- `figures: [{ id, t, title, svg | img, labels, caption, credit, noQuiz }]` : schéma SVG (étiquettes `<text data-l="i">`) ou image (`labels: [{x, y, text}]` en %). Avec 4 étiquettes ou plus, des questions « que désigne le repère ? » sont créées automatiquement.
- `cases: [{ id, t, title, text, q, answer, pts }]` : cas cliniques, affichés dans Apprendre et ajoutés aux questions.
- `clin: { idNotion: "texte" }` : encadré « En clinique » sous une notion.

Les schémas et cas sont générés par les scripts du dossier `site-biomed-outils` (hors dépôt).

## Examen blanc et révisions

- `examen.html` : examen blanc configurable (poids par chapitre, types, sélection, chrono, correction à la fin, préréglages).
- `examen.html?due=1` : questions à réviser aujourd'hui (répétition espacée : 0, 1, 3, 7, 16, 35 jours).

## Sur téléphone

Ouvrir le site dans Safari ou Chrome, puis « Ajouter à l'écran d'accueil » : il s'ouvre ensuite comme une application.

## Ajouts (décembre 2026)

- `orders: [{id, t, title, steps, hint?, expl?}]` : exercice « remettre dans l'ordre » (les étapes sont écrites dans le bon ordre).
- `pairs: [{id, title, items: [[gauche, droite], ...]}]` : exercice « associer les paires » (une série « notion ↔ définition » est aussi générée automatiquement).
- `mnemo: {id_de_notion: texte}` : moyen mnémotechnique affiché sur la notion et au dos de la carte.
- Un cas clinique porte l'étiquette « pour aller plus loin » sauf s'il a `inCours: true`.
- `suivi.html` : objectif du jour, série, planning jusqu'aux dates d'examen, historique des examens blancs, 20 points faibles, favoris et notes, transfert de la progression (code ou fichier, fusion).
- `examen.html?due=1` (questions et cartes à revoir), `?weak=1` (20 points faibles), `?fav=1` (favoris en cartes).
- `sw.js` est généré par `build.mjs` : le site marche hors connexion après une première visite.
