# R2D3 autonome · R2.6.7 RC2 avec Perf01

Préversion du 28 décembre 2026 pour validation de Charles sur la branche `integration/autonome-rc2-perf01`. Aucun déploiement public. Le site conserve son entrée `index.html` et ses sauvegardes autonomes.

## Périmètre

- Base de référence de main `5242ffd862b460cf3ec7bfadbbde0f774ef758e3`.
- [RC2 allégée](../../c2/evo-007/rc2/README.md) issue de `75b367846cb0887ebdf05465bb98391f5098e632`. Les cinq lots, les fenêtres, les comptes qualifiés et la reprise locale des sessions sont conservés.
- Commit applicatif `57a251f4e753864f692ced92198b76ede43c2d9c`. Portage de `src/assembly-network-conflicts-v1.js` depuis le paquet C² R2.6.7 RC1. SHA-256 du fichier `b008acb0405598a5d328134eda0d477d7bf813a174a288cb3b22f6b5961741e2`.
- Le calcul des conflits recherche d’abord les IPv4 en double. La vérification des associations Wi-Fi et des liaisons de niveau 2 s’effectue ensuite sur les candidats concernés. Aucun cache persistant.
- Comparaison récursive des deux distributions de recette dans `src/`. 202 fichiers sur 204 identiques. Les différences de `functional-host-v26.js` et `pedagogical-trace-v29.js` préservent la collecte spécifique de C² dans son propre paquet. La version autonome fonctionne sans serveur C².
- La reconstruction locale du candidat PHP avec le constructeur RC2 conserve le SHA-256 `1aaeeec15fee0b7f91df2afa5f0a79a0e49a85b85d2c4a3514ca01de88044465`. Ne pas remplacer le PHP du serveur dans le cadre de cet essai.

## Recette ciblée

Les tests nécessitent Python avec Playwright, Chromium et Firefox. Depuis la racine du dépôt, fournir le fichier initial du parc R2-TEST-AD01 v1.0.0, conservé hors dépôt. Le contrôle utilise une copie en mémoire de ce parc fictif. Il n'écrit pas dans le JSON d'origine.

```powershell
py -3 adaptations/autonome/rc2-perf01/controle.py . "C:\chemin\vers\parc\initial.json"
```

Le contrôle ouvre le site en autonomie sur une origine simulée sans requêtes Internet. Il importe le parc, sélectionne LAN1 trois fois, vérifie son adresse initiale, provoque un conflit avec 192.168.10.22 puis rétablit 192.168.10.20. Il ouvre ensuite une nouvelle page avec le parc initial pour vérifier Identity Access sur SRV-FICHIERS.

| Mesure locale en ms | Chromium | Firefox |
| --- | ---: | ---: |
| Administration de PC01 | 630 | 836 |
| Interfaces réseau | 83 | 134 |
| Sélection de LAN1, trois mesures | 50, 44, 60 | 183, 86, 75 |
| Administration Identity Access | 302 | 374 |
| Ouverture de session du domaine | 1460 | 2057 |

Durées indicatives incluant la commande Playwright, la visibilité du contrôle et deux trames du navigateur. Les deux navigateurs ont signalé le conflit puis retiré l’avertissement. L'Explorateur agrandi sur le parc de démonstration tient dans le panneau à 1024 × 600. Hauteur mesurée de 419 px. Le ZIP privé extrait a aussi été vérifié sur 127.0.0.1 avec le parc complet, sans appel externe.

Le banc RC2 a également réussi les 16 parcours et les quatre démarrages sur les ressources autonomes et celles du paquet C² extrait, sous Chromium et Firefox, en clair et sombre, à 1024 × 600 et 1366 × 768. Ces essais couvrent les fenêtres, les sélections et l'absence de changement de l'état exporté pendant les manipulations graphiques. Ils ne constituent pas une séance sur le NAS.

## Avant publication

Conserver la branche pour la validation graphique et l'essai sur le PC de Charles. Les consoles principales restent modales et la prévention des doublons reste locale. La version publiée de GitHub Pages et le NAS sont hors périmètre. Aucun changement de version de distribution C² ni de contrat de TP.
