# Suivi Codex Internet V1

6 décembre 2026 · Coordination R2D3-V24

La branche `fix/codex-internet-v1` part exactement de `dca9939e5ccd3ac1b2aa8f5418c4b7e3aa076ec2`. Le contrat fonctionnel Internet V1 de C2, les suivis routage et fibre, le contrat de connectivité IP et le suivi de l’audit réseau définissent le périmètre. [Contrat de référence](https://github.com/chaoli22000bzh/C2/blob/6843ad8620f408b565d79a907d56ccc337c38af6/docs/CONTRAT_FONCTIONNEL_INTERNET_R2D3_V1.md)

## Exigences et preuves

| Exigences | Résultat et vérifications |
| --- | --- |
| INT-01 · R-INT-01 | Internet est un objet unique du registre. Points RJ45 et LC persistants, compatibles avec le câblage et indépendants en L2. Coupure, raccordement, restauration et conservation du WAN implicite des box vérifiés. SIM absente, désactivation et connexion mobile effective vérifiées. ArchirCore représente les liens fixes en trait continu, les connexions radio effectives en pointillé et les VPN dans la vue logique. |
| INT-02 · WAN-01 à WAN-09 · R-INT-02 | IPv4 automatiques dans `92.64.0.0/12`, validées par IPcalc, avec domaines /28 ou /29, passerelles réservées et DNS de référence. Core DHCP partagé, baux par interface, box, routeur multi-WAN, hôtes et mobile. 211 box distinctes, épuisement d’un domaine, APIPA, expiration après coupure et reprise vérifiés. Les autres IPv4 publiques restent disponibles en statique selon le plan, avec saisies erronées possibles. |
| INT-03 · R-INT-03 | Trajets aller-retour sur des WAN cuivre et LC, IP numérique indépendante du DNS, rejet d’une destination manquante, du mauvais préfixe, de la mauvaise passerelle et du doublon public. Réponse ICMP WAN distincte de l’état du service. Le cas ARP démontre le chemin distant via la box avant de comparer l’IPv4 LAN et la MAC du port du routeur interne à la destination. |
| INT-04 · R-INT-04 | NAT sortant transparent avec retour associé, bridge LAN 1 sans traduction, PAT Web derrière une box ou un routeur. Vérifications du port, du protocole, de la règle et du service. Le PAT UDP est exercé avec un service VPN configuré pour UDP. |
| INT-04 · R-INT-05 | VPN site à site cuivre/LC, deux directions, DNS distant, mauvaise clé, mauvais pair, chevauchements identiques ou partiels et coupure/reprise. |
| INT-04 · R-INT-06 | VPN nomade en mobile, Ethernet direct, Wi-Fi derrière NAT et bridge. Publication d’un serveur VPN interne derrière une box et derrière un routeur avec adresse, protocole et ports explicites. Mauvais port, mauvais secret, révocation, coupure, restauration et maintien de l’accès Internet après déconnexion vérifiés. |
| INT-05 · R-INT-07 | Le catalogue historique et les actifs du parc sont sélectionnés explicitement. Les collisions, adresses absentes et services arrêtés bloquent le chemin concerné. HTTP, DNS et les moteurs de service réutilisent l’observateur IP commun. Les suites historiques exercent aussi SMTP, Outlook, Cloud, impression et Identity Access/SMB. |
| R-INT-08 | Conservation des sauvegardes assemblées, des baux, caches et identités via la réconciliation. Migration de l’ancienne projection WAN routeur vérifiée. Convergence binaire A3.4 côté C2-Lab et distribution Identity Access épinglée vérifiées. |

Le plan WAN précise les plages, préfixes, passerelles, DNS et le traitement des attributions héritées. [Plan d’adressage public dans C2](https://github.com/chaoli22000bzh/C2/blob/f29fb0ca805be6257b3fd69aa2a13fc2b5b59c7e/docs/PLAN_ADRESSAGE_INTERNET_R2D3.md)

## Fichiers modifiés dans R2D3

- Registre, adressage, baux et réconciliation du parc via `src/asset-profiles.js`, `src/internet-addressing-v1.js`, `src/r2d3-core.js`, `src/assembly-v1.js`, `src/assembly-network-dhcp-v1.js` et `src/assembly-network-projection-v1.js`.
- Preuve physique, routage, NAT, catalogue et ARP via `src/assembly-network-ethernet-v1.js`, `src/assembly-network-routing-v1.js`, `src/assembly-internet-transport-v1.js`, `src/assembly-network-internet-v1.js`, `src/assembly-network-arp-v1.js` et `src/box-internet-v1.js`.
- PAT, VPN et réglages routeur via `src/assembly-network-pat-v1.js`, `src/assembly-network-vpn-v1.js`, `src/router-vpn-remote-v1.js`, `src/router-vpn-site-v01.js` et `src/router-interfaces-v1.js`.
- Applications via `src/assembly-cloud-v1.js`, `src/assembly-identity-host-v1.js` et `src/assembly-mail-v1.js`.
- Interfaces et projection graphique via `assembly-park-demo/shared/cabling-visual.js`, `src/assembly-cabling-ui-v1.js`, `src/assembly-network-ui-v1.js`, `src/archir-core-v1.js`, `src/archir-ui-v1.js`, `src/box-admin-ui-v1.js` et `src/router-admin-ui-v1.js`.
- Tests via `tests/assembly-internet-v1.test.mjs`, `tests/assembly-network-pat-v1.test.mjs`, `tests/box-admin-ui-v1.test.mjs`, `tests/box-internet-v1.test.mjs`, `tests/box-internet-wifi-v1.test.mjs`, `tests/box-pat-v1.test.mjs` et `tests/box-wan-v1.test.mjs`. Provenance et copie hors ligne dans `vendor/ipcalc/`.

## Commits et convergence

- R2D3 `a493c2c2b4fceb858702d2107434af86fd79075d` intègre le code et les scénarios. Le correctif ARP `3599a53ee4a8feffbc71803fca935d35896d175e` y est repris et adapté au domaine LAN composite après validation du routage. `017c5a24bfe16bb4d943ad00a8986cc291b1a6d8` ajoute les assertions de refus de pair, de chevauchement et de SIM absente sans modifier le code de production. [Branche R2D3](https://github.com/chaoli22000bzh/R2D3/tree/fix/codex-internet-v1)
- C2-Lab `48f01a00169922a5714ace6fa07c023cca97d160` et `c742c67a8b2c9da7c57982e7624d85286d4f9fd2` partent de la convergence réseau `de11bad9132b8f42c4c9c85203ceaecdd84c1dac`. Les miroirs du registre, du Core, du VPN et des interfaces routeur sont synchronisés. Les laboratoires Box utilisent des imports locaux, y compris les dépendances Wi-Fi manquantes. Les variantes autonomes spécialisées MFC et StorageCore sont préservées. [Branche C2-Lab](https://github.com/chaoli22000bzh/C2-Lab/tree/fix/codex-internet-v1)
- C2 `f29fb0ca805be6257b3fd69aa2a13fc2b5b59c7e` publie `docs/PLAN_ADRESSAGE_INTERNET_R2D3.md` sur la branche de mission. [Commit C2](https://github.com/chaoli22000bzh/C2/commit/f29fb0ca805be6257b3fd69aa2a13fc2b5b59c7e)

## Campagne groupée

| Recette | Cible | Résultat |
| --- | --- | --- |
| `npm test` | R2D3 `a493c2c`, Node 24.22.3 | **1007/1007** |
| `node --test --test-name-pattern='R-INT-05\|R-INT-06' tests/assembly-internet-v1.test.mjs` | R2D3 `017c5a2`, complément d’assertions | **4/4** |
| `node tests/convergence-a34.mjs native ../identity-source` et `node --test tests-integration/identity-access.test.mjs` avec `IDENTITY_ACCESS_SOURCE_ROOT` | R2D3 `a493c2c`, source C2-Lab `6bbe295aa67fcf4bd782447029153c490821aee8` | Empreintes conformes et **12/12** |
| `node --test r2d3-v1/*.test.mjs tests/*.test.mjs` et contrôle binaire A3.4 | C2-Lab `48f01a0` | **94/94**, contrôle binaire conforme |
| Entrées JavaScript des laboratoires Box LAN, Internet et PAT, chargées localement et appelées sous Node | C2-Lab `c742c67` | **12/12** parcours, avec les moteurs réels |

Les campagnes ci-dessus ont été exécutées localement. Les parcours Lab sous Node vérifient les imports et les interactions des moteurs. La recette visuelle et manuelle d’ArchirCore, notamment clair/sombre et responsive, reste à réaliser. Chromium, PR et fusion dans `main` ne font pas partie de cette publication.

## Anomalies corrigées et réserves

- Le PAT Box assemblé utilisait auparavant une adresse source déclarative. Le scénario de recette utilise maintenant un client externe réellement raccordé. Les refus sur désactivation, mauvais port/protocole et panne de service restent contrôlés.
- L’allocation WAN historique imposait 210 attributions, un préfixe et une passerelle uniques. Les nouvelles attributions dépendent d’un domaine et du Core DHCP. Les anciens WAN présents en sauvegarde sont maintenus pour préserver les scénarios.
- L’observation Internet rejetait le LC et le routage IP ne permettait pas de prouver le prochain saut via une box. Les deux parcours ont été raccordés aux moteurs communs et vérifiés.
- La première campagne a détecté une régression du setter IPv4 générique de la box. La synchronisation du bail WAN a été isolée de la saisie IPv4 cliente. L’assertion historique sur le refus du setter générique a été conservée.
- Une destination ou une sortie WAN qui possède plusieurs chemins également applicables demeure indéterminée. Le modèle V1 utilise les routes et passerelles prouvées et conserve les six arbitrages historiques DHCP/préfixes et l’identité MAC des SVI en réserve.
- Les recettes couvrent les topologies listées. Les applications sont limitées aux services livrés. Aucune clôture générale des constats d’audit, ni recette visuelle des variantes spécialisées du Lab, n’est revendiquée.
