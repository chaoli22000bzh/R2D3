# Connecteur R2 pour C² · 30.1.0+c2.r2v1.5

Référence de l’intégration validée le 26 décembre 2026 sur le NAS de développement. La [recette C² et les fichiers serveur](https://github.com/chaoli22000bzh/C2/tree/integration/r2-v1.5/integration/r2-v1.5) accompagnent cette adaptation. La version officielle 30.1.0, les sources principales de R2D3 et la conception EVO-007 restent séparées.

## Reproduire et vérifier

Depuis la racine du dépôt, avec Python 3.9 ou ultérieur, sans accès réseau ni dépendance externe

```sh
python adaptations/c2/r2-v1.5/construire.py
python adaptations/c2/r2-v1.5/construire.py --sortie parc-3010.php
```

La première commande vérifie l’assemblage en mémoire. La seconde écrit un nouveau fichier local et refuse l’écrasement. Aucune installation. SHA-256 attendu du PHP complet `af05ba2a2d339a19a25303ccf723363b0aa944d55e2f694af584a141d73275b4`.

Le fichier ressources.txt fixe l’ordre et les empreintes des 240 ressources. 232 proviennent de distribution/portails/30.1.0, 8 de sources. Le gabarit parc.php.in conserve le contrôle d’intégrité et les règles de diffusion du portail. Le manifeste local est conservé à l’identique. Son champ localBuild.changed ne recense pas toutes les adaptations historiques. Utiliser ressources.txt pour la liste complète.

## Fichiers à reprendre lors d’une évolution

| Fichier local | Responsabilité |
|---|---|
| assembly-identity-admin-ui-v1.js | Sélections groupe et membre, règles de lecteurs, dossier réel du partage, brouillon conservé pendant les rafraîchissements internes |
| assembly-identity-explorer-ui-v1.js | Consultations explicites du partage et lecture de fichier, sans compter les rafraîchissements |
| pedagogical-trace-v29.js | Collecte bornée des différences, permissions SMB, règles, montage à l’ouverture de session, résultat des accès |
| functional-host-v26.js | Raccordement de la collecte à l’hôte et aux états du parc |
| assembly-network-conflicts-v1.js | Optimisation antérieure de détection de conflits IPv4 conservée |
| manifest.json, host.html, relay.mjs | Manifeste du paquet et relais du portail C² |

## Passage à EVO-007

La conception des cinq lots est [figée au commit be8edaa6](https://github.com/chaoli22000bzh/R2D3/blob/be8edaa67f18b58257b806563bc2d510be4d5358/docs/EVO-007/Transmission/README.md). Le futur développement doit conserver les droits du moteur, la sauvegarde et la reprise, les deux modes de remise et les preuves R2. Garder la distinction entre la règle, le montage dans une session et l’accès effectivement tenté. Préserver la sélection par identifiant et empêcher tout changement implicite de dossier. Afficher les erreurs en français près de l’action, tout en conservant les codes techniques pour l’export. Ne pas enregistrer de codes de connexion ni de contenus de fichiers dans les preuves SMB.

Le futur Explorateur doit distinguer stockage, dossiers Identity Access et ressources réseau. Une règle de lecteur ne rattache aucun dossier à un volume. La recette de l’intégration graphique reste à faire. Cette publication ne lance pas ce développement.
