# Suivi des corrections de recette Internet V1

6 décembre 2026. Branche `fix/codex-internet-recette-corrections` dans R2D3 et C2-Lab. R2/D3 restent ouverts jusqu’à la recette finale coordonnée.

## Révisions

| Dépôt | Commit | Contenu |
| --- | --- | --- |
| R2D3 | `576ff6e52c833a76a1c8d527fa47f625dbdb47e8` | Base demandée |
| R2D3 | `f24a7c0` | Correctif importmap isolé de `4e7d811`. Blob vérifié `10de8bc682eca81be705f5d9d2532217b4f10471` |
| R2D3 | `19bb1f4` | Moteurs, interfaces du parc et régressions Node |
| R2D3 | `af044b0` puis `13477de` | Reprise du banc depuis `fed82f9`, adaptation des parcs et contrôle Chromium ciblé |
| R2D3 | `766e6dc` | Stabilisation du zoom adaptatif et mise à jour de la recette physique ArchirCore |
| C2-Lab | `0d870d2f57b10005e4e502177f85e209e510108f` | Registre et interfaces routeur/PAT synchronisés depuis la base `c742c67` |

Les modifications sont limitées aux branches correctives. Les workflows de la recette précédente restent hors de ces commits.

## Modifications et preuves

| Correction | Modification | Preuve et point de revalidation |
| --- | --- | --- |
| **INT-C01** | La synthèse et l’éditeur du routeur lisent les valeurs du bail WAN effectif dans l’état partagé. Chaque interface affiche l’IPv4, le préfixe, la passerelle et les DNS lorsque le Core a un bail. L’éditeur garde la saisie statique distincte. | Node vérifie deux WAN, dont un sans bail, ainsi que la conservation du bail après coupure et reconnexion. Chromium vérifie la synthèse et l’éditeur du parc A. Rejouer le passage DHCP → statique → DHCP dans l’administration du parc A. |
| **INT-C02** | Les parcs A, B et C et le diagnostic restent dans `recette-internet-v1`. Les sélecteurs Source/Destination conservent leurs identifiants. Le panneau appelle les commandes et requêtes assemblées pour le ping, le HTTP et l’état du service. | Chromium vérifie dans A le ping cuivre → LC et HTTP, puis le passage succès → échec → succès lors de l’arrêt et de la remise en service. Les exports des trois parcs ont été réimportés avec confirmation après rechargement. Reprendre le tableau T01 à T10 du suivi enseignant dans la recette finale. |
| **INT-C03** | Les nouveaux parcs assemblés emploient des cordons RJ45 ou LC et des ports Internet persistants. Le WAN RJ45 de la box est câblable. En bridge, LAN 1 traverse le WAN et utilise l’accès réel. Le Core demeure l’autorité DHCP. Les points mobiles sont dérivés de l’identité de l’interface SIM et ArchirCore représente la liaison effective en pointillés. | Node vérifie NAT, débranchement, reprise du bail, séparation des accès RJ45/LC, passage LAN 1 et restauration en bridge. Chromium vérifie le PAT TCP `6500` et le refus sur `6501`, le VPN site à site du parc B, les SIM 4G/5G/6G et le VPN nomade par PAT du parc C. Les sauvegardes historiques et les laboratoires autonomes de box conservent leur mode de compatibilité. Pour le modèle explicite, partir d’un nouveau parc ou de A/B/C et refaire les essais WAN statique et coupure/reprise. |
| **INT-C04** | Le placement favorise la centralité des actifs selon leurs connexions. Les liaisons qui rencontrent le rectangle d’un tiers passent par les couloirs de la grille. Le zoom automatique et « Vue complète » utilisent la taille et la topologie du parc ainsi que les dimensions du canevas. Une modification manuelle reste applicable au redimensionnement. | Node vérifie le placement central, le détour d’un équipement et un parc de 240 actifs. Chromium couvre le petit parc, un parc dense, 390/800/1280 px et les schémas clair et sombre. La revue visuelle sur les appareils du coordinateur reste à réaliser. |
| **INT-C05** | Tri alphabétique français appliqué aux listes d’équipements sur des copies de présentation. Les valeurs d’option continuent d’utiliser les IDs. Les listes d’interfaces gardent leur ordre propre à l’actif. | Chromium vérifie l’ordre dans le diagnostic A/B/C, le renommage dans A, la conservation de la sélection par ID au renommage et la restauration du nouveau nom. Revalider les sélecteurs d’administration, de services et de stockage avec des homonymes. |
| **INT-C06** | Le champ Port distant du VPN nomade et les champs numériques PAT et VPN serveur disposent d’une largeur pour cinq chiffres. Les bornes de validation restent de 1 à 65535. | Chromium vérifie les valeurs `37114`, `37115` et `65535` dans le champ distant à 390 px, ainsi que le refus sur `37114` et la connexion sur `37115` pour la publication PAT du parc C. La revue visuelle des champs serveur PAT/VPN complète cette preuve. |

