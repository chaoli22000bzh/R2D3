# EVO-007 | Active Directory V1.1

**Revue demandée à C2-R2D3-Intégration_04** · 26 décembre 2026 · Référence R2D3 30.1.0+c2.r2v1.2

[Maquette HTML autonome](R2D3-AD-V1.1.html) · [Dossier de validation PDF](EVO-007-Revue-V1.1.pdf) · [Dossier V01](../AD-V01/README.md)

Charles a validé la dérogation EVO-016 le 26 décembre 2026. L’environnement R2D3 conserve les boutons bleus et les consoles utilisent des boutons de style Windows. Le retour immédiat à l’appui, la distinction des états désactivés et le focus visible restent requis dans les deux thèmes.

## Avis attendu

Examiner T3 et T5 séparément en lecture seule. Pour chaque point, donner un verdict motivé et préciser tout geste restant à corriger. Pour T6, distinguer la décision graphique acquise des vérifications futures. Aucune intervention sur le moteur, le connecteur, les dépôts ou le NAS.

## T3 | Cible de l’action

- Dans la liste principale et dans les propriétés, les flèches déplacent la sélection. Tab sort de la liste. Maj + Tab revient à la sélection. Le libellé sous la liste rappelle la cible.
- F5 actualise la vue en mémoire. Les sélections reposent sur des identifiants fictifs stables. Un changement d’onglet ou un aller-retour entre dossiers conserve la cible encore présente.
- Le retrait nomme le membre et le groupe. Après confirmation, aucune autre ligne ne prend sa place. Annuler abandonne le retrait avant application.

## T5 | Membres admissibles selon le simulateur

| Groupe cible | Choix proposés | Cas vérifié |
|---|---|---|
| Global du domaine | Comptes du même domaine | Camille Koenig, rangée dans Users, est proposée. Julie et Nadia sont déjà membres et sont exclues. |
| Domaine local | Groupes globaux du même domaine | GG_Direction, rangé dans Users, est proposé. Aucun compte individuel ni groupe de domaine local ne figure dans la liste. |

Le filtrage exclut l’objet lui-même et les doublons. Les types et les étendues sont explicites, indépendants du nom et du dossier. Universelle et Distribution restent désactivées. La limite fictive de 36 caractères a été retirée. Ces règles concernent le simulateur et ne couvrent pas toutes les possibilités de Windows Server.

## Essais et limites

Les deux parcours locaux sous Chromium à 1366 × 768 ont réussi en clair et sombre. La disparition simulée du groupe sélectionné, d’un membre ou du candidat à ajouter désactive la commande concernée. Les essais ont exclu un compte et un groupe d’un autre domaine et accepté un nom de 41 caractères.

Seul le nom de l’unité d’organisation « Postes et services » reprend le cas transmis. Les deux conteneurs Users et Computers et les objets sont des exemples. Le chargement de l’arborescence réelle par TP reste à vérifier. La V1.1 ne communique pas avec C². T6 reste ouvert pour les droits, la sauvegarde, la reprise, l’isolation des copies et générations, la traçabilité des commandes et refus, les exports pseudonymisés et la non-régression.

## Captures commentées

### 1. T5   |   Une seule unité d’organisation

« Postes et services » contient des utilisateurs, des groupes et un ordinateur. Users et Computers sont deux conteneurs fictifs. Le classement des objets ne détermine pas les appartenances.

![T5   |   Une seule unité d’organisation](captures/shot1.png)

### 2. T3   |   Tab quitte la liste sans changer de cible

Après un clic sur Julie Martin puis Tab, le focus est sur Ajouter. Julie reste surlignée et son nom figure sous les commandes. Maj + Tab revient à Julie.

![T3   |   Tab quitte la liste sans changer de cible](captures/shot2.png)

### 3. T3   |   Les flèches changent la cible

Après Flèche bas, F5 et un aller-retour entre les onglets, Nadia reste sélectionnée. Supprimer demande confirmation pour Nadia Diallo dans GG_Comptabilite. Annuler reçoit le focus par défaut.

![T3   |   Les flèches changent la cible](captures/shot3.png)

### 4. T3   |   Aucune sélection de remplacement

Après confirmation, Julie reste visible sans être sélectionnée. Supprimer est désactivé. Appliquer reste disponible pour valider le retrait de Nadia. Annuler abandonne ce retrait provisoire.

![T3   |   Aucune sélection de remplacement](captures/shot4.png)

### 5. T5   |   Groupe global

GG_Comptabilite propose uniquement des comptes du même domaine. Camille Koenig est disponible depuis le conteneur Users. Julie et Nadia, déjà membres, sont absentes des choix.

![T5   |   Groupe global](captures/shot5.png)

### 6. T5   |   Groupe de domaine local

DL_Comptabilite_Modification propose uniquement des groupes globaux du même domaine. GG_Direction provient de Users. GG_Comptabilite, déjà membre, est exclu. Aucun compte individuel ne figure dans la liste.

![T5   |   Groupe de domaine local](captures/shot6.png)
