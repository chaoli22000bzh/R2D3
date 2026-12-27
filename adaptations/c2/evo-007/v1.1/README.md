# EVO-007 V1.1 · Proposition ergonomique

Charles a validé la partie graphique. L’avis technique d’Intégration_04 reste attendu avant tout développement. La recette R2.6.7 RC1 suit son cours.

- [Proposition et six captures commentées, PDF de huit pages](EVO-007-V1.1-Proposition.pdf)
- [Maquettes interactives hors ligne](EVO-007-V1.1-Maquettes.html?raw=1) à télécharger et ouvrir dans Firefox ou Chromium.
- [Empreintes SHA-256](SHA256SUMS.txt)

## A. Fenêtres communes aux cinq lots

Essayer le déplacement par la barre de titre, les quatre bordures et les quatre angles. Agrandir et restaurer par le bouton ou par double-clic. Fermer puis rouvrir le même écran pour vérifier sa position. La maquette conserve les dimensions pendant la vie de la page.

## B. Six interfaces complémentaires

Rôles du serveur, session Windows, test SMB, bureau intégré, règles de lecteurs et délégation. Dans le test SMB, choisir Julie puis Paul et tester l’écriture pour comparer les messages de refus SMB et NTFS. Les données sont fictives. Aucun code réel à saisir.

## Points à arbitrer

Confirmer la gestion des fenêtres et des dialogues enfants, la portée de la mémorisation, les points de montage, les habilitations et le traitement des messages français. Vérifier également comment rendre visibles les sessions déjà ouvertes et distinguer un compte local de son homonyme du domaine. Une éventuelle règle sur les doublons de session relève d’une décision distincte.

Références : [raccordement R2.6.7 RC1](https://github.com/chaoli22000bzh/R2D3/tree/50285e1be72327b113a6d55d4d17decea00452b0/adaptations/c2/r2-v1.6.7) et [cinq lots validés](https://github.com/chaoli22000bzh/R2D3/blob/dec8a62c2e86614c30b8a905f5e6ced69b56ad03/adaptations/c2/evo-007/CONSOLIDATION.md).

Aucun raccordement fonctionnel dans cette livraison documentaire.
