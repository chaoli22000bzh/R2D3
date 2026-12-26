# EVO-007 | Console Active Directory V01

**Avis demandé à C2-R2D3-Intégration_04** · 26 décembre 2026 · Lot 1

Charles a validé le rendu visuel. L’exactitude technique reste à examiner. La revue porte uniquement sur la conception. Aucun développement, raccordement, déploiement ou changement des contrats n’est autorisé.

## Prompt à transmettre

> Examine en lecture seule la V01 ci-dessous. Charles a validé le visuel. Compare les parcours et les limites décrites ici aux règles du connecteur R2 et du moteur de référence 30.1.0+c2.r2v1.2. Pour chaque point T1 à T6, indique « conforme », « à corriger » ou « à vérifier », avec ta justification et la correction attendue. Distingue les preuves de recette disponibles des hypothèses. Termine par ton avis technique sur la conception V01 et les éventuels blocages. Ne modifie rien.

## Questions techniques

| Repère | Point à examiner | Captures |
|---|---|---|
| T1 | SRV-FICHIERS est la machine de session. La console cible le domaine ad.cybernet.example. Quelles conditions d’accès, quels outils distants et quels droits vérifier avant chaque action ? | 01, 02 |
| T2 | Julie appartient directement à GG_Comptabilite. Ce groupe global appartient à DL_Comptabilite_Modification, de domaine local. Le second lien est indirect pour Julie. Vérifier les deux sens de navigation, la portée et les règles d’imbrication. Aucun droit sur un dossier ne se déduit ici du seul nom du groupe. | 03 à 06 |
| T3 | Vérifier les cibles après retour, actualisation, changement d’onglet et disparition d’un objet. Exiger une nouvelle sélection si la cible disparaît. Examiner aussi le cas du clavier ci-dessous. | 03, 07 à 10 |
| T4 | Distinguer le choix provisoire, la confirmation de retrait, Annuler, Appliquer et OK. Préciser quand enregistrer et tracer une modification, comment signaler un refus et prévenir un double enregistrement. | 07 à 10 |
| T5 | Vérifier les unités d’organisation, les noms, l’étendue globale ou domaine local, le type sécurité et les objets admissibles. Indiquer les écarts entre le scénario fictif et les capacités réelles. | 01, 07, 11 |
| T6 | Examiner la compatibilité avec EVO-016 et les exigences de reprise, d’isolation des copies, de preuves et d’export pseudonymisé. Identifier ce qui requiert une recette ultérieure. | 03, 12 |

## Constats utiles à la décision

- **Sélection au clavier.** Dans Membres, cliquer sur Julie Martin puis appuyer sur Tab. Le focus passe à Nadia Diallo, Julie reste surlignée et Supprimer demande confirmation pour Julie. Cas reproduit sous Chromium. La confirmation nomme bien la cible. Évaluer le risque de confusion.
- **Rafraîchissement.** La V01 intercepte F5 et redessine la liste avec les mêmes données. GG_Atelier reste sélectionné après F5 puis un aller-retour par Postes. Le retour depuis la fiche imbriquée préserve Julie. Un retrait confirmé vide la sélection. Aucun de ces essais ne prouve la reprise depuis le serveur ou la gestion d’une disparition externe.
- **Données fictives.** Les noms servent de clés. La liste d’ajout filtre sur le dossier Utilisateurs et, pour un groupe de domaine local, sur l’étendue globale. Ce filtre peut omettre des comptes ou proposer un objet inadapté si un groupe est créé dans Utilisateurs. Vérifier les types, les doublons, les cycles et les droits côté moteur. Les identifiants stables doivent rester invisibles aux élèves.
- **Périmètre.** Les modifications sont en mémoire et disparaissent au rechargement complet. Seul Membres dans la fiche principale est modifiable. Membre de et les fiches imbriquées sont consultatives. L’assistant utilisateur, le Gestionnaire de serveur et les autres lots restent hors de cette démonstration. Les boutons gris Windows avec focus bleu et le bouton bleu R2D3 font partie de la proposition.
- **Référence.** S’appuyer sur les résultats connus du coordinateur pour le correctif de sélection. Ne pas présumer que main reflète la version du NAS. La maquette ne teste ni Identity Access, ni C², ni P2/H1. Son code ne doit pas servir de second moteur.

## Parcours en images

Captures intégrales de la [maquette autonome](R2D3-AD-V01.html) ouverte localement sous Chromium à 1366 × 768. Les légendes permettent la revue même si le connecteur ne restitue pas les PNG. Tous les noms et toutes les opérations relèvent du scénario fictif.

### 01 · Console du domaine

La session CYBERNET\admin est visible dans le bandeau. Groupes est ouvert et GG_Comptabilite sélectionné. Les commandes de création et de consultation sont distinctes.

![Console du domaine](captures/01-console.png)

### 02 · Propriétés du groupe

Un double-clic ouvre Général. GG_Comptabilite est un groupe de sécurité global. Les options de la fiche sont en lecture seule.

![Propriétés du groupe](captures/02-general.png)

### 03 · Membres directs

Julie Martin et Nadia Diallo figurent dans GG_Comptabilite. Julie est sélectionnée. Ajouter et Supprimer sont disponibles.

![Membres directs](captures/03-membres.png)

### 04 · Groupe parent

Membre de affiche DL_Comptabilite_Modification. Les boutons de modification sont désactivés.

![Groupe parent](captures/04-parent.png)

### 05 · Navigation imbriquée

Un double-clic sur le groupe parent ouvre sa fiche. Membres contient GG_Comptabilite. Échap revient à la fiche précédente.

![Navigation imbriquée](captures/05-imbrication.png)

### 06 · Point de vue de Julie

Dans Utilisateurs, ouvrir Julie Martin puis Membre de. Seul GG_Comptabilite apparaît dans ce scénario. La liste ne développe pas les liens indirects.

![Point de vue de Julie](captures/06-julie.png)

### 07 · Ajout provisoire

Dans GG_Atelier, Luc Morel est membre. Julie est choisie explicitement dans le sélecteur. OK prépare l’ajout dans la fiche.

![Ajout provisoire](captures/07-ajout.png)

### 08 · Annulation vérifiée

Annuler dans la fiche puis la rouvrir. Luc reste seul membre de GG_Atelier. Julie n’a pas été ajoutée.

![Annulation vérifiée](captures/08-annulation.png)

### 09 · Confirmation nominative

Dans GG_Comptabilite, Supprimer demande de retirer Julie du groupe et précise qu’elle restera dans l’annuaire.

![Confirmation nominative](captures/09-confirmation.png)

### 10 · Après application

Après confirmation puis Appliquer, Nadia reste dans la liste sans être sélectionnée. Supprimer et Appliquer sont désactivés.

![Après application](captures/10-retrait.png)

### 11 · Nouvel objet

Action puis Nouveau puis Groupe. La cible est Groupes. Le nom DL_Atelier_Lecture, l’étendue Domaine local et le type Sécurité sont visibles. Après OK, la liste sélectionne le groupe créé.

![Nouvel objet](captures/11-creation.png)

### 12 · Thème sombre

Après réinitialisation du scénario, même fiche que sur la capture 03. Comparer la sélection, la visibilité des commandes et l’état désactivé d’Appliquer.

![Thème sombre](captures/12-sombre.png)
