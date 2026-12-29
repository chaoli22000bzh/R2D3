/* V28 produit autonome : tests de surface, aucun accès à un moteur privé.
 * Les fixtures historiques viennent du workflow, pas du code du candidat.
 * Le format d'enveloppe final sera vérifié au gel Codex : on exige un unique
 * état fonctionnel natif, sans reconstruire ni corriger les données importées.
 */
import assert from "node:assert/strict";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {chromium} from "playwright";
const base=process.env.PRODUCT_URL;
const out=process.env.PRODUCT_EVIDENCE??"product-evidence";
assert.ok(base&&new URL(base).pathname.endsWith("/index.html"),"Tester l'entrée produit réelle");
await mkdir(out,{recursive:true});
const browser=await chromium.launch();
const button=(root,name)=>root.getByRole("button",{name,exact:typeof name==="string"}).filter({visible:true});
const field=(root,name)=>root.getByLabel(name,{exact:typeof name==="string"}).filter({visible:true});
const reg=s=>s.assembly.modules.registry;
function state(raw){
 assert.equal(raw?.format,"r2d3-functional-state");
 assert.equal(raw.version,2);
 assert.equal(raw.autonomous?.version,1,"Extension autonome V09");
 const def=raw.autonomous.definition;
 assert.equal(def.format,"r2d3-assembly-scenario");
 assert.equal(def.scenarioId,raw.assembly.scenarioId);
 assert.equal(def.scenarioVersion,raw.assembly.scenarioVersion);
 assert.equal(!!def.storage,!!raw.assembly.modules.storage);
 assert.deepEqual(raw.scope,raw.d3.scope);
 assert.ok(raw.users&&raw.d3&&Object.hasOwn(raw,"serviceDefinitions"));
 assert.ok(!Object.hasOwn(raw.autonomous,"permissions")&&!Object.hasOwn(raw.autonomous,"policy"));
 return raw;
}
function asset(raw,name){const a=reg(state(raw)).assets.find(a=>a.name===name);assert.ok(a,name);return a;}
const json=(name,raw)=>({name,mimeType:"application/json",buffer:Buffer.from(JSON.stringify(raw))});
const results=[];
const finalCases=process.env.PRODUCT_FINAL_SERVICES==="1"
 ?Object.entries(await import("./recette-v28-final-service-cases.mjs")).map(([id,fn])=>[{rec10:"REC-10",c04s:"C04-S",acl:"C04-S-ACL",cloud:"CLOUD-NR",techAdmin:"C04-S-ADMIN"}[id],fn]):[];
assert.ok(finalCases.length===0||finalCases.length===5&&finalCases.every(([id,fn])=>id&&typeof fn==="function"));

