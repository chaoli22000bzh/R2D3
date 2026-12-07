# ArchirCore 1.0.9 · Quatre vues

Branche [feat/codex-archircore-four-views](https://github.com/chaoli22000bzh/R2D3/tree/feat/codex-archircore-four-views), créée depuis [7f1507ab](https://github.com/chaoli22000bzh/R2D3/commit/7f1507abfe81b12b07e608c2f39995dbbc713e7a), tête vérifiée de la branche ArchirCore 1.0.8. [Rapport de référence](SUIVI_CODEX_ARCHIRCORE_108_LAYOUT_COMPACTION.md)

## Livraison

| Lot | Commits | Fichiers principaux | Réalisation |
|---|---|---|---|
| A · Physique | `5aac336`, `cec8760` | `archir-core-v1.js`, `archir-layout-v1.js`, `archir-track-layout-v1.js`, `archir-branch-layout-v1.js`, `archir-ui-v1.js` | Barre Internet dès trois équipements distincts, pistes de secours compatibles avec la barre, ancrages distincts centrés quand possible, localisation utilisée pour départager des placements, zoom à la molette dans le schéma. |
| B · Géographique | `c1dd3be` | `archir-geography-v1.js` | Zones imbriquées issues des lieux du parc, équipements affectés directement, lieux vides au niveau de détail, zone « Sans localisation », zoom par niveaux et accès aux fiches. |
| C · VLAN | `30b0891`, `cec8760` | `archir-ethernet-v1.js`, `archir-vlan-view-v1.js`, `assembly-network-ethernet-v1.js`, `assembly-v1.js` | Domaines par continuité Ethernet observée. Affectations Access, Trunks et VLAN transportés, blocages STP, switches non administrables, correspondances SSID/VLAN, filtrage sans fusion des groupes de même numéro. Les déclarations sont consultables lorsque le passage reste indéterminé. |
| D · IPv4 | `f2dffcd`, `cec8760`, `c86f7cc` | `archir-ipv4-v1.js`, `assembly-network-vpn-v1.js`, `assembly-v1.js` | Préfixes CIDR, frontières et WAN, jonctions de routage, transit et SVI, tunnels site à site et nomades avec état et véritables extrémités. Des réseaux de même préfixe restent distincts sans preuve Ethernet commune. |
| Navigation et recette | `7d25dd0`, `62e2ce7`, `c86f7cc` | `archir-ui-v1.js`, `assembly-park-demo/{index.html,main.js,archir-international-fixture.js}` | Quatre boutons de vue, consultation en lecture seule et parc international dans les fixtures. Les copies correspondantes du banc autonome `recette-internet-v1/` portent le même code. |

Les modules ci-dessus se trouvent dans `src/` et, pour le banc autonome, dans `recette-internet-v1/src/`. Le commit `b6839c2` ajoute les contrôles. Les tests sont dans `tests/archir-four-views.test.mjs`, `tests/browser-archir-four-views.mjs` et `tests/browser-archir-physical.mjs`. Les preuves visuelles sont dans `docs/recette-archircore-quatre-vues/`.

### Composants et interfaces réutilisés

- Physique et IPv4 reprennent les cartes SVG, les pictogrammes ArchirCore et le calcul de tracé existant. Les vues géographique et VLAN emploient les mêmes pictogrammes. Les quatre vues ouvrent la fiche active par le rappel `onOpenAsset` de l’hôte.
- Géographique lit `place.list` et `asset.list`. Le placement physique lit les observations de câblage, Wi-Fi et mobile existantes. Les ports Internet libres servent à la consultation et ne comptent pas dans le seuil de la barre.
- `archir.ethernet` expose en lecture seule les domaines du moteur Ethernet d’assemblage, ses résultats STP et les attaches Wi-Fi. `archir.ipv4` réemploie cette continuité, les interfaces IPv4 effectives, les SVI, le calcul CIDR d’IPcalc et l’observation des VPN d’assemblage. Les requêtes et commandes réseau historiques gardent leur comportement.
- Références lues dans C2 à la révision consignée ci-dessous. Cahier des charges, plan de réalisation, contrat fonctionnel ArchirCore, contrat réseau V0.3, contrat de connectivité IP, contrat Internet V1 et contrat technique R2-P1.

## Recette humaine

Depuis la racine du dépôt, servir la branche avec `python3 -m http.server 8766`. Ouvrir `http://localhost:8766/recette-internet-v1/assembly-park-demo/?archir=international`. L’entrée `/assembly-park-demo/?archir=international` permet aussi la recette. Utiliser les boutons **Physique**, **Géographique**, **VLAN** et **IPv4** dans ArchirCore.

| Vue | Contrôles sur le parc international | Capture |
|---|---|---|
| Physique | Une barre Internet et six raccordements verticaux, sans cordon entre les pays. Déplacer le pointeur sur le schéma et utiliser la molette, puis **Vue complète**. | [Physique](docs/recette-archircore-quatre-vues/physique.png) |
| Géographique | Quatre pays, des équipements directement affectés et des équipements en sous-lieux, des extensions vides et un poste sans localisation. **Vue complète** affiche les totaux et **Voir le détail** rend les équipements consultables. | [Géographique](docs/recette-archircore-quatre-vues/geographique.png) |
| VLAN | Sélectionner **VLAN 10** et vérifier les quatre domaines distincts. Revenir à **Tous les VLAN** pour consulter les autres affectations. | [VLAN](docs/recette-archircore-quatre-vues/vlan.png) |
| IPv4 | Suivre les sous-réseaux WAN vers Internet, les trois tunnels et leurs deux extrémités, puis repérer `10.90.0.0/30` entre le routeur et le switch L3. Déplier les relations pour lire l’état des VPN. | [IPv4](docs/recette-archircore-quatre-vues/ipv4.png) |

Les parcs historiques restent accessibles avec `?archir=petite-entreprise`, `?archir=pme`, `?archir=multisite`, `?archir=lycee`, `?archir=infrastructure` et `?internet=1&parc=C&enrichi=1`. Le parc multisite historique conserve ses interconnexions fibre.

## Validation

- **Node** · Suite `npm test` réussie, **1 024 tests**, dont six tests ciblés ArchirCore. Vérification du seuil Internet de zéro à quatre équipements avec cordons parallèles, du parc vierge, de la hiérarchie géographique, des cas Access/Trunk et STP, du switch neutre, du Wi-Fi, du multi-interface, des préfixes égaux séparés, du transit /30 et de la terminaison VPN nomade derrière PAT. Le test ciblé a aussi été rejoué après ajout d’une coupure WAN sur un VPN site à site.
- **Identity Access** · Vérification native A3.4 réussie et **12 tests d’intégration** réussis avec la dépendance C2-Lab épinglée à `6bbe295`.
- **Chromium historique** · `browser-archir-physical.mjs` a réussi sept parcours physiques. `browser-archir-geometry.mjs` a réussi les contrôles de 52 rendus, dont un parc à 21 raccordements Internet et un maillage de 240 actifs. Les attentes historiques ont été conservées, avec actualisation du numéro de version affiché.
- **Chromium quatre vues** · Les quatre vues ont été parcourues sur 1 366 × 900, 768 × 1 024 et 390 × 844, en clair et sombre, sur les deux entrées du banc. Le contrôle a couvert la molette, la navigation sémantique, l’ouverture d’une fiche, le filtre VLAN 10 et les trois VPN dessinés sur le parc international. Les six parcs historiques ont également passé les contrôles géométriques aux zooms 50, 85 et 100 %. Le contrôle ciblé des deux derniers parcs a été repris après augmentation du délai d’initialisation au seuil utilisé par le banc de comparaison historique.
- Recette humaine à effectuer. Le contrôle automatisé couvre les interactions, le débordement horizontal et les tracés. L’appréciation de la lisibilité et des choix de placement reste à confirmer sur les grands parcs.

## Limites et convergence

- Sur le parc historique de 240 actifs, un relevé Chromium a mesuré environ **68 s** dans l’initialisation de l’assemblage, avant le montage d’ArchirCore. Le montage initial d’ArchirCore a ensuite pris environ **0,4 s** sur ce relevé. Le chemin de démarrage de l’assemblage est resté hors périmètre.
- Le tracé par pistes conserve les raccordements et les invariants géométriques des grands parcs avec un canevas parfois plus étendu. Quand aucun tracé compatible avec la barre n’est trouvé, la vue signale le défaut de placement. La vue complète des parcs denses peut encore demander du défilement.
- Les domaines Ethernet hors du périmètre de l’observateur restent indéterminés. Cela comprend notamment certaines liaisons Access/Trunk et boucles mixtes. Les liens VLAN sont présentés par domaine avec leurs extrémités et leurs étiquettes. Les switches conservent leur pictogramme de synthèse.
- IPv4 cartographie les interfaces et les observations disponibles. La présence d’un préfixe ou d’un tunnel déclaré ne prouve pas une communication applicative. Le statut site à site « opérationnel » correspond à la paire et au transport validés par le moteur. Un pair non résolu est signalé, avec son préfixe distant déclaré s’il est disponible. Les sessions nomades sont volatiles et une session supprimée ne fournit plus de client distant à représenter.
- C2 et C2-Lab ont été consultés en lecture seule. La coordination pourra reprendre les modules ArchirCore et les deux requêtes de projection dans l’hôte qui fournit la fiche équipement, puis vérifier les imports et versions du miroir `r2d3-v1/` de C2-Lab. Cette branche ne contient aucune convergence avec l’audit réseau parallèle ni modification de D3. Aucune fusion, aucune PR et aucun déclenchement manuel de GitHub Actions.

Références consultées · C2 `68a77f5` · C2-Lab `494242e`.
