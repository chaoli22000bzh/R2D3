/* Recette complémentaire sur un JSON de parc déjà configuré pour Outlook/Identity.
 * Entrées obligatoires : PRODUCT_URL (index.html), STORAGE_OUTLOOK_JSON (JSON
 * issu de la migration V28, avec compte Outlook déjà configuré), STORAGE_OUTLOOK_PC,
 * STORAGE_OUTLOOK_MFC, STORAGE_OUTLOOK_MAIL. Aucun repli, aucune injection d'état.
 */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright";
const base=process.env.PRODUCT_URL,fixture=process.env.STORAGE_OUTLOOK_JSON;
const pc=process.env.STORAGE_OUTLOOK_PC,mfc=process.env.STORAGE_OUTLOOK_MFC,mail=process.env.STORAGE_OUTLOOK_MAIL;
assert.ok(base&&new URL(base).pathname.endsWith("/index.html")&&fixture&&pc&&mfc&&mail,"Produit et fixture Outlook explicitement requis");
const source=JSON.parse(await readFile(fixture,"utf8"));
assert.ok(source.assembly?.modules?.outlook&&source.serviceDefinitions?.mail,"Fixture avec Outlook et service mail");
const button=(root,name)=>root.getByRole("button",{name,exact:typeof name==="string"}).filter({visible:true});
const browser=await chromium.launch();
async function run(colorScheme,viewport){
 const context=await browser.newContext({colorScheme,viewport,acceptDownloads:true});
 const page=await context.newPage(),errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("response",r=>{if(r.status()>=400&&r.url().startsWith(new URL(base).origin))errors.push("HTTP "+r.status()+" "+r.url());});
 const closeAdmin=async()=>{const d=page.locator(".r2-admin-window:visible");if(await d.count()){await button(d,"Fermer l’administration").click();await d.waitFor({state:"detached"});}};
 const nav=async name=>{await closeAdmin();await button(page.getByRole("navigation",{name:"Navigation principale"}),name).click();};
 const open=async name=>{await nav("Parc");await page.getByRole("link",{name,exact:true}).click();};
 const admin=async name=>{await open(name);await button(page.locator(".r2-detail-header"),"Administration").click();const d=page.locator(".r2-admin-window:visible");await d.waitFor();return d;};
 const save=async()=>{await nav("Sauvegardes");const p=page.waitForEvent("download");await button(page,"Exporter la sauvegarde").click();return JSON.parse(await readFile(await(await p).path(),"utf8"));};
 const restore=async raw=>{await nav("Sauvegardes");const old=await page.locator("#parc").elementHandle();assert.ok(old);await page.locator('input[type="file"]').setInputFiles({name:"storage-outlook.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(raw))});await button(page.locator(".c2-modal").getByRole("dialog"),"Restaurer").click();await page.waitForFunction(n=>!n.isConnected,old);await old.dispose();await page.getByRole("link",{name:pc,exact:true}).waitFor();};
 const selectFreePort=async panel=>{const port=panel.locator('select[name="usb-port"]');const value=await port.locator("option").evaluateAll(es=>es.find(e=>e.value)?.value);assert.ok(value,"Un port libre est nécessaire");await port.selectOption(value);};
 try{
  assert.equal((await page.goto(base)).status(),200);await restore(source);
  const initial=await save(),spaceId=initial.assembly.modules.storage.usbReserveId;assert.ok(spaceId);
  let d=await admin(mfc);await button(d,"Scanner").click();await d.locator('select[name="usb-space"]').selectOption(spaceId);await selectFreePort(d);await button(d,"Insérer la clé USB").click();
  const scan=d.locator('[data-mfc-form="usb-scan"]');await scan.locator('[name="document"]').fill("piece-storage-v29.pdf");await button(scan,"Numériser").click();
  await d.locator("[data-mfc-files]").getByText("piece-storage-v29.pdf",{exact:true}).waitFor({timeout:15000});
  assert.doesNotMatch(await d.locator("[data-mfc-readers]").innerText(),/\b[A-Z]:/);
  await button(d,"Retirer la clé USB").click();await closeAdmin();
  await open(pc);const summary=page.locator("summary").filter({hasText:/^Stockage$/});await summary.click();const panel=page.locator(".storage-panel-v29:visible");
  await panel.locator('select[name="usb-space"]').selectOption(spaceId);await selectFreePort(panel);await button(panel,"Insérer la clé USB").click();
  await panel.getByText("piece-storage-v29.pdf",{exact:true}).waitFor();
  const transfer=await save();assert.deepEqual(transfer.assembly.modules.storage.spaces.find(s=>s.id===spaceId).files,["piece-storage-v29.pdf"]);
  const mount=transfer.assembly.modules.storage.mounts.find(m=>m.spaceId===spaceId);assert.ok(mount?.letter);
  await restore(transfer);d=await admin(pc);await d.locator('[data-computer-admin="desktop"]').click();
  const desktop=d.locator('[data-computer-admin-panel="desktop"]:visible'),account=desktop.locator('select[name="identity-account"]:visible');
  if(await account.count()){
   const active=desktop.locator('select[name="identity-session"]:visible');
   if(!(await active.inputValue())){
    const option=await account.locator("option").evaluateAll(es=>es.find(e=>/^Local : Administrateur$/.test(e.textContent.trim()))?.value);
    assert.ok(option,"Compte Windows local administrateur de la fixture");await account.selectOption(option);
    await desktop.locator('[name="credential-revision"]').fill("0");await button(desktop,"Ouvrir la session").click();
   }
   await desktop.getByText(/^Profil : /).waitFor();
  }
  await desktop.locator('.c2win-icons [data-app="outlook"]:visible').click();const outlook=desktop.locator(".ou-app:visible");await outlook.waitFor();
  const accountName=outlook.locator(".ou-mail-account-name[title="+JSON.stringify(mail)+"]");assert.equal(await accountName.count(),1,"Compte Outlook déjà configuré");
  const compose=outlook.locator('[data-action="compose"]:visible');
  if(!await compose.count())await outlook.locator('[data-action="mobile-folders"]:visible').click();
  await outlook.locator('[data-action="compose"]:visible').click();const form=outlook.locator("#ou-compose-form");await form.waitFor();
  await form.locator('[data-action="choose-attachment"]').click();
  const choices=form.locator("#ou-attachment-file"),label=mount.letter+" piece-storage-v29.pdf";
  assert.equal(await choices.locator("option").filter({hasText:label}).count(),1,"Pièce issue du support restauré, avec lettre exacte");
  await choices.selectOption({label});await button(form,"Joindre").click();
  await form.locator('[data-action="preview-draft-attachment"]').filter({hasText:"piece-storage-v29.pdf"}).waitFor();
  assert.deepEqual(errors,[]);
  console.log("Storage V29 Outlook",colorScheme,"OK");
 }finally{await context.close();}
}
try{await run("light",{width:1440,height:900});await run("dark",{width:390,height:844});}finally{await browser.close();}
