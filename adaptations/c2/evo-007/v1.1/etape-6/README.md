# EVO-007 V1.1 RC1 · Étape 6 · Lecteurs réseau

Candidat à la validation graphique de Charles et à la validation indépendante d’Intégration_04. Aucun raccordement définitif.

## Banc de tests

[Télécharger le HTML autonome](EVO-007-V1.1-Etape-6.html) avec « Download raw file ». [Parcours autonomes](test.py) · [Contrôles des modules et de la concurrence](modules.py) · [Constructeur](construire.py) · [Empreintes](SHA256SUMS.txt).

1. Observer la session CYBERNET\julie sur PC01 et le montage S:. Sélectionner la règle du groupe GG_Comptabilite. Modifier S: en T:. La ligne configurée change et la session ouverte conserve S:.
2. Dans « Sessions de PC01 », reprendre la session de Julie. Vérifier S:. Fermer cette session avec confirmation et ouvrir une nouvelle session de Julie avec le code fictif 0. Le moteur déclare désormais T:. Retourner aux règles et choisir la nouvelle session.
3. Créer une règle pour une identité locale. Vérifier le propriétaire et la distinction avec l’homonyme du domaine. Les comptes locaux ne reçoivent aucun montage automatique à l’ouverture de session dans ce moteur.
4. Supprimer une règle après vérification de la lettre, du bénéficiaire et du chemin. Le dossier et le partage doivent rester présents. « Reprendre le banc » restaure le dernier état en mémoire dans cet onglet, y compris les traces. Réinitialiser repart du scénario.
5. Le sélecteur supérieur et les commandes de démonstration sont propres au banc. En intégration, choisir Lecteurs réseau dans le Gestionnaire de serveur ou ouvrir les règles depuis le service SMB.

## Reproduction

Utiliser cette révision complète du dépôt, Python 3.10+ avec Playwright Python et ses navigateurs Chromium et Firefox. Depuis ce dossier, définir REF sur parc-3010.php produit selon le [README R2.6.7 RC1](https://github.com/chaoli22000bzh/R2D3/blob/50285e1be72327b113a6d55d4d17decea00452b0/adaptations/c2/r2-v1.6.7/README.md) et OUT sur un dossier temporaire inexistant. CHROME_BIN permet de choisir le binaire Chromium.

```sh
set -eu
sha256sum -c SHA256SUMS.txt
python construire.py "$REF" "$OUT"
H=EVO-007-V1.1-Etape-6.html
cmp "$H" "$OUT/$H"
python test.py "$OUT/$H"
python modules.py "$REF" "$OUT"
for d in ../etapes-1-2 ../etape-3 ../etape-4 ../etape-5; do
  cp "$d"/EVO-007-*.html "$OUT/"
  python "$d/modules.py" "$REF" "$OUT"
done
```

- 8 parcours autonomes réussis sur Chromium et Firefox, en clair et sombre, à 1024 × 600 et 1366 × 768. Création, modification, suppression, annulation, identités, conflits, clavier, ouverture et reprise, restauration en mémoire, preuves de règle et de montage.
- 2 contrôles modulaires réussis avec changement concurrent signalé ou silencieux, suppression de cible, refus du scénario, révocation, collision et destruction des vues.
- 8 parcours modulaires de non-régression réussis avec les bancs des étapes 1 à 5. Deux constructions identiques octet par octet.

## Périmètre et décisions à contre-valider

Le constructeur contrôle et réutilise [l’étape 5](../etape-5/README.md) de d0146236542358b18fde2e8f97678a6def99e0bf. Seule la sortie assembly-identity-admin-ui-v1.js change parmi les cinq modules. Les commandes driveRule.create, driveRule.update et driveRule.delete passent par la façade, avec session d’administration et révision capturée. Identifiants stables, vérification des droits par identity.administration avec référence du compte du domaine et contrôle de disponibilité de l’annuaire. Une révision différente entraîne l’abandon explicite du brouillon. Une session distante observe uniquement ses propres montages. Les autorisations finales restent à la charge de l’hôte et du moteur.

Le tableau affiche les règles, le panneau inférieur lit mappedDrives de la session choisie. Aucun montage n’est déclenché par la vue. L’interface bloque une même lettre pour le même bénéficiaire ou pour un chevauchement de bénéficiaires démontré par identity.groups. Deux bénéficiaires indépendants peuvent réutiliser une lettre. Une occupation locale ou USB visible sur un poste concerné est signalée sans imposer une interdiction globale au domaine. Les informations disponibles dépendent des sessions actives et des droits de la façade. Les montages en conflit sont signalés sans modifier les lecteurs existants.

Le banc utilise Identity Access et la trace de référence avec un transport simulé. Intégration_04 doit vérifier les droits et façades distantes réels, la persistance serveur, les exports individuel et collectif, les conflits de lettres et les anciens parcours sur l’hôte. Aucun changement de moteur, de collecte, de C², de branche d’intégration, de main ou du NAS.
