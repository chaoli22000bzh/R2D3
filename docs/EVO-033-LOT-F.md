# EVO-033 • Lot F • Recette transversale V1.1

**F3 levée sur la PR C² #100.** Les deux importateurs conservent le niveau et les commentaires existants en cas de correction obsolète. La recette complète du lot F se termine avec le code 0.

## Rejouer hors installation

Banc R2D3 `9def1e81`, C² [PR 100](https://github.com/chaoli22000bzh/C2/pull/100) au commit `e03704b18869ce43d93d40f99849b37b123f1329` incluant les PR 98 et 99. Environnement de recette avec Bash, Node 24, PHP CLI 8.4, PDO SQLite, mbstring, ctype, zip et proc_open. Depuis la racine R2D3, fournir le dossier contenant les scripts PHP de confiance et le parc initial local.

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

## F3 • Contre-validation du retour de correction

La recette crée deux dépôts distincts pour la même copie en génération 1. Elle vérifie que seule la référence de remise change, puis propose une correction avec les références sous la clé `references` de chaque correction. La PR 100 exige les trois valeurs de `parc.references` pour chaque correction avec dépôt R2D3. Les valeurs 12 et 15 représentent les niveaux d'un critère fictif, sans calcul de moyenne.

| Correction | Attendu | Individuel | Collectif |
|---|---|---|---|
| R-02 courante | 15 | 15 | 15 |
| R-01 sur R-02 | 12 | 12 | 12 |
| Autre référence de copie | 12 | 12 | 12 |
| Génération 2 annoncée sur génération 1 | 12 | 12 | 12 |
| Retour de génération 1 sur génération 2 | 12 | 12 | 12 |

Les 10 contrôles passent. Sur la PR 99, les trois cas de référence erronée en première génération avaient remplacé la valeur 12 par 15 dans les deux modes. Sur la PR 100, seule la correction courante est appliquée.

Les scripts C² `exports033.php` et `exports033be.php` passent. Un rejeu complémentaire des 37 cas de `tests/preuves-01/retour033.php` adapté localement à SQLite donne zéro écart. Cela couvre notamment le rejet intégral des lots mixtes dans les deux ordres, les commentaires, les références manquantes, les archives et les TP historiques sans parc. Les deux schémas de retour passent aussi.

Le test de verrouillage entre deux connexions MariaDB est distinct de ces 37 cas. Intégration le signale réussi sur la PR 100. Il n'a pas été rejoué ici car l'environnement local a refusé la création du socket MariaDB.
