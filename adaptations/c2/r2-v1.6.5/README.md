# R2.6.5 · AD DS, unités d’organisation et preuves NTFS

Adaptation C² sur la base de [R2.6.2](../r2-v1.6.2) utilisée dans R2.6.4. Le constructeur vérifie le SHA-256 du paquet parent. Trois scripts et le manifeste changent. Les 236 autres ressources sont identiques, y compris le moteur Identity Access. Les consoles EVO-007 restent séparées.

## Correctifs

- Dans les rôles du serveur, la console AD DS s’ouvre sans le second calcul d’éligibilité qui utilisait une variable hors portée. Le contrôle dans serverRoles reste actif.
- Les sélecteurs OU, Parent et Objet conservent leurs identifiants à chaque rafraîchissement de la vue. Si une cible disparaît, le bouton concerné reste désactivé jusqu’au choix d’une nouvelle cible. La sélection visuelle reste locale à la vue. Les affectations sont enregistrées dans le parc.
- Une ligne droit précise le dossier, le principal, le niveau, la transmission, la portée du compte (accountKind) ou du groupe (groupKind) et la source (explicit ou converted). La référence convertie possède un suffixe distinct. Aucun (none) est un niveau valable, sans effet de refus prioritaire.
- La première ligne des opérations d’héritage est heritage_ntfs. Le booléen inheritanceEnabled décrit chaque état. Le champ mode indique l’opération réalisée (preserve, removeInherited ou enable) et accompagne les deux côtés de la comparaison. Les conversions créées ou modifiées suivent dans la même séquence.

Les lignes décrivent des changements stockés. Le calcul des droits effectifs reste assuré par le moteur. Les plafonds de collecte et la protection des identifiants de connexion sont conservés.

## Reproduction hors ligne

Depuis la racine, avec Python 3.9+ et Node 24, dans un répertoire de sortie neuf.

```sh
D=adaptations/c2/r2-v1.6.5
(cd "$D" && sha256sum -c SHA256SUMS.txt)
python "$D/construire.py" --sortie candidat65
node "$D/recette.mjs" candidat65
```

SHA-256 de parc-3010.php en LF : 221ff46e3bd6a4c8b9739cfc6a9c099a736e8f400e8bfecd7ec02e53ce0a94c6.

Le banc complémentaire nécessite Playwright Python avec Chromium et Firefox et le parc initial local de R2-TEST-AD01. CHROME_BIN permet de préciser Chromium. Le dernier argument facultatif reçoit deux états locaux pour la recette PHP. Ces états contiennent le parc complet et restent hors dépôt.

```sh
python "$D/hote.py" candidat65 /chemin/base.json /chemin/etats-neufs
```

L’essai ouvre Services de domaine AD DS sur DC01, affecte Julie, contrôle les sélections et la disparition de cibles, puis exécute les commandes NTFS sur SRV-FICHIERS. Il détruit et recrée l’hôte fonctionnel, compare la chronologie et relit l’affectation du compte. Le dépôt est simulé en mémoire. Aucun accès au NAS.

## Validation C² du 27 décembre 2026

La [recette ciblée](https://github.com/chaoli22000bzh/C2/blob/main/docs/R2_6_5_RECETTE.md) sur le NAS de développement confirme l’ouverture d’AD DS, la conservation des sélections, l’affectation d’un compte et les preuves des droits directs pour les comptes locaux et du domaine. Les deux exports restituent les mêmes données de parc pour la copie testée. Les essais avancés d’héritage restent à confirmer sur NAS lors de l’intégration d’EVO-007.
