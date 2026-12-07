# Recette Nova Services · ArchirCore V26

Base des moteurs vérifiée sur `feat/codex-v26-archircore-final` au commit `e5ee23f1fc0598964b9c2aedfd7274d95b90e9b8`. Le nouveau banc réutilise le répertoire Pages `recette-archir-v26`, dont les sources des moteurs correspondent à cette base. Les commandes de configuration sont contrôlées au démarrage. Le bouton **Rétablir le parc de référence** reconstruit le registre et rejoue les acquisitions et les connexions.

## Inventaire et réseau

30 équipements, plus Internet simulé. Le siège compte 14 actifs, les agences 13 et les nomades 3. La NetCam est dans le Bureau Commercial. Le smartphone est rattaché à un lieu indépendant « Nomade mobile », sans ville attribuée. Cork utilise le routeur générique natif. Aucun profil firewall compatible n’a été identifié dans le registre V26.

Un câble relie RTR-LYON à SW-L3-LYON. Les ports de transit sont en `10.0.0.1/30` côté routeur et `10.0.0.2/30` côté SVI du VLAN 90. Les trunks Lyon–Comptabilité et Lyon–Commercial portent respectivement 10/99 et 20/40/99. La borne AP-COM utilise un SSID non tagué sur un port Access 20. Le portable obtient bien un bail dans ce VLAN. La borne est configurée en gestion statique `192.168.20.20/24`. Les trois switchs de Lyon ont une configuration de gestion en `192.168.99.21–23`.

| Accès WAN | Adresse effective | Passerelle |
|---|---|---|
| Lyon | 94.81.0.5/29 | 94.81.0.1 |
| Namur | 94.81.1.5/29 | 94.81.1.1 |
| Bilbao via le bridge natif | 94.81.2.5/29 | 94.81.2.1 |
| Cork | 94.81.3.5/29 | 94.81.3.1 |
| Box domicile | 92.66.255.50/28 | 92.66.255.49 |
| Smartphone SIM 5G | 92.78.218.129/29 | 92.78.218.134 |

Les routeurs VPN utilisent des adresses statiques simulées acceptées par `staticInternetPlan`, le moteur VPN site à site exigeant un WAN statique. La box de Bilbao transmet cette configuration au routeur derrière LAN1 en mode bridge. Au domicile, l’observateur natif de transport confirme la traduction sortante de `192.168.1.100` vers `92.66.255.50`.

## Résultats réseau

| Contrôle | Résultat observé |
|---|---|
| DHCP central via IP Helper | Comptabilité : .10.100 et .10.101. Commercial : .20.100 à .20.102, dont le portable Wi-Fi. |
| DHCP agences et domicile | Chaque PC reçoit .100 dans son LAN. Le portable du domicile reçoit 192.168.1.100. |
| VLAN et IPv4 au siège | Niveau 2 isolé entre 10 et 20. Ping bidirectionnel Comptabilité–caméra et Wi-Fi commercial–SRV-INFRA. DNS central renvoie 192.168.99.11 pour srv-services.nova.test. |
| Déclarations VPN site à site | 6 relations et 12 terminaisons avec identifiants réciproques. Lyon annonce les 4 réseaux de service. Le transit ne figure pas dans les annonces. |
| Transport VPN site à site | 12 terminaisons opérationnelles côté transport. Ping bidirectionnel pour les 3 paires d’agences, y compris via le bridge Bilbao. |
| VPN nomade | Deux sessions simultanées, 192.168.200.10 et 192.168.200.11. Le DNS 192.168.99.10 est transmis aux deux clients. |
| Joignabilité des VLAN de Lyon par VPN | Échec agence ↔ Lyon et nomade ↔ SRV-INFRA. DNS central indisponible sur ces parcours. Le DNS central n’est pas distribué par le DHCP des agences. |
| Services | Disponibilité réseau AD DS, SMB, SMTP et IMAP depuis la Comptabilité, réponse de l’annuaire natif, dépôt SMB validé sur le partage Comptabilite avec le compte local dédié. Travail d’impression accepté par le MFC. Numérisation SMTP envoyée à la boîte commerciale par le moteur natif. |
| Quatre vues | Physique, Géographique, VLAN et IPv4 vérifiées dans Chromium. Les liaisons VPN sont absentes de la vue physique. |

