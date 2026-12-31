# EVO-033 · Originaux · O4 — Qualification des preuves

Base R2D3 : `952cfd954e27c0ed7bad4e0f2c66e9e44b6c897a` (O3 validé). Référence C² : `4b66c36e29c070b9922ab07b5e0accd19bab7028` (projection O3 validée). Maquette O0 V1.6. Aucun changement de parc, interface, sauvegarde, schéma H1/P2 ou projection PHP. L'interface élève ne révèle pas la cause du défaut. Ce module de lecture est destiné à la recette et à la qualification côté enseignant ; il ne rend pas de note et ne transmet aucun verdict au poste élève. Intégration reste responsable de l'exploitation des exports C², du retour de note et du déploiement.

## Contrat natif

`readOriginalsEvidence(trace, rules)` dans `src/originals-evidence.js` reçoit la **trace native d'une copie préalablement validée** par les contrôles de reprise O1–O3 et une consigne de confiance fournie par le concepteur de TP. Le moteur ne doit pas recevoir la consigne d'une saisie élève. Il ne faut pas concaténer les traces de générations, de remises ou de copies. Les identifiants sont locaux à chaque scanner et copie. Exemple de configuration externe (les vrais identifiants proviennent du parc) :

```json
{
  "scanner": "asset-5", "pc": "asset-3", "actorId": "user-4",
  "expectedPages": [1, 2, 3], "incidentPages": [-1, -2, -3],
  "ordered": true, "requireIncident": true, "requireComparison": true,
  "requireRecovery": true, "requireFlip": true, "requireAllPages": true,
  "confidentiality": "strict", "from": 1
}
```

Les indices signés correspondent aux faces du catalogue O1 dans son ordre stable. La liste attendue est obligatoire ; elle peut inclure des versos renseignés. L'ordre est exigé par défaut et peut être assoupli. Le diagnostic ADF/verso est activé par défaut : pour une simple tâche d'impression documentaire, `requireIncident:false` désactive le diagnostic initial et les étapes physiques subordonnées. `incidentPages` vaut par défaut l'opposé d'`expectedPages`. Les options `requireComparison`, `requireRecovery`, `requireFlip`, `requireAllPages` permettent d'adapter la consigne. `from` et `through` (inclusifs, valeurs de sequence) bornent le périmètre si la tâche ne concerne qu'une partie de la trace. La destination et les réglages attendus viennent du `canonScan.goal` déjà validé dans la définition du parc ; `canonSend.right` et `correct` en sont les résultats natifs. L'objectif de confidentialité doit correspondre à la politique du scénario E/F (`strict` ou `report`). Ne pas déduire le mode de l'absence d'une erreur.

### Trois verdicts

| Champ | Sens |
| --- | --- |
| technical | Dernière tentative de transfert confirmée de l'acteur : réception réussie, même si le contenu est blanc, illisible ou transmis au mauvais destinataire. Une tentative échouée donne false. Une lecture ou une préparation seule ne donne pas de réussite. |
| documentary | Dernière réception à la destination prescrite : acquisition liée, mêmes faces attendues, qualités lisibles, réglages conformes. Une nouvelle page blanche reçue remplace le verdict par false. Un transfert refusé ne modifie pas les documents déjà reçus. Une fuite sans réception à la bonne destination n'est pas une résolution. |
| procedure | Existence d'une séquence complète conforme ; indépendante du dernier document reçu. Une séquence démontrée reste historique si un envoi ultérieur est blanc ; la confidentialité bloquante reste cumulative. |

