# EVO-007 | Transmission à C2-R2D3-Intégration_04

Extraire le ZIP puis ouvrir les fichiers HTML du dossier maquettes dans un navigateur. Les cinq maquettes sont autonomes. Elles ne partagent aucune donnée. Le PDF reprend les décisions et les captures.

## Cinq lots validés en conception

**Décision d’Intégration_04  •  Aucune correction demandée pour l’Explorateur commun V1.0**

| Lot | Version | Périmètre validé et dépendances |
| --- | --- | --- |
| 1   Active Directory | V1.1 | Comptes et groupes du domaine. Les appartenances alimentent les choix d’identités des lots suivants. |
| 2   Gestion de l’ordinateur | V1.0.2 | Comptes et groupes locaux sur serveur membre. Le cas des comptes du domaine sur machine non membre reste ouvert. |
| 3   Dossiers et NTFS | V1.0.1 | Création, héritage et protection des changements concurrents. Les autorisations ciblent les identités des lots 1 et 2. |
| 4   Partages SMB | V1.0 | Partages des dossiers du lot 3. Le poste client dépend de la session, des droits SMB et des droits NTFS. |
| 5   Explorateur commun | V1.0 | Une arborescence pour Stockage et Identity Access. Les propriétés reprennent les lots 3 et 4. Les deux moteurs restent distincts. |

### Lire le dossier

Les pages 2 à 4 décrivent l’existant, les choix et le parcours de Julie. Les pages 5 à 9 présentent les cinq maquettes. La page 10 regroupe les réserves. Pour essayer une maquette, extraire le ZIP puis ouvrir son HTML hors ligne.

### Fin de la phase de conception

Attendre le feu vert du coordinateur avant toute nouvelle phase. Aucun développement fonctionnel ni aucune modification des moteurs, du connecteur ou du NAS ne sont autorisés.

## Un seul Explorateur pour deux sources de données

**État des lieux du code GitHub examiné • La version installée sur le NAS reste à comparer.**

### Ce que l’élève ouvre aujourd’hui

Sur le bureau Windows simulé, Documents et l’icône de la barre des tâches ouvrent le même Explorateur. Le bureau y installe la vue Stockage puis, si Identity Access est activé pour la machine, une seconde vue intitulée « Dossiers et lecteurs réseau ». Chacune garde sa propre sélection.

| Vue existante | Ce qu’elle affiche | Comment elle agit |
| --- | --- | --- |
| Stockage | Lecteurs disponibles, lettres, volumes et supports USB. Le choix du lecteur détermine la liste des fichiers. | listReaders et listFiles alimentent la vue. La création passe par storage.file.write. Le branchement USB dépend du matériel et du scénario. |
| Identity Access | Dossiers racines de la machine, sous-dossiers, fichiers, lecteurs réseau de la session et autres partages SMB. | La session et les droits gouvernent les actions. Une autre identité SMB peut être utilisée. Le moteur traite les opérations locales et réseau. |
| Administration | Dossiers locaux et permissions NTFS, partages SMB, règles de lecteurs réseau. | Des formulaires séparés pilotent les objets Identity Access. Ils ne constituent pas un troisième stockage. |

### Pourquoi séparer les dossiers des volumes

Dans les lots 3 et 4, D: sert de repère visuel. Le code étudié identifie un dossier racine par sa machine et son identifiant, sans lien démontré avec un volume Stockage. Associer les deux sur la seule lettre D: risquerait de présenter une mauvaise ressource.

### Décision déjà acquise

Le lot 5 place DossiersEntreprise dans « Dossiers locaux ». Un rattachement à un volume exige un lien explicite. Les fenêtres partagent les données fictives de la même maquette, sans raccordement à C².

## Comment réunir les deux vues

**Lot 5 V1.0  •  Architecture de présentation validée par Intégration_04**

### Réutiliser la fenêtre des lots 3 et 4

Conserver l’arborescence, le chemin, la liste centrale et les propriétés du dossier. Remplacer les deux sélections d’emplacement par une seule. Le choix d’une ressource détermine les données à afficher et les commandes disponibles.

