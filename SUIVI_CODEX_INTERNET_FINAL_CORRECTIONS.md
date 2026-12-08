# R2D3 · Corrections finales Internet V1

6 décembre 2026. La recette locale a validé les invariants géométriques sur les topologies exécutées. Les maillages restent chargés et la recette visuelle humaine d’ArchirCore reste ouverte.

## Reproduction sur la base de départ

Les modules ArchirCore 1.0.4 de la base imposée ont été rejoués dans Chromium avec les fixtures Internet. Sur le parc A à 1 366 px, deux tracés partageaient **138 unités de canevas** à 75, 80 et 95 %. La géométrie changeait aussi entre 100, 120 et 150 %, alors que le niveau sémantique restait « Détail ».

Sur le parc C, le scénario reproduit ajoute les raccordements SRV-DNS–BOX01, SW-L3–BOX01, PC01–SW-L3 et AP01–SW-L3. À 768 px, le passage de 80 à 95 % redessinait les tracés dans le même niveau sémantique. À 95 %, les cordons de VPN-INTERNE–BOX01 et VPN-PUBLIC–Internet partageaient **69 unités**. La mesure a relevé cinq contacts d’extrémité ou de coude sur un tracé étranger, y compris les contacts aux bornes du segment partagé. À 390 px, ces défauts apparaissaient dès 75 %.

L’algorithme partait du centre des cartes. Son repli sur la grille fixait les voies à la moitié des gouttières, sans réservation par cordon. Le score de placement ignorait certains contacts et n’imposait aucun invariant au routage final. La largeur utilisée pour choisir le nombre de colonnes était divisée par le zoom. Les segments devenaient alors colinéaires ou changeaient de trajet lors d’un simple changement d’échelle. [Mesures de la base](docs/recette-archircore/geometrie-reference.jsonl)

## Architecture

- `archir-core-v1.js` projette les actifs, les ports, les cordons et les associations observées. La projection sémantique conserve les arêtes d’origine de chaque agrégat et les arêtes internes de chaque groupe. Les concentrateurs restent visibles, y compris en vue globale.
- `archir-layout-v1.js` place les composantes par voisinage à partir de leurs nœuds de plus fort degré. Les identifiants stables départagent les égalités. Le routeur graphique réserve les ancrages sur les contours et les voies orthogonales avant de tracer. Il réutilise une voie seulement lorsque les intervalles sont disjoints et séparés. Les voies de transit verticales passent entre les colonnes de cartes.
- Les intersections transversales interrompent le trait vertical sur 14 unités, aux mêmes coordonnées pour la consultation, les diagnostics et la zone de sélection. Le SVG contient une description de cette convention. Le canevas défile horizontalement et verticalement selon l’espace requis.
- `archir-ui-v1.js` gère les contrôles, le rendu et les sélections. Le zoom transforme l’échelle de la géométrie mémorisée pour le niveau courant. Les visuels, les listes et les libellés de ports continuent à lire l’état de l’assemblage.
- Le routage spécialisé est implémenté en JavaScript dans le projet et fonctionne hors ligne avec ses ressources locales. Les voies réservées donnent des invariants vérifiables sur le SVG et préservent les interactions existantes. Aucune dépendance graphique externe n’a été ajoutée.

## Résultats par exigence

