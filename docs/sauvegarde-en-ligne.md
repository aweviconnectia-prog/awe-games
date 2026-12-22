# Brief : sauvegarde en ligne des parties

Point de départ : AWE Games v11.5 (22/12/2026). Lire aussi `docs/classiques.md`. Réponses à Clément en français simple, phrases courtes, choix en QCM.

## État au 22/12/2026 au soir : v12.0 publiée le 22/12/2026 avec l'accord de Clément
- **Choix de Clément** : code de 12 caractères ; deux téléphones = le joueur choisit ; code proposé après une vraie progression (15 étoiles ou 30 min), puis toujours dans Profil ; zone d'essai avec adresse ET base à part.
- **Fait** : `supabase/sauvegardes.sql`, `awe-save.js` (liste des clés par jeu en haut du fichier), section Sauvegarde du Profil, tests (`tests/lancer.sh`), fabrique de la zone d'essai (`outils/essai.py`).
- **Piège** : sur `github.io`, toutes les copies partagent la même mémoire et le même cache que la vraie appli (dossier `test/` compris). La zone d'essai doit donc être sur une autre adresse.
- **Zone d'essai** : en ligne sur `awe-games-essai.netlify.app`, avec son propre projet Supabase (`ioqnasqlywulohqlcaqe`, base complète installée). Refaire : `python3 outils/essai.py DOSSIER ADRESSE CLE`, puis envoi Netlify avec `NODE_USE_ENV_PROXY=1`.
- **Reste** : poids d'une grosse partie Astromine à mesurer (limite actuelle 1,5 Mo), essai sur deux vrais téléphones (Clément teste en direct).
- **Limite connue** : fermer l'appli en plein jeu n'envoie rien ; l'envoi se fait à la prochaine ouverture de l'accueil.

## Priorités fixées par Clément (22/12/2026)
1. **Sauvegarde en ligne des parties** (ce brief).
2. **Suite de l'audit** : zone d'essai et tests automatiques, licences des musiques, puis ménage de l'accueil (section « Ensuite »).

Mis de côté pour l'instant : retours des joueurs, idées de jeux et lot Quiz. Ne pas les relancer sans qu'il le demande.

Conseil : installer une zone d'essai simple avant de publier la sauvegarde, car elle touche aux parties des joueurs.

## But
Un joueur qui change de téléphone ou réinstalle l'appli retrouve toute sa progression avec un **code de récupération**.

## Décidé avec Clément
- Code de récupération, sans compte. Connexion Apple / Google : plus tard, pour les stores.
- Le téléphone garde toujours sa copie. On joue hors ligne ; l'envoi se fait au retour du réseau.
- L'appli doit pouvoir accueillir beaucoup de jeux : ajouter un jeu ne doit demander qu'une ligne (ses clés).

## À décider avec lui, dans cet ordre
1. **Format du code.** L'idée évoquée de 6 lettres est trop courte : le code ouvre toute la partie, il serait devinable. Proposer 12 caractères en 3 groupes (`K7QM-2XPT-9RFH`), avec Copier et Partager.
2. **Deux téléphones en même temps.** Recommandé : si les deux ont avancé, montrer les deux parties (date, étoiles, temps de jeu) et laisser choisir. Garder l'autre en secours. Ne jamais additionner.
3. **Moment où l'on propose le code.** Recommandé : après une vraie progression, puis toujours visible dans Profil.

## Où sont les parties aujourd'hui (localStorage, même adresse pour tous les jeux)
| Jeu | Clés |
|---|---|
| Astromine | `astromine3d-save-v1`, ses emplacements (`slotKey(i)`), `astromine3d-options` |
| Lumen | plusieurs clés `lumen_*` |
| Mega Jump | `pleinciel.v1` (ancien nom, à garder) |
| Ricochet | `ricochet2.save` |
| 2048 | `g2048.save` |
| Prisme | `prisme.save`, `prisme.best` |
| Petit Bac | `petitbac.save`, clés `pbac_*` à examiner |
| Karcher, Élixir, Maquette, Argile, Hélios, Sudoku, Morpion, Mots croisés | `<jeu>.save` |
| Appli | `awe.profile`, `awe.stats`, `awe.badges`, `awe.achats`, `awe.outfits.v1`, `awe.look`, `awe.fav`, `awe.retour.ids`, `awe.regles.*` |

- **À ne pas envoyer :** `awe.errs`, `awe.retour.brouillon`, `awe.last`, `awe.sel`, `awe.night`, `awe.vol` et les autres réglages propres au téléphone.
- **`awe.gains`** se recalcule depuis la base (`my_gains`).
- **`awe.profile`** contient l'identifiant et la clé privée du joueur : elle prouve son identité pour le classement, les groupes, les retours et les jetons. Il faut la restaurer, sinon il perd tout ça. Ne jamais l'afficher.

