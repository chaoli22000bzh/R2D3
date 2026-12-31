# EVO-033 • Lot E • Numérisation directe

La branche `feat/evo-033-lot-e-scan-canon` part de `0d3e5fbd`. Elle reprend la maquette V1.2 sans fax. Les modifications portent sur les sources, les tests et cette notice. Le parc CyberNet, les distributions, P2/H1 et le projecteur C² restent inchangés.

## Parcours

Dans l’administration d’un photocopieur Canon muni d’un scanner, placer le bon sur la vitre. Les réglages de service du multifonction restent accessibles. Les fichiers sont simulés dans la copie. Les destinations et les autorisations sont celles du parc. Aucun accès Internet ni envoi réel.

| Destination | Sur l’appareil | Contrôle sur le poste |
|---|---|---|
| USB | Brancher une clé, Lire et mémoriser, Support mémoire, Lire, Démarrer, Début mémo., Retirer support, Éjecter, retirer la clé | Brancher la même clé, ouvrir le nouveau fichier |
| Messagerie | Lire et Envoyer, carnet ou nouveau destinataire, Démarrer, Envoyer | Ouvrir le message reçu puis sa pièce jointe |
| SMB | Lire et Envoyer, carnet ou Fichier, saisir l’hôte et le partage, envoyer | Accéder au partage autorisé dans la session Windows et ouvrir le fichier |
| Cloud | Cloud Connector, connexion, dossier, Numériser ici, Démarrer, Envoyer | Ouvrir le même compte et le même dossier puis le fichier |
| Brother | ControlCenter4 du lot D, Fichier, PDF multipage, Documents, Terminer | Ouvrir les deux pages dans Documents |

Le raccourci **Numérisations** du bureau regroupe les vues de consultation des numérisations accessibles sur ce poste. Cette vue simplifiée ne liste que les résultats des parcours. Elle interroge les services et vérifie à nouveau les références à l’ouverture. Les applications Outlook, Cloud et l’Explorateur avec session disposent également d’un accès aux aperçus Canon. Une prévisualisation sur le photocopieur ne prouve aucune ouverture sur le poste.

Le parcours Canon utilise la vitre, un seul original, les formats PDF, JPEG et TIFF et les réglages de la V1.2. Le recto verso demande un chargeur. Le parcours multipage reste celui de Brother. Le code saisi dans Cloud Connector est le secret fictif du compte Cloud du parc. Les sessions SMB et Cloud peuvent nécessiter une nouvelle authentification après reprise. Une clé USB sert ici exclusivement au transfert de fichiers.

## Configuration du scénario

`scenario.canonScan` est une liste facultative. Sans objectif, les actions et résultats restent observables sans attribution automatique de conformité. Les appareils Canon sont détectés sur les fiches du parc. Une entrée explicite permet d’équiper un profil de multifonction générique. L’exemple ci-dessous utilise les identifiants de la recette isolée.

```json
{
  "canonScan": [{
    "scanner": "asset-5",
    "plate": true,
    "contacts": ["lea@agence.test", "scan@agence.test"],
    "cloud": {"url":"https://cloud.agence.test","login":"lea"},
    "goal": {
      "pc":"asset-3", "destination":"smtp", "to":"lea@agence.test",
      "confidentiality":"strict", "requireFailure":false,
      "settings":{"format":"PDF","dpi":300,"size":"A4","color":"Auto (Coul./N&B)","sides":"Recto"}
    }
  }]
}
```

Le champ de destination de l’objectif dépend du service. Utiliser `to` pour `smtp`, `spaceId` pour `usb_key`, `path` pour `smb` et `folderId` pour `cloud`. Pour Cloud ou SMB, `accountId` permet d’exiger en plus le compte utilisé. Le carnet SMB utilise les chemins configurés par le service natif. Un hôte et un seul partage sont admis. Une barre interne n’est jamais supprimée. Les identifiants et noms du TP ne sont pas imposés par le moteur.

Les incidents sont produits par le parc. Les tests emploient un fichier homonyme sur la clé, une session SMB absente et l’arrêt de SMTP ou de HTTPS. Avec `requireFailure`, un échec sur la bonne destination avec l’original et les réglages demandés doit précéder le premier dépôt réussi. Les paramètres du scénario sont inclus dans la définition autonome. Le journal des lectures et les références aux dépôts sont dans `assembly.modules.canonScan`, facultatif pour les anciennes copies.

## Preuves pour Intégration

Appeler `readCanonEvidence(pedagogicalTrace, {scanner, pc, actorId, from})` de `src/canon-evidence.js`. Utiliser la séquence de début de l’activité pour `from`. Pour Brother, conserver le lecteur et la configuration du lot D.

- Conserver les événements `winprint.canonOriginal`, `canonOptions`, `canonStart`, `canonCancel`, `canonEject` et `canonView`, tous préfixés par `winprint.`. Les réglages effectifs sont figés au démarrage.
- Conserver `scan.submit` avec `r2.detail033.operation` égal à `canonSend` ou `canonLegacy`, y compris les échecs. Les références natives de livraison figurent sous `outcome.result.result.delivery`. Conserver les séquences, la cible, le contexte d’acteur, le résultat et les montages et retraits USB avec `r2.detail295`.
- `technical` mesure la conformité du dernier dépôt, `verified` son ouverture et `procedure` la démarche. L’absence de preuve exploitable donne un résultat indéterminé. Un ancien fichier ou une consultation par un autre élève ne valide pas la nouvelle action.
- `disclosures` conserve les références de chaque réception non autorisée. En mode `strict` par défaut, une erreur bloque la démarche. En mode `report`, elle reste signalée. Un refus SMTP ou une annulation n’est jamais une divulgation. Le formulaire historique ne peut pas effacer une erreur ni valider à lui seul le parcours tactile.

## Recette

Depuis la racine du dépôt, avec Node et Playwright. Les variables CHROMIUM_PATH et FIREFOX_PATH permettent de préciser les exécutables. PARC désigne le fichier CyberNet D3-02 V01.

```sh
node --test tests/canon.test.mjs
node tests/canon-browser.mjs
node tests/canon-cybernet.mjs "$PARC"
node --test tests/*.test.mjs
node tests/windows-printers-browser.mjs "$PARC"
node tests/windows-spool-browser.mjs
node tests/printer-web-browser.mjs
node tests/printer-web-cybernet.mjs "$PARC"
CC4_JSON=1 node tests/controlcenter4-browser.mjs
```

La recette navigateur du lot E utilise un parc de test autonome avec de vrais services simulés et un réseau de test Brother. Elle couvre les cinq parcours, E1 et les deux politiques E2. La recette CyberNet contrôle indépendamment les deux Canon, la circulation physique des clés et la reprise de la copie. La projection des exports individuels et collectifs dans C² reste à contre-valider par Intégration.
