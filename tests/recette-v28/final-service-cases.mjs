/* Compléments indépendants REC-10 et C04-S. Produit index.html uniquement.
 * Pas de mutation par API interne, pas de fixture modifiée, pas de faux accès.
 * Les identifiants de rôle/champs anticipés sont à confronter à la livraison
 * Conformite avant lancement ; l'absence d'une commande reste un échec.
 */
import assert from "node:assert/strict";
const button=(root,name)=>root.getByRole("button",{name,exact:typeof name==="string"}).filter({visible:true});
const field=(root,name)=>root.getByLabel(name,{exact:true}).filter({visible:true});
const reg=raw=>raw.assembly.modules.registry;
const asset=(raw,name)=>{const a=reg(raw).assets.find(a=>a.name===name);assert.ok(a,name);return a;};
const server="SRV-RECETTE",client="PC-RECETTE",ip="192.168.53.10",cip="192.168.53.20";
async function unique(locator,why){await locator.waitFor({state:"visible"});assert.equal(await locator.count(),1,why);return locator;}
async function cable(u,a,b){
 await u.nav("Câblage");
 const details=u.page.locator("details").filter({has:u.page.getByText("Gestion des cordons et raccordements détaillés",{exact:true})});
 await unique(details,"Panneau câblage");if(!await details.evaluate(e=>e.open))await details.locator("summary").click();
 await field(u.page,"Affichage du câblage").selectOption("all");
 const visual=u.page.locator("#cabling-visual");
 for(const n of [a,b]){const device=visual.locator(".cv-device").filter({has:u.page.getByText(n,{exact:true})});await unique(device,n);await button(device,"LAN1").click();}
 await details.locator('[role="status"][data-success="true"]').waitFor();
}
async function topology(u){
 await u.start();await u.make(server,"Serveur");await u.make(client);await cable(u,server,client);
 await u.ip(server,ip);await u.ip(client,cip);
 const raw=await u.save(),ports=[server,client].map(n=>asset(raw,n).ports.find(p=>p.name==="LAN1").id);
 assert.ok(reg(raw).cables.some(c=>ports.every(p=>c.ends.some(e=>e?.portId===p))),"Câble réel entre serveur et client");
 await u.open(client);const p=await u.admin(client,"network"),sel=p.locator('select[name="network-port"]:visible');
 if(await sel.count())await sel.selectOption({label:"LAN1 (Ethernet)"});
 await p.locator('[name="network-dns1"]').fill(ip);await button(p,"Enregistrer IPv4").click();await u.closeAdmin();
}
async function role(u,n,id){
 const p=await u.admin(n,"roles"),row=p.locator('[data-server-role="'+id+'"]:visible');await unique(row,"Rôle "+id);
 return {p,row};
}
async function openRole(u,n,id){
 const {p,row}=await role(u,n,id);
 await button(row,/^(Installer|Administrer) /).click();
 return p;
}
async function service(u,n,type,values={},scope="server"){
 await u.nav("Configuration des services");
 const f=u.page.locator("form").filter({has:u.page.locator('select[name="type"]')});await unique(f,"Console des services");
 await f.locator('[name="service-scope"]').selectOption(scope);await f.locator('[name="type"]').selectOption(type);
 await f.locator('[name="assetId"]').selectOption({label:n});
 const port=f.locator('[name="portId"]'),opts=await port.locator("option").evaluateAll(es=>es.map(e=>({label:e.textContent,value:e.value})));
 const lan=opts.filter(e=>/^LAN0?1 · /.test(e.label));assert.equal(lan.length,1);await port.selectOption(lan[0].value);
 for(const [key,value] of Object.entries(values)){
  const c=f.locator('[name="'+key+'"]:visible');await unique(c,key);const tag=await c.evaluate(e=>e.tagName);
  if(tag==="SELECT")await c.selectOption(String(value));else await c.fill(String(value));
 }
 await button(f,"Appliquer le raccordement").click();await u.confirm("Appliquer");
 // Le rechargement du formulaire ne constitue pas une preuve de réussite :
 // chaque appel est suivi d'une observation client et/ou d'un export.
}
async function webRole(u,n,protocol,on){
 const p=await openRole(u,n,"http"),label=protocol.toUpperCase();
 const section=p.locator("section").filter({has:u.page.getByRole("heading",{name:/^Serveur (?:Web|HTTP(?:\/HTTPS)?|HTTPS)$/i})}).filter({visible:true});
 await unique(section,"Administration Web");
 const iface=section.locator("select").filter({has:u.page.locator("option").filter({hasText:"LAN1 · "+ip})});
 // Le choix de l'interface doit correspondre au port réellement câblé.
 await unique(iface,"Interface Web LAN1");if(await iface.isEnabled())await iface.selectOption({label:"LAN1 · "+ip});else assert.equal(await iface.locator("option:checked").innerText(),"LAN1 · "+ip);
 const rows=section.locator(".park-fields").filter({has:u.page.getByText(label,{exact:true})}).filter({has:u.page.getByRole("button",{name:on?"Démarrer":"Arrêter",exact:true})});
 if(on&&!await rows.count()){
  // Installation explicite du protocole absent, jamais celle de l'autre.
  await button(section,"Installer le service "+label).click();
 }else{await unique(rows,"Commande "+label);await button(rows,on?"Démarrer":"Arrêter").click();}
 await u.confirm("Appliquer");await u.closeAdmin();
}
async function web(u,url,ok){
 const p=await u.admin(client,"desktop"),icon=p.locator('.c2win-icons [data-app="web-browser"]:visible');await unique(icon,"Navigateur Web");await icon.click();
 const win=p.locator('[data-hosted-window="web-browser"]:visible');await unique(win);
 await win.locator('[name="web-interface"]').selectOption({label:"LAN1 · "+cip});
 const addr=win.locator('[name="web-address"]');await addr.fill(url);await addr.press("Enter");
 const proto=new URL(url).protocol.slice(0,-1).toUpperCase();
 await win.getByRole("heading",{name:ok?"Service "+proto+" accessible":"Ce site est inaccessible",exact:true}).waitFor();
 const status=win.locator('[role="status"][data-success="'+ok+'"]:visible');await unique(status,"Résultat applicatif "+url);assert.match(await status.innerText(),/\S/);
 await win.locator(".c2win-browserhome").getByText(new URL(url).href,{exact:true}).waitFor();
 await u.closeAdmin();
}
async function checkPing(u,ip){
 const line="ping "+ip;
 const p=await u.admin(client,"desktop");await p.locator('.c2win-icons [data-app="network-command"]:visible').click();
 const win=p.locator('[data-hosted-window="network-command"]:visible'),select=win.locator('[name="windows-network-interface"]:visible');
 if(await select.count())await select.selectOption({label:"LAN1 · "+cip});
 const i=win.locator('[name="windows-network-command"]');await i.fill(line);await i.press("Enter");
 const log=win.getByRole("log");await log.filter({hasText:"reçus = 4, perdus = 0"}).waitFor();
 const output=await log.innerText();assert.ok(output.includes(line));
 assert.equal(output.split("Réponse de "+ip+" : octets=32").length-1,4);await u.closeAdmin();
}
async function pair(u,http,https,host=ip){await web(u,"http://"+host,http);await web(u,"https://"+host,https);}
async function dns(u){
 let {row}=await role(u,server,"dns");await button(row,"Installer Serveur DNS").click();
 ({row}=await role(u,server,"dns"));await button(row,"Administrer Serveur DNS").click();
 let p=u.page.locator('[data-computer-admin-panel="roles"]:visible');await field(p,"Nouvelle zone").fill("recette.test");await button(p,"Ajouter la zone").click();
 const zone=p.locator("section").filter({has:u.page.getByRole("heading",{name:"recette.test",exact:true})});await unique(zone,"Zone DNS");
 await field(zone,"Nom").fill("www.recette.test");await field(zone,"Valeur").fill(ip);await button(zone,"Ajouter").click();
 await button(row,"Démarrer").click();await u.closeAdmin();
}
export async function rec10(u){
 await topology(u);await dns(u);await pair(u,false,false);
 // HTTPS seul, y compris réouverture et reconnaissance du rôle Web.
 await webRole(u,server,"https",true);await pair(u,false,true);await pair(u,false,true,"www.recette.test");
 const only=await u.save();await u.openFile(only,server);assert.deepEqual(await u.save(),only);await pair(u,false,true);
 // Deux consoles, même état natif. HTTP ne doit pas démarrer HTTPS.
 await service(u,server,"http.service.set",{service:"http",enabled:true});await pair(u,true,true);
 await webRole(u,server,"https",false);await pair(u,true,false);await checkPing(u,ip);
 await service(u,server,"http.service.set",{service:"https",enabled:true});await webRole(u,server,"http",false);await pair(u,false,true);
 await service(u,server,"http.service.set",{service:"http",enabled:true});await pair(u,true,true);
 const both=await u.save();await u.openFile(both,server);assert.deepEqual(await u.save(),both);await pair(u,true,true,"www.recette.test");
 return "HTTPS seul et HTTP seul, deux consoles, deux états, arrêt/reprise, ping distinct, IPv4/DNS, persistance";
}
async function hostedCycle(u,n,id){
 const title=id==="dhcp"?"Serveur DHCP":"Serveur DNS";
 let {p,row}=await role(u,n,id);await button(row,"Installer "+title).click();
 await button(row,"Démarrer").waitFor();await button(row,"Administrer "+title).click();
 if(id==="dhcp"){
  // C01 : démarrage sans pool, arrêt puis configuration.
  await button(row,"Démarrer").click();await button(row,"Arrêter").waitFor();await button(row,"Arrêter").click();
  for(const [key,value] of [["Identifiant","recette"],["Début","192.168.53.100"],["Fin","192.168.53.110"]])await field(p,key).fill(value);
  await button(p,"Ajouter la plage").click();await field(p,"Identifiant").filter({visible:true}).first().waitFor();
 }else{await field(p,"Nouvelle zone").fill("support.test");await button(p,"Ajouter la zone").click();await p.getByRole("heading",{name:"support.test",exact:true}).waitFor();}
 await button(row,"Démarrer").click();await button(row,"Arrêter").waitFor();
 const begin=Date.now();await button(row,"Redémarrer").click();await row.getByText("Redémarrage en cours (3 s)",{exact:true}).waitFor();
 await button(row,"Arrêter").waitFor();assert.ok(Date.now()-begin>=3000,"Délai réel de reprise");
 if(id==="dns")await p.getByRole("heading",{name:"support.test",exact:true}).waitFor();
 else {const keys=await field(p,"Identifiant").evaluateAll(es=>es.map(e=>e.value));assert.equal(keys.filter(x=>x==="recette").length,1,"Plage exacte conservée après redémarrage");}
 await button(row,"Arrêter").click();await button(row,"Démarrer").click();await button(row,"Arrêter").waitFor();
 await button(row,"Désinstaller").click();await u.confirm("Annuler");await button(row,"Arrêter").waitFor();
 await button(row,"Désinstaller").click();await u.confirm("Désinstaller");await button(row,"Installer "+title).waitFor();
 await u.closeAdmin();
}
async function restrictions(u,t,n,initial){
 await u.userReadOnly(t.firstName,t.lastName);
 const f=u.page.locator(".users-form");for(const label of ["Associer un compte","Associer un équipement","Dissocier"])assert.equal(await button(f,new RegExp("^"+label)).count(),0,label);
 // P16 autorise le lien depuis Ordinateurs. Le référentiel Users reste en lecture seule.
 await u.open(n);
 const fiche=u.page.locator(".parc-detail");
 const name=t.firstName+" "+t.lastName;
 const linked=fiche.locator(".v12-assigned .v12-person").filter({hasText:name});
 assert.equal(await linked.count(),Number(initial),"État initial du lien");
 if(initial)await button(linked,"Dissocier "+name).click();
 else{
  await button(fiche,"Ajouter un utilisateur").click();
  const picker=u.page.getByRole("dialog",{name:"Ajouter un utilisateur"});
  await picker.getByRole("searchbox").fill(name);
  const choice=picker.getByRole("checkbox");
  await unique(choice,"Une seule affectation pour le technicien ciblé");
  await choice.check();await button(picker,"Ajouter").click();
 }
 assert.equal(await linked.count(),Number(!initial),"Modification locale du lien P16");
 const actions=u.page.locator(".parc-detail + .parc-actions");
 assert.ok(await button(actions,"Enregistrer").isEnabled(),"Affectation enregistrable");
 await button(actions,"Annuler").click();
 assert.equal(await linked.count(),Number(initial),"Annulation sans modification du rattachement");
 assert.ok(await actions.isHidden());
 assert.ok(await actions.getByRole("button",{name:"Enregistrer",includeHidden:true}).isDisabled(),"Aucun changement résiduel");
 const nav=u.page.getByRole("navigation",{name:"Navigation principale"});
 assert.equal(await button(nav,"Sauvegardes").count(),0,"Sauvegardes réservées à l'administration");
 await unique(button(nav,"Configuration des services"),"Administration technique autorisée");
}
async function openTicket(u,title){await u.nav("Tickets");await button(u.page,title).click();}
async function assignment(u,owner,target,action){
 const page=u.page,heading=page.locator(".d3-ticket-heading");
 await heading.getByText("En cours",{exact:true}).waitFor();
 const panel=page.locator(".d3-side-panel").filter({has:page.getByRole("heading",{name:"Acteurs",exact:true})});
 await unique(panel,"Acteurs du ticket actif");
 await panel.getByText("Titulaire : "+owner.firstName+" "+owner.lastName,{exact:true}).waitFor();
 // Le libellé est un span inclus dans label, suivi du select et de ses
 // options : le getByLabel exact ne résout pas ce champ. La capture de
 // la troisième campagne montre pourtant le formulaire et le bon état.
 const form=panel.locator("form.d3-inline-form");await unique(form,"Formulaire natif d’affectation");
 await form.locator("label > span").filter({hasText:/^Technicien attribué$/}).waitFor();
 const route=form.locator("select");await unique(route,"Sélecteur natif d’affectation");
 const option=route.locator("option").filter({hasText:target.firstName+" "+target.lastName});
 await option.waitFor({state:"attached"});
 const entry=route.locator("option[value="+JSON.stringify(target.id)+"]");assert.equal(await entry.count(),1,"Destination autorisée présente");
 const suffix={Escalader:"Escalade N2",Transmettre:"Transmission N2",Restituer:"Restitution"}[action];
 assert.ok((await entry.innerText()).includes(suffix),"Route proposée : "+action);
 await route.selectOption(target.id);assert.equal(await route.inputValue(),target.id);
 await button(form,action).click();
 const expected=action==="Restituer"?0:1,intervenant=panel.getByText(/^Intervenant N2 : /);
 if(expected)await panel.getByText("Intervenant N2 : "+target.firstName+" "+target.lastName,{exact:true}).waitFor();
 else await intervenant.waitFor({state:"detached"});
 await heading.getByText("En cours",{exact:true}).waitFor();
}
async function busyGuard(u,title){
 const back=button(u.page,"Retour aux tickets");if(await back.count())await back.click();
 await u.ticket(title,false);await button(u.page,/M’attribuer le ticket/).click();
 const start=button(u.page,/Prendre en charge/);
 if(await start.count()&&await start.isEnabled()){await start.click();await u.page.getByRole("alert").filter({hasText:/occup|déjà|cours|indisponible/i}).waitFor();}
 assert.equal(await u.page.locator(".d3-ticket-heading").getByText("En cours",{exact:true}).count(),0);
}
export async function c04s(u){
 await topology(u);await u.newUser("Nora","SupportN1",1);await u.newUser("Noé","SupportN2",2);await u.newUser("Nina","SupportN2Bis",2);await u.newUser("Inès","Inactif",1);
 const initial=await u.save(),people=initial.users.users,admin=await u.page.locator("#demo-role").inputValue(),get=n=>people.find(x=>x.lastName===n),n1=get("SupportN1"),n2=get("SupportN2"),n2b=get("SupportN2Bis"),inactive=get("Inactif");
 assert.ok(n1&&n2&&n2b&&inactive);
 await u.nav("Utilisateurs");await button(u.page,"Inactif Inès").click();await button(u.page,"Désactiver").click();await u.page.getByText("Statut modifié.",{exact:true}).waitFor();
 await u.page.locator('#demo-role option[value='+JSON.stringify(inactive.id)+']').waitFor({state:"detached"});
 const expectedUsers=(await u.save()).users;
 for(const t of [n1,n2]){
  await u.actor(t.id);await restrictions(u,t,server,false);
  await u.ticket("Service N"+t.supportLevel);await busyGuard(u,"Second N"+t.supportLevel);
  // Même intervention pour les deux niveaux, sans habilitation individuelle.
  for(const id of ["dhcp","dns"])await hostedCycle(u,server,id);
  await webRole(u,server,"http",true);await webRole(u,server,"https",true);await pair(u,true,true);
  await webRole(u,server,"http",false);await pair(u,false,true);
  await service(u,server,"http.service.set",{service:"http",enabled:true});await pair(u,true,true);
  await webRole(u,server,"https",false);await pair(u,true,false);
  await u.follow("Service N"+t.supportLevel,"Service rétabli par N"+t.supportLevel);
  await button(u.page,/Le problème est réglé/).click();await button(u.page,/Clôturer/).click();
 }
 // Les règles d'affectation restent indépendantes du droit de gérer les services.
 await u.actor(n1.id);await u.ticket("Escalade technique");
 await assignment(u,n1,n2,"Escalader");
 await u.actor(n2.id);await openTicket(u,"Escalade technique");
 assert.equal(await button(u.page,/Clôturer/).count(),0);assert.equal(await button(u.page,/Le problème est réglé/).count(),0);
 await assignment(u,n1,n2b,"Transmettre");
 await u.actor(n2b.id);await openTicket(u,"Escalade technique");await assignment(u,n1,n1,"Restituer");
 await u.actor(n1.id);await openTicket(u,"Escalade technique");await button(u.page,/Le problème est réglé/).click();await button(u.page,/Clôturer/).click();
 await u.actor(admin);const saved=await u.save();assert.deepEqual(saved.users,expectedUsers,"Aucune mutation Users pendant les interventions");
 for(const t of [n1,n2]){
  const main=saved.d3.tickets.find(x=>x.title==="Service N"+t.supportLevel),second=saved.d3.tickets.find(x=>x.title==="Second N"+t.supportLevel);
  assert.equal(main.assignee,t.id);assert.equal(main.status,"Clôturé");assert.ok(main.notes.some(n=>JSON.stringify(n.text).includes("Service rétabli")));
  assert.equal(second.status,"Nouveau");
 }
 const escalation=saved.d3.tickets.find(x=>x.title==="Escalade technique");assert.equal(escalation.assignee,n1.id);assert.equal(escalation.status,"Clôturé");assert.equal(escalation.escalation,null);assert.ok(escalation.escalations.length>=2);assert.ok(escalation.escalations.some(x=>x.n2===n2.id&&x.transferredTo===n2b.id));assert.ok(escalation.escalations.some(x=>x.n2===n2b.id&&x.returnedAt));
 // Administrateur : les mêmes opérations restent possibles.
 for(const id of ["dhcp","dns"])await hostedCycle(u,server,id);
 await webRole(u,server,"http",false);await web(u,"http://"+ip,false);await webRole(u,server,"http",true);await web(u,"http://"+ip,true);
 return "N1/N2/admin : DHCP/DNS, HTTP/HTTPS, restrictions Users/sauvegardes, désactivation, occupation, escalade/transmission/restitution";
}
export async function acl(u){
 await topology(u);await u.newUser("Nora","ControleN1",1);await u.newUser("Noé","ControleN2",2);
 await u.connectIdentity(server,"adminrecette");
 const initial=await u.save(),account=initial.assembly.modules.identity.accounts.find(a=>a.login==="adminrecette"&&a.ownerId===asset(initial,server).id);assert.ok(account);
 const techs=initial.users.users.filter(x=>[1,2].includes(x.supportLevel));assert.equal(techs.length,2);
 const admin=await u.page.locator("#demo-role").inputValue();
 for(const t of techs){
  await u.nav("Utilisateurs");await button(u.page,t.lastName+" "+t.firstName).click();await button(u.page,"Modifier").click();const form=u.page.locator(".users-form");
  await button(form,"Associer un compte").click();await form.getByRole("searchbox",{name:"Rechercher un compte"}).fill("adminrecette");
  await form.locator(".users-association-option").filter({hasText:"adminrecette"}).click();
  await button(form,"Associer un équipement").click();await form.getByRole("searchbox",{name:"Rechercher un équipement"}).fill(client);
  await form.locator('.users-association-option:visible').filter({hasText:client}).click();
  await button(form,"Enregistrer").click();await u.page.getByText("Fiche enregistrée.",{exact:true}).waitFor();
 }
 const expected=(await u.save()).users;
 let sessionId;
 for(const t of techs){
  const row=expected.users.find(x=>x.id===t.id);assert.deepEqual(row.accountRefs,[{engine:"identity-access",context:account.ownerId,id:account.id}]);assert.deepEqual(row.assetIds,[asset(initial,client).id]);
  await u.actor(t.id);await restrictions(u,t,client,true);
  // Même une session Windows administrative réelle ne change pas le droit
  // de l'acteur pédagogique au raccourci AGDLP réservé.
  const desk=await u.admin(server,"desktop");
  if(await desk.locator('[name="identity-session"]').isHidden())await button(desk,"Gérer les sessions").click();
  await desk.locator('[name="identity-account"]').selectOption(account.id);
  const secret=desk.locator('[name="credential-revision"]'),active=desk.locator('[name="identity-session"]');
  if(!sessionId){
   await secret.fill("0");await button(desk,"Ouvrir la session").click();
   sessionId=await active.inputValue();assert.ok(sessionId);
  }else{
   assert.ok(await secret.isDisabled());await button(desk,"Reprendre").click();
   await desk.getByText("Session reprise.",{exact:true}).waitFor();
   assert.equal(await active.inputValue(),sessionId);
  }
  await u.closeAdmin();
  await u.nav("Utilisateurs");await button(u.page,t.lastName+" "+t.firstName).click();
  const shortcut=button(u.page,/Consulter AGDLP/);
  if(await shortcut.count()&&await shortcut.isEnabled()){
   await shortcut.click();
   // Un refus doit être explicite. Une exception non interceptée reste rouge
   // (contrôle général pageerror du lanceur), jamais assimilée à un succès.
   await u.page.getByText(/Accès AGDLP non autorisé|Action non autorisée|droits insuffisants/i).filter({visible:true}).first().waitFor();
  }
  assert.equal(await u.page.getByText("Groupes effectifs du compte associé",{exact:true}).count(),0);
 }
 await u.actor(admin);assert.deepEqual((await u.save()).users,expected);
 return "Associations réelles protégées pour N1 et N2, AGDLP refusé même après session locale administrative";
}
async function cloudLogin(u,ok){
 await u.nav("Cloud");
 await u.page.locator('[name="cloud-pc"]').selectOption({label:client});
 const logout=button(u.page,"Se déconnecter");if(await logout.count())await logout.click();
 await u.page.locator('[name="cloud-url"]').fill("https://www.recette.test");
 await u.page.locator('[name="login"]').fill("recette");await u.page.locator('[name="password"]').fill("code-fictif-2026");
 await button(u.page,"Se connecter").click();const folders=u.page.locator('[name="cloud-folder"]');
 if(ok){await folders.locator('option').filter({hasText:"/Dossier-recette"}).waitFor({state:"attached"});assert.equal(await folders.isEnabled(),true);await folders.selectOption({label:"/Dossier-recette"});}
 else{await u.page.locator('[data-login-status][data-success="false"]').filter({hasText:/^Connexion refusée\.$/}).waitFor();assert.equal(await folders.isDisabled(),true);assert.equal(await folders.locator("option").count(),0);}
}
export async function cloud(u){
 await topology(u);await dns(u);
 await service(u,server,"cloud.account.add",{url:"https://www.recette.test",login:"recette",password:"code-fictif-2026",path:"/Dossier-recette"});
 await service(u,client,"cloud.client.add",{},"computer");
 await cloudLogin(u,true);await pair(u,false,true);
 await service(u,server,"http.service.set",{service:"http",enabled:true});await cloudLogin(u,true);await pair(u,true,true);
 const initial=await u.save(),before=initial.assembly.modules.cloud[asset(initial,server).id];assert.ok(before.accounts.some(a=>a.login==="recette"&&a.folders.some(f=>f.path==="/Dossier-recette")));
 // Le transport HTTPS est partagé par interface : son arrêt bloque le Cloud,
 // sans supprimer comptes/dossiers ni éteindre HTTP.
 await webRole(u,server,"https",false);await pair(u,true,false);await cloudLogin(u,false);
 const stopped=await u.save();assert.deepEqual(stopped.assembly.modules.cloud[asset(stopped,server).id].accounts,before.accounts);
 await webRole(u,server,"https",true);await cloudLogin(u,true);
 await service(u,server,"cloud.service.set",{enabled:false});await cloudLogin(u,false);await pair(u,true,false);
 await webRole(u,server,"https",true);await pair(u,true,true);await cloudLogin(u,false);
 await service(u,server,"cloud.service.set",{enabled:true});await cloudLogin(u,true);await pair(u,true,true);
 const final=await u.save();assert.deepEqual(final.assembly.modules.cloud[asset(final,server).id].accounts,before.accounts);
 await u.openFile(final,client);assert.deepEqual(await u.save(),final);await cloudLogin(u,true);
 return "Cloud historique, transport partagé HTTPS, arrêt/reprise, HTTP indépendant, comptes/dossiers et restauration";
}

