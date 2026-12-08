# ArchirCore V26 · Rapport de convergence et de recette

7 décembre 2026 · ArchirCore **1.0.10** · Branche `feat/codex-v26-archircore-final`

## Révisions et résolutions

| Référence | SHA |
| --- | --- |
| Ancêtre commun | `d330da15fb6e21069601f49cc386b167b712b84d` |
| Base de travail réseau et VPN | `4ce6d594071c9bd5abb209b584713efcfb8b810f` |
| Réseau V25 inclus dans la base | `c99815929d457bc576102054042af54754db1679` |
| ArchirCore quatre vues | `f7236214360d489fb78fef7966c8e9f62ef315e5` |
| Convergence locale à deux parents et finitions | `129607959d10ef1bcb36629f1980045348c86b8c` |
| Ajustement des cartes réseau dans le tracé par pistes | `b7fa234003ff60570bf985dff0f73a7b18e5dd8f` |
| Contrôles Chromium finaux | `66144b38af321da180ce8879dc2e697f4231d466` |
| Distribution native Identity Access, C2-Lab | `6bbe295aa67fcf4bd782447029153c490821aee8` |

La comparaison à trois voies a retrouvé les quatre intersections prévues. Le diff du commit de convergence compte 121 fichiers, 7 679 insertions et 716 suppressions depuis la base VPN. Il inclut l’historique des preuves et le rattrapage des modules du banc autonome. [Diff depuis la base VPN](https://github.com/chaoli22000bzh/R2D3/compare/4ce6d594071c9bd5abb209b584713efcfb8b810f...129607959d10ef1bcb36629f1980045348c86b8c)

| Fichier canonique | Résolution |
| --- | --- |
| `src/assembly-network-ethernet-v1.js` | Ajout des projections facultatives `physicalLinks`, domaines et observations autour du moteur V25. Le chemin standard conserve les modes Ethernet, AP RJ45/LC, STP et les limites de preuve de la base. |
| `src/assembly-network-vpn-v1.js` | Conflit résolu avec le blob exact de la base validée. Les modules de routes VPN, de configuration site à site et de sessions nomades ont aussi été comparés à la base. |
| `src/assembly-v1.js` | Ajout des requêtes `archir.ethernet` et `archir.ipv4`. La vue IPv4 appelle la même observation `tunnels()` que `network.vpn.tunnels`. Restauration des seuls nouveaux objets DHCP de réserve Internet par réconciliation, avec conservation des validations et des migrations existantes. |
| `src/asset-profiles.js` | Conflit résolu en conservant les API et epochs VPN par actif, interface et compte. Réintégration de `seedInternet`, des réserves RJ45 et LC automatiques et des libellés stables INT-C13. |

Les modules réseau modifiés par V25 et nécessaires au banc ont été synchronisés dans `recette-internet-v1/src/`, avec les dépendances nouvelles du VPN et des commandes réseau Windows. Les deux entrées du banc utilisent des alias d’import cohérents avec la version de recette. Le mode propre au banc Internet et ses diagnostics restent disponibles.

Les contrôles AUD-020 préparés dans R2D3 `db686c7` et C2-Lab `443866a` ont été examinés. Le premier paramètre la révision Lab de la campagne navigateur et élargit ses chemins surveillés. Le second prépare la recette Node groupée Lab et paramètre la référence R2D3. Leur convergence et la synchronisation des autres miroirs relèvent du coordinateur. Aucun workflow temporaire, changement C2-Lab, D3 ou Users, aucune PR, publication vers `main` ni commande GitHub Actions.

## Comportements livrés

- **Physique et IPv4.** La même observation des attaches au nuage détermine le nombre d’actifs raccordés. Aucun nuage à zéro, placement compact à un, bandeau haut à partir de deux. Une réserve ou un demi-câble ne compte pas, et les raccordements parallèles du même actif comptent une fois. Le tracé respecte les liaisons et conserve les ports de réserve dans les sélecteurs. La vue physique exclut les VPN et le nuage ne fournit pas de transit L2.
- **IPv4.** Les cartes réseau conservent leur bordure bleue et leurs dimensions suivent le texte CIDR et les indications affichées. Les VPN site à site sont regroupés par identités des deux tunnels. L’état opérationnel exige les observations concordantes du moteur. Les détails montrent les sélecteurs, métriques et motifs. Deux sessions nomades distinctes gardent leur IPv4 virtuelle et leur véritable terminaison derrière PAT. Les clés et mots de passe sont absents de la projection.
- **Navigation.** Le glissement à la souris depuis le fond du schéma permet le panoramique. La capture du pointeur démarre depuis le fond, avec un seuil de cinq pixels avant déplacement. La molette, Vue complète, les fiches et les liens cliquables gardent leurs commandes.
- **VLAN.** Chaque liaison observée présente ses deux équipements et leurs modes. Le trait double signale un Trunk étiqueté et le trait interrompu le blocage STP. Les continuités indéterminées restent signalées. Les quatre domaines du VLAN 10 du parc international restent distincts. La présentation est soumise à la recette humaine.
- **Géographique.** Le module de vue a été comparé au blob de la version quatre vues et lui est identique.
- **Parc V26.** Les configurations utilisent les APIs du registre et de l’assemblage. Lyon, Namur, Bilbao et Cork ont des LAN et des VLAN configurés, dont un Trunk réel à Lyon et un transit /30. Lyon partage un WAN entre plusieurs tunnels, dont deux parallèles vers Namur. Quatre paires sont opérationnelles et le tunnel parallèle de secours est désactivé. Deux sessions nomades simultanées rejoignent la même terminaison derrière PAT. L’entrée historique `?archir=international` reste disponible.

## Campagne locale

| Contrôle | Commande depuis R2D3 | Résultat |
| --- | --- | --- |
| Node | `npm test` | 1 070 réussis, zéro échec ou ignoré. |
| Distribution Identity Access | `node tests/convergence-a34.mjs native ../C2-Lab` | Empreintes natives conformes. |
| Identity Access réel | `IDENTITY_ACCESS_SOURCE_ROOT=../C2-Lab/identity-access-v1 node --test tests-integration/identity-access.test.mjs` | 15 réussis, zéro échec ou ignoré. |
| Quatre vues et parcs historiques | `node tests/browser-archir-four-views.mjs` | Quatre vues sur trois formats en clair et sombre, deux entrées du banc. Six parcs historiques à trois zooms. Parc V26, panoramique, bandeau IPv4, Trunk, cinq relations site à site et deux nomades. |
| Interactions physiques historiques | `node tests/browser-archir-physical.mjs` | Sept parcours réussis, dont le parc dense à 34 actifs. Contrôles des câbles, fiches, interfaces, molette et largeur. |
| Invariants géométriques Chromium | `node tests/browser-archir-geometry.mjs` | 52 rendus vérifiés, dont les maillages à 34 et 240 actifs et le parc à 21 raccordements Internet. [Mesures](docs/recette-archircore-v26/geometrie.jsonl). |
| INT-C13 et régressions Internet | `node tests/browser-internet-final.mjs` | Cinq parcours réussis, dont quatre raccordements successifs INT-C13 sur chacun des deux formats et contrôles WAN DHCP, bridge et PAT. |

Les onze tests Node supplémentaires se répartissent en six tests des quatre vues hérités de 1.0.9, trois tests INT-C13, un cas géométrique supplémentaire et un test du parc V26. La couverture 1 059 + 15 de la base est conservée. Le test de seuil adapte l’assertion au §5 de la passation (deux actifs), ajoute une réserve demi-raccordée et vérifie aussi la projection IPv4. Les contrôles historiques du numéro de version attendent 1.0.10.

La campagne Node complète et Identity Access a précédé l’ajustement des cartes dans le tracé par pistes. Après cet ajustement, les 15 tests Node ciblés des quatre vues et de la géométrie ont réussi. Chromium a aussi rejoué le parc V26 et les six combinaisons écran et thème du parc international après l’ajustement. Un contrôle tactile à 390 × 844 a ouvert la vue IPv4, Vue complète et la fiche de SW Accès Lyon depuis VLAN.

Chromium 156 et Playwright 1.65.2 ont utilisé `CHROMIUM_EXECUTABLE=/usr/bin/chromium`, un serveur HTTP local pour l’automatisation et le répertoire `docs/recette-archircore-v26/` pour les preuves. Ce serveur ne fait pas partie de la livraison enseignante.

## Captures

- Parc de référence V26 [VLAN](docs/recette-archircore-v26/v26-vlan.png) et [IPv4](docs/recette-archircore-v26/v26-ipv4.png).
- Cas denses [21 raccordements Internet](docs/recette-archircore-v26/internet-21-wan-100.png) et [maillage à 240 actifs](docs/recette-archircore-v26/maillage-240-100.png).
- Parc international [Physique](docs/recette-archircore-v26/physique.png), [Géographique](docs/recette-archircore-v26/geographique.png), [VLAN](docs/recette-archircore-v26/vlan.png), [IPv4](docs/recette-archircore-v26/ipv4.png).

## Publication de la recette enseignante

La configuration GitHub Pages vérifiée par `gh api repos/chaoli22000bzh/R2D3/pages` publie depuis `main:/`. La branche de travail n’a donc pas d’URL de recette sur cet hébergement. La publication approuvée du banc V26 et la validation humaine restent à réaliser.

Lorsque le coordinateur dispose d’un hébergement statique de recette autorisé, publier l’arborescence `recette-internet-v1/` issue de `66144b38af321da180ce8879dc2e697f4231d466` en gardant ses chemins relatifs, notamment `assembly-park-demo/`, `src/` et `vendor/`. Sous le préfixe publié, ouvrir `assembly-park-demo/?archir=v26` et vérifier dans une session enseignante l’accès direct, le titre **Recette Internet et ArchirCore 1.0.10**, le chargement des modules et les quatre vues. Pour les vérifications historiques, utiliser `?archir=international` ou `?internet=1&parc=C&enrichi=1` sous la même entrée. Le coordinateur pourra communiquer l’adresse après ces vérifications.

La lisibilité finale du VLAN et des parcs denses reste soumise à l’appréciation de l’enseignant. Les limites de preuve des moteurs restent visibles, en particulier les continuités Ethernet indéterminées et les pairs VPN non résolus. Une observation VPN opérationnelle décrit le transport du tunnel. La validation applicative dépend des tests de bout en bout correspondants.
