# Diagnostic détachable — décision technique

GO pour poursuivre B sur ordinateur. Validation de livraison encore ouverte.
Base R2D3 `9bb271a632ddcb748dc1fcf41fdb975ddb43173b`.
[Étude C² consultée](https://github.com/chaoli22000bzh/C2/blob/260581dd7b98badcbc4f46db69229273aa9be2d3/docs/ETUDE_ERGONOMIE_TRACABILITE_DIAGNOSTIC_R2D3_V29.md).

## Mécanisme

Depuis T1, la fiche D3 reste montée. floatingView reçoit un montage et déplace son unique racine DOM entre le cadre local et un document de même origine ouvert sur geste utilisateur. Les fonctions conservent leurs références à la banque, au contexte et au contrôleur du parent. Aucun lancement du produit dans la fenêtre fille, aucun bus de réplication, aucun changement de moteur ou de sauvegarde. La fermeture détruit la vue et libère l'accès distant. La session métier reste dans la banque. Le Diagnostic indépendant garde sa page.

r2-admin-window-v1 fournit la géométrie, le pointeur, la maximisation et le masquage. L'adaptateur dépend encore des classes et de l'ordre des boutons du bandeau. Exposer un emplacement d'actions stabiliserait ce contrat. windows-c2 fournit déjà les applications du bureau simulé. Son gestionnaire dépend de la scène, des coordonnées et de la barre des tâches de ce bureau. Conserver cette séparation évite de doubler le cycle de vie.

## Reproduction locale

Depuis la racine, lancer un serveur statique, puis les deux dernières commandes dans un autre terminal avec Node, Playwright et Chromium disponibles.

```sh
python3 -m http.server 3491 -b 127.0.0.1
node --test tests/diagnostic-product-v29.test.mjs
CHROMIUM_PATH=/usr/bin/chromium DIAGNOSTIC_PRODUCT_URL=http://127.0.0.1:3491/index.html node tests/prototype-v29.mjs
```

Six tests Node existants réussis. Deux parcours Chromium sans interface réussis en 1440 × 950, clair et sombre. La largeur et la position horizontale changent par glissement. Les identifiants de fenêtres Chromium diffèrent. Une seconde ouverture de T1 conserve deux pages au total. Le parent ne contient plus la cible technique détachée. Le suivi est enregistré pendant que la fenêtre fille reste ouverte. La commande native ipconfig /all y produit une observation ip contenant PC01, attribuée à user-1 sur T1. Une seule observation ip, un seul événement note.add et un seul échange question/réponse. Deux sessions attendues, une indépendante et une liée. Rattachement puis fermeture et réouverture conservent la réponse. Après export, restauration, réouverture et réexport, égalité des observations, tours, décisions, conversation et notes. La phase de travail est visible après restauration.

## Limites et suite

Le test alterne les actions dans deux fenêtres ouvertes. Il ne simule ni course entre commandes ni deux tickets actifs. L'unicité de l'hôte découle du montage et les contrôles de doublons portent sur les événements observés. Pas de preuve exhaustive sur tous les abonnements. Tester sur deux écrans physiques, les autres navigateurs et l'intégration C² avec ses restrictions de popup. Vérifier la fermeture système, le blocage de popup, les changements de droits, l'import en cours de détachement, les raccourcis et les dialogues utilisant le document global. Le thème est copié au détachement, sa synchronisation en direct reste à faire. La fenêtre dépend de la vie du parent.

Estimation restante en jours-personne pour une première tranche produit sur ordinateur, tests inclus. Prévoir 2 à 4 pour retrouver la disposition historique, les sessions PC et serveur, les historiques par cible et le déroulé DiagCore. Ajouter 3 à 6 pour une frontière d'observation dans l'hôte, avec identifiant avant exécution, ordre, ticket, acteur, révision, filtrage des secrets, refus et déduplication des effets. Ajouter 3 à 5 pour fiabiliser B et sa recette multi-fenêtre. Total B de 8 à 15 contre 5 à 10 dans la page actuelle, qui impose toujours la bascule avec la fiche. Cette dernière option diffère de A sous la fiche dans l'étude. Hors collecte serveur C² et couverture exhaustive des outils. Réévaluer si les politiques de l'hôte empêchent une fenêtre de même origine. Dans ce cas garder le flottant local et éviter une reconstruction distribuée.
