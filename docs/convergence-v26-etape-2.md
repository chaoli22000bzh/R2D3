# R2D3 V26 · Convergence, étape 2

Reprise le 7 décembre 2026 à partir des révisions publiées. Les résultats acquis figurent dans le [rapport de l’étape 1](convergence-v26-etape-1.md).

| Dépôt | Branche | Base de reprise |
| --- | --- | --- |
| R2D3 | `feat/v26-convergence` | `4e0d5eee625b855718f51f40b710ab1dad6d8302` |
| C2-Lab | `fix/v25-lab-convergence` | `443866aeb0386ddfcaaea4de66095ce7094938da` |

## 1. Intégration AUD-020

Le workflow navigateur reprend le contrôle préparé dans `db686c7925408e4fa253844de5ce34001916cd71`. Le déclenchement manuel accepte une référence explicite de C2-Lab, et les déclenchements automatiques surveillent aussi le banc Internet et les scripts navigateur. La comparaison binaire du workflow avec le commit d’origine et `git diff --check` sont passés. La vérification d’exécution inter-dépôts relève de la recette groupée.

## 2. Synchronisation C2-Lab

Publié sur `fix/v25-lab-convergence` au commit `c1918ae83bef58b9d450de96751e0c888493d467`. Les miroirs du Core, du registre d’équipements et du moteur VPN site à site reprennent les sources canoniques, avec leur module de validation VPN. Le banc VPN applicatif fournit la clé fictive attendue par le validateur. Le contrôle binaire A3.4 est passé.

Campagne Node 24.22.3 : 141 cas réussis au premier passage. Quatre parcours VPN site à site demandaient la mise à jour de la configuration du banc. Le fichier d’intégration Identity Access cherchait le dépôt R2D3 sous le nom de dossier prévu par le workflow. Après ces corrections, la reprise ciblée des deux fichiers a donné 12 réussites, zéro échec et zéro test ignoré.

## 3. Sources, miroirs, versions et caches

Comparaison binaire avec les sources canoniques : 159 fichiers du banc Internet (137 modules, 14 scénarios, un adaptateur et sept fichiers distribués), et dix copies réseau C2-Lab, dont la commutation MFC. Les variantes spécialisées documentées dans le suivi C2-Lab conservent leurs adaptations. A3.4 a validé C2-Lab au commit synchronisé et la distribution native Identity Access depuis la révision épinglée `6bbe295aa67fcf4bd782447029153c490821aee8`.

Les deux cartes d’import du parc résolvent leurs cibles locales, avec des clés uniques et des URL ArchirCore UI et géographie versionnées en 1.0.12. Le banc Nova charge son point d’entrée avec `v=1.0.12` et importe les modules canoniques. Le contrôle porte sur les URL et les fichiers du dépôt. Les caches HTTP d’une éventuelle publication distante restent hors de cette vérification.

## 4. Réserve VPN du banc Nova

Le routeur de Lyon et le commutateur L3 déclarent leurs prochains sauts et préfixes via le transit unique. L’observateur vérifie les deux raccordements L2, les sous-réseaux des SVI, les passerelles, les routes de retour et les règles directionnelles du commutateur. Le DNS central est distribué par le DHCP des agences et par les sessions VPN nomades. Le banc couvre les trajets agence–Lyon et nomade–SRV-INFRA dans les deux sens, la résolution DNS et le rejet d’un trajet si la route de retour manque ou si une règle VLAN bloque la demande.

La correction est distribuée dans les deux miroirs VPN du banc Internet. Les cartes d’import du parc et de Nova sélectionnent les versions avec le paramètre de cache `v26-transit=1`. Recette Node VPN/DNS et Nova après correction : 44 réussites, zéro échec ou test ignoré. Voir la [recette Nova](../recette-archir-reference-v26-convergence/recette.md).

## 5. Recette groupée

Le banc VPN applicatif de C2-Lab est publié à la révision `102c18985902dc2bec15ec552779d56078e50283`. Les URL 1.1.1 servent le scénario avec clé fictive et les modules synchronisés. Chromium a confirmé les URL effectivement chargées, l’initialisation site à site et le rechargement. Les deux modules VPN R2D3 ont aussi été servis avec le paramètre de transit attendu sur chacun des trois points d’entrée, avec corps canonique en HTTP 200 puis HTTP 304 sur validation conditionnelle locale.

La suite Node complémentaire d’assemblage a passé 191 contrôles sur 23 fichiers, après exclusion des fichiers VPN/DNS déjà validés. Chromium a validé le stockage Lab, les cinq parcours Internet et INT-C13, les trois formats multi-VPN et les quatre vues Nova. Le parcours inter-dépôts `browser-smoke.mjs` a été mené en trois segments successifs, en reprenant à chaque interruption. Le dernier segment utilise `CLOUD_TEST_TLS=1` pour le seul contexte du banc d’isolation Wi-Fi, dont les modules Pages sont servis via un proxy non reconnu par Chromium dans cet environnement. Les réponses HTTPS de ces ressources ont été vérifiées dans le terminal.

Le parcours du parc assemblé a révélé deux URL pour le même module d’icônes ArchirCore. Les trois cartes d’import convergent sur `archir-icons-v1.js?v=1.0.10`. Chromium a vérifié l’URL unique réellement chargée sur les trois points d’entrée. Le contrôle de version impose maintenant une version par dépendance et vérifie les URL exactes des icônes et des deux modules VPN. Les assertions d’adressage lisent les valeurs saisies ou attribuées par le moteur.

