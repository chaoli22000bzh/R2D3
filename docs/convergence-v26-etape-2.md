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

La correction est distribuée dans les deux miroirs VPN du banc Internet. Les cartes d’import du parc et de Nova sélectionnent les versions avec le paramètre de cache `v26-transit=1`. Recette Node VPN/DNS et Nova après correction : 44 réussites, zéro échec ou test ignoré. Voir la [recette Nova](../recette-archir-reference-v26/recette.md).

## 5. Recette groupée en cours

Le banc VPN applicatif de C2-Lab est publié à la révision `102c18985902dc2bec15ec552779d56078e50283`. Les URL 1.1.1 servent le scénario avec clé fictive et les modules synchronisés. Chromium a confirmé les URL effectivement chargées, l’initialisation site à site et le rechargement. Les deux modules VPN R2D3 ont aussi été servis avec le paramètre de transit attendu sur chacun des trois points d’entrée, avec corps canonique en HTTP 200 puis HTTP 304 sur validation conditionnelle locale.

La suite Node complémentaire d’assemblage a passé 191 contrôles sur 23 fichiers, après exclusion des fichiers VPN/DNS déjà validés. Chromium a validé le stockage Lab, les cinq parcours Internet et INT-C13, les trois formats multi-VPN et les quatre vues Nova. Le parcours inter-dépôts `browser-smoke.mjs` a été mené en trois segments successifs, en reprenant à chaque interruption. Le dernier segment utilise `CLOUD_TEST_TLS=1` pour le seul contexte du banc d’isolation Wi-Fi, dont les modules Pages sont servis via un proxy non reconnu par Chromium dans cet environnement. Les réponses HTTPS de ces ressources ont été vérifiées dans le terminal.

Le parcours du parc assemblé a révélé deux URL pour le même module d’icônes ArchirCore. Les trois cartes d’import convergent sur `archir-icons-v1.js?v=1.0.10`. Chromium a vérifié l’URL unique réellement chargée sur les trois points d’entrée. Le contrôle de version impose maintenant une version par dépendance et vérifie les URL exactes des icônes et des deux modules VPN. Les assertions d’adressage lisent les valeurs saisies ou attribuées par le moteur.

## Point de reprise

Reste à terminer le contrôle navigateur du parc assemblé et à publier le bilan final.
