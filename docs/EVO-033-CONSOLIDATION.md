# EVO-033 • Candidat final du 2 janvier 2027

Référence du moteur [89dbf61c](https://github.com/chaoli22000bzh/R2D3/commit/89dbf61c347e4df6e22501603af4144ce2b8914c). Ce commit de consolidation met uniquement la documentation à jour. La branche C² associée est `integration/evo-033-finale-v08`. Aucun déploiement.

Consulter le [bilan technique EVO-033](EVO-033-BILAN-TECHNIQUE.md) pour le périmètre complet, les preuves et les contrôles restant en séance.

## Périmètre vérifié

- [Canon Services V1.0.1](EVO-033-CANON-SERVICES.md) avec S1 à S4, [Canon V1.5.1](EVO-033-CANON-V151.md), lectures successives R6, originaux O1 à O4 et [Brother V1.1 avec R21 Auto](EVO-033-BROTHER-R21-AUTO.md).
- Sur 89dbf61c, 1 486 tests Node réussis. Sur CyberNet V07 et V08, huit parcours Services sous Firefox et Chromium, en thèmes clair et sombre, dont 272 contrôles SMTP. Contrôles Outlook et reprise autonome réussis.
- Sur le portail C² isolé, Alex N1 a modifié MFC02 depuis la fiche et les composants. La capacité, la destination SMB et le serveur SMTP persistent après reprise. Une politique de refus simulée bloque les écritures. L’export distingue le rôle imposé d’un acteur incohérent.
- Le passage à la vitre seule exige une définition et un historique compatibles. Sur V08, vider le chargeur de MFC02 ne suffit pas. Sur un cas adapté à la vitre sans acquisition ADF, les capacités 0, 100 et 200 ont été vérifiées après réimport. La capacité ne prouve pas la référence commerciale.

## Limites de diffusion

Conserver le contrat detail033 V2 et les références R21. [R19 est levée sur le parcours Brother documenté](EVO-033-IMPRESSION-R16-R21.md). R20 reste reportée. D302-07 et la notation restent à vérifier avec le paquet approuvé en séance. Attendre la décision de Charles avant fusion ou installation.

## Historique de la consolidation des originaux


Candidat au 1 janvier 2027, sans fusion dans main ni installation NAS.

Source validée : 279208494f3e7d165b36d4b119b24bb5ab3298a6 (O15 levée). Base main : 77c49494e2aaf06d4f9aaa145f7efd5eb8eed5b0.
Les deux commits concurrents de main sont préservés : les deux tests storage sont identiques et toutes les 326 entrées de l'importmap de main sont conservées ; trois entrées Originaux s'y ajoutent.

Référence de recette source : 1 440 tests Node, G5, 78 tests ciblés et contre-essai indépendant O15 PASS. Convergence de 13 scénarios C² avec les verdicts techniques, documentaires et de démarche. Le candidat doit passer sa propre CI avant toute fusion.

Contrats O1 à O4 : docs/EVO-033-ORIGINAUX-O1.md à O4.md. Aucun changement P2/H1. La qualification d'une preuve absente reste indéterminée. La note et la recette en séance réelle relèvent du professeur.