| Entrée | Source de référence | Comportement attendu |
| --- | --- | --- |
| Ce PC › Lecteurs et USB | Stockage, sur la machine active | Afficher les lettres réellement disponibles et les fichiers du support. Conserver les commandes USB et les limites de la vue actuelle. |
| Ce PC › Dossiers locaux | Identity Access, sur cette machine | Afficher les racines locales sans inventer de volume. Ouvrir les sous-dossiers et les fichiers. Sécurité et Partage selon les droits. |
| Lecteurs réseau | Identity Access, session active | Une lettre mappée pointe vers un partage existant. Conserver ce chemin réseau et son contrôle SMB. |
| Réseau › Serveur › Partage | Identity Access, accès SMB | Utiliser la même ressource que le lecteur mappé. Conserver l’identité de connexion, les refus et les contrôles SMB et NTFS. |

### Un Explorateur, une ou plusieurs fenêtres

Une seule fenêtre suffit pour naviguer. Deux fenêtres permettent de comparer SRV-FICHIERS et PC01. Une troisième peut garder un support USB ouvert. Chaque fenêtre conserve sa machine, sa session, son chemin et sa sélection. Les données restent communes pour une même ressource.

### Si une racine doit apparaître sous un volume

Demander un lien explicite entre le volume et la racine. Une fois ce lien établi, présenter une seule entrée dans l’arbre. Sans lien fiable, garder les entrées séparées. La fusion physique des données reste hors périmètre.

## Parcours de référence et protections

**Lot 5  •  État initial de R2-TEST-AD01 et panne pédagogique distincte**

| Étape | Geste à reproduire | Résultat à exiger |
| --- | --- | --- |
| 1. Serveur | Ouvrir Comptabilité sur SRV-FICHIERS. Consulter Sécurité puis Partage. | Le dossier local et le partage pointent vers le même dossier. Les autorisations NTFS et SMB restent distinctes. |
| 2. Poste client | Depuis PC01, Julie ouvre le partage Comptabilite par le réseau. | Sur P:, Julie peut écrire. Le groupe de domaine local reçoit Écriture en SMB et en NTFS. |
| 3. Deux fenêtres | Cliquer sur « SMB Comptabilité » pour passer à Lecture. Ouvrir Budget.txt sur PC01. | Budget.txt passe en lecture seule. NTFS conserve Écriture. Cliquer à nouveau pour rétablir le droit SMB. |
| 4. Troisième fenêtre | Choisir PC01. Essayer P: puis E: pour la clé USB. Ouvrir la clé dans deux vues puis l’éjecter. | P: est réservé au lecteur réseau. E: est disponible. Les vues de la clé signalent son retrait sans changer de cible. |
| 5. Concurrence | Ouvrir Budget.txt sur le serveur et sur PC01. Modifier les deux copies et enregistrer sur le serveur. | Le client signale l’abandon du brouillon périmé. Rouvrir le fichier pour retrouver le texte enregistré sur le serveur. |

### Règle de sélection

Utiliser les identifiants stables de la source, la machine et la session. Distinguer identité Windows et identité SMB. À la fermeture de session, invalider toute vue qui en dépend. Vérifier les droits au moment de la commande.

### Différence avec le lot 4

La démonstration du lot 4 commence avec SMB en Lecture. Le lot 5 commence avec SMB en Écriture. Les deux HTML restent indépendants. La copie entre Stockage et Identity Access reste suspendue à un arbitrage.

## Lot 1  |  Utilisateurs et ordinateurs Active Directory  V1.1

**Console de domaine et appartenances directes**

[Ouvrir la maquette](maquettes/R2D3-AD-V1.1.html)

![Julie Martin figure dans GG_Comptabilite.](captures/L1-1.png)

![Membre de affiche le groupe de domaine local.](captures/L1-2.png)

### Dépendances

Session habilitée, domaine et contrôleur disponibles, outils d’administration distante selon le scénario. La console distante ne nécessite pas d’installer AD DS sur le serveur de fichiers.

### Comportement à préserver

Pour le moteur étudié, un groupe global reçoit des comptes du même domaine. Un groupe de domaine local reçoit ses groupes globaux. Aucun droit NTFS ne découle du nom d’un groupe.

