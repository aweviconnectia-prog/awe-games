# PORTAL 4.0
[Aperçu](https://aweviconnectia-prog.github.io/awe-games/portal/?v=4.0) publié dans portal/index.html sur main, commit 0d687131d3df2ace1a24c99fd9e220c7ee88a269. Base ALIVE 3.7 conservée. Servir depuis la racine du dépôt avec les ressources communes, notamment kolibri/awe.png. Jeux et progression partagés avec ALIVE.

Le cadre reste fixe. La fonction draw du carrousel combine glissement, masques et parallaxe des affiches. AWE utilise le canvas existant. Le saut part du rebord en suivant une parabole en 2D. Un vrai retournement nécessitera des poses supplémentaires ou un modèle 3D.

Dans go, l’iframe démarre au clic. Le canvas recouvre le jeu par une mosaïque, puis la dévoile du centre vers les bords après load, présence d’un élément affiché et deux frames. Il s’agit d’un indice visuel, à remplacer idéalement par un événement explicite de chaque moteur après son premier rendu jouable. Retour après 1,5 s si attente et nouvelle tentative après 15 s. Le profil propose la transition en pixels, désactivée initialement si les animations système sont réduites.

Vérifié dans le navigateur en 390 × 844, ambiances nuit et ivoire, défilement Lumen → Mega Jump → Petit Bac → Astromine, lancement avec pixels et retour de Lumen et Astromine. À vérifier sur téléphone et réseau dégradé ainsi que sur les huit autres jeux.