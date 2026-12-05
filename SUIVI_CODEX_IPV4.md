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

## 2. Reproductions et corrections publiées

- Point de reprise initial : `4e26951`. Deux échecs reproduits avant correction et conservés comme tests de régression.
- Ping numérique assemblé : une destination `null` pouvait correspondre à la propre interface du poste sans IPv4 et produire un succès. La façade valide désormais la destination avec le parseur du Core avant de rechercher l’interface cible. Les valeurs absentes, vides ou hors plage sont vérifiées.
- APIPA autonome : le scénario temporaire ne contenait que les interfaces du demandeur. Deux actifs isolés pouvaient légitimement choisir la même APIPA, puis une nouvelle demande après raccordement la laissait en double. L’adaptateur soumet au Core les adresses déjà utilisées des pairs à partir du registre et de la preuve L2 du parc. Il conserve la distinction entre isolation démontrée et domaine inconnu, sans nouvelle politique d’allocation.
- Le retour DHCP après expiration, la conservation d’un bail valide, l’APIPA après ajout/retrait réel et la restauration sont testés via la façade assemblée. Les tests vérifient également le ping avec DNS absent ou erroné, la résolution via un DNS joignable et un trajet inter-VLAN qui réussit en IP mais laisse le cache ARP vide faute de MAC SVI canonique.
- Correctif et cinq tests supplémentaires publiés dans `e82c9b89f13635a29a13426769896e7ea1161cd6`. Les assertions de départ sont conservées.

## 3. Recette finale sur le commit correctif

| Commande | Tests | Réussis | Échecs | Annulés | Ignorés | Todo | Code |
|---|---:|---:|---:|---:|---:|---:|---:|
| Commande ciblée de la passation IPv4 (§7.1) | 133 | 133 | 0 | 0 | 0 | 0 | 0 |
| `npm test` | 945 | 945 | 0 | 0 | 0 | 0 | 0 |

Commande ciblée, exécutée depuis `/workspace/R2D3` avec Node 22.23.5.

```bash
node --test tests/{dhcp-expiry-apipa,ipv4-conflict,arp-windows,assembly-network-conflicts-v1,assembly-network-dhcp-v1,assembly-network-box-v1,box-internet-v1,network-client-dhcp-v1,wifi-management-dhcp-v1,box-lan-dhcp-v1}.test.mjs
```

- Les 237 clients demandeurs ont été testés sur le Core autonome en l’absence de serveur DHCP. Les 237 APIPA sont valides et distinctes dans le domaine, avec réutilisation isolée, détection du conflit après rapprochement et résolution après une nouvelle demande. La recette assemblée utilise des parcs plus petits.
- Bridge : les tests existants confirment l’accès HTTP numérique avec DNS absent et erroné. ARP : tests locaux par interface, purge et sauvegarde/restauration, MAC du routeur local sur un trajet routé et absence de MAC fictive pour la destination distante ou la SVI.
- Journaux locaux : `/workspace/scratch/ipv4-validation/{target-initial,full-initial,reproductions,target-final,full-final}.tap`.

## 4. Réserves et convergence future

- La montée en charge du parc assemblé à 237 clients, l’épuisement complet de l’espace APIPA dans tous les adaptateurs, les commandes Windows en interface et les cas ARP Box/gestion restent à vérifier. Le routage via SVI est couvert par un test de refus d’apprentissage en l’absence d’identité canonique. Toute future identité SVI doit venir du registre.
- Lors de la convergence, préserver ensemble le support fibre dans la projection et les preuves de chemin, la migration pré-Fibre, la validation des sauvegardes IPv4 et des caches ARP, et les baux existants. Examiner en particulier `assembly-v1`, `assembly-network-dhcp-v1`, `assembly-network-conflicts-v1` et leurs dépendances de routage. Vérifier en test cuivre, fibre et mixte après réconciliation. Aucun merge effectué.
- Pour C2-Lab, comparer les variantes réellement importées avant de synchroniser le Core ou de reprendre un adaptateur. Le miroir déjà relevé dans la passation doit être comparé au nouveau commit IPv4. Les variantes spécialisées et la campagne inter-dépôts restent à la charge de la convergence.
- Les six arbitrages réservés restent ouverts : passerelle obligatoire, suppression de la dernière plage, recouvrement des plages, autorités multiples, préfixes /0 /31 /32 et plafond de 255 adresses par plage.
- Aucun changement fonctionnel Internet, VPN, NAT, PAT, ArchirCore, ni de règle MAC/OUI dans le correctif Codex. Aucun Chromium, aucune PR et aucune fusion dans `main`.
