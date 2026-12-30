# Distribution commune 30.2.0

Le point d’entrée est `distribution/portails/30.2.0/index.html`. La version 30.1.0 reste disponible. Les cours qui référencent 30.1.0 doivent être testés puis migrés séparément. Ne pas mélanger les modules de deux distributions.

## Intégration dans un cours

Pour l’application complète, utiliser le module `src/pedagogical-bridge-v30-1.js` fourni dans **30.2.0**. Le suffixe du nom de fichier indique la génération du protocole. Pour la vue Tickets seule, utiliser `src/d3-core-v1.js`, `src/d3-adapters-v1.js`, `src/d3-ui-v1.js` et les styles de la distribution. Le test `tests/recette-v30-2/browser.mjs` donne un exemple autonome en données fictives. Son autorisation simplifiée est réservée au test. Garder les permissions de l’hôte en séance.

Les dialogues automatiques demandent un scénario avec `dialogues` et un ticket correspondant à sa cible. Une note interne ne déclenche pas la réponse. Pour une question à J+1, répondre au demandeur, mettre en attente puis consulter la réponse. Le chargement du moteur seul ne crée aucun dialogue. Les séances, le verrouillage, les fenêtres pilotées par C², le stockage et la correction côté serveur restent des fonctions de l’hôte.

## Provenance et recette

La distribution reprend les modules de l’interface V29.13 exposés sous les chemins stables du manifeste, y compris les styles pour l’utilisation directe. La chronologie provient de la version embarquée dans `C2/portail/parc-3010.php`, empreinte Git du fichier PHP `ba7c85bde158f2bb5dc6adc5294af04b64910273`. Le moteur conserve notamment la source des impressions et les références de dépôt des numérisations. La recette locale ne certifie ni les données d’un futur TP ni sa notation en séance.

Pour reproduire la construction, utiliser un clone complet contenant le commit source `225592484c13b39d6d92883422aa9af6fb6da0d7`. Conserver ce commit lors de la fusion. Le générateur vérifie les sorties déjà présentes sans les écraser.

```powershell
$env:R2D3_DISTRIBUTION_SPEC = 'scripts/portals-distribution-v30-2.json'
node scripts/build-portals-distribution.mjs --check
Remove-Item Env:R2D3_DISTRIBUTION_SPEC
node tests/recette-v30-2/check.mjs
node tests/recette-v30-2/browser.mjs
```

Le test navigateur utilise Playwright avec Chromium par défaut ou Firefox si FIREFOX_PATH est défini. Il vérifie le démarrage N1 et N2, la remise simulée, le refus d’un acteur inconnu et un dialogue complet jusqu’à la première réponse. Les tests Node travaillent sur une copie isolée de la distribution. Avant d’actualiser un cours, contrôler le manifeste servi et les requêtes depuis son origine.