export async function techAdmin(u){
 await u.start();await u.newUser("Camille","TechnicienRecette",1);
 const first=await u.save(),person=first.users.users.find(x=>x.lastName==="TechnicienRecette");assert.ok(person);
 const admin=await u.page.locator("#demo-role").inputValue(),option=u.page.locator('#demo-role option[value='+JSON.stringify(person.id)+']');
 const edit=async()=>{await u.nav("Utilisateurs");const filter=u.page.locator(".users-toolbar select");await unique(filter,"Filtre Statut Users");await filter.selectOption("all");assert.equal(await filter.inputValue(),"all");await button(u.page,"TechnicienRecette Camille").click();await button(u.page,"Modifier").click();assert.equal(await button(u.page,/^Supprimer(?: l’utilisateur| la fiche)?$/i).count(),0,"Pas de suppression physique de personne");return u.page.locator(".users-form");};
 const level=async(value)=>{
  const f=await edit();await field(f,"Technicien support").selectOption(String(value));await button(f,"Enregistrer").click();
  await u.page.getByText("Fiche enregistrée.",{exact:true}).waitFor();if(value===0)await option.waitFor({state:"detached"});else await option.waitFor({state:"attached"});
  const saved=await u.save(),p=saved.users.users.find(x=>x.id===person.id);assert.ok(p);assert.equal(p.supportLevel,value);assert.equal(p.firstName,person.firstName);assert.equal(p.lastName,person.lastName);assert.equal(p.active,true);assert.equal(saved.users.users.length,1);return saved;
 };
 await edit();await button(u.page,"Désactiver").click();await u.page.getByText("Statut modifié.",{exact:true}).waitFor();await option.waitFor({state:"detached"});
 let saved=await u.save();assert.equal(saved.users.users[0].active,false);assert.equal(saved.users.users[0].supportLevel,1);
 await edit();await button(u.page,"Réactiver").click();await u.page.getByText("Statut modifié.",{exact:true}).waitFor();await option.waitFor({state:"attached"});saved=await u.save();assert.equal(saved.users.users[0].id,person.id);assert.equal(saved.users.users[0].active,true);assert.equal(saved.users.users[0].supportLevel,1);
 await level(2);await level(1);await level(0);await level(1);
 await u.actor(person.id);await u.ticket("Responsabilité ouverte");
 await u.actor(admin);
 for(const target of [2,0]){
  const f=await edit();await field(f,"Technicien support").selectOption(String(target));await button(f,"Enregistrer").click();
  await u.page.getByRole("alert").filter({hasText:/Modification du niveau impossible.*ticket non clôturé|escalade active/i}).waitFor();await button(f,"Annuler").click();await u.confirm("Abandonner");
  saved=await u.save();assert.equal(saved.users.users[0].supportLevel,1);
 }
 await edit();await button(u.page,"Désactiver").click();await u.page.getByRole("alert").filter({hasText:/Désactivation impossible.*ticket non clôturé|escalade active/i}).waitFor();
 saved=await u.save();assert.equal(saved.users.users[0].active,true);assert.equal(saved.d3.tickets[0].assignee,person.id);assert.equal(saved.d3.tickets[0].status,"En cours");
 await u.actor(person.id);await openTicket(u,"Responsabilité ouverte");await button(u.page,/Le problème est réglé/).click();await button(u.page,/Clôturer/).click();
 await u.actor(admin);const closed=await u.save();saved=await level(0);assert.deepEqual(saved.d3,closed.d3,"Retrait de compétence sans altération de l'historique D3");
 return "Administration : désactivation/réactivation, promotion/rétrogradation, retrait de compétence, gardes de responsabilité et conservation historique";
}
