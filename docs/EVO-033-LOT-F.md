# EVO-033 • Lot F • Recette transversale V1.1

**Validation suspendue sur F3.** Les deux importateurs C² acceptent une correction obsolète en première génération. La recette renvoie volontairement le code 1 tant que la valeur change dans ces contre-essais.

## Rejouer hors installation

Base R2D3 `a7b4287d`, C² [PR 99](https://github.com/chaoli22000bzh/C2/pull/99) au commit `01339782da0dd281189dca96f6e324690829471c` incluant la PR 98. Environnement de recette avec Bash, Node 24, PHP CLI 8.4, PDO SQLite, mbstring, ctype, zip et proc_open. Depuis la racine R2D3, fournir le dossier contenant les scripts PHP de confiance et le parc initial local.

```bash
node --test tests/*.test.mjs
bash tests/lot-f.sh /chemin/C2 /chemin/CyberNet-1.0.6-D3-02-Impression-Scanner-V01.json
```

Le script crée des états R2D3 complets, les réouvre et lance les scripts PHP dans un répertoire temporaire privé. Aucune donnée d'élève requise. Chaque cas comporte une copie rendue et un témoin sans nouvelle action. Les copies sont initialisées dans une base de test, avec dépôt par `c2_parc_depot` et finalisation préparée par le banc. Les contrôleurs individuels et collectifs produisent les JSON comparés. Le banc vérifie aussi l'exclusion des copies non rendues.

Les contrôleurs sont copiés sans modification. La session professeur et le schéma minimal sont fournis par le banc. Pour les imports, l'adaptateur PDO traduit les requêtes propres à MariaDB et retire FOR UPDATE. La concurrence, le parcours HTTP de séance, la création de deux remises successives via l'interface et les copies d'élèves en classe restent hors de cette recette. Aucun changement de P2/H1 ou du moteur.

## Résultats

- Suite Node existante, 1 381/1 381. Recette ciblée, 20/20 avec l'ancien parc.
- Neuf parcours et neuf contre-essais, un second mode de confidentialité, un cas CyberNet avec deux copieurs et une copie initiale sans trace. Les 21 paires d'exports ont un bloc parc identique à références égales.
- Sur 131 détails natifs nouveaux, 128 sont projetés dans chaque format. Les trois exclusions sont signalées et ne doivent jamais être créditées à l'élève.
- Le comparateur détecte 100/100 anomalies injectées en mémoire sur les 20 cas avec trace. Détail retiré, auteur absent, remise différente, séquence doublée et perte à la reprise. Ces contrôles appartiennent au banc de recette.
- F1. Après une erreur suivie d'un bon envoi, les deux livraisons restent distinctes. Les champs strict et disclosed expliquent le verdict pédagogique dans les deux exports.
- F2. Le parc CyberNet initial sans chronologie conserve son état et ses limites. Revue manuelle requise. Aucune injection de détail sur cette copie. La recette séparée avec activité sur MFC01 et MFC02 restitue 10/10 détails.

| Situation | Contre-essai | Résultat observé |
|---|---|---|
| DHCP | Ancien travail repris automatiquement | Aucun nouveau test démontré |
| Spouleur | Deuxième redémarrage sans nouveau test | Premier succès invalidé pour la démarche |
| File | Pause et reprise collectives | Document 1 imprimé, gestes individuels non démontrés |
| PDF | Seule la page 1 est ouverte | Réussite technique seule |
| Refus | Enregistrement réussi avant le premier refus | Démarche non démontrée |
| USB | Éjection par un tiers | Détail exclu avec acteur incohérent |
| SMB | Chemin fractionné et ancien document ouvert | Dépôt refusé, ouverture antérieure non confirmée pour la mission |
| Messagerie | Mauvais destinataire puis bon envoi | Démarche refusée en mode bloquant, admise en mode informatif |
| Cloud | Ouverture de l'homonyme dans Archives | Dépôt réussi, lecture de la nouvelle pièce non démontrée |

Pour SMB et Cloud, le fichier ancien existe avant le début de la mission. Le projecteur écarte la consultation faute de dépôt correspondant dans la nouvelle trace. Il signale `r2_preuve_033_non_confirmee`. La projection ne permet pas de reconstituer ces deux consultations en détail.

## F3 • À transmettre à Intégration

La recette crée deux dépôts distincts pour la même copie en génération 1. Elle vérifie que seule la référence de remise change, puis propose une correction avec les références sous la clé `references` de chaque correction. Cette clé de test reprend les valeurs de `parc.references`. Aucun nouveau contrat de retour n'est imposé. Les valeurs 12 et 15 représentent les niveaux d'un critère fictif, sans calcul de moyenne.

| Correction | Attendu | Individuel | Collectif |
|---|---|---|---|
| R-02 courante | 15 | 15 | 15 |
| R-01 sur R-02 | 12 | 15 | 15 |
| Autre référence de copie | 12 | 15 | 15 |
| Génération 2 annoncée sur génération 1 | 12 | 15 | 15 |
| Retour de génération 1 sur génération 2 | 12 | 12 | 12 |

Dans les deux importateurs, `c2s_grade_target` reçoit une génération attendue nulle et le mode import. La protection historique de génération 2 agit déjà. Pour le retour référencé, vérifier côté serveur la copie, la génération et le dépôt finalisé courant dans la transaction avant toute écriture. Préserver la note et les commentaires sur refus. Définir avec Intégration le traitement des corrections historiques sans références, puis rejouer sous MariaDB, y compris un lot mêlant des corrections valides et obsolètes.
