# EVO-007 | R2.6.7 RC2 allégée

Candidat à la contre-validation d’Intégration_04 et à la revue graphique de Charles. Aucun déploiement. La branche de travail est `feat/evo-007-rc2-allegee`.

## Origines et périmètre

- Base autonome `main` au commit `5242ffd862b460cf3ec7bfadbbde0f774ef758e3`. Le point d’entrée reste `index.html`.
- C² au commit `50285e1be72327b113a6d55d4d17decea00452b0` de `integration/r2-v1.6.7`. Entrée obligatoire du constructeur, le paquet parc-3010.php RC1 de SHA-256 `41f3a2393d0139ac357c040b30664b251c3f23b3dddbcc9b0567daec1a5ec8b5`. Pour le régénérer, suivre le [constructeur RC1](https://github.com/chaoli22000bzh/R2D3/tree/50285e1be72327b113a6d55d4d17decea00452b0/adaptations/c2/r2-v1.6.7) avec les lots de `dec8a62c2e86614c30b8a905f5e6ced69b56ad03`.
- Référence V1.1 communiquée `80ee86b18a059bb7fa12a4a0bcd83f09de7997bc`. Reprise sélective de fenetres.js, qualified et de la recherche des sessions dans les étapes 1 et 2. Aucun constructeur cumulatif. G03.2 demeure une maquette séparée.
- Les sept modules applicatifs sont communs. Dans le candidat C², cinq remplacent leurs homologues RC1 et deux sont déjà identiques. Le constructeur actualise également le manifeste. 234 ressources sur 240 restent identiques. Le PHP de distribution, les contrats et la collecte restent sous contrôle d’Intégration_04.

## État fonctionnel

| Lot | Livraison | Limite |
|---|---|---|
| A | Active Directory RC1, Gestion de l’ordinateur RC1.1, NTFS RC1, SMB RC1, Explorateur RC1.1 issus du paquet raccordé. Consultation des appartenances des machines et protections explicites du scénario reprises. | Les huit rôles et les accès historiques restent ceux de RC1. La recette couvre les parcours Windows indiqués. |
| B | Quatre surfaces, huit poignées, titre, double-clic, menu clavier, dimensions bornées et mémoire par façade, machine, session, compte et fenêtre. La zone du bureau tient compte du panneau d’administration. À l’ouverture de Documents, le panneau défile vers le bureau. | Les trois consoles principales restent modales. Les dialogues enfants gardent le comportement RC1. La géométrie est temporaire. |
| C | Comptes qualifiés dans les sélecteurs, la session, les titres et les connexions SMB. Messages français sur les chemins concernés. Suppression des aides scolaires et des codes de résultat affichés dans les parcours repris. | Pas de traduction générale de R2D3. Les commandes historiques de mappage et de délégation restent accessibles. Aucun panneau des étapes 3 à 6. |
| D | Relecture des comptes et sessions de la machine, refus des comptes désactivés ou verrouillés, bouton Reprendre et choix explicite en présence de doublons. Contrôle avant envoi. | Prévention locale dans le formulaire RC1. Les autres chemins d’ouverture et les courses entre clients relèvent de R2.7. Aucun doublon supprimé automatiquement. |

La mémoire des fenêtres est isolée par façade. La fermeture d’une vue retire écouteurs et observateurs. Une session disparue est purgée lors de la relecture. Le point d’entrée réinitialise le contexte lors de la restauration et de la destruction de l’application. Toute autre intégration réutilisant la même façade pour deux copies doit appeler `resetWindowContext(assembly)` avant remplacement, puis remonter les vues. Vérifier ce cas dans C².

## Fichiers modifiés par rapport à main

Dans `src/`, les sept fichiers suivants sont les seuls changements applicatifs.

- `assembly-v1.js` reprend la consultation RC1 des appartenances du domaine, en lecture seule.
- `assembly-app-service-admin-v27.js` reprend le raccordement des protections RC1.
- `general-app-v28.js` raccorde les protections et le nettoyage du contexte.
- `assembly-identity-session-ui-v1.js` contient le gestionnaire mutualisé, les identités et le formulaire historique adapté.
- `assembly-desktop-ui-v1.js` adapte le bureau existant, le redimensionnement et les accès USB à distance.
- `assembly-identity-admin-ui-v1.js` contient les quatre premiers lots et leur branchement.
- `assembly-identity-explorer-ui-v1.js` contient l’Explorateur commun et les propriétés NTFS et SMB.

Dans `adaptations/c2/evo-007/rc2/`, les ajouts sont `README.md`, `SHA256SUMS.txt`, `construire.py`, `recette.py`, `host.js`, `parcours.py`, `resultats.txt`, `preversion.py`, `demarrer.py` et `ESSAI.txt`. Le banc host.js est chargé par Playwright uniquement. Les modules métier ne l’importent jamais.

## Reconstruction et contre-validation

Depuis la racine d’une copie propre du commit candidat en fins de ligne LF. Python 3.10+ avec Playwright 1.62.0, Chromium et Firefox installés au préalable. CHROME_BIN peut indiquer un exécutable Chromium local. Utiliser des destinations neuves hors dépôt. Les commandes ci-dessous sont pour un shell POSIX. Sous Windows, remplacer python par py -3 et développer les chemins.

```sh
D=adaptations/c2/evo-007/rc2
sha256sum -c "$D/SHA256SUMS.txt"
python "$D/construire.py" ../RC1/parc-3010.php ../rc2-test
sha256sum ../rc2-test/parc-3010.php
python "$D/recette.py" . ../rc2-test/30.1.0 chromium firefox
python "$D/parcours.py" . ../Parc-CyberNet-RC2.json
python "$D/preversion.py" . ../rc2-test/30.1.0 ../Parc-CyberNet-RC2.json ../EVO-007-RC2-Autonome.zip
```

Le paquet candidat attendu a pour SHA-256 `1aaeeec15fee0b7f91df2afa5f0a79a0e49a85b85d2c4a3514ca01de88044465`. Le script refuse un RC1 différent. Vérifier à nouveau les empreintes des modules extraits. Ne pas installer le PHP sans décision du coordinateur. Le JSON de démonstration est généré localement à partir des données fictives du dépôt. Ne pas versionner de sauvegarde. Les horodatages du parc et du ZIP peuvent varier.

### Version autonome

Aucune compilation pour Pages. La racine de la branche contient les modules utilisables directement. Pour limiter le serveur local aux ressources de l’application, extraire le ZIP puis suivre [ESSAI.txt](ESSAI.txt). Aucun changement du site public. La préversion remise à Charles porte l’empreinte `4c2854c04b3c8f5071daa92576335684cd346a61358586835288a42a18354fc3`.

### Résultats et réserves

Voir [resultats.txt](resultats.txt). Deux navigateurs, deux racines, deux tailles et deux thèmes donnent 16 parcours sur 16 et quatre démarrages de page. Le banc reprend les gestes de V1.1 sur createConvergence et le scénario CyberNet de référence. Deux sessions admin et une session Julie sur PC01 permettent de tester le cas ambigu et le cas unique. Contrôles de sélection, brouillon local, ouverture des autorisations SMB, huit bords et angles, clavier, restauration, réduction native, nettoyage et égalité de l’export fonctionnel incluant les traces avant et après les gestes de présentation. Ouverture puis fermeture explicites du compte local en fin de parcours. Aucune erreur JavaScript constatée.

En complément, les deux navigateurs ont chargé l’application autonome avec import d’un parc fictif, ouvert Gestion de l’ordinateur puis agrandi l’Explorateur dans le panneau de SRV-FICHIERS à 1024 × 600. Hauteur mesurée de 419 px. Le même essai a réussi après extraction du ZIP sur un serveur Python limité à 127.0.0.1. Aucun appel externe pendant ce parcours.

Le banc utilise les ressources C² extraites et l’hôte fonctionnel en mémoire. La version autonome locale a été assemblée sur le périmètre de fichiers de la distribution, avec les modules de main et les sept modifications. Aucun essai PHP réel, NAS, pont P2/H1, GitHub Pages public, R2-TEST-AD01 privé ou changement de copie entre deux élèves. Les exports C² réels, la collecte R2.6.6, les anciens parcs, les huit cycles de rôle, les restrictions distantes et les fonctions D3 restent à vérifier en intégration selon le risque. Le moteur et les traces propres à chaque cible conservent leurs versions respectives. Aucun portage de la collecte C² dans le site autonome. Pas de GPO, de refonte du bureau, de généralisation du multifenêtre ni de moteur R2.7.

### Retour arrière

Fermer le serveur local avec Ctrl+C et supprimer le dossier d’essai après export éventuel. Pour la branche, revenir dans une copie distincte au commit de base ou annuler uniquement le commit candidat sur une branche de travail. Côté intégration, conserver le paquet RC1 vérifié. Aucun déploiement à annuler à ce stade. Attendre les deux validations avant toute diffusion.
