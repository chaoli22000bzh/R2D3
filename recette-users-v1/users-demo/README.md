# Users V1 : banc autonome

Base V25 : c99815929d457bc576102054042af54754db1679. Contrat C2 U01 à U09.

## Exécution future (non lancée)

Depuis la racine du dépôt, servir les fichiers en HTTP (par exemple `python -m http.server 8000`), puis ouvrir http://localhost:8000/users-demo/. Pas de service externe ni authentification réelle. Le banc instancie le vrai registre et le vrai Identity Access Core embarqué, sur un scénario fictif adapté aux identifiants du registre. L'hôte de démonstration déclare les services et la joignabilité inconnus : aucune preuve de connectivité. La consultation des groupes et du NTFS appelle directement les requêtes du Core ; ce n'est pas une nouvelle représentation du graphe AGDLP.

Tests Node ciblés : `node --test tests/users-core-v1.test.mjs tests/users-adapters-v1.test.mjs`.
Recette navigateur sur autorisation : `node users-demo/recette-browser.mjs` (Playwright et Chromium déjà installés, serveur HTTP actif). Aucun workflow nouveau.

## Recette manuelle groupée

| Cas | Manipulation | Résultat attendu |
|---|---|---|
| U01 | Ajouter Camille Test sans téléphone, puis modifier son email | Identifiant stable ; nom/prénom obligatoires ; email invalide refusé |
| U02 | Créer un service, en rattacher deux, renommer, retirer après désaffectation | Liens conservés au renommage ; retrait d'un service utilisé refusé |
| U03 | Examiner une fiche | Aucun champ de localisation personnelle |
| U04 | Affecter PC01 à deux personnes ; retirer un lien ; laisser un serveur sans personne | Partage possible ; autre lien conservé ; pas de propriétaire principal |
| U05 | Affecter les comptes Administrateur de PC01 et PC02, rechercher Administrateur, consulter AGDLP | Références distinctes ; résultat du Core ; aucune écriture externe |
| U06 | Désactiver puis réactiver Julie | Fiche et liens conservés ; comptes inchangés ; pas de suppression |
| U07 | Rechercher Julie, Martin, julie ; changer le filtre ; utiliser au clavier, en clair et sombre, 390 px | Résultats corrects ; pas de débordement horizontal ; commandes accessibles |
| U08 | Examiner les menus et fichiers | Aucun ticket ni interface D3 |
| U09 | Exporter, modifier, restaurer, réinitialiser ; essayer un JSON invalide | Restauration fidèle et atomique ; population initiale rétablie ; autres TP indépendants |
| Référence absente | Restaurer un JSON contenant une référence de parc ou compte non disponible | Identifiant conservé, marqué indisponible, retrait explicite possible |

## Raccordement futur, réservé à V25

- `createUsers({initialState,savedState,adapters})` : une instance par TP. `exportState()` renvoie un objet JSON indépendant ; `restore(undefined)` initialise une population vide pour une ancienne sauvegarde ; `reset()` restaure la population initiale fournie. L'hôte doit restaurer parc et comptes avant Users, conserver la population initiale du scénario séparément et intégrer le bloc versionné à l'enveloppe TP. Aucune modification de l'enveloppe ici.
- `createUsersAdapters({registry,assembly,identity,accountSources,openAgdlp})` : registre `listAssets()` ou assemblage `asset.list`, comptes `account.list` directs ou via `identity.query`. Les sources supplémentaires renvoient uniquement engine/context/id/login/label ; aucun secret. Elles ne sont pas implémentées pour VPN ou messagerie tant que les identifiants stables ne sont pas confirmés.
- Logiciels : référencer un identifiant du parc si un objet logiciel existe ; ne pas créer un inventaire concurrent. Un éventuel espace d'identifiants commun matériel/logiciel doit être garanti par le registre.
- `usersForAsset(id)` renvoie les fiches liées, actives et inactives. Pour les fiches du parc, V25 peut appeler cette lecture et `updateUser` en préservant les autres relations. D3 reste hors périmètre.
- `openAgdlp(ref)` délègue à l'hôte ; l'intégration réelle doit ouvrir l'interface existante avec son contexte et ses contrôles de session. Le banc montre seulement les groupes applicables au poste de référence et les niveaux NTFS fournis par le Core ; il ne valide pas les permissions SMB ni une session réelle.
- `mountUsers({root,engine})` retourne refresh/destroy. Charger users-ui-v1.css, monter dans une zone dédiée. Les références disparues restent dans la sauvegarde et dans les cases sélectionnées ; aucun nettoyage automatique. Le retrait d'un service utilisé est refusé pour préserver les liens.
- Aucune modification du registre, de l'assemblage, de l'Identity Access Core, de C2-Lab, des workflows ou de D3.

Statut : code et scénarios préparés, non recettés.
