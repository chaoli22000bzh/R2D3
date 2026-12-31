# EVO-033 • Lot C • Diagnostic réseau d’une imprimante Brother

Branche `feat/evo-033-lot-c-diagnostic` issue du lot B `20546bcc`. Référence pédagogique et graphique V1.2. Les sources et les tests restent sur cette branche. Aucune nouvelle distribution, aucun changement des contrats P2/H1 ou du projecteur C².

## Parcours élève

1. Sur le poste Windows concerné, envoyer une page de test depuis les paramètres. Attendre l’erreur dans la file et consulter le port enregistré dans les propriétés.
2. Dans Advanced IP Scanner, analyser le réseau de la bonne interface. Comparer les résultats au parc. Cliquer sur l’adresse ou la saisir dans le navigateur du poste. La découverte et l’administration dépendent de la topologie simulée.
3. Utiliser uniquement le code fictif de formation `Atelier-C`. Dans Réseau, ouvrir Câblé puis TCP/IP. Sur la MFC, Câblé ouvre directement la page TCP/IP. Comparer la méthode, l’adresse et le masque avec le plan du TP.
4. Suivre la consigne du TP. Pour le parcours historique, passer de DHCP à STATIC, saisir les valeurs prévues, puis Envoyer. L’ancienne URL cesse de répondre. Pour le parcours Windows, conserver le bail et corriger le port sur ce poste avec les commandes du lot A. En diagnostic libre, le plan précise les adresses admissibles.
5. Contrôler le retour du service, soumettre une **nouvelle** page et ouvrir cette feuille dans le bac de sortie de l’imprimante. Une reprise automatique peut déjà avoir livré une feuille plus ancienne.

Le fichier `tests/printer-web-fixture.mjs` construit un réseau isolé de recette avec deux postes, un switch, une Brother et un serveur DHCP. Les identifiants, les adresses et le barème ne sont pas imposés aux parcs. Pour préparer un incident, utiliser un parc de travail, faire attribuer le bail par le moteur, conserver une installation Windows avec son ancienne adresse, puis borner les preuves après la préparation. Ne jamais injecter les opérations de préparation dans la note de l’élève.

## Périmètre et état

Le service embarqué sur Ethernet est associé au matériel Brother. HTTP et HTTPS utilisent les ports 80 et 443. Une désactivation explicite du service est respectée. Le contrôle de la file continue de dépendre de TCP 9100, du pilote, des consommables et du spouleur. Les fenêtres du bureau, le scanner IP et la configuration réseau physique sont partagés avec les modules existants. Le navigateur ne contacte aucun équipement réel.

La MFC reprend les six références visuelles de Charles. Les HL utilisent la variante pédagogique validée. Les écrans périphériques de contexte, notamment Service et SMTP, sont consultatifs. Seuls DHCP et STATIC sont proposés. Les réglages SMTP existants restent gérés par leur module. Le code simulé est commun aux appareils et ne doit jamais être remplacé dans les exercices par un véritable secret.

Les sessions Web sont temporaires. Une restauration impose une reconnexion. La configuration IPv4 reste dans le registre et le réseau natifs. Le champ facultatif `modules.printerNoApipa` contient uniquement les identifiants ayant désactivé APIPA. Son absence conserve le fonctionnement antérieur. Si le serveur ne délivre aucun bail et qu’APIPA est décoché, la demande depuis le Web est refusée et la configuration précédente reste en place. Le simulateur n’émule pas les délais physiques de redémarrage du micrologiciel.

## Preuves à projeter dans C²

Conserver l’ordre de la copie, les bornes, le poste, l’acteur, la provenance, la cible, le résultat et les détails natifs. Pour les opérations Web, la cible de la commande est le poste et `detail033.printerId` identifie le matériel. L’adresse IP et le nom du pilote ne sont jamais des identifiants suffisants.

| Source et action | Information utile dans r2.detail033 |
| --- | --- |
| scanner.ip / scanner.ip.scan | scan et found, limité aux imprimantes détectées avec identité, interface, adresse et MAC visible |
| assembly / winprint.webLogin et webLogout | Tentative, résultat, poste et imprimante. Aucun mot de passe dans la trace |
| assembly / winprint.webView | Page consultée. Seule tcp atteste de la lecture de la configuration avant modification |
| assembly / winprint.webSave | Avant, après, changed, port physique et connectedIds. Ce contrôle automatique du poste ne constitue pas un test demandé par l’élève |
| assembly / winprint.view et properties | Consultation des ports, modification effective et installations partageant le port |
| assembly / winprint.test, advance, preview | Soumission, progression système, sortie identifiée par nativeId, configuration physique à la sortie et ouverture de la même feuille |

Le lecteur pur `readPrinterDiagnostic` de `src/printer-diagnostic-evidence-v1.js` accepte la trace individuelle et les paramètres du TP. Exemple de recette pour la situation historique, en remplaçant les références par celles de la copie.

```js
const bilan = readPrinterDiagnostic(copie.pedagogicalTrace, {
  pc, id, printerId, actorId, from,
  mode: "printer",
  strict: true,
  plan: {
    fixed: "192.168.1.3", lease: "192.168.1.87",
    prefix: 24, gateway: "192.168.1.1",
    pool: ["192.168.1.80", "192.168.1.199"],
    extra: [], reservations: []
  }
});
```

- `id` est le numéro local de l’installation Windows. `from` est la première séquence de la mission. Fournir l’acteur et une trace bornée à une seule remise.
- `printer` conserve le port Windows, `windows` conserve la Brother en DHCP et `free` accepte les deux corrections selon le plan.
- En mode strict, les quatre preuves préalables sont l’échec du test sur l’ancienne adresse, la consultation du port, la détection et la lecture TCP/IP du même périphérique. Le mode facultatif dispense uniquement de ces préalables.
- C1 conserve la première modification interdite enregistrée, y compris si elle est ensuite annulée par une seconde écriture. C2 exige une IP fixe autorisée. En mode libre, `extra` indique les autres IP fixes admises hors plage. C3 protège le bail et la plage DHCP. Seule une entrée `{address, mac, allowStatic:true}` de `reservations` autorise cet usage pour la MAC correspondante. Le plan du TP doit refléter les réservations réelles du parc. Il ne modifie pas le serveur DHCP.
- Lire séparément `communication`, `resolved`, `conformity`, `violation`, `test`, `preview` et `procedure`. La reprise automatique valide au plus la sortie technique. Une ancienne page, une trace limitée ou une preuve absente ne suffisent pas. Aucun calcul de note dans R2D3.

Intégration doit conserver ces données dans les exports individuels et collectifs, y compris les événements système et le résultat du scanner IP. Vérification du projecteur PHP hors de cette branche.

## Recette reproductible

Depuis la racine du dépôt, avec Node et Playwright ainsi que ses deux navigateurs. Les deux dernières commandes lisent le fichier externe sans le modifier.

```sh
node --test --test-concurrency=4 tests/*.test.mjs
node tests/printer-web-browser.mjs
node tests/windows-spool-browser.mjs
node tests/printer-web-cybernet.mjs /chemin/CyberNet-1.0.6-D3-02-Impression-Scanner-V01.json
node tests/windows-printers-browser.mjs /chemin/CyberNet-1.0.6-D3-02-Impression-Scanner-V01.json
```

La recette CyberNet contrôle les deux HL en IP fixe, l’annulation, l’envoi sans changement et la reprise. La panne DHCP complète est testée séparément sur le réseau de recette, sans modifier le parc commun D3-02.
