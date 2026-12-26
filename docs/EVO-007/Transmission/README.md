# EVO-007 | Transmission consolidée des quatre lots

**Les quatre conceptions sont validées. La proposition d’Explorateur commun reste à arbitrer. Aucun développement fonctionnel n’est autorisé.**

[Lire le dossier complet sur GitHub](EVO-007/README.md) · [Consulter le PDF](EVO-007/EVO-007-Transmission.pdf) · [Télécharger le ZIP](EVO-007-Transmission.zip?raw=1) · [Vérifier les empreintes](EVO-007/SHA256SUMS.txt)

## Avis demandé à Intégration_04

Les trois premières pages du PDF décrivent les deux vues déjà présentes dans la fenêtre de l’Explorateur, Stockage et Identity Access. Charles est favorable à une arborescence commune réutilisable dans plusieurs fenêtres.

Examiner en lecture seule le rattachement des dossiers aux volumes, les lettres de lecteurs, les identités locales et SMB, la gestion des accès concurrents et les limites des opérations entre sources. Indiquer les décisions encore nécessaires et les risques de régression avant toute mise en œuvre.

## Versions de référence

| Lot | Maquette autonome | Portée |
|---|---|---|
| 1 | [Active Directory V1.1](EVO-007/maquettes/R2D3-AD-V1.1.html) | Comptes et groupes du domaine |
| 2 | [Gestion de l’ordinateur V1.0.2](EVO-007/maquettes/R2D3-Gestion-Ordinateur-V1.0.2.html) | Serveur membre du domaine |
| 3 | [NTFS V1.0.1](EVO-007/maquettes/R2D3-NTFS-V1.0.1.html) | Dossiers et héritage |
| 4 | [SMB V1.0](EVO-007/maquettes/R2D3-SMB-V1.0.html) | Partage et consultation depuis PC01 |

Le sous-dossier EVO-007 reprend exactement le contenu du ZIP, avec huit captures et les réserves techniques de chaque lot.
