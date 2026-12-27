# EVO-007 · Lot 2 · Gestion de l’ordinateur RC1.1

Version candidate pour la validation graphique de Charles et la validation technique indépendante d’Intégration_04. Le lot 3 attend ces validations. Aucune installation.

[Télécharger le banc HTML hors ligne](EVO-007-Local-RC1.1.html?raw=1) · [Empreintes](SHA256SUMS.txt) · [Lot 1 RC1 validé](../lot1/README.md) · [Référence R2 v1.5](../../r2-v1.5/README.md)

## RC1.1 · Nouvelle validation demandée à Intégration_04

[RC1 examinée au commit b1f97b2f](https://github.com/chaoli22000bzh/R2D3/tree/b1f97b2fc5badcaa0fd7e2354caaa7ac6b1f4aa2/adaptations/c2/evo-007/lot2). Le fichier RC1 est conservé à titre historique. Utiliser uniquement le fichier RC1.1 pour la nouvelle validation.

### C1 · Retrait involontaire

Pendant une commande, la RC1 ignorait les notifications synchrones puis actualisait sa liste de référence en conservant un brouillon obsolète. La différence entre ces listes pouvait devenir un retrait. Sur la RC1, les deux injections ont produit une commande group.removeMember et le membre manquait encore après reprise.

La RC1.1 inscrit un identifiant dans la liste des retraits seulement après confirmation nominative. Le réajout annule cette intention. Après chaque commande, la console relit la révision du parc et les membres du groupe. Un conflit ou un changement inattendu ferme la fiche, arrête la série et signale l’abandon du reste du brouillon. Une commande réussie reste acquise. Un refus ordinaire laisse la fiche ouverte et conserve les opérations restantes.

| Injection pendant un renommage | Résultat requis et observé dans le banc |
| --- | --- |
| Ajout avant exécution, puis conflit de révision | Le renommage refusé est tracé. Une nouvelle validation conserve le membre. |
| Renommage réussi, puis ajout avant retour de la commande | La fiche périmée est fermée. Le renommage suivant conserve le membre. |

Dans les deux cas, vérifier la présence du membre avant et après reprise, la conservation de la trace et l’absence de toute commande group.removeMember. Le script correctifs.py accepte aussi l’ancien HTML suivi de --probe pour observer la régression.

### C2 · Décision attendue pour les objets protégés

Proposition pour la nouvelle console locale : transmettre à son point de montage une liste explicite protectedLocalObjects liée au scénario. Chaque référence comprend machineId, type (account ou group) et id. Dans le banc CyberNet uniquement, la référence fournie est asset-files / account / account-5. Les contrôles vérifient que le compte reste protégé après renommage externe et qu’un autre compte reprenant le nom Administrateur reste modifiable.

La consultation seule porte sur la fiche, la suppression, la gestion directe du rôle et les membres d’un groupe protégé. Elle ne modifie ni les droits du moteur ni les formulaires historiques. Sans référence déclarée par l’hôte, la console ne déduit aucune protection du nom, de la présence initiale ou du rôle. Intégration_04 doit arbitrer la source et la transmission de cette liste pour les TP réels avant généralisation.

### C3 · Refus de retrait

Le test ajoute un groupe du domaine, fait sortir la machine du domaine, puis tente le retrait en session administrateur local. Le message explique le refus de retrait. Le groupe reste membre et la trace conserve membership_scope_invalid.

### Limites de la recette

Ces injections utilisent le moteur et la collecte v1.5 avec le transport du banc local. Demande à Intégration_04 : rejouer les deux courses avec l’hôte fonctionnel réel, examiner la proposition C2 et rendre un verdict avant tout lot 3. R2.6.1, R2.6.2 et la recette NAS restent sous sa responsabilité.

## Essai de Charles

1. Télécharger le fichier puis l’ouvrir dans Firefox. La console indique la machine SRV-FICHIERS et la session CYBERNET\admin.
2. Ouvrir Groupes puis Atelier. Cliquer sur Ajouter, choisir le compte local SRV-FICHIERS\julie, puis valider. Ajouter ensuite CYBERNET\julie depuis l’emplacement du domaine. Les groupes globaux et de domaine local sont également proposés.
3. Cliquer sur Appliquer. Sélectionner une des deux Julie avec les flèches. Appuyer sur F5 puis sur Supprimer dans la fiche. Vérifier le nom complet de la cible. Confirmer, puis annuler la fiche. Les deux adhésions appliquées restent présentes.
4. Fermer la console avec la croix, puis cliquer sur Reprendre le dernier état. Vérifier Atelier. Pour tester les deux consoles, fermer de nouveau la fenêtre et créer un utilisateur dans Active Directory. Revenir dans Gestion de l’ordinateur et l’ajouter à Atelier.
5. Pour tester le refus de suppression, sélectionner un compte encore membre d’Atelier puis choisir Action > Supprimer. Le moteur conserve le compte et ses références.

Le bouton de thème, le journal et les deux consoles sont accessibles après fermeture de la fenêtre. La reprise utilise l’état sérialisé du moteur et de la trace en mémoire. Fermer l’onglet ou recharger la page réinitialise ce banc. Il n’écrit sur aucun serveur.

## Architecture

Le point de départ est le commit e761080bcef0ac4907674399201fc8885609d154. Le module candidat reprend le point d’entrée mountAssemblyIdentityAdmin. La console locale complète la console AD et les formulaires historiques. Elle est accessible depuis l’administration des identités d’un poste ou serveur en session, sans modifier les vues SMB, AD DS ou AGDLP spécialisées. Les rubriques grisées Stockage et Dossiers partagés restent hors de ce lot.

| Fichier | Responsabilité |
| --- | --- |
| local.js | Présentation issue de la V1.0.2, sélection par identifiant, brouillons, contrôles et commandes locales |
| construire.py | Vérification des empreintes v1.5 utilisées et du fichier ad.js du lot 1. Assemblage du module candidat et du banc dans un nouveau répertoire |
| recette.html et recette.js | Hôte et réseau simulés pour l’essai uniquement. Le scénario CyberNet est complété par un compte local julie et le groupe Atelier via les commandes natives avant le début de la trace |
| test.py | Essais ciblés des commandes, de la concurrence, des traces et de la reprise |
| liaison.py | Essai sur le fichier HTML livré, sans instrumentation, entre Active Directory et Gestion de l’ordinateur |

Les données viennent de asset.list et des requêtes identity.query pour la session, les habilitations, le domaine, les comptes, les groupes et les membres directs. La cible locale est identifiée par assetId et ownerId. Un changement de nom ou un homonyme ne change pas la cible. Les notifications sans changement de la projection conservent les champs, la position du curseur et les sélections. Une modification externe de cette projection abandonne prudemment le brouillon ouvert avec avertissement.

Les opérations passent par identity.command avec identifiant de commande, révision du parc et session active. Le moteur décide des autorisations, des contraintes et des références bloquant une suppression. Le menu Action conserve l’attribution et le retrait des rôles administratifs locaux. Chaque commande appliquée actualise la projection. Une reprise après refus partiel ne rejoue pas le renommage, la réinitialisation ou les appartenances déjà appliqués.

## Recette ciblée

Depuis la racine du dépôt avec Python 3.9 ou ultérieur. Les trois scripts de test utilisent Playwright avec Chromium et Firefox. CHROME_BIN permet d’indiquer un exécutable Chromium local.

```sh
python adaptations/c2/evo-007/lot2/construire.py sortie-locale
python adaptations/c2/evo-007/lot2/correctifs.py sortie-locale/EVO-007-Local-RC1.1.html
python adaptations/c2/evo-007/lot2/test.py sortie-locale/EVO-007-Local-RC1.1.html
python adaptations/c2/evo-007/lot2/liaison.py sortie-locale/EVO-007-Local-RC1.1.html
```

Le répertoire de sortie doit être neuf. Le fichier assembly-identity-admin-ui-v1.js produit est destiné à une future adaptation autorisée. Le générateur ne remplace aucun fichier de référence.

| Essai à 1366 × 768 hors ligne | Chromium | Firefox |
| --- | --- | --- |
| Correctifs C1 à C3 en clair et sombre | Réussi | Réussi |
| Console locale en clair | Réussi | Réussi |
| Console locale en sombre | Réussi | Réussi |
| Création AD, ajout local et reprise sur HTML livré en sombre | Réussi | Réussi |

Chaque parcours de console comprend 19 commandes tracées sur serveur membre, dont une modification concurrente injectée, puis 4 sur machine non membre. Les refus sont inclus. Les tests couvrent les doublons, le renommage, les états, la réinitialisation, les rôles, les références, les deux Julie, les deux portées de groupe du domaine, le clavier, F5, l’annulation, la perte de cible et de session, l’indisponibilité de l’annuaire et la reprise. La chronologie exportée par le banc est comparée avant et après restauration. Les sept empreintes du lot 1 ont été revérifiées.

## Réserves pour Intégration_04

- Sur machine non membre avec administrateur local et annuaire accessible, Identity Access accepte le compte du domaine et refuse le groupe du domaine avec membership_scope_invalid. Le sélecteur ne connaît pas la jonction réelle par les requêtes disponibles et laisse la décision au moteur. L’essai vérifie le refus puis une nouvelle tentative sans répétition des opérations déjà réussies.
- Les différences R2 v1.5 détaillent les comptes, les groupes locaux et leurs membres de type compte. Les imbrications de groupes restent journalisées sans le même détail. La réserve sur la collecte relève d’Intégration_04. Aucun changement de moteur ni de collecte.
- Le banc utilise Identity Access, la collecte v1.5 et le contrôle identity.administration repris de l’assemblage. Il simule le transport des commandes et le réseau. La sauvegarde serveur C², les exports pseudonymisés, les remises, l’isolation des copies et le cycle de vie dans le bureau réel restent à vérifier lors de l’intégration autorisée.
