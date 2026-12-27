# R2.6.7 · Préparation des cinq lots EVO-007

La préversion 1 utilise le socle [R2.6.6](../r2-v1.6.6) au commit 425a30c075d198f498cc88bbb520de7cb54a22ab et les [sources graphiques RC1](https://github.com/chaoli22000bzh/R2D3/tree/2081ed622fbbbb6be21a10ecbc2225cff18365ae/adaptations/c2/evo-007). Les deux historiques restent indépendants. La RC1.1 devra faire l’objet d’une contre-recette USB et accès distant puis d’une validation graphique avant actualisation des empreintes.

## Construction de test

Python 3.10+, Node 24, Playwright et ses deux navigateurs. Utiliser une seconde copie locale au commit graphique indiqué, désignée par EVO. Exécuter depuis la racine du dépôt d’intégration. OUT désigne un dossier temporaire vide hors dépôt. BASE désigne le fichier initial local de R2-TEST-AD01. CHROME_BIN permet de préciser un exécutable Chromium.

```sh
D=adaptations/c2/r2-v1.6.7
(cd "$D" && sha256sum -c SHA256SUMS.txt)
python "$EVO/adaptations/c2/evo-007/lot4/construire.py" "$OUT/admin"
python "$EVO/adaptations/c2/evo-007/lot5/construire.py" "$OUT/explorateur"
python "$D/construire.py" "$OUT/admin" "$OUT/explorateur" "$OUT/candidat"
node adaptations/c2/r2-v1.6.6/recette.mjs "$OUT/candidat"
python "$D/hote.py" chromium "$OUT/candidat" "$BASE"
python "$D/hote.py" firefox "$OUT/candidat" "$BASE"
```

Le constructeur vérifie le paquet parent et les trois modules graphiques. Il reprend les sélections corrigées de R2.6.5 et le raccordement des simulations SMB de R2.6.6 dans les deux points d’entrée. Il conserve les formulaires historiques dans un volet replié pour les fonctions complémentaires, notamment les règles de lecteurs. Le moteur, le service AD DS et la collecte restent identiques. Les trois modules et le manifeste changent, 236 ressources sur 240 restent identiques. Le paquet PHP est calculé uniquement en mémoire. Seul le dossier de test est écrit.

SHA-256 du paquet en mémoire en LF, b3732f2e4baf642de320c4b133bc094899bf2b6fa1e3b5652e82da999e929ff4.

## Résultat et limites

L’essai sur Chromium et Firefox ouvre les trois consoles, vérifie les propriétés NTFS depuis le nouvel Explorateur, réduit le droit SMB du groupe et constate le passage du client en lecture seule. La reprise en mémoire conserve état et chronologie. Le banc fournit explicitement la session cliente et ouvre les consoles par leur point d’entrée. Les menus réels par rôle, les identifiants protégés du scénario, le choix explicite de la session cliente et la reprise serveur restent à qualifier. Aucun développement de copie entre les deux mécanismes de stockage.

## Retour arrière

Le banc est isolé. Pour le retirer, fermer ses navigateurs et écarter uniquement ses sorties temporaires. Pour retrouver les ressources de référence, lancer le constructeur de R2.6.6 vers un dossier neuf et vérifier le SHA-256 7c7735447ce1eb020cec9bf032e01abd02c94da099b780448ae015d4c575a719. Aucun fichier serveur à restaurer à ce stade. Avant toute future installation autorisée, sauvegarder les originaux effectivement présents et leurs empreintes, hors séance. En cas d’échec, restaurer uniquement ces originaux et comparer leurs empreintes. Ne pas substituer un paquet théorique aux originaux du serveur.

La préversion reste sur sa branche jusqu’à la validation des corrections attendues et de la recette d’intégration. Après fusion, vérifier les écarts et les PR encore ouvertes avant le retrait des branches devenues inutiles.
