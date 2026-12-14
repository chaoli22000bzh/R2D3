# Burger King V27 : préparation indépendante de la non-régression

Statut : PRÉPARATION, NON EXÉCUTÉE. 14 décembre 2026.
Branche : `recette/v27-burgerking-migration`.
Base des contrôles historiques : `55cc84358dd8cd078d82d1a308a6cf9740c6b1d5`.
Dernière campagne historique : [49165156188](https://github.com/chaoli22000bzh/R2D3/actions/runs/49165156188), 41/41 natifs, 14/18 Chromium (R01/R02 en clair et sombre).
Rapport accepté : [C2/docs/RAPPORT_RECETTE_R2_10_BURGER_KING_V27.md](https://github.com/chaoli22000bzh/C2/blob/main/docs/RAPPORT_RECETTE_R2_10_BURGER_KING_V27.md).
R11 : arbitrage du 14/12, administration des serveurs par rôles, rôles installés/disponibles, interfaces historiques, pas de formulaire d'un rôle non installé, cumul sans multiplier les profils.

## 1. Références immuables

Artifact GitHub [49158569006](https://github.com/chaoli22000bzh/R2D3/actions/runs/49158569006), ID 16694608700, nom R2-10-BurgerKing. Les fichiers exacts ont été récupérés et les empreintes comparées aux copies acceptées, sans réécriture.

| Fichier | SHA-256 | Parc |
| --- | --- | --- |
| R2-10-BurgerKing-Avant.json | 10951942bf3d322829232dc99be893f76ad4e678c53bf881be2c1d2266b27a77 | 19 matériels |
| R2-10-BurgerKing-Apres.json | f705d481096fce61f2576818ae2844e37121550e289aaf1d1ebeca01edfb007b | 24 matériels |

Artifact annoncé disponible jusqu'au 13/03/2027 20:17 UTC ; au-delà, utiliser une copie strictement identique dont le SHA-256 est vérifié, jamais régénérer la fixture. `reference.mjs` et le workflow refusent un changement d'empreinte.

## 2. Suites

| Suite | Fichier | Contrôles prévus |
| --- | --- | ---: |
| Historique natif | ../recette-native.mjs | 41 |
| Historique Chromium | ../recette-chromium.mjs | 18 |
| Complément natif | native.mjs | 6 |
| Corrections, services et Windows | corrections.mjs | 19 scénarios x 2 = 38 |
| Rejeu continu | migration.mjs | 1 parcours complet x 2 = 2 |
| Total nominal | | 105 |

Chaque scénario peut comporter plusieurs assertions. Les deux scripts historiques sont conservés sans modification d'octet : blob recette-native.mjs 57089182d39c5ebc24a1b2e99ffad9bd958c03a7 ; blob recette-chromium.mjs c9bbfa1103bb2b4fe9342fb9d009f70ab700aeca. Aucun changement de leur définition du succès. Si un sélecteur historique devient obsolète, documenter sa cause, son remplaçant exact et l'invariant conservé ; pas de suppression, skip ou assouplissement d'un contrôle.

Nouveaux scripts : contrôle syntaxique statique effectué après retrait des seules déclarations import/export et substitution de import.meta.url pour la compilation dans un parseur de script. Aucun import, test fonctionnel, navigateur ou CI exécuté. Les sélecteurs des nouveaux écrans V2 sont préparés d'après le contrat accessible et les interfaces historiques ; leur correspondance exacte avec la livraison reste à vérifier. Un sélecteur absent doit produire un échec et non un test dispensé. Les contrôles métier ne devront pas être modifiés pour rendre une interface verte.

## 3. Matrice de couverture

| Réserve | Contrôles complémentaires | Critère d'acceptation |
| --- | --- | --- |
| BK-R01 | BK-R01-WINDOWS-VPN | Connexion depuis une fenêtre Windows réelle, mauvais secret refusé, accès aux trois sites, déconnexion/reconnexion, session non restaurée. Fiche Interfaces réseau seule insuffisante. |
| BK-R02 | BK-R02-ARCHIR, UI-NOMADE, UI-LABEL | 3 puis 4 liaisons, trait nomade SVG actif, libellé visible sans survol et détail cohérent. |
| BK-R03 | BK-R03-ONGLET, UI-ROUTEUR | Onglet visible dans la fenêtre sans débordement horizontal ; pool et DNS réels. |
| BK-R04 | BK-R04-ARP-INTERSITES / NOMADE et 4 cas natifs | Cache Ethernet LAN apprend la passerelle, pas la MAC du serveur distant ; ping local apprend le pair local ; trafic VPN sans faux apprentissage ni avertissement erroné. |
| BK-R05 | BK-R05-IPCONFIG, BK-R05-NATIVE-DNS | DNS 192.168.30.10 de l'interface virtuelle, DNS Orange de l'interface physique inchangés, adresse retirée à la déconnexion. |
| BK-R06 | BK-R06-CABLAGE-LIEUX | Site seul, site + Internet, tous les sites, aucune fuite de matériel d'un autre site. |
| BK-R07 | BK-R07-PROFILS-COMPAT / QUATRE-VARIANTES | Import des trois anciens matériels sans perte, profil Imprimante unique, monochrome/couleur et scanner oui/non indépendants, administrations et consommables adaptés. |
| BK-R08 | BK-R08-HTTP / HTTPS et BK-R08-NATIVE-WEB | Navigation dans le navigateur historique Windows sur le réseau simulé, HTTP actif/arrêté, HTTPS non installé/refusé puis activé/réussi dans une copie de recette. Aucun ping de substitution. |
| BK-R09 | BK-R09-BRIDGE | Confirmation unique dans chaque sens, mode réellement modifié, ancien comportement conservé. |
| BK-R10 | BK-R10-USERS-PORTS | Affectation du PC et compte Identity distincts ; pas d'affectation proposée pour routeurs/switches/Livebox ; ports/cordons internes Livebox non exposés. |
| BK-R11 | BK-R11-ROLES-IMPORT / MULTI-ROLES / ROLES-COMPLEMENTAIRES | Rôles importés reconnus, rôles non installés sans formulaires, DHCP/DNS/Web/messagerie/Identity-AD/SMB accessibles dans les interfaces historiques quand installés ; cumul sans profil ou actif supplémentaire ; clients et périphériques séparés. |

Contrôles transversaux : BK-APPLICATIONS-WINDOWS (invite et scanner IP ouverts simultanément, ancrage, thème et fonctionnement) ; BK-IMPRESSION-DISTANTE (refus sans VPN, travail soumis et terminé avec VPN, source réelle du portable) ; BK-MESSAGERIE-SCAN (Outlook intersites/nomade dans les deux sens, pièce jointe SMTP réelle).

## 4. Rejeu du TP sans importer le corrigé

Source : sujet, annexes A1 à A7 et corrigé enseignant acceptés. Les tests effectuent des actions de surface utilisateur Playwright. Les JSON sont uniquement utilisés en entrée (Avant) et comme oracle ou preuves exportées ; aucune injection d'état interne, aucune lecture de variable privée du banc, aucun API métier pour faire avancer la migration graphique.

1. Restaurer uniquement Avant, relever l'existant et tester les PC fixes, les imprimantes et l'isolement.
2. Préparer le serveur Web public en parallèle (ordonnancement autorisé par A2). Ce choix de recette permet un vrai test HTTP de WAN après chaque bascule. IP provisoire .90 hors plage sur le PC pendant ce contrôle, puis retour au mode DHCP avant la phase centrale ; pas d'ajout de liaison Internet artificielle.
3. Créer trois Teltonika RUTX08 depuis un même profil. Pour chaque site, détacher l'extrémité Livebox du cordon existant, passer la box en bridge, raccorder LAN1-GE01 et conserver ce même cordon pour GE02 vers LAN24 (SG) ou LAN23 (Cesson/République). Contrôler WAN/LAN, HTTP, puis exporter une preuve intermédiaire. Les 19 actifs communs restent identiques.
4. Créer les six configurations VPN site à site (trois liaisons). Installer/configurer les trois pools DHCP sur le routeur de République, deux IP Helper, bail 24 h et DNS central. Renouveler les trois baux, contrôler les neuf pings.
5. Créer les deux serveurs publics (Web préparé à l'étape 2), 32 Go et SSD 960 Go, DNS de République (8 A), DNS des matériels statiques, HTTP sur les trois sites. Administrer les serveurs via leurs rôles, non via des formulaires génériques permanents.
6. Installer/configurer le rôle Messagerie, les cinq boîtes, Identity local et Outlook sur quatre postes. Échanger les messages et tester le scan SMTP avec réception de la pièce jointe.
7. Imprimer entre les sites et jusqu'au statut Imprimé. Configurer le serveur VPN nomade de République, vérifier refus d'impression hors VPN, connexion par Windows, DNS/ICMP des trois sites, quatre liens visibles, impression distante et échange Outlook. Déconnecter/reconnecter et constater les effets.
8. Déconnecter le nomade, exporter le parc réellement obtenu et le comparer aux invariants A3/A4/A5/A7 (24 matériels, 19 identités et câbles historiques conservés, 3 bridges, 6 sélecteurs réciproques, DHCP/relais/DNS, adresses et passerelles, composants, services). Restaurer cet export, jamais le corrigé, et contrôler à nouveau accès et VPN volatils.

Les étapes successives sont dépendantes : si l'une échoue, les suivantes sont BLOQUÉES, jamais déclarées OK. Les cas de correction sont isolés dans des contextes navigateur distincts pour ne pas dépendre de la réussite de la migration.

## 5. Exécution future, sous autorisation uniquement

Workflow `.github/workflows/recette-burger-king-v27.yml` : déclenchement uniquement `workflow_dispatch` sur la branche de recette, entrée approved=false par défaut, SHA candidat complet et chemin du banc candidat exigés. Aucun push trigger. Pas de PR ou fusion. La préparation est publiée avec [skip ci].

Convergence-V2 doit livrer le SHA exact, le chemin du banc intégrant ses interfaces corrigées et compatible avec la restauration des deux JSON. Le banc doit permettre les états `?parc=before` / `?parc=after` exigés par les 18 tests historiques, ou une adaptation explicitement documentée de ce seul point de navigation. Le workflow sépare checkout de la suite et checkout du candidat. Il ne recopie jamais le vieux main.js, HTML, CSS ni src/ sur le candidat ; seuls les scripts de recette et la fixture native isolée sont copiés sous un répertoire indépendant. Aucun remplacement par un faux banc "vert".

Après livraison : revue des nouvelles interfaces, recalage uniquement des sélecteurs des nouveaux tests, accord coordinateur, puis exécution. Chromium PC 1440x900 clair et smartphone 390x844 sombre, comme l'historique. Chaque famille produit JSON de résultats et captures, exports des états intermédiaires et du parc final. Tout résultat rouge est qualifié : anomalie métier, intégration/interface, sélecteur, environnement ou dépendance bloquante.

## 6. Préservation pédagogique

Conserver le sujet, les annexes, le corrigé et le barème /20. Les trois documents ne sont pas modifiés dans cette mission. Les contrôles A6/A7 demeurent obligatoires, notamment accès HTTP applicatif, VPN depuis Windows, impression distante complète, messagerie et restauration. La recette technique 105 contrôles n'est pas à imposer intégralement aux élèves. Les réserves pédagogiques ne seront retirées des documents qu'après preuve de correction et validation enseignant.

Statut : préparation publiée, en attente de livraison Convergence-V2 et de l'autorisation du coordinateur. Aucun moteur ni interface modifiés ; aucune CI lancée ; aucun Codex, aucune PR, aucune fusion.
