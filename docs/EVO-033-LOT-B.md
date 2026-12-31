# EVO-033 • Lot B • Spouleur Windows et page de test

La branche feat/evo-033-lot-b-spouleur prolonge le lot A au commit 5e2a209bf19859c687837249d6ca8e26e6f1f53f. Référence visuelle et fonctionnelle V1.4. Aucun changement de version officielle, de P2/H1 ou de projecteur C².

## Recette sur un poste

1. Installer une imprimante réseau sur un poste Windows du parc. Ouvrir la fiche de l’installation dans Imprimantes et scanners. Envoyer la page de test depuis cette fiche ou depuis Général. La configuration enregistrée fait foi.
2. Ouvrir la file d’attente. Utiliser le clic droit sur le document ou le menu de l’imprimante. La commande « Pause » des paramètres supplémentaires empêche aussi les travaux futurs d’avancer. « Mettre tout en pause » ne vise que les documents présents.
3. Faire un clic droit sur Démarrer, choisir Exécuter, saisir services.msc. Sélectionner le spouleur. Utiliser le menu contextuel ou les propriétés pour modifier le type de démarrage, démarrer, arrêter ou redémarrer. Les réglages du service exigent les droits administrateur lors d’un accès contrôlé. Les services de contexte sont illustratifs. Au retour de l’alimentation, les deux modes automatiques démarrent le service sans simuler le délai de démarrage Windows.
4. Sur le périphérique physique, ouvrir l’administration réseau. « Configuration réseau » relève les adresses. L’alimentation papier et le bac de sortie sont communs aux postes. Ouvrir le résultat depuis « Voir la page ». Vérifier le modèle physique, le pilote et le nom du port à la date de sortie.
5. Sauvegarder puis reprendre. L’identifiant d’une tâche est local à son poste. Une tâche déjà imprimée ne doit pas repartir. Les champs non connus du système de fichiers et du pilote Windows ne constituent pas des observations du parc réel.

## Préparation d’un parc

Les incidents ne sont pas codés dans les écrans. Préparer les données sur une copie de travail avec les commandes de l’assemblage, puis exporter son état initial hors des traces élèves. Les commandes suivantes utilisent le préfixe winprint. La cible est le poste sauf pour les commandes physiques. Remplacer les identifiants par ceux du parc.

| Situation | Préparation et résultat à contrôler |
| --- | --- |
| File avec travaux | Sur l’assemblage de préparation hors horloge, appeler document deux fois avec id, name et pages, puis job avec id, jobId du premier et action pause. Contrôler les gestes unitaires, la sortie du premier et l’annulation du second. |
| File vide | Aucune tâche. Le test doit passer de queued à processing puis printed. Contrôler séparément preview. |
| Spouleur arrêté | service avec action stop. La tentative de test doit échouer sans travail physique. Exiger une nouvelle soumission après la dernière remise en service. |
| File suspendue | pause avec id et paused vrai, puis document. La reprise de la file ne lève pas les suspensions individuelles. |
| Adresse obsolète | Depuis le lot A, conserver le nom du port et modifier son IPv4. Enregistrer un document. Demander si nécessaire le relevé réseau physique avant la correction. Vérifier également TCP 9100, la destination et le pilote. |
| Bac vide | paper avec available faux sur l’imprimante. Le rechargement relance la tâche en attente. Le document précédent ne vaut pas nouveau test. |

Le pilote générique PCL 6 est accepté par convention pédagogique sur les imprimantes prises en charge. Les autres pilotes doivent correspondre à la référence physique du catalogue. Le matériel n’est jamais renommé par le pilote. Les anciens travaux sécurisés conservent leur PIN dans le moteur existant, sans exposition dans les preuves Windows.

## État et progression

Le module facultatif assembly.modules.windowsSpool contient version 1, pcs et emptyTrays. Il est absent des anciennes copies sans activité du lot B. Les installations restent dans windowsPrinters. Les anciens moteurs à schéma strict ne sont pas destinés à ouvrir les nouveaux parcs enrichis.

L’hôte fonctionnel fait progresser automatiquement les travaux, indépendamment de la fenêtre. La file locale reste annulable avant la remise. Le dernier passage vérifie la destination réseau et le pilote puis interroge le moteur RAW. La soumission native et ses transitions sont validées ensemble, exclusivement si le même travail produit job_printed. Une file physique occupée ne doit jamais être vidée par la file locale. Aucun octet n’est envoyé hors du simulateur. Le bac papier concerne les documents Windows du lot B. Le moteur historique conserve ses propres commandes et les consommables existants.

Le simulateur traite un document comme une unité, sans impression partielle. L’explorateur de lecteurs simples propose l’impression réseau d’un fichier simulé d’une page. Aucun raccordement à une imprimante USB. Les paramètres du serveur montrent les ports et pilotes des installations locales. Les onglets sans action prévue restent désactivés. Le plafond est de 48 travaux actifs par file et 256 enregistrements locaux par poste, avec éviction des anciens travaux terminés ou annulés.

## Preuves à reprendre par Intégration

Lire pedagogicalTrace.entries dans l’ordre sequence et r2.detail033 en contrôlant outcome.status et changed. Conserver la portée de la copie et de l’acteur. Une action système n’est pas un geste élève.

| Opération | Preuve |
| --- | --- |
| inspect, view, probe | Consultation du poste ou interrogation, distincte de l’observation physique network |
| service, pause | État précédent, nouvel état, portée poste ou file |
| job, all | action, scope individual ou collective, listes before et after avec jobId. Une commande collective reste collective même sur une seule tâche. |
| test, document | Tentative, échec ou mise en attente. Une soumission réussie ne valide pas la sortie. |
| advance | Progression automatique. Exiger after.status printed, nativeId et la destination physique. |
| network, paper, preview | Relevé IPv4, alimentation du périphérique, consultation de la tâche terminée. |

Le lecteur pur readPrintEvidence dans src/windows-print-evidence-v1.js est proposé pour la contre-recette. Il ne distribue pas de note. Fournir la trace d’une seule copie, les identifiants pc, id et printerId, la borne from de la mission et éventuellement actorId, initialJobId, requireNetwork, requireFailure, requirePreview, requireRetest et steps. La consultation réseau ou la reproduction obligatoire implique par défaut un nouveau test. Avec initialJobId, la sortie du document initial est aussi exigée. Chaque étape ordonnée décrit operation, scope, action et jobId si nécessaire. Pour trois gestes individuels, utiliser trois opérations job de portée individual, puis vérifier séparément initialPrinted. Une commande all ne peut pas satisfaire ce critère. Un test antérieur à la dernière intervention ne valide pas afterCorrection. Un dossier incomplet ou limité ne doit pas donner de validation automatique.

Le projecteur PHP et les exports individuels et collectifs restent à contre-valider dans C². Conserver les nouvelles opérations et les lignes automatiques nécessaires à la corrélation. Les plafonds de traces et les six services H1 sont inchangés.

## Commandes de recette

Depuis la racine du dépôt sous Node 22, avec Playwright et ses deux navigateurs pour la partie graphique.

```sh
node --test --test-concurrency=4 tests/*.test.mjs
node tests/windows-spool-browser.mjs
node tests/windows-printers-browser.mjs /chemin/vers/le-parc-CyberNet-D3-02.json
```

Le workflow EVO-033 Lot B exécute la suite Node et le parcours navigateur synthétique. Le dernier parcours du lot A nécessite le parc externe, qui n’est pas déposé dans le dépôt.
