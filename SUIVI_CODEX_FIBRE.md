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

## 2. Reproductions et corrections

- Point de reprise initial publié dans `1a2da9de2b9c59762373f503c81e3c54722fb0e5`.
- Deux tests ajoutés ont reproduit les défauts sur la branche avant correction. Le ping assemblé passait entre deux ports LC raccordés par des cordons hétérogènes et une prise RJ45 passive. Le registre confirmait le chemin physique alors que la projection Ethernet ne contenait aucun de ces liens. L’ajout d’une extension fibre après restauration d’un VLAN 1 à identifiant différent échouait à la restauration suivante avec « Configuration VLAN d’équipement invalide ».
- Correctif `a58652e94f23c642cd1d7df60fef270f80a9793c` : la preuve de chemin Ethernet assemblé vérifie le support sur tous les points du chemin. La sélection du port montant filaire d’une borne utilise la même vérification. La continuité physique reste disponible pour le diagnostic.
- Le même correctif initialise les ports d’extension dans le VLAN de **numéro** 1 de l’inventaire et complète l’attendu exact de MAC.2 avec la troisième MAC déjà attribuée. Les contrôles d’unicité, de fabricant, d’absence de MAC USB et de persistance sont conservés. Les règles d’allocation MAC/OUI sont intactes.

## 3. Recette finale

Révision code : `a58652e94f23c642cd1d7df60fef270f80a9793c`. Depuis `/workspace/R2D3`, avec Node 22.23.5.

| Commande | Tests | Réussis | Échecs | Annulés | Ignorés | Todo | Code |
|---|---:|---:|---:|---:|---:|---:|---:|
| `node --test tests/assembly-network-fibre.test.mjs` | 11 | 11 | 0 | 0 | 0 | 0 | 0 |
| `npm test` | 944 | 944 | 0 | 0 | 0 | 0 | 0 |

- Contrôle complémentaire sur un instantané produit par le code pré-Fibre `e1fc402` à partir d’un parc cuivre/LC. L’état IPv4 cuivre est identique après migration, l’interface fibre apparaît avec la MAC du registre et la nouvelle sauvegarde se restaure à l’identique. Ce contrôle porte sur un poste à IPv4 statique.
- Journaux locaux : `/workspace/scratch/fibre-validation/{target-initial,full-initial,reproductions,target-final,full-final}.tap` et `legacy-validation.log`.

## 4. Réserves pour R2D3-V23

- ARP sur projection directe validé. Le cache ARP dans le parc assemblé, l’identité du prochain saut SVI et leur raccordement relèvent de la coordination IPv4.
- Les observateurs historiques à interface unique ou raccordement direct gardent leurs limites. Leur recours à la continuité physique mérite une vérification distincte pour les chemins passifs hétérogènes.
- Recette complémentaire à coordonner : uplink AP fibre de bout en bout, inter-VLAN via SVI en topologie mixte et parcours métier natifs impression, SMB, SMTP et Cloud après coupure/reprise. Les états de joignabilité génériques ne remplacent pas ces parcours.
- Convergence C2-Lab et IPv4 reportée. Les dépendances de transport d’Internet, VPN, NAT et PAT restent du ressort de V23. Aucun changement dans ces modules ni dans ArchirCore.
- Aucun Chromium, aucune PR et aucune fusion. Cette recette Node valide la branche corrective dans le périmètre couvert. La campagne convergée et les vérifications manuelles restent à planifier par le coordinateur.