### Reproduction

Comparer les deux dépôts aux révisions publiées de travail, R2D3 `dd1f55d37231916f4949cc5e48788f406b8843dc` et C2-Lab `102c18985902dc2bec15ec552779d56078e50283`. Les contrôles ont utilisé Node 24.22.3, Playwright 1.62.1 et Chromium 156.0.8078.79. La recette de l’étape 1 fournit les preuves pour les parcours inchangés.

| Contrôle | Commande ou périmètre | Résultat |
| --- | --- | --- |
| Miroirs inter-dépôts et distribution épinglée | `node tests/convergence-a34.mjs lab chemin-vers-C2-Lab` et mode `native` avec la source Identity Access | Deux contrôles passés |
| VPN, DNS et Nova | `node --test recette-archir-reference-v26-convergence/recette.test.mjs tests/*vpn*.test.mjs tests/assembly-network-dns-v1.test.mjs` | 44 réussites |
| Assemblage R2D3 | `tests/assembly*.test.mjs`, hors fichiers VPN/DNS ci-dessus | 191 réussites |
| Node C2-Lab | Liste de fichiers du workflow `mac-oui-node.yml`, puis reprise ciblée des deux fichiers affectés | 150 cas distincts réussis |
| Chromium inter-dépôts | `tests/browser-smoke.mjs` et `tests/browser-storage-v2.mjs` | 53 contrôles signalés dans la recette par segments, deux parcours stockage |
| Chromium Internet, VPN et Nova | `tests/browser-internet-final.mjs`, `tests/browser-multi-vpn.mjs` et `recette-archir-reference-v26-convergence/browser.mjs` | Cinq parcours Internet, trois formats VPN et quatre vues Nova |
| Chromium parc assemblé | `tests/browser-assembly-park.mjs` | Suite terminée avec code 0 et 40 contrôles signalés, thèmes clair et sombre, ordinateur et smartphone |

Pour les commandes navigateur, servir C2-Lab sur `127.0.0.1:8765` et R2D3 sur `127.0.0.1:8766`. Les scripts inter-dépôts recherchent C2-Lab sous `c2-lab` depuis R2D3. Les commandes ont été exécutées localement. Les branches ont été publiées par étapes, sans déclenchement de campagne GitHub Actions.

## Bilan

Les cinq lots de l’étape 2 sont validés sur les branches publiées. La réserve VPN du banc Nova est levée sur le transit unique, avec accès bidirectionnel aux VLAN de Lyon et résolution DNS depuis les agences et les nomades. Le périmètre de livraison couvre AUD-020, la synchronisation C2-Lab, la distribution et la recette décrites ci-dessus. Les caches HTTP relevant d’une publication distante restent hors de la campagne locale. Aucune PR, fusion dans `main` ni consommation de crédit payant.


## Préparation de la fusion

Les 39 commits de `main` de R2D3, jusqu’à `cacf7a4d7bca8972f48f82f32dbd57f60e0622a1`, entrent dans `feat/v26-convergence`. C2-Lab `102c18985902dc2bec15ec552779d56078e50283` contient déjà son `main` `494242e4a9d82a933450ea17839a95d784645c28` et garde la révision validée.

Les 57 conflits d’ajout concurrent se répartissent entre Nova (8) et Internet V1 (49). Les arbres de publication de Parc 1.0.4, D3, Users, ArchirCore, Nova et Internet V2 correspondent à ceux de `main`. Le banc Nova publié reste à `recette-archir-reference-v26/`. La [variante Nova de convergence](../recette-archir-reference-v26-convergence/index.html) conserve le transit VPN validé et sa recette. Internet V1 conserve les sources et miroirs V26 à son adresse de recette. Internet V2 apporte la version autonome publiée sur `main`, avec son diagnostic et le service Catalogue.

Le contrôle Chromium a relevé un chemin de feuille de style incorrect dans deux anciennes entrées Parc. Ces deux liens pointent désormais sur la feuille de câblage déjà distribuée avec leur banc. L’entrée publique et l’arbre Parc 1.0.4 sont identiques à ceux de `main`.

| Vérification complémentaire | Résultat |
| --- | --- |
| Node, deux variantes Nova | Les deux recettes natives passent. La variante de convergence valide le transit VPN et le DNS après déplacement. |
| Chromium, bancs intégrés | Entrée Parc 1.0.4, deux entrées Parc historiques corrigées, D3 1.0.4, Users, ArchirCore 1.0.10, Internet V2 et les deux variantes Nova chargés. La feuille de câblage répond en HTTP 200 aux trois entrées Parc. |
| Sources, miroirs et versions | Sources canoniques, tests historiques et Internet V1 identiques à `f1c5d43`. 159 miroirs du banc Internet et dix copies réseau C2-Lab identiques à leurs sources. Les deux modes A3.4 passent. ArchirCore 1.0.10 autonome et 1.0.12 pour Nova et la convergence. |
| Aptitude à fusionner | Les deux branches contiennent le `main` respectif vérifié. Les simulations Git de fusion dans ces révisions aboutissent sans conflit. |

La recette complémentaire est locale. Les campagnes déjà acquises ont été réutilisées pour les composants inchangés. Publication limitée aux branches de travail, sans PR, sans fusion dans `main` ni crédit payant.
