# EVO-007 | Transmission des cinq lots validés en conception

**Intégration_04 a validé le lot 5 V1.0 sans demander de correction.** Les cinq lots sont validés en conception. La recette fonctionnelle reste ouverte. Attendre le feu vert du coordinateur avant toute nouvelle phase.

[Lire le dossier consolidé](EVO-007/README.md) · [Consulter le PDF de 10 pages](EVO-007/EVO-007-Cinq-lots.pdf) · [Télécharger les cinq lots](EVO-007-Cinq-lots.zip?raw=1) · [Vérifier les empreintes](EVO-007/SHA256SUMS.txt)

## Maquettes autonomes

Extraire le ZIP puis ouvrir les HTML hors ligne. Les dix captures sont consultables directement dans le dossier consolidé.

| Lot | Maquette autonome | Portée |
|---|---|---|
| 1 | [Active Directory V1.1](EVO-007/maquettes/R2D3-AD-V1.1.html) | Comptes et groupes du domaine |
| 2 | [Gestion de l’ordinateur V1.0.2](EVO-007/maquettes/R2D3-Gestion-Ordinateur-V1.0.2.html) | Serveur membre du domaine |
| 3 | [NTFS V1.0.1](EVO-007/maquettes/R2D3-NTFS-V1.0.1.html) | Dossiers et héritage |
| 4 | [SMB V1.0](EVO-007/maquettes/R2D3-SMB-V1.0.html) | Partage et consultation depuis PC01 |
| 5 | [Explorateur commun V1.0](EVO-007/maquettes/R2D3-Explorateur-Commun-V1.0.html) | Stockage et Identity Access dans une arborescence commune |

## Points de vigilance

Le lot 4 illustre le blocage en lecture seule. Le lot 5 démarre avec Écriture en SMB et en NTFS pour Comptabilité. Le bouton « SMB Comptabilité » permet de reproduire la panne.

Les essais du coordinateur sous Chromium confirment la protection des modifications concurrentes, les restrictions SMB et NTFS, la détection des conflits de lettres, l’éjection USB et la fermeture de session.

Lors d’une future intégration autorisée, vérifier la conservation de toutes les fonctions des deux Explorateurs, l’authentification SMB réelle, les sauvegardes, les reprises, les traces C² et la compatibilité des moteurs. La copie entre sources reste suspendue.

[Archive précédente des quatre lots](EVO-007-Transmission.zip?raw=1)
