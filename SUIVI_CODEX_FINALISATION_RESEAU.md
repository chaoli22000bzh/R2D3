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

## Lot C — recette groupée et passation V24

Code et tests R2D3 à `a390e980216a35be03a893e11b22d3529a4630c3`, corrections moteur à `4462d0e`. C2-Lab à `de11bad9132b8f42c4c9c85203ceaecdd84c1dac`. Node 22.23.5.

| Suite | Tests réussis | Total | Code |
|---|---:|---:|---:|
| R2D3 `npm test` | 975 | 975 | 0 |
| R2D3 ciblée IPv4 (dix fichiers de la passation) | 136 | 136 | 0 |
| R2D3 ciblée réseau et services (dix fichiers) | 90 | 90 | 0 |
| R2D3 Identity Access contre C2-Lab | 12 | 12 | 0 |
| C2-Lab campagne Node groupée avec intégration | 150 | 150 | 0 |

Aucun échec, ignoré, annulé ou todo. Les suites ciblées recoupent les suites complètes. Journaux `full-R2D3.tap`, `full-C2-Lab.tap`, `target-ipv4.tap`, `target-network-media.tap`, `identity.tap`, `migrations.tap` sous `/workspace/scratch/network-finalization`. Les contrôles A3.4 `lab` et `native` passent. Les sauvegardes réelles des branches Fibre et IPv4 de la mission précédente se restaurent encore avec bail cuivre, cache ARP et identité LC conservés.

```bash
# Dans /workspace/R2D3
npm test
node --test tests/{dhcp-expiry-apipa,ipv4-conflict,arp-windows,assembly-network-conflicts-v1,assembly-network-dhcp-v1,assembly-network-box-v1,box-internet-v1,network-client-dhcp-v1,wifi-management-dhcp-v1,box-lan-dhcp-v1}.test.mjs
node --test tests/{assembly-network-fibre,assembly-network-conflicts-v1,arp-windows,assembly-network-box-v1,assembly-network-wifi-v1,assembly-cloud-v1,assembly-print-v1,assembly-smtp-v1,mail-archive-a4,box-internet-v1}.test.mjs
IDENTITY_ACCESS_SOURCE_ROOT=/workspace/C2-Lab/identity-access-v1 node --test tests-integration/identity-access.test.mjs
node tests/convergence-a34.mjs lab ../C2-Lab
node tests/convergence-a34.mjs native ../C2-Lab

# Dans /workspace/C2-Lab avec /workspace/r2d3-source lié au dépôt R2D3
R2D3_SOURCE_ROOT=/workspace/R2D3 node --experimental-default-type=module --test tests/*.test.mjs r2d3-v1/*.test.mjs vpn-app-v1/scenario.test.mjs identity-access-v1/tests/*.test.mjs identity-access-v1/tests/integration-real.mjs
```

### Preuves supplémentaires par constat

| Constats | Preuve et portée |
|---|---|
| AUD-006/015/019 | Cuivre, LC et mixte, brassage passif cuivre raccordé à un switch mixte, absence de conversion passive fictive et absence de pont entre les interfaces d’un hôte. Rupture et reprise testées. |
| AUD-008/021 | Association Wi-Fi et impression avec uplink LC et trunk, coupure sans perte de l’association, reprise. Aucun élargissement des modèles radio ou d’itinérance. |
| AUD-012/022 | Baux, relais IP Helper et SVI dans les topologies déjà prises en charge. La suite conserve les contrôles d’ambiguïté d’autorité et de préfixe. Les six arbitrages restent ouverts. |
| AUD-013 | 237 APIPA distinctes dans le parc assemblé, puis restauration. Durée observée du scénario isolé : 79,66 s avant optimisation de la recherche du voisin physique et 32,44 s après, sur cette instance (pas de mesure de performance contractuelle). Épuisement réel des 65 024 valeurs testé au niveau allocateur. Stabilité, rapprochement des domaines, retour DHCP et conservation des baux couverts dans les recettes complémentaires. |
| AUD-017 | Accès HTTP numérique Bridge et indépendance IP/DNS préservés dans la suite. HTTPS testé par le service Cloud, sans nouvelle simulation HTTP générique. |
| AUD-018/024 | Caches ARP distincts, routeur, box LAN, gestion, prochain saut canonique et refus d’une MAC SVI fictive. Scénario et formateurs Windows du Lab vérifiés en Node. Vérifications scanner Fibre héritées de la convergence, sans recette manuelle supplémentaire. |
| AUD-020 | Sept miroirs stricts contrôlés par comparaison binaire. Les empreintes du Core et de la commutation mises à jour sont dans le suivi C2-Lab. Les variantes divergentes sont soit adaptées sur les seuls prédicats Fibre, soit conservées selon l’usage vérifié. |
| AUD-023/015 | Impression/MFC, SMTP, Outlook, Cloud et SMB/Identity Access testés sur les trois supports. Outlook utilise le moteur natif avec les observations DNS, réseau et service de l’assemblage. Sont vérifiés selon les parcours : erreurs de configuration, coupure, service arrêté malgré le ping, rétablissement, conservation des fichiers, courriels, droits ou files d’attente. |

### Réserves et reprise

- Rejouer la campagne Chromium groupée après revue des deux branches, puis la recette manuelle des pages Windows, Outlook, MFC et StorageCore. Le test Windows Node exécute le moteur et les formateurs du banc autonome. Le raccordement des commandes à un bureau Windows assemblé et leur rendu sont à vérifier séparément.
- La saturation complète enregistre un résultat au niveau allocateur, sans créer un parc de 65 024 postes. Une preuve bout en bout de publication de l’état épuisé dans chaque adaptateur autonome reste distincte.
- Garder la réserve de MAC SVI. La preuve ARP de la box concerne son interface LAN explicite en mode routeur. Le WAN, les politiques de transport Internet, NAT, PAT et VPN, les constats hors lot, ainsi que les six arbitrages DHCP/IPv4, restent sous la responsabilité de V24.
- Faire une revue conjointe de la matrice C2-Lab, des copies spécialisées et des preuves avant toute publication commune sur main. Aucun Chromium, aucune PR et aucune fusion dans main pendant cette mission. Les résultats Node ne clôturent pas à eux seuls les constats d’audit.
