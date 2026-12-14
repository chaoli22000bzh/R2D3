/* Rejeu continu du TP R2-10, sans restauration du corrigé ni injection de
 * données. La référence Après est un oracle, jamais la source du parc.
 * Toute phase en erreur bloque les suivantes : pas de faux succès. */
import assert from "node:assert/strict";
import {asset,port,cableBetween,registry,verifyMigration,sites,name,lan,wan,dns,records,emailList,printer} from "./reference.mjs";
import {runSuite,button,field,input,select,chooseMatching,chooseLabel,chooseNetworkPort,visibleOne,setFields} from "./ui-driver.mjs";
const nomad="BK-PC-Dirigeant",mfc="BK-MFC-Republique",central="BK-RTR-Republique";
const re=s=>new RegExp("^"+s.replace(/[.*+?^$()|[\]\\]/g,"\\$&")+"$");
const dnsRole=/\bDNS\b/i,webRole=/Serveur (?:Web|HTTP)$/i,mailRole=/Messagerie/i;
const gateway=s=>"94.81."+s.wan+".1";
const dnsOrange=["80.10.246.2","80.10.246.129"];
async function ipv4(u,n,params){
 await u.open(n);const d=await u.expand("Interfaces réseau");await chooseNetworkPort(d,/^LAN0?1 \(/);
 await setFields(d,{"network-mode":params.mode});
 if(params.mode==="static")await setFields(d,{"network-address":params.address,"network-prefix":params.prefix,"network-gateway":params.gateway,"network-dns1":params.dns[0]??"","network-dns2":params.dns[1]??""});
 await button(d,"Enregistrer IPv4").click();
 if(params.mode==="dhcp"&&params.renew)await button(d,"Demander / renouveler le bail").click();
}
const staticIp=(address,prefix,gateway,dns)=>({mode:"static",address,prefix,gateway,dns});
async function cableView(u){
 await u.nav("Câblage");await u.expand("Gestion des cordons et raccordements détaillés");
 // Le filtre peut être conservé : remettre la vue globale avant un câblage.
 await field(u.page,"Affichage du câblage").selectOption("all");
 return u.page.locator("#cabling-visual");
}
const device=(root,n)=>root.locator(".cv-device").filter({has:root.page().locator(".cv-name").filter({hasText:re(n)})});
const jack=(root,n,p)=>button(device(root,n),p);
async function createServer(u,n,subnet){
 await u.nav("Parc");await button(u.page,/Nouvel équipement/).click();
 const tile=u.page.getByRole("group",{name:"Choisir un profil"}).getByRole("button").filter({has:u.page.getByText("Ordinateur",{exact:true})});
 await visibleOne(tile);await tile.click();const picker=u.page.locator(".r2-create-picker");
 await field(picker,"Nom").fill(n);await field(picker,"Type d’ordinateur").selectOption({label:"Serveur"});
 await button(picker,"Créer").click();
 await u.page.getByRole("heading",{name:n,exact:true}).waitFor();const fiche=u.page.locator(".parc-detail");
 await field(fiche,"Fabricant").fill("Dell");await field(fiche,"Modèle").fill("PowerEdge R350");await field(fiche,"N° de série").fill("BK-FICT-"+(subnet===24?"WEB":"MAIL"));
 await field(fiche,"Lieu").selectOption({label:"Internet - hors restaurants"});
 const os=fiche.locator("[data-field=systeme_exploitation] input,[data-field=systeme_exploitation] select");
 // Champs historiques du profil Ordinateur, repérés par leur libellé.
 const sys=await field(fiche,/Système d’exploitation|Système d'exploitation/i).count()?field(fiche,/Système d’exploitation|Système d'exploitation/i):os;
 const tag=await sys.evaluate(e=>e.tagName);
 if(tag==="SELECT")await sys.selectOption({label:"Windows Server"});else await sys.fill("Windows Server");
 const version=field(fiche,/Version (de l'OS|de l’OS|OS)|^Version$/i);await version.fill("2022");
 await button(u.page.locator(".parc-actions:visible"),"Enregistrer").click();
 const components=await u.expand("Composants");
 for(const [kind,fields] of [["cpu",{marque:"Intel",modele:"Xeon E-2334",quantite:1}],["ram",{marque:"Kingston",type:"DDR4",capaciteGo:16,quantite:2}],["disk",{marque:"Samsung",type:"SSD SATA",interface:"SATA",capaciteGo:960}]]){
  await select(components,"component-kind").selectOption(kind);
  await select(components,"component-id").selectOption("");
  await setFields(components,fields);await button(components,"Ajouter le composant").click();
 }
 const before=await u.snapshot("migration-"+n+"-avant-cablage");const server=asset(before,n),lan1=port(server,"LAN1");
 assert.ok(server.placeId,"Lieu Internet du serveur renseigné");assert.ok(!registry(before).cables.some(c=>c.ends.some(e=>e?.portId===lan1)),"Port LAN1 initialement libre");
 const v=await cableView(u);await visibleOne(device(v,n),"Carte du serveur "+n);const physical=jack(v,n,"LAN1");await visibleOne(physical,"Port LAN1 du serveur");await physical.click();
 const free=device(v,"Internet").locator("button.cv-port.cv-free").filter({hasText:/RJ45|Ethernet/i});
 // Le libellé du point est issu du banc, jamais d'un identifiant inventé.
 await free.first().waitFor();await free.first().click();
 const after=await u.snapshot("migration-"+n+"-apres-cablage"),r=registry(after);const connected=r.cables.filter(c=>c.ends.some(e=>e?.portId===lan1)&&c.ends.some(e=>r.internet.ports.some(p=>p.id===e?.portId)));
 assert.equal(connected.length,1,"Cordon réel entre LAN1 et Internet");assert.equal(asset(after,n).id,server.id);
 await ipv4(u,n,staticIp("94.81."+subnet+".5",29,"94.81."+subnet+".1",dnsOrange));
}
// REC-21 : la console Web d'un serveur neuf ne choisit pas automatiquement
// LAN1 lorsqu'une seconde interface (WIFI1) existe. Le libellé de l'option
// vient de la projection réseau native et doit prouver l'IPv4 attendue.
async function webLan(d){
 const section=d.locator("section").filter({has:d.page().getByRole("heading",{name:"Serveur Web",exact:true})}).filter({visible:true});
 await visibleOne(section,"Administration Serveur Web");
 const iface=section.locator("select:visible");await visibleOne(iface,"Interface réseau du serveur Web");
 const expected="LAN1 · 94.81.24.5";
 const options=await iface.locator("option").evaluateAll(es=>es.map(e=>({label:e.textContent,value:e.value,disabled:e.disabled})));
 const lan=options.filter(o=>o.label===expected&&!o.disabled&&o.value);
 assert.equal(lan.length,1,"REC-21 : LAN1 et IPv4 attendue avant HTTP ; options = "+JSON.stringify(options));
 await iface.selectOption(lan[0].value);
 assert.equal(await iface.inputValue(),lan[0].value);
 assert.equal(await iface.locator("option:checked").innerText(),expected);
 return section;
}
async function configureRole(u,n,role,fn){
 const d=await u.admin(n),lists=await u.roleLists(d);
 if(!await button(lists.installed,role).count()){
  if(role===webRole){
   assert.equal(n,"SRV-WEB-PUBLIC");
   const row=lists.available.locator('[data-server-role="http"]:visible');
   await visibleOne(row,"Rôle Web disponible");
   await button(row,"Installer Serveur Web").click();
   const section=await webLan(d);
   const http=section.locator(".park-fields").filter({has:u.page.getByText("HTTP",{exact:true})});
   await visibleOne(http,"Ligne HTTP de LAN1");
   await button(http,"Installer le service HTTP").click();await u.confirm("Appliquer");
   await visibleOne(button((await u.roleLists(d)).installed,role),"Rôle Web installé");
  }else await u.roleInstall(d,role);
 }
 // La messagerie est créée lors de l’ajout de son premier domaine.
 if(role!==mailRole||await button((await u.roleLists(d)).installed,role).count())await u.roleOpen(d,role);
 if(role===webRole)await webLan(d);
 await fn(d);await u.close(d);
}
async function httpCheck(u,n,url){
 const w=await u.browser(await u.desktop(n));
 await u.browse(w,url);await w.getByText(/HTTP.*(?:200|accessible|succès)|(?:200|accessible|succès).*HTTP/i).filter({visible:true}).waitFor();
}
async function createRouter(u,s){
 // REC-22 : le profil local remplace le générique de même famille/nom.
 await u.nav("Bibliothèque de profils");
 const row=u.page.locator(".netlib-list-row").filter({has:u.page.locator(".netlib-list-name > strong").filter({hasText:/^Routeur$/})});
 await visibleOne(row,"Entrée Routeur unique dans la bibliothèque");
 const create=button(row,"Créer un actif");await visibleOne(create,"Création depuis le profil Routeur visible");assert.equal(await create.isEnabled(),true);
 await create.click();
 const f=u.page.locator("form.netlib-editor:visible");await visibleOne(f,"Formulaire de création du routeur");
 await field(f,"Nom").fill(name("RTR",s));await field(f,"Fabricant").fill("Teltonika");await field(f,"Modèle").fill("RUTX08");await field(f,"N° de série").fill("BK-FICT-RTR-"+s.n);
 await field(f,"Lieu").selectOption({label:s.label});await field(f,"Ports RJ45").fill("4");await button(f,"Créer").click();
 await u.page.getByRole("heading",{name:name("RTR",s),exact:true}).waitFor();
}
async function migrateSite(u,s){
 await createRouter(u,s);
 const before=u.refs.Avant.raw,box=asset(before,name("LIVEBOX",s)),sw=asset(before,name("SW",s));
 const old=cableBetween(before,box,"LAN1",sw,s.uplink),end=old.ends.findIndex(e=>e?.portId===port(box,"LAN1"))===0?"A":"B";
 let v=await cableView(u);await v.locator(".cv-cable-choice").getByText(old.id,{exact:true}).click();
 await button(v.locator(".cv-connection-selected"),"Débrancher "+end).click();
 const d=await u.admin(box.name);await u.boxMode(d,"bridge");await u.close(d);
 v=await cableView(u);await v.locator(".cv-cable-choice").getByText(old.id,{exact:true}).click();
 await button(v.locator(".cv-connection-selected"),"Raccorder "+end).click();await jack(v,name("RTR",s),"GE02").click();
 await jack(v,box.name,"LAN1").click();await jack(v,name("RTR",s),"GE01").click();
 const rt=await u.admin(name("RTR",s));await button(rt,"Ports et IPv4").click();
 for(const [p,role,address,prefix,gw,servers] of [["GE01","wan",wan(s),29,gateway(s),dnsOrange],["GE02","lan",lan(s,1),24,"",[]]]){
  await rt.locator(".mini-port").filter({hasText:p}).click();const f=rt.locator('[data-form="router-port"]');
  await setFields(f,{role,mode:"static",address,prefix,gateway:gw,wanDns1:servers[0]??"",wanDns2:servers[1]??""});await button(f,"Appliquer au port").click();
 }
 await u.close(rt);
 // Web public préparé en parallèle, comme autorisé en A2. IP statique
 // provisoire hors plage pour valider l'accès réel avant DHCP central.
 await ipv4(u,name("PC",s),staticIp(lan(s,90),24,lan(s,1),dnsOrange));
 await httpCheck(u,name("PC",s),"http://94.81.24.5");
 await ipv4(u,name("PC",s),{mode:"dhcp",renew:false});
 const check=await u.snapshot("MIG-site-"+s.suffix),newbox=asset(check,box.name),r=asset(check,name("RTR",s));
 assert.equal(newbox.boxConfig.mode,"bridge");
 assert.equal(cableBetween(check,r,"GE02",asset(check,sw.name),s.uplink).id,old.id);
 cableBetween(check,newbox,"LAN1",r,"GE01");
 assert.equal(r.routerConfig.interfaces[port(r,"GE01")].address,wan(s));
 assert.equal(r.routerConfig.interfaces[port(r,"GE02")].address,lan(s,1));
 const created=sites.slice(0,sites.indexOf(s)+1).map(t=>asset(check,name("RTR",t)));
 assert.equal(new Set(created.map(a=>a.id)).size,created.length,"Identités de routeurs distinctes");
 assert.equal(new Set(created.map(a=>a.profileId)).size,1,"Profil Routeur unique réutilisé");
 assert.equal(r.manufacturer,"Teltonika");assert.equal(r.model,"RUTX08");assert.equal(r.serialNumber,"BK-FICT-RTR-"+s.n);
}
function networkList(s){return [lan(s,0)+"/24",...(s.n===30?["192.168.50.0/24"]:[])].join("\n");}
async function mesh(u){
 for(const [i,s] of sites.entries()){
  const d=await u.admin(name("RTR",s));await button(d,"VPN site à site").click();
  for(const [j,t] of sites.entries())if(i!==j){
   await button(d,"Ajouter un tunnel").click();const f=d.locator('[data-form="site-vpn"]');
   await chooseLabel(f,"wanPortId","GE01");
   await field(f,"GE02").check();
   await setFields(f,{peerAddress:wan(t),localNetworks:networkList(s),remoteNetworks:networkList(t),sharedKey:"BK-recette-"+Math.min(i,j)+Math.max(i,j),metric:1,enabled:true});
   await button(f,"Enregistrer").click();
   // Le moteur conserve l'éditeur après sauvegarde. Fermer par Annuler
   // seulement après preuve du succès et présence du tunnel.
   await d.getByRole("status").filter({hasText:/^VPN site à site enregistré$/}).waitFor();
   const peer=d.locator(".router-admin .admin-panel strong").filter({hasText:new RegExp(" · "+wan(t).replaceAll(".","\\.")+"$")});
   await visibleOne(peer,"Tunnel enregistré vers "+wan(t));
   const cancel=button(f,"Annuler");if(await cancel.isVisible())await cancel.click();
   await f.waitFor({state:"hidden"});await visibleOne(peer,"Tunnel conservé après fermeture de l’éditeur");
  }
  await u.close(d);
 }
 await u.vpnGraph(3);
}
async function centralDhcp(u){
 const d=await u.admin(central);await button(d,"Serveur DHCP").click();
 for(const s of sites){
  await button(d,"+ Nouvelle plage").click();const f=d.locator('[data-form="router-dhcp-pool"]');
  await chooseMatching(select(f,"portId"),s.n===30?/^GE02 \(LAN\)$/:/^Distante \(relais\)$/);
  await setFields(f,{poolId:"bk-"+s.n,start:lan(s,100),end:lan(s,199),prefix:24,gateway:lan(s,1),dns1:dns,dns2:"",leaseHours:24});await button(f,"Enregistrer la plage").click();
  const pool=d.locator("tr").filter({has:d.page().locator('[data-router-dhcp-edit='+JSON.stringify("bk-"+s.n)+']')});
  await visibleOne(pool,"Plage DHCP enregistrée "+s.suffix);
  await pool.getByText(lan(s,100),{exact:true}).waitFor();await pool.getByText(lan(s,199),{exact:true}).waitFor();
 }
 const f=d.locator('[data-form="router-dhcp-state"]');await input(f,"enabled").check();await button(f,"Appliquer").click();await u.close(d);
 for(const s of sites.filter(s=>s.n!==30)){
  const d=await u.admin(name("RTR",s));await button(d,"IP Helper").click();const f=d.locator('[data-form="router-helper"]');
  await chooseMatching(select(f,"portId"),/^GE02 \(LAN\)$/);await setFields(f,{serverAddress:"192.168.30.1",enabled:true});await button(f,"Enregistrer").click();await u.close(d);
 }
 for(const s of sites){
  await u.open(name("PC",s));const d=await u.expand("Interfaces réseau");await chooseNetworkPort(d,/^LAN1 \(/);
  await button(d,"Demander / renouveler le bail").click();
  const t=await u.terminal(await u.desktop(name("PC",s)));const config=await u.command(t,"ipconfig /all");assert.match(config,new RegExp("192\\.168\\."+s.n+"\\.1\\d\\d"));assert.ok(config.includes(dns));assert.ok(config.includes(lan(s,1)));
  for(const p of sites)await u.ping(t,lan(p,10));
 }
}
async function dnsSetup(u){
 await configureRole(u,"BK-SRV-Republique",dnsRole,async d=>{
  // Dans l'import Avant, le DNS historique existe mais est arrêté.
  const role=d.locator('[data-server-role="dns"]:visible');await visibleOne(role,"Rôle DNS du serveur");
  await button(role,"Démarrer").click();await role.getByText("Démarré",{exact:true}).waitFor();
  await field(d,"Nouvelle zone").fill("bk.test");await button(d,"Ajouter la zone").click();
  for(const [host,value] of records){
   const zone=d.locator("section.parc-block").filter({has:d.page().getByRole("heading",{name:"bk.test",exact:true,level:4})});await visibleOne(zone,"Zone DNS bk.test");
   const row=zone.locator(".park-fields").filter({has:d.page().getByRole("button",{name:"Ajouter",exact:true})});
   await visibleOne(row,"Éditeur du nouvel enregistrement DNS");
   await field(row,"Nom").fill(host);const type=row.locator("select:visible");await visibleOne(type,"Type DNS");await type.selectOption("A");await field(row,"Valeur").fill(value);await button(row,"Ajouter").click();
   const persisted=zone.locator(".park-fields").filter({has:d.page().getByRole("button",{name:"Enregistrer",exact:true})});
   const savedRecords=await persisted.evaluateAll(es=>es.map(e=>{const [n,v]=e.querySelectorAll("input");return {name:n?.value,value:v?.value,type:e.querySelector("select")?.value};}));
   assert.equal(savedRecords.filter(x=>x.name===host&&x.value===value&&x.type==="A").length,1,"Enregistrement DNS réellement ajouté : "+host);
  }
 });
 for(const s of sites){
  for(const [n,h] of [[name("SRV",s),10],[printer(s),20]])await ipv4(u,n,staticIp(lan(s,h),24,lan(s,1),[dns]));
  const d=await u.admin(name("SW",s));await button(d,"IPv4 de gestion").click();const f=d.locator('form[data-form="management"]:visible');await visibleOne(f,"Configuration IPv4 du switch");
  await field(f,/DNS 1/i).fill(dns);await field(f,/DNS 2/i).fill("");await button(f,/Appliquer|Enregistrer/i).click();await u.close(d);
  const t=await u.terminal(await u.desktop(name("PC",s)));for(const [host,ip] of records)await u.nslookup(t,host,ip);
  await httpCheck(u,name("PC",s),"http://www.bk.test");
 }
}
async function mailSetup(u){
 await configureRole(u,"SRV-MESSAGERIE-PUBLIC",mailRole,async d=>{
  // Même sélection d'interface que REC-21, pour le serveur de messagerie.
  const section=d.locator("section.parc-block").filter({has:d.page().getByRole("heading",{name:"Serveur de messagerie",exact:true})});await visibleOne(section,"Console de messagerie");
  const iface=section.locator("label").filter({hasText:/^Interface réseau/}).locator("select:visible");
  await visibleOne(iface,"Interface réseau de messagerie");
  const expected="LAN1 · 94.81.25.5";const opts=await iface.locator("option").evaluateAll(es=>es.map(e=>({label:e.textContent,value:e.value})));
  const lan=opts.filter(x=>x.label===expected&&x.value);assert.equal(lan.length,1,"LAN1 de messagerie à l’IPv4 attendue");
  if(await iface.isEnabled())await iface.selectOption(lan[0].value);
  assert.equal(await iface.inputValue(),lan[0].value);assert.equal(await iface.locator("option:checked").innerText(),expected);
  const domain=section.locator("form").filter({has:d.page().getByRole("button",{name:"Ajouter le domaine",exact:true})});await visibleOne(domain,"Création du domaine");
  await field(domain,"Nom de domaine").fill("bk.test");await button(domain,"Ajouter le domaine").click();await u.confirm("Appliquer");
  const active=section.locator("label").filter({hasText:/^Domaine actif/}).locator("select:visible");await visibleOne(active,"Domaine créé");assert.equal(await active.inputValue(),"bk.test");
  assert.equal(await iface.inputValue(),lan[0].value);
  for(const email of emailList){
   const f=section.locator("form").filter({has:d.page().getByRole("button",{name:"Créer la boîte",exact:true})});await visibleOne(f,"Formulaire de boîte");
   await field(f,"Adresse de la nouvelle boîte").fill(email);await field(f,"Mot de passe fictif").fill("BK-mail-2026");await f.locator("select:visible").selectOption("imap");await button(f,"Créer la boîte").click();await u.confirm("Appliquer");
   const row=section.locator("tr").filter({has:d.page().getByText(email,{exact:true})});await visibleOne(row,"Boîte créée "+email);await row.getByText("IMAP",{exact:true}).waitFor();
  }
 });
 for(const n of [...sites.map(s=>name("PC",s)),nomad]){
  await u.serviceOperation("identity.machine.add",n,{login:"Administrateur"});
  await u.serviceOperation("mail.outlook.add",n);
 }
 await u.serviceOperation("mail.client.add",mfc);
 const d=await u.admin(mfc);await button(d,"Scanner").click();await d.getByText("Configuration SMTP",{exact:true}).click();
 const f=d.locator('[data-mfc-form="smtp-config"]');
 await setFields(f,{email:"scan@bk.test",host:"smtp.bk.test",port:"587",security:"starttls",username:"scan@bk.test",password:"BK-mail-2026"});await button(f,"Enregistrer").click();await u.close(d);
 for(const s of sites){const o=await u.outlook(name("PC",s));await u.configureOutlook(o,s.mail);}
 for(const [i,s] of sites.entries()){
  const target=sites[(i+1)%sites.length];const o=await u.outlook(name("PC",s));await u.sendMail(o,target.mail,"Migration "+s.suffix,s.mail);
  const dest=await u.outlook(name("PC",target));await u.receive(dest,"Migration "+s.suffix,target.mail);
 }
 const mf=await u.admin(mfc);await button(mf,"Scanner").click();const scan=mf.locator('[data-mfc-form="smtp-scan"]');
 await setFields(scan,{to:sites[2].mail,document:"migration-scan.pdf"});await button(scan,"Numériser").click();
 await mf.getByText(/numéris.*(?:réussi|terminé)|message envoyé|document envoyé/i).filter({visible:true}).first().waitFor({timeout:20000});await u.close(mf);
 await u.receiveScan("BK-PC-Republique",mfc,sites[2].mail,"migration-scan.pdf");
}
// REC-23 : adaptation locale du témoin historique, limitée à la file.
// Le journal peut contenir le même document après impression.
async function printMigration(u,printerName,source,doc,success=true){
  const d=await u.admin(printerName);const s=select(d,"print-source");await chooseMatching(s,new RegExp("^"+source+" / LAN1$"));
  const f=d.locator('form[data-print-form="submit"]').filter({visible:true});
  await setFields(f,{document:doc,pages:1,printMode:"mono"});await button(f,"Envoyer au port 9100").click();
  const row=d.locator(".r2-print-table tbody tr").filter({has:u.page.getByRole("cell",{name:doc,exact:true})});
  if(!success){const feedback=d.locator('.r2-print-feedback[data-ok="false"]:visible');await visibleOne(feedback,"Refus natif de l’impression sans VPN");assert.match(await feedback.innerText(),/inaccessible|échoue|non confirmée|impossible|non joignable|non atteignable|route|trajet|réseau|IPv4|VPN|communication|destination/i,"Motif réseau du refus attendu");assert.equal(await row.count(),0,"Impression interdite acceptée");await u.close(d);return;}
  await d.locator('.r2-print-feedback[data-ok="true"]:visible').waitFor();await visibleOne(row,"Travail unique dans la file d’impression : "+doc);for(let i=0;i<2;i++)await button(d,"Traiter l’étape suivante").click();
  await visibleOne(row,"Travail imprimé unique : "+doc);assert.match(await row.innerText(),/Imprimé/i);assert.equal(await row.locator("td").nth(4).innerText(),"Imprimé");await u.close(d);
 }
async function nomadSetup(u){
 const d=await u.admin(central);await button(d,"VPN nomade").click();const f=d.locator('[data-form="vpn"]');
 await chooseLabel(f,"wanPortId","GE01");await chooseLabel(f,"lanPortId","GE02");await setFields(f,{vpnNetwork:"192.168.50.0",vpnPrefix:24,dns1:dns,dns2:"",transportProtocol:"udp",transportPort:1194,enabled:true});
 await button(f,"Enregistrer les paramètres").click();const user=d.locator('[data-form="vpn-add"]');
 await setFields(user,{username:"dirigeant",password:"BK-recette"});await button(user,"Ajouter un nomade").click();await d.getByText("dirigeant",{exact:true}).first().waitFor();await u.close(d);
 await printMigration(u,mfc,nomad,"avant-vpn.pdf",false);
 const {d:desk,w}=await u.connectWindows();const t=await u.terminal(desk);
 for(const s of sites){await u.ping(t,lan(s,10));await u.nslookup(t,"srv-"+s.suffix.toLowerCase()+".bk.test",lan(s,10));}
 const cfg=await u.command(t,"ipconfig /all");assert.match(cfg,/Carte VPN nomade[\s\S]*192\.168\.50\.10[\s\S]*192\.168\.30\.10/);
 await u.vpnGraph(4);await printMigration(u,mfc,nomad,"migration-nomade.pdf");
 let o=await u.outlook(nomad);await u.configureOutlook(o,"dirigeant@bk.test");await u.sendMail(o,sites[2].mail,"Migration nomade","dirigeant@bk.test");
 o=await u.outlook("BK-PC-Republique");await u.receive(o,"Migration nomade",sites[2].mail);await u.sendMail(o,"dirigeant@bk.test","Migration retour",sites[2].mail);
 o=await u.outlook(nomad);await u.receive(o,"Migration retour","dirigeant@bk.test");
 // Revenir au client Windows déjà connecté (pas de réinitialisation du parc).
 const n=await u.desktop(nomad);await u.app(n,/VPN nomade|Client VPN/i);const win=n.locator('[data-hosted-window="vpn-client"]:visible');await visibleOne(win,"Fenêtre VPN du poste nomade");
 await button(win,/Déconnecter|Se déconnecter/i).click();
 const terminal=await u.terminal(n);await u.ping(terminal,"192.168.30.10",false);
 await u.windowsVpn(n);await u.ping(terminal,"192.168.30.10");
 await u.focusVpn(n);await button(win,/Déconnecter|Se déconnecter/i).click();await u.ping(terminal,"192.168.30.10",false);await u.vpnGraph(3);
}
await runSuite("recette-nr-migration",[
 ["MIGRATION-GRAPHIQUE-INTEGRALE",async u=>{
  const stages=[];const step=async(id,fn)=>{try{await fn();stages.push(id);await u.screenshot("migration-"+id);}catch(e){throw Error("Phase "+id+" ; réussies : "+stages.join(", ")+" ; suivantes BLOQUÉES. "+e.message,{cause:e});}};
  await step("M1-AVANT",async()=>{await u.start("Avant");await u.snapshot("migration-initiale");for(const s of sites){
   const t=await u.terminal(await u.desktop(name("PC",s)));const config=await u.command(t,"ipconfig /all");assert.ok(config.includes(lan(s,1)));assert.ok(config.includes(dnsOrange[0]));
   await u.ping(t,lan(s,10));await u.ping(t,lan(s,20));await u.ping(t,lan(sites.find(x=>x!==s),10),false);
  }});
  await step("M3-WEB-PREPARATION",async()=>{await createServer(u,"SRV-WEB-PUBLIC",24);await configureRole(u,"SRV-WEB-PUBLIC",webRole,async d=>{const http=d.locator(".park-fields").filter({has:u.page.getByText("HTTP",{exact:true})});await visibleOne(http,"Ligne HTTP du serveur Web");const start=button(http,"Démarrer");if(await start.count()){await start.click();await u.confirm("Appliquer");}await button(http,"Arrêter").waitFor();await http.getByText("Actif",{exact:true}).waitFor();});});
  for(const s of sites)await step("M3-BASCULE-"+s.suffix,()=>migrateSite(u,s));
  await step("M3-MAIL-SERVEUR",()=>createServer(u,"SRV-MESSAGERIE-PUBLIC",25));
  await step("M3-VPN-SITES",()=>mesh(u));
  await step("M3-DHCP-RELAYS",()=>centralDhcp(u));
  await step("M3-DNS",()=>dnsSetup(u));
  await step("M3-OUTLOOK-SMTP",()=>mailSetup(u));
  await step("M3-PRINT",async()=>{for(const s of sites)await printMigration(u,printer(s),name("PC",sites.find(x=>x!==s)),"migration-print-"+s.n+".pdf");});
  await step("M3-NOMADE",()=>nomadSetup(u));
  let final;
  await step("M3-EXPORT",async()=>{final=await u.snapshot("migration-finale");verifyMigration(final,u.refs.Avant.raw);});
  await step("M3-RESTAURATION",async()=>{await u.restoreFile(u.out+"/"+u.theme+"-migration-finale.json");await u.vpnGraph(3);verifyMigration(await u.snapshot("migration-restauree"),u.refs.Avant.raw);
   for(const s of sites){const t=await u.terminal(await u.desktop(name("PC",s)));for(const p of sites)await u.ping(t,lan(p,10));await u.nslookup(t,"www.bk.test","94.81.24.5");}
   const t=await u.terminal(await u.desktop(nomad));await u.ping(t,"192.168.30.10",false);
  });
  return {stages,conformity:verifyMigration(final,u.refs.Avant.raw)};
 }]
]);