`true` = démontré, `false` = non satisfait ou démarche non démontrée sur les preuves observées, `null` = non déterminable (pas de crédit automatique). `coverage` indique missing, partial ou observed. `verified` indique l'ouverture et, si demandé, la consultation de toutes les pages du document courant. `technicalSequence`, `documentSequence` et `sequence` donnent les références chronologiques. `sequence` contient incident, incidentViewed, comparison, comparisonViewed, final, verified selon la consigne. `disclosures`, `confidentialityError` et `confidentiality` distinguent l'erreur cumulée et sa politique. Un reçu générique réussi mais privé de son détail O4 ne permet pas de confirmer le nouveau document ni d’exclure une fuite : les verdicts affectés deviennent indéterminables, y compris si un document correct avait été reçu auparavant. Ni la qualité d'un aperçu local ni le seul état des originaux ne vaut preuve de réception. Une consultation par un autre acteur ne vaut pas consultation individuelle.

### Séquence D3-02

1. L'acteur acquiert les faces inversées des mêmes feuilles dans l'ADF et les transmet effectivement à la destination attendue ; qualité `showThrough`.
2. Il ouvre le fichier initial reçu **avant** l'acquisition comparative, dans la destination prévue, sur le poste attendu.
3. Il récupère les feuilles entraînées, pose une même feuille sur la vitre et reçoit une page lisible. Il consulte cet essai. Plusieurs essais comparatifs sont possibles ; le premier n'est pas imposé.
4. Il retourne les feuilles individuellement ou collectivement après avoir consulté l'essai valide, les recharge et réalise la dernière acquisition ADF conforme. Le dernier retournement effectif de chaque feuille doit lui être attribué, et sa récupération depuis la sortie doit être prouvée. Le passage automatique des feuilles ne vaut pas geste de l'élève.
5. Il reçoit et ouvre le bon travail final, puis consulte toutes les pages exigées. `id`, `scanId`, `acquisition`, destination, poste et auteur doivent correspondre ; les noms de fichiers ne suffisent jamais.

## Coordination C²

Reproduire la règle sur `preuves_techniques.r2.details_chronologie` du projecteur O3 : `preuve_r2.detail033` version 2, auteur/provenance, cible, séquence et résultat projetés. Le reçu `livraison033` doit être confirmé par les contrôles déjà intégrés. Vérifier les bornes copie/génération/remise et la politique de confidentialité à partir de la consigne prof. Ne jamais transmettre de contenu de document ou de secret. Ne pas convertir null en réussite, ni reconstituer des événements limités, ni réutiliser une preuve d'une autre remise. Les séquences d'exemple dans les tests sont fabriquées par le moteur R2D3 réel, pas en forgeant des preuves. La notation, la projection PHP, les exports individuels/collectifs et leur contre-validation sur SQLite et MariaDB restent à Intégration. Aucun changement direct C² dans O4.

## Recettes

- `node --test tests/originals-evidence.test.mjs tests/originals.test.mjs tests/originals-delivery.test.mjs tests/canon.test.mjs` : quatre destinations, sauvegarde et réimport autonome, O7, O8, page blanche ultérieure, acteur, chronologie, ordre configurable, politique de confidentialité, anciennes copies et plage de preuves, saturation native.
- `node tests/originals-o4-browser.mjs` : acquisition et gestes natifs, ouvertures et navigation dans Outlook assemblé, comparaison parmi deux essais, puis reçu blanc ; Firefox/Chromium et clair/sombre. `CHROMIUM_PATH` et `FIREFOX_PATH` sont facultatifs. Les gestes sont déclenchés par le banc via les commandes natives ; il ne s'agit pas d'une nouvelle recette graphique de leur placement.
- `node tests/canon-browser.mjs` : non-régression graphique O3. Rejouer la suite générale et G5 sur le dépôt complet.

### Correctif O15

Si une acquisition est antérieure à `from`, un envoi ultérieur à la bonne destination peut être techniquement confirmé sans preuve documentaire dans le périmètre. Son verdict documentaire reste `null`, même après une fuite observée. La fuite reste enregistrée et bloque la démarche en mode strict. En l’absence de réception à la bonne destination, un envoi à une destination incorrecte conserve le verdict documentaire `false`. Le test O15 couvre les bornes, les politiques strict/report, la preuve complète et la restauration de copie.
