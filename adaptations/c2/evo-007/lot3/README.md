# EVO-007 · Lot 3 · Permissions NTFS RC1

[HTML autonome hors ligne](EVO-007-NTFS-RC1.html?raw=1) · [Empreintes](SHA256SUMS.txt) · [Lot 2 validé](../lot2/README.md) · [Référence R2 v1.5](../../r2-v1.5/README.md)

Candidate pour Charles et Intégration_04. Aucun déploiement. Le lot 4 reste suspendu.

## Essai graphique

1. Télécharger le HTML et l’ouvrir dans Firefox. Le compte CYBERNET\\admin administre SRV-FICHIERS. Double-cliquer sur DossiersEntreprise. Sélectionner Comptabilite, puis Propriétés > Sécurité.
2. Choisir Droits effectifs puis CYBERNET\\julie. Le moteur indique Écriture. Vérifier la différence entre le droit direct du groupe de domaine local et son droit hérité.
3. Dans Avancé, désactiver l’héritage et choisir Convertir. Appliquer. Sélectionner la ligne convertie du groupe de comptabilité puis Supprimer. Vérifier la confirmation nominative. La ligne directe reste présente. Annuler laisse intact ce qui a déjà été appliqué.
4. Revenir à Dossiers locaux. Créer une racine puis un sous-dossier. Vérifier l’autorisation directe Administration transmissible du créateur et l’entrée héritée dans le sous-dossier.
5. Pour changer de thème, ouvrir les autres consoles ou reprendre le dernier état, fermer la fenêtre avec la croix. Recharger la page réinitialise le banc.

Attention, retirer les droits hérités peut faire perdre l’administration du dossier au compte actif. Le banc permet de recommencer. Les droits effectifs sont ceux du moteur pédagogique pour les opérations locales. L’onglet Partage attend le lot 4.

## Architecture et périmètre

Branche feat/evo-007-windows-server, parent 72d334a63cf7b3b65f55cc8ac2c3894a58037b76. Le constructeur vérifie les sources des lots 1 et 2, les dépendances épinglées de R2 v1.5 et produit un candidat assembly-identity-admin-ui-v1.js dans un répertoire neuf. Les modules d’origine restent intacts. Le lanceur NTFS complète la vue générale et la vue de service SMB. Les accès spécialisés AD et AGDLP restent séparés.

- ntfs.js reprend la présentation NTFS V1.0.1. Dossiers locaux est une rubrique de la machine sans association supposée avec un volume. La liste montre l’héritage sans inventer de date ou de taille.
- La projection lit session.list, identity.administration, domain.status, folder.list, account.list, group.list et state.summary. Le sélecteur exclut les identités locales des autres machines. Les niveaux effectifs viennent de ntfs.effectivePermission. Les entrées affichées distinguent la source, le principal et la conversion.
- Les commandes folder.create, rename et delete ainsi que ntfs.setPermission, removePermission, disableInheritance et enableInheritance passent par identity.command avec session, révision et identifiant de commande. Le moteur conserve la responsabilité des permissions et des refus.
- Seule une confirmation explicite prépare un retrait. Sa source est explicit ou converted. Les commandes en attente concernent les entrées directes, les retraits confirmés puis l’héritage. Valider un changement d’héritage avant une nouvelle conversion. Une réussite partielle reste acquise. Un nouvel essai calcule les opérations restantes à partir des entrées relues.
- En cas de changement concurrent de la révision Identity Access, même sur un autre objet, la console abandonne par précaution le brouillon ouvert et signale le conflit. Une notification sans changement conserve la saisie. Les rafraîchissements ne lancent aucune commande.

## Recette locale reproductible

Depuis la racine du dépôt avec Python 3.9 ou ultérieur. Les essais utilisent Playwright avec Chromium et Firefox. CHROME_BIN permet de choisir Chromium.

```sh
python adaptations/c2/evo-007/lot3/construire.py sortie-ntfs
python adaptations/c2/evo-007/lot3/test.py sortie-ntfs/EVO-007-NTFS-RC1.html
python adaptations/c2/evo-007/lot3/partiel.py sortie-ntfs/EVO-007-NTFS-RC1.html
python adaptations/c2/evo-007/lot3/liaison.py sortie-ntfs/EVO-007-NTFS-RC1.html
```

| Contrôle hors ligne à 1366 × 768 | Chromium | Firefox |
|---|---|---|
| test.py en clair et sombre, création, renommage, suppression, saisie, F5, annulation, sélecteur, droits effectifs, propagation, conversion et retraits séparés | Réussi | Réussi |
| test.py, ajout concurrent avant ou pendant la validation, absence de retrait implicite, reprise, refus et fermeture de session | Réussi | Réussi |
| partiel.py, disparition du dossier et perte d’administration en cours de série, second essai sans répétition du changement réussi | Réussi | Réussi |
| liaison.py, HTML livré sans instrumentation, compte AD ajouté à Atelier, Écriture attribuée au groupe local et confirmée après restauration | Réussi | Réussi |

Les empreintes des deux lots précédents ont été revérifiées. Le banc contient le moteur Identity Access et la collecte pédagogique R2 v1.5. Le réseau et le transport des commandes sont simulés par recette.js. Le journal et l’état du moteur sont sérialisés puis restaurés en mémoire. Les tests vérifient les différences dossier et droit sur groupe local ainsi que le code technique des refus.

## Réserves pour Intégration_04

Valider indépendamment sur l’hôte fonctionnel réel, notamment la concurrence, les refus partiels et la distinction entre entrées converties et directes. La collecte v1.5 ne détaille pas toutes les identités, conversions et opérations d’héritage. Le journal de commandes ne garantit pas la présence de chaque détail dans les preuves exportées. Les évolutions R2.6 restent au coordinateur. Aucune modification du moteur ou de la collecte. Les sauvegardes serveur, la reprise de séance, les remises, les exports et l’isolation restent à tester en intégration autorisée.
