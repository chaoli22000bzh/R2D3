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

La série sur vitre est prise en charge par R6 dans R2D3. Intégration confirme la projection de la fixture SMTP au commit C² 1034c1d5. Les trois fixtures complémentaires restent à contre-valider dans C². Aucun changement de P2/H1.

## Recette reproductible

Depuis la racine avec Node 22 et Playwright 1.58.2, exécuter les commandes suivantes. Le dernier test reçoit le chemin du fichier de parc local. Ce fichier ne doit pas être publié.

```sh
npm test
node --test tests/canon-r6.test.mjs tests/canon-v14.test.mjs tests/canon.test.mjs tests/originals*.test.mjs tests/evo033-root-importmap.test.mjs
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

## R6 • Séries vitre et detail033 V2

Le dernier numéro de lecture reste dans `acquisition`. Uniquement pour plusieurs lectures vitre, `canonStart` et `canonSend` portent aussi la liste ordonnée `acquisitions`. Le moteur la construit à partir de `prior` et de la lecture terminale du travail. Le champ transitoire interne `seriesListed` permet de reprendre une attente entre démarrage et envoi. Un travail commencé avant R6 et repris pendant l’aperçu conserve son format historique aux deux étapes. La lecture unique, le chargeur et `canonView` n’ont pas de liste.

Chaque lecture doit relever du même scanner et du même acteur, sur vitre, avec les mêmes paramètres. Les révisions sont strictement croissantes. Les manipulations entre deux lectures sont possibles, une lecture intermédiaire omise rompt la série. Relire la même face donne deux révisions différentes et deux pages. La consultation utilise toujours l’identifiant du travail, scanId, la référence terminale et la pagination globale.

La reprise refuse une contradiction avec le fichier ou entre les deux événements disponibles. Les anciennes copies sans listes restent lisibles. En cas de série sans preuves suffisantes, le verdict documentaire est indéterminé. Un envoi confirmé ou une divulgation constatée reste exploitable indépendamment. Si le détail de transmission est lui-même absent, O4 conserve son traitement historique de preuve manquante.

### Fixture SMTP R2D3 pour Intégration

Le dossier [tests/fixtures/canon-r6-smtp](../tests/fixtures/canon-r6-smtp/) contient les exports autonomes initial.json et final.json et la trace trace.json, identique à final.pedagogicalTrace. Les données proviennent du parc fictif de tests, sans copie de classe. Ne pas concaténer les traces. Le fichier final contient également les 81 premières entrées de l’état initial.

| Séquences | Résultat |
| --- | --- |
| 82 à 86 | Deux originaux distincts lus sur vitre, révisions 2 et 5 |
| 87 et 88 | Démarrage puis envoi SMTP, acquisition 5, acquisitions [2,5], 2 pages lisibles |
| 89 à 91 | Ouverture en page 1, consultation explicite des pages 1 puis 2 |

Paramètres de contrôle O4 pour cette recette sans incident préalable : scanner asset-5, pc asset-3, actorId user-4, expectedPages [1,2], requireIncident false. Travail 1, scanId scan-1. Les trois verdicts et la vérification doivent être vrais. À partir de la séquence 84, le premier original ne peut plus être prouvé. Le verdict technique reste vrai, le documentaire devient indéterminé.

Le paquet r2 du démarrage mesure 315 octets, celui de l’envoi 504 octets. Total des paquets r2 de la fixture : 8 201 octets. Les plafonds portent sur les paquets, pas sur la taille du fichier JSON. Les tests vérifient 8 192 octets par paquet et 49 152 cumulés, avec marqueur limite au dépassement. Aucun découpage de liste. Une série réelle de 125 lectures contrôle également la reprise au-delà du budget.

### Recette croisée des quatre destinations

Chaque dossier sous `tests/fixtures/` contient `initial.json`, `final.json` et `trace.json`. La trace complète est déjà intégrée à l’état final. Les quatre parcs sont synthétiques et indépendants. La fixture SMTP reste celle du commit e76bf0f2. Les données de chaque série sont identiques pour les quatre routes (acteur user-4, asset-5 vers asset-3, révisions [2,5], faces [1,2], deux pages PDF). Les numéros ci-dessous correspondent aux fichiers fournis.

| Dossier | Destination | Lectures | Démarrage | Reçu | Ouverture | Consultations | Octets r2 cumulés |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [canon-r6-smtp](../tests/fixtures/canon-r6-smtp/) | smtp | 83, 86 | 87 | 88 | 89 | 90, 91 | 8 201 |
| [canon-r6-usb](../tests/fixtures/canon-r6-usb/) | usb_key | 84, 87 | 88 | 89 | 93 | 94, 95 | 8 645 |
| [canon-r6-smb](../tests/fixtures/canon-r6-smb/) | smb | 84, 87 | 88 | 89 | 90 | 91, 92 | 8 196 |
| [canon-r6-cloud](../tests/fixtures/canon-r6-cloud/) | cloud | 85, 88 | 89 | 90 | 91 | 92, 93 | 8 228 |

La clé est insérée au début, éjectée à la séquence 90, retirée en 91 puis montée sur le poste en 92. SMB utilise la session Windows du profil destinataire. La session Cloud doit être réauthentifiée après restauration. Les tests vérifient les deux pages depuis le service de destination après deux réimports, le refus d’une substitution de page et les bornes de consultation.

Depuis la racine, lancer `node --test tests/canon-r6.test.mjs` pour contrôler les fichiers fournis. Le générateur écrit dans le dossier de fixtures et crée de nouveaux horodatages. Pour régénérer uniquement les compléments dans une copie de travail, utiliser `node tests/canon-r6-export.mjs usb smb cloud`. Sans argument il régénère également SMTP.

Le chat Intégration a confirmé la recette des exports individuels et collectifs avec la fixture SMTP sous SQLite et MariaDB. Les trois autres dossiers sont destinés à sa contre-validation indépendante. Les tests R2D3 ne lancent aucun code PHP et ne modifient pas C².