class Product{
 constructor(page){this.page=page;this.errors=[];page.on("pageerror",e=>this.errors.push(e.message));}
 async start(){assert.equal((await this.page.goto(base)).status(),200);await this.nav("Parc");}
 async closeAdmin(){const d=this.page.locator(".r2-admin-window:visible");if(await d.count()){await button(d,"Fermer l’administration").click();await d.waitFor({state:"detached"});}}
 async nav(name){await this.closeAdmin();await button(this.page.getByRole("navigation",{name:"Navigation principale"}),name).click();}
 async confirm(name){const d=this.page.locator(".c2-modal").getByRole("dialog");await button(d,name).click();await d.waitFor({state:"detached"});}
 async save(){await this.nav("Sauvegardes");const download=this.page.waitForEvent("download");await button(this.page,"Exporter la sauvegarde").click();return state(JSON.parse(await readFile(await(await download).path(),"utf8")));}
 async replacePark(action){const old=await this.page.locator("#parc").elementHandle();assert.ok(old);await action();await this.page.waitForFunction(node=>!node.isConnected,old);await old.dispose();await this.page.getByRole("navigation",{name:"Navigation principale"}).waitFor();}
 async openFile(raw,expected,confirm="Restaurer"){await this.nav("Sauvegardes");await this.replacePark(async()=>{await this.page.locator('input[type="file"]').setInputFiles(json("parc.json",raw));await this.confirm(confirm);});if(expected)await this.page.getByRole("link",{name:expected,exact:true}).waitFor();else await this.nav("Parc");}
 async fresh(){await this.nav("Sauvegardes");await this.replacePark(async()=>{await button(this.page,"Nouveau parc vide").click();await this.confirm("Charger");});await this.nav("Parc");}
 async make(name,type="PC fixe"){await this.nav("Parc");await button(this.page,/Nouvel équipement/).click();const group=this.page.getByRole("group",{name:"Choisir un profil"});const tile=group.locator("[data-profile-id]").filter({has:this.page.getByText("Ordinateur",{exact:true})});assert.equal(await tile.count(),1);await tile.click();const picker=this.page.locator(".r2-create-picker:visible");await field(picker,"Nom").fill(name);await field(picker,"Type d’ordinateur").selectOption({label:type});await button(picker,"Créer").click();await this.page.getByRole("heading",{name,exact:true}).waitFor();}
 async open(name){await this.nav("Parc");await this.page.getByRole("link",{name,exact:true}).click();}
 async admin(name,tab){await this.open(name);await button(this.page.locator(".r2-detail-header"),"Administration").click();const d=this.page.locator(".r2-admin-window:visible");await d.waitFor();await d.locator('[data-computer-admin="'+tab+'"]').click();const p=d.locator('[data-computer-admin-panel="'+tab+'"]:visible');await p.waitFor();return p;}
 async ip(name,address){const p=await this.admin(name,"network");const ports=p.locator('select[name="network-port"]:visible');if(await ports.count()){const opts=await ports.locator("option").evaluateAll(es=>es.map(e=>({label:e.textContent,value:e.value})));const lan=opts.filter(e=>/^LAN0?1 \(/.test(e.label));assert.equal(lan.length,1);await ports.selectOption(lan[0].value);}await p.locator('[name="network-mode"]').selectOption("static");await p.locator('[name="network-address"]').fill(address);await p.locator('[name="network-prefix"]').fill("24");await button(p,"Enregistrer IPv4").click();await this.closeAdmin();}
 async diagnostic(name,address){const p=await this.admin(name,"desktop");const icon=p.locator('.c2win-icons [data-app="network-command"]:visible');await icon.waitFor();assert.equal(await icon.count(),1);await icon.click();const terminal=p.locator('[data-hosted-window="network-command"]:visible');await terminal.waitFor();const cmd=terminal.locator('[name="windows-network-command"]:visible');await cmd.fill("ipconfig /all");await cmd.press("Enter");const log=terminal.getByRole("log");await log.filter({hasText:address}).waitFor();const result=await log.innerText();assert.ok(result.includes("ipconfig /all"));assert.ok(result.includes("Configuration IP de Windows"));assert.ok(result.includes(address));await this.closeAdmin();}
 async newUser(first,last,level){await this.nav("Utilisateurs");await button(this.page,"Ajouter un utilisateur").click();const f=this.page.locator(".users-form");await field(f,"Nom").fill(last);await field(f,"Prénom").fill(first);await field(f,"Technicien support").selectOption(String(level));await button(f,"Enregistrer").click();await this.page.getByText("Fiche enregistrée.",{exact:true}).waitFor();}
 async actor(id){await this.closeAdmin();await this.page.locator("#demo-role").selectOption(id);}
 async userReadOnly(first,last){await this.nav("Utilisateurs");assert.equal(await button(this.page,"Ajouter un utilisateur").count(),0);assert.equal(await button(this.page,"Gérer les services").count(),0);await button(this.page,last+" "+first).click();const f=this.page.locator(".users-form");await this.page.locator(".v12-userbody").waitFor();assert.equal(await button(this.page,"Modifier").count(),0);assert.ok(await f.isHidden());assert.equal(await f.getByLabel("Nom",{exact:true}).isDisabled(),true);assert.equal(await f.getByLabel("Technicien support",{exact:true}).isDisabled(),true);assert.equal(await button(f,"Enregistrer").count(),0);assert.equal(await button(this.page,"Désactiver").count(),0);}
 async ticket(title,take=true){await this.nav("Tickets");await button(this.page,/Nouveau ticket/).click();await field(this.page,"Titre").fill(title);await button(this.page,"Créer").click();if(take){await button(this.page,/M’attribuer le ticket/).click();await button(this.page,/Prendre en charge/).click();}}
 async follow(title,txt){await this.nav("Tickets");await button(this.page,title).click();await this.page.locator(".d3-note-add").getByRole("textbox",{name:"Message",exact:true}).fill(txt);await button(this.page,"Ajouter une note technique").click();await this.page.locator(".c2-editor-readonly .ql-editor").filter({hasText:txt}).waitFor();}
 async connectIdentity(name,login){await this.nav("Configuration des services");const form=this.page.locator("form").filter({has:this.page.locator('select[name="type"]')});await form.locator('[name="service-scope"]').selectOption("server");await form.locator('[name="type"]').selectOption("identity.machine.add");await form.locator('[name="assetId"]').selectOption({label:name});const port=form.locator('[name="portId"]');const options=await port.locator("option").evaluateAll(es=>es.map(e=>({label:e.textContent,value:e.value})));const lan=options.filter(e=>/^LAN0?1 · /.test(e.label));assert.equal(lan.length,1);await port.selectOption(lan[0].value);await form.locator('[name="login"]').fill(login);await button(form,"Appliquer le raccordement").click();await this.confirm("Appliquer");await this.page.getByText("Identity Access · "+name+" · server",{exact:true}).waitFor();}
}
async function c04(u){
 await u.start();await u.newUser("Nora","RecetteN1",1);await u.newUser("Noé","RecetteN2",2);
 await u.make("PC-INTERVENTION");const initial=state(await u.save());
 const techs=initial.users.users.filter(x=>[1,2].includes(x.supportLevel));assert.equal(techs.length,2);
 const admin=await u.page.locator("#demo-role").inputValue();
 for(const [i,t] of techs.entries()){
  await u.actor(t.id);await u.userReadOnly(t.firstName,t.lastName);
  await u.ticket("Incident N"+t.supportLevel);
  const target="PC-N"+t.supportLevel;
  await u.make(target);const ip="192.168.42."+(10+i);
  await u.ip(target,ip);await u.diagnostic(target,ip);
  await u.follow("Incident N"+t.supportLevel,"Adresse contrôlée "+ip);
 }
 await u.actor(admin);const saved=state(await u.save());
 assert.deepEqual(saved.users.users,initial.users.users,"Aucune mutation Users par les techniciens");
 assert.equal(saved.d3.tickets.length,2);
 for(const t of techs){const ticket=saved.d3.tickets.find(x=>x.title==="Incident N"+t.supportLevel);assert.equal(ticket.assignee,t.id);assert.ok(ticket.notes.some(n=>JSON.stringify(n.text).includes("Adresse contrôlée")));assert.ok(reg(saved).assets.some(a=>a.name==="PC-N"+t.supportLevel));}
 return "N1 et N2 : ticket, création parc, configuration IPv4, diagnostic natif, suivi, Users lecture seule";
}
async function v08(u){
 await u.start();const name="SRV-AGDLP-LIBRE",login="adminrecette";await u.make(name,"Serveur");await u.connectIdentity(name,login);await u.newUser("Alex","AGDLP",0);
 await u.nav("Utilisateurs");await button(u.page,"AGDLP Alex").click();
 await button(u.page,"Modifier").click();const f=u.page.locator(".users-form");await button(f,"Associer un compte").click();await f.getByRole("searchbox",{name:"Rechercher un compte"}).fill(login);
 await f.locator(".users-association-option").filter({hasText:login}).click();await button(f,"Enregistrer").click();await u.page.getByText("Fiche enregistrée.",{exact:true}).waitFor();
 let saved=state(await u.save());const target=saved.assembly.modules.identity.accounts.find(a=>a.login===login);assert.ok(target);assert.equal(target.ownerId,asset(saved,name).id);assert.equal(saved.assembly.modules.identity.domain,null);
 const user=saved.users.users.find(x=>x.lastName==="AGDLP");assert.deepEqual(user.accountRefs,[{engine:"identity-access",context:target.ownerId,id:target.id}]);
 async function denied(){
  await u.nav("Utilisateurs");await button(u.page,"AGDLP Alex").click();
  const shortcut=button(u.page,/Consulter AGDLP/);
  if(await shortcut.count()){
   const error=u.page.waitForEvent("pageerror",{timeout:3000}).then(e=>{assert.match(e.message,/session Windows|AGDLP/i);return "exception";});
   await shortcut.click();
   const notice=u.page.getByText(/session Windows.*(?:requise|nécessaire|invalide|fermée)|ouvrez-la depuis le bureau|choisissez une session/i).filter({visible:true}).first();
   // An exception is evidence of refusal but remains a failed UI check via u.errors.
   await Promise.race([notice.waitFor({timeout:3000}),error]);
  }
  assert.equal(await u.page.getByText("Groupes effectifs du compte associé",{exact:true}).count(),0,"Pas d'administration sans session habilitée");
 }
 await denied();
 const noSession=await u.admin(name,"desktop");
 assert.equal(await noSession.locator('[name="identity-session"]').inputValue(),"");
 await noSession.locator('[name="identity-account"]').selectOption(target.id);await noSession.locator('[name="credential-revision"]').fill("0");await button(noSession,"Ouvrir la session").click();await noSession.getByText("Session active · "+name+"\\"+login,{exact:true}).waitFor();
 const sid=await noSession.locator('[name="identity-session"]').inputValue();assert.ok(sid);
 await u.closeAdmin();await u.nav("Utilisateurs");await button(u.page,"AGDLP Alex").click();await button(u.page,/Consulter AGDLP/).click();
 await u.page.getByText("Groupes effectifs du compte associé",{exact:true}).waitFor();
 const account=u.page.getByLabel("Compte",{exact:true}).filter({visible:true});assert.equal(await account.inputValue(),target.id);
 await u.nav("Parc");const desk=await u.admin(name,"desktop");if(await desk.locator('[name="identity-session"]').isHidden())await button(desk,"Gérer les sessions").click();
  await desk.locator('[name="identity-session"]').selectOption(sid);await button(desk,"Fermer la session").click();assert.equal(await desk.locator('[name="identity-session"]').inputValue(),"");await u.closeAdmin();
 await denied();
 // Une session native exportée n'autorise pas le raccourci après ouverture.
 const desk2=await u.admin(name,"desktop");await desk2.locator('[name="identity-account"]').selectOption(target.id);await desk2.locator('[name="credential-revision"]').fill("0");await button(desk2,"Ouvrir la session").click();assert.ok(await desk2.locator('[name="identity-session"]').inputValue());
 await u.closeAdmin();const withSession=await u.save();
 await u.openFile(withSession,name);await denied();
 return {accountId:target.id,sessionId:sid};
}
async function v09(u){
 await u.start();const empty=await u.save();assert.deepEqual(reg(empty).assets,[]);const usb=empty.assembly.modules.storage;
 assert.equal(usb.spaces.length,1,"ST-A01 : une réserve unique");
 assert.equal(usb.spaces[0].type,"usb");
 assert.ok(usb.usbReserveId);
 assert.equal(usb.spaces[0].id,usb.usbReserveId);
 assert.deepEqual(usb.spaces[0].files,[]);
 assert.deepEqual(usb.mounts,[]);
 assert.deepEqual(empty.autonomous.definition.storage.spaces,usb.spaces);assert.deepEqual(empty.users.users,[]);assert.deepEqual(empty.d3.tickets,[]);await u.make("MEME-NOM");await u.ip("MEME-NOM","192.168.11.21");await u.newUser("Alice","ParcA",0);await u.ticket("Ticket A",false);const a=await u.save();
 await u.fresh();assert.deepEqual(reg(state(await u.save())).assets,[]);
 await u.make("MEME-NOM");await u.ip("MEME-NOM","192.168.22.21");await u.make("EXCLUSIF-B");await u.newUser("Bob","ParcB",0);await u.ticket("Ticket B",false);const b=await u.save();
 const sa=state(a),sb=state(b);assert.notEqual(sa.assembly.scenarioId,sb.assembly.scenarioId,"Identités indépendantes des parcs");assert.notEqual(sa.scope.tpId,sb.scope.tpId);
 assert.deepEqual(sa.users.users.map(x=>x.lastName),["ParcA"]);assert.deepEqual(sb.users.users.map(x=>x.lastName),["ParcB"]);
 assert.equal(sa.d3.tickets.length,1);assert.equal(sb.d3.tickets.length,1);
 for(const raw of [a,b,a]){await u.openFile(raw,"MEME-NOM");assert.deepEqual(await u.save(),raw,"Ouverture indépendante et réexport intégral");}
 await u.make("APRES-OUVERTURE");const mutated=await u.save();assert.notDeepEqual(mutated,a);await u.nav("Sauvegardes");await u.replacePark(async()=>{await button(u.page,"Réinitialiser").click();await u.confirm("Réinitialiser");});assert.deepEqual(await u.save(),a,"Retour au dernier état ouvert, y compris Users et tickets");
 // Erreurs de lecture, version et incohérences de portée. L'original reste intact.
 const invalid=[{name:"tronque.json",mimeType:"application/json",buffer:Buffer.from('{"format":')},json("inconnu.json",{format:"r2d3-inconnu",version:999})];
 const bad=structuredClone(a);state(bad).d3.scope={...state(bad).d3.scope,tpId:"autre-scope"};invalid.push(json("scope.json",bad));
 const missing=structuredClone(a);delete missing.users;invalid.push(json("users-manquant.json",missing));
 const version=structuredClone(a);version.autonomous.version=999;invalid.push(json("version-autonome.json",version));
 const definition=structuredClone(a);delete definition.autonomous.definition.storage;invalid.push(json("definition-incomplete.json",definition));
 for(const file of invalid){await u.nav("Sauvegardes");await u.page.locator('input[type="file"]').setInputFiles(file);const confirm=u.page.locator(".c2-modal").getByRole("dialog");
  // Les erreurs syntaxiques sont signalées avant confirmation ; les erreurs
  // structurelles peuvent l'être après. Attendre l'un ou l'autre résultat.
  const notice=u.page.locator(".banc-save [role=status]").filter({hasText:/erreur|invalide|incompatible|inconnu|JSON|attendu|format|unexpected/i});
  await Promise.race([confirm.waitFor({state:"visible"}),notice.waitFor({state:"visible"})]);
  if(await confirm.isVisible())await u.confirm("Restaurer");
  await notice.waitFor();assert.deepEqual(await u.save(),a,"Import refusé non destructif");
 }
 await u.nav("Sauvegardes");await u.page.locator('input[type="file"]').setInputFiles(json("annule.json",b));await u.confirm("Annuler");assert.deepEqual(await u.save(),a);
 return "A/B/A, identités indépendantes, reset dernier état ouvert, refus et annulation non destructifs";
}
try{
 for(const colorScheme of ["light","dark"])for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
  for(const [id,fn] of [["C04",c04],["V08",v08],["V09",v09],...finalCases]){
   const context=await browser.newContext({colorScheme,viewport,acceptDownloads:true});const page=await context.newPage();page.setDefaultTimeout(12000);
   const u=new Product(page),key=id+"-"+colorScheme+"-"+viewport.width;
   try{const evidence=await fn(u);assert.deepEqual(u.errors,[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));results.push({key,status:"OK",evidence});console.log("OK",key);}
   catch(e){results.push({key,status:"ECHEC",evidence:e.stack});console.error("ECHEC",key,e.stack);}
   finally{await page.screenshot({path:join(out,key+".png"),fullPage:true}).catch(()=>{});await context.close();}
  }
 }
}finally{await browser.close();await writeFile(join(out,"resultats.json"),JSON.stringify(results,null,2));}
assert.equal(results.length,12+4*finalCases.length);if(results.some(r=>r.status!=="OK"))process.exitCode=1;