| Exigence | Preuves locales et réserves |
| --- | --- |
| A01 · Vérité topologique | Projection par identités de ports et de cordons, incluant passifs et isolés. Dans les parcs A et C, les assertions vérifient le raccordement Internet–BOX01 et l’absence de raccordement direct Internet–PC01. Cuivre et LC continus, radio effective en pointillé. Les VPN restent dans leur vue logique. Les accès WAN implicites historiques des anciens registres restent projetés comme accès virtuels. |
| A02 · Géométrie | Dans les fixtures exécutées, zéro segment superposé, faux contact, ancrage partagé, carte traversée ou carte superposée. Chaque croisement mesuré porte une interruption sur un des traits. Le découpage est repris par le tracé cliquable. Les maillages restent visuellement chargés. |
| A03 · Placement | Placement par voisinage, degrés et identifiants stables. La géométrie est identique après inversion de l’ordre des actifs, des liaisons et des composantes dans les tests de maillage. |
| A04 · Zoom | 50, 60, 75, 80, 95, 100, 120 et 150 %. Comparaison des rectangles et chemins SVG à niveau sémantique constant. Zoom manuel gardé après redimensionnement, détail ouvert depuis un groupe conservé, Vue complète rétablit l’automatisme, efface le diagnostic et la recherche et ramène le canevas à l’origine. |
| A05 · Regroupement | Liste des membres et nombre de liens internes, accès au détail, supports et multiplicités des agrégats. Les tests comparent les identités avant et après projection. La vue globale garde les switches et les AP visibles. Cette règle réduit la compression sur les sites riches en infrastructure. |
| A06 · Interactions | Chromium couvre recherche, ouverture d’un groupe, continuité, rupture/reprise, accès à un cordon libre, association Wi-Fi, sauvegarde/restauration, ouverture des ports Internet et maintien des sélections. Les libellés Internet suivent le voisin réel, son renommage et le débranchement. L’activation SIM crée un trait radio effectif. |
| A07 · Vérification | Le vérificateur lit les rectangles et les commandes SVG effectivement rendus. Il contrôle la bijection avec la projection, les extrémités, la séparation entre cartes et traits, les intersections et les interruptions. Les tests négatifs injectent un faux bus, une fausse jonction, une carte traversée, une carte superposée, une mauvaise extrémité et une zone cliquable divergente. Les quatre gabarits et les deux thèmes sont couverts par échantillonnage. |
| A08 · Livraison | Deux branches `fix/codex-internet-final-corrections` publiées. Base R2D3 `e9ffd44` et correctif importmap isolé vérifié par son blob `c7b8f695645e2be3d04b9c12545b280d8d863daf`. Base C2-Lab `0d870d2`. Les fichiers d’administration réellement partagés ont été synchronisés. |

### Mesures après correction

| Fixture | Cartes en détail | Liaisons | Croisements avec interruption | Anomalies géométriques |
| --- | ---: | ---: | ---: | ---: |
| Parc A | 13 | 8 | 2 | 0 |
| Parc C avec raccordements ajoutés | 12 | 9 | 2 | 0 |
| Internet avec 21 raccordements | 29 | 24 | 43 | 0 |
| Maillage 34 actifs | 34 | 69 | 324 | 0 |
| Maillage 240 actifs | 240 | 447 | 1 315 | 0 |

La marge contrôlée entre un trait et une carte tierce est de 3 unités de canevas. Le vérificateur compare exactement les coordonnées produites sur la grille. Le calcul du routage seul a pris environ 6 ms pour le maillage de 34 actifs et 50 ms pour celui de 240 actifs lors de l’exécution ciblée Node. Pendant l’exécution concurrente de la campagne, les mêmes mesures ont atteint 63 et 148 ms. Ces mesures excluent l’assemblage du parc et le coût de peinture du navigateur. Les essais Chromium ont vérifié le rendu et le changement de zoom.

[Mesures Chromium par zoom](docs/recette-archircore/geometrie-cr-zooms.jsonl)

### Captures PNG

- Parc A — [base à 75 %](docs/recette-archircore/avant-A-1366-75.png), [corrigé à 60 %](docs/recette-archircore/parc-A-1366-60.png), [100 % sur ordinateur](docs/recette-archircore/parc-A-1366-100.png), [100 % sur smartphone](docs/recette-archircore/parc-A-390-100.png), [150 %](docs/recette-archircore/parc-A-1366-150.png).
- Parc C — [base à 95 % sur tablette](docs/recette-archircore/avant-C-768-95.png), [corrigé à 100 %](docs/recette-archircore/parc-C-768-100.png), [150 %](docs/recette-archircore/parc-C-768-150.png), [100 % sur grand écran](docs/recette-archircore/parc-C-2560-100.png).
- Concentrateur Internet à 21 raccordements — [100 %](docs/recette-archircore/internet-21-wan-100.png), [150 %](docs/recette-archircore/internet-21-wan-150.png).
- Maillages — [34 actifs à 60 %](docs/recette-archircore/maillage-34-60.png), [34 actifs à 100 %](docs/recette-archircore/maillage-34-100.png), [240 actifs à 60 %](docs/recette-archircore/maillage-240-60.png), [240 actifs à 150 %](docs/recette-archircore/maillage-240-150.png). Les captures montrent la portion visible du canevas défilant.
- PAT box — [smartphone, thème sombre](docs/recette-archircore/pat-box-390.png).

## Résultats INT-C07 à INT-C12

