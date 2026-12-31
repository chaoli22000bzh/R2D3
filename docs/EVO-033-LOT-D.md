# EVO-033 • Lot D • Brother ControlCenter4

Branche `feat/evo-033-lot-d-controlcenter4` issue de `50866158`. Référence graphique et fonctionnelle V1.3. Ce lot couvre le parcours **Fichier** depuis le poste Windows. Aucune modification du parc CyberNet, de la distribution, du projecteur C² ou des contrats P2/H1.

## Utilisation

Le bureau commun propose ControlCenter4 lorsqu'une imprimante réseau Brother de modèle MFC ou DCP est présente. Le modèle vient de la fiche du matériel, indépendamment du pilote Windows, du spouleur et du port d'impression. Un multifonction inaccessible reste sélectionnable pour permettre la reproduction de la panne. La vérification utilise les interfaces et la joignabilité IPv4 du parc à la demande puis à la lecture. Elle ne modélise pas un protocole de scanner constructeur.

1. Dans l'administration de l'appareil, utiliser **Originaux** pour placer le bon sur la vitre ou charger le dossier de deux feuilles. Les originaux sont communs aux postes. La prise en main distante ne permet pas de manipuler physiquement l'appareil.
2. Sur le poste, ouvrir **ControlCenter4** et sélectionner le modèle. Le clic droit sur **Fichier** ouvre les valeurs par défaut. Le clic gauche utilise un brouillon. Le chargeur a priorité et se vide après acquisition. L'aperçu utilise la vitre.
3. Choisir les paramètres puis **Numérisation**. En continu, ajouter des originaux ou terminer. Un format monopage crée autant de fichiers que de feuilles. Une nouvelle sauvegarde du même nom est numérotée.
4. Ouvrir le fichier et parcourir ses pages. **Numérisations** permet de rouvrir les résultats après fermeture de la fenêtre.

Les fichiers sont des documents simulés dans la copie, propres au couple poste et scanner. Ils restent accessibles dans la vue de dossier de ControlCenter4. Aucun fichier binaire n'est écrit sur le poste réel. Les 16 entrées de la liste sont visibles. Comme en V1.3, les neuf premières sont prises en charge (BMP, JPEG, TIFF, PNG, PDF et PDF/A). Les conversions sécurisées, OCR et Office restent indisponibles. La limite est de 50 pages par acquisition. Les destinations directes du photocopieur restent dans les services existants.

## Paramétrage côté concepteur

`scenario.controlCenter4` est facultatif. En son absence, la vitre et le chargeur sont vides, les quatre dossiers sont accessibles et aucun verdict de démarche n'est imposé. Les identifiants sont ceux du registre. Exemple pour le refus sur le Bureau d'un poste donné.

```json
{
  "controlCenter4": {
    "devices": [{"scanner":"asset-3","plate":true,"adf":false}],
    "stations": [{
      "pc":"asset-1","scanner":"asset-3","denied":[0],
      "goal":{"source":"plate","type":5,"dpi":2,"color":3,"size":0,"folder":1,"preview":false,"failure":"denied"}
    }]
  }
}
```

Les indices commencent à zéro, dans l'ordre des listes exportées par `src/controlcenter4-v1.js`. Les dossiers sont Bureau, Documents, Images et Numérisations. La résolution suit 100, 150, 200, 300, 400, 600 ppp. Les situations sont définies uniquement dans la recette `tests/controlcenter4-fixture.mjs`, fonction `setup(n)`. Les quatre demandent du A4 couleur 24 bits.

| n | État initial | Résultat et contrôles |
|---|---|---|
| 1 | Chargeur alimenté | Un PDF multipage à 200 ppp sur le Bureau, deux pages ouvertes |
| 2 | Vitre vide | Placer le bon, pré-numériser, enregistrer en JPEG à 300 ppp dans Images, ouvrir |
| 3 | Câble détaché, bon sur vitre | Échec avant rétablissement de la liaison, PDF monopage à 200 ppp sur le Bureau, ouvrir |
| 4 | Bureau interdit, bon sur vitre | Refus avant le premier enregistrement réussi, PDF monopage à 200 ppp dans Documents, ouvrir |

## Preuves et sauvegarde

Les commandes `winprint.ccOriginal`, `ccOpen`, `ccDiscard`, `ccDefaults`, `ccStart`, `ccRead`, `ccCancel`, `ccSave` et `ccView` partagent le préfixe `winprint.`. Le journal natif conserve `r2.detail033` y compris en échec. La consultation, les changements de réglages, la source, la pré-numérisation, l'acquisition, l'enregistrement et la vérification des pages restent distincts. Les paramètres exportables excluent le nom libre du fichier. La reconnexion reste une action réseau du parc.

