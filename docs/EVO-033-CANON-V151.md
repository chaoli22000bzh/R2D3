# EVO-033 • Canon V1.5.1-R11

Branche de recette issue de 54db67dc. La référence visuelle est la maquette autonome approuvée par Charles. Le code utilise les équipements, comptes, documents et services du parc actif. Aucun identifiant de TP ne déclenche un comportement.

## Accès et données

- Sélectionner le multifonction et utiliser Matériel dans la barre de fenêtre. La fenêtre mobile et redimensionnable reste ouverte pendant les opérations sur le panneau. Le gestionnaire peut aussi appeler `openHardware(id)` après `selectAsset(id)`. Les écrans étroits autorisent le recouvrement et le défilement.
- La table réutilise `mountPaper`. Sélectionner une feuille par sa vignette, une pile par le nom de la zone. Le déplacement par glisser-déposer et les commandes de positionnement utilisent le même état et la révision du moteur. Retourner une pile inverse aussi son ordre. Le capot masque la vitre. Les deux cassettes restent indépendantes.
- La lecture des vignettes peut demander `thumbnails:true` à la requête winprint.originals. Le contenu provient du catalogue du parc. Il ne transite pas dans les preuves.
- Le carnet du panneau réunit les destinataires initiaux, les adresses enregistrées depuis l’interface distante et les chemins SMB. Le champ facultatif extraContacts appartient à l’état du périphérique. Les anciennes copies sans ce champ restent lisibles. Un doublon sans distinction de casse est refusé.
- Réglages/Enregistrement, Préférences, Réseau, Réglages TCP/IP, Réglages IPv4, Réglages adresse IP. Le masque doit être contigu. Le parseur reconnaît les 33 préfixes. La configuration des équipements suit le registre existant (/1 à /30). Interfaces réseau lit ce même registre. Le mode DHCP ne fabrique pas un bail.
- Le retrait logique se fait au panneau puis le retrait physique dans Matériel. Une insertion après débranchement invalide le dialogue précédent, y compris entre les deux confirmations. Le montage est synchrone dans le moteur. Il n’existe pas de seconde minuterie de détection dans la vue.

## File et preuves

Suivi statut/Annulation affiche les travaux du spouleur matériel. L’impression avec priorité place le travail avant les autres travaux prêts. Interrompre et imprimer remet le travail courant en tête des travaux en attente. Un travail déjà prioritaire par interruption ne peut pas être interrompu une seconde fois. Annuler termine le travail sans sortie papier. Le PIN reste obligatoire. La progression se pilote depuis Exploitation. Les tâches Windows déjà terminées ne sont pas remises artificiellement en attente.

Le moteur enregistre print.priority, print.interrupt et print.cancel dans la trace d’assemblage. Le détail natif r2.detail295 comprend jobId, before et after avec status, rank (clé de tri interne) et running. Le contrat detail033 V2 des acquisitions et transmissions reste inchangé, y compris acquisitions, référence terminale et pagination de R6. La notation des priorités et sa projection dans C² doivent être convenues avec Intégration. Aucune modification du projecteur, de P2/H1 ou du parc de référence.

## Recette reproductible

Avec Node 22 et Playwright installé, exécuter à la racine du dépôt.

~~~sh
npm test
node --test tests/canon-v151.test.mjs
node tests/originals-browser.mjs
node tests/originals-o4-browser.mjs
node tests/canon-browser.mjs
node scripts/prevalidate-g5-v30.mjs
~~~

Recette externe en lecture seule. La variable PARC désigne le fichier autonome V07, SCANNER l’identifiant du multifonction de la mission 3. Aucun JSON du lycée n’est livré avec la branche.

~~~sh
node tests/canon-v14-park.mjs "$PARC"
node tests/canon-v151-park.mjs "$PARC" "$SCANNER"
node tests/canon-v151-park-browser.mjs "$PARC" "$SCANNER"
~~~

Le dernier test utilise le vrai lecteur Outlook simulé et les composants du parc montés hors hôte C². Il ouvre quatre messages distincts et vérifie les faces et leur ordre. Le test Node contrôle aussi l’export autonome après retournement puis après transmission. Les contrôles dans le TP embarqué avec bandeau, les exports C² des nouvelles copies et les droits en séance restent à contre-valider. La chronologie est alimentée par les travaux enregistrés. Les pictogrammes sont redessinés et les fonctions indisponibles restent grisées. La simulation ne prétend pas reproduire chaque écran du micrologiciel.

## Correctifs R12 à R15

La file et le journal ont des lignes à deux colonnes. Le nom peut occuper plusieurs lignes sans empiéter sur le résultat. Selon le [guide Canon 85H8-09R](https://oip.manual.canon/USRMA-6101-zz-CS-3800-frFR/contents/devu-prt-pc-check_status_log.html), une annulation comme un échec produit NG. Détails affiche le motif. Les statuts internes annule et erreur restent distincts.

Dans la fenêtre Matériel, le numéro et le format se placent sous chaque vignette. Le chargeur et la table conservent le défilement horizontal des grandes piles. Le test vérifie les quatre premières feuilles puis la sélection et le retournement de la douzième sur une pile plus grande.

### Preuve de priorité

Pour print.priority réussi, r2.detail295.before et after ajoutent position, entier à partir de 1. La position suit la clé rank parmi les travaux en attente libérés. Le travail en cours et les travaux bloqués par PIN ne comptent pas. Une augmentation de rank ne prouve aucun déplacement. Pour reconnaître un passage effectif en tête, contrôler le succès, le travail et son auteur, before.position > 1, after.position = 1 et l’identité de running avant et après. Une position absente dans une ancienne preuve ne permet pas de déduire le déplacement. Une priorité refusée conserve la demande et le résultat refusee sans position inventée. Les actions print.cancel et print.interrupt gardent leur structure antérieure.

### Données de contre-validation

Les fichiers initial.json, final.json et trace.json dans tests/fixtures/canon-r15 proviennent du même parcours autonome fictif. La trace est intégrale et identique à final.pedagogicalTrace. Les champs d’authentification des deux états contiennent des substituts de recette. Les deux états ont été réimportés.

| Séquence | Action attendue |
|---|---|
| 88 | job-3 reste premier, malgré le changement de clé interne |
| 89 | job-5 passe de 3 à 1 |
| 90 et 91 | Refus sur job-1 en cours puis job-2 verrouillé |
| 92 | Après reprise, job-5 reste premier |
| 93 et 94 | Libération de job-2 puis passage de 4 à 1 |
| 95 | Annulation de job-4 |
| 96 | Interruption par job-3, distincte des priorités simples |

La commande `node tests/canon-r15-export.mjs` régénère les trois fichiers. Les dates d’exécution changent. La commande `CAPTURES=/tmp/recette-canon node tests/canon-r15-browser.mjs` enregistre les captures de la file, du journal, des détails et du matériel sous Chromium et Firefox, en clair et sombre, à 1366 × 768 et 1920 × 1080.
