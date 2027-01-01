# EVO-033 • Canon V1.4

Branche de contre-validation `feat/evo-033-canon-v14` issue de `ebd33da9`. Aucune installation côté C². Le support visuel est celui de la maquette validée, recompressé en WebP et embarqué pour le fonctionnement hors ligne.

## Utilisation autonome

Ouvrir l’administration du Canon puis **Manipulations physiques**. Cette fenêtre non modale se déplace par sa barre de titre et se redimensionne par son angle. Le panneau reste utilisable derrière elle. Fermer la fenêtre ou toucher le petit écran du copieur pour retrouver le panneau en entier.

- Sélectionner la pile sur la machine ou par son emplacement. Sélectionner une feuille pour agir sur elle seule. Déplacer par Avant et Après ou glisser dans la bande des feuilles. La vue en pile montre jusqu’à trois vignettes superposées et le nombre réel. La bande donne accès à toutes les feuilles.
- Soulever le chargeur sur ses charnières pour accéder à la vitre. Les deux tiroirs, le chargeur, la sortie et la table conservent leurs états respectifs. Sur le C3826i, ouvrir une cassette pour consulter son stock, saisir la quantité totale et choisir Charger, ou sélectionner Vider.
- Utiliser Lire et Envoyer pour la messagerie et SMB, Lire et mémoriser pour le support mémoire, Cloud Connector si configuré. Le chargeur alimenté est prioritaire. Sur vitre, changer l’original puis relancer Démarrer ou terminer le lot. Avec prévisualisation, choisir Prévis. et envoyer puis Début envoi. Sur clé, utiliser Début mémo.
- Les affectations et les adresses viennent du parc. Les parcs historiques sans définition scanOriginals conservent la manipulation simplifiée de présence sur vitre. Le simulateur ne crée aucun original fictif.

## État et preuves

Le montage utilise l’identifiant du matériel actif. Les positions et révisions restent dans scanOriginals. La commande winprint.canonHardware met à jour les booléens facultatifs hardware.lid, one et two dans canonScan. Leur absence signifie fermé. Les positions, la mécanique, les lectures et les travaux sont restaurés depuis le parc. Les dialogues, la sélection visuelle et les réglages non validés sont locaux à la vue. Une série vitre non soumise ne se rouvre pas automatiquement.

Le moteur contrôle révision, acteur et réglages pour ajouter une lecture sur vitre. Les lectures antérieures du même fichier sont conservées dans prior et le document est reconstitué à la demande. Les gestes sur les feuilles et les acquisitions continuent de produire detail033 V2. Les mouvements de capot et tiroirs ont une trace générique, sans nouveau critère C². Les fenêtres ne montrent aucune preuve.

**Limite à arbitrer avec Intégration.** Pour un fichier composé de plusieurs lectures successives sur vitre, V2 référence seulement la dernière acquisition. Les lectures individuelles restent tracées et le fichier contient toutes les pages. Le rapprochement O4 reste indéterminé lorsque la pagination ne correspond pas à cette lecture. Ne pas noter automatiquement cette série comme une acquisition unique. Une liste ordonnée de références demanderait un accord de contrat et une recette du projecteur. Aucun changement de P2/H1 ou de C².

## Recette reproductible

Depuis la racine avec Node 22 et Playwright 1.58.2, exécuter les commandes suivantes. Le dernier test reçoit le chemin du fichier de parc local. Ce fichier ne doit pas être publié.

```sh
npm test
node --test tests/canon-v14.test.mjs tests/canon.test.mjs tests/originals*.test.mjs tests/evo033-root-importmap.test.mjs
node tests/originals-browser.mjs
node tests/originals-o4-browser.mjs
node tests/canon-browser.mjs
node scripts/prevalidate-g5-v30.mjs
node tests/canon-v14-park.mjs "/chemin/vers/le-parc.json"
```

