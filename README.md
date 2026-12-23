# AWE Games

Les mini-jeux de Clément, installables sur téléphone.

Jeux : Astromine 3D, Haute Pression (dossier `karcher`), Prisme, Élixir, Maquette, Argile, Ricochet **LUMEN** (puzzle de tubes de verre néon à libérer) **Petit Bac** (jeu de mots au chrono, solo ou entre potes) et **Plein Ciel** (dossier `megajump`) **** (saut vertical infini du sol aux étoiles) et **Hélios** (flipper d'arcade 3D, quatre tables : Hélios, Abysses, Horlogerie, Club de nuit).

Jouer : https://aweviconnectia-prog.github.io/awe-games/

## Profil, progression et classement (v8)

- **Socle commun** : un seul `awe-base.js` à la racine, chargé par tous les jeux (pause, volumes, règles, astuces, retour à AWE Games, suivi du temps de jeu et des jours joués).
- **`awe-core.js`** : étoiles AWE calculées depuis la sauvegarde de chaque jeu, niveau joueur, série de jours, 15 succès, profil (pseudo + avatar).
- **Classement entre potes** : Supabase. Créer la table avec `supabase/classement.sql`, puis renseigner `CLOUD.url` et `CLOUD.key` (clé publique *anon*) dans `awe-core.js`.

- **Plusieurs groupes (v10.2)** : exécuter `supabase/groupes.sql` après `classement.sql`. 5 groupes par joueur, une seule ligne de score.

## Retours des joueurs (v10.1)

- **`awe-retours.js`** : formulaire bug / idée / message (4 fichiers, 50 Mo chacun), tutoriel et rappel tous les 3 jours. Affiché dans l'onglet Retours de l'accueil et, par-dessus un jeu en pause, via `retours/`.
- **Base** : exécuter `supabase/retours.sql` une fois AVANT de publier. Les joueurs ne peuvent qu'envoyer.
- **Boîte** : `retours/boite.html`, avec la clé de Clément (seule son empreinte est dans le dépôt).

## Casse-tête classiques (v11)

- `2048/` (machine 70s), `sudoku/` (jardin zen), `morpion/` (mercerie), `motscroises/` (métro d'antan).
- Sudoku, Morpion et Mots croisés partagent la mécanique de **`kit/`** (`kit.js`, `kit.css`), sans aucun habillage.
- **Règle de Clément : chaque jeu garde un univers unique** (décor, polices, sons, musique), même au sein d'une famille.
- Les affiches de ces quatre jeux sont provisoires (composées avec les décors des jeux).

## Sauvegarde en ligne (v12)

- **`awe-save.js`** : code de récupération de 12 caractères, envoi, reprise, choix entre deux téléphones. **Ajouter un jeu = ajouter ses clés dans `JEUX`.**
- **Base** : exécuter `supabase/sauvegardes.sql` une fois AVANT de publier.
- **Tests** : `tests/lancer.sh`. **Zone d'essai** : `outils/essai.py`.

## Pas net (nom technique : contretype)

- Jeu de déduction en ligne, 4 à 10 joueurs dans la même pièce. Dans le catalogue depuis la v13.0.
- **La base distribue les rôles** (`supabase/contretype.sql`) ; chaque téléphone ne reçoit que sa vue. Tous les nombres du jeu sont dans `ct_config()`.
- **Titre** : une seule ligne, `TITRE` dans `contretype/jeu.js`. Détails et reste à faire : `docs/contretype.md`.
- **Tests** : `tests/contretype.sh` (base, puis navigateurs).

## Pseudo obligatoire, groupes et actualisation (v13.1)

- **Pseudo** : l'écran de bienvenue le demande tant qu'il manque. `needName(suite)` protège « Jouer », créer et rejoindre un groupe, puis reprend l'action.
- **Bug corrigé** : sans groupe, `P.groups` disparaissait après un passage par le Profil et rejoindre plantait. `awe-core.js` garantit maintenant la liste.
- **Classement** : tirer vers le bas, bouton « Actualiser », et mise à jour au retour dans l'appli.
- **Tests** : `tests/classement.sh`.

## Audit du 23/12/2026 (v13.2)

- **Astromine** : le mode test est caché. Pour l'ouvrir : `astromine/index.html?admin`.
- **Téléphone couché** : `DROIT` dans `awe-base.js` liste les jeux qui demandent de redresser l'écran.
- **Polices** d'Astromine et de Lumen servies depuis `fonts/`, plus d'appel à Google.

## Batterie, données, menus et stores (v14.0)

- **Avant chaque publication : `python3 outils/cache.py`** (vérifier : `--verif`). Les joueurs ne retéléchargent que les fichiers modifiés. Changer le numéro à la main marche encore, mais fait tout retélécharger.
- **Pause** : `awe-base.js` arrête le dessin quand le panneau est ouvert. Un jeu à écrans maison donne `still`.
- **Menu pause commun** : Reprendre, Recommencer (`restart`, deux touchers), Réglages, actions du jeu, Règles, Bug, Menu principal, AWE Games. Volume général et vibrations sont dans le socle : ne pas les refaire dans un jeu.
- **Noms** : Karcher s'appelle « Haute Pression », Mega Jump « Plein Ciel ». Les dossiers, identifiants et clés de sauvegarde ne changent pas.
- **Base** : exécuter `supabase/protection.sql` AVANT de publier. Plafond d'étoiles par jeu : `etoiles_max()`, à relever quand un jeu gagne des niveaux.
- **Confidentialité** : `confidentialite.html`, à tenir à jour quand une donnée nouvelle part en ligne.
- **Tests** : `tests/classement.sh`, `tests/pause_test.py`, `tests/cache_test.py`.
