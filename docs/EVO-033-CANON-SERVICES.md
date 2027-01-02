# EVO-033 • Services du scanner V1.0.1

Base RC5 54fb4848. Le nouvel accès Services remplace Caractéristiques pour les multifonctions reconnus par winprint.canonState. La fenêtre s'ouvre toujours sur le panneau tactile. Services ouvre directement le scanner. Les flèches, Début et Fin naviguent dans le groupe de quatre onglets.

Le module src/scanner-services.js compose les vues impression, services et journal avec les composants existants mountPrinterAdmin, mountDeviceJournal et mountIdentityLogin. Le composant multifonction historique et ses empreintes G5 restent inchangés. La fiche utilise les cinq champs du registre et conserve la validation des contraintes liées aux originaux.

## Périmètre

- L'administration du parc possède les sous-onglets. Le panneau Canon conserve les acquisitions et l'interface distante conserve son carnet. La fenêtre Matériel reste indépendante.
- Scanner intégré affiche le composant du registre. La fiche du bandeau propose les accessoires du profil si disponible et conserve les cinq champs génériques pour les autres modèles. La modification dépend de la permission component.update sur l'actif et passe par le coordinateur. Sans fournisseur de droits, la fiche est en lecture seule. La capacité nulle et l'absence de valeur restent distinctes. Aucun accessoire n'est déduit du modèle.
- SMB reprend les chemins UNC du client existant, limités à un serveur et un partage. Le choix du serveur dépend des destinations configurées. La suppression nécessite confirmation.
- SMTP reprend les six paramètres existants. Les noms DNS ASCII et IPv4 décimales sont contrôlés à la saisie et à la soumission. Le contrôle syntaxique ne garantit ni la résolution ni la disponibilité. Une configuration ancienne peut toujours être chargée. Une saisie vide conserve le secret existant sans le remettre dans le HTML. Le formulaire refuse d'écraser une modification simultanée des champs publics.
- Cloud utilise le connecteur HTTPS simulé du parc. L'adresse initiale vient du profil Canon si disponible. La session appartient au client partagé. L'URL saisie pour une connexion ne reconfigure pas le fournisseur du parc. Les comptes et licences uniFLOW réels ne sont pas simulés.
- Les brouillons restent dans les contrôles de la fenêtre pendant le changement d'onglet. Seules les configurations validées utilisent la persistance native. Les secrets de configuration restent soumis au format de sauvegarde existant. Ne pas diffuser les sauvegardes comme traces pédagogiques.
- Les actions scan.smb.*, scan.smtp.* et cloud.* utilisent le filtrage existant des preuves. Aucun nouveau champ detail033 V2, aucune migration, aucune adaptation du projecteur ou fixture supplémentaire nécessaire.

## Recette reproductible

Dans un checkout complet avec Node et Playwright, fournir un export autonome en lecture seule et l'identifiant du multifonction. Le test utilise deux acteurs et impose un refus de modification au second par le contrôle d'accès de l'hôte. Les essais ne réécrivent pas l'export.

```sh
npm test
node --test tests/canon*.test.mjs tests/originals*.test.mjs tests/brother-r21.test.mjs tests/controlcenter4*.test.mjs tests/windows-*.test.mjs
SHOTS=/tmp node tests/canon-services-browser.mjs "$PARC" "$SCANNER"
node tests/canon-v151-park.mjs "$PARC" "$SCANNER"
node scripts/prevalidate-g5-v30.mjs
```

S1 couvre les noms simples et complets, IPv4, caractères interdits, bornes et soumission forcée. S2 couvre l'accès depuis le bandeau, la fermeture sans modification, la mise à jour et la lecture seule après réimport. Vérifier également l'absence de défilement dans la fenêtre à 1366 × 768 et les erreurs console. Le test navigateur monte la fenêtre réelle avec un hôte fonctionnel de recette, hors portail C².

## Références de la maquette validée
1. [Canon Europe, imageRUNNER ADVANCE DX C3800 Series, Scan Specifications et Send Specifications](https://www.canon-europe.com/business/products/office-printers/multifunction/colour/imagerunner-advance-dx-c3800-series/specifications/)
2. [Canon C3826i, 85H8-04J, configuration du client SMB](https://oip.manual.canon/USRMA-6101-zz-CS-3800-frFR/contents/devu-setup-nw-pref_fit-smb.html)
3. [Canon C3826i, enregistrement des destinataires dans le carnet, section serveur de fichiers](https://oip.manual.canon/USRMA-6101-zz-CS-3800-frFR/contents/devu-basicope-reg_desti-adrs.html)
4. [Canon C3826i, 85H8-051, communication par e-mail et authentification SMTP](https://oip.manual.canon/USRMA-6101-zz-CS-3800-frFR/contents/devu-setup-mail_ifax.html)
5. [Canon C3826i, 85H8-0AE, écran des fonctions de base de numérisation](https://oip.manual.canon/USRMA-6101-zz-CS-3800-frFR/contents/devu-scan-bscrn.html)
6. [Canon C3826i, lancement de l’interface utilisateur distante](https://oip.manual.canon/USRMA-6101-zz-CS-3800-frFR/contents/devu-mcn_mng-rui-strt.html)
7. [Canon C3826i, 85H8-0J2, enregistrement des destinations via l’interface distante](https://oip.manual.canon/USRMA-6101-zz-CS-3800-frFR/contents/devu-mcn_mng-rui-reg_desti.html)
8. [uniFLOW Online, évolutions des flux de numérisation et destinations Cloud](https://www.uniflowonline.com/en/news/index.html)

## S3 et S4 • Habilitations et chargeur

Le site racine utilise essai-2912/general-app-v28.js via son importmap. Les deux lanceurs généraux transmettent bank.permits à l’administration et aux composants. Diagnostic applique en plus les restrictions de cible et de commande. Les deux bancs de convergence et de profils transmettent leur propre politique. Sans politique fournie, Services refuse les écritures. Chaque demande reste soumise au coordinateur, indépendamment de l’état visuel des boutons. Les commandes SMB, SMTP et de connexion conservent leurs habilitations propres. Le lanceur embarqué dans C² relève de sa recette indépendante.

Le profil partagé src/scanner-feeders.js cible le Canon imageRUNNER ADVANCE DX C3826i. Les deux accès proposent le DADF-BA1 (100), le Single Pass DADF-C1 (200) et la vitre seule. Voir les [caractéristiques Canon, alimentation des originaux](https://www.canon-europe.com/business/products/office-printers/multifunction/colour/imagerunner-advance-dx-c3800-series/specifications/). Le choix configure les capacités physiques, sans ajouter de référence commerciale au schéma existant. Après réouverture, seule la capacité enregistrée est attestée. Conserver laisse intactes les valeurs anciennes, absentes ou atypiques. Les validations des originaux présents restent celles du registre. Les autres équipements gardent le formulaire générique.

Recette complémentaire depuis le véritable index du site, servi localement avec Playwright Python et ses deux navigateurs. Indiquer un acteur N1 autorisé et un scanner Canon à 100 feuilles dont le chargeur accepte le changement. Les variables SHOTS et CHROMIUM_PATH sont facultatives.

```sh
ACTOR='<nom N1>' SCANNER='<id>' python tests/canon-services-site.py <parc1.json> <parc2.json>
```

Le parcours ouvre Composants puis la fiche, passe à 200 et revient à 100 depuis Composants. Le test canon-services-browser.mjs complète ce parcours par un refus imposé sur l’hôte fonctionnel, des tentatives directes d’écriture et une reprise.
