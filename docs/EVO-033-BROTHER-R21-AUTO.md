# EVO-033 • Pilotes Brother V1.1 et R21 Auto

Base de travail `33045cad`. Les préférences Windows et les propriétés du travail utilisent le même dialogue. Les anciens réglages restent lisibles. Seuls les pilotes HL-L5210DN et HL-L8260CDW utilisent les nouveaux profils. La validation du matériel se fait toujours par le port au moment de la transmission.

## Portée

Les préférences appartiennent à l’installation locale. Le pilote conserve les paramètres étendus validés dans `prefs.brother`. Les quatre champs historiques restent disponibles. Les options d’un travail validé sont figées au dépôt, y compris si la file est suspendue. Le détail du pilote, lorsqu’il existe, est dans `job.settings`, hors du contrat `job.options`. Les exemplaires utilisent la pagination du moteur existant pour un fichier de l’explorateur. Les options de présentation ne créent aucun rendu documentaire R20. Les champs libres utilisateur et tâche du dialogue protégé ne remplacent ni l’identité de l’acteur ni le nom du document.

Le réglage permanent de sécurité est un booléen. La désactivation invalide le code du brouillon. Annuler abandonne le brouillon. Le code à quatre chiffres reste transitoire et la file protégée n’enregistre que le vérificateur R16. Les événements de transfert et de libération ne prouvent pas la sortie.

## Contrat R21

| Travail Windows | Preuve lot B | Sens |
|---|---|---|
| driver | driver | Pilote du travail au dépôt |
| mode | requestedMode | auto, mono ou color |
| origin | modeOrigin | driver, job ou test |
| preferenceMode | preferenceMode | Préférence au dépôt |
| contentMode | contentMode | mono, color ou null |
| protected, duplex | protected, duplex | Réglages figés |

Pour driver, la demande égale la préférence. Un choix dans les propriétés du travail conserve l’origine job. La page de test produit test, mono et un contenu non analysé. Le périphérique reçoit uniquement un printMode résolu. La sortie directe fournit actualMode après impression native. Pour la protection, rapprocher le reçu Windows du travail matériel et du detail295 de print.advance terminé avec le statut imprime. Ne déduire aucun résultat du seul déverrouillage. Les travaux historiques sans les deux nouveaux champs sont conservés sans enrichissement artificiel.

## Contenu et limites

L’explorateur historique ne fournit souvent que des noms. Dans un espace de stockage monté, le producteur peut déclarer une palette exhaustive de couleurs RVB utilisées par version de fichier, dans `modules.storage.spaces[].printSources`. Exemple fictif pour un fichier déjà présent dans files.

```json
[{"name":"exemple.bin","version":1,"inks":["#222222","#336699"]}]
```

Le moteur contrôle le poste, le lecteur disponible, l’espace, l’existence et l’unicité de la référence et sa version positive. Le client ne choisit pas contentMode. Une palette complète non vide de gris donne mono. Une composante chromatique donne color. En cas d’information manquante, périmée ou ambiguë, le contenu reste indéterminé. Un travail Auto indéterminé reste bloqué avec content_mode_unknown sans impression fictive. Les fichiers dépourvus de palette, notamment les simples noms historiques, restent imprimables en mode explicite. Aucun décodage PDF ou bitmap. Aucun changement de parc requis. R19 conserve la file Windows, sans dépassement ni conversion automatique.

## Recette reproductible

- `node --test tests/brother-r21.test.mjs tests/windows-print-options.test.mjs`
- `python tests/brother-browser.py /chemin/parc.json` avec Playwright, Firefox et Chromium installés. Variables facultatives MONO_PC, COLOR_PC et CHROMIUM (exécutable). Le test utilise l’hôte et les fenêtres réels montés directement, à 1366 × 768. Le fichier du parc est lu sans écriture.
- Les dix dossiers de `tests/fixtures/brother-r21/` contiennent les exports autonomes initial.json et final.json et la trace pédagogique native complète trace.json. Chaque cas est une copie indépendante. Les trois cas protégés s’arrêtent respectivement au transfert, après libération et après sortie. Le scénario r19 enchaîne le blocage couleur, l’attente de la page de test, l’annulation individuelle puis la sortie mono.

La contre-validation des exports individuels et collectifs revient à Intégration.

## Complément R19 et R21 • documentRef

Le dossier supplémentaire `tests/fixtures/brother-r21/r19-resubmit-mono/` est indépendant du cas r19. Il provient du bureau Windows, de l’Explorateur et du dialogue Brother. La feuille de contrôle est rendue en mémoire avant la recette. Seules sa palette RVB et son identité de version sont nécessaires au stockage simulé. Le moteur ne décode aucun fichier PNG. La trace pédagogique n’embarque ni les pixels ni la palette.

Le producteur attribue à chaque version immuable un UUID v4 aléatoire en minuscules dans `printSources[].documentRef`. Une nouvelle version doit recevoir un nouvel UUID, y compris si le nom reste identique. Ce champ ne dérive ni du nom ni des données. La liste affichée fige la référence. À la soumission, le moteur la compare au fichier de la version courante sur le support accessible et vérifie son unicité. Une référence non reconnue ou ambiguë ne permet aucun rapprochement. Les espaces historiques sans identifiant continuent de fonctionner.

La valeur facultative est figée dans `job.options.documentRef` et dans les événements `detail033` de dépôt et de progression. Elle est absente pour les tests Windows et les versions inconnues. L’annulation reste identifiée par la copie, le poste, l’installation et le jobId. Une égalité de noms ne prouve rien. Comparer les références non vides uniquement dans la même copie et génération. Le contrôle de continuité du stockage est distinct du contrôle du reçu physique.

| Séquence | Travail Windows | Événement |
|---|---|---|
| 15 | 1 | Choix Couleur par travail, contenu couleur |
| 18 | 1 | color_toner_empty, magenta à zéro |
| 19 | 1 | Annulation individuelle, aucun reçu |
| 20 | 2 | Réouverture de la même version, choix explicite Mono |
| 23 | 2 | Sortie mono sur la même imprimante, reçu natif job-1 |

La préférence reste Auto. Les deux travaux et leurs preuves sont relus après export autonome. Pour reproduire le parcours avec Playwright, exécuter `python tests/brother-resubmit.py`. Un nouveau jeu indépendant est écrit dans `tmp-r19-resubmit-mono` ou le dossier indiqué par R19_OUTPUT. Les fixtures de référence restent intactes.
