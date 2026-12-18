# Quai Pop · v2.1

Jeu de logique en portrait, en 3D : on libère les bus du parking dans le bon ordre pour vider la foule sans saturer le quai. 20 niveaux, 4 destinations. Gratuit, sans publicité, sans compte, hors ligne, aucune requête réseau.

**Règle « boucle » (v2).** La foule tourne en continu dans une boucle ; les suivants attendent dans deux bras, dans l'ordre de la file. Un bus à quai prend toutes les personnes de sa couleur présentes dans la boucle (elles sautent en passant devant la sortie), repart dès qu'il est plein, et la boucle se remplit depuis les bras. Chaque voyageur du cahier des charges compte pour 6 personnes (bus de 24 et 36 places). La taille de la boucle (`loop`, dans `levels.js`) règle la difficulté ; `solutionLoop` est une solution témoin trouvée par le solveur. Le rendu a besoin de WebGL.

Jouer : depuis l'accueil d'AWE Games (boule « Quai Pop »), ou directement `quai-pop/index.html`.

## Fichiers

| Fichier | Rôle |
|---|---|
| `cahier-des-charges.json` | Cahier des charges d'origine (référence des règles et des 20 niveaux) |
| `levels.js` | Les 20 niveaux, couleurs, capacités, mondes, importés tels quels du cahier des charges |
| `engine.js` | Moteur déterministe pur : `apply(état, bus)` → nouvel état + liste d'événements ; validation, rejeu, solveur, indice |
| `game.js` | Présentation : file d'opérations visuelles par place de la boucle, saisie, menus, sauvegarde, sons |
| `render3d.js` | Rendu 3D (three.js r160 copié dans `vendor/`, licence MIT) : boucle tournante et bras, quai, parking, bus, figurines |
| `index.html` | Page du jeu (styles, commandes accessibles, superpositions) |
| `tests/engine.test.mjs` | Tests obligatoires du moteur et des données (Node, sans dépendance) |
| `tests/ui_check.py` | Vérifications d'interface dans un vrai navigateur (Playwright) |

La logique ne dépend jamais du rendu, du temps ou d'une animation : un coup est résolu instantanément par le moteur, sauvegardé, puis seulement animé. Le solveur utilise exactement le même `apply` que le joueur.

## Tests

```
node --test quai-pop/tests/*.test.mjs          # données, règles, solutions, minBays, cas limites
python3 quai-pop/tests/ui_check.py              # interface dans un vrai navigateur (pip install playwright ; --chrome /chemin si besoin)
```

## Sauvegarde

Clé `localStorage` propre : `quaipop.save` (version 1) — niveaux terminés, dernier niveau, réglages, conseils vus, et la liste des sorties de la partie en cours. À la reprise, l'état est reconstruit par rejeu silencieux ; des données invalides sont filtrées et la partie est tronquée au dernier coup valide.

## Mode test

`index.html?test` expose `window.QP_TEST` (état, actions, géométrie) pour les vérifications automatiques. Rien n'est exposé sans ce paramètre.

## Modèles 3D (v2.1)

Les bus (2 et 3 cases) et la figurine sont modelés dans Blender (`quai-pop-modeles.blend`, scène « Jeu »), puis exportés dans `models.js` :
positions, normales et couleur de base par sommet. `render3d.js` les charge sans dépendance supplémentaire. La peinture du bus est teintée
par la couleur du niveau ; vitres, roues, phares et flèche gardent leur couleur propre. Créations originales.
