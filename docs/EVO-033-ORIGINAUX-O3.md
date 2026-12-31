# EVO-033 • Originaux • O3

Suite de [l’acquisition O2](EVO-033-ORIGINAUX-O2.md) validée au commit 394fa248. Ce lot relie les originaux à la chaîne de numérisation du panneau Canon, aux quatre services existants et à leurs lecteurs. Les copies sans scanOriginals et le parcours Brother ControlCenter4 gardent leurs mécanismes. Les documents restent simulés et consultables hors ligne dans le parc. Aucune connexion externe, aucun PDF binaire ni écriture sur un vrai support.

## Parcours

1. Sur un multifonction configuré selon O1 et O2, préparer les feuilles. Utiliser le panneau existant pour choisir Lire et Envoyer (SMTP ou SMB), Lire et mémoriser (support USB) ou Cloud Connector. Les services, comptes, droits et branchements du parc restent nécessaires.
2. Dans Options, choisir Chargeur ou Vitre. Démarrer acquiert les originaux puis prépare le travail. La première page apparaît sur le panneau. Le choix explicite Dernière lecture reprend l’acquisition conservée avec ses réglages et évite un second entraînement, par exemple après un refus SMB. Une nouvelle lecture rend une sélection périmée inutilisable.
3. Confirmer l’envoi ou la mémorisation. Annuler ne produit aucun fichier et ne rembobine pas le chargeur. PDF et TIFF prennent en charge plusieurs pages. JPEG reste monopage. Les refus et la confidentialité conservent les mécanismes du lot E.
4. Sur le poste, consulter la pièce jointe dans Outlook, le fichier via l’Explorateur ou le Cloud, ou utiliser Numérisations. Pour la clé, éjecter, retirer et rebrancher sur le poste. Les boutons Précédente et Suivante changent de page. Agrandir n’ajoute aucune preuve de consultation. Le panneau local et son aperçu ne valent pas ouverture à destination.

## Contrat et reprise

- winprint.acquire reste l’acquisition O2. winprint.canonStart attend en plus le champ acquisition égal à la révision de la dernière lecture du scanner. Les cinq paramètres Canon doivent coïncider avec cette lecture. Le client ne fournit ni faces ni qualité. Les manipulations physiques ultérieures ne changent pas le document acquis.
- Chaque travail lié conserve dans assembly.modules.canonScan[].jobs[].acquisition la révision, les réglages avec source et les indices signés O2. Les données de rendu sont reconstruites depuis le catalogue de la copie. Ne pas modifier ce catalogue en cours de séance.
- scan.submit reçoit uniquement canonId pour un appareil activé. Le travail doit être en attente et l’acteur identique à celui qui l’a préparé. Un échec ne vaut pas réception. Une nouvelle lecture ne remplace jamais le contenu des envois antérieurs.
- winprint.canonFiles contrôle la session et la présence du document dans le service. Les références SMTP incluent le serveur et les identifiants de messages, SMB utilise le partage, le dossier et le fichier. USB et Cloud conservent les clés du modèle existant (support ou compte, dossier le cas échéant, nom). La reconnexion Cloud après restauration reste obligatoire. Aucune consultation n’est déduite d’un simple affichage de liste.
- winprint.canonView contrôle les droits à chaque page. En entrée page commence à zéro. En sortie detail033.page commence à un. Une ouverture sans page cible la première. Le lecteur refuse une page hors limites.
- La reprise vérifie les acquisitions, les liens entre travaux, transferts et consultations et les preuves détaillées disponibles. Les détails limités conservent la sémantique O9. Les anciens travaux sans acquisition restent historiques. Ces vérifications de cohérence ne certifient pas l’authenticité d’une copie entièrement réécrite.

## Projection C² à coordonner

Conserver l’enveloppe r2 et la compatibilité des opérations historiques. Dans pedagogicalTrace.entries[].r2.detail033, version 2 identifie les nouvelles variantes. Recouper le contexte de l’acteur et la provenance hôte. Les identifiants sont locaux à chaque copie et à chaque scanner.

| Opération | Preuve |
| --- | --- |
| acquire | Lecture O2, pages signées, qualités, entraînement automatique |
| canonStart | Préparation du travail id, scanner, acquisition, destination, réglages, nombre de pages, acteur |
| canonSend | Tentative de transfert, id, acquisition, scanId, success, received, code, destination, qualité ordonnée et nombre de pages |
| canonView | Tentative refusée (attempt), ouverture (open) ou navigation (page), acteur, pc, scanner, id, acquisition, scanId et, si réussie, page, pageCount et qualité de cette page |

Les références de remise SMTP et SMB restent dans outcome.result.result.delivery. Conserver les références techniques et restrictions de confidentialité existantes. Ne pas exporter de contenu documentaire ou d’identifiants de connexion. Une page blanche peut être reçue avec succès. Une erreur de destinataire persiste après un nouvel envoi. Un contrôle de lecture ne vaut ni résumé de tout le fichier ni verdict sur la démarche. Le projecteur PHP et la notation O4 sont hors de cette branche.

## Recettes

- node --test tests/originals.test.mjs tests/originals-delivery.test.mjs tests/canon.test.mjs
- node tests/canon-browser.mjs avec Playwright, Chromium et Firefox. ORIGINALS_ONLY=1 cible les quatre destinations. CHROMIUM_PATH et FIREFOX_PATH sont facultatifs.
- Le banc contrôle les pixels recto, verso, recto, la navigation et la trace des pages 1, 2 et 3. Le parcours SMTP ouvre aussi la pièce jointe dans Outlook assemblé. Les autres parcours navigateur emploient les vues de Numérisations reliées aux services.
- Rejouer le test de deux pièces jointes homonymes, le refus de plage, le retrait de droits, une nouvelle lecture après envoi, la reprise et la falsification des références. Vérifier séparément les exports C² individuels et collectifs avec Intégration.

## Contrôles de reprise O13 et O14

- Pour chaque remise réussie liée aux originaux, rapprocher le travail, le scanner, la destination et le numéro de numérisation du résultat générique de scan.submit. Comparer les références SMTP (serveur et liste ordonnée des messages) ou SMB (partage, dossier et fichier) à outcome.result.result.delivery. Ce contrôle reste possible lorsque le détail atteint son plafond.
- L’auteur de chaque geste, lecture, préparation, envoi ou consultation détaillé doit correspondre au contexte de son événement. Une provenance system ou simulated ne donne aucun crédit élève. Le préparateur du travail est vérifié lors de l’envoi. Chaque consultation est contrôlée par rapport à son propre poste cible et son propre acteur, qui peut différer de l’expéditeur.
- Un désaccord empêche le chargement avant remplacement de la copie active. Le format des preuves et les contrats P2/H1 restent inchangés. Cette vérification croisée ne certifie pas l’authenticité d’une réécriture cohérente de toutes les sources.
