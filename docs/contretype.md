# Pas net (contretype)

## Fichiers
- `supabase/contretype.sql` : salles, rôles, votes, victoires, ménage. Relançable. `ct_config()` regroupe Copies, Blanc, pactes, points, durées.
- `contretype/reseau.js` : appels à la base, temps réel (un signal vide), relecture de secours, selfies en mémoire vive.
- `contretype/jeu.js` : écrans. `effets.js` : son, brûlure, selfie argentique. `tuto.js` : tutos calés sur la voix. `style.css` : habillage.
- `contretype/banque/` : la banque (images + `banque.json`), livrée par une autre conversation sur la branche `banque-contretype`. Après chaque livraison : fusionner, lancer `outils/contretype_banque.py`, exécuter le SQL produit.
- `contretype/essai/` : 11 paires de test (`outils/contretype_essai.py`), aussi utilisées par l’accueil et les tutos.

## Choix faits en codant
- **Dernière chance** : les 6 vignettes sont 3 paires entières. Si la photo de la Copie manquait, une Copie encore en jeu comprendrait son rôle. Le choix raté du Blanc n'est montré qu'à lui, pour la même raison.
- **Vote** : quand tout le monde a voté, il reste 5 secondes pour changer d'avis.
- **Invitations** : si un joueur en reçoit plusieurs, une seule, au hasard, attend sa réponse. Les pactes se nouent ensemble à la fin de la phase.
- **Dossier** : tout le monde ouvre une enveloppe. Sans dossier, elle dit « Rien pour toi ». Le geste ne trahit donc personne.
- **Personne ne vote** : égalité générale, second vote, puis tirage au sort.
- **Textes** : tournures sans accord au masculin ou au féminin quand un prénom est cité.

## Mettre en service
1. Zone d'essai, **fait le 23/12/2026** : base installée (76 paires, pg_cron actif) et jeu en ligne sur `awe-games-essai.netlify.app/contretype/`. Refaire : `outils/essai.py`, puis envoi Netlify (voir `docs/sauvegarde-en-ligne.md`).
2. Banque : `python3 outils/contretype_banque.py`, puis exécuter `supabase/contretype_banque.sql`.
3. Vraie appli, après l'accord de Clément : même SQL sur la vraie base, catalogue (`awe-core.js`), accueil (`index.html`), cache (`sw.js`, sans la banque), sauvegarde (`awe-save.js` : `contretype.save` ; `contretype.salle` reste sur le téléphone), affiche.

## Jamais testé ici
- Le temps réel de Supabase, avec plusieurs vrais téléphones. S’il manque, le jeu relit la base toutes les 2 secondes.
- Un vrai iPhone : appareil photo, mode silencieux, vibrations.
