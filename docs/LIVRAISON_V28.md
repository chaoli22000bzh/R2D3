# Livraison R2D3 V28 · 14 décembre 2026

La branche `release/v28` part du candidat validé. La livraison reste soumise à la décision du coordinateur. Aucune campagne, PR, fusion ou publication Pages n'a été lancée pendant cette préparation.

| Référence | Commit à conserver |
|---|---|
| main avant livraison | `b09f561bfdf518c1da0b69b4c72fc59af82697d3` |
| Candidat applicatif | `24af5c60d567f90353fe75b4aa597178990fa10f` |
| Recette indépendante V28 | `e2eae8936270a91505c03eba0f02c2d512f0d73b` |
| Suite BK historique | `30e382cb76207c97228ae6d54006d6f174640cf9` |
| Génération des anciens parcs et NetCam | `4ad454fb256a5aeddbf0bc65217732f4ebdb4fa2` |
| Identity canonique dans C2-Lab | `e5609d38cf4ad14ae3b7b92ceaaea8af3096c115` |

Le [rapport de recette §26](https://github.com/chaoli22000bzh/C2/blob/f21138116056e0e8f831a4be9b857377b612b8f8/docs/RAPPORT_RECETTE_R2D3_V28.md) établit 22/22 jobs au cumul des campagnes 3, 4 et 7. Les campagnes 3 et 4 ont conservé leur conclusion globale d'échec. Le [suivi de conformité](https://github.com/chaoli22000bzh/C2/blob/f21138116056e0e8f831a4be9b857377b612b8f8/docs/SUIVI_CONFORMITE_R2D3_V28.md) est favorable pour cet arbre applicatif. Restent les limites R1 à R4 sur les anciens JSON ambigus, les combinaisons réseau et services, l'ergonomie et la couverture humaine, les fonctions reportées et les intégrations externes.

## Contrôles prévus après autorisation

- `test.yml` reprend le job historique `core-tests` de main sur les PR et les poussées vers main ou assembly/**. Node 22 exécute npm test, y compris les témoins indépendants ajoutés. Le job Chromium produit exerce index.html, C04, V08, V09 et les cas finaux de services. Les publications historiques et les sources sont inchangées.
- `identity-access-integration.yml` garde la révision canonique épinglée ci-dessus et le contrôle natif. Le workflow ne dépend pas de la mise à jour des miroirs de démonstration. Les workflows MAC et Techniciens conservent leurs déclencheurs.
- `browser.yml` conserve ses déclencheurs, le smoke Chromium de C2-Lab et le parc assemblé local. Le 14 décembre, les blobs de C2-Lab/main à fbcbd9c3aa35ac634a0c6070264fac114698f7da divergent pour identity-access-core.js, asset-profiles.js, scan-service-v1.js, mfc-admin-ui-v1.js, mfc-admin-ui-v1.css et storage-explorer-ui-v1.js. Les contrôles stricts lab A3.4 et StorageCore V2 échoueraient sur leurs préconditions d'égalité.
- **Décision à valider avant la PR.** Pendant ce décalage, le contrôle automatique compare les deux côtés de chaque paire de blobs dans `tests/check-lab-v28.py`. Une nouvelle divergence échoue. Chaque décalage connu produit un avertissement et un bilan des contrôles stricts différés. Chaque suite stricte reprend automatiquement dès que son ensemble est identique. Un lancement manuel reste strict sans exception. Une CI automatique verte ne prouve donc pas la synchronisation. Après synchronisation autorisée séparément, rejouer le workflow strict puis retirer le contrôle transitoire et ses conditions. Aucun fichier de C2-Lab n'est écrit.
- `recette-v28.yml` conserve le protocole indépendant et les neuf scripts exacts du commit de recette. Les adaptations portent sur les références, les fichiers de test désormais présents et le chargement des deux JSON versionnés. Le workflow est exclusivement manuel, disponible après présence sur la branche par défaut. Choisir main ou release/v28, un SHA complet identique à la tête sélectionnée ou le candidat 24af5c60, les chemins par défaut et approved=true uniquement après accord explicite. Pour un autre candidat, utiliser globale, jamais migration ou ciblee. Le workflow historique exact reste consultable dans le commit e2eae893. Le banc V27 et son orchestration antérieure restent dans 24af5c60.

## Contrôle de l'arbre et fusion

Après autorisation, actualiser les références. Exécuter ces contrôles depuis la racine du dépôt. Remplacer la référence de livraison par le SHA approuvé si la branche a bougé et faire examiner tout écart avant de poursuivre.

```sh
set -eu
git fetch origin
base=b09f561bfdf518c1da0b69b4c72fc59af82697d3
app=24af5c60d567f90353fe75b4aa597178990fa10f
recipe=e2eae8936270a91505c03eba0f02c2d512f0d73b
release=$(git rev-parse origin/release/v28)
test "$(git rev-parse origin/main)" = "$base"
git merge-base --is-ancestor "$base" "$app"
git merge-base --is-ancestor "$app" "$release"
git diff --name-status "$app" "$release"
git diff --exit-code "$app" "$release" -- . ':(exclude)tests/**' ':(exclude).github/workflows/**' ':(exclude)docs/**'
git diff --exit-code "$recipe" "$release" -- tests/recette-v28 tests/conformite-v28-independent.test.mjs
```

1. Faire approuver le SHA, le traitement temporaire des miroirs et les déclenchements de CI. Le dépôt ne signalait ni protection classique ni règle active sur main au contrôle. Vérifier de nouveau les règles et les droits Actions et workflows. Ne pas utiliser un contournement administrateur.
2. Après accord pour la PR et ses CI, ouvrir release/v28 vers main. Exiger la revue du delta et les résultats des contrôles applicables. Aucune validation passée ne couvre l'exécution des workflows adaptés. En cas de déplacement de main, suspendre et refaire la comparaison.
3. Après autorisation de fusion, privilégier un commit de fusion à deux parents pour conserver l'historique et faciliter l'annulation. Vérifier que le premier parent est la base et le second le SHA approuvé. Utiliser un message de fusion sans marqueur de saut de CI. Vérifier que l'arbre de la fusion est identique à celui de la livraison avec `git diff --exit-code "$release" "$merge"`.

## GitHub Pages et retour arrière

Pages est public, HTTPS imposé, mode legacy, source main à la racine. Le dernier build observé est built pour b09f561b. L'URL [R2D3](https://chaoli22000bzh.github.io/R2D3/) répond HTTP 200 et le fichier servi correspond à cet ancien index. L'index candidat utilise des chemins relatifs sous /R2D3/. Les ressources directes et destinations de la carte d'import ont été contrôlées dans Git. Aucun déploiement du candidat n'est déduit de cette vérification.

La fusion dans main peut publier immédiatement le produit. Confirmer l'accord de publication avant la fusion. Contrôler ensuite le SHA de `gh api repos/chaoli22000bzh/R2D3/pages/builds/latest`, l'absence d'erreur, les réponses JS/CSS et le démarrage sans données. Essayer un export puis une réouverture depuis cette URL, avec et sans cache. La publication ne nécessite aucune synchronisation avec C2-Lab ni déploiement C².

Si un défaut impose un retour, conserver les journaux, le SHA publié et les sauvegardes JSON des utilisateurs. Après autorisation distincte, préparer une PR d'annulation depuis main avec `git revert -m 1 "$merge"` pour le seul commit de fusion vérifié. Pour un squash utiliser un revert simple du commit unique. Vérifier le diff contre b09f561b, en tenant compte des changements ultérieurs à préserver. Ne pas réécrire main. Faire valider les CI, la fusion de retour puis le nouveau build Pages et la restauration de l'accueil précédent. Conserver les exports V28, dont la lecture par V27 n'est pas garantie.

## Conservation des preuves

Le [manifeste](PREUVES_V28.json) identifie les sept ZIP GitHub Actions et les journaux des campagnes 3, 4 et 7. Les deux fichiers acceptés du run 49158569006 sont dans tests/fixtures/v28 et vérifiés par SHA-256 avant les trois usages du protocole.

| Fichier | SHA-256 |
|---|---|
| R2-10-BurgerKing-Avant.json | `10951942bf3d322829232dc99be893f76ad4e678c53bf881be2c1d2266b27a77` |
| R2-10-BurgerKing-Apres.json | `f705d481096fce61f2576818ae2844e37121550e289aaf1d1ebeca01edfb007b` |

Avant expiration des artefacts les 13 et 14 mars 2027, conserver hors du dépôt public une copie contrôlée des ZIP, journaux, listes de jobs, captures, exports, rapports C² et bundle Git complet des références. Une archive de travail privée a été préparée avec les empreintes des fichiers. La rétention du poste de travail n'est pas une sauvegarde durable. Transférer cette archive vers le stockage pérenne choisi par le coordinateur avant suppression du poste. Vérifier SHA256SUMS, puis git bundle verify. Inclure séparément le SHA de livraison et conserver l'accès à la révision Identity de C2-Lab. Après accord, protéger les références par tags immuables ou règles de conservation, notamment 30e382cb et e2eae893, hors de l'ascendance du produit. Ne pas supprimer leurs branches avant cette opération.
