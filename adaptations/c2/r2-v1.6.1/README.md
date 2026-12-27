# R2.6.1 · Appartenance au domaine et unité des ordinateurs

**Candidat testé localement, sans déploiement.** Version `30.1.0+c2.r2v1.6.1`, dérivée de [R2 v1.5](https://github.com/chaoli22000bzh/R2D3/tree/8eac8b6aa6f1f0e59a0386540984cf957548caad/adaptations/c2/r2-v1.5). Les sources officielles 30.1.0 et le moteur Identity Access restent intacts. Le constructeur ajoute une lecture à l’assemblage de l’adaptation C² et actualise son manifeste. Il conserve le format des sauvegardes, P2/H1 et la collecte v1.5.

## Contrat pour EVO-007

Depuis la session active de la console AD, utiliser le même objet assembly que pour les autres consultations.

```js
const result = assembly.query({
  type: "identity.query",
  request: {
    type: "domain.machineMemberships",
    sourceMachineId: assetId,
    actorSessionId: session.id
  }
});
```

La source est le poste sur lequel la session d’administration est ouverte. La cible se retrouve par son identifiant dans la réponse. Vérifier `result.success === true` avant de lire `result.data.items`. Exemple de lignes du parc de recette :

```json
[
  {"machineId":"asset-7","joined":true,"ouId":"ou-1"},
  {"machineId":"asset-11","joined":true,"ouId":null}
]
```

| État | Affichage attendu |
|---|---|
| joined vaut true, ouId renseigné | Résoudre l’unité par ou.list et son parent par parentId. Si introuvable, indiquer « Unité indisponible ». |
| joined vaut true, ouId vaut null | Racine du domaine |
| joined vaut false | Hors domaine. ouId vaut null, même si le moteur garde une ancienne affectation. |
| Machine absente de la réponse ou lecture refusée | Emplacement inconnu. Ne pas déduire une sortie du domaine. |

Utiliser asset.list pour le nom. Le périmètre suit identity.machine, sans imprimantes ni doublons. Une machine reconnue sans appartenance enregistrée est hors domaine. La requête ne renvoie ni noms de comptes ni profils.

La session doit être active sur la source. Les droits d’administration du domaine sont vérifiés par identity.administration, puis la disponibilité de l’annuaire par domain.status. En cas de refus, la réponse contient success à false et un code sans inventaire. Codes possibles : invalid_query, session_invalid, administrator_required, domain_not_configured, domain_controller_unavailable et domain_status_unknown. Si le service Identity est absent ou si la version ne connaît pas la requête, traiter unsupported_query comme une lecture indisponible.

Après une commande, une reprise ou un changement du parc, relire les données. Conserver la sélection par machineId tant qu’elle reste valide. Vider les indications devenues obsolètes en cas de perte de session ou de droits. Aucune commande automatique de déplacement ou de rattachement. Les règles existantes de sortie et de retour restent celles du moteur. La nouvelle lecture ne remplace pas les contrôles sur les commandes.

## Construction et recette reproductible

Depuis la racine de cette branche avec Python 3.9+ et Node.js 20+, choisir un dossier de sortie neuf hors du site web.

```sh
python adaptations/c2/r2-v1.6.1/construire.py --sortie sortie61
node --check sortie61/30.1.0/src/assembly-v1.js
node adaptations/c2/r2-v1.6.1/recette.mjs sortie61
```

Le constructeur vérifie la référence v1.5 avant d’insérer la lecture. Il contrôle les 240 ressources, dont 238 inchangées. Le module et le manifeste sont les deux seules ressources remplacées. Aucun serveur requis.

Le premier parcours teste le moteur CyberNet livré avec une simulation de la sélection des machines et des autorisations de l’assemblage. Il vérifie notamment l’annuaire indisponible, la machine sans affectation, l’absence d’alias avec l’état natif et le refus de retour sans droits locaux.

Pour exercer aussi l’assemblage réel, passer en second argument le JSON local du parc de recette CyberNet R2 initial, hors dépôt (SRV-FICHIERS asset-10, PC02 asset-7, deux contrôleurs, deux multifonctions, comptes account-1, account-2 et account-5). Les manipulations restent en mémoire.

## Résultats du 27 décembre 2026

- Deux parcours Node réussis. Dans le parc réel de recette, cinq ordinateurs ou serveurs éligibles, deux multifonctions exclues. Tests de session, refus utilisateur standard et administrateur local, affectation, racine, restauration, sortie et retour avec attribution locale préalable.
- Essai complémentaire du candidat dans l’hôte fonctionnel v1.5 sous Chromium et Firefox avec remise simulée en mémoire. Même état d’assemblage et mêmes traces avant et après lecture, aucune notification, révision stable.
- Syntaxe JavaScript et PHP vérifiée. SHA-256 du paquet local parc-3010.php : `ef72fd0bf5f5c34b699cdd578ff9bd46a145194cb2e64c22e3e487fab4f0b71f`.

Le raccordement visuel à EVO-007, la recette sur serveur et les preuves détaillées d’imbrication et d’unités restent séparés de cette livraison. Aucune activation dans C².
