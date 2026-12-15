/* Réserves BK-R01 à R11. Chaque cas est isolé et repart d'un export accepté.
 * Les nouveaux widgets V2 sont ciblés par leur contrat accessible : un
 * sélecteur manquant échoue, il ne dispense jamais du contrôle métier. */
import assert from "node:assert/strict";
import {asset,port,registry,sites,name,lan,dns,printer} from "./reference.mjs";
import {runSuite,button,field,input,select,chooseMatching,visibleOne,setFields} from "./ui-driver.mjs";
const roles={
 dns:/\bDNS\b/i,dhcp:/\bDHCP\b/i,web:/Serveur (?:Web|HTTP)$/i,mail:/Messagerie/i,
 identity:/Identity Access/i,smb:/SMB|Fichiers/i
};
const mfc="BK-MFC-Republique",nomad="BK-PC-Dirigeant",rp="BK-RTR-Republique";
const cases=[
 ["BK-R01-WINDOWS-VPN",async u=>{
  await u.start();let d=await u.desktop(nomad),t=await u.terminal(d);await u.ping(t,"192.168.30.10",false);
  let vpn=await u.windowsVpn(d,"incorrect");await vpn.getByText(/refus|incorrect|invalide|échec/i).filter({visible:true}).waitFor();await u.ping(t,"192.168.30.10",false);
  // Même fenêtre cliente : re-saisie, puis véritable changement de session.
  vpn=await u.windowsVpn(d);await vpn.getByText(/192\.168\.50\.10/).waitFor();
  for(const s of sites){await u.ping(t,lan(s,10));await u.nslookup(t,"srv-"+s.suffix.toLowerCase()+".bk.test",lan(s,10));}
  await u.focusVpn(d);await button(vpn,/Déconnecter|Se déconnecter/i).click();await u.ping(t,"192.168.30.10",false);
  vpn=await u.windowsVpn(d);await vpn.getByText(/192\.168\.50\.10/).waitFor();
  await u.ping(t,"192.168.30.10");
  const saved=await u.snapshot("R01-vpn-active");await u.restoreFile(u.out+"/"+u.theme+"-R01-vpn-active.json");await u.vpnGraph(3);
  assert.equal(registry(saved).assets.length,24);
  return "Connexion, erreur, déconnexion, reconnexion Windows, DNS/ICMP et session non persistante";
 }],
 ["BK-R02-ARCHIR",async u=>{
  await u.start();await u.vpnGraph(3);await u.connectWindows();const g=await u.vpnGraph(4);
  const title=g.locator("path title").filter({hasText:/VPN nomade.*192\.168\.50\.10/});assert.equal(await title.count(),1);
  const edge=title.locator("..");assert.equal(await edge.evaluate(e=>e.localName),"path");assert.equal(await edge.getAttribute("data-vpn-state"),"active");
  const label=g.locator("text").filter({hasText:/VPN nomade|192\.168\.50\.10/}).filter({visible:true});
  await label.first().waitFor();assert.ok((await label.first().boundingBox()).width>0);
  await u.page.locator(".archir-vpn-details li").filter({hasText:/BK-PC-Dirigeant.*BK-RTR-Republique.*192\.168\.50\.10/}).waitFor();
  return "4 traits réels et détail, libellé visible sans survol";
 }],
 ["BK-R03-ONGLET",async u=>{
  await u.start();const d=await u.admin(rp);const tab=button(d,"VPN nomade");await visibleOne(tab);
  const bounds=await tab.boundingBox(),dialog=await d.boundingBox();const width=u.page.viewportSize().width;
  assert.ok(bounds.x>=Math.max(0,dialog.x)-1&&bounds.x+bounds.width<=Math.min(width,dialog.x+dialog.width)+1,"Onglet hors largeur de la fenêtre");
  await tab.click();await d.getByRole("heading",{name:"Serveur VPN nomade"}).waitFor();assert.equal(await input(d,"vpnNetwork").inputValue(),"192.168.50.0");assert.equal(await input(d,"dns1").inputValue(),dns);
  return "Onglet accessible sans défilement horizontal forcé";
 }],
 ["BK-R04-ARP-INTERSITES",async u=>{
  await u.start();
  for(const s of sites){
   const t=await u.terminal(await u.desktop(name("PC",s)));await u.command(t,"arp -d *");
   const other=sites.find(x=>x.n!==s.n);const p=await u.ping(t,lan(other,10));assert.doesNotMatch(p,/Cache ARP non actualisé|non confirmée/);
   const arp=await u.command(t,"arp -a");assert.ok(arp.includes(lan(s,1)),arp);assert.ok(!arp.includes(lan(other,10)),"MAC d'un serveur distant apprise dans le LAN");
   await u.ping(t,lan(s,10));assert.ok((await u.command(t,"arp -a")).includes(lan(s,10)));
  }
  return "Prochain saut LAN et apprentissage local ; aucune MAC distante";
 }],
 ["BK-R04-ARP-NOMADE",async u=>{
  await u.start();const {d}=await u.connectWindows();const t=await u.terminal(d);await u.command(t,"arp -d *");
  for(const s of sites){const p=await u.ping(t,lan(s,10));assert.doesNotMatch(p,/Cache ARP non actualisé|non confirmée/);}
  const arp=await u.command(t,"arp -a");for(const s of sites)assert.ok(!arp.includes(lan(s,10)),"ARP Ethernet ne doit pas apprendre les serveurs privés via le tunnel");
  return "Pas de fausse entrée MAC pour un paquet encapsulé";
 }],
 ["BK-R05-IPCONFIG",async u=>{
  await u.start();const {d,w}=await u.connectWindows();const t=await u.terminal(d);const config=await u.command(t,"ipconfig /all");
  const vpn=config.match(/Carte VPN nomade[\s\S]*$/)?.[0];assert.ok(vpn);assert.match(vpn,/192\.168\.50\.10/);assert.match(vpn,/DNS[\s\S]*192\.168\.30\.10/i);
  const physical=config.split("Carte VPN nomade")[0];assert.match(physical,/94\.81\.23\.5/);assert.match(physical,/80\.10\.246\.2/);assert.match(physical,/80\.10\.246\.129/);
  await u.nslookup(t,"srv-republique.bk.test",dns);
  await u.focusVpn(d);await button(w,/Déconnecter|Se déconnecter/i).click();assert.doesNotMatch(await u.command(t,"ipconfig /all"),/192\.168\.50\.10/);
  return "DNS VPN distinct des DNS WAN, adresse retirée à la déconnexion";
 }],
 ["BK-R06-CABLAGE-LIEUX",async u=>{
  await u.start("Avant");await u.nav("Câblage");await u.expand("Gestion des cordons et raccordements détaillés");
  const filter=field(u.page,"Site");
  const view=field(u.page,"Affichage du câblage");
  for(const s of sites){
   await view.selectOption("site");await chooseMatching(filter,new RegExp("(?:^| / )"+s.label+"$"));
   const devices=u.page.locator("#cabling-visual .cv-device");await devices.filter({hasText:name("SW",s)}).waitFor();
   for(const other of sites.filter(x=>x!==s))assert.equal(await devices.filter({hasText:name("SW",other)}).count(),0);
   assert.equal(await devices.filter({has:u.page.getByText("Internet",{exact:true})}).count(),0);
   await view.selectOption("internet");await devices.filter({has:u.page.getByText("Internet",{exact:true})}).waitFor();
   for(const other of sites.filter(x=>x!==s))assert.equal(await devices.filter({hasText:name("SW",other)}).count(),0);
  }
  await view.selectOption("all");
  for(const s of sites)await u.page.locator("#cabling-visual .cv-device").filter({hasText:name("SW",s)}).waitFor();
  return "Trois filtres site seul/site + Internet, retour global";
 }],
 ["BK-R07-PROFILS-COMPAT",async u=>{
  await u.start();const raw=await u.snapshot("R07-restaure");
  for(const [i,s] of sites.entries()){
   const a=asset(raw,printer(s)),old=asset(u.refs.Apres.raw,printer(s));
   assert.equal(a.id,old.id);assert.equal(a.serialNumber,old.serialNumber);assert.ok(a.printerConsumables);
   const p=registry(raw).profiles.find(p=>p.id===a.profileId);const historical=registry(u.refs.Apres.raw).profiles.find(p=>p.id===old.profileId);assert.equal(p.id,historical.id);assert.equal(p.name,historical.name);
   const d=await u.admin(a.name);if(i===2){await button(d,"Impression").click();}
   const form=d.locator('[data-print-form="submit"]');await form.waitFor();
   assert.equal(await select(form,"printMode").locator('option[value="color"]').count(),i===0?0:1);
   if(i===2){await button(d,"Scanner").click();await d.getByRole("heading",{name:/Scanner intégré/}).waitFor();}
   else assert.equal(await button(d,"Scanner").count(),0);
   await u.close(d);
  }
  assert.equal(new Set(sites.map(s=>asset(raw,printer(s)).profileId)).size,3,"Trois identités historiques distinctes");
  return "Import des trois profils historiques sans perte, administrations adaptées";
 }],
 ["BK-R07-QUATRE-VARIANTES",async u=>{
  // REC-06 : identifiant de contrôle conservé ; trois compositions historiques
  // autorisées, et le quatrième choix mono+scanner doit rester indisponible.
  await u.start("Avant");
  await u.nav("Bibliothèque de profils");
  const rows=u.page.locator(".netlib-list-row");
  const family=rows.filter({has:u.page.getByText("Imprimante",{exact:true})});
  await visibleOne(family,"Entrée Imprimante unique dans la bibliothèque");
  assert.equal(await family.getAttribute("data-profile-id"),"family:printer");
  for(const name of ["Imprimante laser monochrome","Imprimante laser couleur","Photocopieur multifonction laser couleur"])
   assert.equal(await rows.filter({has:u.page.getByText(name,{exact:true})}).count(),0,"Pas d’entrée séparée pour "+name);
  const variants=[[false,false,"Imprimante laser monochrome"],[true,false,"Imprimante laser couleur"],[true,true,"Photocopieur multifonction laser couleur"]];
  const ids=[];
  for(const [color,scanner,expected] of variants){
   const label="NR-IMP-"+(color?"COULEUR":"MONO")+"-"+(scanner?"SCAN":"SIMPLE");
   await u.nav("Bibliothèque de profils");
   const row=u.page.locator('[data-profile-id="family:printer"]');
   await visibleOne(row);await field(row,"Mode d’impression").selectOption(color?"color":"mono");
   await field(row,"Scanner intégré").selectOption(scanner?"true":"false");
   assert.equal(await button(row,"Modifier la variante").isEnabled(),true);
   await row.getByText("Composition historique disponible.",{exact:true}).waitFor();
   await button(row,"Créer un actif").click();
   const form=u.page.locator("form").filter({has:u.page.getByRole("heading",{name:"Nouvelle imprimante",exact:true})});
   await field(form,"Nom").fill(label);await field(form,"Mode d’impression").selectOption(color?"color":"mono");await field(form,"Scanner intégré").selectOption(scanner?"true":"false");
   await button(form,"Créer").click();
   await u.page.getByRole("heading",{name:label,exact:true}).waitFor();
   const d=await u.admin(label);
   if(scanner)await button(d,"Impression").click();
   assert.equal(await select(d.locator('[data-print-form="submit"]'),"printMode").locator('option[value="color"]').count(),color?1:0);
   assert.equal(await button(d,"Scanner").count(),scanner?1:0);await u.close(d);
   const raw=await u.snapshot("R07-"+label);const a=asset(raw,label);assert.ok(a.printerConsumables);assert.equal(!!a.scanner,scanner);
   const profile=registry(raw).profiles.find(p=>p.id===a.profileId);assert.equal(profile.name,expected);ids.push(profile.id);
  }
  assert.equal(new Set(ids).size,3);
  const before=await u.snapshot("R07-avant-mono-scan");
  await u.nav("Bibliothèque de profils");const row=u.page.locator('[data-profile-id="family:printer"]');
  await field(row,"Mode d’impression").selectOption("mono");await field(row,"Scanner intégré").selectOption("true");
  assert.equal(await button(row,"Modifier la variante").isEnabled(),false);
  await row.getByText("Composition non raccordée au moteur historique.",{exact:true}).waitFor();
  await button(row,"Créer un actif").click();
  const form=u.page.locator("form").filter({has:u.page.getByRole("heading",{name:"Nouvelle imprimante",exact:true})});
  await field(form,"Nom").fill("NR-IMP-MONO-SCAN");await field(form,"Mode d’impression").selectOption("mono");await field(form,"Scanner intégré").selectOption("true");
  await button(form,"Créer").click();
  const notice=form.getByRole("status");await notice.filter({hasText:/\S/}).waitFor();await button(form,"Annuler").click();
  const after=await u.snapshot("R07-apres-mono-scan");
  assert.deepEqual(registry(after),registry(before),"La variante non historique ne doit créer ni profil ni actif");
  return "Entrée unique, trois compositions distinctes ; mono+scanner refusé sans mutation";
 }],
 ["BK-R08-HTTP",async u=>{
  const refuse=async(w)=>{
   await w.getByRole("heading",{name:"Ce site est inaccessible",exact:true}).waitFor();
   const status=w.locator('[role="status"][data-success="false"]:visible');
   await visibleOne(status);assert.match(await status.innerText(),/indisponible|arrêté|refus|inaccessible|échec/i);
  };
  const reachable=async(w)=>{
   await w.getByRole("heading",{name:"Service HTTP accessible",exact:true}).waitFor();
   await w.locator('[role="status"][data-success="true"]:visible').waitFor();
  };
  await u.start();let d=await u.desktop("BK-PC-Saint-Gregoire"),w=await u.browser(d);
  await u.browse(w,"http://www.bk.test");await reachable(w);
  await u.browse(w,"https://www.bk.test");await refuse(w);
  const server=await u.admin("SRV-WEB-PUBLIC");await u.roleOpen(server,roles.web);
  // Modifier uniquement la copie de recette : un service arrêté doit réellement échouer.
  await button(server,"Arrêter").click();await u.confirm("Appliquer");await u.close(server);
  d=await u.desktop("BK-PC-Saint-Gregoire");w=await u.browser(d);await u.browse(w,"http://www.bk.test");await refuse(w);
  const restart=await u.admin("SRV-WEB-PUBLIC");await u.roleOpen(restart,roles.web);await button(restart,"Démarrer").click();await u.confirm("Appliquer");await u.close(restart);
  w=await u.browser(await u.desktop("BK-PC-Saint-Gregoire"));await u.browse(w,"http://www.bk.test");await reachable(w);
  return "Navigateur Windows : HTTP réel, refus HTTPS et HTTP arrêté, reprise HTTP";
 }],
 ["BK-R08-HTTPS",async u=>{
  await u.start();const a=await u.admin("SRV-WEB-PUBLIC");await u.roleOpen(a,roles.web);
  // REC-10 : même rôle Web, état natif de chaque protocole.
  const row=a.locator(".park-fields").filter({has:u.page.getByText("HTTPS",{exact:true})}).filter({visible:true});
  await visibleOne(row,"Contrôle HTTPS du rôle Web");
  const activate=button(row,/^(Installer le service HTTPS|Démarrer)$/);await visibleOne(activate);await activate.click();await u.confirm("Appliquer");await u.close(a);
  const w=await u.browser(await u.desktop("BK-PC-Cesson"));await u.browse(w,"https://www.bk.test");
  await w.getByRole("heading",{name:"Service HTTPS accessible",exact:true}).waitFor();await w.locator('[role="status"][data-success="true"]:visible').waitFor();
  await u.browse(w,"http://www.bk.test");await w.getByRole("heading",{name:"Service HTTP accessible",exact:true}).waitFor();await w.locator('[role="status"][data-success="true"]:visible').waitFor();
  return "Activation HTTPS dans une copie, validation des deux protocoles indépendants";
 }],
 ["BK-R09-BRIDGE",async u=>{
  await u.start("Avant");const d=await u.admin("BK-LIVEBOX-Saint-Gregoire");await u.boxMode(d,"bridge");await u.boxMode(d,"router");
  await u.close(d);const raw=await u.snapshot("R09-retour-routeur");assert.equal(asset(raw,"BK-LIVEBOX-Saint-Gregoire").boxConfig.mode,"router");
  return "Confirmation unique dans les deux sens ; mode réellement persisté";
 }],
 ["BK-R10-USERS-PORTS",async u=>{
  await u.start();const pc="BK-PC-Saint-Gregoire";await u.open(pc);
  await u.page.getByText(/Utilisateurs du parc : Eva Le Goff/).waitFor();
  // Le sélecteur de rôle du banc contient aussi ce nom dans ses options.
  const checkbox=u.page.getByRole("checkbox",{name:/Eva.*Le Goff/});await visibleOne(checkbox);assert.ok(await checkbox.isChecked());
  await checkbox.uncheck();await button(u.page.locator(".parc-actions:visible"),"Enregistrer").click();
  let raw=await u.snapshot("R10-user-removed");assert.ok(!raw.users.users.find(x=>x.id==="user-2").assetIds.includes(asset(raw,pc).id));
  // Compte local Identity Access : indépendant de l'association au parc.
  assert.ok(raw.assembly.modules.identity.accounts.some(x=>x.ownerId===asset(raw,pc).id&&x.login==="Administrateur"));
  for(const s of sites){
   for(const n of [name("SW",s),name("RTR",s),name("LIVEBOX",s)]){await u.open(n);assert.equal(await field(u.page,/Eva.*Le Goff/).and(u.page.locator(":not(#demo-role)")).count(),0,"Affectation utilisateur proposée sur "+n);}
   await u.open(name("LIVEBOX",s));const table=u.page.locator(".parc-ports");for(const internal of ["LAN5","LAN6","RTLAN1","APETH1"])assert.equal(await button(table,internal).count(),0);
   await u.nav("Câblage");await u.expand("Gestion des cordons et raccordements détaillés");const box=u.page.locator("#cabling-visual .cv-device").filter({has:u.page.getByText(name("LIVEBOX",s),{exact:true})});
   for(const internal of ["LAN5","LAN6","RTLAN1","APETH1"])assert.equal(await button(box,internal).count(),0);
   const hidden=registry(raw).cables.filter(c=>c.internalBoxId===asset(raw,name("LIVEBOX",s)).id);
   for(const cable of hidden)assert.equal(await u.page.locator(".cv-cable-choice").getByText(cable.id,{exact:true}).count(),0);
  }
  return "Affectation PC et compte local indépendants ; équipements réseau et internes Livebox non proposés";
 }],
 ["BK-R11-ROLES-IMPORT",async u=>{
  await u.start();
  for(const [n,expected,forbidden] of [["BK-SRV-Republique",roles.dns,[roles.mail,roles.web]],["SRV-WEB-PUBLIC",roles.web,[roles.mail,roles.dns]],["SRV-MESSAGERIE-PUBLIC",roles.mail,[roles.web,roles.dns]]]){
   const d=await u.admin(n);const {installed,available}=await u.roleLists(d);
   await visibleOne(button(installed,expected));
   for(const p of forbidden){assert.equal(await button(installed,p).count(),0);await available.getByText(p).filter({visible:true}).first().waitFor();}
   // Vérification des formulaires qui ne doivent PAS être visibles hors rôle.
   assert.equal(await field(d,"Nouvelle zone").count(),0);assert.equal(await field(d,"Nom de domaine").count(),0);assert.equal(await field(d,"URL HTTPS").count(),0);
   await u.roleOpen(d,expected);
   if(n==="BK-SRV-Republique")await d.getByText("bk.test",{exact:true}).waitFor();
   if(n==="SRV-MESSAGERIE-PUBLIC")await d.getByText(/saint-gregoire@bk.test/).filter({visible:true}).first().waitFor();
   if(n==="SRV-WEB-PUBLIC")await d.getByText("HTTP",{exact:true}).filter({visible:true}).first().waitFor();
   await u.close(d);
  }
  return "Rôles déduits des anciennes sauvegardes, formulaires historiques réservés aux rôles ouverts";
 }],
 ["BK-R11-MULTI-ROLES",async u=>{
  await u.start("Avant");const n="BK-SRV-Saint-Gregoire";const initialRaw=await u.snapshot("R11-initial");const d=await u.admin(n);
  const initial=await u.roleLists(d);
  for(const p of Object.values(roles))await initial.available.getByText(p).filter({visible:true}).first().waitFor();
  for(const label of ["Nouvelle zone","Nom de domaine","URL HTTPS","Administrateur du domaine","Début"])assert.equal(await field(d,label).count(),0);
  await u.roleInstall(d,roles.dns);await u.roleInstall(d,roles.dhcp);await u.roleInstall(d,roles.web);
  for(const p of [roles.dns,roles.dhcp,roles.web])await visibleOne(button((await u.roleLists(d)).installed,p));
  await u.roleOpen(d,roles.dns);await field(d,"Nouvelle zone").fill("nr.bk.test");await button(d,"Ajouter la zone").click();
  await u.roleOpen(d,roles.dhcp);await field(d,"Identifiant").waitFor();
  await u.roleOpen(d,roles.web);await d.getByText("HTTP",{exact:true}).filter({visible:true}).first().waitFor();
  await u.close(d);const raw=await u.snapshot("R11-multi-roles"),a=asset(raw,n),old=asset(initialRaw,n);
  assert.equal(a.id,old.id);assert.equal(a.profileId,old.profileId,"Pas de profil dédié par rôle");assert.equal(registry(raw).assets.length,19);
  assert.ok(a.dnsServerConfig.zones.some(z=>z.domain==="nr.bk.test"));assert.ok(a.dhcpServerConfig);
  return "Plusieurs rôles sur un même serveur, DNS et DHCP historiques, profil inchangé";
 }],
 ["BK-R11-ROLES-COMPLEMENTAIRES",async u=>{
  await u.start("Avant");const n="BK-SRV-Cesson",initial=await u.snapshot("R11-c2-initial");
  const d=await u.admin(n);
  for(const p of [roles.identity,roles.mail,roles.smb]){
   const lists=await u.roleLists(d);await lists.available.getByText(p).filter({visible:true}).first().waitFor();
   await u.roleInstall(d,p);
   if(p===roles.mail){await field(d,"Nom de domaine").fill("recette.bk.test");await button(d,"Ajouter le domaine").click();await u.confirm("Appliquer");}
   await u.roleOpen(d,p);
   if(p===roles.identity)await d.getByText(/Administrateur local|Domaine|Active Directory/i).filter({visible:true}).first().waitFor();
   if(p===roles.mail)await field(d,/Nom de domaine/i).waitFor();
   if(p===roles.smb)await d.getByText(/Partage|SMB|Fichiers/i).filter({visible:true}).first().waitFor();
  }
  const lists=await u.roleLists(d);for(const p of [roles.identity,roles.mail,roles.smb])await visibleOne(button(lists.installed,p));
  for(const p of [roles.dns,roles.dhcp,roles.web])assert.equal(await button(lists.installed,p).count(),0);
  assert.equal(await button(d,/Installer Outlook|Raccorder un client de messagerie|Raccorder un client Cloud/i).count(),0,"Les clients ne sont pas des rôles serveur");
  await u.close(d);const raw=await u.snapshot("R11-c2-roles");assert.equal(asset(raw,n).id,asset(initial,n).id);assert.equal(asset(raw,n).profileId,asset(initial,n).profileId);assert.equal(registry(raw).assets.length,19);
  return "Identity/AD, messagerie et SMB : rôles distincts et cumulables ; pas de formulaire client";
 }],
 ["BK-APPLICATIONS-WINDOWS",async u=>{
  await u.start();const d=await u.desktop("BK-PC-Cesson");const t=await u.terminal(d);
  await u.app(d,"Advanced IP Scanner");const windows=d.locator(".c2win-window").filter({visible:true});assert.equal(await windows.count(),2);
  assert.equal(await t.getByRole("textbox",{name:"Commande Windows"}).count(),1);
  // Bureau PC : ancrage natif des deux fenêtres, sans clic forcé.
  // Le CSS historique masque explicitement l'ancrage en dessous de 601px :
  // sur smartphone, contrôler les deux fenêtres et la bascule par la barre des tâches.
  const terminal=d.locator('[data-hosted-window="network-command"]'),scanner=d.locator('[data-hosted-window="ip-scanner"]');
  const terminalTask=button(d.locator(".c2win-taskbar"),"Afficher Invite de commandes"),scannerTask=button(d.locator(".c2win-taskbar"),"Afficher Advanced IP Scanner");
  await visibleOne(terminalTask);await visibleOne(scannerTask);
  await u.app(d,"Invite de commandes");assert.equal(await terminalTask.getAttribute("aria-pressed"),"true");
  if(u.page.viewportSize().width>600){
   await button(terminal,"Ancrer à gauche").click();
   await u.app(d,"Advanced IP Scanner");await button(scanner,"Ancrer à droite").click();
   const left=await terminal.boundingBox(),right=await scanner.boundingBox();
   assert.ok(left&&right&&left.width>0&&right.width>0&&left.x+left.width<=right.x+1,"Ancrage réel côte à côte");
  }else{
   assert.equal(await button(terminal,"Ancrer à gauche").count(),0,"Ancrage non proposé sur smartphone");
   await u.app(d,"Advanced IP Scanner");assert.equal(await button(scanner,"Ancrer à droite").count(),0);
   assert.equal(await scannerTask.getAttribute("aria-pressed"),"true");assert.equal(await terminalTask.getAttribute("aria-pressed"),"false");
   const left=await terminal.boundingBox(),right=await scanner.boundingBox();assert.ok(left&&right&&left.width>0&&right.width>0);
  }
  assert.equal(await windows.count(),2);
  await u.ping(t,"192.168.20.10");await u.app(d,"Advanced IP Scanner");
  await button(d.locator('[data-hosted-window="ip-scanner"]'),"Fermer").click();assert.equal(await windows.count(),1);
  assert.equal(await u.page.locator("html").getAttribute("data-ctp-theme"),u.theme==="dark"?"dark":"pure");
  return "Fenêtres natives simultanées, ancrage PC / bascule mobile et invite fonctionnelle";
 }],
 ["BK-IMPRESSION-DISTANTE",async u=>{
  await u.start();await u.printFromAdmin(mfc,nomad,"interdit-sans-vpn.pdf",false);
  await u.connectWindows();await u.printFromAdmin(mfc,nomad,"nomade-imprime.pdf");
  const raw=await u.snapshot("impression");const a=asset(raw,mfc);
  const spool=raw.assembly.modules.print[a.id];assert.ok(spool.jobs.some(j=>j.document==="nomade-imprime.pdf"&&j.status==="imprime"&&j.sourceAssetId===asset(raw,nomad).id));
  return "Refus sans VPN, traitement complet et bonne source avec VPN";
 }],
 ["BK-MESSAGERIE-SCAN",async u=>{
  await u.start();let a=await u.outlook("BK-PC-Saint-Gregoire");await u.configureOutlook(a,sites[0].mail);await u.sendMail(a,sites[1].mail,"NR intersite",sites[0].mail);
  let b=await u.outlook("BK-PC-Cesson");await u.configureOutlook(b,sites[1].mail);await u.receive(b,"NR intersite",sites[1].mail);await u.sendMail(b,sites[0].mail,"NR retour intersite",sites[1].mail);
  a=await u.outlook("BK-PC-Saint-Gregoire");await u.receive(a,"NR retour intersite",sites[0].mail);
  await u.connectWindows();a=await u.outlook(nomad);await u.configureOutlook(a,"dirigeant@bk.test");await u.sendMail(a,sites[2].mail,"NR nomade","dirigeant@bk.test");
  b=await u.outlook("BK-PC-Republique");await u.receive(b,"NR nomade",sites[2].mail);await u.sendMail(b,"dirigeant@bk.test","NR retour nomade",sites[2].mail);
  a=await u.outlook(nomad);await u.receive(a,"NR retour nomade","dirigeant@bk.test");
  const d=await u.admin(mfc);await button(d,"Scanner").click();const f=d.locator('[data-mfc-form="smtp-scan"]');
  await setFields(f,{document:"NR-scan.pdf",to:sites[2].mail});await button(f,"Numériser").click();
  await d.getByText(/numéris.*(?:réussi|terminé)|message envoyé|document envoyé/i).filter({visible:true}).first().waitFor({timeout:20000});await u.close(d);
  await u.receiveScan("BK-PC-Republique",mfc,sites[2].mail,"NR-scan.pdf");
  return "Outlook intersites et nomade dans les deux sens, scan SMTP reçu";
 }]
];
await runSuite("recette-nr-corrections",cases);
