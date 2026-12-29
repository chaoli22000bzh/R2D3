# R2, candidate V29.8 du 29 décembre 2026

Les deux branches `feat/v29-8-preuves-r2` vont ensemble. Le moteur produit les événements. C² rapproche les opérations de la copie remise dans `parc.preuves_techniques.r2`. La recette locale utilise un dépôt simulé. La matrice V1.6 reste en vigueur jusqu’à validation de la notation en séance réelle.

| Lot | Exercice et vérification dans C² | Limite |
| --- | --- | --- |
| A · P09 | Débrancher toutes les extrémités côté PC, changer de lieu, rebrancher à l’identique, réussir un ping depuis l’interface reconnectée. Vérifier les séquences dans `sequences_298.P09`. | Comparer la destination du ping à la consigne. Le refus `asset_connected` reste un refus. Un autre câblage demande une relecture. |
| B · N13c | Dans `sequences_298.N13c`, suivre le numéro de scan vers `details_chronologie`. Vérifier le poste, le port, la plage, les compteurs, les IP et MAC obtenues. Demander à l’élève d’identifier la machine et de justifier son choix. | Un scan complet peut ne trouver aucune réponse. Les candidats traités et la taille de plage sont distincts. Limite de 256 candidats pour le rapprochement. |
| C · I17 | Provoquer un refus SMB ou NTFS, faire écrire le diagnostic, corriger le droit direct du compte réseau, réussir la même opération. Lire `sequences_298.I17` et les causes de chaque refus. | Même poste, serveur, comptes, partage et dossier. Pour une création, le fichier reçoit son identifiant au succès. Les droits par groupe, les simulations et les causes inconnues demandent une relecture. |
| D · P17 | Dans le parc préparé, créer un service nommé exactement `TP-P17`. En séance, créer une personne sans compte, sans niveau de support et avec ce seul service. Modifier sa fiche, la rattacher depuis la fiche ordinateur, puis la désactiver. Lire `preuve_r2.P17` et `preuve_r2.affectation`. | La position de la fiche relie les preuves. Les noms des champs modifiés ne permettent pas de vérifier leur contenu. Aucun droit de gestion des services ou de promotion. Le rattachement P16 existant reste disponible. |
| E · I23 | Avec une session habilitée, accorder puis retirer un rôle administrateur sur une machine ou le domaine. Lire le bénéficiaire, la portée, les états initial, avant, après et final dans `preuve_r2.I23`. | Aucune preuve de GPO ni de délégation avancée. Une attribution temporaire ne vaut pas maintien du rôle. |

## Champs P2 facultatifs

Utiliser un champ texte d’identifiant `n13c` pour l’identification argumentée et un autre d’identifiant `i17` pour le diagnostic. Conserver le rattachement pédagogique dans l’évaluation du TP. Si une seule séquence correspond et qu’un seul champ de ce nom existe et contient du texte, `ecrit_a_verifier` indique sa clé complète dans les réponses de la copie. Lire et apprécier le texte. Aucun horodatage ne garantit que l’élève l’a saisi avant la correction. En cas d’ambiguïté, consulter la chronologie et les réponses séparément.

## Recette locale

Dans R2D3, exécuter `npm test`. Dans C², exécuter `python tests/preuves-01/recette298.py CHEMIN_DU_PARC` avec CyberNet 1.0.2, Python, Playwright Firefox et Chromium, Node et PHP CLI avec mbstring. Le banc utilise des commandes moteur dans le navigateur, contrôle le delta et la reprise, puis vérifie la projection PHP et les contre-exemples. Aucun parc élève à publier.

Conserver P2 et H1, la validation humaine et les réserves de la V1.6. P18, I12 et I22 restent hors de ces lots.
