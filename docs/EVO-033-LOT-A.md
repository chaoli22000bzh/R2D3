# EVO-033 • Lot A • Imprimantes Windows

Branche de travail issue de 67bde39e. Référence graphique V1.3. Ce lot porte sur les installations du poste, sans spouleur Windows, page de test ni acquisition scanner. Le moteur d’impression du périphérique et ses commandes restent en place.

## Relecture dans le parc autonome

Importer le parc CyberNet-1.0.6-D3-02-Impression-Scanner-V01.json en local. Ouvrir le bureau Windows de PC01, puis Imprimantes et scanners ou Démarrer > Paramètres. Le nouveau composant utilise le gestionnaire de fenêtres hébergées, sans bureau secondaire. Aucun accès à une imprimante physique.

1. Ajouter manuellement une imprimante sur une adresse libre avec un pilote Canon. Dans Propriétés > Ports, relever le nom du port et son adresse.
2. Configurer la destination sur 192.168.10.61, TCP 9101. Vérifier l’absence de réponse. Corriger le numéro en 9100, interroger et appliquer. Le modèle identifié est Brother HL-L5210DN, le pilote reste Canon et le nom du port reste inchangé.
3. Ajouter un port, sélectionner une autre ligne, changer d’onglet. Distinguer « Utilisé », « Sélectionné » et « À appliquer ». Annuler puis rouvrir. Une modification provisoire ne doit pas être enregistrée. Un port encore utilisé ne peut pas être supprimé.
4. Ajouter MFC01 avec son pilote et sélectionner A3. Essayer aussi le pilote monochrome. Vérifier les préférences et la distinction entre suppression locale et suppression du matériel.
5. Contrôler un second poste et la reprise de la sauvegarde. Sur les bureaux distants gérés par le contrôleur d’accès, installation, suppression et propriétés nécessitent une session administrateur. Les autres actions restent soumises aux droits du scénario.

## État conservé

Le module facultatif assembly.modules.windowsPrinters est indexé par identifiant de poste. Son absence donne une liste vide, sans installation implicite. L’ancien JSON reste inchangé à la simple ouverture. Pour préparer une panne, installer sur le poste, modifier le port, appliquer puis exporter le parc autonome. Exemple de valeur pour un poste, à adapter au parc.

```json
{
  "version": 1, "auto": false, "defaultId": 1, "lastId": null, "next": 2,
  "ports": [{"name": "IP_ancienne", "ip": "192.168.10.199", "number": 9100}],
  "devices": [{
    "id": 1, "name": "Bureau", "driver": "Brother HL-L5210DN", "port": "IP_ancienne",
    "prefs": {"format": "A4", "orientation": "Portrait", "mode": "Noir et blanc", "duplex": "Recto simple"}
  }]
}
```

Le nom du port désigne la configuration locale. La cible dépend de l’IPv4, des interfaces, de la connectivité simulée et du service RAW 9100. Le pilote ne détermine jamais l’identité physique. Le catalogue pédagogique couvre les trois modèles de la maquette et un pilote générique. Les capacités des autres modèles restent conservatrices.

La première installation devient le choix par défaut. Une soumission existante print.submit acceptée met à jour lastId lorsque la destination correspond à une seule installation locale. En mode automatique, defaultId suit lastId. Une destination ambiguë laisse les deux références inchangées. Aucun travail n’est créé lors d’une consultation, d’une modification ou d’une interrogation.

## Preuves et reprise par Intégration

Lire pedagogicalTrace.entries[].r2.detail033 dans le dépôt natif. Conserver la séquence, l’origine, la cible (poste), le contexte de copie et l’issue. L’identifiant d’installation est local au poste.

| Action | Interprétation |
| --- | --- |
| winprint.view | Page consultée, installation et port enregistrés si applicables. Aucune conclusion sur la compréhension. |
| winprint.probe | Adresse, numéro TCP et résultat du moteur, y compris un échec. La sonde peut viser un brouillon. |
| winprint.install, remove, properties, preferences, default, automatic | Comparer before et after, les ports modifiés, le pilote, les préférences et le défaut. Exiger une issue réussie et changed vrai. |
| print.submit | Si la correspondance est unique, lastUse complète detail295. Ce résultat ne prouve pas une impression terminée. |

Une sonde échouée peut être enregistrée comme commande traitée. Contrôler outcome.status et le résultat métier. Ne pas noter automatiquement une preuve absente, limitée ou contradictoire. Une relecture du même port ne prouve pas une intervention. Les limites de taille des traces existantes s’appliquent.

Le chat Intégration doit inclure les deux nouveaux modules JS dans son paquet, valider la projection PHP de detail033 avec filtrage des libellés, vérifier les exports individuels et collectifs, les anciennes copies, le delta, la reprise, la remise et le retour de note. P2/H1 ne changent pas. Ne pas ouvrir un nouveau parc enrichi dans un ancien moteur qui impose une liste stricte de modules.

## Recettes reproductibles

Depuis la racine, Node et Playwright avec Firefox et Chromium installés. Les variables FIREFOX_PATH et CHROMIUM_PATH permettent de préciser les exécutables. Le banc navigateur monte le bureau, le moteur et l’hôte fonctionnel locaux sur le parc fourni, avec un acteur N1 et un dépôt simulé. Il ne valide ni le portail PHP ni une séance réelle.

```sh
node --test --test-concurrency=4 tests/*.test.mjs
node tests/windows-printers-browser.mjs /chemin/CyberNet-1.0.6-D3-02-Impression-Scanner-V01.json
```
