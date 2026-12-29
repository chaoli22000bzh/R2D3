/* M04 LAB-12 et LAB-13 : produit autonome, mêmes interfaces que les élèves.
 * Préparation via le banc agence existant, commandes métier réelles, puis import
 * par le dialogue utilisateur. Pas d'injection dans le DOM ni de réseau simulé
 * par interception des requêtes applicatives. Les seules interceptions bloquent
 * les sorties Internet pour vérifier l'autonomie du candidat.
 */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright";
import {agency,directory,eth,email,password,url} from "../agency-v27.mjs";
const base=process.env.PRODUCT_URL;
assert.ok(base&&new URL(base).pathname.endsWith("/index.html")&&["127.0.0.1","localhost","[::1]"].includes(new URL(base).hostname),"Entrée produit locale requise");
const origin=new URL(base).origin;
const button=(root,name)=>root.getByRole("button",{name,exact:typeof name==="string"}).filter({visible:true});
const state=raw=>raw.assembly.modules;
const pc="PC-ACCUEIL",mfc="MFC-ACCUEIL";
function fixture(){
 const h=agency(),{bank,context,pc,mfc,srv,send}=h;
 try{
  context.actorId="user-7";
  bank.configureServices({type:"cloud.account.add",assetId:srv.id,portId:eth(srv),url,login:"pierre",password:"demo-pierre",path:"/Personnel"});
  context.actorId="user-4";
  const {sessionId}=directory(h);
  const cfg=bank.serviceDefinitions().mail.servers[0].scenario.accounts.find(a=>a.email===email);
  send("outlook.operation",pc,{sessionId,account:{id:"m04",email,type:cfg.type,...cfg.settings},operation:"validate",data:{}});
  const disk=send("component.add",pc,{kind:"disk",info:{type:"SSD NVMe",interface:"NVMe",capaciteGo:1000,numeroSerie:"M04-LAB13"}}).component.id;
  const volume=send("storage.volume.layout",pc,{action:"create",info:{supportId:disk,startMB:0,name:"Documents",capacity:100,unit:"Go"}}).volume;
  send("storage.volume.setReader",pc,{volumeId:volume.id,letter:"D"});
  const spaceId="usb-1",mount=a=>send("storage.usb.mount",a,{spaceId,portId:a.ports.find(p=>p.type==="usb-a").id});
  mount(mfc);send("scan.submit",mfc,{destination:"usb_key",document:"scan.pdf",spaceId});send("storage.usb.remove",mfc,{spaceId});mount(pc);
  assert.deepEqual(h.query("storage.files",pc,{letter:"E:"}).files,["scan.pdf"]);
  return {raw:JSON.parse(JSON.stringify(bank.exportState())),sessionId,disk,spaceId};
 }finally{bank.destroy();}
}
const source=fixture();
const selectedCase=process.env.M04_BROWSER_CASE??"all",selectedTheme=process.env.M04_BROWSER_THEME??"both";
assert.ok(["all","LAB-12","LAB-13"].includes(selectedCase),"M04_BROWSER_CASE : all, LAB-12 ou LAB-13");
assert.ok(["both","light","dark"].includes(selectedTheme),"M04_BROWSER_THEME : both, light ou dark");
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});
async function run(colorScheme,viewport,lab){
 const context=await browser.newContext({colorScheme,viewport,acceptDownloads:true});
 const page=await context.newPage(),errors=[],forbidden=[];
 const allowed=url=>{const u=new URL(url);return ["blob:","data:"].includes(u.protocol)||(u.origin===origin&&!/c2[-_]?lab/i.test(u.pathname));};
 page.on("pageerror",e=>errors.push(e.message));
 page.on("request",r=>{if(!allowed(r.url()))forbidden.push(r.url());});
 page.on("response",r=>{if(r.status()>=400&&allowed(r.url()))errors.push("HTTP "+r.status()+" "+r.url());});
 await context.route("**/*",route=>allowed(route.request().url())?route.continue():route.abort());
 const closeAdmin=async()=>{const d=page.locator(".r2-admin-window:visible");if(await d.count()){await button(d,"Fermer l’administration").click();await d.waitFor({state:"detached"});}};
 const nav=async name=>{await closeAdmin();await button(page.getByRole("navigation",{name:"Navigation principale"}),name).click();};
 const open=async name=>{await nav("Parc");await page.getByRole("link",{name,exact:true}).click();};
 const admin=async name=>{await open(name);await button(page.locator(".r2-detail-header"),"Administration").click();const d=page.locator(".r2-admin-window:visible");await d.waitFor();return d;};
 const save=async()=>{await nav("Sauvegardes");const p=page.waitForEvent("download");await button(page,"Exporter la sauvegarde").click();return JSON.parse(await readFile(await(await p).path(),"utf8"));};
 const restore=async raw=>{await nav("Sauvegardes");const old=await page.locator("#parc").elementHandle();assert.ok(old);await page.locator('input[type="file"]').setInputFiles({name:"m04-services.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(raw))});await button(page.locator(".c2-modal").getByRole("dialog"),"Restaurer").click();await page.waitForFunction(n=>!n.isConnected,old);await old.dispose();await page.getByRole("link",{name:pc,exact:true}).waitFor();};
 const storagePanel=async()=>{await open(pc);await page.locator("summary").filter({hasText:/^Stockage$/}).click();const panel=page.locator(".storage-panel-v29:visible");await panel.waitFor();return panel;};
 const choices=async(expected,attach=false)=>{
  const d=await admin(pc);await d.locator('[data-computer-admin="desktop"]').click();
  const desktop=d.locator('[data-computer-admin-panel="desktop"]:visible'),active=desktop.locator('select[name="identity-session"]');
  if(await desktop.locator('[name="identity-session"]').isHidden())await button(desktop,"Gérer les sessions").click();
  await active.waitFor({state:"visible"});await active.selectOption(source.sessionId);
  assert.equal(await active.inputValue(),source.sessionId);
  await desktop.getByText(/^Session active · .+\\lea$/i).waitFor();
  await desktop.locator('.c2win-icons [data-app="outlook"]:visible').click();const outlook=desktop.locator(".ou-app:visible");await outlook.waitFor();
  assert.equal(await outlook.locator(".ou-mail-account-name[title="+JSON.stringify(email)+"]").count(),1);
  // La projection Outlook conserve compose.open lors de la fermeture du bureau.
  // Le nouveau message doit partir d’une fenêtre de composition réellement fermée.
  await outlook.locator(".ou-compose").waitFor({state:"detached"});
  if(!await outlook.locator('[data-action="compose"]:visible').count())await outlook.locator('[data-action="mobile-folders"]:visible').click();
  await outlook.locator('[data-action="compose"]:visible').click();const form=outlook.locator("#ou-compose-form");await form.waitFor();
  await form.locator('[data-action="choose-attachment"]').click();
  const select=form.locator("#ou-attachment-file");await select.waitFor();
  assert.deepEqual((await select.locator("option").allTextContents()).sort(),[...expected].sort());
  if(attach){await select.selectOption({label:"E: scan.pdf"});await button(form,"Joindre").click();await form.locator('[data-action="preview-draft-attachment"]').filter({hasText:"scan.pdf"}).waitFor();}
  else {if(!expected.length){await form.getByText("Aucun fichier accessible.",{exact:true}).waitFor();assert.equal(await button(form,"Joindre").isDisabled(),true);}await button(form,"Annuler").click();}
  // Fermer par l’action utilisateur prévue, qui conserve le brouillon si rempli.
  // « Annuler » ci-dessus ne ferme que le sélecteur de pièces jointes.
  await outlook.locator('.ou-compose [data-action="close-compose"]').click();
  await outlook.locator(".ou-compose").waitFor({state:"detached"});
  await closeAdmin();
 };
 const connect=async(root,login,secret)=>{await root.locator("input[type=url]:visible").fill(url);await root.locator('[name="login"]:visible').fill(login);await root.locator('[name="password"]:visible').fill(secret);await button(root,"Se connecter").click();await button(root,"Se déconnecter").waitFor();};
 const cloudScanner=async()=>{const d=await admin(mfc);await button(d,"Scanner").click();const login=d.locator("[data-cloud-login]");await login.waitFor();return {d,login,form:d.locator('[data-mfc-form="cloud-scan"]')};};
 const scan=async({d,form},doc)=>{await form.locator('[name="document"]').fill(doc);await button(form,"Numériser").click();await d.locator('[data-scan-progress][data-phase="success"]').waitFor({timeout:30000});};
 const cloudPc=async()=>{await nav("Cloud");await page.locator('[name="cloud-pc"]').selectOption({label:pc});return page.locator('[name="cloud-pc"]').locator("xpath=../..");};
 const files=async(expected)=>{
  const picker=page.locator('[name="cloud-pc"]');await picker.waitFor();const root=picker.locator("xpath=../..");
  // Seul le UL de la consultation est un enfant direct de la vue.
  const list=root.locator(":scope > ul > li");
  assert.deepEqual((await list.allTextContents()).sort(),[...expected].sort());
 };
 const fit=async()=>{const observed=await page.evaluate(()=>({fits:document.documentElement.scrollWidth<=innerWidth,theme:document.documentElement.dataset.ctpTheme,scheme:getComputedStyle(document.documentElement).colorScheme}));assert.equal(observed.fits,true,"Pas de débordement horizontal Cloud");assert.equal(observed.theme,colorScheme==="dark"?"dark":"pure");assert.equal(observed.scheme,colorScheme);};
 try{
  assert.equal((await page.goto(base)).status(),200);await restore(source.raw);
  if(lab==="LAB-13"){
  // LAB-13 : appeler la vraie liste Outlook, jamais reconstituer son filtre en test.
  await choices(["E: scan.pdf"]);
  let panel=await storagePanel();await button(panel,"Documents (D:)").click();await panel.getByLabel("Nom du fichier",{exact:true}).fill("rapport.pdf");await button(panel,"Créer le fichier").click();await panel.getByText("rapport.pdf",{exact:true}).waitFor();
  await choices(["D: rapport.pdf","E: scan.pdf"],true);
  panel=await storagePanel();await panel.locator('[name="usb-space"]').selectOption(source.spaceId);await button(panel,"Retirer la clé USB").click();
  await choices(["D: rapport.pdf"]);
  panel=await storagePanel();const row=panel.locator('[data-storage-id="disks"] tr').filter({hasText:"M04-LAB13"});await row.waitFor();await button(row,"Retirer").click();
  await choices([]);
  const afterStorage=await save();
  assert.equal(state(afterStorage).registry.assets.find(a=>a.name===pc).disks.some(d=>d.id===source.disk),false);
  assert.equal(state(afterStorage).storage.mounts.some(m=>m.spaceId===source.spaceId),false);
  assert.deepEqual(errors,[]);assert.deepEqual(forbidden,[]);
  console.log("LAB-13 liste Outlook PASS",colorScheme);
  }
  if(lab==="LAB-12"){
  // LAB-12 : premier dépôt, DNS réellement débranché, refus de nouvelle opération
  // (l'UI désactive le bouton quand aucun dossier n'est accessible), reprise.
  let s=await cloudScanner();await connect(s.login,"lea",password);await scan(s,"scan001.pdf");await closeAdmin();
  await cloudPc();await connect(page,"lea",password);await page.getByText("scan001.pdf",{exact:true}).waitFor();await files(["scan001.pdf"]);await fit();
  const before=await save(),reg=state(before).registry,dns=reg.assets.find(a=>a.name==="DNS");
  const port=dns.ports.find(p=>p.type==="ethernet-rj45"&&p.connectedCableIds.length===1),cable=reg.cables.find(c=>c.id===port.connectedCableIds[0]);
  assert.ok(cable);const end=cable.ends.findIndex(e=>e?.portId===port.id);assert.ok(end===0||end===1);const letter=end===0?"A":"B";
  const cableView=async()=>{await nav("Câblage");const visual=page.locator("#cabling-visual");if(!await visual.isVisible())await page.getByText("Gestion des cordons et raccordements détaillés",{exact:true}).click();await visual.waitFor();await button(visual,cable.id).click();return visual;};
  let visual=await cableView();await button(visual,"Débrancher "+letter).click();
  const cut=await save();assert.equal(state(cut).registry.cables.find(c=>c.id===cable.id).ends[end],null);
  s=await cloudScanner();const availability=s.d.locator("[data-cloud-availability]");await availability.waitFor({state:"visible"});assert.equal(await availability.innerText(),"Résolution DNS impossible.");
  await s.form.locator('[name="document"]').fill("scan002.pdf");
  assert.equal(await button(s.form,"Numériser").isDisabled(),true);await closeAdmin();
  const failed=await save();assert.deepEqual(state(failed).cloud,state(before).cloud);
  visual=await cableView();await button(visual,"Raccorder "+letter).click();await visual.locator(".cv-device").filter({hasText:"DNS"}).getByRole("button",{name:port.name,exact:true}).click();
  const repaired=await save();assert.equal(state(repaired).registry.cables.find(c=>c.id===cable.id).ends[end].portId,port.id);
  s=await cloudScanner();await scan(s,"scan002.pdf");await closeAdmin();
  await cloudPc();await page.getByText("scan002.pdf",{exact:true}).waitFor();await files(["scan001.pdf","scan002.pdf"]);await fit();
  await button(page,"Se déconnecter").click();await connect(page,"pierre","demo-pierre");await files([]);await fit();
  const saved=await save();const cloud=Object.values(state(saved).cloud)[0];
  assert.deepEqual(cloud.accounts.find(a=>a.login==="lea").folders[0].files,["scan001.pdf","scan002.pdf"]);
  assert.deepEqual(cloud.accounts.find(a=>a.login==="pierre").folders[0].files,[]);
  await restore(saved);await cloudPc();await button(page,"Se connecter").waitFor();await connect(page,"lea",password);
  await page.getByText("scan002.pdf",{exact:true}).waitFor();await files(["scan001.pdf","scan002.pdf"]);await fit();
  const final=await save();assert.deepEqual(state(final).cloud,state(saved).cloud);
  assert.deepEqual(errors,[]);assert.deepEqual(forbidden,[]);
  console.log("LAB-12 Cloud DNS PASS",colorScheme);
  }
 }finally{await context.close();}
}
// Un contexte et un import frais par sous-parcours ; un échec Outlook ne
// doit plus empêcher le Cloud de s’exécuter ni masquer son résultat.
const failures=[];
try{
 for(const [theme,viewport] of [["light",{width:1440,height:900}],["dark",{width:390,height:844}]]){
  if(selectedTheme!=="both"&&selectedTheme!==theme)continue;
  for(const lab of ["LAB-13","LAB-12"]){
   if(selectedCase!=="all"&&selectedCase!==lab)continue;
   try{await run(theme,viewport,lab);}catch(error){failures.push(new Error(lab+" "+theme,{cause:error}));console.error("FAIL",lab,theme,error);}
  }
 }
}finally{await browser.close();}
if(failures.length)throw new AggregateError(failures,"Échec des parcours M04");
