# Diagnostic V29 : contrat de raccordement

Base V28 : ac6d5b0412720c16a82c495384acadd8da813734. Voir le suivi C2 docs/SUIVI_DIAGNOSTIC_R2D3_V29.md et le CDC §20, §21, §24, §25, §39.

## Composition

- ChatCore et DiagCore locaux : distribution V1.0.3 inchangée, chargée une seule fois.
- La définition d'un TP peut sélectionner ChatCore seul, DiagCore seul ou les deux. D3 n'est pas obligatoire. Aucun scénario n'est ajouté au parc vide.
- La définition déclarative optionnelle appartient à `scenario.diagnosticDefinitions` ; chaque entrée possède `id`, `version`, `ticketId` (null pour un usage indépendant), `label` optionnel et au moins un bloc `chat` ou `diagnostic`.
- `chat` reprend la configuration ChatCore : clientName, greeting, messages (id, text, answer, once, requires, fact, answers, repeat), faits initiaux et typingSpeed. Les réponses sont déterministes, sans IA ni exécution de code du JSON.
- `diagnostic` reprend les groupes de contrôles, identifiants, hypothèses, minimumChecks et interventions du workflow historique. Les résultats des contrôles et des interventions ne figurent pas dans la définition.

## Equipements et opérations

`access` contient source (assetId, portId), targets conformes au contrôleur natif V27 (assetId, kind, portId, modes, userSessionId, teamviewer ou rdsGroupIds selon les modes). `authorizations` associe un nouveau message client (messageId) à un accord ou refus (assetId, allowed, when facultatif). `manualAuthorization` n'est possible que pour les cibles sans autorisation conversationnelle configurée. Aucun accord actif ni tentative de connexion n'est sauvegardé. Les codes déclarés dans le scénario sont exclusivement fictifs ; les mots de passe saisis ne sont pas copiés dans les preuves.

Les cibles peuvent limiter allowedCommands, allowPhysical, allowRestart et allowUserIntervention. Les droits de l'hôte et Identity Access restent applicables.

`technicalTargets` décrit les autres équipements disponibles sur place (assetId, view parmi network, admin, services, cabling, computer, allowedCommands facultatif). Le montage utilise les vues natives R2D3, bornées à la cible. Aucun modèle d'équipement parallèle. Les opérations réservées au contrôleur distant passent par ses gardes, les services DNS/DHCP sont ouverts dans l'environnement natif s'ils sont configurés.

## Observations

Une entrée `evidence` décrit id (identifiant du contrôle/intervention), assetId, kind (verification/intervention), source (windows.command, dispatch, query), match (commande Windows exacte normalisée, mutation native type/targetId/params ou requête native autorisée). pass peut fournir path et equals ou exists pour contrôler un résultat structuré. observationPath peut sélectionner un résultat sans secret. La mutation ou la commande Windows est exécutée une seule fois ; l'adaptateur transmet son résultat réel. Les consultations de rendu passives ne sont pas des preuves.

Les contrôles query sont déclenchés explicitement dans le contexte technique de l'équipement autorisé. Les faits de chat `facts` sont des projections de requêtes natives en lecture (name, query, path, equals/exists), ou d'une vérification réussie à la révision actuelle (name, evidenceId). Le résultat ne peut être déduit d'un clic ni d'une déclaration de l'élève. La révision globale de l'assemblage est utilisée par défaut ; elle invalide conservativement des confirmations lorsque le parc a changé.

`closure` est une condition DiagCore (requireVerifications, facts, feedback facultatifs). `ticketClosure` est facultatif et uniquement pour une définition liée à D3 : requireDiagnostic et/ou confirmation {messageId, reply, fact, equals}. Ce dernier contrôle le dernier échange enregistré, ainsi que le fait courant si demandé. Aucun statut D3 ne change automatiquement ; la condition n'agit qu'au moment de la clôture demandée à D3. La politique de clôture D3 déjà injectée par le TP reste applicable.

## Hôte et persistance

API de createFunctionalHost/createConvergence, utilisable hors interface générale :

- bank.diagnostic.list({ticketId}) : clés de séances autorisées pour l'acteur et le contexte actuels, null pour les séances indépendantes.
- bank.diagnostic.open(key) : instance de séance conservée hors DOM ; source ChatCore, observe(), choose(), recordNative(), exportState(), bindRemote(), whenIdle().
- bank.diagnostic.describe(key), can(key,action,assetId), refreshContext() ; les droits de base utilisent les permissions diagnostic.open, diagnostic.choose, diagnostic.close, diagnostic.chat.send, diagnostic.access, diagnostic.observation en complément du moteur D3 et des droits techniques existants.
- Pour C2, diagnosticOptions peut injecter listDefinitions, resolveDefinition, describe et canInteract depuis le code hôte de confiance, ainsi que engines et onError. Les callbacks et fonctions ne sont jamais sérialisés. Les scénarios déclaratifs peuvent aussi être utilisés directement en mode non authoring. L'intégration native de l'application C2 reste le chantier C2-R2D3-Integration.
- Le bloc optionnel diagnostic du r2d3-functional-state contient format r2d3-diagnostic-state, schemaVersion 1, scope et sessions. Chaque session a sa propre clé scénario/version/ticket, états des deux moteurs, historique de preuves projetées, provenance/étape/date des échanges, observations et décisions. Aucun duplicata du parc, de Users, de D3 ou des connexions actives.
- Le JSON autonome v2 conserve ses définitions dans autonomous.definition.diagnosticDefinitions, sans modifier assembly.schemaVersion ni serviceDefinitions. Les anciens JSON V28 sans bloc diagnostic restent valides. Une restauration incompatible est rejetée avant remplacement du candidat ; une sauvegarde en cours d'opération de diagnostic est refusée.
- L'hôte C2 reste responsable des copies, de l'évaluation et du stockage durable. Aucun nouveau localStorage, IndexedDB, serveur ou flux JSON de notation.

## Recette (non exécutée par CI)

`node --test tests/diagnostic-v29.test.mjs tests/diagnostic-product-v29.test.mjs`, puis `npm test` après autorisation. La recette Chromium dédiée utilise DIAGNOSTIC_URL pointant sur tests/fixtures/diagnostic-native-v29.html ; DIAGNOSTIC_PRODUCT_URL pointe sur index.html, avec Playwright et Chromium disponibles. Elle réutilise les assertions historiques V1.0.3 et les moteurs natifs. Aucun scénario de fixture ne doit être publié comme TP de production.
