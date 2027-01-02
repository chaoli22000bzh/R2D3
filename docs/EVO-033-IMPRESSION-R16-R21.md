# Impression Windows • R16 à R21

Depuis un document, choisir l’imprimante puis ses propriétés. Pour les pilotes Brother HL-L5210DN et HL-L8260CDW, ouvrir Avancé puis les paramètres d’impression sécurisée. Utiliser uniquement un code fictif à quatre chiffres. Libérer le travail sur l’imprimante. La remise au périphérique et l’impression sont deux étapes distinctes.

Sur un pilote couleur compatible, choisir le mode du travail dans Élémentaire. Ce choix ponctuel laisse intactes les préférences générales. Les nouveaux travaux figent pilote, mode, origine, protection et recto verso dès la mise en file. Les anciens travaux sans ces informations conservent leur traitement antérieur. La page de test reste monochrome.

Les sauvegardes autonomes contiennent un vérificateur salé pour les codes en attente. Un ancien PIN en clair est converti en mémoire à la reprise. Les fichiers déjà enregistrés restent inchangés. Le vérificateur est supprimé à la libération. Cette simulation hors ligne ne protège pas un véritable secret. Bibliothèque SJCL 1.0.8 intégrée localement sous licence BSD, voir src/LICENSE-sjcl.txt.

R19 reste ouvert. Sur la file Windows testée, un travail couleur bloqué faute de magenta retient la page monochrome suivante. Le moteur matériel sait traiter un travail monochrome séparé. Aucun contournement ajouté. R20 est reporté. Le mode de sortie du moteur ne valide pas le rendu visuel.

Recette ciblée avec node --test tests/windows-print-options.test.mjs et les suites d’impression et de numérisation.
