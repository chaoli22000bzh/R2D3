/* Campagne produit, à lancer uniquement sur autorisation. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {createProductFixture} from "./fixtures/diagnostic-product-v29.mjs";
const {chromium}=createRequire(import.meta.url)("playwright");
const url=process.env.DIAGNOSTIC_PRODUCT_URL;if(!url)throw Error("DIAGNOSTIC_PRODUCT_URL doit désigner index.html du candidat.");
const fixture=createProductFixture();fixture.start();fixture.setActor("system-admin");const initial=Buffer.from(JSON.stringify(fixture.exportPark()));fixture.destroy();
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:["--no-sandbox"]});
try{
 for(const [colorScheme,viewport] of [["light",{width:1440,height:950}],["dark",{width:390,height:844}]]){
  const page=await browser.newPage({colorScheme,viewport,reducedMotion:"reduce",acceptDownloads:true}),errors=[],failed=[];
  page.on("pageerror",e=>errors.push(e.message));page.on("requestfailed",r=>failed.push(r.url()));
  const nav=name=>page.getByRole("navigation",{name:"Navigation principale"}).getByRole("button",{name,exact:true});
  const confirm=async()=>{const dialog=page.getByRole("dialog");await dialog.getByRole("button",{name:"Restaurer",exact:true}).click();await dialog.waitFor({state:"detached"});};
  async function restore(data){await nav("Sauvegardes").click();await page.locator('input[type="file"]').setInputFiles({name:"diagnostic.json",mimeType:"application/json",buffer:data});await confirm();await page.getByRole("link",{name:"PC01",exact:true}).waitFor();}
  async function openTicket(){await nav("Tickets").click();await page.getByRole("button",{name:"Incident diagnostic V29",exact:true}).click();await page.locator(".d3-ticket-heading").getByRole("button",{name:"Diagnostic",exact:true}).click();}
  try{
   assert.equal((await page.goto(url)).status(),200);await nav("Sauvegardes").waitFor();
   assert.equal(await nav("Diagnostic").count(),0,"Aucun diagnostic par défaut dans le parc vide.");
   await restore(initial);await nav("Diagnostic").click();
   await page.getByRole("button",{name:"Bonjour, comment puis-je vous aider ?",exact:true}).click();
   await page.getByText("Merci de votre aide.",{exact:true}).waitFor();assert.equal(await page.locator(".diagnostic-deduction:visible").count(),0);
   await page.locator("#demo-role").selectOption("user-1");await openTicket();
   const pc=page.locator(".diagnostic-target.diagnostic-selected");
   await pc.getByRole("button",{name:"Sur place",exact:true}).click();
   await pc.locator('[data-app="network-command"]:visible').first().click();
   await pc.getByRole("textbox",{name:"Commande Windows"}).fill("ipconfig /all");
   await pc.getByRole("textbox",{name:"Commande Windows"}).press("Enter");
   await page.getByRole("button",{name:"Formuler une hypothèse",exact:true}).click();
   await page.getByRole("button",{name:"Liaison indisponible",exact:true}).click();
   await page.getByText("Intervention / vérification",{exact:true}).waitFor();
   await page.getByRole("button",{name:"Le réseau fonctionne-t-il ?",exact:true}).click();
   await page.getByText("Je ne peux pas le confirmer.",{exact:true}).waitFor();
   await page.getByRole("button",{name:"Retour au ticket",exact:true}).click();
   assert.equal(await page.locator(".d3-ticket-heading .d3-state-1").textContent(),"En cours");
   await page.locator("#demo-role").selectOption("system-admin");await nav("Sauvegardes").click();
   const download=page.waitForEvent("download");await page.getByRole("button",{name:"Exporter la sauvegarde",exact:true}).click();
   const data=await readFile(await (await download).path()),saved=JSON.parse(data.toString());
   assert.equal(saved.format,"r2d3-functional-state");assert.equal(saved.diagnostic.sessions.length,2);
   assert.equal(saved.d3.tickets[0].status,"En cours");assert.equal(saved.autonomous.definition.diagnosticDefinitions.length,2);
   const diag=saved.diagnostic.sessions.find(s=>s.ticketId==="T1");assert.equal(diag.diagnostic.phase,"work");
   assert.ok(diag.observations.find(o=>o.id==="ip").result.observation.text.includes("PC01"));assert.equal(diag.observations[0].actorId,"user-1");
   assert.equal(Object.hasOwn(diag,"remote"),false);
   await restore(data);await page.locator("#demo-role").selectOption("user-1");await openTicket();
   await page.getByText("Intervention / vérification",{exact:true}).waitFor();await page.getByText("Je ne peux pas le confirmer.",{exact:true}).waitFor();
   assert.equal(await page.locator('.remote-access[data-state="connected"]').count(),0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"Débordement horizontal.");
   assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);console.log("OK produit Diagnostic",colorScheme,viewport.width);
  }finally{await page.close();}
 }
}finally{await browser.close();}
