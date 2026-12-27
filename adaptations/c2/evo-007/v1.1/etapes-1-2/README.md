# EVO-007 V1.1 · Étapes 1 et 2 · RC1

Candidat à la validation intermédiaire. Les étapes 3 à 7 attendent le verdict d’Intégration_04. Les sources RC1.1 des cinq lots restent intactes.

[Télécharger le banc HTML](EVO-007-V1.1-Etapes-1-2.html) avec « Download raw file », puis ouvrir le fichier localement dans Firefox ou Chromium. Le banc fonctionne hors connexion. Ses données disparaissent à la fermeture.

## Recette graphique de Charles

1. Sur SRV-FICHIERS, ouvrir successivement Active Directory, Gestion de l’ordinateur et la console commune NTFS/SMB. Déplacer le titre, tirer les huit bords et angles, double-cliquer sur le titre, fermer et rouvrir. Chaque fenêtre reprend sa géométrie.
2. Ouvrir le menu ☰ ou utiliser Alt + Espace si le système le laisse au navigateur. Choisir Déplacer ou Taille. Les flèches agissent par 10 px, Ctrl par 1 px et Maj change le bord en mode Taille. Entrée valide et Échap annule. Les dialogues enfants gardent le clavier.
3. Dans Bureau Windows, ouvrir l’Explorateur. Tester réduction, barre des tâches et ancrage. Ce bureau existant sert uniquement à éprouver la quatrième surface.
4. Choisir CYBERNET\julie sans valider. CYBERNET\admin reste utilisé. Ouvrir avec le code fictif 0. Faire de même avec SRV-FICHIERS\julie. Revenir au premier compte et reprendre sa session. Le journal du banc ne doit enregistrer aucune nouvelle ouverture.
5. Le bouton d’exemple réinitialise le banc sur PC01 avec deux anciennes sessions de Julie. Choisir explicitement celle à reprendre. Vérifier la confirmation de fermeture et la conservation de l’autre session. Refaire en thème sombre.

## Périmètre et dépendances

- [Référence R2.6.7 RC1](https://github.com/chaoli22000bzh/R2D3/tree/50285e1be72327b113a6d55d4d17decea00452b0/adaptations/c2/r2-v1.6.7). Le constructeur contrôle le SHA-256 LF de parc-3010.php et les empreintes des ressources. Il lit également le préambule du banc du lot 5, dont l’empreinte est contrôlée.
- fenetres.js partage la géométrie entre deux adaptateurs. Le premier habille les trois dialogues de console, y compris les propriétés NTFS ouvertes dans l’Explorateur. Le second s’attache à la fenêtre hébergée de l’Explorateur. Le bureau garde sa pile, ses tâches, la réduction et la fermeture. Aucune reconstruction du contenu pendant les gestes.
- La mémoire est isolée par façade de copie, machine, session, compte et fenêtre. Une notification de fermeture purge les entrées concernées. L’hôte doit détruire les vues et appeler resetWindowContext(assembly) au changement de copie, impérativement avant réutilisation d’une même façade. Le banc exerce cette purge avec Réinitialiser. Aucun stockage persistant.
- sessions.js sépare le compte demandé, la session utilisée et les sessions disponibles. Au montage, seule une session active unique et utilisable est reprise automatiquement. Avec plusieurs sessions, le choix est explicite. Après perte de la session, aucun basculement automatique. Les libellés se fondent sur le propriétaire réel, les décisions sur les identifiants et les réponses du moteur.
- Avant ouverture, relecture du couple machine et compte puis contrôle de révision. La reprise sélectionne une session existante sans nouvelle commande ni remontage forcé. Aucun nettoyage automatique des doublons. Fermeture nominative avec vérification de la cible et de la révision. Messages français dans la présentation uniquement.
- Le constructeur produit dans un dossier neuf quatre modules candidats de présentation, session (incluant le gestionnaire commun), admin, explorer et desktop. Les trois derniers conservent le code R2.6.7 avec ajouts ciblés pour les cadres et libellés. Aucun paquet serveur, manifeste déployable ou raccordement.

## Reproduction

Utiliser Python 3.10+ avec Playwright Python et ses navigateurs Chromium et Firefox. CHROME_BIN permet de choisir Chromium. Depuis ce dossier, définir REF sur le parc-3010.php construit selon le README R2.6.7 RC1 et OUT sur un chemin temporaire encore inexistant.

```sh
sha256sum -c SHA256SUMS.txt
python construire.py "$REF" "$OUT"
H=EVO-007-V1.1-Etapes-1-2.html
cmp "$H" "$OUT/$H"
python test.py "$OUT/$H"
python concurrence.py "$OUT/$H"
python modules.py "$REF" "$OUT"
```

## Vérifications locales et limites

Le banc utilise les ressources Identity Access, la trace pédagogique et le bureau de la référence. Le transport des commandes, le parc d’essai, les services réseau et les périphériques sont simulés. Le journal local est destiné au testeur. Les autres applications du bureau sont hors périmètre.

- test.py contrôle hors ligne les quatre surfaces, le clavier, un brouillon local, F5, les homonymes, le refus de code, la reprise et les doublons historiques.
- concurrence.py injecte en mémoire une ouverture concurrente sans notification, un changement avant confirmation et une perte de session. Il vérifie aussi la purge et un changement de résolution.
- modules.py charge les modules ES séparément avec leurs dépendances originales, via interception en mémoire. Il ouvre les quatre surfaces.

Pour la contre-validation, vérifier sur l’hôte fonctionnel les droits réels, la destruction des vues, le changement de copie, les dialogues et les parcours antérieurs des cinq lots. L’unicité globale, notamment entre clients simultanés et via l’accès RDS indépendant, reste à arbitrer par Intégration_04. Le chemin RDS et son authentification sont inchangés. Aucun essai NAS ni modification des moteurs, de la collecte, de C², de P2/H1 ou de la branche d’intégration.

Résultats locaux de la RC1 sur Chromium et Firefox, 8 parcours hors ligne réussis (clair et sombre à 1366 × 768 et 1024 × 600), 2 contrôles de concurrence et purge réussis, 2 chargements modulaires réussis. Deux constructions identiques octet par octet.
