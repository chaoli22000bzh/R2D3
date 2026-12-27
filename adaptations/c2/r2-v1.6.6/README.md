# R2.6.6 · Preuves SMB pour C²

Base R2D3 5242ffd862b460cf3ec7bfadbbde0f774ef758e3. Le constructeur vérifie le paquet R2.6.5 puis remplace uniquement pedagogical-trace-v29.js et le manifeste dans le paquet C². Les 238 autres ressources sont identiques, dont Identity Access, les corrections OU et AD DS. Les contrats P2/H1 restent inchangés.

## Collecte

- Sur une commande de partage ou de lecteur, une commande imbriquée interrompt le calcul de la différence. Les changements intervenus pendant cet effet portent son index dans effects, à partir de zéro. Les mutations successives du même droit restent distinctes. Les limites de 96 observations, 8 Kio par preuve et 48 Kio cumulés restent en vigueur.
- La commande principale et les effets associés sont exportés séparément. Un effet associé ne démontre pas une action autonome de l’élève. Les anciennes preuves sans index ne permettent pas toujours de retrouver l’auteur d’un changement.
- Une requête explicite access.evaluateSmb enveloppée par traceOperation peut déclarer une simulation read ou write. Seuls le contexte technique, le type d’essai et le résultat sont nécessaires. Le test d’écriture ne crée aucun fichier.
- Le code inspection.js est le raccordement des deux boutons du lot 4. liaison.py l’insère dans une copie de test de la RC1 vérifiée et remplace son socle historique par celui du candidat. Le module graphique reste hors du paquet C². Lors de l’intégration EVO-007, reprendre ce raccordement uniquement sur les clics explicites, jamais sur les rafraîchissements. Conserver la session cliente fournie par l’hôte et ne pas doubler une requête déjà tracée par l’Explorateur.

## Reproduction locale

Depuis la racine du dépôt, avec Node 24 et Python 3.10+.

```sh
D=adaptations/c2/r2-v1.6.6
(cd "$D" && sha256sum -c SHA256SUMS.txt)
python "$D/construire.py" --sortie candidat66
node "$D/recette.mjs" candidat66
node adaptations/c2/r2-v1.6.5/recette.mjs candidat66
```

Le parcours complet utilise aussi Playwright, Chromium, Firefox et le parc initial local de R2-TEST-AD01. CHROME_BIN permet de préciser Chromium. Dans une copie séparée du [lot 4 RC1](https://github.com/chaoli22000bzh/R2D3/tree/78007ba3f8b54f9882cf31e703c0ce67aa1b5a0a/adaptations/c2/evo-007/lot4), lancer son constructeur vers un dossier neuf et utiliser le JS généré ci-dessous. Conserver les états et les sorties hors dépôt.

```sh
python adaptations/c2/r2-v1.6.2/construire.py --sortie candidat62
python "$D/liaison.py" /chemin/sortie4/assembly-identity-admin-ui-v1.js candidat62 candidat66 liaison66.js
python "$D/hote.py" chromium candidat66 /chemin/base.json liaison66.js chromium66.json
python "$D/hote.py" firefox candidat66 /chemin/base.json liaison66.js firefox66.json
```

Les deux parcours ont réussi en local sur le véritable hôte fonctionnel avec dépôt en mémoire. Ils couvrent les refus SMB et NTFS, le lecteur S, le cycle du partage, les conflits avant et après commande, le refus partiel injecté, la fermeture cliente et la reprise. La recette Node couvre aussi deux écritures imbriquées sur le même droit. La recette C² compare les exports des deux états. Aucune recette serveur dans ce lot.

SHA-256 LF du paquet généré : 7c7735447ce1eb020cec9bf032e01abd02c94da099b780448ae015d4c575a719.
