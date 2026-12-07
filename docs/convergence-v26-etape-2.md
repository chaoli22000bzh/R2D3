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

## Point de reprise

Prochain lot : vérifier les sources canoniques, miroirs, versions et caches. Suivront le traitement de la réserve VPN (VLAN de Lyon et DNS central) et la recette globale.
