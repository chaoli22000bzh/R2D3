# V29.9 • Réponses du demandeur dans un ticket

## Essai D3-01 avec CyberNet 1.0.4 enrichi

1. Avec Alex, créer une demande pour Émilie MASSON, sélectionner PORTABLE08, s'attribuer le ticket et le passer en cours.
2. Dans le suivi, rédiger une première réponse puis choisir **Répondre au demandeur**. **Ajouter un suivi** conserve une note interne et ne déclenche aucun retour.
3. Mettre le ticket en attente avec un motif. Avancer à J+1 dans le ticket pour lire la question d’Émilie. Reprendre le traitement.
4. Répondre, remettre en attente et avancer à J+3. Reprendre et formuler la proposition de matériel.
5. Envoyer cette réponse, résoudre et consulter la confirmation à J+4. Clôturer le ticket.

Les jours sont fictifs et propres au ticket. L'élève déclenche la lecture. Aucun délai réel, envoi de mail ou changement de l'horloge de séance. Une contestation après résolution rouvre le ticket. Le parcours reprend après sauvegarde.

## Préparer un autre TP

Ajouter un tableau facultatif `d3.dialogues` au parc initial. Les anciens parcs conservent leur comportement. Exemple d'un élément du tableau pour CyberNet 1.0.4

```json
{
  "requester": "user-24",
  "asset": "asset-52",
  "type": "Demande",
  "afterRevision": 454,
  "steps": [
    {"kind":"question","days":1,"text":"Merci. Est-ce que je peux brancher un deuxième écran sur mon portable ?"},
    {"kind":"question","days":2,"text":"Avez-vous un écran compatible en stock ? Quel câble me faut-il ?"},
    {"kind":"confirm","days":1,"text":"Merci, vous avez répondu à mes questions. Vous pouvez clôturer la demande."}
  ]
}
```

- A. Cibler le demandeur, le matériel et le type (Demande ou Incident). Pour les nouveaux tickets, utiliser la révision D3 initiale dans `afterRevision`. Chaque ticket correspondant créé ensuite suit son propre parcours. Pour un ticket préexistant, remplacer cette clé par `ticketId` avec son identifiant exact. Éviter les cibles qui se recouvrent.
- B. Chaque envoi explicite engage une étape. Une question exige la mise en attente. Une contestation (`dispute`) ou une confirmation exige la résolution. Les réponses sont écrites à l'avance. Leur déclenchement ne valide ni le contenu ni la qualité du texte de l'élève.
- C. Le délai `days` est relatif au retour précédent, de 0 à 31 jours. Prévoir 1 à 20 étapes, avec une seule confirmation en dernière position. Limites de 32 scénarios et 1 500 caractères par message. Les textes du parc sont accessibles à qui lit le JSON. Garder les corrigés hors du parc.
- D. C² conserve les actions dans `evenements_d3`. Le détail `dialogue` distingue `reponse_eleve` des retours d'origine `acteur_fictif`. La consultation est une action de l'élève. Exclure les propos simulés de la notation de ses écrits. Contrats P2/H1 inchangés.
- E. Lancer `npm test` dans R2D3. Dans C2, exécuter `python tests/preuves-01/recette299.py /chemin/CyberNet-1.0.4.json` avec le parc original, Node, PHP CLI avec mbstring et Playwright Python avec Firefox et Chromium. Le test ajoute le scénario en mémoire, vérifie la reprise, la clôture, la contestation, le delta et la projection PHP. La recette V29.8 reste applicable au parc antérieur.

Les recettes locales utilisent un dépôt simulé. La notation et la reprise en séance réelle restent à valider avant généralisation.
