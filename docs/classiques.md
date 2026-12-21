# Jeux classiques : plan et méthode

## Où on en est
- **Lot 1, Casse-tête : en ligne (v11.0).** 2048 (machine 70s), Sudoku (jardin zen), Morpion (mercerie), Mots croisés (métro d'antan).
- **Lot 2, Quiz : à faire.** Quiz de culture générale, Devine la capitale, Calcul mental chronométré, Vrai ou faux.
- **Lot 3, Arcade.** Snake, Casse-briques, Pong, Tir spatial par vagues, Fruit Slice, Blocs (pièces qui tombent en lignes, sans le nom Tetris).
- **Lot 4, Cartes.** Président, Poker (jetons fictifs jamais achetables), Rami, Belote coinchée, Tarot. Contre l'ordinateur d'abord, en ligne ensuite. L'ambiance « Salon de nuit » (feutre vert, laiton, lampe) est réservée à un seul de ces jeux.
- **Lot 5, Adresse 3D.** Billard 8 Pool (nom à changer avant les stores), Bowling.

## Règles validées par Clément
1. **Un univers unique par jeu**, même au sein d'une famille : décor, matières, polices, sons, musique, écran de fin.
2. Proposer 2 ou 3 univers par jeu en QCM, avec une recommandation, puis coder.
3. Univers déjà pris : machine 70s, jardin zen, mercerie, métro, cahier d'école, verre et néon, néon synthwave, pâte et poterie, alchimie, cinéma lofi, base lunaire, jouet 3D, flipper.
4. Jouable d'abord en artefact, mise en ligne après son accord.
5. **Affiches Higgsfield : toutes ensemble, à la toute fin**, une fois les jeux terminés. D'ici là, affiche provisoire composée avec le décor du jeu.

## Technique
- Un dossier par jeu, `awe-base.js` puis `kit/kit.js` et `kit/kit.css` (mécanique sans habillage : sauvegarde, son, vibrations, choix, mise en page, écran de fin). Modèle le plus complet : `motscroises/`.
- Sons et musiques : Epidemic Sound, dans `<jeu>/audio/` (musiques m1 à m3 à -18 LUFS).
- Déclarer un jeu : `awe-core.js` (catalogue et `read()`), `index.html` (`DESC`, `AMB`, version), `sw.js` (liste et numéro de cache), `img/poster/<id>.jpg` (810×1080), `<id>-amb.jpg` (96×128), `img/home/<id>.jpg` (640×640).
- Générateurs de contenu : `outils/`.
- Avant chaque mise en ligne : branche `sauvegarde-AAAA-MM-JJ-…`.

## À reprendre
- À la fin seulement : affiches Higgsfield (Nano Banana Pro, illimité, 2K, 3:4, 4 générations à la fois au maximum) pour tous les jeux classiques.
- Passer les sons des quatre jeux des aperçus 128 kb/s aux fichiers HD.
- Accueil : prévoir des rayons par famille quand le nombre de jeux augmentera, à caler avec Kolibri.

## Lot Quiz : points d'attention
- Moteur commun de questions, mais quatre présentations vraiment différentes.
- Chaque réponse doit être vérifiée ; éviter les faits qui changent (records, dirigeants, populations).
- Capitales : prévoir les cas ambigus (Bolivie, Afrique du Sud, Pays-Bas, Israël) ou les écarter.