## Proposition technique
- Nouveau fichier `awe-save.js`, chargé par l'accueil, avec un registre unique des clés par jeu.
- Table `saves` dans un nouveau fichier `supabase/sauvegardes.sql` : accès direct fermé (RLS + revoke), tout passe par des fonctions `security definer`, comme `scores` et `reports`.
- Seule l'empreinte du code est gardée en base. Limiter les essais ratés et la taille d'une sauvegarde.
- Numéro de version des données, dernière sauvegarde valide conservée, et copie locale avant toute restauration.
- Envoi : au retour à l'accueil et quand l'appli passe en arrière-plan, seulement si quelque chose a changé.
- Fonction d'effacement des données en ligne dès le départ (utile pour les stores).
- Mesurer la taille réelle des sauvegardes, surtout Astromine, avant de fixer la limite.

## Pièges connus
- Un jeu ouvert réécrit sa partie en quittant : restaurer uniquement depuis l'accueil, puis recharger.
- Sur iPhone, Safari et l'appli installée n'ont pas forcément la même mémoire. Le code sert aussi à passer de l'un à l'autre.
- Un projet Supabase gratuit peut se mettre en pause sans activité : l'appli doit continuer sans erreur. Vérifier les conditions actuelles.
- Le dépôt est public : aucun secret dans le code.

## Étapes
1. QCM sur les trois points à décider.
2. SQL testé sur un PostgreSQL local, puis installé dans Supabase avec l'accord de Clément.
3. `awe-save.js` et son écran dans Profil, dans le style actuel.
4. Tests : aller-retour des 15 jeux, hors ligne, mauvais code, conflit, ancienne sauvegarde, stockage plein.
5. Essai sur deux vrais téléphones **avant** la mise en ligne pour tous.

Fini quand : une partie de chaque jeu, le Vestiaire, les jetons et le classement reviennent sur un téléphone vierge.

## Mise en ligne
`git pull --rebase` avant chaque envoi (plusieurs conversations publient ici), branche `sauvegarde-AAAA-MM-JJ-vX`, version dans le pied de page du Profil, `?v=` des scripts partagés et `sw.js` si un fichier est ajouté. Dans l'éditeur SQL de Supabase, vérifier le contenu avant d'exécuter : il rouvre parfois une ancienne requête.

## Ensuite (audit du 22/12)
1. Zone d'essai séparée et tests automatiques gardés dans le projet.
2. Licences des musiques à vérifier avant les stores.
3. Accueil à découper en plusieurs fichiers, styles à regrouper.
4. Anciens essais `v5`, `portal`, `alive`, `atelier` : retirés le 23/12/2026 (copie dans la branche `sauvegarde-2026-12-22-v12.0`). `kolibri` : à trancher.
5. Poids des sons (environ 105 Mo sur 116).

## État de l'appli au 22/12/2026 (v11.5)
- **Son** : audible en mode silencieux dans les 15 jeux, coupé quand l'appli est cachée (`awe-base.js`, bloc v11.1).
- **Plein écran iOS 26+** (WebKit 301108) : corrigé sur l'accueil (`index.html`) et dans les jeux (`awe-base.js`, bloc v11.5). Validé par Clément sur son iPhone.
- **Retours des joueurs** : référence `BUG-n` / `IDÉE-n` / `MSG-n`, état, version qui corrige, réponse affichée à l'ouverture de l'appli, jetons AWE, badge « Chasseur de bugs ». Code : `awe-retours.js`, `retours/boite.html`. Base : `retours.sql`, puis `groupes.sql`, `suivi.sql`, `jetons.sql`.
- **Jetons AWE** : 50 pour un bug confirmé, 100 pour une idée retenue, donnés seulement avec « Réglé ». Dépensés au Vestiaire (`PRIX` dans `index.html`). Solde = total de la base moins les achats du téléphone (`awe.achats`) : la sauvegarde en ligne doit donc emporter `awe.achats` avec `awe.profile`, sinon les achats redeviennent gratuits.
- **Hélios** : tables ouvertes à 500 000, 1 200 000 et 2 000 000 de points, ou 75, 150 et 250 jetons du jeu.

### Traiter un nouveau retour
Lire la boîte (Supabase, table `reports`), analyser la cause, corriger, tester, publier, puis montrer à Clément le texte de la réponse. Ne l'envoyer au joueur qu'après son accord.

### En attente
- Aucun bug ouvert.
- IDÉE-4 (façon Geometry Dash) et IDÉE-5 (façon Block Blast) : à trancher par Clément. Conseil donné : retenir IDÉE-5 à la suite des classiques, IDÉE-4 plus tard. Trouver un nom et un univers propres.
- Notifications push : évoquées, mises de côté.
- Lot 2 des classiques, Quiz : voir `docs/classiques.md`.
- Copie de la v11.5 sur le Mac de Clément : faite le 22/12. Branche GitHub `sauvegarde-2026-12-22-v11.5` : à créer (11.1 à 11.4 existent).
