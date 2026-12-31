/* Recette préparée pour le vrai produit V29, après autorisation de raccordement.
 * PRODUCT_URL doit désigner index.html du candidat. Aucune injection de moteur.
 * Ne pas exécuter contre V28 ; les nouveaux contrôles doivent être présents.
 */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright";
const base=process.env.PRODUCT_URL;
assert.ok(base&&new URL(base).pathname.endsWith("/index.html"),"Entrée autonome réelle requise");
const browser=await chromium.launch();
const button=(root,name)=>root.getByRole("button",{name,exact:typeof name==="string"}).filter({visible:true});
const field=(root,name)=>root.getByLabel(name,{exact:true}).filter({visible:true});
const state=raw=>raw.assembly.modules;
async function run(mode,viewport){
 const context=await browser.newContext({viewport,colorScheme:mode,acceptDownloads:true});
 const page=await context.newPage(),errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 const closeAdmin=async()=>{const d=page.locator(".r2-admin-window:visible");if(await d.count()){await button(d,"Fermer l’administration").click();await d.waitFor({state:"detached"});}};
 const nav=async name=>{await closeAdmin();await button(page.getByRole("navigation",{name:"Navigation principale"}),name).click();};
 const confirm=async name=>{const d=page.locator(".c2-modal").getByRole("dialog");await button(d,name).click();await d.waitFor({state:"detached"});};
 const save=async()=>{await nav("Sauvegardes");const d=page.waitForEvent("download");await button(page,"Exporter la sauvegarde").click();const raw=JSON.parse(await readFile(await(await d).path(),"utf8"));assert.equal(raw.format,"r2d3-functional-state");return raw;};
 const restore=async raw=>{await nav("Sauvegardes");const old=await page.locator("#parc").elementHandle();await page.locator('input[type="file"]').setInputFiles({name:"storage-v29.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(raw))});await confirm("Restaurer");await page.waitForFunction(n=>!n.isConnected,old);await old.dispose();await page.getByRole("navigation",{name:"Navigation principale"}).waitFor();};
 const make=async name=>{await nav("Parc");await button(page,/Nouvel équipement/).click();const tile=page.getByRole("group",{name:"Choisir un profil"}).locator("[data-profile-id]").filter({has:page.getByText("Ordinateur",{exact:true})});assert.equal(await tile.count(),1);await tile.click();const picker=page.locator(".r2-create-picker:visible");await field(picker,"Nom").fill(name);await field(picker,"Type d’ordinateur").selectOption({label:"PC fixe"});await button(picker,"Créer").click();await page.getByRole("heading",{name,exact:true}).waitFor();};
 const open=async name=>{await nav("Parc");await page.getByRole("link",{name,exact:true}).click();await page.locator("summary").filter({hasText:/^Stockage$/}).click();const panel=page.locator(".storage-panel-v29:visible");await panel.waitFor();return panel;};
 const f=(panel,id)=>panel.locator('[data-storage-id="'+id+'"]');
 const add=async(panel,cap,serial)=>{
  await button(panel,"Ajouter un disque").click();
  await f(panel,"type").selectOption("HDD");
  await f(panel,"interface").selectOption("SATA");
  await f(panel,"capacity").fill(String(cap));
  await f(panel,"serial").fill(serial);
  await f(panel,"form").getByRole("button",{name:"Enregistrer",exact:true}).click();
  const row=f(panel,"disks").locator("tr").filter({hasText:serial});await row.waitFor();return (await row.locator("td").first().innerText()).trim();
 };
 const remove=async(panel,disk)=>button(f(panel,"disks").locator("tr").filter({has:page.getByText(disk,{exact:true})}),"Retirer").click();
 const install=async(panel,disk)=>button(f(panel,"detached").locator("tr").filter({has:page.getByText(disk,{exact:true})}),"Installer").click();
 const selectFreePort=async panel=>{const port=panel.locator('select[name="usb-port"]');const value=await port.locator("option").evaluateAll(es=>es.find(e=>e.value)?.value);assert.ok(value,"Port USB libre");await port.selectOption(value);};
 try{
  assert.equal((await page.goto(base)).status(),200);
  await make("PC-RAID");await make("PC-USB");
  let panel=await open("PC-RAID"),disks=[];
  for(const [i,cap] of [4000,8000,8000,8000].entries())disks.push(await add(panel,cap,"REC-D"+i));
  await f(panel,"raid-level").selectOption("5");
  for(const [i,d] of disks.entries())await panel.locator('[data-disk-id="'+d+'"]').selectOption(i===3?"spare":"active");
  await button(panel,"Créer la grappe").click();
  await panel.getByText(/RAID 5.*8 To utiles.*Disponible/).waitFor();
  assert.equal(await panel.locator(".raid-results-ui .raid-metric").count(),5);
  const support=f(panel,"support");const raidId=await support.locator("option").evaluateAll(es=>es.find(e=>e.value.startsWith("raid-"))?.value);assert.ok(raidId);
  await support.selectOption(raidId);await f(panel,"layout-map").getByRole("button",{name:/Non alloué/}).click();
  await f(panel,"volume-name").fill("Archives");await f(panel,"volume-capacity").fill("1000");
  await f(panel,"volume-form").getByRole("button",{name:"Enregistrer",exact:true}).click();
  await field(panel,"Lettre de Archives").selectOption("D");
  assert.ok(await f(panel,"layout-map").getByRole("button",{name:/Archives/}).count());
  await remove(panel,disks[0]);await panel.getByRole("progressbar",{name:"Progression de la reconstruction"}).waitFor();
  const mid=await save(),g=state(mid).registry.raids.find(x=>x.id===raidId);assert.ok(g.rebuild&&g.rebuild.progress<100&&!g.failed);
  await restore(mid);panel=await open("PC-RAID");
  await panel.getByText(/RAID 5.*8 To utiles.*Disponible/).waitFor({timeout:65000});
  let done=state(await save());const restored=done.registry.raids.find(x=>x.id===raidId);assert.equal(restored.rebuild,undefined);assert.equal(restored.memberCapacityTB,4);assert.ok(restored.members.some(m=>m.diskId===disks[3]&&m.role==="active"));
  assert.ok(done.registry.storageLayout.volumes.some(v=>v.supportId===raidId&&v.name==="Archives"));
  panel=await open("PC-RAID");
  const spare=await add(panel,8000,"REC-NEW-SPARE");
  await panel.getByLabel("Nouveau Spare",{exact:true}).selectOption(spare);await button(panel,"Ajouter comme Spare").click();
  await remove(panel,disks[1]);await panel.getByRole("progressbar").waitFor();
  await remove(panel,disks[2]);await f(panel,"raid-list").getByText(/RAID 5.*HS/).waitFor();
  const hs=await save();assert.equal(state(hs).registry.raids.find(x=>x.id===raidId).failed,true);
  await restore(hs);panel=await open("PC-RAID");await install(panel,disks[1]);await install(panel,disks[2]);await f(panel,"raid-list").getByText(/RAID 5.*HS/).waitFor();
  await button(panel,"Dissoudre").click();await confirm("Annuler");await f(panel,"raid-list").getByText(/RAID 5.*HS/).waitFor();
  await button(panel,"Dissoudre").click();await confirm("Dissoudre");await f(panel,"raid-list").getByText(/RAID 5.*HS/).waitFor({state:"detached"});
  let saved=await save();assert.ok(!state(saved).registry.raids.some(x=>x.id===raidId));assert.ok(!state(saved).registry.storageLayout.volumes.some(v=>v.supportId===raidId));
  // Transfert USB, identité persistante et réserve toujours disponible.
  panel=await open("PC-USB");const before=state(saved).storage,first=before.usbReserveId;
  assert.ok(first&&before.spaces.some(s=>s.id===first&&s.files.length===0));
  const select=panel.locator('select[name="usb-space"]');await select.selectOption(first);await selectFreePort(panel);await button(panel,"Insérer la clé USB").click();
  await panel.getByText("Clé USB insérée.",{exact:true}).waitFor();
  await field(panel,"Nom du fichier").fill("rapport-v29.pdf");await button(panel,"Créer le fichier").click();
  await panel.getByText("rapport-v29.pdf",{exact:true}).waitFor();
  await button(panel,"Retirer la clé USB").click();
  const withFile=await save(),usb=state(withFile).storage;
  assert.notEqual(usb.usbReserveId,first);assert.deepEqual(usb.spaces.find(s=>s.id===first).files,["rapport-v29.pdf"]);
  assert.deepEqual(usb.spaces.find(s=>s.id===usb.usbReserveId).files,[]);
  await restore(withFile);panel=await open("PC-RAID");await panel.locator('select[name="usb-space"]').selectOption(first);await selectFreePort(panel);await button(panel,"Insérer la clé USB").click();await panel.getByText("rapport-v29.pdf",{exact:true}).waitFor();
  const transfer=state(await save()).storage;assert.equal(transfer.usbReserveId,usb.usbReserveId);assert.deepEqual(transfer.spaces.find(s=>s.id===first).files,["rapport-v29.pdf"]);
  // Déplacement d'un disque autonome avec données et réattribution de lettre.
  panel=await open("PC-RAID");await button(panel,"Retirer la clé USB").click();
  const moved=await add(panel,1000,"REC-MOBILE-DISK");
  await f(panel,"support").selectOption(moved);await f(panel,"layout-map").getByRole("button",{name:/Non alloué/}).click();
  await f(panel,"volume-name").fill("Mobilité");await f(panel,"volume-capacity").fill("200");await f(panel,"volume-form").getByRole("button",{name:"Enregistrer",exact:true}).click();
  await field(panel,"Lettre de Mobilité").selectOption("F");
  await button(panel,"Mobilité (F:)").click();await field(panel,"Nom du fichier").fill("mobilite.txt");await button(panel,"Créer le fichier").click();
  await remove(panel,moved);panel=await open("PC-USB");await install(panel,moved);await f(panel,"support").selectOption(moved);
  await field(panel,"Lettre de Mobilité").selectOption("G");await button(panel,"Mobilité (G:)").click();await panel.getByText("mobilite.txt",{exact:true}).waitFor();
  // MFC depuis un parc vide et utilisateur ordinaire rattaché à un seul PC.
  await nav("Parc");await button(page,/Nouvel équipement/).click();
  await page.getByRole("group",{name:"Choisir un profil"}).locator("[data-profile-id]").filter({has:page.getByText("Imprimante",{exact:true})}).click();
  const picker=page.locator(".r2-create-picker:visible");await field(picker,"Nom").fill("MFC-USB");
  await field(picker,"Mode d’impression").selectOption({label:"Couleur"});await field(picker,"Scanner intégré").selectOption({label:"Oui"});
  await button(picker,"Créer").click();await page.getByRole("heading",{name:"MFC-USB",exact:true}).waitFor();
  await nav("Utilisateurs");await button(page,"Ajouter un utilisateur").click();const form=page.locator(".users-form");
  await field(form,"Nom").fill("StorageV29");await field(form,"Prénom").fill("Utilisateur");
  await button(form,"Associer un équipement").click();await form.getByRole("searchbox",{name:"Rechercher un équipement"}).fill("PC-USB");
  await form.locator(".users-association-option").filter({hasText:"PC-USB"}).click();await button(form,"Enregistrer").click();
  await page.getByText("Fiche enregistrée.",{exact:true}).waitFor();
  const beforeUser=await save(),user=beforeUser.users.users.find(u=>u.lastName==="StorageV29");assert.ok(user&&user.supportLevel===0);
  const admin=await page.locator("#demo-role").inputValue(),freshKey=state(beforeUser).storage.usbReserveId;
  await page.locator("#demo-role").selectOption(user.id);
  await nav("Parc");assert.equal(await button(page,/Nouvel équipement/).count(),0);
  await page.getByRole("link",{name:"PC-RAID",exact:true}).click();assert.equal(await page.locator("summary").filter({hasText:/^Stockage( USB)?$/}).count(),0);
  await nav("Parc");await page.getByRole("link",{name:"MFC-USB",exact:true}).click();await button(page.locator(".r2-detail-header"),"Administration").click();
  const d=page.locator(".r2-admin-window:visible");await d.waitFor();
  // RC3 : la clé se manipule sur l’appareil, la lecture démarre dans Scanner.
  const physical=button(d,"Manipulations physiques");
  await physical.click();
  await d.locator('select[name="usb-space"]').selectOption(freshKey);await selectFreePort(d);await button(d,"Insérer la clé USB").click();
  await button(d,"Scanner").click();
  const scan=d.locator('[data-mfc-form="usb-scan"]');await field(scan,"Document").fill("mfc-v29.pdf");await button(scan,"Numériser").click();
  await d.locator("[data-mfc-files]").getByText("mfc-v29.pdf",{exact:true}).waitFor({timeout:15000});
  assert.doesNotMatch(await d.locator("[data-mfc-readers]").innerText(),/\b[A-Z]:/);
  await physical.click();
  await button(d,"Retirer la clé USB").click();await closeAdmin();
  await nav("Parc");await page.getByRole("link",{name:"PC-USB",exact:true}).click();
  const summary=page.locator("summary").filter({hasText:/^Stockage USB$/});await summary.click();const usbPanel=summary.locator("..");
  await usbPanel.locator('select[name="usb-space"]').selectOption(freshKey);await selectFreePort(usbPanel);await button(usbPanel,"Insérer la clé USB").click();
  await usbPanel.getByText("mfc-v29.pdf",{exact:true}).waitFor();
  assert.equal(await button(usbPanel,/Mobilité/).count(),0,"Pas d'exposition de lecteur local via accès USB utilisateur");
  await field(usbPanel,"Nom du fichier").fill("utilisateur.txt");await button(usbPanel,"Créer le fichier").click();await usbPanel.getByText("utilisateur.txt",{exact:true}).waitFor();
  await page.locator("#demo-role").selectOption(admin);const final=await save();
  assert.deepEqual(state(final).storage.spaces.find(s=>s.id===freshKey).files,["mfc-v29.pdf","utilisateur.txt"]);assert.notEqual(state(final).storage.usbReserveId,freshKey);
  const mfc=state(final).registry.assets.find(a=>a.name==="MFC-USB");assert.ok(state(final).scan[mfc.id].attempts.some(a=>a.document==="mfc-v29.pdf"&&a.code==="scan_completed"));
  assert.deepEqual(errors,[]);
  console.log("Storage V29",mode,viewport,"OK");
 }finally{await context.close();}
}
try{await run("light",{width:1440,height:900});await run("dark",{width:390,height:844});}finally{await browser.close();}
