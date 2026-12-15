/* Recette ciblée des preuves réelles, sans imposer de géométrie au Diagnostic.
 * DIAGNOSTIC_PRODUCT_URL doit pointer vers le candidat testé.
 * Le détachement et la concurrence multi-fenêtres relèvent de la recette de convergence. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {createProductFixture} from "./fixtures/diagnostic-product-v29.mjs";
import {teamviewer} from "../recette-acces-distant-v27/scenario.js";
import {extractPedagogicalEvidence} from "../src/pedagogical-trace-v29.js";
const {chromium}=createRequire(import.meta.url)("playwright");
const url=process.env.DIAGNOSTIC_PRODUCT_URL;if(!url)throw Error("DIAGNOSTIC_PRODUCT_URL requis.");
const fixture=createProductFixture();fixture.start();fixture.setActor("system-admin");const initial=Buffer.from(JSON.stringify(fixture.exportPark()));fixture.bank.destroy();
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:["--no-sandbox"]});
try{
 for(const colorScheme of ["light","dark"]){
  const page=await browser.newPage({colorScheme,viewport:{width:1440,height:950},reducedMotion:"reduce",acceptDownloads:true}),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  const nav=name=>page.getByRole("navigation",{name:"Navigation principale"}).getByRole("button",{name,exact:true});
  async function restore(data){await nav("Sauvegardes").click();await page.locator('input[type="file"]').setInputFiles({name:"trace.json",mimeType:"application/json",buffer:data});const dialog=page.getByRole("dialog");await dialog.getByRole("button",{name:"Restaurer",exact:true}).click();await dialog.waitFor({state:"detached"});await page.getByRole("link",{name:"PC01",exact:true}).waitFor();}
  async function save(){await page.locator("#demo-role").selectOption("system-admin");await nav("Sauvegardes").click();const dl=page.waitForEvent("download");await page.getByRole("button",{name:"Exporter la sauvegarde",exact:true}).click();return readFile(await (await dl).path());}
  try{
   assert.equal((await page.goto(url)).status(),200);await restore(initial);
   await page.locator("#demo-role").selectOption("user-1");await nav("Tickets").click();
   await page.getByRole("button",{name:"Incident diagnostic V29",exact:true}).click();
   await page.locator(".d3-ticket-heading").getByRole("button",{name:"Diagnostic",exact:true}).click();
   await page.getByRole("button",{name:"Puis-je prendre la main ?",exact:true}).click();
   await page.getByRole("button",{name:"TeamViewer",exact:true}).first().click();
   const tv=page.frameLocator('iframe[title="TeamViewer"]').first(),partner=tv.locator("#partner");
   await partner.fill("99999999999999");await tv.locator(".connect").click();
   await tv.getByText(/Partner ID incorrect/).waitFor();
   await partner.fill(teamviewer.partnerId);await tv.locator(".connect").click();
   await tv.locator("#remote-pass").fill("987654321987654321");await tv.locator("#remote-confirm").click();
   await tv.getByText(/Mot de passe incorrect/).waitFor();
   await tv.locator("#remote-pass").fill(teamviewer.password);await tv.locator("#remote-confirm").click();
   const connected=page.locator('.remote-access[data-state="connected"]').first();
   await connected.waitFor();
   await connected.locator('[data-app="network-command"]:visible').first().click();
   const prompt=connected.getByRole("textbox",{name:"Commande Windows"});
   for(const cmd of ["ipconfig /all","arp -a"]){await prompt.fill(cmd);await prompt.press("Enter");}
   await connected.getByRole("log").getByText(/Configuration IP de Windows/).waitFor();
   const data=await save(),raw=JSON.parse(data.toString()),proof=extractPedagogicalEvidence(raw);
   const attempts=proof.timeline.filter(e=>e.action==="remote.teamviewer.connect");
   assert.deepEqual(attempts.map(e=>e.outcome.status),["refusee","refusee","reussie"]);
   assert.deepEqual(attempts.slice(0,2).map(e=>e.outcome.result.code),["partner_id_rejected","credential_rejected"]);
   assert.ok(attempts.every(e=>e.context.actorId==="user-1"&&e.context.ticketId==="T1"));
   const commands=proof.timeline.filter(e=>e.source==="windows.command");
   assert.deepEqual(commands.map(e=>e.request.command),["ipconfig /all","arp -a"]);
   assert.ok(commands.every(e=>e.context.ticketId==="T1"));
   assert.ok(proof.controls.some(c=>c.id==="ip"&&c.sequence===commands[0].sequence));
   const serialized=JSON.stringify(raw.pedagogicalTrace);
   for(const secret of ["99999999999999","987654321987654321",teamviewer.partnerId,teamviewer.password])assert.equal(serialized.includes(secret),false);
   await restore(data);const again=JSON.parse((await save()).toString());
   assert.deepEqual(again.pedagogicalTrace,raw.pedagogicalTrace);
   assert.deepEqual(again.diagnostic,raw.diagnostic);
   assert.deepEqual(errors,[]);console.log("OK traçabilité produit",colorScheme);
  }finally{await page.close();}
 }
}finally{await browser.close();}
