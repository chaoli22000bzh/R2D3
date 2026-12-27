# EVO-007 · Lot 4 · Partages SMB RC1

[HTML hors ligne](EVO-007-SMB-RC1.html?raw=1) · [Empreintes](SHA256SUMS.txt) · [Lot 3](../lot3/README.md) · [Socle R2 v1.5](../../r2-v1.5/README.md)

Candidate soumise à Charles et Intégration_04 sur feat/evo-007-windows-server. Parent c688b71dec8324a0e28f84827b3690c67b340aa7. Aucun déploiement. Lot 5 en attente.

## Essai graphique en deux minutes

1. Télécharger le HTML et l’ouvrir hors connexion. Dans « Voir depuis PC01 », sélectionner Comptabilite. Julie peut ouvrir le partage. Tester l’écriture affiche un refus SMB malgré le droit NTFS Écriture. Fermer cette fenêtre.
2. Sur SRV-FICHIERS, ouvrir DossiersEntreprise. Sélectionner Comptabilite puis Propriétés > Partage > Partage avancé > Autorisations. Sélectionner le groupe de domaine local, choisir Écriture puis OK. Appliquer et fermer les deux fenêtres avec OK.
3. Refaire le test sur PC01. L’écriture est désormais autorisée. Le test évalue l’accès à la racine sans écrire de fichier.
4. Essayer de désactiver ce partage. Après confirmation, le moteur refuse car une règle de lecteur S le référence. Créer un deuxième partage sur le même dossier pour essayer un arrêt autorisé. Vérifier la conservation du dossier et de ses droits NTFS.
5. La croix de la console donne accès au thème, aux autres consoles et à la reprise en mémoire. Recharger la page réinitialise le parc.

## Raccordement

Le constructeur vérifie les empreintes des trois lots et des sources utilisées de R2 v1.5. extension.py complète la vue du lot 3 en mémoire avec smb.js et smb.css. Le module produit conserve le point d’entrée mountAssemblyIdentityAdmin. La session administrative doit être active et habilitée. La liste share.list est limitée à la machine administrée dans la vue. Chaque partage est identifié par son ID. Un partage créé commence sans autorisation.

Les cinq commandes share.create, share.rename, share.setPermission, share.removePermission et share.delete passent par identity.command avec révision attendue, session et identifiant de commande. Le retrait exige une confirmation nominative. Les suppressions ne sont jamais déduites d’une liste obsolète. Chaque succès actualise la référence du brouillon. Un refus ordinaire conserve le reliquat. Un conflit, une révision inattendue ou une cible disparue invalide les fenêtres provisoires avec un message. Aucun retour arrière sur les commandes acceptées.

L’option facultative smbClientSessionId désigne une session cliente déjà ouverte et explicitement fournie par l’hôte. Sans cette option, le bouton de test est masqué. Le module ne crée aucune session et ne choisit aucun compte de substitution. access.evaluateSmb et smb.folderBrowse déterminent les droits et éléments visibles. Les niveaux Aucun, Lecture, Écriture et Administration suivent le simulateur. Aucun ne constitue pas un refus explicite.

Seul le banc recette.js prépare le jeu CyberNet avec la session de Julie sur PC01, un droit SMB Lecture pour group-2, un compte local homonyme et le groupe Atelier. Le moteur Identity Access et la collecte R2 v1.5 sont embarqués sans modification. Réseau, transport des commandes et hôte sont simulés. L’état sérialisé et les traces restent en mémoire.

## Reconstruction et recette locale

Depuis la racine du dépôt avec Python 3, Playwright et ses navigateurs installés. CHROME_BIN permet de préciser le chemin de Chromium. Utiliser un répertoire de sortie neuf.

```sh
python adaptations/c2/evo-007/lot4/construire.py sortie-smb
python adaptations/c2/evo-007/lot4/test.py sortie-smb/EVO-007-SMB-RC1.html
python adaptations/c2/evo-007/lot4/acces.py sortie-smb/EVO-007-SMB-RC1.html
python adaptations/c2/evo-007/lot3/test.py sortie-smb/EVO-007-SMB-RC1.html
python adaptations/c2/evo-007/lot3/partiel.py sortie-smb/EVO-007-SMB-RC1.html
python adaptations/c2/evo-007/lot3/liaison.py sortie-smb/EVO-007-SMB-RC1.html
```

| Parcours hors ligne à 1366 × 768 | Chromium | Firefox |
|---|---|---|
| SMB, clair et sombre, création multiple, doublon, renommage, homonymes, clavier, retrait, annulation, arrêt refusé et autorisé, reprise | Réussi | Réussi |
| Même série, écriture concurrente avant ou après la commande, refus partiel injecté, disparition du partage avec F5 et fin de session | Réussi | Réussi |
| acces.py, refus SMB puis NTFS, fermeture de la session cliente | Réussi | Réussi |
| Trois scripts du lot 3, NTFS clair et sombre, refus partiel, liaison AD et groupe local après reprise | Réussi | Réussi |

Deux constructions identiques octet pour octet. SHA-256 du module candidat assembly-identity-admin-ui-v1.js `ca57f68b5448b134042bcf3c7ac11e3c412812fcfe3ff34fb67939c1fc2b1359`.

## Validation indépendante demandée

Rejouer les opérations et les conflits sur l’hôte fonctionnel R2.6.4. Vérifier la présentation de la session cliente autorisée, les mécanismes réels d’authentification SMB, les règles de lecteur et la restitution des preuves R2 et exports C². La recette locale ne couvre ni sauvegarde serveur, ni isolation des copies, ni remise. Les réserves de collecte restent à Intégration_04. Aucun changement du moteur, de la collecte, de C², du NAS ou de main.
