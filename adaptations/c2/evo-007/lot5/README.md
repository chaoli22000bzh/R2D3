# EVO-007 · Lot 5 · Explorateur commun RC1

[HTML autonome](EVO-007-Explorateur-RC1.html?raw=1) · [Empreintes](SHA256SUMS.txt) · [Partages SMB RC1](../lot4/README.md) · [R2.6.5](https://github.com/chaoli22000bzh/R2D3/blob/215d82e780b799511d81cf0af7150683f1d79ab3/adaptations/c2/r2-v1.6.5/README.md)

Candidate destinée à Charles et Intégration_04 sur la branche feat/evo-007-windows-server. Parent 78007ba3f8b54f9882cf31e703c0ce67aa1b5a0a. Aucun déploiement.

## Essai graphique hors ligne

1. Télécharger le HTML et l’ouvrir dans Firefox. À gauche, ouvrir Comptabilite sur SRV-FICHIERS. À droite, Julie est déjà dans le lecteur réseau S de PC01. Les deux vues montrent le même Budget.txt.
2. Ouvrir le fichier des deux côtés et saisir deux textes différents. Enregistrer celui de gauche. À droite, le brouillon est abandonné avec un avertissement. Rouvrir le fichier pour lire la version serveur.
3. Revenir au dossier parent à gauche. Sélectionner Comptabilite puis Propriétés > Partage > Partage avancé > Autorisations. Passer le groupe de domaine local en Lecture et appliquer. Vérifier la lecture seule sur PC01. Le scénario du lot 5 démarre avec Écriture sur le partage et le dossier.
4. Sur PC01, créer une note dans Dossiers locaux > Travail. Dans USB, brancher la clé, créer un nom de fichier et éjecter. Brancher la même clé sur le serveur et vérifier la présence du nom.
5. Avec « ＋ Fenêtre », ouvrir une autre vue de PC01. La déconnexion de Julie ferme les accès de toutes les vues de cette session. Reconnecter Julie. Le bouton Reprendre restaure le parc et le journal en mémoire. Recharger la page les réinitialise.

Les flèches déplacent la sélection. Tab sort de la liste. Entrée ouvre la cible, F2 la renomme et Suppr demande confirmation. F5 actualise. Alt + flèche gauche ou droite parcourt l’historique, Alt + haut remonte. Le volet Administration et journal local ouvre les consoles antérieures.

## Raccordement proposé

Le constructeur produit deux modules candidats dans une sortie neuve. Le dépôt source et les quatre lots validés restent intacts.

- assembly-desktop-ui-v1.js appelle une seule vue pour l’application explorer lorsque le scénario utilise Identity Access. Le chemin historique demeure disponible pour les scénarios Stockage seul. Les outils de gestion du stockage, du RAID et des périphériques spécialisés restent à leur place.
- assembly-identity-explorer-ui-v1.js conserve la signature mountIdentityExplorer et destroy. Chaque montage possède sa navigation, sa sélection stable par emplacement et son contexte SMB. Les propriétés locales réservées à l’administrateur réemploient la vue NTFS et SMB validée. Les propriétés s’ouvrent dans la console du lot 4.
- Le banc permet plusieurs fenêtres. Le bureau Windows existant conserve sa règle de réactivation d’une fenêtre par application. Le test du bureau utilise une session fixe. Les deux commandes de changement de machine et de session du banc sont réservées à la démonstration.

| Origine | Lecture | Opérations |
|---|---|---|
| Volumes et clés | storage.readers, storage.files, storage.usb.list | storage.file.write pour un nom, storage.usb.mount et storage.usb.remove |
| Dossiers locaux | folder.list, file.list filtrée par session, file.read, access.evaluateLocal | Création, renommage, suppression, édition des fichiers et propriétés selon les droits |
| Partages et lecteurs de session | share.list, session.list, smb.folderBrowse, smb.fileRead, access.evaluateSmb et ntfs.effectivePermission | Commandes smb.file et smb.folder du moteur avec session, partage et identité éventuelle |

Le stockage plat ne fournit pas de contenu éditable. Aucune correspondance artificielle entre volume et dossier NTFS. La copie entre Stockage et Identity Access reste en attente d’arbitrage. Le moteur Stockage choisit la première lettre libre à partir de D. Si cette lettre est réservée par un lecteur mappé, le montage est bloqué. Si plusieurs lecteurs portent déjà la même lettre, ils sont signalés et neutralisés.

Les lectures SMB explicites passent par traceOperation quand l’hôte le propose. Une actualisation seule ne produit aucune preuve de consultation. Le code fictif suit le contrat credentialRevision de la vue existante. Il est effacé du champ et exclu de la requête minimale de trace. Les changements de partage ou de session réinitialisent le contexte alternatif. Les commandes passent par dispatch avec expectedRevision. Par prudence, toute nouvelle révision du parc invalide une saisie ouverte dans la vue commune, même pour une modification indépendante. Aucun rejeu automatique.

## Reproduction depuis la racine du dépôt

Installer Python 3 et Playwright avec Chromium et Firefox. CHROME_BIN permet de préciser le chemin de Chromium.

```sh
python adaptations/c2/evo-007/lot5/construire.py sortie-explorateur
python adaptations/c2/evo-007/lot5/test.py sortie-explorateur/EVO-007-Explorateur-RC1.html
python adaptations/c2/evo-007/lot5/integration.py sortie-explorateur
python adaptations/c2/evo-007/lot5/regression.py sortie-explorateur/EVO-007-Explorateur-RC1.html
```

| Contrôles locaux à 1366 × 768 | Chromium | Firefox |
|---|---|---|
| test.py sur le HTML livré, clair et sombre, concurrence, droits, opérations locales et distantes, autre identité SMB, USB, déconnexion et reprise | 2/2 | 2/2 |
| integration.py sur le bureau du dépôt, session fixe, traces explicites, collisions simulées, conflit de révision, révocations et fermeture | 1/1 | 1/1 |
| regression.py avec les fenêtres abonnées, parcours NTFS et SMB, refus partiels, liaison AD et comptes locaux | 7/7 | 7/7 |

Le dernier script recrée sur une copie temporaire les conditions du lot 4, notamment le partage initial en Lecture. Il précise le conteneur de la console pour éviter les ambiguïtés de sélecteurs. Le test du bureau charge les modules produits et windows-c2 du dépôt. Les autres applications du bureau ne sont pas ouvertes. Les deux reconstructions ont donné des fichiers identiques.

## Réserves pour la validation indépendante

Le banc conserve les dépendances épinglées R2 v1.5, le moteur Identity Access, StorageCore et l’adaptateur de volumes V2. Le registre de volumes, le réseau et le transport des commandes sont simulés. Le banc local ne valide ni le raccordement complet R2.6.5, ni la persistance serveur, ni l’isolation des copies, les remises et les exports C².

Sur l’hôte R2.6.5, vérifier les deux modules candidats uniquement. Préserver les correctifs AD DS, les sélections d’unités d’organisation, les preuves NTFS et la collecte en place. Rejouer les parcours sur lecteurs, clés de réserve, identités SMB alternatives et sessions distantes avec le registre réel. Vérifier la coexistence des quatre consoles et le comportement des fenêtres du bureau. Aucun remplacement du moteur, de la collecte, de C² ou des ressources serveur. Aucune fusion dans main.
