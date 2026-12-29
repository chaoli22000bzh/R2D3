# V29.10 | Écrans et échanges des tickets

La fiche d’un écran reprend le sélecteur d’utilisateurs du parc. Une association modifie exclusivement les liens de cette fiche. Le contrôle porte sur l’acteur actif, le droit users.associate et la catégorie. Les refus concernant les autres catégories, doublons et comptes inactifs restent en vigueur.

Le champ Message propose une note technique interne et, lorsque le dialogue autorise un envoi, une réponse au demandeur. Le point d’interrogation donne l’aide au survol ou au focus. Échap la masque. Dans l’historique, libellé, symbole et liseré distinguent note, réponse du technicien et message du demandeur. Le bouton de changement de jour est séparé du titre. Le statut confirmé indique que le ticket peut être fermé.

La note emprunte note.add sans envoi. Seule la réponse explicite active sendToRequester. Les messages du demandeur restent simulés. Une confirmation scénarisée ne constitue aucune preuve d’installation.

Recette ciblée depuis la racine du dépôt

    node --test tests/ecrans-v2910.test.mjs tests/d3-dialogues-v299.test.mjs tests/pedagogical-launch-v30-1.test.mjs tests/pedagogical-submission-c2.test.mjs

La recette intégrée du dépôt C2 couvre les deux écrans possibles, la chronologie, les deux thèmes et la projection de correction. La validation en séance réelle reste à faire.