### Réserves et limites

Arborescence à restituer depuis chaque TP. Les fiches imbriquées et Membre de sont consultatives dans cette version. L’assistant de création d’utilisateur reste hors démonstration. La disponibilité des outils distants reste à préciser.

## Lot 2  |  Gestion de l’ordinateur  V1.0.2

**Validation technique sur serveur membre du domaine**

[Ouvrir la maquette](maquettes/R2D3-Gestion-Ordinateur-V1.0.2.html)

![Deux emplacements visibles dans le sélecteur.](captures/L2-1.png)

![Un groupe de domaine local rejoint Atelier.](captures/L2-2.png)

### Dépendances

Machine et session autorisées, comptes et groupes locaux. Pour les objets du domaine, annuaire associé et disponible. Les membres locaux et les homonymes du domaine gardent des identifiants distincts.

### Comportement à préserver

Le groupe local peut recevoir un compte de la machine, un compte du domaine associé ou un groupe global ou de domaine local de ce domaine sur serveur membre. Suppression refusée tant que des références subsistent.

### Réserves et limites

Conserver explicitement la réserve sur les comptes du domaine pour une machine non membre. Les objets système sont en consultation dans la maquette. Préserver les opérations du moteur à l’intégration. Les codes et références sont simulés.

## Lot 3  |  Dossiers et autorisations NTFS  V1.0.1

**Création des racines et concurrence validées indépendamment**

[Ouvrir la maquette](maquettes/R2D3-NTFS-V1.0.1.html)

![Origine et niveau des autorisations de Comptabilité.](captures/L3-1.png)

![Conversion ou retrait des entrées héritées.](captures/L3-2.png)

### Dépendances

Dossiers de la machine, relations parent-enfant et identités locales ou du domaine. Les niveaux du simulateur sont Aucun, Lecture, Écriture et Administration. Aucun ne constitue pas un refus explicite.

### Comportement à préserver

Le créateur d’une racine reçoit directement Administration transmissible. Un sous-dossier hérite des entrées transmissibles. Conserver les entrées directes et converties séparément. F5, OK et Appliquer protègent les modifications concurrentes.

### Réserves et limites

Le disque de démonstration ne prouve aucun lien avec Stockage. Confier au moteur les droits effectifs et les refus. La gestion existante des fichiers et les opérations de renommage et suppression de dossiers restent à préserver.

## Lot 4  |  Partages SMB et poste client  V1.0

**Rendu approuvé par Charles et conception validée par Intégration_04**

[Ouvrir la maquette](maquettes/R2D3-SMB-V1.0.html)

![Autorisations SMB indépendantes des droits NTFS.](captures/L4-1.png)

![PC01 explique pourquoi Julie ne peut pas écrire.](captures/L4-2.png)

### Dépendances

Dossier cible du lot 3, identités des lots 1 et 2, machine serveur, session réseau et règles de lecteurs. Le lot 4 reprend la vue NTFS. Les HTML fonctionnent séparément sans échanger de données.

### Comportement à préserver

Un partage neuf a une liste vide. Les droits SMB ne se transmettent pas comme des entrées NTFS. Le niveau réseau est limité par la plus restrictive des deux couches. Une règle de lecteur peut bloquer la suppression du partage.

### Réserves et limites

PC01 illustre seulement Julie et deux groupes fictifs. Aucun fichier réel n’est écrit. Reprendre la navigation réseau, les autres identités SMB, les lecteurs mappés et les opérations existantes sur fichiers et dossiers. Le calcul final appartient au moteur.

## Lot 5  |  Explorateur commun  V1.0

**Validation technique d’Intégration_04 après essais sous Chromium**

[Ouvrir la maquette](maquettes/R2D3-Explorateur-Commun-V1.0.html)

![SRV-FICHIERS et PC01 avec Écriture sur les deux couches.](captures/L5-1.png)

![SMB en Lecture limite Julie malgré NTFS en Écriture.](captures/L5-2.png)

### Dépendances

Stockage fournit les volumes et la clé USB. Identity Access fournit les dossiers, les fichiers locaux et réseau et les lecteurs mappés. Les fenêtres gardent leur chemin et leur sélection. La session dépend de la machine.

