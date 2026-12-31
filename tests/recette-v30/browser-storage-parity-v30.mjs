/* V30 M04 — ST-01 et ST-02 exacts, produit local réel.
 * Les helpers UI viennent de tests/browser-storage-v29.mjs ; aucun accès direct
 * aux moteurs et aucun état injecté. D: est configuré pour Documents, jamais E:
 * pour la clé. Le produit remplace les onglets du banc historique par les vues.
 */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright";
const base=process.env.PRODUCT_URL;
assert.ok(base,"PRODUCT_URL requis");
const origin=new URL(base).origin;
assert.ok(["127.0.0.1","localhost","[::1]"].includes(new URL(base).hostname)&&new URL(base).pathname.endsWith("/index.html"),"Entrée autonome locale réelle requise");
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});
const button=(root,name)=>root.getByRole("button",{name,exact:typeof name==="string"}).filter({visible:true});
const field=(root,name)=>root.getByLabel(name,{exact:true}).filter({visible:true});
const state=raw=>raw.assembly.modules;
async function run(mode,viewport){
 const context=await browser.newContext({viewport,colorScheme:mode,acceptDownloads:true});
 const page=await context.newPage(),errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 const forbidden=[];
 const allowed=url=>{const u=new URL(url);return ["blob:","data:"].includes(u.protocol)||(u.origin===origin&&!/c2[-_]?lab/i.test(u.pathname));};
 page.on("request",r=>{if(!allowed(r.url()))forbidden.push(r.url());});
 page.on("response",r=>{if(r.status()>=400&&allowed(r.url()))errors.push("HTTP "+r.status()+" "+r.url());});
 await context.route("**/*",route=>allowed(route.request().url())?route.continue():route.abort());
 const closeAdmin=async()=>{const d=page.locator(".r2-admin-window:visible");if(await d.count()){await button(d,"Fermer l’administration").click();await d.waitFor({state:"detached"});}};
 const nav=async name=>{await closeAdmin();await button(page.getByRole("navigation",{name:"Navigation principale"}),name).click();};
 const confirm=async name=>{const d=page.locator(".c2-modal").getByRole("dialog");await button(d,name).click();await d.waitFor({state:"detached"});};
 const save=async()=>{await nav("Sauvegardes");const d=page.waitForEvent("download");await button(page,"Exporter la sauvegarde").click();const raw=JSON.parse(await readFile(await(await d).path(),"utf8"));assert.equal(raw.format,"r2d3-functional-state");return raw;};
 const restore=async raw=>{await nav("Sauvegardes");const old=await page.locator("#parc").elementHandle();await page.locator('input[type="file"]').setInputFiles({name:"storage-parity-v30.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(raw))});await confirm("Restaurer");await page.waitForFunction(n=>!n.isConnected,old);await old.dispose();await page.getByRole("navigation",{name:"Navigation principale"}).waitFor();};
 const make=async name=>{await nav("Parc");await button(page,/Nouvel équipement/).click();const tile=page.getByRole("group",{name:"Choisir un profil"}).locator("[data-profile-id]").filter({has:page.getByText("Ordinateur",{exact:true})});assert.equal(await tile.count(),1);await tile.click();const picker=page.locator(".r2-create-picker:visible");await field(picker,"Nom").fill(name);await field(picker,"Type d’ordinateur").selectOption({label:"PC fixe"});await button(picker,"Créer").click();await page.getByRole("heading",{name,exact:true}).waitFor();};
 const open=async name=>{await nav("Parc");await page.getByRole("link",{name,exact:true}).click();await page.locator("summary").filter({hasText:/^Stockage$/}).click();const panel=page.locator(".storage-panel-v29:visible");await panel.waitFor();return panel;};
 const f=(panel,id)=>panel.locator('[data-storage-id="'+id+'"]');

 const selectFreePort=async panel=>{const port=panel.locator('select[name="usb-port"]');const value=await port.locator("option").evaluateAll(es=>es.find(e=>e.value)?.value);assert.ok(value,"Port USB libre");await port.selectOption(value);};
 const pc="PC-STORAGE",mfc="MFC-STORAGE";
 const diskSerial="M04-NVME";
 const getPc=raw=>state(raw).registry.assets.find(x=>x.name===pc);
 const getMfc=raw=>state(raw).registry.assets.find(x=>x.name===mfc);
 const verifyPc=raw=>{
  const a=getPc(raw);assert.ok(a);
  const disk=a.disks.find(d=>d.numeroSerie===diskSerial);assert.ok(disk);
  assert.equal(disk.type,"SSD NVMe");assert.equal(disk.interface,"NVMe");assert.equal(disk.capaciteGo,1000);
  const volume=state(raw).registry.storageLayout.volumes.find(v=>v.supportId===disk.id&&v.name==="Documents");
  assert.ok(volume);assert.equal(volume.lengthMB,100000);return a;
 };
 try{
  assert.equal((await page.goto(base)).status(),200);
  await make(pc);
  let panel=await open(pc);
  await button(panel,"Ajouter un disque").click();
  await f(panel,"type").selectOption("SSD NVMe");await f(panel,"interface").selectOption("NVMe");await f(panel,"capacity").fill("1000");
  await f(panel,"unit").selectOption("Go");await f(panel,"serial").fill(diskSerial);
  await f(panel,"form").getByRole("button",{name:"Enregistrer",exact:true}).click();
  const row=f(panel,"disks").locator("tr").filter({hasText:diskSerial});await row.waitFor();
  const disk=(await row.locator("td").first().innerText()).trim();
  await f(panel,"support").selectOption(disk);
  await f(panel,"layout-map").getByRole("button",{name:/Non alloué/}).click();
  await f(panel,"volume-name").fill("Documents");await f(panel,"volume-capacity").fill("100");await f(panel,"volume-unit").selectOption("Go");
  await f(panel,"volume-form").getByRole("button",{name:"Enregistrer",exact:true}).click();
  await field(panel,"Lettre de Documents").selectOption("D");
  await button(panel,"Documents (D:)").click();
  await field(panel,"Nom du fichier").fill("rapport.pdf");await button(panel,"Créer le fichier").click();
  await panel.getByText("rapport.pdf",{exact:true}).waitFor();
  // Quitter réellement la vue et reconstruire la fiche, et non cacher le DOM.
  const before=await save();verifyPc(before);
  panel=await open(pc);await button(panel,"Documents (D:)").click();
  await panel.getByText("rapport.pdf",{exact:true}).waitFor();
  assert.deepEqual(errors,[]);assert.deepEqual(forbidden,[]);
  console.log("ST-01 PASS",mode,viewport);
  // Même PC : Documents occupe D:, E: doit rester libre avant insertion.
  const labels=await panel.locator("[data-usb-readers] button").allTextContents();
  assert.ok(labels.includes("Documents (D:)"));assert.ok(labels.every(x=>!x.endsWith("(E:)")));
  await nav("Parc");await button(page,/Nouvel équipement/).click();
  await page.getByRole("group",{name:"Choisir un profil"}).locator("[data-profile-id]").filter({has:page.getByText("Imprimante",{exact:true})}).click();
  const picker=page.locator(".r2-create-picker:visible");
  await field(picker,"Nom").fill(mfc);await field(picker,"Mode d’impression").selectOption({label:"Couleur"});await field(picker,"Scanner intégré").selectOption({label:"Oui"});
  await button(picker,"Créer").click();await page.getByRole("heading",{name:mfc,exact:true}).waitFor();
  const initial=await save(),keyId=state(initial).storage.usbReserveId;
  const key=state(initial).storage.spaces.find(s=>s.id===keyId);
  assert.ok(key);assert.deepEqual(key.files,[]);assert.equal(state(initial).storage.mounts.some(m=>m.spaceId===keyId),false);
  await nav("Parc");await page.getByRole("link",{name:mfc,exact:true}).click();
  await button(page.locator(".r2-detail-header"),"Administration").click();
  const d=page.locator(".r2-admin-window:visible");await d.waitFor();
  // RC3 : la clé se manipule sur l’appareil, la lecture démarre dans Scanner.
  const physical=button(d,"Manipulations physiques");
  await physical.click();
  await d.locator('select[name="usb-space"]').selectOption(keyId);await selectFreePort(d);await button(d,"Insérer la clé USB").click();
  await button(d,"Scanner").click();
  const scan=d.locator('[data-mfc-form="usb-scan"]');await field(scan,"Document").fill("scan001.pdf");await button(scan,"Numériser").click();
  await d.locator("[data-mfc-files]").getByText("scan001.pdf",{exact:true}).waitFor({timeout:30000});
  assert.doesNotMatch(await d.locator("[data-mfc-readers]").innerText(),/\b[A-Z]:/);
  await physical.click();
  await button(d,"Retirer la clé USB").click();await closeAdmin();
  panel=await open(pc);await panel.locator('select[name="usb-space"]').selectOption(keyId);
  await selectFreePort(panel);await button(panel,"Insérer la clé USB").click();
  await button(panel,key.name+" (E:)").click();
  await panel.getByText("scan001.pdf",{exact:true}).waitFor();
  const verifyTransfer=raw=>{
   const a=verifyPc(raw),device=getMfc(raw),s=state(raw).storage;
   const mount=s.mounts.find(m=>m.spaceId===keyId);assert.ok(mount);assert.equal(mount.assetId,a.id);assert.equal(mount.letter,"E:");
   assert.equal(s.mounts.filter(m=>m.spaceId===keyId).length,1);assert.deepEqual(s.spaces.find(x=>x.id===keyId).files,["scan001.pdf"]);
   assert.notEqual(s.usbReserveId,keyId);
   assert.deepEqual(s.spaces.find(x=>x.id===s.usbReserveId).files,[]);
   assert.equal(state(raw).scan[device.id].attempts.filter(x=>x.document==="scan001.pdf"&&x.code==="scan_completed").length,1);
  };
  const transferred=await save();verifyTransfer(transferred);
  await restore(transferred);
  panel=await open(pc);await button(panel,key.name+" (E:)").click();await panel.getByText("scan001.pdf",{exact:true}).waitFor();
  await button(panel,"Documents (D:)").click();await panel.getByText("rapport.pdf",{exact:true}).waitFor();
  const final=await save();verifyTransfer(final);assert.deepEqual(state(final).storage,state(transferred).storage);
  assert.deepEqual(errors,[]);assert.deepEqual(forbidden,[]);
  console.log("ST-02 PASS",mode,viewport);
 }finally{await context.close();}
}
try{await run("light",{width:1440,height:900});await run("dark",{width:390,height:844});}finally{await browser.close();}
