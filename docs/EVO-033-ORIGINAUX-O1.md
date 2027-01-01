# EVO-033 • Originaux • O1

## Activer le suivi physique

Ajouter le bloc suivant à la définition du scénario, sous `autonomous.definition` dans un parc autonome. Remplacer `asset-8` par l'identifiant réel d'un Canon C3826i mixte acceptant au moins trois feuilles A4 et 300 ppp. Les références de contenu sont opaques. Aucun TP n'est imposé par le moteur.

```json
{
  "scanOriginals": {
    "version": 1,
    "devices": [{
      "scanner": "asset-8",
      "sheets": [
        {"id":"s1","size":"A4","front":"bl-1042","back":null,"opacity":0.86},
        {"id":"s2","size":"A4","front":"bl-1043","back":null,"opacity":0.86},
        {"id":"s3","size":"A4","front":"bl-1044","back":null,"opacity":0.86}
      ],
      "initial": {
        "plate": null,
        "adf": [{"sheet":"s1","up":"back"},{"sheet":"s2","up":"back"},{"sheet":"s3","up":"back"}],
        "output": [],
        "desk": []
      },
      "settings": {"source":"adf","color":"Auto (Coul./N&B)","dpi":300,"size":"A4","format":"PDF","sides":"Recto"}
    }]
  }
}
```

Chaque feuille apparaît exactement une fois. La quantité est la longueur de sheets. Une face sans impression vaut null. Opacité facultative de 0 à 1. Les identifiants utilisent 1 à 96 caractères ASCII alphanumériques, tiret, soulignement et point sauf en tête pour le point. Les réglages initiaux reprennent les choix de canon-scan.js et les limites matérielles. Ils sont réservés à l'acquisition ultérieure.

| Zone | Contenu et règle |
| --- | --- |
| plate | null ou un seul objet sheet/up. Face inférieure contre le verre. |
| adf | Liste ordonnée limitée par scanner.adfFeuilles. Premier élément en tête. |
| output | Sortie des originaux. Récupération possible, dépôt manuel interdit. |
| desk | Plan de travail. Liste ordonnée. |

La face visible est up, front ou back. Le C3826i lit la face supérieure du chargeur. Pour tout autre chargeur, préciser adfReadSide égal à up ou down sur l'appareil selon sa documentation. Omettre ce champ pour une vitre seule. Les capacités proviennent du registre.

## Gestes, copie et reprise

Dans l'administration du multifonction, sélectionner une feuille ou toute la pile dans les manipulations physiques. Déplacer par bouton ou glisser une feuille. Retourner une pile inverse aussi son ordre. Inverser l'ordre seul conserve les faces. Les déplacements ajoutent à la fin de la liste de destination.

Requête et commande d'assemblage `winprint.originals`, targetId égal à l'appareil. La requête retourne revision, positions, capabilities, sheets et settings. Fournir dans params la revision lue, action (move, flip, reverse, earlier, later), source, sheet (identifiant ou null pour toute la pile) et to uniquement pour move. Une révision dépassée impose de relire. Le changement est atomique.

L'export conserve la définition initiale et l'état distinct `assembly.modules.scanOriginals` de version 1 avec devices contenant scanner, revision et positions. Ne pas modifier le catalogue en cours de copie. Sans module, la première initialisation reprend initial. Une trace de mouvement réussi sans module est rejetée à la reprise par l'hôte. Sans activation, les anciens parcs gardent leurs commandes et leur format.

## Projection C² à coordonner

Lire `pedagogicalTrace.entries[].r2.detail033` pour l'action winprint.originals. L'enveloppe r2 reste en version 1. Exemple de retournement collectif simulé par un élève identifié dans le contexte hôte.

```json
{
  "version":2,"operation":"originals","scanner":"asset-8","actorId":"user-1",
  "action":"flip","source":"adf","scope":"stack","sheet":null,"to":null,
  "before":{"revision":0,"plate":[],"adf":[-1,-2,-3],"output":[],"desk":[]},
  "after":{"revision":1,"plate":[],"adf":[3,2,1],"output":[],"desk":[]},
  "success":true,"changed":true
}
```

- Les indices signés désignent les positions dans le catalogue sheets à partir de 1. Positif pour front visible, négatif pour back visible. La vitre utilise aussi un tableau dans la preuve. Conserver la correspondance par scanner lors de la projection.
- L'état initial n'attribue aucun geste. Recouper context.provenance (student ou actor) et context.actorId avec actorId du détail. Les provenances system et simulated donnent actorId null dans le détail. Aucun crédit pour un tiers ou une identité manquante.
- Conserver l'ordre des événements, l'acteur, le scanner, scope (sheet ou stack), les états et les refus. Un refus métier porte code, success et changed à false pour les deux indicateurs, états identiques. Une absence de détail ou une trace limitée ne démontre aucun geste.
- Conserver les anciens détails et P2/H1. Vérifier les exports individuels et collectifs côté Intégration. La projection PHP ne fait pas partie de cette branche.

## Recette et limites

Lancer `node --test tests/originals.test.mjs`, puis `node --test tests/*.test.mjs`. Avec Playwright, Chromium et Firefox installés, lancer `node tests/originals-browser.mjs` (variable CHROMIUM facultative). La recette monte l'administration réelle sur un parc de test local, coupe le réseau avant les gestes et vérifie les deux thèmes en 1280 × 640.

Rejouer les trois feuilles, passer la première sur vitre, la retourner, la déposer sur le plan de travail, retourner puis réordonner les deux autres, réunir et recharger. Attendre [1,2,3]. Exporter, réimporter sans scénario externe, contrôler la révision, le journal et l'état initial. Tester un geste périmé, une feuille dupliquée, une vitre occupée et un dépassement de capacité.

O1 se limite au support physique. Sur les appareils activés, les anciennes commandes de pose et les départs de numérisation sont bloqués pour éviter des fichiers fictifs. L'entraînement automatique vers la sortie, le rendu des pages, leur transmission et les verdicts pédagogiques restent hors périmètre. Ne pas activer ce bloc dans les TP nécessitant une numérisation avant raccordement.

## Correctifs O9 et O10

La restauration par l'hôte et l'import autonome comparent les états successifs par scanner puis la position, la face, l'ordre et la révision sauvegardés avec le dernier état vérifiable. Une contradiction bloque la reprise avant remplacement de la copie active. Les copies historiques sans ces preuves restent lisibles. Un geste réussi avec détail limité fait avancer la révision connue et suspend la comparaison des positions jusqu'au prochain état détaillé. Un refus limité conserve le dernier état connu. Cette vérification de cohérence ne certifie pas l'authenticité d'une copie et de son journal modifiés ensemble.

Recette complémentaire dans tests/originals.test.mjs. Le banc tests/browser-assembly-park.mjs vérifie les URL des deux modules d'originaux en version 29.14.3 dans chaque thème, en plus du contrôle général de toutes les dépendances.
