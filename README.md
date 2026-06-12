# Figma Clone

Clone de Figma dans le navigateur : éditeur de design vectoriel avec canevas
infini, en JavaScript pur (aucune dépendance, aucun build).

## Lancer

```sh
cd ~/workspace/figma-clone
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

Ouvrir directement `index.html` fonctionne aussi (aucun module ES, pas de
restriction `file://`).

## Fonctionnalités

- **Canevas infini** : panoramique (molette, espace + glisser, outil Main),
  zoom centré sur le curseur (Ctrl + molette), ajustement au contenu.
- **Outils** : déplacement, frame, rectangle, ellipse, ligne, texte, main.
- **Sélection** : clic, Maj + clic, lasso, poignées de redimensionnement
  (Maj = proportions, Alt = depuis le centre), Alt + glisser pour dupliquer.
- **Frames** : conteneurs avec rognage, étiquette cliquable, reparentage
  automatique des objets déposés dessus.
- **Magnétisme** : guides rouges d'alignement sur les bords et centres des
  autres objets pendant le déplacement.
- **Panneau Calques** : arborescence, renommage (double-clic), visibilité,
  verrouillage, pages multiples.
- **Panneau Design** : position, dimensions, rotation, rayon d'angle,
  opacité, remplissage, contour, typographie, alignement.
- **Texte** : double-clic pour éditer en place, redimensionnement automatique.
- **Historique** : annuler/rétablir (100 niveaux), copier/coller/dupliquer.
- **Persistance** : sauvegarde automatique dans `localStorage`,
  import/export `.json`, export PNG (1x/2x/3x).

## Raccourcis

| Touche | Action | Touche | Action |
|---|---|---|---|
| V / H | Déplacer / Main | F | Frame |
| R / O / L / T | Rectangle / Ellipse / Ligne / Texte | Suppr | Supprimer |
| Ctrl Z / Ctrl ⇧ Z | Annuler / Rétablir | Ctrl D | Dupliquer |
| Ctrl C / X / V | Copier / Couper / Coller | Ctrl A | Tout sélectionner |
| Flèches (+ ⇧) | Décaler de 1 px (10 px) | Ctrl ] / [ | Avancer / Reculer |
| Ctrl + molette | Zoom | ⇧ 1 / ⇧ 2 / ⇧ 0 | Ajuster / Sélection / 100 % |

## Structure

```
index.html        Mise en page (barre d'outils, panneaux, canevas)
styles.css        Thème sombre Figma
js/state.js       Modèle de document, sélection, historique, persistance
js/renderer.js    Rendu canvas 2D : scène, poignées, guides, étiquettes
js/interactions.js  Souris, clavier, outils, magnétisme, édition de texte
js/ui.js          Panneaux calques/pages/propriétés, menus, export
js/main.js        Initialisation
```
