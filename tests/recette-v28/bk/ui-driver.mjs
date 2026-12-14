/* Adaptateur de RECETTE uniquement. Sélecteurs historiques et conventions
 * accessibles attendues pour V2. Recalage des sélecteurs après livraison,
 * sans toucher aux assertions ni au logiciel. Aucune injection d'état. */
import assert from "node:assert/strict";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {resolve} from "node:path";
import {createRequire} from "node:module";
import {bothReferences,asset,port,sites,name,lan,wan,dns,records} from "./reference.mjs";
const {chromium}=createRequire(import.meta.url)("playwright");
export const button=(root,label)=>root.getByRole("button",{name:label,exact:typeof label==="string"}).filter({visible:true});
export const field=(root,label)=>root.getByLabel(label,{exact:typeof label==="string"}).filter({visible:true});
export const input=(root,n)=>root.locator('input[name="'+n+'"],textarea[name="'+n+'"]').filter({visible:true});
export const select=(root,n)=>root.locator('select[name="'+n+'"]').filter({visible:true});
export async function visibleOne(locator,reason){await locator.waitFor({state:"visible"});assert.equal(await locator.count(),1,reason??"Sélecteur ambigu");return locator;}
export async function chooseLabel(root,n,label){
 if(n==="network-port")await root.getByRole("heading",{name:"Interfaces réseau",exact:true}).waitFor();
 const control=select(root,n);
 if(n==="network-port"&&!await control.count()){
  // Le port unique est sélectionné nativement. Vérifier son identité
  // au lieu d'exiger un sélecteur que l'interface ne rend plus.
  const port=label.replace(/ \(.*\)$/,"");
  await root.getByText("Interface : "+port,{exact:true}).waitFor();return;
 }
 await control.selectOption({label});
}
export async function chooseNetworkPort(root,pattern){
 await root.getByRole("heading",{name:"Interfaces réseau",exact:true}).waitFor();
 const control=select(root,"network-port");
 if(await control.count())return chooseMatching(control,pattern);
 const line=root.getByText(/^Interface : /);
 await visibleOne(line,"Interface unique du matériel");
 const port=(await line.innerText()).replace(/^Interface : /,"").trim();
 assert.ok(pattern.test(port+" (Ethernet)"),"Port unique différent : "+port);
}
export async function setFields(root,values){for(const [n,v] of Object.entries(values)){const control=root.locator('[name="'+n+'"]').filter({visible:true});await visibleOne(control,n);const kind=await control.evaluate(e=>({tag:e.tagName,type:e.type}));if(kind.tag==="SELECT")await control.selectOption(String(v));else if(kind.type==="checkbox")await control.setChecked(Boolean(v));else await control.fill(String(v));}}
export async function chooseMatching(control,pattern){
 const options=await control.locator("option").evaluateAll(es=>es.map(e=>({text:e.textContent,value:e.value,disabled:e.disabled})));
 const match=options.filter(o=>!o.disabled&&pattern.test(o.text));assert.equal(match.length,1,"Option non unique : "+pattern+" / "+JSON.stringify(options));await control.selectOption(match[0].value);
}
export function sectionByHeading(root,pattern){return root.locator("section").filter({has:root.page().getByRole("heading",{name:pattern,exact:typeof pattern==="string"})}).filter({visible:true});}
export class UI{
 constructor(page,base,refs,out,theme){Object.assign(this,{page,base,refs,out,theme});this.errors=[];page.on("pageerror",e=>this.errors.push(e.message));page.on("response",r=>{if(r.status()>=400&&r.url().startsWith(new URL(base).origin))this.errors.push("HTTP "+r.status()+" "+r.url());});}
 async nav(n){await this.closeAdmin();await button(this.page.getByRole("navigation",{name:"Navigation principale"}),n).click();}
 async closeAdmin(){const d=this.page.locator(".r2-admin-window:visible");if(await d.count()){await button(d,"Fermer l’administration").click();await d.waitFor({state:"detached"});}}
 async open(n){await this.nav("Parc");await this.page.getByRole("link",{name:n,exact:true}).click();}
 async admin(n){await this.open(n);await button(this.page.locator(".r2-detail-header"),"Administration").click();const d=this.page.locator(".r2-admin-window:visible");await d.waitFor();return d;}
 async close(d){await button(d,"Fermer l’administration").click();await d.waitFor({state:"detached"});}
 async restoreFile(path){await this.nav("Sauvegardes");await this.page.locator('input[type="file"]').setInputFiles(path);const d=this.page.getByRole("dialog");await button(d,"Restaurer").click();await d.waitFor({state:"detached"});await this.page.getByRole("link",{name:"BK-PC-Dirigeant",exact:true}).waitFor();await this.page.getByRole("heading",{name:"Sauvegardes",exact:true}).waitFor({state:"hidden"});}
 async start(state="Apres"){const url=new URL(this.base);url.searchParams.set("parc","empty");assert.equal((await this.page.goto(url.href)).status(),200);await this.restoreFile(this.refs[state].path);}
 async snapshot(label){
  await this.nav("Sauvegardes");const p=this.page.waitForEvent("download");await button(this.page,"Exporter la sauvegarde").click();const d=await p;
  const bytes=await readFile(await d.path());const raw=JSON.parse(bytes);assert.equal(raw.format,"r2d3-functional-state");
  if(label)await writeFile(resolve(this.out,this.theme+"-"+label+".json"),bytes);return raw;
 }
 async screenshot(label){await this.page.screenshot({path:resolve(this.out,this.theme+"-"+label+".png"),fullPage:true});}
 async confirm(label){const d=this.page.locator(".c2-modal").getByRole("dialog");await button(d,label).click();await d.waitFor({state:"detached"});}
 async boxMode(d,mode){const form=d.locator('[data-form="box-mode"]');await select(form,"mode").selectOption(mode);await button(form,"Enregistrer le mode").click();const msg=d.getByText(mode==="bridge"?"Mode Bridge activé.":"Mode Routeur activé.",{exact:true}).filter({visible:true});await visibleOne(msg,"Confirmation unique du changement de mode");assert.equal(await select(form,"mode").inputValue(),mode);return msg;}
 async expand(label){const existing=this.page.locator("details > summary").and(this.page.getByText(label,{exact:true})).filter({visible:true});if(await existing.count()){await visibleOne(existing,label);const details=existing.locator("..");if(!await details.evaluate(e=>e.open))await existing.click();return details;}if(label==="Interfaces réseau"||label==="Bureau Windows"){const d=this.page.locator(".r2-admin-window:visible");if(!await d.count()){await button(this.page.locator(".r2-detail-header"),"Administration").click();await d.waitFor();}const tab=label==="Interfaces réseau"?"network":"desktop";await d.locator('[data-computer-admin="'+tab+'"]').click();const panel=d.locator('[data-computer-admin-panel="'+tab+'"]:visible');await panel.waitFor();return panel;}const summary=this.page.locator("details > summary").and(this.page.getByText(label,{exact:true})).filter({visible:true});await visibleOne(summary,label);const details=summary.locator("..");if(!await details.evaluate(e=>e.open))await summary.click();return details;}
 async desktop(n,{login=true}={}){
  await this.open(n);const d=await this.expand("Bureau Windows");
  const account=select(d,"identity-account");
  if(login&&await account.count()){
   const active=select(d,"identity-session");
   if(!(await active.inputValue())){await chooseMatching(account,/^Local : Administrateur$/);await input(d,"credential-revision").fill("0");await button(d,"Ouvrir la session").click();}
   await d.getByText(/^Profil : /).waitFor();
  }
  await d.locator(".c2win-desktop").waitFor();return d;
 }
 async app(desktop,label){
  const ids=[["Invite de commandes","network-command"],["Advanced IP Scanner","ip-scanner"],["Client VPN","vpn-client"],["Navigateur Web","web-browser"],["Outlook","outlook"]];
  const matches=ids.filter(([name])=>typeof label==="string"?name===label:label.test(name));
  const app=matches.length===1?desktop.locator('.c2win-icons [data-app="'+matches[0][1]+'"]').filter({visible:true}):button(desktop.locator(".c2win-icons"),label);
  await visibleOne(app,"Application Windows "+label);
  const task=matches.length===1?button(desktop.locator(".c2win-taskbar"),"Afficher "+matches[0][0]):null;
  if(task&&await task.count()){await task.click();return;}
  if(await desktop.locator(".c2win-window:visible").count()){
   // Le bureau peut être couvert par une fenêtre : le menu Démarrer est
   // natif et reste accessible. Ne pas fermer la première application.
   const menu=desktop.locator(".c2win-start");
   if(!await menu.isVisible())await button(desktop.locator(".c2win-taskbar"),"Démarrer").click();
   await menu.waitFor();
   const entry=matches.length===1?menu.locator('[data-app="'+matches[0][1]+'"]:visible'):button(menu,label);
   await visibleOne(entry,"Application dans le menu Démarrer : "+label);await entry.click();
  }else await app.click();
 }
 async terminal(desktop){
  await this.app(desktop,"Invite de commandes");
  const win=desktop.locator('[data-hosted-window="network-command"]:visible');await visibleOne(win);
  const iface=select(win,"windows-network-interface");
  if(await iface.count())await chooseMatching(iface,/^LAN0?1 · (?!IPv4 non attribuée)/);
  const terminal=win.locator(".c2win-terminal:visible");await visibleOne(terminal);return terminal;
 }
 async command(term,line){const task=button(this.page.locator(".c2win-taskbar"),"Afficher Invite de commandes");if(await task.count())await task.click();const i=term.getByRole("textbox",{name:"Commande Windows"});await i.fill("cls");await i.press("Enter");await i.fill(line);await i.press("Enter");const output=term.getByRole("log");const t=await output.innerText();assert.ok(t.includes(line));return t.slice(t.indexOf(line)+line.length).trim();}
 async ping(term,ip,ok=true){const t=await this.command(term,"ping "+ip);if(ok)assert.match(t,new RegExp("Réponse de "+ip.replaceAll(".","\\.")));else assert.doesNotMatch(t,/Réponse de /);return t;}
 async nslookup(term,host,ip){const t=await this.command(term,"nslookup "+host);assert.ok(t.includes(ip),t);return t;}
 async arch(){await this.nav("Architecture");await button(this.page.getByRole("navigation",{name:"Vues ArchirCore"}),"VPN").click();return this.page.getByRole("group",{name:"Cartographie VPN du parc"});}
 async vpnGraph(n){const graph=await this.arch();assert.equal(await graph.locator('path[data-vpn-state="active"]').count(),n);assert.equal(await this.page.locator('.archir-vpn-details li[data-vpn-state="active"]').count(),n);return graph;}
 async nativeVpn(){await this.open("BK-PC-Dirigeant");const d=await this.expand("Interfaces réseau");await chooseLabel(d,"network-port","LAN1 (Ethernet)");return d;}
 /* Nouveau client historique V2 : les champs visibles sont recherchés par
    leurs libellés, et NON dans la fiche Interfaces réseau. */
 async windowsVpn(d,password="BK-recette"){
  await this.app(d,"Client VPN");
  const win=d.locator('[data-hosted-window="vpn-client"]:visible');
  await visibleOne(win,"Fenêtre du client VPN Windows");
  const svc=select(win,"vpn-router");await visibleOne(svc);await chooseMatching(svc,/^BK-RTR-Republique$/);
  await select(win,"vpn-interface").selectOption({label:"LAN1 · 94.81.23.5"});
  await input(win,"serverAddress").fill("94.81.22.5");
  await chooseMatching(select(win,"vpn-protocol"),/^UDP$/i);
  await input(win,"vpn-port").fill("1194");
  await input(win,"username").fill("dirigeant");await input(win,"password").fill(password);
  await button(win,/^Connecter le VPN$|^Se connecter$|^Connecter$/i).click();return win;
 }
 async connectWindows(){const d=await this.desktop("BK-PC-Dirigeant");const w=await this.windowsVpn(d);await w.getByText("Connecté",{exact:true}).waitFor();await w.getByText("192.168.50.10",{exact:true}).waitFor();return {d,w};}
 async printFromAdmin(printerName,source,doc,success=true){
  const d=await this.admin(printerName);const s=select(d,"print-source");await chooseMatching(s,new RegExp("^"+source+" / LAN1$"));
  const f=d.locator('form[data-print-form="submit"]').filter({visible:true});
  await setFields(f,{document:doc,pages:1,printMode:"mono"});await button(f,"Envoyer au port 9100").click();
  const row=d.locator("tr").filter({hasText:doc});
  if(!success){const feedback=d.locator('.r2-print-feedback[data-ok="false"]:visible');await visibleOne(feedback,"Refus natif de l’impression sans VPN");assert.match(await feedback.innerText(),/inaccessible|échoue|non confirmée|impossible|non joignable|non atteignable|route|trajet|réseau|IPv4|VPN|communication|destination/i,"Motif réseau du refus attendu");assert.equal(await row.count(),0,"Impression interdite acceptée");await this.close(d);return;}
  await d.locator('.r2-print-feedback[data-ok="true"]:visible').waitFor();await row.waitFor();for(let i=0;i<2;i++)await button(d,"Traiter l’étape suivante").click();
  assert.match(await row.innerText(),/Imprimé/i);await this.close(d);
 }
 async outlook(n){const d=await this.desktop(n);await this.app(d,"Outlook");const o=d.locator(".ou-app").filter({visible:true});await o.waitFor();return o;}
 async configureOutlook(o,email){
  const matching=o.locator(".ou-mail-account-name[title="+JSON.stringify(email)+"]");
  if(await matching.count()){assert.equal(await matching.count(),1);return;}
  await button(o,"Paramètres").click();const settings=o.getByRole("dialog",{name:"Paramètres Outlook"});await button(settings,/Ajouter un compte/).click();
  const f=settings.locator("#ou-account");await setFields(f,{type:"imap",email,incomingHost:"imap.bk.test",incomingSecurity:"ssl",incomingPort:"993",incomingUsername:email,incomingPassword:"BK-mail-2026",outgoingHost:"smtp.bk.test",outgoingSecurity:"starttls",outgoingPort:"587",smtpAuthMode:"same"});
  await button(f,"Ajouter le compte").click();await settings.waitFor({state:"hidden"});await matching.waitFor({state:"attached"});assert.equal(await matching.count(),1);
 }
 async mailFolder(o,email,folder){
  assert.ok(email&&["inbox","sent"].includes(folder),"Compte et dossier explicites");
  const account=o.locator(".ou-mail-account").filter({has:this.page.locator('.ou-mail-account-name[title='+JSON.stringify(email)+']')});
  const target=account.locator('[data-target-folder="'+folder+'"]');
  const back=o.locator('[data-action="mobile-back"]:visible');if(await back.count())await back.click();
  if(!await target.isVisible()){
   const toggle=o.locator('[data-action="mobile-folders"]:visible');await visibleOne(toggle,"Menu Dossiers Outlook");await toggle.click();
  }
  await visibleOne(target,"Dossier "+email+" / "+folder);await target.click();
  assert.ok((await target.getAttribute("class")).split(/\s+/).includes("selected"),"Dossier réellement sélectionné");
  await o.locator(".ou-list-heading b").filter({hasText:folder==="inbox"?/^Boîte de réception$/:/^Éléments envoyés$/}).waitFor();
 }
 async sendMail(o,to,subject,from){
  await this.mailFolder(o,from,"inbox");
  const compose=o.locator('[data-action="compose"]');
  if(!await compose.isVisible()){
   const folders=o.locator('[data-action="mobile-folders"]:visible');await visibleOne(folders,"Menu Dossiers Outlook mobile");await folders.click();
  }
  await visibleOne(compose.filter({visible:true}),"Nouveau courrier");await compose.click();
  const f=o.locator("#ou-compose-form");await f.waitFor();const accountId=await o.locator(".ou-mail-account").filter({has:this.page.locator('.ou-mail-account-name[title='+JSON.stringify(from)+']')}).locator('[data-target-folder="inbox"]').getAttribute("data-account-folder");
  assert.ok(accountId);assert.equal(await select(f,"fromAccountId").inputValue(),accountId,"Expéditeur attendu");
  await setFields(f,{to,subject,body:"Contrôle de non-régression Burger King : "+subject});await button(f,/Envoyer/).click();await f.waitFor({state:"hidden"});
  await this.mailFolder(o,from,"sent");
  const sent=o.locator(".ou-message").filter({has:this.page.getByText(subject,{exact:true})});await visibleOne(sent,"Courriel effectivement envoyé : "+subject);
  await this.mailFolder(o,from,"inbox");
 }
 async receive(o,subject,email,{id=null,attachment=null}={}){
  await this.mailFolder(o,email,"inbox");
  const rows=o.locator(".ou-message");
  const m=id?rows.and(o.locator('[data-message='+JSON.stringify(id)+']')):rows.filter({has:this.page.getByText(subject,{exact:true})});
  await visibleOne(m,"Message reçu "+subject+" pour "+email);await m.click();
  const reading=o.locator(".ou-reading");await reading.getByRole("heading",{name:subject,exact:true}).waitFor();
  await reading.getByText("À : "+email,{exact:true}).waitFor();
  if(attachment){const part=reading.locator('[data-action="preview-attachment"]').filter({hasText:attachment});await visibleOne(part,"Pièce jointe reçue");assert.equal((await part.innerText()).replace(/^📎\s*/,"").trim(),attachment);}
  return m;
 }
 async receiveScan(computer,mfcName,email,document){
  // Observation du serveur et du journal MFC depuis l'export utilisateur,
  // puis lecture du même message dans Outlook. L'objet est historique ;
  // le nom du PDF est dans attachments, pas dans le sujet.
  const raw=await this.snapshot("scan-"+document.replace(/\.pdf$/i,""));
  const modules=raw.assembly.modules,device=asset(raw,mfcName);
  const attempts=modules.scan[device.id].attempts.filter(x=>x.document===document&&x.destination==="smtp");
  assert.equal(attempts.length,1,"Une tentative de scan SMTP");assert.equal(attempts[0].status,"termine","Scan SMTP terminé");
  const messages=Object.entries(modules.mail).flatMap(([server,state])=>state.messages.filter(m=>m.folder==="inbox"&&m.accountEmail.toLowerCase()===email.toLowerCase()&&m.subject==="Document numérisé"&&m.attachments?.some(a=>a.name===document&&a.type==="application/pdf")).map(m=>({server,m})));
  assert.equal(messages.length,1,"Courriel scan SMTP réellement déposé dans la boîte du destinataire");
  const {server,m}=messages[0];assert.equal(m.from,"scan@bk.test");assert.equal(m.to,email);
  const o=await this.outlook(computer);await this.receive(o,m.subject,email,{id:server+":"+m.id,attachment:document});
  return o;
 }
 async serviceOperation(type,material,fields={}){
  await this.nav("Configuration des services");const f=this.page.locator('form').filter({has:select(this.page,"type")}).filter({visible:true});
  await select(f,"service-scope").selectOption(material==="BK-MFC-Republique"?"mfc":material.startsWith("BK-PC-")?"computer":"server");await select(f,"type").selectOption(type);await chooseLabel(f,"assetId",material);await chooseMatching(select(f,"portId"),/^LAN0?1(?:\s|$)/);await setFields(f,fields);
  await button(f,"Appliquer le raccordement").click();
  await this.confirm("Appliquer");
  // Le host peut remonter la vue. La preuve de succès est le contrôle d'état
  // et de service après l'opération, pas un toast éphémère.
 }
 async roleLists(dialog){
  const tab=dialog.locator('[data-computer-admin="roles"]');if(await tab.count())await tab.click();
  const installed=sectionByHeading(dialog,/^Rôles installés$/i);
  const available=sectionByHeading(dialog,/^Rôles disponibles$/i);
  await visibleOne(installed,"Rôles installés");await visibleOne(available,"Rôles disponibles");
  return {installed,available};
 }
 async roleOpen(dialog,pattern){const {installed}=await this.roleLists(dialog);const b=button(installed,pattern);await visibleOne(b,"Ouvrir le rôle "+pattern);await b.click();}
 async roleInstall(dialog,pattern){
  const {available}=await this.roleLists(dialog);
  const roles=[["dhcp","Serveur DHCP"],["dns","Serveur DNS"],["http","Serveur HTTP"],["http","Serveur Web"],["identity","Identity Access"],["ad-ds","Services de domaine AD DS"],["smb","Service de fichiers SMB"],["mail","Serveur de messagerie"],["cloud","Service Cloud (HTTPS)"]];
  const candidates=[...new Set(roles.filter(([,title])=>typeof pattern==="string"?title===pattern:pattern.test(title)).map(([id])=>id))];assert.equal(candidates.length,1,"Rôle demandé ambigu : "+pattern);
  const role=available.locator('[data-server-role="'+candidates[0]+'"]:visible');
  await visibleOne(role,"Rôle disponible "+pattern);const id=await role.getAttribute("data-server-role");await button(role,/^Installer /i).click();
  // DHCP et DNS s'installent directement. Les autres rôles ouvrent leur formulaire natif.
  if(id==="http"){await button(dialog,"Installer le service HTTP").click();await this.confirm("Appliquer");}
  if(id==="identity"){await button(dialog,"Raccorder Identity Access").click();await this.confirm("Appliquer");}
  if(id==="smb"){await button(dialog,"Activer SMB").click();await this.confirm("Appliquer");}
  if(id==="mail")return; // création effective au premier domaine, par le parcours appelant
  const installed=(await this.roleLists(dialog)).installed;await button(installed,pattern).waitFor();
 }
 async focusVpn(desktop){const task=button(desktop.locator(".c2win-taskbar"),"Afficher Client VPN");if(await task.count())await task.click();else if(!await desktop.locator(".c2win-window:visible").filter({has:this.page.getByLabel("Service VPN",{exact:true})}).count())await this.app(desktop,/VPN nomade|Client VPN/i); }
 async browser(desktop){await this.app(desktop,/Navigateur Web|Google Chrome|Microsoft Edge|Firefox/i);const win=desktop.locator(".c2win-window").filter({has:this.page.getByRole("textbox",{name:"Adresse Web",exact:true})}).filter({visible:true});await visibleOne(win,"Navigateur historique");return win;}
 async browse(win,url){const addr=field(win,"Adresse Web");const iface=win.locator("select");await chooseMatching(iface,/^LAN0?1 · /);await addr.fill(url);await addr.press("Enter");}
}
export async function runSuite(label,cases){
 const dir=process.argv[2],out=process.argv[3]??dir,base=process.env.BK_URL;assert.ok(base,"BK_URL du banc candidat obligatoire (aucun repli vers le banc gelé)");
 const refs=bothReferences(dir);await mkdir(out,{recursive:true});
 const results=[],browser=await chromium.launch({args:["--no-sandbox"]});
 try{for(const [theme,viewport] of [["light",{width:1440,height:900}],["dark",{width:390,height:844}]]){
  for(const [id,fn] of cases){
   const context=await browser.newContext({colorScheme:theme,viewport,acceptDownloads:true});
   const page=await context.newPage();page.setDefaultTimeout(10000);const ui=new UI(page,base,refs,out,theme);
   try{const evidence=await fn(ui);assert.deepEqual(ui.errors,[],"Erreurs navigateur");await ui.screenshot(label+"-"+id);results.push({theme,id,status:"OK",evidence});console.log("OK",theme,id);}
   catch(e){await ui.screenshot(label+"-"+id+"-ECHEC").catch(()=>{});results.push({theme,id,status:"ECHEC",evidence:e.stack});console.error("ECHEC",theme,id,e.message);}
   finally{await context.close();}
  }
 }}finally{await browser.close();await writeFile(resolve(out,label+".json"),JSON.stringify(results,null,2));}
 if(results.length!==cases.length*2||results.some(r=>r.status!=="OK"))process.exitCode=1;
}