La recette navigateur vérifie les deux thèmes, la fenêtre simultanée, les feuilles, les paramètres tactiles, les aperçus, les quatre circuits de transmission, le lecteur du poste, Outlook, les erreurs de confidentialité et le retrait USB aux réglages, à la lecture, à l’aperçu et à l’écriture. L’horloge est contrôlée pour les deux phases courtes. La recette locale V06 contrôle séparément les trois matériels, les acquisitions successives, la récupération, le retournement et le réimport autonome. Elle ne simule pas une séance élève complète.

Le workflow de branche exécute la suite Node, G5 et les tests Playwright sur Chromium et Firefox. Consulter le résultat du SHA à contre-valider dans Actions. Aucune publication ou fusion automatique.

## Contre-validation R5 et R7

R5. Une révision attribuée à une manipulation physique est interdite comme référence de page, y compris dans une copie antérieure disposant de cette trace. Les nouvelles lectures vitre enregistrent aussi dans canonScan.glassIndex la révision, la face signée (0 si vide) et la révision précédente de la série (0 au début). À la restauration, contrôle des séries en cours et des fichiers archivés. Ce contrôle de cohérence ne constitue pas une signature. Les anciennes copies sans index et sans preuve exploitable ne permettent pas de reconstituer une page manquante.

R7. Les stocks du C3826i sont conservés dans canonScan.paperStock sous forme de deux entiers. La limite vient de printer_bac1 et printer_bac2 si ces valeurs existent, sinon de la capacité standard de 550 feuilles par cassette. À la première utilisation sans stock enregistré, la première cassette reprend l’état historique plein ou vide, la seconde est vide. Les autres modèles gardent leur fonctionnement initial.

Chaque tiroir doit être ouvert pour modifier sa quantité. Seuls les tiroirs fermés alimentent l’impression. Débit à la fin du travail, cassette 1 puis 2, en supposant un papier compatible. Si le total est insuffisant, le travail attend sans débit partiel. Les documents Windows recto verso utilisent une feuille pour deux pages. Le chemin natif sans attribut de duplex compte une feuille par page. L’ancienne commande paper avec available conserve l’usage global pour simuler une panne. Le détail de preuve paper conserve ses booléens historiques, sans nouveau champ C² pour la quantité ou le numéro du tiroir.

## R6 • Proposition de contrat à arbitrer, non implémentée

Conserver la version 2 et acquisition comme référence terminale. Ajouter seulement pour les séries vitre un champ facultatif acquisitions, tableau ordonné de révisions entières, dans canonStart et canonSend. Exemple pour deux lectures séparées par deux gestes physiques, acquisition vaut 5 et acquisitions vaut [2,5]. Les consultations canonView restent liées par scanner, id, scanId et acquisition terminale. La pagination est celle du fichier entier.

- R2D3 produit la liste depuis les lectures validées du travail et conserve les preuves acquire individuelles. Aucun identifiant de feuille ni contenu du document supplémentaire dans la transmission.
- R2D3 et C² vérifient, dans la même copie et le périmètre évalué, la concordance stricte des deux listes, l’ordre croissant sans doublons, la dernière référence, le scanner, l’acteur, la source vitre, les paramètres et la chronologie avant canonStart. Concaténer pages et quality dans cet ordre, puis comparer à pageCount et quality du transfert. Vérifier les consultations au moyen des indices globaux.
- Sans liste, conserver le traitement historique. En cas de référence absente, bornée, limitée, incohérente ou de liste tronquée, ne pas déduire une résolution documentaire. Conserver séparément le résultat technique et les erreurs de confidentialité. Ne jamais substituer la dernière lecture à une série inconnue.
- Contre-essais attendus en individuel et collectif, SQLite et MariaDB : deux pages distinctes, même feuille relue, page blanche, auteur différent, ordre inversé, doublon, révision de geste, borne from, ancienne copie, limite de taille et consultation partielle. Vérifier que le projecteur et les limites de trace acceptent le tableau avant activation coordonnée.
