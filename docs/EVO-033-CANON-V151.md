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
