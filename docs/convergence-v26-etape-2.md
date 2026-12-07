# R2D3 V26 · Convergence, étape 2

Reprise le 7 décembre 2026 à partir des révisions publiées. Les résultats acquis figurent dans le [rapport de l’étape 1](convergence-v26-etape-1.md).

| Dépôt | Branche | Base de reprise |
| --- | --- | --- |
| R2D3 | `feat/v26-convergence` | `4e0d5eee625b855718f51f40b710ab1dad6d8302` |
| C2-Lab | `fix/v25-lab-convergence` | `443866aeb0386ddfcaaea4de66095ce7094938da` |

## 1. Intégration AUD-020

Le workflow navigateur reprend le contrôle préparé dans `db686c7925408e4fa253844de5ce34001916cd71`. Le déclenchement manuel accepte une référence explicite de C2-Lab, et les déclenchements automatiques surveillent aussi le banc Internet et les scripts navigateur. La comparaison binaire du workflow avec le commit d’origine et `git diff --check` sont passés. La vérification d’exécution inter-dépôts relève de la recette groupée.

## Point de reprise

Prochain lot : synchroniser C2-Lab avec les sources canoniques R2D3. Suivront la vérification des sources, miroirs, versions et caches, le traitement de la réserve VPN (VLAN de Lyon et DNS central) et la recette globale.
