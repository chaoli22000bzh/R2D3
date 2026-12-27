# EVO-007 V1.1 · Étape 4 · Gestionnaire de serveur RC1

Version soumise à Charles pour validation graphique avant contre-validation technique par Intégration_04. L’étape 5 reste suspendue.

## Recette graphique

Télécharger le [banc autonome](EVO-007-V1.1-Etape-4.html) avec « Download raw file ». L’ouvrir hors connexion dans Firefox ou Chromium. Le bandeau R2D3 du banc permet de changer de serveur et de thème. Dans le module candidat, le serveur reste celui ouvert par l’administration.

1. Sur SRV-FICHIERS, sélectionner Services de domaine AD DS. « Administrer le domaine » mène aux consoles via les identités du serveur membre. Vérifier la session et ouvrir Active Directory. Revenir aux rôles. AD DS reste non installé et la sélection est conservée.
2. « Installer » mène au parcours de création du domaine ou d’ajout du contrôleur selon la configuration. Aucune installation d’AD DS au simple affichage.
3. Vérifier le service de fichiers SMB, les consoles NTFS et SMB, le bureau existant et les raccourcis du menu. Les lecteurs et la délégation restent les interfaces existantes.
4. Installer DHCP dans le banc, revenir au tableau, démarrer et arrêter le service. Annuler la désinstallation puis la confirmer.
5. Sur DC01, redémarrer DNS. Pendant trois secondes le banc indique la transition et retire les commandes de cycle de vie. Vérifier le retour à l’état en service. Comparer les thèmes et utiliser les flèches, Début, Fin, Entrée et F5 dans la liste.

## Périmètre du candidat

Le constructeur reconstruit les [étapes 1 à 3](../etape-3/README.md) du commit 9aefe4f220224d74a26465fd0c87013cd31886d3 avec le [paquet R2.6.7 RC1](https://github.com/chaoli22000bzh/R2D3/tree/50285e1be72327b113a6d55d4d17decea00452b0/adaptations/c2/r2-v1.6.7). Les quatre modules précédents sont identiques octet par octet. Le seul nouveau module candidat est assembly-app-service-admin-v27.js. Aucun changement de manifeste ou de branche d’intégration.

- Les huit rôles viennent de serverRoles, sans catalogue parallèle. « Installé » signale la configuration du rôle. L’état de fonctionnement est affiché quand il est fourni. Le tableau distingue le rôle absent du service arrêté.
- Le serveur et les droits proviennent de l’hôte. Le raccourci Bureau Windows réutilise l’onglet natif uniquement lorsqu’il existe. La sélection du tableau est indépendante du rôle ouvert.
- Les commandes DNS et DHCP passent par network.hosted et les éditeurs d’origine. Web, identités, AD DS, SMB, courrier et Cloud conservent leurs formulaires et bank.configureServices. Le droit et la révision sont revérifiés après confirmation. Les consoles conservent leurs sessions et protections de scénario.
- Le banc HTML est isolé. Le transport, les habilitations du banc et le cycle DNS/DHCP sont simulés. Le banc refuse les écritures de configuration des autres formulaires. Seul l’hôte réel pourra valider leur exécution, les autorisations effectives, les transitions, la persistance et les traces. Aucun essai NAS.

## Reconstruction et tests

Depuis ce dossier, définir REF sur parc-3010.php produit selon le dossier de référence et OUT sur un dossier inexistant. Python 3.10+, Playwright Python, Chromium et Firefox. CHROME_BIN est facultatif.

```sh
sha256sum -c SHA256SUMS.txt
python construire.py "$REF" "$OUT"
H=EVO-007-V1.1-Etape-4.html
cmp "$H" "$OUT/$H"
python test.py "$OUT/$H"
python modules.py "$REF" "$OUT"
```

Le test autonome couvre Chromium et Firefox en clair et sombre à 1024 × 600 et 1366 × 768. Le test modulaire charge les dépendances ES en mémoire et injecte des changements de révision et une révocation pendant une confirmation. Vérifier spécialement sur l’hôte fonctionnel les droits délégués, le changement de serveur, les anciens parcours des huit rôles et les accès aux consoles. R1, R2 et le dimensionnement des panneaux restent à la charge d’Intégration_04.
