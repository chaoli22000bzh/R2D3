# R2-10 Burger King : recette V27

Banc indépendant du commit fonctionnel 4ad454fb256a5aeddbf0bc65217732f4ebdb4fa2. Aucun moteur ni module de production modifié. Les données pédagogiques sont fictives.

## Chargement

- `recette-burger-king-v27/?parc=before` : état avant migration.
- `recette-burger-king-v27/?parc=after` : état après migration.
- Administration > Sauvegardes : choix des deux états et export natif.
- Les erreurs de construction sont affichées, jamais remplacées par un succès artificiel.

## Architecture validée

Trois Livebox conservées, mode routeur avant, bridge après. LAN1 vers GE01 WAN du nouveau routeur, GE02 LAN vers le port historique du switch. Aucun changement de port des PC, serveurs, imprimantes et écrans. Réseaux privés 192.168.10/20/30.0/24, passerelles .1, switches .2, serveurs .10, imprimantes .20, DHCP .100 à .199, bail 24 h. Le DHCP central du routeur de République fournit DNS 192.168.30.10. Maillage complet des trois sites et réseau nomade 192.168.50.0/24. IPv4 WAN calculées à partir des domaines Internet natifs, non copiées des adresses incohérentes du JSON ancien.

## Export de recette

`node recette-burger-king-v27/generate.mjs <dossier-de-sortie>`

Les exports sont produits seulement après construction native, vérification des résultats et restauration. Un échec est un résultat de recette, pas une autorisation de modifier le moteur.

## Recette humaine (à exécuter sur le banc publié)

1. Charger avant migration, contrôler les trois DHCP locaux, les ports, les équipements et l'impression.
2. Charger après migration, contrôler la continuité bridge et le renouvellement des baux sur chaque PC, ainsi que l'option DNS.
3. Depuis le portable, relever l'IPv4 Internet, vérifier l'absence de session VPN, ouvrir l'interface native VPN nomade. Saisir le service du routeur de République, UDP 1194, compte fictif dirigeant / BK-recette. Vérifier l'adresse VPN et DNS.
4. Ping vers les trois serveurs et nslookup des noms srv-saint-gregoire.bk.test, srv-cesson.bk.test et srv-republique.bk.test. Tester une impression distante.
5. Contrôler ArchirCore avant et après connexion. Déconnecter et vérifier la perte des accès privés. Reconnecter. Exporter, restaurer, vérifier qu'aucune session active n'est recréée.
6. Tester la messagerie publique (SMTP/IMAP) et Outlook, y compris le portable connecté au VPN. Compte dirigeant@bk.test, mot de passe fictif BK-mail-2026. Vérifier l'envoi/réception et la numérisation SMTP.

Le client VPN est présent dans l'interface réseau native du matériel. Sa présence effective dans le bureau Windows et les cinq vues ArchirCore reste à vérifier. Les profils d'imprimantes restent ceux de V0.1.0 ; ne pas corriger les écarts de bibliothèque pendant cette recette.

Les documents pédagogiques, les annexes, le corrigé et la qualification des anomalies suivent la validation des deux états.
