# ArchirCore 1.0.6 · Suivi de l’optimisation de la cartographie

6 décembre 2026. La branche `fix/codex-archir-layout-optimization` part de R2D3 `36eb1e4ce884a53493132431273c0e92c6486925`. Les preuves ci-dessous portent sur la version 1.0.6, avec C2-Lab à `83c020b8cfde867385b40c84205728c9207bd89c`. **INT-C09 reste ouvert pour la recette humaine.** [Contrat A01 à A14](https://github.com/chaoli22000bzh/C2/blob/main/docs/CONTRAT_FONCTIONNEL_ARCHIRCORE_R2D3.md)

## Reproduction du parc C

Le mode `enrichi=1` conserve le parc C d’origine. Il ajoute les quatre cordons historiques de la recette, le raccordement RTR-DHCP–SW-L3, le WAN du routeur et l’association mobile effective du smartphone. Les 11 équipements et le nuage Internet produisent 12 liaisons. En 1.0.5, Chromium a mesuré 13 croisements et 30 coudes. En 1.0.6, les 12 liaisons sont droites aux trois niveaux sémantiques. Les liens BOX01–VPN-INTERNE, VPN-PUBLIC–SRV-VPN-PUBLIC, Internet–RTR-DHCP et Internet–smartphone restent identifiables, avec le pointillé du support mobile. [Capture 1.0.5](docs/recette-archircore-1.0.6/reference-parc-c.png) · [Capture 1.0.6](docs/recette-archircore-1.0.6/candidate-parc-c.png) · [Détail dans l’interface](docs/recette-archircore-1.0.6/detail-parc-c.png)

## Parcs et accès à la recette

Depuis la racine du dépôt, servir les fichiers en HTTP local avec `python3 -m http.server 8766`. Les liens ouvrent le banc doté des mêmes modules ArchirCore que le démonstrateur principal. La construction du parc et les associations Wi-Fi utilisent le registre, `createAssembly` et les moteurs existants. Chaque parc inclut un poste de réserve isolé. Les accès/distributions, serveurs de stockage à quatre disques, bornes associées, clients, liens cuivre et LC, accès WAN multiples selon le parc et redondances sont déterministes.

| Parc | URL de recette | Captures intégrales 1.0.5 / 1.0.6 |
| --- | --- | --- |
| C enrichi | [Ouvrir](http://127.0.0.1:8766/recette-internet-v1/assembly-park-demo/?internet=1&parc=C&enrichi=1) | [Avant](docs/recette-archircore-1.0.6/reference-parc-c.png) · [Après](docs/recette-archircore-1.0.6/candidate-parc-c.png) |
| Petite entreprise | [Ouvrir](http://127.0.0.1:8766/recette-internet-v1/assembly-park-demo/?archir=petite-entreprise) | [Avant](docs/recette-archircore-1.0.6/reference-petite-entreprise.png) · [Après](docs/recette-archircore-1.0.6/candidate-petite-entreprise.png) |
| PME | [Ouvrir](http://127.0.0.1:8766/recette-internet-v1/assembly-park-demo/?archir=pme) | [Avant](docs/recette-archircore-1.0.6/reference-pme.png) · [Après](docs/recette-archircore-1.0.6/candidate-pme.png) |
| Entreprise multisite | [Ouvrir](http://127.0.0.1:8766/recette-internet-v1/assembly-park-demo/?archir=multisite) | [Avant](docs/recette-archircore-1.0.6/reference-multisite.png) · [Après](docs/recette-archircore-1.0.6/candidate-multisite.png) |
| Lycée | [Ouvrir](http://127.0.0.1:8766/recette-internet-v1/assembly-park-demo/?archir=lycee) | [Avant](docs/recette-archircore-1.0.6/reference-lycee.png) · [Après](docs/recette-archircore-1.0.6/candidate-lycee.png) |
| Grande infrastructure | [Ouvrir](http://127.0.0.1:8766/recette-internet-v1/assembly-park-demo/?archir=infrastructure) | [Avant](docs/recette-archircore-1.0.6/reference-infrastructure.png) · [Après](docs/recette-archircore-1.0.6/candidate-infrastructure.png) |

Les URL locales supposent un serveur démarré depuis ce dépôt. Les mêmes chemins et paramètres fonctionnent sur un hébergement statique disposant de cette révision. La grande infrastructure demande environ deux minutes d’initialisation de l’assemblage dans l’environnement de recette, distinctes du calcul de layout.

## Placement et routage

- Le placement hiérarchique essaie deux ordres de branches stables. La seconde variante ordonne les sous-arbres d’après la position moyenne de leurs voisins extérieurs. Le nuage supérieur étend sa carte sur la largeur de sa composante. Le nuage central emploie la disposition radiale avec une surface de carte multipliée par environ 3,4 quand Internet existe. La variante radiale ordinaire prend comme racine le concentrateur le plus relié et répartit les branches par secteurs.
- Le routeur recherche un segment droit entre ancrages distincts, puis un coude, puis des détours autour des obstacles. Il compare le nombre de croisements, de coudes et la longueur. La taille minimale suit le nom mesuré en Arial 16 px, l’icône et les marges. La largeur et la hauteur suivent les raccordements observés et les côtés utilisés.
- Le repli réserve des voies orthogonales, compare cinq rangements, puis raccourcit les tracés lorsque leur dégagement reste valide. Une variante route la structure principale en regroupant les terminaux à connexion unique autour de leurs concentrateurs. Leurs départs occupent les côtés latéraux, avec des ancrages ordonnés. Cette variante maintient les identités individuelles en détail.
- Un arc quadratique continu franchit la voie sous-jacente, dont l’interruption ménage le dégagement de la courbe. Le surlignage et les cibles de clic utilisent la même géométrie SVG. Si aucune proposition ne permet de représenter les liaisons, le banc affiche leur consultation détaillée et conserve l’accès aux cordons unitaires.
- [ELK/elkjs](https://github.com/kieler/elkjs) est distribuable localement sous EPL-2.0 et offre des ordres en couches avec ports. Son intégration aurait demandé une adaptation aux ancrages et aux arcs effectivement rendus. [Graphviz](https://graphviz.org/docs/layouts/) propose notamment `dot` en couches et `neato` par forces. Une distribution WebAssembly hors ligne ajoute un composant à maintenir et demanderait une validation équivalente des arcs et marges. La version expérimentée utilise les modules JavaScript locaux. Le prototype compare ordres topologiques, disposition radiale et voies réservées avec mesure des croisements appliquée aux chemins effectifs.

## Comparaison Chromium

Les mesures couvrent les trois vues sémantiques aux zooms 60, 85 et 100 %. Les lignes suivantes décrivent le détail. Les JSON donnent les chiffres de toutes les stratégies et vues, y compris les replis. Les longueurs et dimensions utilisent les unités du canevas avant zoom. La longueur logique cumule les segments puis sert au rapport longueur/corde. La longueur peinte du SVG tient compte des arcs et des interruptions. Le temps est une exécution mesurée dans Chromium, hors création du parc, peinture et vérification. Il varie avec la charge. [1.0.5](docs/recette-archircore-1.0.6/reference.json) · [1.0.6 et stratégies](docs/recette-archircore-1.0.6/candidate.json)

| Parc (équipements / liens) | Placement 1.0.6 | Croisements | Coudes | Coudes évitables attestés | Liaisons droites | Longueur logique | Rapport à la corde | Canevas | Calcul (ms) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| C enrichi (11 / 12) | Nuage supérieur | 13 → 0 | 30 → 0 | 8 → 0 | 0 → 100 % | 4884 → 1777 | 1,363 → 1 | 1136 × 612 → 1370 × 652 | 0,4 → 46,2 |
| Petite entreprise (15 / 15) | Nuage supérieur | 21 → 0 | 38 → 0 | 9 → 0 | 0 → 100 % | 7080 → 3425 | 1,363 → 1 | 1164 × 980 → 1567 × 1115 | 0,7 → 7,6 |
| PME (30 / 33) | Radial | 66 → 0 | 76 → 0 | 17 → 0 | 0 → 100 % | 18664 → 18414 | 1,293 → 1 | 1764 × 1296 → 2778 × 2996 | 2,8 → 28,7 |
| Multisite (60 / 68) | Terminaux autour des concentrateurs | 436 → 20 | 196 → 34 | 27 → 0 | 0 → 79,4 % | 93928 → 29476 | 1,334 → 1,199 | 2980 × 2460 → 2972 × 2204 | 7,4 → 51,1 |
| Lycée (100 / 118) | Terminaux autour des concentrateurs | 937 → 139 | 382 → 75 | 29 → 0 | 0 → 74,6 % | 207020 → 80567 | 1,319 → 1,264 | 4788 × 3140 → 4104 × 2399 | 13,1 → 102,1 |
| Grande infrastructure (240 / 290) | Terminaux autour des concentrateurs | 3911 → 552 | 978 → 270 | 59 → 8 | 0 → 67,6 % | 771272 → 290282 | 1,293 → 1,267 | 8328 × 5728 → 6478 × 5070 | 55,9 → 355,7 |

Le nuage supérieur et le placement hiérarchique sans agrandissement donnent zéro croisement sur C. Les candidats radiaux de C conservent un croisement et deux coudes. Sur la PME, le radial supprime le dernier coude du nuage supérieur, au prix d’un canevas plus haut et de 4 933 unités de tracé supplémentaires. En vue globale de la grande infrastructure, les terminaux regroupés réduisent les croisements de 1006 à 552, avec une longueur cumulée de 167100 puis 242066 unités.

Un coude est compté comme évitable lorsqu’une alternative trouvée conserve les extrémités, évite cartes et faux contacts, diminue le nombre de coudes et n’ajoute aucun croisement aux autres tracés. Le vérificateur de la 1.0.6 demande également que les arcs soient réalisables. La mesure compte au plus un coude attesté par liaison, même quand l’alternative en élimine plusieurs. C’est une borne basse reproductible, dépendante des ancrages, de la disposition et de l’espace exploré.

Les maillages artificiels restent dans la recette de robustesse. Les cas d’arbre, d’étoile, de cycle planaire de référence et du parc C enrichi ont une assertion à zéro croisement. Dans les grands parcs, les liaisons transversales restent nombreuses et les canevas nécessitent du défilement. Les zones de fort maillage concentrent les arcs. Certains schémas sont plus larges que ceux de la 1.0.5. Le choix accepte cet espace supplémentaire quand il permet de réduire les croisements et les coudes.

## Résultats contractuels

| Exigence | Preuves et réserves |
| --- | --- |
| A01 | Les projections réutilisent les ports et cordons identifiés, les chemins passifs, l’exploration conceptuelle des switches et les observations Wi-Fi/mobile. Les parcs A et C, le bridge et les tests de continuité vérifient les invariants. |
| A02 | Le vérificateur lit les commandes SVG, les ancrages et rectangles, les intersections et les dégagements. Il contrôle la bijection des liaisons visibles et le découpage sous les arcs. |
| A03 | Ordre déterministe par identifiants stables, branches et groupes. L’inversion de l’ordre des actifs, des arêtes et des composantes est vérifiée sur les maillages de 34 et 240 actifs. |
| A04 | Huit zooms de 50 à 150 %, transitions et géométrie comparée dans chaque niveau sémantique. Les interactions couvrent Vue complète, redimensionnement, détail ouvert depuis un groupe et conservation des sélections. |
| A05 | Les membres, supports, liaisons internes et agrégations conservent leurs identités. Développement et multiplicités vérifiés en Node et Chromium. |
| A06 | Six parcours sur ordinateur, tablette et smartphone en clair et sombre, dont clics, recherche, associations, rupture/reprise, sauvegarde et restauration. |
| A07 | Assertions indépendantes sur le SVG et témoins négatifs, dont bus, recouvrement, jonction, traversée, extrémité et divergence du tracé cliquable. Les commandes de courbe sont échantillonnées sur 32 cordes. La tolérance numérique vaut 0,00001 unité, la marge contre les cartes vaut 3 unités et celle autour des arcs vaut 3,8 unités, échantillonnage compris. |
| A08 | Base exacte et modules alignés octet pour octet dans le banc isolé. Campagne locale Node, Identity Access, Lab et Chromium. |
| A09 | Cartes limitées au nom et au pictogramme, marquage 0/L2/L3 dans la façade. Les anciens profils génériques d’hôtes du parc C restent des équipements génériques quand le sous-type est absent. Le registre ne fournit aucun type dédié permettant d’identifier systématiquement un NAS ou un firewall. Le stockage de recette utilise le sous-type serveur et des disques physiques. L’état et le profil restent consultables. |
| A10 | Mesure du nom et de l’icône, dimensions variables par axe selon les liaisons. Les ports libres d’un switch ne gonflent pas sa carte. Les espaces réservés aux branches laissent les cartes à faible connexion proches de leur taille minimale. Hauteur et largeur varient séparément dans les branches et pour le nuage. |
| A11 | Diagonales et arcs vérifiés. Zéro croisement dans les références testées, notamment C enrichi. Des croisements subsistent dans les grandes infrastructures et les maillages. Le classement du placement et du routage reste heuristique. |
| A12 | Cinq parcs professionnels, le parc C enrichi, trois niveaux sémantiques, mesures avant/après et captures intégrales. Les URL de recette ouvrent des parcs préconnectés sur l’hôte qui sert le dépôt. La validation humaine et un hébergement partagé restent à confirmer. |
| A13 | Contrôles de l’IPv4, des ports Internet, de PAT et des bornes numériques pour INT-C07, INT-C08, INT-C10 et INT-C11. Le parcours APIPA et l’audit INT-C12 sont préservés par les tests Node. Moteurs réseau, Lab et workflows identiques à leur base de référence. |
| A14 | Entrées produit et recette versionnées en 1.0.6. Commits de développement et preuves locales. La branche distante a été créée au SHA contractuel. L’état de publication des commits figure ci-dessous. |

## Campagne locale

| Domaine | Résultat |
| --- | --- |
| R2D3 Node | 1 014 / 1 014, puis 17 / 17 sur la projection et la géométrie à la dernière révision de rendu |
| Identity Access natif `6bbe295` | Convergence des octets distribués et 12 / 12 sur assemblage réel |
| C2-Lab `83c020b` | Convergence Lab et 128 / 128 dans la campagne Node, dont les tests Identity Access du Lab |
| Chromium ArchirCore | Géométrie aux huit zooms, quatre gabarits, deux thèmes, maillages 34/240, carrefour Internet à 21 WAN et six parcours d’interaction |
| Chromium comparatif | 18 vues rendues vérifiées, 90 mesures candidates et 13 captures PNG. C enrichi validé séparément avec l’assertion à zéro croisement et zéro coude. |
| Chromium Internet | IPv4 WAN, bridge, PAT, limites numériques et cinq champs IPv4 sur switch, AP et NetCam |
| Chromium C2-Lab | Ouverture de l’IPv4 de gestion du switch et des ports du routeur sur écran de 390 px |

[Mesures de non-régression géométrique](docs/recette-archircore-1.0.6/regression-geometrie.jsonl)

Le script historique `tests-integration/recette-internet-corrections.chromium.cjs` échoue au même sélecteur sur la base et la version courante. Il attend un libellé « Bail DHCP WAN » qui a disparu de l’éditeur. La campagne ciblée `tests/browser-internet-final.mjs` confirme la présence, les valeurs et la lecture seule des cinq champs WAN dans l’éditeur actuel.

Pour reproduire la comparaison, utiliser `CHROMIUM_EXECUTABLE`, `ARCHIR_BASE_URL` et `ARCHIR_SCREENSHOTS` avec `tests/browser-archir-layout-comparison.mjs`. Pour la base, servir le commit des fixtures `64383d8` et exécuter le script courant avec `ARCHIR_BENCHMARK=reference`. Pour la version courante, servir la tête locale. Le script contrôle le DOM rendu pour chaque parc et niveau avant la capture. Les tests de non-régression sont `tests/browser-archir-geometry.mjs`, `tests/browser-archir-physical.mjs` et `tests/browser-internet-final.mjs`.

## Commits et état de publication

- `64383d8` ajoute les parcs reproductibles et le scénario C enrichi.
- `0204ab7` introduit les cartes minimales, l’optimisation et la vérification des arcs.
- `079f28d` ajoute le placement des terminaux autour de leur concentrateur.
- `3e1ec3b` réordonne les branches en fonction de leurs raccordements transversaux.
- `b17bb53` préserve les petites cartes dans les emplacements réservés aux branches.

L’envoi Git HTTPS a demandé une authentification. Le connecteur a créé la branche distante au commit contractuel. Le contrôle automatique a ensuite bloqué l’envoi des fichiers modifiés dans l’attente d’une confirmation explicite. Les commits de développement et les preuves restent dans le dépôt local. Les workflows sont identiques à la base et leurs filtres de poussée excluent cette branche. [Branche GitHub](https://github.com/chaoli22000bzh/R2D3/tree/fix/codex-archir-layout-optimization)
