# Impression Windows • R16 à R21

Depuis un document, choisir l’imprimante puis ses propriétés. Pour les pilotes Brother HL-L5210DN et HL-L8260CDW, ouvrir Avancé puis les paramètres d’impression sécurisée. Utiliser uniquement un code fictif à quatre chiffres. Libérer le travail sur l’imprimante. La remise au périphérique et l’impression sont deux étapes distinctes.

Sur un pilote couleur compatible, choisir le mode du travail dans Élémentaire. Ce choix ponctuel laisse intactes les préférences générales. Les nouveaux travaux figent pilote, mode, origine, protection et recto verso dès la mise en file. Les anciens travaux sans ces informations conservent leur traitement antérieur. La page de test reste monochrome.

Les sauvegardes autonomes contiennent un vérificateur salé pour les codes en attente. Un ancien PIN en clair est converti en mémoire à la reprise. Les fichiers déjà enregistrés restent inchangés. Le vérificateur est supprimé à la libération. Cette simulation hors ligne ne protège pas un véritable secret. Bibliothèque SJCL 1.0.8 intégrée localement sous licence BSD, voir src/LICENSE-sjcl.txt.

## R19 • Réserve levée sur Brother HL-L8260CDW

Charles a validé le parcours suivant. Si le cyan, le magenta ou le jaune s’épuise pendant une impression couleur et que le noir reste disponible, annuler individuellement le travail bloqué. Rouvrir la même version du document, choisir **Mono** dans les propriétés du travail puis relancer sur la même imprimante. La préférence permanente reste inchangée.

Source : [Brother, Online User’s Guide, p. 45, Print Settings (Windows), Basic Tab, Colour/Mono](https://media.dustin.eu/media/d2000010011105189/hl-l8260cdw-user-manual.pdf#page=50).

Dans la file Windows testée, la demande suivante attend derrière le travail couleur bloqué. Brother ne garantit pas de dépassement automatique dans cette procédure. Le simulateur ne change pas le mode du travail déjà soumis et ne le contourne pas. L’épuisement du noir ou du tambour reste bloquant dans le moteur.

| Jeu natif | Ce que démontre le contrôle |
|---|---|
| [r19](../tests/fixtures/brother-r21/r19/) | La page de test Mono déjà en attente sort après l’annulation du travail couleur. Elle ne prouve pas la réimpression du document. |
| [r19-resubmit-mono](../tests/fixtures/brother-r21/r19-resubmit-mono/) | Le travail couleur échoue avec `color_toner_empty`, puis est annulé sans reçu. Un nouvel identifiant de travail porte la même référence de version et la demande explicite Mono. Le reçu matériel confirme la sortie. Les deux travaux subsistent après réimport. |

## R20 et R21 • Portée des preuves

R20, visualisation de la feuille imprimée, reste reportée après la rentrée. Un reçu monochrome atteste le mode de sortie. Il ne valide pas le rendu visuel.

R21 distingue préférence, demande, origine, contenu et sortie effective. En Auto, un contenu inconnu reste indéterminé. Un résultat couleur automatique ne démontre aucun choix explicite. Pour un travail protégé, vérifier la sortie matérielle après la libération. Voir le [contrat R21 et les séquences du renvoi Mono](EVO-033-BROTHER-R21-AUTO.md).

Depuis la racine du dépôt, exécuter `node --test tests/windows-print-options.test.mjs tests/brother-r21.test.mjs`.
