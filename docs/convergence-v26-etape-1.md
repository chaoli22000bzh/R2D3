# R2D3 V26 · Rapport de convergence, étape 1

7 décembre 2026 · Branche `feat/v26-convergence` · ArchirCore **1.0.12**

## Révisions réunies

| Référence | Commit |
| --- | --- |
| Convergence reprise sur `feat/codex-v26-archircore-final` | `e5ee23f1fc0598964b9c2aedfd7274d95b90e9b8` |
| Correctifs réseau V25, ancêtre de la branche | `c99815929d457bc576102054042af54754db1679` |
| Base réseau et multi-VPN validée, ancêtre de la branche | `4ce6d594071c9bd5abb209b584713efcfb8b810f` |
| ArchirCore et parc Nova Services approuvés sur le banc | `4528c0793778c8bde6bec1dd20cc8bdca351283c` |
| Intégration dans les sources canoniques | `2954b7e8c886f5cbd929a304a562f3e54d945a7a` |
| Distribution Identity Access épinglée | `6bbe295aa67fcf4bd782447029153c490821aee8` |

Les correctifs V25 et la base multi-VPN sont hérités de la convergence existante. Les fichiers canoniques du moteur VPN ont été comparés à la base validée. Les deux seuls changements dans `src/` concernent la présentation ArchirCore. Le [rapport de la convergence initiale](../SUIVI_CODEX_ARCHIRCORE_V26.md) détaille les résolutions réseau et la provenance du travail repris.

Le code approuvé de la 1.0.12 est repris dans `src/archir-ui-v1.js` et `src/archir-geography-v1.js`, avec des imports relatifs aux sources canoniques. Le banc historique `recette-internet-v1` distribue les deux mêmes modules. Le [banc Nova Services](../recette-archir-reference-v26-convergence/index.html) importe directement les sources canoniques. La fixture conserve le scénario, la configuration des équipements et les sessions du banc approuvé.

Les tests Chromium historiques exercent le cadrage complet de la 1.0.12, notamment le retour du zoom physique détaillé après cadrage et le repli explicite des lieux. Les contrôles de géométrie, de ports et de continuité restent actifs. Sur Nova Services, la suite groupée couvre la grille géographique à 55 %, 95 %, 100 % et 150 %, ainsi que la visibilité des 30 équipements, le cadrage complet et les trois autres vues.

## Campagne locale

Exécutée depuis R2D3 avec Node 24.22.3, Chromium 156.0.8078.79 et Playwright 1.62.1. Pour le navigateur, servir le dépôt avec `python -m http.server 8766 --bind 127.0.0.1` et définir `CHROMIUM_EXECUTABLE=/usr/bin/chromium`. `../identity-source` désigne la révision Identity Access épinglée, utilisée en lecture seule.

| Contrôle | Commande | Résultat |
| --- | --- | --- |
| Node et fixture Nova native | `node --test tests/*.test.mjs recette-archir-reference-v26-convergence/recette.test.mjs` | 1 071 réussis, zéro échec ou ignoré |
| Distribution Identity Access | `node tests/convergence-a34.mjs native ../identity-source` | Empreintes conformes |
| Identity Access intégré | `IDENTITY_ACCESS_SOURCE_ROOT=../identity-source/identity-access-v1 node --test tests-integration/identity-access.test.mjs` | 15 réussis, zéro échec ou ignoré |
| Quatre vues et parcs historiques | `node tests/browser-archir-four-views.mjs` | 6 combinaisons écran et thème, parc V26 et 6 parcs historiques réussis |
| Interactions physiques | `node tests/browser-archir-physical.mjs` | 7 parcours réussis, dont le parc dense à 34 équipements |
| Géométrie | `node tests/browser-archir-geometry.mjs` | 52 rendus vérifiés, dont les maillages à 34 et 240 actifs et 21 raccordements Internet |
| Internet V25 et INT-C13 | `node tests/browser-internet-final.mjs` | 5 parcours réussis, dont INT-C13 sur 2 formats |
| Multi-VPN | `node tests/browser-multi-vpn.mjs` | 3 formats réussis, bascule de tunnel et gestion des sessions |
| Zoom et géographie de Nova | `node recette-archir-reference-v26-convergence/browser-zoom.mjs` | 48 cadrages vérifiés sur 3 parcs, 4 résolutions et 2 thèmes ; Nova aux 4 zooms demandés |

La [recette Nova Services](../recette-archir-reference-v26-convergence/recette.md) décrit les résultats du site à site et des deux nomades. Le transport des tunnels est établi. L’accès VPN aux VLAN de Lyon et au DNS central à travers le transit unique reste la réserve fonctionnelle documentée du banc.

La branche et ce rapport constituent la livraison de l’étape 1. C2-Lab, AUD-020, Users, D3 et la gestion du parc sont hors périmètre. La livraison utilise un push de la branche de convergence, sans PR, sans fusion ni publication Pages.
