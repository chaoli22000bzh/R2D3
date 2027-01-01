# EVO-033 • Canon V1.4

Branche de contre-validation `feat/evo-033-canon-v14` issue de `ebd33da9`. Aucune installation côté C². Le support visuel est celui de la maquette validée, recompressé en WebP et embarqué pour le fonctionnement hors ligne.

## Utilisation autonome

Ouvrir l’administration du Canon puis **Manipulations physiques**. Cette fenêtre non modale se déplace par sa barre de titre et se redimensionne par son angle. Le panneau reste utilisable derrière elle. Fermer la fenêtre ou toucher le petit écran du copieur pour retrouver le panneau en entier.

- Sélectionner la pile sur la machine ou par son emplacement. Sélectionner une feuille pour agir sur elle seule. Déplacer par Avant et Après ou glisser dans la bande des feuilles. La vue en pile montre jusqu’à trois vignettes superposées et le nombre réel. La bande donne accès à toutes les feuilles.
- Soulever le chargeur sur ses charnières pour accéder à la vitre. Les deux tiroirs, le chargeur, la sortie et la table conservent leurs états respectifs. Le stock papier existant est piloté par la cassette 1. Le second tiroir est mécanique, sans inventaire indépendant.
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
