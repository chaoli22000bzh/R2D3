# EVO-007 V1.1 · Étape 3 · Bureau Windows intégré RC1

Version soumise à Charles pour validation graphique. La validation technique par Intégration_04 viendra ensuite. Étape 4 suspendue.

## Essai hors ligne

Télécharger [EVO-007-V1.1-Etape-3.html](EVO-007-V1.1-Etape-3.html) et l’ouvrir dans Firefox ou Chromium. Le premier bandeau R2D3 sert au banc uniquement. Le second, avec le nom du poste et l’identité qualifiée, appartient au bureau.

1. Sur SRV-FICHIERS, ouvrir Documents. Agrandir, réduire, ouvrir une seconde application et retrouver l’Explorateur dans la barre des tâches.
2. Choisir Changer de session puis Annuler. Vérifier la fenêtre. Essayer les deux comptes julie avec le code fictif 0. Reprendre CYBERNET\admin et rouvrir Documents. La géométrie est conservée. Le changement réel d’identité détruit les vues précédentes, sans fermer la session Windows précédente.
3. Sur PC01 en local, choisir explicitement une session parmi les deux disponibles. Essayer la fermeture nominative et son annulation.
4. Sur PC01 en session fixe puis à distance, vérifier le bandeau de Julie, sans sélecteur. Dans Documents, comparer la disponibilité de la commande USB. Refaire en sombre.

Les applications réseau du fichier autonome présentent des fenêtres de démonstration. Les modules candidats conservent les applications réelles de l’hôte. Le banc reprend le scénario et le transport local des étapes 1 et 2. Il ne sauvegarde rien sur serveur.

## Architecture et contrôle

Le constructeur vérifie et réutilise les [étapes 1 et 2](../etapes-1-2/README.md) du commit 2778cc40fd68dd8f0025be0a5af2eb180743a700 et leur référence [R2.6.7 RC1](https://github.com/chaoli22000bzh/R2D3/tree/50285e1be72327b113a6d55d4d17decea00452b0/adaptations/c2/r2-v1.6.7). Les sorties admin et explorer restent identiques. Les seules adaptations portent sur la présentation dans les modules desktop et session. Les écrans sans Identity Access conservent le chemin antérieur.

Le bandeau réutilise celui de C2Windows11. Le gestionnaire natif conserve fenêtres, applications, focus et barre des tâches. Le formulaire de session de l’étape 2 fournit sélection, reprise et confirmation. Une notification ordinaire conserve la fenêtre. Une session fixe perdue entraîne le retrait du bureau sans reprise implicite. À distance, l’hôte doit fournir la session fixe. Le drapeau remote est transmis à l’Explorateur. La hauteur utilise l’espace de la fenêtre disponible sous le bandeau du banc. Pour un panneau contraint, l’hôte peut préciser --evo-desktop-height en pixels sur le conteneur.

Depuis ce dossier, définir REF sur parc-3010.php de la référence et OUT sur un dossier inexistant. Python 3.10+ avec Playwright Python, Chromium et Firefox. CHROME_BIN est facultatif.

```sh
sha256sum -c SHA256SUMS.txt
python construire.py "$REF" "$OUT"
H=EVO-007-V1.1-Etape-3.html
cmp "$H" "$OUT/$H"
python test.py "$OUT/$H"
python modules.py "$REF" "$OUT"
```

Huit parcours hors ligne sur Chromium et Firefox, en clair et sombre, à 1024 × 600 et 1366 × 768. Deux parcours complémentaires sur les modules ES avec dépendances interceptées en mémoire, notification, perte de session imposée, suppression des vues et purge. Deux constructions identiques octet par octet.

## À vérifier par Intégration_04 après accord graphique

Contrôler le dimensionnement dans les panneaux réels, la navigation entre onglets, les applications natives, les chemins locaux et distants, la révocation des droits et la reprise. R1 impose de détruire les vues puis d’appeler resetWindowContext(assembly) au changement de copie. R2 maintient l’unicité globale des sessions sous la responsabilité de l’hôte et du moteur. Aucun raccordement définitif, changement de moteur, de collecte, de C² ou déploiement NAS.
