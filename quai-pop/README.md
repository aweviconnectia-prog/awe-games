# Quai Pop · v1.2

Jeu de logique en portrait : on libère les bus du parking dans le bon ordre pour faire monter tous les voyageurs sans saturer le quai. 20 niveaux, 4 destinations (Riviera, Sakura, Alpes, Néon). Gratuit, sans publicité, sans compte, jouable hors ligne, aucune requête réseau. Rendu 3D façon jouets ; sans WebGL (ou avec `?2d`), le jeu bascule sur un rendu 2D de secours.

Jouer : depuis l'accueil d'AWE Games (boule « Quai Pop »), ou directement `quai-pop/index.html`.

## Fichiers

| Fichier | Rôle |
|---|---|
| `cahier-des-charges.json` | Cahier des charges d'origine (référence des règles et des 20 niveaux) |
| `levels.js` | Les 20 niveaux, couleurs, capacités, mondes, importés tels quels du cahier des charges |
| `engine.js` | Moteur déterministe pur : `apply(état, bus)` → nouvel état + liste d'événements ; validation, rejeu, solveur, indice |
| `game.js` | Présentation : animations rejouant les événements, saisie, menus, sauvegarde, sons ; rendu 2D de secours |
| `render3d.js` | Rendu 3D (three.js r160 copié dans `vendor/`, licence MIT) : caméra orthographique à 60°, jouets arrondis, chibis, reflets studio, ombres de contact, suspensions des bus |
| `index.html` | Page du jeu (styles, commandes accessibles, superpositions) |
| `tests/engine.test.mjs` | Tests obligatoires du moteur et des données (Node, sans dépendance) |
| `tests/ui_check.py` | Vérifications d'interface dans un vrai navigateur (Playwright) |

La logique ne dépend jamais du rendu, du temps ou d'une animation : un coup est résolu instantanément par le moteur, sauvegardé, puis seulement animé. Le solveur utilise exactement le même `apply` que le joueur.

## Tests

```
node --test quai-pop/tests/*.test.mjs          # données, règles, solutions, minBays, cas limites
python3 quai-pop/tests/ui_check.py [--2d]       # interface en 3D, ou en 2D de secours (pip install playwright ; --chrome /chemin si besoin)
```

## Sauvegarde

Clé `localStorage` propre : `quaipop.save` (version 1) — niveaux terminés, dernier niveau, réglages, conseils vus, et la liste des sorties de la partie en cours. À la reprise, l'état est reconstruit par rejeu silencieux ; des données invalides sont filtrées et la partie est tronquée au dernier coup valide.

## Mode test

`index.html?test` expose `window.QP_TEST` (état, actions, géométrie) pour les vérifications automatiques. Rien n'est exposé sans ce paramètre.