`readControlCenterEvidence(trace, {pc, scanner, actorId, from})` dans `src/controlcenter4-evidence.js` lit la trace individuelle à partir d'une séquence. `coverage: "missing"` et des verdicts nuls signalent une preuve absente ou incomplète. Les actions sont liées par `acquisitionId`. Les lecteurs B et C excluent ces opérations de numérisation.

- `saved` exige une acquisition courante sans page blanche. `technical` vérifie aussi le format, la source, les paramètres, le dossier et le fichier unique si un objectif est configuré.
- `reproduced` passe à vrai dès l'échec attendu. `prior` distingue la reproduction préalable de la reproduction tardive. Un premier rétablissement réseau ou un premier enregistrement réussi avant reproduction reste mémorisé.
- `verified` exige l'ouverture de toutes les pages du résultat courant. `procedure` ajoute les exigences de la consigne à la réussite technique.

La section facultative `modules.controlCenter4` conserve réglages, originaux, acquisitions et ordre des preuves. Les copies sans cette section restent lisibles. Un travail interrompu ne crée aucun fichier automatiquement. La projection individuelle et collective de ces opérations dans C² relève du chat Intégration.

## D6 • Export autonome

L'enveloppe fonctionnelle v2 transporte les conditions de départ dans `autonomous.definition.controlCenter4`. Elle conserve les originaux initiaux, les dossiers interdits et les objectifs. Les fichiers, les gestes et l'état courant du chargeur restent dans `assembly.modules.controlCenter4`. Un chargeur déjà consommé reste vide à la reprise. La réouverture depuis le seul JSON passe par `preparePark({ mode: "import", raw, storageV29: true })`. Les fichiers antérieurs sans définition restent lisibles. Un JSON qui avait déjà perdu sa consigne ne permet pas de la déduire.

## D7 • Attribution individuelle

Deux options booléennes indépendantes de `stations[].goal` sont désactivées par défaut pour les anciens scénarios. La recette navigateur impose la première en situation 2 et la seconde en situation 3.

- `requirePlacement: true` impose la pose de l'original effectivement lu par le scanner. Un document préchargé, une pose remplacée ou un clic sans changement ne prouvent pas le geste.
- `requireConnection: true` impose le raccordement par câble qui a effectivement rétabli la liaison entre ce PC et ce scanner. La première correction reste déterminante pour D4. Si la liaison est de nouveau coupée, la lecture référence le dernier rétablissement effectif.

L'identité provient du contexte de l'hôte. Les opérations `ccRead` conservent `placementId` et `connectionId` afin de retrouver les événements `winprint.ccOriginal`, `cable.attach` ou `cable.connect` par leur `operationId`. Pour les exports C², conserver aussi ces événements, leur séquence, leur issue, les révisions et le contexte d'acteur. Les gestes physiques sont figés au moment de la lecture.

`readControlCenterEvidence` accepte aussi `requirePlacement` et `requireConnection` pour renforcer la consigne à la correction. Passer `actorId` pour une évaluation individuelle. Les résultats incluent `placementActorId`, `connectionActorId`, `placedByActor` et `connectedByActor`. Une intervention par un tiers conserve `technical: true` lorsque le fichier est conforme, avec `procedure: false` si le geste personnel est exigé. Une référence requise dont l'événement est absent donne `coverage: "missing"`.

## Recette locale

Depuis la racine du dépôt avec Node et Playwright, Firefox et Chromium installés. Les exécutables peuvent être fournis par les variables FIREFOX_PATH et CHROMIUM_PATH.

```sh
node --test tests/controlcenter4*.test.mjs
node --test tests/*.test.mjs
node tests/controlcenter4-browser.mjs
CC4_JSON=1 node tests/controlcenter4-browser.mjs
CC4_JSON=1 CC4_LATE=1 node tests/controlcenter4-browser.mjs
node tests/windows-printers-browser.mjs "$PARC"
node tests/windows-spool-browser.mjs
node tests/printer-web-browser.mjs
node tests/printer-web-cybernet.mjs "$PARC"
```

La variable PARC désigne le fichier CyberNet D3-02 V01. Ses deux Brother HL sont des imprimantes simples. Les tests D utilisent une MFC-L5700DN sur un réseau de recette distinct. Le mode CC4_JSON transmet au navigateur le JSON seul, sans le scénario initial. Le mode CC4_LATE rejoue Documents, refus sur le Bureau, Documents, ouverture du fichier et restauration de la copie. Le résultat technique doit être positif et la démarche négative.
