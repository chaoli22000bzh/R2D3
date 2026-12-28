# EVO-013 et EVO-014 · Fiche technique et Bureau Windows

La fiche Technique reprend l’IPv4/CIDR de chaque interface disponible dans le détail du matériel. La lecture ne déclenche aucune requête supplémentaire. Les ports sans fonction IPv4 affichent « Sans objet ». Une interface en attente d’adresse affiche « Non attribuée ».

Le Bureau Windows utilise l’animation partagée de diagnostic. Une commande ping donne lieu à une exécution et à une trace de commande dans le dépôt pédagogique de test. Les quatre lignes animées sont une représentation du résultat. Elles ne constituent pas quatre mesures indépendantes. L’animation existante représente les échecs génériques par des délais dépassés. Elle ne permet pas de noter la cause d’un échec ou l’émetteur d’un message ICMP. Le moteur, Perf01 et la projection PHP des preuves restent inchangés.

## Reproduction du candidat

Utiliser le [paquet C² RC2 avant modification](https://github.com/chaoli22000bzh/C2/blob/73aa59df78d70b1a1d71bd4ad8826fe8c3d8e62a/portail/parc-3010.php) en LF. Le constructeur vérifie son empreinte SHA-256 et les 240 ressources, actualise deux modules et le manifeste. Le [constructeur RC2 historique](https://github.com/chaoli22000bzh/R2D3/tree/75b367846cb0887ebdf05465bb98391f5098e632/adaptations/c2/evo-007/rc2) et ses empreintes doivent être utilisés au commit indiqué.

Depuis la racine R2D3, avec Python, Playwright et les deux navigateurs installés, utiliser un répertoire de sortie neuf et le parc initial R2-TEST-AD01 v1.0.0 hors dépôt.

```powershell
$d = "adaptations/c2/evo-013-014"
py -3 "$d/construire.py" ../RC2/parc-3010.php ../lot-reseau
py -3 "$d/recette.py" . ../R2-TEST-AD01/parc/initial.json chromium firefox
py -3 "$d/recette.py" ../lot-reseau/30.1.0 ../R2-TEST-AD01/parc/initial.json chromium firefox
```

SHA-256 du paquet obtenu et publié sur la branche C²
`941686d0cf6a2885f42c20e1ca52dacd4ffe69ed3c9f4e3c47032e62609f60e9`.

## Contrôles locaux du 28 décembre 2026

Chromium et Firefox, en autonome puis avec les ressources extraites du portail et le pont pédagogique en mémoire. Sur PC01, affichage de LAN1 et WIFI1, USB sans IPv4, changements d’adresse statique, attribution et libération du bail DHCP, ping réussi et échoué, ipconfig /all et arp -a. La remise simulée vérifie quatre traces de commande dans le bon ordre et leurs résultats. Aucune séance réelle, aucune validation d’export ou de notation sur le serveur.
