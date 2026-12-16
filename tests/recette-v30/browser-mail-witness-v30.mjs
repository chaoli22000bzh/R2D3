// M03B : oracles SM-MAIL1 et SM-MAIL2, repris du smoke historique L720-826.
// Les trois égalités de miroir deviennent des contrôles d'empreinte Git locale.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {chromium} from "playwright";
import {newNoLabContext} from "./no-lab-network.mjs";
const read=path=>readFileSync(new URL("../../"+path,import.meta.url));
const blob=path=>{const bytes=read(path);return createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");};
const account=JSON.parse(read("scenarios/atelier-mail-v1.json")).accounts[0];
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox"]}:{});
const guards=[];
async function localPage(options={}){
 const g=await newNoLabContext(browser,{allowedOrigins:["http://127.0.0.1:8766"],...options});
 guards.push(g);return g.context.newPage();
}
let passed=0;
try{
  // Raccordement Outlook 0.4.5 : vraie interface, moteur canonique, cache de messages externe.
  assert.equal(blob("src/mail-core.js"),"36d1916d2a1643134ffa95d768e3c40ff13af8b7","Moteur Mail canonique : empreinte historique commune");
  assert.equal(blob("scenarios/atelier-mail-v1.json"),"f45809efdc7ce34713c611992afa7b9ed411e300","Fixture Outlook historique exacte");
  const mailPage=await localPage({viewport:{width:1200,height:850}});
  const mailErrors=[];mailPage.on("pageerror",err=>mailErrors.push(err.message));
  const mailResponse=await mailPage.goto("http://127.0.0.1:8766/recette-autonomie-v30/mail-outlook.html",{waitUntil:"networkidle"});
  assert.equal(mailResponse.status(),200);
  await mailPage.locator("#lab-status").getByText("Laboratoire prêt.",{exact:false}).waitFor();
  await mailPage.locator(".ou-gear").click();
  await mailPage.locator('#ou-account [name="smtpAuthMode"]').selectOption("separate");
  await mailPage.locator('#ou-account [name="email"]').fill("contact@atelier-kerwen.fr");
  await mailPage.locator('#ou-account [name="incomingHost"]').fill("imap.entreprise.fr");
  await mailPage.locator('#ou-account [name="incomingUsername"]').fill("contact@atelier-kerwen.fr");
  await mailPage.locator('#ou-account [name="incomingPassword"]').fill(account.settings.incomingPassword);
  await mailPage.locator('#ou-account [name="outgoingHost"]').fill("smtp.entreprise.fr");
  await mailPage.locator('#ou-account [name="outgoingUsername"]').fill("smtp-agent");
  await mailPage.locator('#ou-account [name="outgoingPassword"]').fill(account.settings.outgoingPassword);
  await mailPage.locator('#ou-account button[type="submit"]').click();
  await mailPage.waitForFunction(()=>window.__mailLab.getAccounts().length===1);
  assert.equal((await mailPage.evaluate(()=>window.__mailLab.getSnapshot())).configured.length,1);
  // Outlook referme les paramètres après validation réussie du compte.
  await mailPage.locator(".ou-settings").waitFor({state:"detached"});
  const initial=await mailPage.evaluate(()=>window.__mailLab.getSnapshot().messages);
  assert.equal(initial.filter(x=>x.folder==="inbox").length,1);
  assert.ok(Math.abs(Date.now()-Date.parse(initial[0].date)-75*60000)<60000,"Message initial daté relativement à l’horloge du navigateur");
  await mailPage.locator(".ou-message").getByText("Incident messagerie").click();
  await mailPage.waitForFunction(()=>window.__mailLab.getSnapshot().messages[0].read===true);
  await mailPage.locator("#inject").click();
  await mailPage.waitForFunction(()=>window.__mailLab.getSnapshot().messages.filter(x=>x.folder==="inbox").length===2);
  const beforeSend=await mailPage.evaluate(()=>window.__mailLab.getSnapshot().messages.length);
  await mailPage.locator('[data-action="compose"]').click();
  await mailPage.locator("#ou-to").fill("contact@atelier-kerwen.fr");
  await mailPage.locator("#ou-subject").fill("Test raccordement");
  await mailPage.locator('#ou-compose-form textarea[name="body"]').fill("Courriel fictif.");
  await mailPage.locator('#ou-compose-form button[type="submit"]').click();
  await mailPage.waitForFunction(()=>window.__mailLab.getSnapshot().messages.some(m=>m.folder==="sent"&&m.subject==="Test raccordement"));
  const after=await mailPage.evaluate(()=>({
    canonical:window.__mailLab.getSnapshot().messages,
    displayed:window.__mailLab.getUiMessages()
  }));
  assert.equal(after.canonical.length,beforeSend+2,"Un envoi local ajoute un envoyé et un reçu");
  assert.equal(after.canonical.filter(x=>x.subject==="Test raccordement"&&x.folder==="sent").length,1);
  assert.equal(after.canonical.filter(x=>x.subject==="Test raccordement"&&x.folder==="inbox").length,1);
  assert.equal(after.displayed.filter(x=>x.subject==="Test raccordement"&&x.folder==="sent").length,1);
  assert.equal(after.displayed.filter(x=>x.subject==="Test raccordement"&&x.folder==="inbox").length,1);
  for(const m of after.canonical.filter(x=>x.subject==="Test raccordement")) assert.ok(Math.abs(Date.now()-Date.parse(m.date))<60000,"Date de réception/envoi actuelle");
  for(const m of after.displayed.filter(x=>x.subject==="Test raccordement")) assert.ok(Math.abs(Date.now()-Date.parse(m.date))<60000,"Outlook reçoit date ISO");
  await mailPage.locator("#failure-type").selectOption("smtpDown");
  await mailPage.locator("#fail-on").click();
  assert.equal(await mailPage.evaluate(()=>window.__mailLab.getSnapshot().failures.smtpDown),true);
  assert.deepEqual(mailErrors,[]);
  await mailPage.close();
  console.log("PASS OUTLOOK-R2D3 : compte IMAP, lecture, réception, envoi sans doublon, panne");
  passed++;

  // Serveur fictif : une boîte doit exister côté serveur avant validation Outlook.
  assert.equal(blob("scenarios/atelier-mail-admin-v1.json"),"e2b0ad7ec43bca94db9deca2789428cd2d202a26","Fixture serveur historique exacte");
  const serverPage=await localPage({viewport:{width:1200,height:850}});
  const serverErrors=[];serverPage.on("pageerror",err=>serverErrors.push(err.message));
  const serverResponse=await serverPage.goto("http://127.0.0.1:8766/recette-autonomie-v30/mail-server.html",{waitUntil:"networkidle"});
  assert.equal(serverResponse.status(),200);
  assert.equal(await serverPage.evaluate(()=>window.__mailServerLab.getSnapshot().mailboxes.length),0);
  await serverPage.locator(".ou-gear").click();
  await serverPage.locator('#ou-account [name="email"]').fill("technicien@atelier-kerwen.fr");
  await serverPage.locator('#ou-account [name="incomingHost"]').fill("imap.atelier-kerwen.fr");
  await serverPage.locator('#ou-account [name="incomingUsername"]').fill("technicien@atelier-kerwen.fr");
  await serverPage.locator('#ou-account [name="incomingPassword"]').fill(await serverPage.locator('#mailbox-form [name="password"]').inputValue());
  await serverPage.locator('#ou-account [name="outgoingHost"]').fill("smtp.atelier-kerwen.fr");
  await serverPage.locator('#ou-account button[type="submit"]').click();
  assert.equal(await serverPage.evaluate(()=>window.__mailServerLab.getAccounts().length),0);
  await serverPage.locator("#mailbox-form button[type=submit]").click();
  assert.match(await serverPage.locator("#admin-status").innerText(),/Boîte créée/);
  await serverPage.locator('#ou-account button[type="submit"]').click();
  await serverPage.waitForFunction(()=>window.__mailServerLab.getAccounts().length===1);
  assert.equal((await serverPage.evaluate(()=>window.__mailServerLab.getSnapshot())).configured.length,1);
  // Même comportement après création et validation du compte côté serveur simulé.
  await serverPage.locator(".ou-settings").waitFor({state:"detached"});
  await serverPage.locator("#inject").click();
  await serverPage.waitForFunction(()=>window.__mailServerLab.getSnapshot().messages.length===1);
  assert.equal((await serverPage.evaluate(()=>window.__mailServerLab.getSnapshot())).messages[0].read,false);
  assert.ok(Math.abs(Date.now()-Date.parse((await serverPage.evaluate(()=>window.__mailServerLab.getSnapshot())).messages[0].date))<60000);
  await serverPage.locator('#domain-form [name="domain"]').fill("cybernet.fr");
  await serverPage.locator('#domain-form button[type="submit"]').click();
  assert.deepEqual(await serverPage.evaluate(()=>window.__mailServerLab.getDomains()),["atelier-kerwen.fr","cybernet.fr"]);
  assert.equal(await serverPage.locator("#imap-host").innerText(),"imap.cybernet.fr");
  assert.equal(await serverPage.locator("#pop-host").innerText(),"pop.cybernet.fr");
  assert.equal(await serverPage.locator("#smtp-host").innerText(),"smtp.cybernet.fr");
  await serverPage.locator('#mailbox-form [name="email"]').fill("toto@cybernet.fr");
  await serverPage.locator('#mailbox-form button[type="submit"]').click();
  await serverPage.waitForFunction(()=>window.__mailServerLab.getSnapshot().mailboxes.length===2);
  assert.equal((await serverPage.evaluate(()=>window.__mailServerLab.getSnapshot().mailboxes[1].settings.incomingHost)),"imap.cybernet.fr");
  assert.deepEqual(serverErrors,[]);
  await serverPage.close();
  console.log("PASS MAIL-SERVER : boîte créée, configuration Outlook, réception d'un message");
  passed++;

 for(const g of guards)g.assertClean();
 assert.equal(passed,2);
 console.log("SUCCÈS M03B : 2 parcours historiques Mail locaux");
}finally{
 for(const g of guards)await g.context.close();
 await browser.close();
}
