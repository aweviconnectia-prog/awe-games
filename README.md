# AWE Games

Les mini-jeux de Clément, installables sur téléphone.

Jeux : Astromine 3D, Karcher, Prisme, Élixir, Maquette, Argile, Ricochet **LUMEN** (puzzle de tubes de verre néon à libérer) **Petit Bac** (jeu de mots au chrono, solo ou entre potes) et **Mega Jump** (saut vertical infini du sol aux étoiles) et **Hélios** (flipper d'arcade 3D autour du Soleil).

Jouer : https://aweviconnectia-prog.github.io/awe-games/

## Profil, progression et classement (v8)

- **Socle commun** : un seul `awe-base.js` à la racine, chargé par tous les jeux (pause, volumes, règles, astuces, retour à AWE Games, suivi du temps de jeu et des jours joués).
- **`awe-core.js`** : étoiles AWE calculées depuis la sauvegarde de chaque jeu, niveau joueur, série de jours, 15 succès, profil (pseudo + avatar).
- **Classement entre potes** : Supabase. Créer la table avec `supabase/classement.sql`, puis renseigner `CLOUD.url` et `CLOUD.key` (clé publique *anon*) dans `awe-core.js`.