| Correction | Résultat |
| --- | --- |
| INT-C07 | Les éditeurs du routeur, de la box, du switch, de l’AP et de la NetCam partagent les mêmes cinq champs en DHCP et en statique. Le masque de l’AP conserve sa notation. Les baux restent en lecture seule et la bascule restaure le brouillon statique de la session d’édition. Le panneau générique utilise la même logique de bascule. Le mobile reste piloté par la SIM et présente l’IPv4/préfixe exposés. Les imprimantes et MFC ont été vérifiés sans ajouter de formulaire dédié. En bridge, les champs WAN de la box sont vides et le mode mémorisé est indiqué séparément. |
| INT-C08 | Les options Internet affichent le port et son voisin physique, ou « Libre », avec sélection par ID. Chromium couvre ajout d’un point libre, renommage du voisin et débranchement en conservant la sélection. |
| INT-C09 | Nouveau tracé publié, invariants géométriques validés sur les jeux exécutés. Les maillages de 34 et 240 actifs nécessitent une appréciation visuelle de l’enseignant. |
| INT-C10 | PAT box et routeur conservent leurs données. Le tableau défile sur écran étroit, le libellé WAN est court et l’état est entier. La connexion Internet demeure décrite à partir de l’observation existante. |
| INT-C11 | Chevrons masqués sur les champs numériques des formulaires réseau, avec type, bornes et clavier numérique ou décimal conservés. Chromium vérifie 65 535 accepté et 65 536 refusé. |
| INT-C12 | Aucun correctif moteur. Le contrat A2.2 distingue absence de configuration et mode DHCP enregistré. A2.3 prévoit une acquisition et une APIPA du Core sur absence de réponse prouvée, sans mutation à la lecture. Le test du PC neuf vérifie LAN1 et WIFI1 sans IPv4, le refus d’une requête avant configuration, l’APIPA sur demande Ethernet isolée après configuration et le refus sur Wi-Fi non associé. Les tests existants couvrent bail valide conservé, expiration, association, unicité par domaine et épuisement. |

## Campagne locale

| Domaine | Résultat |
| --- | --- |
| R2D3 Node | **1 012 / 1 012**, puis revalidation ciblée box et vérificateur après les derniers ajustements |
| Identity Access natif, distribution `6bbe295` | Convergence + **12 / 12** |
| C2-Lab Node et intégration avec les sources R2D3 | Convergence Lab + **150 / 150** |
| Chromium ArchirCore, géométrie | A et C, quatre gabarits, huit zooms, maillages de 34 et 240 actifs aux huit zooms, 21 raccordements WAN à 60, 95, 100 et 150 %, contrôles des ports Internet et du mobile |
| Chromium ArchirCore, interactions | Six parcours appareil/thème et un parc dense historique |
| Chromium Interface Internet et Lab | Routeur et box en conditions assemblées à 390 et 1 366 px, IPv4 de gestion et NetCam, PAT et bornes, écrans locaux switch et routeur du Lab |

Les tests Chromium s’exécutent contre un serveur HTTP local. Les scripts `tests/browser-archir-geometry.mjs`, `tests/browser-archir-physical.mjs` et `tests/browser-internet-final.mjs` acceptent `CHROMIUM_EXECUTABLE` et `ARCHIR_SCREENSHOTS`. Utiliser `ARCHIR_BASE_URL` pour géométrie et formulaires, et `ARCHIR_URL` pour le scénario d’interactions.

## Commits et limites

- R2D3 [`aca65cc`](https://github.com/chaoli22000bzh/R2D3/commit/aca65cc) · importmap exact.
- R2D3 [`8c1eb07`](https://github.com/chaoli22000bzh/R2D3/commit/8c1eb07) · tracé ArchirCore, ports Internet et vérificateur.
- R2D3 [`c1c3b43`](https://github.com/chaoli22000bzh/R2D3/commit/c1c3b43) · formulaires IPv4, PAT, vérification APIPA et contrôles Chromium complémentaires.
- C2-Lab [`83c020b`](https://github.com/chaoli22000bzh/C2-Lab/commit/83c020b) · formulaires partagés et PAT.

Les preuves couvrent les graphes exécutés et les variantes décrites. Le nombre de croisements reste élevé dans les maillages artificiels et le canevas nécessite du défilement. La disposition optimise la proximité locale et réutilise les voies disponibles. Elle ne recherche pas un minimum global de croisements. Les preuves et la revue visuelle restent des étapes distinctes. La campagne globale et la validation humaine définitive relèvent de la coordination. Les workflows des deux dépôts sont intacts et aucune PR ni fusion n’a été créée.
