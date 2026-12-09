# Banc autonome des accès distants V27

Ce banc repose exclusivement sur createAssembly, le registre R2D3, la distribution Identity Access CyberNet épinglée et le bureau natif mountAssemblyDesktop. Il ne contient aucun autre simulateur Windows ni moteur réseau. TeamViewer V1 est distribué localement et inchangé.

PC02 est l'origine réseau ; PC01 est ouvert dans la session native de Julie (compte account-2), par TeamViewer après accord ou sur place sans nouvelle authentification. SRV-FICHIERS possède un groupe local Identity Access Utilisateurs du Bureau à distance. Le compte de recette technicien est un compte du domaine créé dans la définition Identity du banc, non administrateur ; le compte local existant Administrateur du serveur y est également inscrit. Les codes fictifs sont accessibles dans le volet de recette, jamais transmis par Julie pour le serveur.

L'auteur définit les cibles, les interfaces source/destination, les modes, les références de session et de groupes RDS, les codes TeamViewer et la politique can(action). L'API du contrôleur est dans src/assembly-remote-access-v1.js ; le montage d'une cible est dans src/assembly-remote-access-ui-v1.js. Plusieurs montages peuvent partager le même contrôleur et assemblage sur des cibles distinctes.

Les états de connexion sont transitoires. Une fermeture ou révocation n'est pas une suspension. Une coupure suspend TeamViewer ; le retour de la connectivité reprend la même session utilisateur si toujours valide. RDS exige une nouvelle authentification après une coupure, sans élévation de droits. La fermeture d'accès RDS ne ferme pas la session native Windows ; une nouvelle authentification ouvre une nouvelle session selon le moteur actuel. Les profils et modifications réellement appliquées demeurent dans l'assemblage. Le checkpoint utilise uniquement l'enveloppe r2d3-assembly-state existante ; autorisations, tentatives et secrets saisis ne sont pas sauvegardés. Après restauration, les accès doivent être ouverts à nouveau. L'alimentation est booléenne, indépendante du statut d'inventaire ; les anciens états sans poweredOn sont implicitement allumés.

Tests préparés, non exécutés :
- tests/assembly-remote-access-v1.test.mjs (npm test inclut ce fichier).
- tests/browser-remote-access-v27.mjs (REMOTE_ACCESS_URL désigne le banc servi par HTTP ; ne pas lancer avant autorisation).
- La recette de convergence native existante devra être relancée sur la future base autorisée.

Ce banc est livré sur la branche de développement uniquement. Pas de publication Pages, de CI, de PR ou de fusion.
