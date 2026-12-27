# EVO-007 V1.1 · Étape 5 · Tests SMB RC1

Version pour validation graphique de Charles. Contre-validation technique par Intégration_04 ensuite. Étape 6 suspendue.

## Parcours graphique

Télécharger le [HTML autonome](EVO-007-V1.1-Etape-5.html) avec « Download raw file ». L’ouvrir hors connexion. Le bandeau du banc permet de changer de scénario et de thème.

1. Ouvrir « Tester un partage… ». La présence d’un seul partage permet de présenter son chemin. Aucune session cliente n’est choisie automatiquement. Tester les flèches, Tab et F5.
2. Choisir Julie sur PC01 puis tester la lecture et l’écriture. Vérifier la liste des éléments accessibles et le message de refus SMB directement sous les boutons.
3. Choisir Paul sur PC02. Vérifier l’effacement du résultat précédent, puis le refus NTFS en écriture. L’administrateur du domaine sur PC01 permet de tester une écriture autorisée sans création de fichier.
4. Appuyer deux fois sur Échap. Choisir « Deux sessions de Julie ». Les numéros attribués pour la durée de la vue distinguent les sessions, même sur un seul poste. Les identifiants du moteur restent les seules références pour les tests.
5. En prise en main distante, vérifier l’explication en français et l’absence du sélecteur et des commandes de test.

## Périmètre du candidat

Le constructeur vérifie et réutilise [l’étape 4](../etape-4/README.md) au commit fd85c43e7af66f519efb9846ac69f3ca321eb1cf et les sources [R2.6.7 RC1](https://github.com/chaoli22000bzh/R2D3/tree/50285e1be72327b113a6d55d4d17decea00452b0/adaptations/c2/r2-v1.6.7). Les sorties session, desktop et gestionnaire restent identiques. Les modules admin et explorer embarquent la même console NTFS. Seule l’administration locale habilitée expose le test. Aucune modification du moteur ou de la collecte.

Les chemins d’accès par le sélecteur existant et par le tableau utilisent une même sélection. Chaque ligne associe session, machine et compte. Une session passée par paramètre ne vaut pas choix explicite. Une cible perdue invalide les commandes sans basculement automatique. Les filtres vérifient le type ordinateur, le poste en service, le compte du domaine actif et non verrouillé, la session d’administration et son habilitation. La sélection et le partage sont revérifiés avant le geste. Les autres dialogues gardent leur protection contre les conflits.

Le bloc de preuve R2.6.6 est repris depuis le code de référence. Un clic appelle access.evaluateSmb via traceOperation. La lecture autorisée conserve smb.folderBrowse dans la même opération. Les codes techniques restent dans la trace. L’affichage ne détaille ni niveaux calculés ni corrections à effectuer.

## Reproduction locale

Python 3.10+, Playwright Python avec Chromium et Firefox. Depuis ce dossier, définir REF sur parc-3010.php de la référence et OUT sur un dossier inexistant. CHROME_BIN est facultatif.

```sh
sha256sum -c SHA256SUMS.txt
python construire.py "$REF" "$OUT"
H=EVO-007-V1.1-Etape-5.html
cmp "$H" "$OUT/$H"
python test.py "$OUT/$H"
python modules.py "$REF" "$OUT"
```

- 8 parcours autonomes réussis en clair et sombre à 1024 × 600 et 1366 × 768 sur Chromium et Firefox. Contrôles de la preuve, des refus, de la lecture, de la simulation d’écriture, du clavier, des doublons et de la vue distante.
- 2 parcours modulaires réussis avec fermeture notifiée et silencieuse, verrouillage du compte, extinction du client ou du serveur et destruction des vues.
- 6 contrôles complémentaires réussis avec les trois scripts modules.py des étapes antérieures. Pour les reproduire, copier dans un dossier temporaire les cinq JS générés et les HTML des étapes 1–2, 3 et 4. Passer REF et ce dossier à chaque script.
- Deux reconstructions identiques octet par octet. Le scénario du banc utilise Identity Access et la trace de référence avec un transport et des services simulés. Aucun accès NAS.

## Contre-validation attendue

Sur l’hôte fonctionnel, contrôler les restrictions par façade, les changements de droits, les partages multiples, la révocation en cours de test et les preuves R2 y compris les refus. Adapter le parcours de recette à la nouvelle présentation. Le partage se choisit par [data-share], la ligne du tableau désigne la session, les commandes sont [data-read] et [data-write]. Le résultat est dans [data-result]. Vérifier que les simples rafraîchissements restent silencieux. Le raccordement et les réserves antérieures restent à la charge d’Intégration_04.