## Dépendance de routage à arbitrer avec V26

`vpnLanAnchors` dans `assembly-network-vpn-routes-v1.js` exige une interface LAN du routeur VPN dans le même domaine Ethernet et le même sous-réseau que le terminal. Les LAN de Lyon sont derrière les SVI, tandis que le seul LAN de RTR-LYON est le /30 de transit. Les sélecteurs VPN transportent les annonces mais ne créent pas de route vers ce saut suivant. Le moteur de switch expose les SVI et le routage entre VLAN directement raccordés. Le modèle V26 ne fournit pas de commande de route statique permettant d’établir l’aller et le retour via le transit, y compris pour le pool nomade. Le contrôle `network.vpn.remote.ping` retourne `network_down` et « LAN distant inaccessible » vers SRV-INFRA. Le réseau conserve le transit unique prévu.

L’autorisation SMB avec un compte du domaine vérifie l’accès AD DS depuis l’hôte du partage. Lorsque ce serveur est aussi l’unique contrôleur de domaine, cette vérification sur lui-même échoue dans le moteur natif. Le test de dépôt emploie le compte local fictif `SRV-SERVICES\recette`, doté de droits d’écriture sur le partage et le dossier Comptabilite.

## Anomalie distincte · grand parc

Le cahier du 7 décembre signale environ dix minutes de chargement ainsi que des croisements rendant le rendu inexploitable sur le parc de 240 actifs. Constat historique hors de cette recette, non remesuré ici.

## Reproduire les contrôles

Depuis ce répertoire, exécuter `node --test recette.test.mjs`. Pour la vérification des quatre vues, servir la racine du dépôt avec `python -m http.server 3000` et exécuter `node browser.mjs` depuis ce répertoire avec Playwright et Chromium installés. Le script accepte l’URL complète du banc en argument. La variable `CHROMIUM` permet de choisir le binaire.

Sur l’exécution locale de référence (Chromium, 1440 × 1000), le premier affichage complet a pris environ 6,5 s. Les bascules géographique, VLAN et IPv4 ont pris environ 90 ms, 144 ms et 1,1 s respectivement, interactions du navigateur comprises.

## ArchirCore 1.0.11 · zoom

**Vue complète** mesure la largeur et la hauteur du contenu placé dans le cadre. Le zoom retenu est le plus grand pour lequel le cadre tient, par pas de 1 %. Le bouton affiche les équipements en détail dans la vue physique, rouvre les lieux en géographie et réinitialise le filtre VLAN.

En géographie, chaque lieu possède son propre contrôle de repli. Utiliser le curseur ou la molette conserve l’état des lieux. Le test Chromium groupé `node browser-zoom.mjs` couvre Nova Services, Petite entreprise et Entreprise internationale à quatre résolutions en thèmes clair et sombre. Il vérifie l’absence de débordement et le débordement au point de zoom suivant, sauf au maximum du curseur.

## ArchirCore 1.0.12 · géographie

La grille adaptative de la 1.0.10 place de nouveau les pays côte à côte quand la largeur au zoom choisi le permet. Les sites et les salles reprennent leur présentation imbriquée. Le zoom conserve les équipements des lieux ouverts, et **Vue complète** rouvre toute l’arborescence avant le calcul du cadrage.

La recette groupée `node browser-zoom.mjs` vérifie les 30 équipements de Nova Services à 55 %, 95 %, 100 % et 150 %, l’imbrication des salles à Lyon, la disposition des pays, la persistance du repli et le cadrage complet. Le même script exécute les contrôles de non-régression des quatre vues.
