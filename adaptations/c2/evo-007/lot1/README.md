# EVO-007 · Lot 1 · Active Directory RC1

Version de développement à soumettre à Charles puis à Intégration_04. Aucun déploiement. La validation de la [conception V1.1](https://github.com/chaoli22000bzh/R2D3/blob/be8edaa67f18b58257b806563bc2d510be4d5358/docs/EVO-007/Transmission/README.md) reste distincte de la validation fonctionnelle.

## Essai de Charles

Ouvrir [EVO-007-AD-RC1.html](EVO-007-AD-RC1.html?raw=1) après téléchargement, sans connexion réseau. Le banc utilise CyberNet et une session du domaine ouverte sur SRV-FICHIERS. Les données sont fictives.

1. Créer un utilisateur avec un identifiant et un nom complet. Appuyer sur F5 pendant la saisie.
2. Ouvrir GG_Comptabilite, puis Membres. Ajouter le compte. Vérifier la liste et cliquer sur Appliquer puis OK.
3. Rouvrir le groupe. Sélectionner le compte avec les flèches. Vérifier son nom dans la confirmation de retrait. Confirmer puis annuler la fiche. Le compte doit rester membre.
4. Fermer la console avec la croix, puis cliquer sur « Reprendre le dernier état ». Vérifier le groupe et le journal technique. Le bouton de thème est également accessible après fermeture de la console.
5. Tester une unité d’organisation et la commande Action > Déplacer. Essayer un identifiant déjà utilisé. Le refus reste lisible près du champ.

Le banc conserve uniquement un instantané en mémoire pour la reprise dans le même onglet. Fermer ou recharger la page termine l’essai. Ne rien installer sur le NAS.

## Raccordement du candidat

Point de départ R2D3 `8eac8b6aa6f1f0e59a0386540984cf957548caad`, [référence v1.5](../../r2-v1.5/README.md). Les empreintes des dépendances utilisées sont contrôlées dans ressources.txt. Le PHP de référence reste inchangé. Sa reconstruction complète ne fait pas partie de cette recette.

| Fichier | Responsabilité |
|---|---|
| ad.js | Console, navigation au clavier, formulaires, appartenance directe, validation des brouillons et contrôle de session |
| construire.py | Produit un module candidat isolé à partir de la version adaptée de assembly-identity-admin-ui-v1.js, puis le banc HTML |
| recette.html et recette.js | Hôte local pour le test, absent du module candidat |
| test.py | Recette Playwright ciblée, hors ligne, 1366 × 768 |

Le candidat garde le point d’entrée mountAssemblyIdentityAdmin appelé depuis general-app-v28.js et assembly-desktop-ui-v1.js. Il conserve les formulaires historiques et ajoute le bouton de la console. L’ouverture SMB et le parcours individuel AGDLP restent inchangés. La console isole son style dans un arbre DOM encapsulé et suit data-ctp-theme.

Les lectures passent par identity.query, notamment domain.status, session.list, identity.administration, account.list, group.list, group.members et ou.list. L’arborescence suit les identifiants réels. Le sélecteur filtre par domaine et portée. La console utilise identity.command avec la session active, un identifiant par commande et la révision du parc. Les opérations du domaine, les rôles, les comptes, les groupes et les unités utilisent le moteur existant. Les modifications d’appartenance sont envoyées une par une. En cas de refus partiel, les opérations réussies restent appliquées et seules celles qui manquent restent à effectuer. Le contrôle de concurrence abandonne prudemment le brouillon lors d’une modification externe de l’annuaire affiché. Une simple notification sans modification ne remplace pas le champ actif.

Dans R2D3, functional-host-v26.js reste responsable du passage dans pedagogical-trace-v29.js et du cycle de vie du parc. Aucun accès direct aux fichiers de sauvegarde. Aucun changement de P2/H1 ou des dépôts C² et Atelier-TP.

## Reproduction depuis la racine de la branche

Utiliser Python 3.9 ou supérieur, un répertoire de sortie neuf et, uniquement pour les tests, Playwright avec Firefox et Chromium.

```sh
python adaptations/c2/evo-007/lot1/construire.py sortie-ad
python adaptations/c2/evo-007/lot1/test.py sortie-ad/EVO-007-AD-RC1.html
```

Le fichier JS produit est un candidat pour la ressource 30.1.0/src/assembly-identity-admin-ui-v1.js. Le script ne remplace aucune ressource. Le banc embarque le moteur Identity Access et la collecte pédagogique v1.5. Il simule les services réseau et le transport des commandes de l’assemblage. Il reprend le contrôle identity.administration de assembly-v1.js. Il ne reproduit ni la séance C² ni le serveur.

## Réserves pour Intégration_04

- Les requêtes disponibles permettent de lister les machines reconnues et de les affecter à une unité. Elles n’exposent pas la liste des appartenances machine avec leur unité actuelle. La console propose ces opérations dans Action > Ordinateurs du domaine, sans inventer d’emplacement. Arbitrer ultérieurement une projection en lecture seule de machineId, joined et ouId. Aucun changement du moteur.
- Le retour d’un poste sorti du domaine exige aussi des droits administratifs sur la machine. Le scénario de test PC02 confirme le refus pour un administrateur du domaine sans cette attribution locale.
- La collecte v1.5 détaille les comptes, les groupes globaux et les adhésions de comptes à ces groupes. Les groupes de domaine local, les imbrications et les unités ne bénéficient pas de ce même détail dans les différences R2. Le journal des commandes reste distinct. Toute extension des preuves relève du coordinateur.
- Restent à vérifier dans une intégration autorisée le bureau réel, les règles de séance et d’accès, la sauvegarde et la reprise serveur, la remise, l’isolation et les exports pédagogiques. Aucun essai NAS. Le lot 2 attend la validation du lot 1.

## Résultats locaux RC1

Firefox et Chromium, clair et sombre, 1366 × 768, hors ligne. Les quatre parcours ont réussi avec 22 commandes tracées chacun, refus compris. Les contrôles portent sur le focus et la position du curseur, les doublons, les groupes et leurs portées, la confirmation nominative, l’annulation, l’absence de double exécution, les rôles, le déplacement en unité, le verrouillage, la réinitialisation fictive, la concurrence, les indisponibilités et les refus. La reprise par sérialisation puis restauration du moteur et de la trace conserve les appartenances et la chronologie. La fermeture de session invalide la vue. Aucune requête HTTP du banc.
