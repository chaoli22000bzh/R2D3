# TP R2-10 : banc de recette pédagogique avant migration

Banc indépendant du banc bibliothèque V1.0.4, dont les modules sont importés depuis le snapshot versionné. Source : TP R2-10 « 3 BK, 1 VPN » et script R2-10_Initialisation.sql, sans reproduction du document original ni des données d'élèves.

## État initial

| Site | Serveur Eth0 vers switch | Switch vers box LAN1 |
| --- | --- | --- |
| Saint-Grégoire | LAN15 | LAN24 |
| Cesson | LAN16 | LAN23 |
| République | LAN16 | LAN23 |

3 switches 24 ports, 3 serveurs locaux et 3 Livebox Orange. 9 liaisons externes, dont 3 vers l'objet Internet natif. Aucun PC ou imprimante ajouté sans données de raccordement (ils ne figurent pas dans le script SQL). Les switches sont pris comme non administrables, le document ne précisant pas leur gestion ni le PoE. Les caractéristiques inconnues ne sont pas inventées.

## Écarts maîtrisés

Les Livebox R2D3 disposent de WAN1 RJ45 et de LAN1, contre Fibre et LAN01 dans GLPI. L'objet Internet est natif et non un équipement du parc ; il expose des points de raccordement effectifs. Les MAC et la configuration IPv4 par défaut viennent du moteur, aucun plan d'adressage n'étant fourni. Les services hébergés figurent sur le schéma général mais ne sont pas initialisés par le script SQL.

La migration complète n'est pas déclarée recettée : firewall distinct et inventaire de services externes à cadrer, VPN natif à configurer avec un plan IP. Le banc permet de consulter et modifier l'état initial, réaliser des opérations de parc/câblage et visualiser ArchirCore, exporter/restaurer le parc ou revenir à l'état initial. Aucun changement de moteur, aucune correction G01–G06 intégrée ici.
