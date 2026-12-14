# Complément de recette V27 : BK-R12 à BK-R15 et jeux enseignant

14 décembre 2026. Extension du plan accepté au commit b392fc6d93296339ec271de70a04728adb060fc0. Les 105 contrôles initiaux restent intacts.

## 8 contrôles supplémentaires, total 113

Quatre cas indépendants, exécutés chacun sur PC clair et smartphone sombre :

| Constat | Cas | Critère de réussite |
|---|---|---|
| BK-R12 | Administration PC fixe, portable, tout-en-un et serveur | Bouton accessible depuis la fiche, fenêtre utile, fermeture et retour à la même fiche. |
| BK-R13 | Profil Ordinateur | Six types créés dans le même profil, y compris Smartphone depuis la rubrique Smartphones ; conservation du profil commun des actifs importés ; absence de profil autonome concurrent. |
| BK-R14 | NetCam Ethernet et Wi-Fi | Bail initial VLAN 10, arrêt DHCP puis libération et renouvellement via administration NetCam ; APIPA /16 distinctes sans passerelle ni DNS, reprise DHCP et DNS au redémarrage. Vérification graphique et export natif. |
| BK-R15 | Profil Box Internet | Trois Livebox importées + deux modèles distincts créés, un seul profil, conservation des ports et configurations des box initiales. |

Script : `profiles-netcam.mjs`, sans modification de l’adaptateur existant. Sélecteurs historiques à confronter à la livraison V2 ; tout échec reste bloquant jusqu’à qualification. Le workflow reste exclusivement manuel avec approbation explicite. La fixture 05 est régénérée depuis le SHA gelé, non depuis le candidat, par `prepare-netcam-fixture.mjs`. Si le candidat refuse le scénario fonctionnel de référence général, constater le blocage d’import, sans remplacer le jeu par une construction interne au candidat.

## Cinq jeux complémentaires remis à l’enseignant

Exports natifs `r2d3-functional-state` v2. Scénario général historique `v27-convergence-generale-reference`, source 4ad454fb256a5aeddbf0bc65217732f4ebdb4fa2, publication [V0.1.0](https://chaoli22000bzh.github.io/R2D3/recette-convergence-generale-v27/v0.1.0/recette-convergence-generale-v27/), archive de publication existante 49158691566. Réutilisation du parc historique de 26 actifs ; adaptation ciblée des configurations, deux actifs supplémentaires pour le jeu Wi-Fi. Les cinq fichiers et leurs fiches enseignant sont livrés dans l’archive de conversation, indépendamment des deux JSON Burger King acceptés.

| JSON | Contrôles natifs réalisés sur copies restaurées |
|---|---|
| 01-Messagerie.json | SMTP, IMAP, POP3, pièce jointe, deux domaines distincts |
| 02-Impression-Scanner.json | Impression locale et inter-VLAN jusqu’à Imprimé ; USB, SMB, SMTP et Cloud |
| 03-Identity-Access.json | Annuaire, chaîne AGDLP, ACL, lecteur S: ; compte visiteur hors groupe refusé |
| 04-Assistance.json | Deux tickets et trois techniciens présents ; contrôleur TeamViewer, RDS, intervention sur place |
| 05-Wifi-NetCam.json | Deux bornes, deux VLAN, DHCP NetCam Ethernet et Wi-Fi, APIPA distinctes puis reprise DHCP ; invités isolés sur même borne, VLAN invité vers PRO refusé |

Empreintes SHA-256 des fichiers effectivement remis :

```
50c71f56cedf4517ea0ac66141c4ce0e8d7bb460bf98810fc3c40f346a567c50  01-Messagerie.json
b1da43440d1b31adea2f2dcecde87a4a4ac3f8eb1e59bced1287aee098bd3ae0  02-Impression-Scanner.json
66fae9f09890f538211d1f8300ed4420828d2d3d5ce2b1de0aea29762e4380cb  03-Identity-Access.json
e91cbe4332adb9687a12b0646908dfa58a01cb1b2e80b18b00f399e96d97f798  04-Assistance.json
179a635316190ecbc13318c1e060a4dafb8acfcfadcf434fe927939fdd3f9ee5  05-Wifi-NetCam.json
```

Tous les exports ont été restaurés avec succès par le host de référence. Les tests natifs ont porté sur des copies restaurées, sans modifier les sauvegardes livrées. Le générateur compact de la fixture 05 préparé pour le workflow reprend le scénario exécuté ; son exécution en CI et les huit contrôles Chromium restent non lancés. Les métadonnées et identifiants de commandes des futures régénérations peuvent différer.

## Réserves et arbitrages

- Les interventions distantes du banc général sont volatiles ; il faut créer l’intervention depuis la vue Accès aux équipements. Codes fictifs fournis dans la fiche 04 ; comptes et habilitations sont déjà présents.
- Sur le Wi-Fi, les invités sur deux bornes différentes communiquent dans le moteur gelé. L’isolation historique ne vise que les clients d’une même borne. Ne pas considérer l’isolation globale multi-borne comme validée ; arbitrer sa portée si nécessaire.
- Les profils hérités sont volontairement conservés dans les exports afin de tester la compatibilité des imports ; ne pas anticiper les corrections R12, R13 et R15 dans les données.
- Le jeu 05 est dédié au sans-fil : déplacement du DNS dans le VLAN PRO ; les autres services hérités ne constituent pas son périmètre de recette.
- Les contrôles graphiques restent à réaliser sur la livraison V2. Pas de validation graphique déduite des preuves natives.

Aucun moteur, interface, JSON Burger King, test initial ou document pédagogique modifié. Aucune CI, PR, fusion ou Codex.
