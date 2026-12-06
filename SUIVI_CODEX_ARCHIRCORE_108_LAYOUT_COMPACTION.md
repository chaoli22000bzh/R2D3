# ArchirCore 1.0.8 · Compaction et alignements

La vue globale occupe de 28 % à 61 % moins d’aire sur quatre des six parcs. À 50 %, la PME tient dans la fenêtre et les deux liaisons signalées autour de Distribution 2 sont verticales. Les 18 comparaisons par niveau conservent les nombres de croisements et de coudes.

## Révisions

- Base 1.0.7 sur `fix/codex-archir-107-internet-ports`, commit [`6c5f2271c907eec90f12e3701115e796efe3e649`](https://github.com/chaoli22000bzh/R2D3/commit/6c5f2271c907eec90f12e3701115e796efe3e649).
- Variante sur [`fix/codex-archir-108-layout-compaction`](https://github.com/chaoli22000bzh/R2D3/tree/fix/codex-archir-108-layout-compaction). Le code et les contrôles sont dans le commit [`d748cebdde1f50ebf20873f73a4200ffd4fa78c5`](https://github.com/chaoli22000bzh/R2D3/commit/d748cebdde1f50ebf20873f73a4200ffd4fa78c5). Le commit suivant ajoute ce rapport et ses preuves.
- Publication limitée à la nouvelle branche, sans fusion ni exécution GitHub Actions.

## Choix de placement

Le choix de placement de la 1.0.7 fournit la solution de référence. Sur les graphes éligibles, le moteur rapproche les cartes indépendamment sur les deux axes, garde leurs dimensions et préserve le dégagement entre cartes voisines. Un nouveau routage passe par les contrôles d’ancrage, de traversée et de croisement existants. Sur le tracé de secours, le moteur essaie deux espacements plus courts entre pistes dans la limite de 120 liaisons.

Le choix final compare les croisements et les coudes en priorité, puis la longueur, l’aire et l’écart aux axes des liaisons droites. Toute variante qui augmente une dimension, la longueur totale, les croisements, les coudes ou les coudes évitables cède la place à la référence. Le choix reste déterministe. Les tests emploient les parcs existants tels quels.

## Mesures comparatives

Chromium 156, fenêtre de 1 366 × 900 px, zoom du navigateur à 100 % et curseur ArchirCore aux valeurs indiquées. Les cellules indiquent 1.0.7 → 1.0.8 ou une seule valeur si elle est commune. Les dimensions sont celles du SVG à l’échelle logique. La longueur logique cumule les segments des routes avant les arcs et interruptions de croisement. Le débordement est mesuré dans le panneau du schéma, après application du zoom. [Relevés complets](docs/recette-archircore-1.0.8/mesures.json)

### Vue globale à 50 %

| Parc | Canevas (px) | Aire (px²) | Croisements | Coudes | Longueur logique (px) | Diagonales directes | Débordement H × V à 50 % (px) |
|---|---:|---:|---:|---:|---:|---:|---:|
| C enrichi | 1 370 × 508 → 1 370 × 340 | 695 960 → 465 800 | 0 | 0 | 1 424 → 561 | 3 | 0 × 0 |
| Petite entreprise | 867 × 992 → 599 × 617 | 860 064 → 369 583 | 0 | 0 | 894 → 363 | 3 → 0 | 0 × 0 |
| PME | 1 157 × 1 292 → 744 × 792 | 1 494 844 → 589 248 | 0 | 0 | 2 824 → 1 297 | 8 → 1 | 0 × 18 → 0 × 0 |
| Multisite | 3 075 × 1 110 → 2 602 × 944 | 3 413 250 → 2 456 288 | 0 | 2 | 11 991 → 11 194 | 22 → 19 | 248 × 0 → 11 × 0 |
| Lycée | 4 434 × 1 527 | 6 770 718 | 120 | 74 | 63 724 | 1 | 927 × 136 |
| Grande infrastructure | 6 810 × 3 006 | 20 470 860 | 549 | 270 | 246 368 | 0 | 2 115 × 875 |

À 85 %, le niveau **Groupes** donne la même géométrie logique pour ces six parcs dans chacune des versions.

### Détail à 100 %

| Parc | Canevas (px) | Aire (px²) | Croisements | Coudes | Longueur logique (px) | Diagonales directes |
|---|---:|---:|---:|---:|---:|---:|
| C enrichi | 1 370 × 508 → 1 370 × 340 | 695 960 → 465 800 | 0 | 0 | 1 424 → 561 | 3 |
| Petite entreprise | 1 156 × 1 162 → 798 × 720 | 1 343 272 → 574 560 | 0 | 0 | 2 566 → 1 224 | 10 → 6 |
| PME | 2 016 × 1 986 | 4 003 776 | 0 | 0 | 12 955 | 25 |
| Multisite | 3 532 × 3 596 | 12 701 072 | 7 | 3 | 35 352 | 48 |
| Lycée | 4 104 × 2 399 | 9 845 496 | 139 | 80 | 81 535 | 70 |
| Grande infrastructure | 6 514 × 5 034 | 32 791 476 | 549 | 270 | 294 464 | 164 |

### Lecture des captures à 50 %

- **C enrichi** perd 168 px de hauteur logique et conserve ses 12 liaisons droites sans croisement. Le nuage Internet garde sa largeur et les cartes sont moins espacées verticalement.
- **Petite entreprise** passe de trois diagonales directes à zéro. Les onze cartes restent visibles dans la fenêtre, avec des branches plus courtes.
- **PME** passe de huit diagonales directes à une. Le panneau ne demande plus de défilement vertical et la borne Wi-Fi ainsi que son terminal sont visibles dans la fenêtre.
- **Multisite** passe de 248 à 11 px de débordement horizontal. Les cartes tiennent dans la capture et le débordement résiduel correspond à la marge droite. Depuis **Distribution 2**, les liaisons vers **Accès Internet 2** et **2 équipements** sont verticales, sur deux ancrages distincts. La liaison vers **Accès 5** reste diagonale. Les deux coudes du parc sont conservés sans croisement.
- **Lycée et grande infrastructure** conservent leur géométrie. Les deux parcs demandent encore du défilement horizontal et vertical. Sur l’infrastructure, le vérificateur dénombre toujours 18 coudes évitables en vue globale et 8 en détail.

Le détail de la PME et du multisite reste aussi étendu qu’en 1.0.7. La recherche de placements supplémentaires a un coût sur les vues éligibles. Les temps des relevés sont indicatifs et aucune mesure de latence contrôlée n’a été réalisée.

## Vérifications locales

- **Node, 18 tests réussis** avec `node --test tests/archir-core-v1.test.mjs tests/archir-geometry.test.mjs`. Contrôles de continuité physique, de géométrie, de déterminisme et de zoom sémantique, dont les maillages de 34 et 240 actifs.
- **Chromium, 36 vues SVG** pour les deux versions, à 50, 85 et 100 %. Vérification des liaisons attendues, des ancrages et des jonctions, des cartes traversées et des croisements figurés. Les cinq premiers parcs ont été rejoués après l’ajustement final des facteurs de compaction. L’infrastructure a été mesurée lors de la comparaison groupée. Avec 131 à 290 liaisons visibles, elle reste au-delà du seuil de ces variantes.
- **Chromium, 7 parcours physiques** sur l’interface produit. Ordinateur, tablette et smartphone en clair et sombre, puis parc de 34 équipements. Contrôles du Wi-Fi pointillé, des regroupements, de la continuité et du retour à **Vue complète**. Le banc vérifie aussi le retour à **Vue complète** à 768 px pour C enrichi et la PME.
- Les modules ArchirCore changés sont identiques entre la racine produit et le banc. La recette humaine reste à la coordination.

Le script `tests/browser-archir-layout-comparison.mjs` produit les mesures et les captures. Depuis le checkout 1.0.8, avec Playwright installé et les deux révisions servies sur des URL distinctes, exécuter la commande pour chacune en remplaçant l’adresse, le libellé et le dossier de captures.

```sh
ARCHIR_BASE_URL=http://127.0.0.1:8766/archir-107/ ARCHIR_AUTO_ONLY=1 \
  ARCHIR_BENCHMARK=baseline ARCHIR_SCREENSHOTS=./preuves-107 CHROMIUM_EXECUTABLE=/usr/bin/chromium \
  node tests/browser-archir-layout-comparison.mjs
```

## Recette visuelle

Les douze adresses répondent et servent la version attendue. Les deux vues multisite ont été ouvertes à 50 % dans Chromium depuis les liens publics.

| Parc | ArchirCore 1.0.7 | ArchirCore 1.0.8 | Captures à 50 % |
|---|---|---|---|
| C enrichi | [Ouvrir 1.0.7](https://rawcdn.githack.com/chaoli22000bzh/R2D3/6c5f2271c907eec90f12e3701115e796efe3e649/recette-internet-v1/assembly-park-demo/index.html?internet=1&parc=C&enrichi=1) | [Ouvrir 1.0.8](https://rawcdn.githack.com/chaoli22000bzh/R2D3/d748cebdde1f50ebf20873f73a4200ffd4fa78c5/recette-internet-v1/assembly-park-demo/index.html?internet=1&parc=C&enrichi=1) | [1.0.7](docs/recette-archircore-1.0.8/107-parc-c-50.png) · [1.0.8](docs/recette-archircore-1.0.8/108-parc-c-50.png) |
| Petite entreprise | [Ouvrir 1.0.7](https://rawcdn.githack.com/chaoli22000bzh/R2D3/6c5f2271c907eec90f12e3701115e796efe3e649/recette-internet-v1/assembly-park-demo/index.html?archir=petite-entreprise) | [Ouvrir 1.0.8](https://rawcdn.githack.com/chaoli22000bzh/R2D3/d748cebdde1f50ebf20873f73a4200ffd4fa78c5/recette-internet-v1/assembly-park-demo/index.html?archir=petite-entreprise) | [1.0.7](docs/recette-archircore-1.0.8/107-petite-entreprise-50.png) · [1.0.8](docs/recette-archircore-1.0.8/108-petite-entreprise-50.png) |
| PME | [Ouvrir 1.0.7](https://rawcdn.githack.com/chaoli22000bzh/R2D3/6c5f2271c907eec90f12e3701115e796efe3e649/recette-internet-v1/assembly-park-demo/index.html?archir=pme) | [Ouvrir 1.0.8](https://rawcdn.githack.com/chaoli22000bzh/R2D3/d748cebdde1f50ebf20873f73a4200ffd4fa78c5/recette-internet-v1/assembly-park-demo/index.html?archir=pme) | [1.0.7](docs/recette-archircore-1.0.8/107-pme-50.png) · [1.0.8](docs/recette-archircore-1.0.8/108-pme-50.png) |
| Multisite | [Ouvrir 1.0.7](https://rawcdn.githack.com/chaoli22000bzh/R2D3/6c5f2271c907eec90f12e3701115e796efe3e649/recette-internet-v1/assembly-park-demo/index.html?archir=multisite) | [Ouvrir 1.0.8](https://rawcdn.githack.com/chaoli22000bzh/R2D3/d748cebdde1f50ebf20873f73a4200ffd4fa78c5/recette-internet-v1/assembly-park-demo/index.html?archir=multisite) | [1.0.7](docs/recette-archircore-1.0.8/107-multisite-50.png) · [1.0.8](docs/recette-archircore-1.0.8/108-multisite-50.png) |
| Lycée | [Ouvrir 1.0.7](https://rawcdn.githack.com/chaoli22000bzh/R2D3/6c5f2271c907eec90f12e3701115e796efe3e649/recette-internet-v1/assembly-park-demo/index.html?archir=lycee) | [Ouvrir 1.0.8](https://rawcdn.githack.com/chaoli22000bzh/R2D3/d748cebdde1f50ebf20873f73a4200ffd4fa78c5/recette-internet-v1/assembly-park-demo/index.html?archir=lycee) | [1.0.7](docs/recette-archircore-1.0.8/107-lycee-50.png) · [1.0.8](docs/recette-archircore-1.0.8/108-lycee-50.png) |
| Grande infrastructure | [Ouvrir 1.0.7](https://rawcdn.githack.com/chaoli22000bzh/R2D3/6c5f2271c907eec90f12e3701115e796efe3e649/recette-internet-v1/assembly-park-demo/index.html?archir=infrastructure) | [Ouvrir 1.0.8](https://rawcdn.githack.com/chaoli22000bzh/R2D3/d748cebdde1f50ebf20873f73a4200ffd4fa78c5/recette-internet-v1/assembly-park-demo/index.html?archir=infrastructure) | [1.0.7](docs/recette-archircore-1.0.8/107-infrastructure-50.png) · [1.0.8](docs/recette-archircore-1.0.8/108-infrastructure-50.png) |

1. Ouvrir les deux liens du même parc et choisir **Open the page** à l’écran d’information de raw.githack. Garder la même taille de fenêtre. La référence des captures est de **1 366 × 900 px**, avec le zoom du navigateur à **100 %**.
2. Régler **Zoom graphique** à **50 %** dans chaque onglet et partir du coin supérieur gauche du schéma. Relever le défilement nécessaire, puis comparer la lisibilité des groupes et la direction des liaisons autour des concentrateurs.
3. Sur le multisite, repérer **Distribution 2** et suivre ses liaisons vers **Accès Internet 2** et **2 équipements**. Sur C enrichi, contrôler les liaisons directes. Passer ensuite à **85 %** et **100 %**, puis comparer le retour via **Vue complète**.

Pour une recette hors du CDN, extraire chaque archive dans un dossier distinct et lancer `python3 -m http.server 8766` depuis leur dossier parent. Ouvrir `recette-internet-v1/assembly-park-demo/` de chaque copie et reprendre le paramètre du parc dans le tableau. [Archive 1.0.7](https://github.com/chaoli22000bzh/R2D3/archive/6c5f2271c907eec90f12e3701115e796efe3e649.zip) · [Archive 1.0.8](https://github.com/chaoli22000bzh/R2D3/archive/d748cebdde1f50ebf20873f73a4200ffd4fa78c5.zip)
