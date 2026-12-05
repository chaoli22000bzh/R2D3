# Suivi Codex Fibre

## Démarrage

- Branche de travail `fix/codex-fibre-validation`.
- Base récupérée depuis `fix/network-fiber-compliance` à `5fc80b6927bfa220c4f17fbd5e9fc594c386d0ed`.
- Validation Node uniquement. Les corrections doivent rester dans le périmètre Ethernet cuivre/fibre.

## 1. État de départ et première exécution

- Instance disponible. Les trois copies de travail, le lanceur et les outils d’onboarding sont présents. Les commandes ci-dessous utilisent le Node 22.23.5 installé sous `/workspace/scratch/cloud-setup/node`. Cette vérification porte sur l’instance actuelle.
- Les six références demandées ont été récupérées depuis `C2/main` à `3e49894ae477cf856b60cc05fc0cac27e9d2b183`. Points applicables : CDC §30.4, §33.1 et §36.1, contrat réseau V0.3 §5.2.1, AUD-006/015/019/024 et passations Fibre/IPv4.
- Diff de la branche Fibre depuis `e1fc402` : 20 fichiers. Le registre et ses observateurs acceptent le support fibre, la projection conserve une identité logique par interface et la migration ajoute les interfaces auparavant omises.
- `node --test tests/assembly-network-fibre.test.mjs` : 9 réussis sur 9, aucun échec, ignoré, annulé ou todo. Code 0.
- `npm test` : 941 réussis sur 942, 1 échec, aucun ignoré, annulé ou todo. Code 1. L’assertion `tests/asset-mac-v1.test.mjs:45` attend uniquement cuivre/Wi-Fi dans la liste des interfaces, alors que le support fibre déclaré doit désormais y figurer avec sa MAC persistée.
- Restant : corriger l’attendu exact, vérifier les chemins passifs mixtes et l’ajout d’extension fibre, puis relancer la recette.
