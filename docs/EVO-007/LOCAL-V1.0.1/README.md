# EVO-007 | Lot 2 | Gestion de l’ordinateur V1.0.1

**Graphisme validé par Charles. Avis technique d’Intégration_04 attendu.**

[Maquette autonome](R2D3-Gestion-Ordinateur-V1.0.1.html) · [Dossier PDF et neuf captures](EVO-007-Lot2-Revue-V1.0.1.pdf) · [Lot 1 validé](../AD-V1.1/README.md)

Examiner en lecture seule les six points ci-dessous au regard du moteur Identity Access et du connecteur R2 de référence. Pour chaque point, donner un verdict motivé et préciser les éventuelles corrections. Distinguer les réserves de conception des essais qui nécessiteront une intégration réelle.

## T1 | Session et cible locale

Charles a validé le graphisme. Vérifier les droits requis sur SRV-FICHIERS, la distinction entre la session locale et le domaine CYBERNET et les conditions de consultation du domaine depuis le serveur membre.

## T2 | Création et propriétés

Les codes fictifs sont facultatifs, comparés puis ignorés. Préciser les options de compte et les règles de nommage du moteur. La maquette garde les objets système en consultation. Confirmer quelles commandes leur sont accessibles.

## T3 | Sélection et clavier

Les deux emplacements restent visibles. Changer de source vide le choix. Vérifier les homonymes, Tab, les flèches, F5 et la disparition de la cible. Les identifiants sont fictifs. F5 actualise uniquement la vue en mémoire.

## T4 | Validation et retrait

Ajouter et confirmer un retrait préparent la modification. Appliquer la valide dans la maquette. Vérifier Annuler, Échap, OK et la différence entre retirer un membre et supprimer un objet local. Examiner le cas d’une actualisation pendant une modification.

## T5 | Membres admis

Atelier propose les comptes de la machine, les comptes CYBERNET et ses groupes globaux. Confirmer les autres groupes du domaine admissibles et les règles de filtrage. Membre de se consulte depuis le compte. La modification passe par le groupe.

## T6 | Recette ultérieure

Dérogation EVO-016 acquise. Les droits effectifs, refus, traces, sauvegarde, reprise, isolation et export restent à tester en intégration. La présente revue porte uniquement sur la conception. Aucun développement ni déploiement.

## Essais et captures

Les parcours ont réussi en clair et sombre à 1366 × 768 sous Firefox et Chromium. Les captures proviennent de Firefox. Les essais simulent aussi la disparition d’un groupe et d’un membre. Les commandes associées se désactivent. La maquette fonctionne hors connexion avec des données fictives. Elle ne démontre pas la conformité du moteur.

### 1. Utilisateurs de SRV-FICHIERS

La session locale et la cible sont visibles. Le compte sélectionné est paul.durand.

![Utilisateurs de SRV-FICHIERS](captures/01.png)

### 2. Contrôle des codes fictifs

Deux valeurs différentes bloquent la création du compte essai.local. Après correction, le compte apparaît dans la liste locale.

![Contrôle des codes fictifs](captures/02.png)

### 3. Création du groupe Essais

Le groupe est créé sur SRV-FICHIERS. Les membres sont ajoutés ensuite depuis ses propriétés. Les essais suivants utilisent le groupe Atelier déjà présent.

![Création du groupe Essais](captures/03.png)

### 4. Emplacement local sous Firefox sombre

Les deux boutons radio remplacent la liste déroulante de la V1.0. SRV-FICHIERS est actif. OK reste désactivé tant qu’aucun objet n’est choisi.

![Emplacement local sous Firefox sombre](captures/04.png)

### 5. Emplacement du domaine

Le passage à CYBERNET efface le choix local. Après sélection explicite, le compte du domaine julie.martin reste sélectionné après F5.

![Emplacement du domaine](captures/05.png)

### 6. Membres du groupe Atelier

Après Appliquer, Atelier contient luc.morel, les deux comptes julie.martin et GG_Comptabilite. Les préfixes distinguent les deux comptes homonymes.

![Membres du groupe Atelier](captures/06.png)

### 7. Confirmation nominative

Tab quitte la liste. Maj + Tab revient au compte du domaine. Flèche bas sélectionne le compte local. La confirmation désigne le compte local et le groupe Atelier.

![Confirmation nominative](captures/07.png)

### 8. Retrait en attente

Après confirmation, aucun autre membre n’est sélectionné. Supprimer est désactivé. Annuler puis rouvrir rétablit les quatre membres.

![Retrait en attente](captures/08.png)

### 9. Appartenances du compte local

La fiche de julie.martin sur SRV-FICHIERS affiche Utilisateurs et Atelier. Cette vue est en lecture seule.

![Appartenances du compte local](captures/09.png)

Empreinte SHA-256 du HTML validé : `8e2f3b8d6be58a7fde94b98829072c339e3eb273732dc722c5c74c3d41f3b8c8`
