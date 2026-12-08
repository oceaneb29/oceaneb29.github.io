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

1. Créer `data/<matiere>/<chapitre>.js` sur le modèle de `data/exemple/membrane.js`.
2. L'ajouter dans `data/matieres.js` avec son `nbQuestions`.

Format d'une question QCM : `{ id, t, q, choices: [...], answer: 0 }` (ou `answer: [0, 2]` si plusieurs bonnes réponses), `expl` pour l'explication.
Format d'une question ouverte : `{ id, t, q, pts: [...], model: "..." }`.

Dans les textes : `**gras**`, `*italique*`.

## Sur téléphone

Ouvrir le site dans Safari ou Chrome, puis « Ajouter à l'écran d'accueil » : il s'ouvre ensuite comme une application.