Le plan automatique `92.64.0.0/12`, le plan statique et les tables MAC/OUI sont conservés. Les arbitrages historiques ouverts restent du ressort de la coordination. La couverture locale porte sur les parcours cités et la campagne Chromium globale relève du coordinateur.

## Campagne locale groupée

| Campagne | Commande ou parcours | Résultat |
| --- | --- | --- |
| R2D3 Node 24.22.3 | `npm test` | **1010/1010** |
| Identity Access | `IDENTITY_ACCESS_SOURCE_ROOT=../C2-Lab/identity-access-v1 node --test tests-integration/identity-access.test.mjs` | **12/12** |
| C2-Lab Node 24.22.3 | `node --test r2d3-v1/*.test.mjs tests/*.test.mjs` | **94/94** |
| Empreintes A3.4 | `node tests/convergence-a34.mjs native ../C2-Lab` et `node tests/convergence-a34.mjs lab ../C2-Lab` | **2 contrôles conformes** |
| Laboratoires Box | Pages LAN, Internet et PAT, exécution des boutons sous Chromium | **12/12** |
| Chromium ciblé, version 156 | Depuis la racine R2D3, serveur HTTP local port 3000 et `CHROMIUM_PATH=/usr/bin/chromium node tests-integration/recette-internet-corrections.chromium.cjs` avec Playwright disponible | **A, B, C et ArchirCore dense conformes** |

## Reprise ciblée après la campagne 47650613201

La campagne globale a exécuté le commit `0f759a7` sur `assembly/v24-internet-corrections-recette`. La recette ArchirCore a échoué à la ligne 23 de `tests/browser-archir-physical.mjs` au premier passage sur smartphone. GitHub Actions a ensuite sauté la recette Chromium des corrections Internet. [Campagne 47650613201](https://github.com/chaoli22000bzh/R2D3/actions/runs/47650613201/job/146085552492)

- **Assertion obsolète.** Le zoom initial observé est de 150 % sur ordinateur, 90 % sur tablette et 60 % sur smartphone. À 60 %, PC01 et SRV-LC appartiennent au même groupe physique. La vue d’ensemble masque leur tracé interne et la vue détaillée affiche de nouveau la fibre en trait plein. La recette vérifie le tracé en vue détaillée, la continuité cuivre via la prise et le panneau, la continuité fibre et la restitution des quatre liaisons filaires après les changements de vue.
- **Régressions corrigées.** L’ouverture d’un groupe fixe le détail à 100 % et conserve ce choix au redimensionnement et après une mise à jour du parc. « Vue complète » réactive l’ajustement automatique, efface la recherche, le résultat de continuité et ses surlignages, puis ramène le canevas à l’origine. Les ports sélectionnés permettent de relancer la même vérification. La correction est appliquée au parc assemblé et à sa copie dans le banc Internet.
- **Parc dense.** À 1366 px, le zoom initial observé de 75 % affiche dix cartes individuelles et quatre groupes de six terminaux avec leurs liaisons cuivre agrégées. Le contrôle historique des 34 cartes s’applique à la vue détaillée, où la recette vérifie les 32 liaisons filaires et le placement déterministe sans superposition à 100 %. Elle vérifie aussi le retour au regroupement automatique via « Vue complète ».

Les deux recettes ont été exécutées depuis la racine R2D3 sur un serveur HTTP local au port 8766, avec Node 24.22.3, Playwright 1.58.2 et Chromium Headless Shell 145.0.7632.6.

| Recette | Commande | Résultat |
| --- | --- | --- |
| ArchirCore physique | `ARCHIR_NETWORK_FINALIZATION=1 node tests/browser-archir-physical.mjs` | **6/6** combinaisons appareil et thème, plus parc dense |
| Corrections Internet | `RECETTE_URL=http://127.0.0.1:8766 node tests-integration/recette-internet-corrections.chromium.cjs` | **Parcs A, B et C conformes**, plus ArchirCore dense sur tablette et smartphone |

Les résultats de la campagne 47650613201 restent la référence pour les suites Node R2D3 et C2-Lab, Identity, la convergence A3.4, la recette navigateur générale, StorageCore V2 et le parc assemblé. La reprise locale couvre les deux recettes ci-dessus.

Références de recette

- [Suivi enseignant et critères INT-C01 à INT-C06](https://github.com/chaoli22000bzh/C2/blob/main/docs/SUIVI_RECETTE_INTERNET_R2D3_V1.md)
- [Contrat fonctionnel Internet R2D3 V1](https://github.com/chaoli22000bzh/C2/blob/main/docs/CONTRAT_FONCTIONNEL_INTERNET_R2D3_V1.md)
