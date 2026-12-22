# Brief : sauvegarde en ligne des parties

Point de départ : AWE Games v11.4 (22/12/2026). Lire aussi `docs/classiques.md`. Réponses à Clément en français simple, phrases courtes, choix en QCM.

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
4. Anciens essais à retirer : `v5`, `portal`, `alive`, `atelier`. Kolibri : à trancher.
5. Poids des sons (environ 105 Mo sur 116).
