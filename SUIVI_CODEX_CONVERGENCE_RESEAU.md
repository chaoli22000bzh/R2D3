# Suivi Codex de convergence réseau

## Point de départ

- Fibre `001eba24702939f50b66c6d9d753449256525d0a`, recette source 944/944.
- IPv4 `da6942d0a320c7b9c9978a94f5c3a4c8139b257b`, recette source 945/945.
- Ancêtre commun `e1fc402a9439d333c9135639a0b556c549818e33`. Suivis Codex des deux branches et cinq références demandées lues dans C2 à `d5c4b9e11c85a9d5b424cf1a4cb89c9caa9af1ec`.
- Fichiers communs : `assembly-v1.js`, `assembly-network-conflicts-v1.js`, `assembly-network-dhcp-v1.js`. Simulation Git sans conflit textuel. Vérification sémantique et recette conjointes à suivre.

## 1. Intégration et corrections

- Fusion sur la branche dédiée dans `314bcd2c85736f76d2b232dc63675c764377706b`. La comparaison des trois fichiers communs confirme la coexistence des preuves Ethernet cuivre/fibre, du choix DHCP et de la preuve APIPA par domaine, de la détection des conflits, du ping numérique contextualisé et de l’apprentissage ARP. La migration pré-Fibre valide l’ancienne projection avant réconciliation et conserve les états DHCP et ARP compatibles.
- Première recette après fusion : Fibre 11/11, IPv4 133/133. Les nouveaux tests transversaux ont ensuite reproduit deux défauts des adaptateurs autonomes. Le client LC derrière un switch mixte recevait une APIPA malgré un serveur DHCP LAN joignable. La borne à port montant LC était rejetée comme si elle ne disposait d’aucun port Ethernet.
- Correctif `3e5cb94a2b2a2d2b5d9a582c015075d54db64094`. Les adaptateurs client et DHCP LAN acceptent l’interface LC lorsque le chemin Ethernet existant aboutit à un port LAN de la box. Le DHCP de gestion reconnaît le port LC et vérifie l’homogénéité du chemin passif. Les ports matériels de la box, le WAN et les politiques de sélection DHCP restent ceux des branches sources.
- Les quatre nouveaux tests vérifient le conflit APIPA lors du rapprochement de domaines puis l’ARP local mixte, le bail fibre conservé pendant une coupure et l’ARP du prochain saut LC vers une destination cuivre, le DHCP LAN via un switch mixte et le port montant LC d’une borne.
- Deux sauvegardes produites par le code exact des branches sources ont été restaurées. Pour le parc pré-Fibre issu d’IPv4, l’interface LC a été ajoutée à la projection. Pour les deux sauvegardes, le bail cuivre, les caches ARP présents et les MAC du registre ont été conservés. Une nouvelle sauvegarde de chaque parc s’est restaurée à l’identique. L’ARP direct vers une interface de routeur configurée dans le registre, déjà indisponible sur la source IPv4, reste une réserve distincte de l’apprentissage du prochain saut routé.

## 2. Recette Node finale

Code testé : `3e5cb94a2b2a2d2b5d9a582c015075d54db64094`. Node 22.23.5.

| Suite | Tests | Réussis | Échecs | Ignorés | Annulés | Todo | Code |
|---|---:|---:|---:|---:|---:|---:|---:|
| Fibre avec cas transversaux | 15 | 15 | 0 | 0 | 0 | 0 | 0 |
| IPv4, commande ciblée de la passation | 133 | 133 | 0 | 0 | 0 | 0 | 0 |
| Node complète | 960 | 960 | 0 | 0 | 0 | 0 | 0 |

```bash
node --test tests/assembly-network-fibre.test.mjs
node --test tests/{dhcp-expiry-apipa,ipv4-conflict,arp-windows,assembly-network-conflicts-v1,assembly-network-dhcp-v1,assembly-network-box-v1,box-internet-v1,network-client-dhcp-v1,wifi-management-dhcp-v1,box-lan-dhcp-v1}.test.mjs
npm test
```

Journaux locaux sous `/workspace/scratch/network-convergence` : `fibre-initial.tap`, `ipv4-initial.tap`, `transverse-initial.tap`, `{fibre,ipv4,full}-final.tap` et `snapshot-validation.log`. Les instantanés `{ipv4,fibre}-snapshot.json`, leur générateur sous `source-snapshots.*/create.mjs` et `check-snapshots.mjs` permettent de rejouer le contrôle dans cette instance.

## 3. Écarts entre R2D3 et C2-Lab

Inventaire des homonymes dans `C2-Lab/main` à `494242e4a9d82a933450ea17839a95d784645c28` et comparaison avec sa branche IPv4 à `e8dec6607bc44245b7c6dd3821fd7c003cc92032`. Les chemins ci-dessous sont relatifs à `r2d3-v1/`. Empreintes abrégées des blobs Git.

| Moteur | R2D3 convergé | C2-Lab | Point de vigilance |
|---|---|---|---|
| `asset-profiles.js` | `83fec1ac` | Racine `3e07e289`, MFC `706332c7`, stockage V2 `88d31303` | Seule la racine correspond à la base R2D3. Les deux variantes sont chargées par leurs bancs propres. |
| `ethernet-switching-v1.js` | `5f624cec` | Racine et MFC `e311019f` | Deux miroirs de la base. La copie MFC importe son propre Core. |
| `print-service-v1.js` | `477b5630` | Racine `b79f6e83`, MFC `4a787f1b` | Variante MFC distincte. Préserver son adaptateur et ses chemins. |
| `r2d3-core.js` | `e2b66095` | Racine main `e12aada9`, racine branche IPv4 `640ca87f`, MFC `ba11185b` | Le miroir IPv4 ne contient pas la validation publiée par Codex. Le Core MFC reste spécialisé. |
| `router-dhcp-service-v1.js`, `stp-v1.js` | `af0d6239`, `9a2e8b64` | Racine `875b16c1`, `e9643ae0` | Copies de la base. Vérifier les chaînes d’import lors d’une future synchronisation. |
| `router-routing-v01.js`, `switch-admin-ui-v1.js` | `3fc3e746`, `cc19831b` | Racine `9dc3067a`, `68e44fac` | Variantes déjà divergentes avant convergence. Appliquer des diffs ciblés après revue. |

Aucun homonyme dans les deux arbres inspectés pour les façades et adaptateurs `assembly-*.js`, `box-internet-v1.js`, `box-lan-dhcp-v1.js`, `ip-scanner-v1.js`, `network-client-dhcp-v1.js`, `wifi-admin-ui-v1.js` et `wifi-management-dhcp-v1.js`. Les bancs autonomes de C2-Lab demandent une vérification par leurs imports. Aucun fichier C2-Lab modifié.

## 4. Réserves pour la passation V24

- La montée en charge à 237 clients est couverte dans le Core autonome. Le parc assemblé à cette taille et l’épuisement APIPA complet des adaptateurs restent à tester.
- Conserver la réserve sur les MAC SVI tant qu’une identité canonique manque. Les nouveaux tests couvrent un prochain saut physique LC, sans assimiler l’ARP de l’hôte distant à celui de ce saut.
- Les réceptions métier natives après coupure/reprise, les commandes Windows assemblées, les variantes C2-Lab et la recette manuelle des topologies restent à coordonner.
- Les six arbitrages DHCP/IPv4 restent réservés au coordinateur. Aucun travail supplémentaire sur Internet, VPN, NAT, PAT, ArchirCore ou les règles MAC/OUI. Aucun Chromium, aucune PR et aucune fusion dans `main`.
