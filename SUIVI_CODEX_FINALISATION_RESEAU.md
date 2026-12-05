# Suivi Codex de finalisation réseau

## Ouverture

- Dépôt R2D3, base `a6bea6e8ddc641d8baaf6961f3cb517330b45e69`.
- Lot A : revue des miroirs et des imports, puis recette Node inter-dépôts.

## Lot A — preuve inter-dépôts

Références : neuf fichiers de C2 à `7e6682ede440e7fda5ee985faed2ad8e5c3bc833`, suivis Fibre/IPv4/convergence vérifiés. L’ancienne branche IPv4 de C2-Lab ne changeait que le Core principal. La matrice des miroirs et des adaptations est consignée dans le suivi de la branche homonyme de C2-Lab.

Node 22.23.5 : R2D3 **960/960**, Lab **149/149** après correction de l’attendu exact MAC.2 du registre principal (initial **148/149**). Les sept copies directes, dont la commutation MFC, sont identiques aux sources correspondantes. Contrôle A3.4 `lab` et `native` réussi. Identity Access R2D3 contre Lab **10/10**. Journaux `/workspace/scratch/network-finalization/lot-a-*.tap`. AUD-020 a des preuves de synchronisation et de validation Node. Les variantes spécialisées ne sont pas déclarées conformes sur tous les supports.

## Lot B — premiers résultats

- AUD-013 : parc assemblé de 237 clients RJ45 dans le même domaine, 237 demandes avec adresses APIPA distinctes de la plage valide, sans passerelle, DNS ni bail. Export et restauration identiques. La preuve L2 réutilise le graphe passif cuivre/LC et les composantes d’une observation, sans cache persistant. La recherche d’un voisin raccordé explore une fois le domaine physique au lieu de recommencer pour chaque port. Le test d’épuisement remplit un ensemble de 65 024 adresses et exerce le véritable allocateur Core, y compris le retour à l’unique adresse libre en début et fin de plage.
- AUD-018 : l’ARP direct échouait vers un routeur LC car son IPv4 était recherchée dans la configuration cliente. L’adaptateur utilise désormais la configuration statique du port routeur, la configuration LAN active de la box sur le port interne explicite et la configuration de gestion. Les caches restent distincts et les MAC proviennent exclusivement du registre. Le refus SVI sans identité canonique est vérifié sur cuivre et en mixte.
- AUD-008/015/019/023 : impression Wi-Fi réelle via borne à uplink LC, maintien de l’association lors de la coupure, refus d’un nouveau travail pendant la coupure, reprise et conservation de la file.
- AUD-015/023 : le client SMTP assemblé rejetait les interfaces LC avant toute interrogation DNS. Deux échecs reproduits (tout fibre et mixte), filtre aligné sur la projection du coordinateur. Les recettes natives cuivre, fibre et mixtes de l’impression/MFC, SMTP et Cloud passent, avec incidents et restauration. La suite ciblée des trois services et de la fibre donne 28/28.
- Restant : publier à nouveau les deux moteurs communs modifiés pendant le lot B, compléter le contrôle Outlook avec le réseau assemblé et exécuter la recette groupée.
