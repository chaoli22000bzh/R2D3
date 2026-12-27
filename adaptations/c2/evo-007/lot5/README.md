# EVO-007 · Lot 5 · Explorateur commun RC1.1

[HTML autonome](EVO-007-Explorateur-RC1.1.html?raw=1) · [Empreintes](SHA256SUMS.txt) · [Partages SMB RC1](../lot4/README.md) · [R2.6.5](https://github.com/chaoli22000bzh/R2D3/blob/215d82e780b799511d81cf0af7150683f1d79ab3/adaptations/c2/r2-v1.6.5/README.md)

Candidate destinée à Charles et Intégration_04 sur la branche feat/evo-007-windows-server. Parent 2081ed622fbbbb6be21a10ecbc2225cff18365ae. Aucun déploiement.

## Contre-validation de la RC1.1

La [RC1 historique](https://github.com/chaoli22000bzh/R2D3/tree/2081ed622fbbbb6be21a10ecbc2225cff18365ae/adaptations/c2/evo-007/lot5) reste accessible. La RC1.1 attend la contre-validation d’Intégration_04 et la validation graphique de Charles.

1. **C1.** Sur PC01, ouvrir USB. La clé de réserve signalée « Clé vierge disponible » est sélectionnée devant la clé CyberNet. Brancher, revenir à Dossiers locaux puis rouvrir USB. La clé montée doit rester sélectionnée et Éjecter doit être actif. Après éjection, la nouvelle réserve est proposée. Si plusieurs clés sont montées sur le poste, le lecteur USB consulté est prioritaire parmi elles.
2. **C2.** Cocher À distance dans une fenêtre PC01. Le bouton USB est désactivé avec une explication visible en français. Une clé montée reste consultable. La seconde fenêtre locale peut éjecter la clé. Le sélecteur À distance est propre au banc. Le bureau candidat transmet directement son indicateur remote, y compris pour les sessions fixes. Le parcours historique Stockage seul masque aussi les commandes physiques à distance.

Le banc utilise les fonctions existantes ensureUsbReserve et renewUsbReserveAfterMount. La mention vierge repose sur le marqueur de réserve, jamais sur le nom du support ni sur le seul fait qu’il soit vide.

## Essai graphique hors ligne

1. Télécharger le HTML et l’ouvrir dans Firefox. À gauche, ouvrir Comptabilite sur SRV-FICHIERS. À droite, Julie est déjà dans le lecteur réseau S de PC01. Les deux vues montrent le même Budget.txt.
2. Ouvrir le fichier des deux côtés et saisir deux textes différents. Enregistrer celui de gauche. À droite, le brouillon est abandonné avec un avertissement. Rouvrir le fichier pour lire la version serveur.
3. Revenir au dossier parent à gauche. Sélectionner Comptabilite puis Propriétés > Partage > Partage avancé > Autorisations. Passer le groupe de domaine local en Lecture et appliquer. Vérifier la lecture seule sur PC01. Le scénario du lot 5 démarre avec Écriture sur le partage et le dossier.
4. Sur PC01, créer une note dans Dossiers locaux > Travail. Dans USB, brancher la clé, créer un nom de fichier et éjecter. Sélectionner explicitement cette même clé sur le serveur puis la brancher et vérifier la présence du nom.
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

Le stockage plat ne fournit pas de contenu éditable. Aucune correspondance artificielle entre volume et dossier NTFS. Intégration_04 a reporté les copies entre Stockage et Identity Access à une évolution indépendante. Aucun mécanisme intermédiaire. Le moteur Stockage choisit la première lettre libre à partir de D. Si cette lettre est réservée par un lecteur mappé, le montage est bloqué. Si plusieurs lecteurs portent déjà la même lettre, ils sont signalés et neutralisés.

Les lectures SMB explicites passent par traceOperation quand l’hôte le propose. Une actualisation seule ne produit aucune preuve de consultation. Le code fictif suit le contrat credentialRevision de la vue existante. Il est effacé du champ et exclu de la requête minimale de trace. Les changements de partage ou de session réinitialisent le contexte alternatif. Les commandes passent par dispatch avec expectedRevision. Par prudence, toute nouvelle révision du parc invalide une saisie ouverte dans la vue commune, même pour une modification indépendante. Aucun rejeu automatique.

## Reproduction depuis la racine du dépôt

Installer Python 3 et Playwright avec Chromium et Firefox. CHROME_BIN permet de préciser le chemin de Chromium.

```sh
python adaptations/c2/evo-007/lot5/construire.py sortie-explorateur
python adaptations/c2/evo-007/lot5/correctifs.py sortie-explorateur/EVO-007-Explorateur-RC1.1.html
python adaptations/c2/evo-007/lot5/test.py sortie-explorateur/EVO-007-Explorateur-RC1.1.html
python adaptations/c2/evo-007/lot5/integration.py sortie-explorateur
python adaptations/c2/evo-007/lot5/regression.py sortie-explorateur/EVO-007-Explorateur-RC1.1.html
```

| Contrôles locaux à 1366 × 768 | Chromium | Firefox |
|---|---|---|
| correctifs.py sur le HTML livré, sélection, éjection, reprise, renouvellement et accès distant, clair et sombre | 2/2 | 2/2 |
| test.py sur le HTML livré, clair et sombre, concurrence, droits, opérations locales et distantes, autre identité SMB, USB, déconnexion et reprise | 2/2 | 2/2 |
| integration.py sur le bureau du dépôt, session fixe locale et distante, traces explicites, collisions simulées, conflit de révision, révocations et fermeture | 1/1 | 1/1 |
| regression.py avec les fenêtres abonnées, parcours NTFS et SMB, refus partiels, liaison AD et comptes locaux | 7/7 | 7/7 |

Le dernier script recrée sur une copie temporaire les conditions du lot 4, notamment le partage initial en Lecture. Il précise le conteneur de la console pour éviter les ambiguïtés de sélecteurs. Le test du bureau charge les modules produits et windows-c2 du dépôt. Les autres applications du bureau ne sont pas ouvertes. Les deux reconstructions ont donné des fichiers identiques.

## Réserves pour la validation indépendante

Le banc conserve les dépendances épinglées R2 v1.5, le moteur Identity Access, StorageCore et l’adaptateur de volumes V2. Le registre de volumes, le réseau et le transport des commandes sont simulés. Le banc local ne valide ni le raccordement complet R2.6.5 ou R2.6.6, ni la persistance serveur, ni l’isolation des copies, les remises et les exports C².

Sur les hôtes R2.6.5 et R2.6.6, vérifier les deux modules candidats uniquement. Préserver les correctifs AD DS, les sélections d’unités d’organisation, les preuves NTFS et la collecte en place. Rejouer les parcours sur lecteurs, clés de réserve, identités SMB alternatives et sessions distantes avec le registre réel. Vérifier la coexistence des quatre consoles et le comportement des fenêtres du bureau. Aucun remplacement du moteur, de la collecte, de C² ou des ressources serveur. Aucune fusion dans main.
