# EVO-033 • Bilan technique du 2 janvier 2027

**Périmètre technique validé sur le candidat V08.** R19 est levée pour la HL-L8260CDW. R20 est reportée. Le contrôle de l’affichage du TP approuvé et la validation de la notation restent à réaliser en séance.

Ce bilan fixe les références de recette, indépendamment du calendrier de fusion et d’installation.

| Référence | Portée |
|---|---|
| [R2D3 89dbf61c](https://github.com/chaoli22000bzh/R2D3/commit/89dbf61c) | Dernière modification du moteur dans le candidat, correctifs S3 et S4 |
| [R2D3 53584c41](https://github.com/chaoli22000bzh/R2D3/commit/53584c41) | [Consolidation V08](EVO-033-CONSOLIDATION.md), même moteur |
| [C² 18614f39](https://github.com/chaoli22000bzh/C2/blob/18614f39b9b8a30f7127d99039c1505af19a1070/docs/EVO-033-RECETTE-R21.md) | Recette croisée, projecteur, confidentialité et réserves de séance |

## Fonctionnalités et limites

| Ensemble | Fonctionnement retenu |
|---|---|
| [A](EVO-033-LOT-A.md), [B](EVO-033-LOT-B.md), [C](EVO-033-LOT-C.md) | Installation Windows, ports, pilotes, spouleur, file, tests et diagnostic réseau Brother. Un test antérieur à la dernière intervention ne valide pas la correction. Les commandes collectives ne prouvent pas un geste individuel. |
| [D](EVO-033-LOT-D.md), [E](EVO-033-LOT-E.md), [F](EVO-033-LOT-F.md) | ControlCenter4, destinations Canon, remise et preuves. L’export autonome conserve les conditions de départ. Un envoi erroné reste traçable après correction. Le retour de note contrôle la copie, la génération et la remise. |
| [O1](EVO-033-ORIGINAUX-O1.md), [O2](EVO-033-ORIGINAUX-O2.md), [O3](EVO-033-ORIGINAUX-O3.md), [O4](EVO-033-ORIGINAUX-O4.md) | État physique, acquisition recto verso, transmission, consultation et reprise. Les contrôles O9 à O15 protègent la continuité des gestes, l’ordre des pages, les références des pièces jointes et l’attribution des consultations. |
| [Canon V1.4](EVO-033-CANON-V14.md) et [V1.5.1](EVO-033-CANON-V151.md) | Panneau séparé du matériel et de la table. Lectures successives R6, USB, cassettes, priorité et annulation. La position dans la file prête distingue un déplacement effectif d’un travail déjà premier. |
| [Canon Services](EVO-033-CANON-SERVICES.md) | Scanner, SMB, SMTP et Cloud. Validation SMTP, accès unique à la fiche, autorisations communes avec Composants. Sur C3826i, le profil propose 100, 200 ou la vitre seule. La capacité conservée ne prouve pas une référence commerciale. |
| [Brother V1.1](EVO-033-BROTHER-R21-AUTO.md) | HL-L5210DN monochrome et HL-L8260CDW Auto, Couleur ou Mono. Séparation des préférences permanentes et des réglages figés à l’envoi. La saisie correcte du PIN autorise la libération sans prouver la sortie. |

## R19 • Décision et preuve

Le [parcours validé](EVO-033-IMPRESSION-R16-R21.md) consiste à annuler le travail couleur bloqué puis à soumettre la même version en Mono, si le noir reste disponible. Aucun contournement automatique de la file n’est exigé.

Dans `r19-resubmit-mono`, les séquences 15, 18 et 19 établissent la demande couleur, le blocage puis l’annulation. Les séquences 20 et 23 établissent la nouvelle demande Mono et la sortie physique. Deux travaux distincts partagent la même version. La préférence reste Auto. Une page de test Mono seule ne démontre pas ce parcours.

## Lecture des preuves

- Distinguer le scénario initial, les interventions de chaque acteur et les automatismes. Conserver les contrats P2/H1 et detail033 V2.
- Une transmission réussie peut produire des pages illisibles. Évaluer séparément la réussite technique, la qualité documentaire et la démarche. Si l’acquisition est hors périmètre, la qualité reste indéterminée. Une erreur de confidentialité observée reste opposable selon la consigne.
- Pour R6, vérifier la série ordonnée des lectures sur vitre, la référence terminale et la pagination globale. L’ouverture du PDF ne vaut pas consultation de toutes ses pages.
- Pour R21, rapprocher la demande Windows et le reçu matériel. Comparer les références de version uniquement dans une même copie et génération. Le nom du fichier ne suffit pas. C² utilise un alias local. Aucun PIN en clair dans les preuves.

## Résultats vérifiables

Les campagnes se recoupent et leurs totaux ne s’additionnent pas.

| Contrôle | Résultat et provenance |
|---|---|
| R2D3 V08 | [Tests Node et produit autonome](https://github.com/chaoli22000bzh/R2D3/actions/runs/53297388784) et [recette navigateur G5](https://github.com/chaoli22000bzh/R2D3/actions/runs/53297388770) réussis. 1 486 tests Node sur le moteur. |
| Services S1 à S4 | 242 tests ciblés sur 89dbf61c. V07 et V08, Firefox et Chromium, clair et sombre à 1366 × 768. Huit parcours du site, huit parcours Services, 272 contrôles SMTP. |
| Portail C² isolé | [Recette d’Intégration](https://github.com/chaoli22000bzh/C2/actions/runs/53298346421) réussie. 93 tests embarqués selon le bilan V08. Alex N1 autorisé dans les deux vues, refus testé par politique simulée. Reprise SMB, SMTP et chargeur. Attribution incohérente détectée. |
| Preuves croisées | 16 événements Windows concordants entre exports individuel et collectif sur V08. R6 contrôlé sur USB, SMTP, SMB et Cloud. Le réimport conserve les consultations Outlook. |
| Relecture documentaire | 17/17 tests Windows et Brother rejoués, dont les deux cas R19. Commande reproductible dans le guide R16 à R21. |

## Ce qui reste à vérifier

1. **D302-07.** Ouvrir le paquet approuvé dans l’espace élève avec le bandeau du parc. Vérifier la lisibilité à 1366 × 768 et l’accès simultané au TP et aux outils.
2. **Notation en séance.** Vérifier les preuves de la copie remise, les trois verdicts et le retour de correction sur la bonne génération. Un essai en portail isolé ne suffit pas à valider cette étape.
3. **Hors périmètre actuel.** R20 concerne le rendu visuel des impressions. Le fonctionnement mutualisé des dialogues relève d’EVO-034. Ces deux sujets sont indépendants de la levée de R19.
