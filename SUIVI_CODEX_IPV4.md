# Suivi Codex IPv4

## Démarrage

- Base IPv4 récupérée à `b52a5e20e95376ec10bbe221a72fec38ee398ebc`.
- Recette Node locale, sans convergence entre branches.

## 1. Recette initiale

- Trois copies de travail présentes. Node 22.23.5 restauré sous `/workspace/scratch/cloud-setup/node`. Les suites démarrent sans installation.
- Sept références récupérées dans `C2/main` à `3e49894ae477cf856b60cc05fc0cac27e9d2b183`. Points applicables : APIPA par domaine, conflits dans le domaine réel, Bridge numérique indépendant de DNS, cache ARP par interface et absence de MAC SVI canonique.
- 128 tests ciblés réussis, 0 échec. Suite complète initiale : 940 réussis, 0 échec. Aucun ignoré, annulé ou todo. Codes 0.
- Examen de la branche : 16 fichiers depuis `e1fc402`. Restant : reproduire les cas limites de l’adaptateur autonome et du ping numérique de la façade, compléter la couverture assemblée, puis rejouer les deux suites.
- Branches sources vérifiées sur GitHub : Fibre validée `001eba24702939f50b66c6d9d753449256525d0a`, IPv4 `b52a5e20e95376ec10bbe221a72fec38ee398ebc`, ArchirCore 1.0.4 `dd20a7788ebd796b9669d6390e8e81d139a5bbf1`.
