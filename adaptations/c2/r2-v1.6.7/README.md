# R2.6.7 RC1 · Raccordement des cinq lots EVO-007

Le [dossier validé](https://github.com/chaoli22000bzh/R2D3/blob/dec8a62c2e86614c30b8a905f5e6ced69b56ad03/adaptations/c2/evo-007/CONSOLIDATION.md) fournit Active Directory RC1, Gestion de l’ordinateur RC1.1, NTFS RC1, SMB RC1 et Explorateur commun RC1.1. Utiliser le commit dec8a62c2e86614c30b8a905f5e6ced69b56ad03 pour EVO. La base d’intégration est R2.6.6 avec les acquis R2.6.5.

## Construction de test

Python 3.10+, Node 24, Playwright et ses deux navigateurs. Utiliser une seconde copie locale au commit graphique indiqué, désignée par EVO. Exécuter depuis la racine du dépôt d’intégration. OUT désigne un dossier temporaire vide hors dépôt. BASE désigne le fichier initial local de R2-TEST-AD01. CHROME_BIN permet de préciser un exécutable Chromium.

```sh
D=adaptations/c2/r2-v1.6.7
(cd "$D" && sha256sum -c SHA256SUMS.txt)
python "$EVO/adaptations/c2/evo-007/lot4/construire.py" "$OUT/admin"
python "$EVO/adaptations/c2/evo-007/lot5/construire.py" "$OUT/explorateur"
python "$D/construire.py" "$OUT/admin" "$OUT/explorateur" "$OUT/candidat"
node adaptations/c2/r2-v1.6.6/recette.mjs "$OUT/candidat"
for b in chromium firefox; do
  python "$D/hote.py" "$b" "$OUT/candidat" "$BASE" "$OUT/$b.json"
done
```

La sortie JSON de test contient le parc. La garder hors dépôt. Le constructeur impose les empreintes des trois modules d’entrée et du paquet parent. Cinq scripts de présentation et le manifeste changent. Les 234 autres ressources restent identiques. SHA-256 LF de parc-3010.php généré dans candidat, 41f3a2393d0139ac357c040b30664b251c3f23b3dddbcc9b0567daec1a5ec8b5.

## Accès et vérifications locales

- DC01, Administrer Services de domaine AD DS. L’OU actuelle vient de domain.machineMemberships. Le test déplace asset-7 de ou-1 à la racine et relit sa position.
- SRV-FICHIERS, Administrer Identity Access. Les trois comptes locaux protégés du scénario CyberNet sont identifiés par référence, type et machine. Les contrôles couvrent la console et le raccourci AGDLP historique. Les autres scénarios nécessitent leur propre liste si une protection supplémentaire est requise.
- Administrer Service de fichiers SMB. Le choix de la session cliente est explicite et réservé à l’administration locale de la machine, hors prise en main distante. Les règles de lecteurs et la délégation restent accessibles. Les commandes de test reprennent la traçabilité R2.6.6.
- Explorateur du bureau, propriétés de Comptabilite. Le passage du partage en lecture seule désactive la création côté client. Les copies entre Stockage et Identity Access restent hors périmètre.

Chromium et Firefox ont validé ces parcours et la reprise en mémoire. Les contrôles USB complémentaires ont confirmé la priorité au support monté après reprise, la nouvelle réserve après éjection et le blocage des manipulations physiques à distance. Les tests Node R2.6.5 et R2.6.6 passent. Les contrôles serveur restent à effectuer selon la [fiche C²](https://github.com/chaoli22000bzh/C2/blob/integration/r2-v1.6.7/docs/R2_6_7_RECETTE.md).

## Retour arrière

Le banc est isolé. Pour le retirer, fermer ses navigateurs et écarter uniquement ses sorties temporaires. Pour retrouver les ressources de référence, lancer le constructeur de R2.6.6 vers un dossier neuf et vérifier le SHA-256 7c7735447ce1eb020cec9bf032e01abd02c94da099b780448ae015d4c575a719. Aucun fichier serveur à restaurer à ce stade. Avant toute future installation autorisée, sauvegarder les originaux effectivement présents et leurs empreintes, hors séance. En cas d’échec, restaurer uniquement ces originaux et comparer leurs empreintes. Ne pas substituer un paquet théorique aux originaux du serveur.