### Comportement à préserver

Les essais du coordinateur confirment la détection des modifications concurrentes, les restrictions SMB et NTFS, la prévention des conflits de lettres, la gestion de l’éjection USB et la fermeture des sessions.

### Réserves et limites

La maquette limite l’affichage à trois fenêtres et les volumes à la consultation. Préserver toutes les fonctions existantes à l’intégration, dont l’écriture sur support. Vérifier l’authentification SMB réelle et la compatibilité des deux moteurs.

## Conditions de reprise par Intégration_04

**Les cinq conceptions sont validées. La recette fonctionnelle reste ouverte.**

### Périmètre des validations

Comparer les opérations des deux vues existantes avec l’Explorateur commun. Vérifier les volumes, les clés USB, les fichiers, les dossiers locaux et distants, les identités SMB alternatives et la compatibilité des moteurs. Les essais du connecteur restent distincts.

### Recette d’intégration encore ouverte pour les cinq lots

Vérifier les habilitations, les refus et les droits effectifs. Vérifier la sauvegarde automatique, la fermeture et la reprise, l’isolation des élèves et des générations, la traçabilité des commandes et des refus, les preuves, les exports JSON pseudonymisés et la remise automatique. Préserver P2/H1 et le fonctionnement hors Internet.

### Conventions partagées

Dérogation EVO-016 validée. Boutons bleus dans R2D3 et conventions Windows dans les consoles. Retour immédiat au clic et au clavier, focus visible, Tab pour quitter la liste, flèches pour sélectionner, confirmation nominative, Échap pour abandonner le brouillon. Distinguer commande appliquée et sauvegarde serveur confirmée.

### Fichiers et vérifications

Les cinq HTML sont autonomes et conservent leurs données fictives en mémoire. Les parcours illustrés ont été rouverts hors ligne sous Firefox et Chromium à 1366 × 768. Les dix captures proviennent de Firefox. Les empreintes SHA-256 sont jointes dans SHA256SUMS.txt. Aucun de ces HTML ne constitue un module à installer.

### Point d’arrêt

La mission graphique et documentaire s’arrête ici. Attendre le feu vert d’Intégration_04 avant toute nouvelle phase. Toute intervention fonctionnelle reste soumise à l’autorisation explicite de Charles et du coordinateur.

## Dépendances techniques

Le coordinateur identifie également `storage-explorer-adapter-v2.js` pour les volumes et l’USB. Dans `windows-c2.js`, la réouverture réactive la fenêtre existante. La future intégration devra vérifier que plusieurs fenêtres conservent leur contexte et invalident les vues concernées à la fermeture de session.

## Références GitHub examinées en lecture seule

La révision GitHub ci-dessous documente l’existant examiné. La référence du connecteur pour les premières revues était R2D3 30.1.0+c2.r2v1.2. Vérifier la version réellement installée avant intégration.

- [Entrées du bureau](https://github.com/chaoli22000bzh/R2D3/blob/b6b3ff0661690467e74919135bae925d2adced8e/src/windows-c2.js)

- [Montage des deux vues](https://github.com/chaoli22000bzh/R2D3/blob/b6b3ff0661690467e74919135bae925d2adced8e/src/assembly-desktop-ui-v1.js)

- [Lecteurs et fichiers](https://github.com/chaoli22000bzh/R2D3/blob/b6b3ff0661690467e74919135bae925d2adced8e/src/storage-explorer-ui-v1.js)

- [Dossiers, lecteurs réseau et accès SMB](https://github.com/chaoli22000bzh/R2D3/blob/b6b3ff0661690467e74919135bae925d2adced8e/src/assembly-identity-explorer-ui-v1.js)

- [Administration des droits et règles de lecteurs](https://github.com/chaoli22000bzh/R2D3/blob/b6b3ff0661690467e74919135bae925d2adced8e/src/assembly-identity-admin-ui-v1.js)

- [Règles du moteur](https://github.com/chaoli22000bzh/R2D3/blob/b6b3ff0661690467e74919135bae925d2adced8e/identity-access-v1/src/identity-access-core.js)