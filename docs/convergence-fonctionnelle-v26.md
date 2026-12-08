# Convergence fonctionnelle V26

[Contrat C2](https://github.com/chaoli22000bzh/C2/blob/main/docs/CONTRAT_CONVERGENCE_PARC_USERS_D3_V26.md)

La branche `feat/v26-parc-users-d3` part de `2c2693d7c0706bb1fcf76019de4e7747b3e3179c`, base réseau provisoire autorisée par la coordination le 7 décembre 2026.

| Source des composants | Révision figée |
| --- | --- |
| Users | `ab82fd84bf16565d65849ba5208d7cad0903161b` |
| Parc V1.0.4 | `aac09f21a378134e4037454425fccc551a2172c7` |
| D3 V1.0.4 | `6141829ce7cb7f202a6c5c75741e419a02af751a` |

Les sources importées correspondent octet pour octet aux fichiers homologues des trois distributions autonomes héritées de la base réseau. Le scénario du banc commun reprend la définition initiale du banc Parc. Il passe par le registre et l'assemblage canoniques.

Premier lot vérifié sous Node 24.22.3 avec `node --test tests/{users-*,parc-v1,d3-core-v1}.test.mjs` sous Bash. Les 35 tests passent, dont 15 scénarios D3 sous Node natif. La campagne réseau de référence reste celle du socle.

## Banc commun 1.0.0

Entrée isolée `recette-convergence-fonctionnelle-v26/`. Le banc réutilise l'interface Parc V1.0.4 et ArchirCore 1.0.12. La composition de navigation est injectable avec `mountParcView({available, initial, views})`. Les fiches Users et D3 restent montables indépendamment.

`createFunctionalHost` (alias `createConvergence`) reçoit le scénario immuable, le couple élève/TP, l'horloge, l'identité, la provenance et les habilitations de l'hôte. Le moteur d'assemblage est l'autorité du registre et des comptes. Users conserve les relations plusieurs-à-plusieurs. D3 consulte ces relations et le registre par référence. Le retrait d'un actif passe par les commandes natives ; il retire les relations Users avant publication de l'événement et préserve les références de tickets. Les protections USB montée et grappe RAID sont maintenues.

L'enveloppe `r2d3-functional-state` v1 contient l'état d'assemblage d'origine, le bloc Users et le bloc D3. La restauration construit et valide un candidat complet dans cet ordre, puis publie atomiquement. Un bloc absent reprend la définition initiale. Un ancien export d'assemblage, qui ne portait pas de périmètre élève, est importable dans le scénario correspondant. Le stockage durable et la vérification d'appartenance des anciens fichiers relèvent de l'hôte C2. Les preuves techniques du moteur et les déclarations D3 gardent leurs sources et leur provenance.

## Quill local

`mountC2Editor` est réutilisable avec un libellé, un contenu initial, un mode lecture et une barre d'outils injectable. Les champs D3 acceptent le texte ancien et les Delta JSON avec opérations d'insertion. Les liens HTTP, HTTPS et mailto sont autorisés. Les images PNG, JPEG, WebP et GIF sont encodées dans le document (2 Mio par image). L'adaptateur valide les opérations, les attributs et les adresses et retire les ressources externes du presse-papiers. La barre Snow propose les fonctions compatibles avec un fonctionnement hors ligne. Les médias distants et l'intégration Outlook restent exclus.

Les trois fichiers de `vendor/quill/` correspondent aux blobs C2 de `f4507d1894fa6e1a369787b0885d96fc61f5949e` :

| Fichier | SHA-256 |
| --- | --- |
| `quill.js` | `f6157c72ac9b3f51cdead426335688a027b12405d9d6a4daadd38a676b2d7ff2` |
| `quill.snow.css` | `1c7948cd13aa92fac6390319bc1e5e461823da171519d3a768db56164f871636` |
| `LICENSE` | `395c12b616d6f58238b4be39284d4d9221b58dd6e1f1e34d9ab537e34abbb022` |

La recette Chromium préliminaire a chargé l'inventaire et ouvert le ticket initial avec l'éditeur local.

## Recette groupée et réserves

- Node 24.22.3 : `node --test tests/{convergence-v26,users-*,parc-v1,d3-core-v1}.test.mjs` sous Bash, 41 tests. Liens réciproques, homonymes, références historiques, Wi-Fi, comptes et session AGDLP, refus et annulation de retrait, périmètres élève/TP, reprise atomique et Delta.
- Trois vérifications natives isolées : `node --test --test-name-pattern='V26 :' tests/assembly-network-vpn-v1.test.mjs` pour la révocation ciblée, `node --test --test-name-pattern='A3\.2a' tests/assembly-storage-v1.test.mjs` pour la protection USB et `node --test --test-name-pattern='Dissolution HS confirmée' tests/storage-layout-v2.test.mjs` pour le stockage RAID. Les scénarios des campagnes réseau précédentes n'ont pas été rejoués.
- Chromium groupé : `node tests/browser-convergence-v26.mjs` avec Playwright et le banc servi sur le port 3000. Parcours complet à 1440 × 900 en clair et 390 × 844 en sombre. AGDLP natif, navigation, brouillon conservé sur refus câblé, associations, photo WebP, description et suivi enrichis, image locale, rejet HTML externe, actions D3, export et restauration. Contrôle du chargement local, du débordement horizontal et des erreurs navigateur. `CHROMIUM_PATH` permet d'utiliser un Chromium système.
- R05 : le moteur conserve les protections USB montée et grappe RAID. Un équipement déclaré dans la configuration Identity Access doit également être retiré de cette configuration par le concepteur du TP. Le retrait isolé est refusé avec retour à l'état antérieur.
- Comptes : les références Windows locales et de domaine utilisent le moteur, le propriétaire et l'identifiant natifs. Le VPN nomade sélectionne un compte par login dans la configuration du routeur, et la messagerie expose l'identité de boîte sous forme d'adresse. Aucun identifiant de compte stable indépendant d'un renommage n'est confirmé par les API raccordées. Ces deux liens restent réservés.
- D3 : les transitions N1/N2 et les conditions de clôture restent celles du module validé et des habilitations injectées. Le banc permet de tester les deux rôles et l'issue d'impossibilité. Le contrat C2 garde la main sur les règles propres à un TP.

## Publication

Le [banc V26 en ligne](https://c2-banc-convergence-fonctionnelle-v26.russetlake65536.chatgpt.site/recette-convergence-fonctionnelle-v26/) est publié dans un Site statique en accès propriétaire. Son contenu provient du commit R2D3 `bf8dfaac7a39b06093de1d81d6d5cf8a5029b9d5`. Les fichiers applicatifs sont issus de Git, dans le répertoire de recette isolé et ses dépendances. Les distributions autonomes et les workflows hérités sont inchangés.

Le 7 décembre 2026, le contrôle HTTPS authentifié a retourné HTTP 200 pour l'entrée du banc, le fichier de révision et les deux ressources Quill. Les empreintes des ressources hébergées correspondent aux fichiers de C2. Chromium a ouvert l'inventaire, la fiche du ticket initial et l'éditeur depuis le Site. La recette groupée a été rejouée sur la distribution statique exacte avant clôture. Le contrôle HTTPS a vérifié le certificat avec le client système. Le Chromium de recette du Site a utilisé une exception locale de vérification du certificat de l'environnement Cloud.

Les développements ont été publiés par lots sur `feat/v26-parc-users-d3` (`6a19a77`, `9d99df2`, `bf8dfaa`). Les commits intermédiaires `2ddd024` et `12f2987` ont été repris dans la convergence. Aucune PR, aucune fusion dans `main`, aucun crédit payant engagé.

## V1.0.1 : ergonomie Quill

Suite à la recette humaine V1.0.0 terminée, correction exclusivement graphique : pictogrammes 15 px, boutons 25 × 26 px (30 × 32 px sur pointeur tactile), groupes compacts et contrôles harmonisés avec les variables de thème C2. Barre repliable sur plusieurs lignes, aucun outil retiré. Version affichée et CSS versionné. Aucun moteur ni bibliothèque Quill modifié. Recette visuelle de cette correction non exécutée.
