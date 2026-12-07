# ArchirCore 1.0.7 et INT-C13

## Références de livraison

| Dépôt | Base contractuelle | Commit |
| --- | --- | --- |
| R2D3 | `d330da15fb6e21069601f49cc386b167b712b84d` | [Lot A · 7dd5132e307628cbce03ef7ed01970351ce654f2](https://github.com/chaoli22000bzh/R2D3/commit/7dd5132e307628cbce03ef7ed01970351ce654f2) |
| R2D3 | Même base | [Lot B · ebc545e6b70ca959cc51de049871882afe577054](https://github.com/chaoli22000bzh/R2D3/commit/ebc545e6b70ca959cc51de049871882afe577054) |
| R2D3 | Même base | [Assertions Chromium · a10827d7a7084c572326c12ab1e279bdb64b5489](https://github.com/chaoli22000bzh/R2D3/commit/a10827d7a7084c572326c12ab1e279bdb64b5489) |
| C2-Lab | `83c020b8cfde867385b40c84205728c9207bd89c` | [Registre partagé · 1795253142e849737f998cd46e98fd0b62f79899](https://github.com/chaoli22000bzh/C2-Lab/commit/1795253142e849737f998cd46e98fd0b62f79899) |

Les deux branches de mission portent le nom `fix/codex-archir-107-internet-ports`. Le commit de synchronisation du Lab met à jour `r2d3-v1/asset-profiles.js` pour rétablir la convergence octet pour octet exigée par le banc A3.4. Les démonstrateurs historiques du Lab initialisent toujours leur registre en mode Internet implicite. La version distribuée d’ArchirCore est 1.0.7. [Branche R2D3](https://github.com/chaoli22000bzh/R2D3/tree/fix/codex-archir-107-internet-ports) · [Branche C2-Lab](https://github.com/chaoli22000bzh/C2-Lab/tree/fix/codex-archir-107-internet-ports)

## Lot A · Géométrie vérifiée

Le classement privilégie les candidats avec le moins de croisements puis de coudes. Il arbitre ensuite entre longueur, surface et alignement. À nombre de croisements égal, un segment droit prévaut sur un coude. Le moteur essaie des placements ordonnés par équipement, par port du parent ou par affinité entre branches. Les variantes les plus coûteuses sont réservées aux vues jusqu’à 80 liaisons. Au-delà, les placements principaux et les replis par voies réservées restent disponibles.

Les cartes conservent leurs dimensions adaptatives. Le rapprochement conserve au moins 36 unités de séparation sur un axe, soit 21,6 px à 60 %. Cette marge ménage les traits de 2 unités et les zones cliquables de 10 unités. Les niveaux hiérarchiques conservent en plus une partie de l’espacement initial pour les approches de câble. Le routeur essaie le milieu d’un côté à liaison unique et des points symétriques à intervalle régulier pour plusieurs liaisons. Il peut décentrer un point pour aligner une liaison ou éviter un faux contact. Les voies de repli préservent leurs dégagements et le routage refuse les ancrages partagés.

Les topologies et pictogrammes proviennent des parcs de référence. Les liaisons orientées par le moteur sont remises dans le sens d’origine pour le rendu et les interactions. Le test de maillage à 34 équipements réattribue les identifiants, inverse les extrémités et réordonne les inventaires, puis vérifie les cartes et points de passage correspondants. Les tests à 34 et 240 actifs contrôlent aussi l’ordre d’énumération et la stabilité à niveau sémantique constant.

### Mesures au niveau Détail

V/H/D indique le nombre de liaisons droites verticales, horizontales et diagonales. Le total des liaisons sert de dénominateur pour leurs proportions. Les espacements sont les distances entre les rectangles de deux cartes reliées, relevées au minimum, à la médiane et au maximum. Longueurs et dimensions utilisent les unités du canevas avant zoom. La longueur peinte vient de `getTotalLength()` appliqué aux chemins SVG. Les temps sont des mesures Chromium ponctuelles du calcul, sensibles à la charge de la machine. Les trois niveaux sémantiques de chaque parc figurent dans les relevés. [Référence 1.0.6](docs/recette-archircore-1.0.7/baseline.json) · [Candidat 1.0.7](docs/recette-archircore-1.0.7/candidate.json)

| Parc | Liens | Croisements | Coudes | Droites V/H/D | Canevas et variation de surface | Longueur SVG | Espacements min/méd/max | Calcul (ms) | Captures |
| --- | ---: | ---: | ---: | --- | --- | ---: | --- | ---: | --- |
| C enrichi | 12 | 0 → 0 | 0 → 0 | 2/0/10 → 9/0/3 | 1 370 × 652 → 1 370 × 508 (-22,1 %) | 1 777 → 1 424 | 132/132/163 → 84/84/128 | 4,3 → 30,1 | [Avant](docs/recette-archircore-1.0.7/baseline-parc-c.png) · [Après](docs/recette-archircore-1.0.7/candidate-parc-c.png) |
| Petite entreprise | 15 | 0 → 0 | 0 → 0 | 3/1/11 → 4/1/10 | 1 567 × 1 115 → 1 156 × 1 162 (-23,1 %) | 3 425 → 2 566 | 132/137/531 → 56/162/261 | 3,2 → 69,9 | [Avant](docs/recette-archircore-1.0.7/baseline-petite-entreprise.png) · [Après](docs/recette-archircore-1.0.7/candidate-petite-entreprise.png) |
| PME | 33 | 0 → 0 | 0 → 0 | 6/0/27 → 6/2/25 | 2 778 × 2 996 → 2 016 × 1 986 (-51,9 %) | 18 414 → 12 955 | 112/458/1 369 → 61/322/1 054 | 15,1 → 151,3 | [Avant](docs/recette-archircore-1.0.7/baseline-pme.png) · [Après](docs/recette-archircore-1.0.7/candidate-pme.png) |
| Multisite | 68 | 20 → 7 | 34 → 3 | 8/18/28 → 14/4/48 | 2 972 × 2 204 → 3 532 × 3 596 (+93,9 %) | 29 330 → 35 300 | 46/63/2 242 → 67/382/1 543 | 85,6 → 598,3 | [Avant](docs/recette-archircore-1.0.7/baseline-multisite.png) · [Après](docs/recette-archircore-1.0.7/candidate-multisite.png) |
| Lycée | 118 | 139 → 139 | 75 → 80 | 4/13/71 → 4/13/70 | 4 104 × 2 399 → 4 104 × 2 399 (+0,0 %) | 79 553 → 80 521 | 46/94/3 599 → 46/94/3 599 | 103 → 241,8 | [Avant](docs/recette-archircore-1.0.7/baseline-lycee.png) · [Après](docs/recette-archircore-1.0.7/candidate-lycee.png) |
| Grande infrastructure | 290 | 552 → 549 | 270 → 270 | 0/32/164 → 0/32/164 | 6 478 × 5 070 → 6 514 × 5 034 (-0,2 %) | 286 256 → 290 460 | 46/94/5 486 → 46/94/5 522 | 364,1 → 337,8 | [Avant](docs/recette-archircore-1.0.7/baseline-infrastructure.png) · [Après](docs/recette-archircore-1.0.7/candidate-infrastructure.png) |

Les 33 liens de la PME restent droits et la somme de leurs longueurs baisse d’environ 30 %. Deux liens horizontaux complètent les six verticaux. Le nuage et les deux équipements WAN restent distincts des switches de distribution. Le parc C garde ses 12 liaisons aux trois niveaux. Le gain de lisibilité du Multisite a un coût de surface, avec 13 croisements et 31 coudes en moins en détail. Au Lycée, le détail ajoute cinq coudes au même nombre de croisements, tandis que la vue globale en retire deux. Les grands parcs et maillages restent denses. Ces différences sont à examiner en recette humaine.

### Vue complète

Le défaut est reproductible dans Chromium à 1 366 × 900. Sur C enrichi, le bouton laissait un canevas défilable de 1 713 × 815 px dans une fenêtre de 1 290 × 628 px. Le zoom automatique déclenché par le bouton tient désormais compte des dimensions calculées pour le niveau sémantique. Le parc C tient à cette résolution. À 768 px, le minimum automatique de 60 % préserve la taille des libellés et entraîne encore un défilement horizontal. La PME garde un défilement vertical à 60 % dans les deux gabarits contrôlés. Les scénarios ont testé zoom manuel, recherche, diagnostic, redimensionnement et ouverture d’un groupe quand le niveau en offre. [Avant](docs/recette-archircore-1.0.7/vue-complete-1.0.6-c.png) · [Après](docs/recette-archircore-1.0.7/vue-complete-1.0.7-c.png) · [Mesures](docs/recette-archircore-1.0.7/vue-complete.jsonl)

| Contrat | Preuve |
| --- | --- |
| A01, A02, A07 | Vérification des SVG aux trois niveaux des six parcs et aux huit zooms de régression. Contrôles de bijection, segments superposés, fausses jonctions, cartes tierces, arcs de franchissement et chemins cliquables. Les témoins négatifs restent exécutés. |
| A03, A04, A05 | Déterminisme sur maillages et identifiants réattribués, stabilité au sein d’un niveau, développement des agrégats, restauration du zoom automatique et accès aux détails. |
| A06, A09, A10 | Parcours cuivre, fibre, Wi-Fi, mobile, traits cliquables, recherche et diagnostic. Cartes adaptées aux libellés et aux points de raccordement réellement utilisés. Pictogramme d’imprimante commun aux imprimantes et MFC. |
| A08, A11–A15 | Version 1.0.7, distribution produit et recette alignée, captures et mesures avant/après, conservation des parcs, alignements et compacité évalués. |

[Mesures SVG aux huit zooms](docs/recette-archircore-1.0.7/geometrie-zooms.jsonl)

## Lot B · INT-C13

Le registre crée une réserve cuivre et une réserve LC à l’ouverture d’un parc explicite puis réapprovisionne le support dont le dernier port libre vient d’être raccordé. Une extrémité de câble suffit à occuper un port. Les commandes de raccordement vérifient les connecteurs avant mutation. Les lectures, listes et rafraîchissements consultent uniquement l’état courant. Le débranchement rend le port d’origine disponible et les réserves libres excédentaires restent dans l’inventaire. Les installations utilisant Internet implicite conservent ce mode.

Le registre affiche `Internet / RJ45 (Libre)` et `Internet / LC (Libre)`. Les ports occupés affichent leur nom numéroté stable, suivi du voisin réel ou de la mention « Câble raccordé à une seule extrémité ». L’allocateur WAN historique fournit les domaines. En cas d’épuisement, le raccordement valide est conservé et l’interface signale l’indisponibilité de la réserve concernée. Le test sature les 65 536 emplacements du bloc réel au niveau de l’allocateur et déclenche séparément l’épuisement d’identifiants dans le registre. Il conserve les câbles et les deux domaines déjà provisionnés lors de ce dernier scénario.

La migration réserve les seuls supports manquants et réconcilie la projection DHCP en conservant les configurations et les baux. Les sauvegardes réexportées sont stables à la restauration. Les raccordements, identifiants et domaines préconfigurés des parcs ont gardé leurs valeurs d’origine. Des exports navigateur authentiques de la 1.0.6, parcs A et C enrichi, ont été importés dans la 1.0.7 puis réexportés pour comparer les cordons, les équipements, les domaines existants et les objets réseau, baux compris. Un port libre ne génère aucun trait ArchirCore. [390 px, sombre](docs/recette-archircore-1.0.7/int-c13-390.png) · [1 366 px, clair](docs/recette-archircore-1.0.7/int-c13-1366.png)

## Fichiers modifiés

- Placement et rendu produit dans `src/archir-layout-v1.js`, `archir-track-layout-v1.js`, `archir-branch-layout-v1.js`, `archir-core-v1.js` et `archir-ui-v1.js`.
- Registre, restauration et câblage produit dans `src/asset-profiles.js`, `src/assembly-v1.js`, `src/assembly-cabling-ui-v1.js`, `assembly-park-demo/shared/cabling-visual.js` et `cabling-frontpanel.js`.
- Points d’entrée produit et recette dans `assembly-park-demo/index.html`, `main.js` et `archir-professional-fixture.js`, ainsi que les copies correspondantes sous `recette-internet-v1/`. La préparation des parcs préconnectés conserve la séquence historique de provisionnement de leurs points WAN. Le registre ouvre ensuite les réserves automatiques.
- Tests dans `tests/archir-geometry.test.mjs`, `tests/assembly-internet-reserves.test.mjs`, `tests/browser-archir-geometry.mjs`, `tests/browser-archir-layout-comparison.mjs`, `tests/browser-archir-physical.mjs`, `tests/browser-internet-final.mjs` et `tests-integration/recette-internet-corrections.chromium.cjs`. Les preuves se trouvent dans `docs/recette-archircore-1.0.7/`.

## Campagne locale

| Contrôle | Résultat |
| --- | --- |
| R2D3 `npm test` | **1 018/1 018**, dont les cas dédiés INT-C13 et le test de déterminisme des identités. |
| Identity Access natif `6bbe295aa67fcf4bd782447029153c490821aee8` | Convergence des octets et **12/12** tests d’intégration R2D3. |
| C2-Lab `1795253142e849737f998cd46e98fd0b62f79899` | Convergence A3.4 après synchronisation et **137/137** tests locaux Lab, DNS et Identity Access, dont l’intégration réelle avec le dépôt R2D3 de la mission. |
| Chromium · SVG et comparaison | **18 vues** SVG comparées sur les six parcs, zooms 50, 60, 75, 80, 95, 100, 120 et 150 % dans la régression, dimensions 390, 768, 1 366 et 2 560 px, maillages 34/240 et concentrateur Internet 21 WAN. |
| Chromium · interactions ArchirCore | **6 parcours** à 390, 768 et 1 366 px en clair et sombre, plus le parc dense. Après adaptation des assertions au zoom « Vue complète » calculé, document, zoom manuel, sélections et interactions passent. |
| Chromium · INT-C13 et IPv4 | Quatre raccordements consécutifs (deux cuivre et deux LC) par thème testé, sur 390 px en sombre et 1 366 px en clair. Vérifications du WAN, du bridge, de PAT, des bornes numériques et des champs IPv4 sur switch, AP et NetCam. |
| Chromium · historique | Le sélecteur « Bail DHCP WAN » échoue sur la base. L’assertion rénovée compare les cinq champs effectifs au tableau WAN et vérifie leur désactivation en DHCP. Les parcs A et B passent. Le parcours C s’arrête ensuite sur le sélecteur historique « WAN IPv4 » dans `#admin dl div`. Reproduit sur la base avec la seule assertion DHCP adaptée. Les contrôles suivants de ce script, dont le parc dense, restent non exécutés par ce script. Le parc dense a été rejoué dans la suite ArchirCore dédiée. |

Les gabarits choisis couvrent le tactile étroit, la tablette et l’ordinateur. Les combinaisons supplémentaires de résolutions et thèmes, Firefox et WebKit, la campagne GitHub Actions et la recette humaine restent à réaliser. Le signalement initial lié au cache Firefox reste sans confirmation spécifique. Les filtres de workflow et l’indication `[skip ci]` ont permis de publier sans campagne. Les deux branches affichent zéro exécution GitHub Actions.

Les mesures se reproduisent avec `tests/browser-archir-layout-comparison.mjs`, `ARCHIR_AUTO_ONLY=1`, `ARCHIR_BASE_URL`, `ARCHIR_SCREENSHOTS` et `CHROMIUM_EXECUTABLE`. Pour la base, servir le SHA contractuel et choisir `ARCHIR_BENCHMARK=baseline`. Pour la livraison, servir la branche de mission. La vérification des modules communs compare leurs octets entre produit et banc et contrôle la distribution du registre partagé avec le Lab.

## Recette humaine

Les liens en ligne affichent le commit produit public via raw.githack.com. À l’écran d’information du service, sélectionner **Open the page**. Pour une recette locale, télécharger l’archive, l’extraire, puis exécuter `python3 -m http.server 8766` depuis la racine extraite. GitHub Pages sert la branche `main`. [Archive ZIP de la livraison](https://github.com/chaoli22000bzh/R2D3/archive/refs/heads/fix/codex-archir-107-internet-ports.zip)

| Parc | Aperçu en ligne | URL après démarrage local |
| --- | --- | --- |
| C enrichi | [Ouvrir en ligne](https://raw.githack.com/chaoli22000bzh/R2D3/ebc545e6b70ca959cc51de049871882afe577054/recette-internet-v1/assembly-park-demo/index.html?internet=1&parc=C&enrichi=1) | [Ouvrir en local](http://127.0.0.1:8766/recette-internet-v1/assembly-park-demo/?internet=1&parc=C&enrichi=1) |
| Petite entreprise | [Ouvrir en ligne](https://raw.githack.com/chaoli22000bzh/R2D3/ebc545e6b70ca959cc51de049871882afe577054/recette-internet-v1/assembly-park-demo/index.html?archir=petite-entreprise) | [Ouvrir en local](http://127.0.0.1:8766/recette-internet-v1/assembly-park-demo/?archir=petite-entreprise) |
| PME · INT-C13 | [Ouvrir en ligne](https://raw.githack.com/chaoli22000bzh/R2D3/ebc545e6b70ca959cc51de049871882afe577054/recette-internet-v1/assembly-park-demo/index.html?archir=pme) | [Ouvrir en local](http://127.0.0.1:8766/recette-internet-v1/assembly-park-demo/?archir=pme) |
| Multisite | [Ouvrir en ligne](https://raw.githack.com/chaoli22000bzh/R2D3/ebc545e6b70ca959cc51de049871882afe577054/recette-internet-v1/assembly-park-demo/index.html?archir=multisite) | [Ouvrir en local](http://127.0.0.1:8766/recette-internet-v1/assembly-park-demo/?archir=multisite) |
| Lycée | [Ouvrir en ligne](https://raw.githack.com/chaoli22000bzh/R2D3/ebc545e6b70ca959cc51de049871882afe577054/recette-internet-v1/assembly-park-demo/index.html?archir=lycee) | [Ouvrir en local](http://127.0.0.1:8766/recette-internet-v1/assembly-park-demo/?archir=lycee) |
| Grande infrastructure | [Ouvrir en ligne](https://raw.githack.com/chaoli22000bzh/R2D3/ebc545e6b70ca959cc51de049871882afe577054/recette-internet-v1/assembly-park-demo/index.html?archir=infrastructure) | [Ouvrir en local](http://127.0.0.1:8766/recette-internet-v1/assembly-park-demo/?archir=infrastructure) |

1. Dans le parc PME, ouvrir **Câblage**. La carte Internet présente une réserve RJ45 et une réserve LC.
2. Sur **Accès 1**, sélectionner **GE20**, puis **Internet / RJ45 (Libre)**. Vérifier le voisin affiché sur le port occupé et la présence immédiate d’un autre RJ45 libre. Refaire une fois avec **GE21**.
3. Raccorder **LC10** puis **LC11** à deux réserves LC successives. Vérifier que la réserve RJ45 est toujours disponible.
4. Sur un cordon relié à Internet, débrancher le côté équipement. Le port Internet indique le raccordement d’une seule extrémité et la liaison disparaît de la carte. Rebrancher, exporter et restaurer le parc. Les libellés occupés et les réserves restent disponibles.

La campagne de coordination et la recette humaine restent ouvertes.
