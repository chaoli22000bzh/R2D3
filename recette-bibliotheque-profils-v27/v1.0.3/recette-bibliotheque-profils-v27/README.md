# Banc autonome Bibliothèques réseau V27 - V1.0.0

Préparation uniquement, pas de publication Pages et pas de lancement Node/Chromium. Ouvrir index.html via un serveur HTTP de recette après autorisation V27. Ne pas demander de test local à l'enseignant : publier un banc versionné après les recettes autorisées.

## Parcours
1. Parc initial vide : six gabarits disponibles dans Administration > Bibliothèque de profils. Consulter n'ajoute aucun actif, profil ni câble au registre du parc.
2. Personnaliser Switch L2 : ports RJ45/LC, quantité, préfixe, départ, numérotation, PoE et champs. Créer un modèle d'actif avec fabricant/modèle et valeurs. Ajouter depuis Parc > Matériels réseau > Ajouter.
3. Créer les cinq autres familles ; vérifier les quatre consoles historiques (L2/L3 partagent la console switch) et l'absence légitime de console sur le switch simple. Vérifier Box/Bridge, VLAN, routage, DHCP/IP Helper, PAT, VPN et AP selon tests historiques.
4. Capturer un actif en modèle matériel et un profil du parc en modèle de profil. Vérifier la réutilisation de leur matériel réel dans un second parc, sans MAC, série, emplacement, comptes ni état opérationnel copiés.
5. Sauvegardes > Nouveau parc vide : les deux bibliothèques restent inchangées. Export/import JSON distincts, stockage navigateur injecté, pas de données de parc dans la bibliothèque. Vérifier la protection du rôle Consultation.
6. Reprendre le thème système, puis clair/sombre et largeur smartphone. Aucun changement de moteur métier ou de recette existante.

## Recettes à lancer seulement sur autorisation
- node --test tests/network-library-v1.test.mjs
- suite Node intégrale et Identity Access suivant workflows existants
- tests/browser-network-library-v27.mjs (NETWORK_LIBRARY_URL vers le banc publié de recette ; Playwright déjà utilisé par le projet)
- non-régression Chromium existante, y compris anciennes fonctions de profils et sauvegardes.

Aucun workflow supplémentaire ni CI déclenchée volontairement. Tous les commits de préparation utilisent [skip ci]. Ne pas présenter ces commandes comme exécutées. Le stockage navigateur du banc est réservé au contexte enseignant de démonstration ; l'hôte C2 définit sa propre portée et son stockage durable.