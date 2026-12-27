# R2.6.2 · Preuves des imbrications et des unités d’organisation

Candidat R2D3 pour C², dérivé de [R2.6.1](../r2-v1.6.1). Le constructeur vérifie la base puis remplace uniquement la trace pédagogique et le manifeste dans le paquet reconstruit. Les 238 autres ressources restent identiques, y compris Identity Access et la consultation des affectations des ordinateurs. Distribution officielle, droits, P2 et H1 inchangés.

## Contrat de collecte

Les lignes de `pedagogicalTrace.entries[].r2.rows` gardent les champs `type`, `ref`, `avant`, `apres` et la version de paquet 1. La comparaison porte sur les états du moteur. Une création a un côté avant nul, un retrait a un côté après nul. Une opération sans changement donne une liste vide. Un refus conserve son résultat sans preuve de mutation.

| Type | Référence | Valeurs sur chaque côté présent |
| --- | --- | --- |
| imbrication | groupId/memberId | groupId et groupKind du contenant, memberId et memberKind du groupe inclus |
| ou | identifiant de l’unité | name, parentId, nul à la racine |
| affectation_ou | identifiant de l’objet | kind parmi account, group, machine et ouId, nul à la racine |
| groupe | identifiant du groupe | ownerId, name, kind et ouId si renseigné |
| compte | identifiant du compte | ownerId, enabled, kind et ouId si renseigné à la création |
| membre | groupId/memberId | groupId, memberId, groupKind pour un membre compte |
| droit | folderId/principalId | folderId, principalId, level, inheritable, groupKind |

Les commandes group.addMember et group.removeMember décrivent les liens directs. Un groupe global peut entrer dans un groupe local de domaine. Les deux peuvent entrer dans un groupe local de machine. Les portées sont domain-global, domain-local et machine-local. Le moteur conserve la décision d’autorisation. Les droits NTFS observés sont ceux inscrits dans la liste de contrôle, sans déduction de droits effectifs.

La trace couvre group.create, group.rename, group.delete, ou.create, ou.rename, ou.move, ou.delete et ou.assignObject. Les affectations des ordinateurs portent sur les machines jointes. Les anciennes copies restent lisibles sans reconstitution des preuves absentes. Aucun identifiant de connexion textuel ni code fictif ajouté. Les noms de groupes et d’unités viennent du parc. Les limites restent de 96 lignes et 8 192 octets par paquet, 49 152 octets cumulés pour les preuves détaillées. Le marqueur limite signale une collecte incomplète.

## Recette locale

Depuis la racine du dépôt avec Python 3 et Node 24, dans un répertoire de sortie neuf.

```sh
D=adaptations/c2/r2-v1.6.2
(cd "$D" && sha256sum -c SHA256SUMS.txt)
python "$D/construire.py" --sortie candidat62
node "$D/recette.mjs" candidat62
```

SHA-256 de parc-3010.php reconstruit en LF : `992ccd9bd396856d808867adb88cfda74d0abf8b9dbdfd92eaf77f60163a7278`.

Le banc Node utilise le moteur CyberNet livré. Il vérifie les liens dans les deux sens temporels, les refus, les unités, les affectations, les ACL, la reprise et la saturation du budget.

Test complémentaire avec Playwright Python, Chromium et Firefox. Utiliser le parc initial local de R2-TEST-AD01, non publié, avec user-11, asset-10, asset-7, account-1 et group-1/2. CHROME_BIN permet de préciser un exécutable Chromium.

```sh
python "$D/hote.py" candidat62 /chemin/vers/base.json
```

L’hôte fonctionnel enregistre une unité, un groupe, deux imbrications et une affectation machine. Après destruction et recréation de l’hôte, le test compare la chronologie complète et relit l’affectation via R2.6.1. Le dépôt pédagogique est simulé en mémoire.

## Limites d’intégration

Aucun déploiement. R2.6.3 devra adapter les listes de champs, les références pseudonymisées et les contrôles de cohérence des exports C² individuel et collectif. Les preuves locales ne valent ni validation serveur ni note. La recette de bout en bout reste à faire après intégration.
