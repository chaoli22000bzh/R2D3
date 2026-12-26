# EVO-007 | Lot 2 | Gestion de l’ordinateur V1.0.2

**Validation technique en attente.** Le coordinateur a refusé la V1.0.1 sur T2, T4 et T5. Le lot 3 reste suspendu jusqu’à sa validation explicite.

[Maquette HTML autonome](R2D3-Gestion-Ordinateur-V1.0.2.html) · [Dossier de revue PDF](EVO-007-Lot2-Revue-V1.0.2.pdf) · [Version précédente](../LOCAL-V1.0.1/README.md)

## Consigne pour Intégration_04

Examiner T2, T4 et T5 en lecture seule. Donner un verdict motivé pour chaque point et signaler toute régression de T3. Le graphisme de référence reste celui de la V1.0.1. Le lot 3 attend votre décision.

## T2  |  Création et propriétés

Vérifier le renommage, le nom complet, les états du compte et la réinitialisation fictive. Les descriptions et la saisie de mots de passe ont été retirées. Les objets système restent en consultation. Les essais ont couvert 159 et 160 caractères, les barres obliques, un caractère de contrôle et les doublons par type et propriétaire.

## T4  |  Suppression et actualisation

Essayer de supprimer Maintenance ou paul.durand. Les affiliations sont dynamiques. Les références NTFS, de partage et d’administration sont des exemples fixes. Un compte neuf sans référence peut être supprimé après confirmation. La concurrence est simulée par modification des données en mémoire avant F5.

## T5  |  Portée des membres

Ouvrir Atelier, puis Ajouter et CYBERNET. Tester un compte du domaine et les deux types de groupes. La machine est membre du domaine dans le scénario. Les essais ont aussi simulé une machine sans domaine et contrôlé le rejet des groupes du domaine, des groupes locaux et des comptes locaux étrangers.

## Résultats et limites

Essais locaux réussis sous Firefox et Chromium, en clair et sombre à 1366 × 768. T3 a été rejoué avec les homonymes, le clavier, F5, le retrait et son annulation. Aucun raccordement à C². Les droits, les sessions réelles, les refus serveur et les contrôles T6 restent réservés à l’intégration.

Les résultats locaux concernent la maquette. Les réserves de T1 sur la disponibilité du domaine et de T6 sur la recette réelle restent ouvertes. Merci de conclure par une décision explicite et cohérente avec les verdicts détaillés. Aucun développement ni déploiement.

## Captures Firefox à 1366 × 768

### 1. T2  |  Doublon sur la machine

Le compte paul.durand existe déjà. La saisie en majuscules est refusée. Le groupe Atelier et un utilisateur local du même nom sont en revanche deux objets de types différents.

![T2  |  Doublon sur la machine](captures/1.png)

### 2. T2  |  Propriétés du compte

Le renommage, les états et la réinitialisation sont en attente. Après Appliquer puis OK, le compteur fictif de réinitialisation n’a avancé qu’une fois. Réactivation et déverrouillage également testés.

![T2  |  Propriétés du compte](captures/2.png)

### 3. T4  |  Objet encore référencé

La suppression de Maintenance est refusée. Le dialogue précise quelles références retirer. Aucune appartenance n’est effacée automatiquement.

![T4  |  Objet encore référencé](captures/3.png)

### 4. T4  |  Modification concurrente

Pendant le renommage provisoire du groupe Atelier, un membre a été ajouté dans le jeu de données. F5 abandonne la saisie, restitue la liste actualisée et affiche un avertissement.

![T4  |  Modification concurrente](captures/4.png)

### 5. T5  |  Sélection dans le domaine

Le sélecteur distingue les comptes, les groupes globaux et le groupe de domaine local. Le changement de source impose de sélectionner à nouveau un membre.

![T5  |  Sélection dans le domaine](captures/5.png)

### 6. T5  |  Appartenance appliquée

Après fermeture et réouverture, Atelier contient le compte local luc.morel et le groupe de domaine local DL_Comptabilite_Modification. Cette appartenance ne préjuge pas des droits NTFS.

![T5  |  Appartenance appliquée](captures/6.png)

## Empreinte SHA-256 du HTML

`d4b734ac823e54b408a26a108bddfd5cd4c7447db64bf90eac2455915fcb8069`
