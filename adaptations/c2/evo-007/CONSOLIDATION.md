# EVO-007 · Transmission des cinq lots Windows Server

**État de la livraison** Les lots 1 à 4 ont reçu les validations graphique et technique, avec les réserves d’intégration consignées. Intégration_04 a validé le lot 5 RC1 avec réserves. La RC1.1 est proposée pour lever C1 et C2. Sa contre-validation et la validation graphique de Charles restent attendues.

Branche dédiée `feat/evo-007-windows-server`. Aucun raccordement définitif avant le feu vert d’Intégration_04. Ce dossier référence les sources et les bancs autonomes. Il ne contient aucun installateur.

| Lot et dossier de validation | Version retenue | Banc autonome | Dépendances |
|---|---|---|---|
| [1 · Active Directory](lot1/README.md) | RC1 | [Ouvrir](lot1/EVO-007-AD-RC1.html?raw=1) | Session, domaine, administration distante |
| [2 · Gestion de l’ordinateur](lot2/README.md) | RC1.1 | [Ouvrir](lot2/EVO-007-Local-RC1.1.html?raw=1) | Lot 1, habilitations locales, identités protégées |
| [3 · Permissions NTFS](lot3/README.md) | RC1 | [Ouvrir](lot3/EVO-007-NTFS-RC1.html?raw=1) | Lots 1 et 2, dossiers, héritage, droits effectifs |
| [4 · Partages SMB](lot4/README.md) | RC1 | [Ouvrir](lot4/EVO-007-SMB-RC1.html?raw=1) | Lots 1 à 3, services réseau et sessions clientes |
| [5 · Explorateur commun](lot5/README.md) | RC1.1 corrective | [Ouvrir](lot5/EVO-007-Explorateur-RC1.1.html?raw=1) | Lots 1 à 4, bureau Windows, Stockage et Identity Access |

## Repères techniques

Le constructeur du lot 4 compose le module candidat d’administration avec les lots 1 à 3. Le lot 5 vérifie ce résultat et réutilise les propriétés des dossiers. Il produit les candidats du bureau et de l’Explorateur dans une sortie séparée. Les bancs HTML ont chacun leur parc en mémoire. Les fenêtres du banc du lot 5 partagent le même parc.

Les essais indépendants du coordinateur sur la RC1 ont confirmé la coexistence des cinq lots sur R2.6.5 et R2.6.6 et la concordance des exports C² individuels et collectifs sur les parcours locaux testés. Les résultats RC1.1 consignés dans le lot 5 sont ceux du banc local.

## Points de décision pour Intégration_04

1. Rejouer C1 après insertion de la réserve, retour aux dossiers locaux et reprise. Vérifier la priorité au support monté et l’identification de la nouvelle réserve vierge. Rejouer C2 sur une vraie prise en main distante avec et sans support déjà monté.
2. Préserver les correctifs R2.6.5 et R2.6.6. Examiner les différences avec les ressources de l’hôte cible avant toute décision de raccordement. Les bancs historiques restent épinglés à R2 v1.5.
3. Confirmer les unités d’organisation, les droits de consultation de l’administrateur local et le cas des machines non membres. Fournir protectedLocalObjects par machineId, type et id pour les scénarios réels.
4. Préserver les décisions d’accès du moteur, les sessions SMB, les règles de lecteurs et les contrôles de concurrence. La copie entre Stockage et Identity Access relève d’une évolution indépendante. Aucun transfert intermédiaire.
5. Conserver la collecte existante et contrôler les preuves, sauvegardes, reprises, exports pseudonymisés, remises et isolation des copies lors de la recette autorisée. Une commande appliquée ne confirme pas une sauvegarde serveur.

## Intégrité

Depuis ce dossier, vérifier les cinq HTML retenus avec `sha256sum -c CINQ-LOTS.sha256`. Chaque lot fournit son manifeste SHA256SUMS.txt et sa procédure de reconstruction. Le détail des tests ciblés figure dans le [dossier du lot 5](lot5/README.md).
