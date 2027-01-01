# EVO-033 • Originaux • O2

Suite du [contrat O1](EVO-033-ORIGINAUX-O1.md) au commit 9e83a88d. Les parcs sans scanOriginals conservent leurs circuits de numérisation. Pour les appareils activés, O2 ouvre la lecture locale dans **Manipulations physiques > Originaux et support USB**. Les départs historiques restent protégés contre une transmission sans lecture. Les destinations et le suivi pédagogique des consultations attendent les lots suivants.

## Définir les contenus

La version 1 accepte toujours les définitions O1. Sur chaque appareil, le champ facultatif documents renseigne les contenus référencés par les faces front ou back. Exemple pour front égal à bl-1042.

```json
{
  "documents": [{
    "id": "bl-1042",
    "title": "BON DE LIVRAISON",
    "issuer": "CyberNet • Rennes",
    "recipient": "Service informatique",
    "date": "12/11/2026",
    "rows": [["SW08", "Commutateur 8 ports", "1"], ["RJ45", "Cordon réseau 2 m", "8"]]
  }]
}
```

Les identifiants sont uniques dans le catalogue. Chaque document contient au plus dix lignes de trois chaînes (référence, désignation, quantité), avec 100 caractères au plus par champ. Une référence sans fiche conserve un formulaire générique avec sa référence. Une face null sans contenu opposé produit une page blanche. Aucun fichier externe ni connexion Internet.

## Acquisition

La commande d'assemblage winprint.acquire cible le scanner. Exemple de params à compléter à partir de la requête winprint.originals.

```json
{
  "revision": 0,
  "settings": {"source":"adf","color":"Auto (Coul./N&B)","dpi":300,"size":"A4","format":"PDF","sides":"Recto verso"}
}
```

- Le moteur vérifie l'appareil en service, son alimentation, la révision, le support, le format, la résolution et le duplex. En cas de refus, les originaux et la dernière acquisition restent intacts.
- La vitre lit la face inférieure et garde la feuille. À vide, elle produit une page blanche. Un chargeur vide refuse le départ.
- Le chargeur lit les feuilles dans l'ordre O1. Chaque première face dépend du modèle et du sens de chargement. En duplex, la face opposée suit immédiatement, même vierge. Les feuilles rejoignent la sortie dans l'ordre, sans modifier les précédentes.
- Le passage complet est une transaction unique. L'interface anime les feuilles successivement. Fermer la fenêtre pendant cette restitution ne crée pas une demi-acquisition. Aucun arrêt intermédiaire ou bourrage simulé.
- Le dernier travail réussi est conservé dans assembly.modules.scanOriginals.devices[].last (revision, settings, input). La lecture suivante réussie le remplace. La requête winprint.originals expose document et ses pages, indépendamment des gestes ultérieurs. Le rendu canvas est un aperçu local paginé et agrandissable. Sa résolution est plafonnée pour limiter la mémoire. Il ne constitue pas un fichier PDF, JPEG ou TIFF transmis.

## Contrat detail033 V2 pour Intégration

Pour l'action winprint.acquire, conserver l'enveloppe r2 existante et lire detail033. Exemple abrégé des nouveaux champs pour trois bons placés à l'envers dans le chargeur Canon.

```json
{
  "version":2, "operation":"acquire", "scanner":"asset-8", "actorId":"user-1",
  "before":{"revision":0,"plate":[],"adf":[-1,-2,-3],"desk":[],"output":[]},
  "after":{"revision":1,"plate":[],"adf":[],"desk":[],"output":[-1,-2,-3]},
  "settings":{"source":"adf","color":"Auto (Coul./N&B)","dpi":300,"size":"A4","format":"PDF","sides":"Recto"},
  "automatic":{"feed":[-1,-2,-3]},
  "pages":[-1,-2,-3], "quality":["showThrough","showThrough","showThrough"],
  "success":true, "changed":true
}
```

Dans before, after et automatic.feed, le signe exprime la face visible. Dans pages, il exprime la face **lue**. Les valeurs sont les indices du catalogue sheets à partir de 1, positifs pour front, négatifs pour back. Zéro désigne la vitre vide. quality utilise le même ordre de pages (readable, showThrough ou blank). Le rendu par transparence reprend en miroir les caractères de l'autre face avec opacité, grain, éclairage irrégulier et plis discrets. Aucun verdict documentaire dans l'interface élève.

Attribuer le lancement seulement à l'acteur confirmé par le contexte hôte. Le transport automatique des feuilles ne démontre aucun geste manuel. success signifie acquisition terminée, sans garantie de lisibilité, de remise ni de résolution. Un refus métier conserve code et les deux états identiques. Une trace limitée conserve la sémantique O9. La restauration vérifie aussi le dernier travail documenté et ses pages. Aucun changement de P2/H1 ou du projecteur C².

## Recette indépendante

1. Reprendre le jeu de tests/originals-fixture.mjs. Lancer la lecture des trois bons sans manipulation. Vérifier trois versos diffus puis récupérer la première feuille sur la vitre.
2. Lire la vitre, constater le recto lisible, retrouver la même feuille sur place. Réunir les trois sur le plan de travail, retourner puis inverser l'ordre et recharger. Relire les trois rectos, exporter et réimporter.
3. Vérifier séparément la vitre vide, le chargeur vide, le duplex, un modèle à lecture inférieure, les réglages refusés et une copie dont les pages contredisent la preuve.
4. Exécuter node --test tests/originals.test.mjs et node tests/originals-browser.mjs (Playwright, Chromium et Firefox). Le contrôle navigateur compare aussi les pixels du blanc, de l'imprimé et du verso dans les deux thèmes. Pour la suite générale, exécuter node --test tests/*.test.mjs et le workflow G5.

## Reprise après plusieurs acquisitions (O11 et O12)

Chaque lecture réussie disposant d'un détail est contrôlée dès son passage dans le journal. Le moteur reconstitue les faces, la qualité de chaque page et l'entraînement à partir des positions antérieures, du sens de lecture et des réglages. Il conserve séparément la comparaison du dernier travail avec la copie. Une lecture ultérieure, même limitée, ne dispense pas de contrôler les précédentes.

Pour le chargeur, la sortie attendue conserve d'abord les feuilles déjà présentes, puis toutes les feuilles entraînées dans leur ordre et leur orientation. Le chargeur se vide. La vitre et le plan de travail restent inchangés. Sur vitre, les quatre supports restent identiques. Une inversion manuelle documentée après la lecture reste autorisée.

Ces contrôles de cohérence s'appliquent à l'import autonome et à la reprise par l'hôte. Ils ne garantissent pas l'authenticité d'une réécriture cohérente de l'ensemble des données.
