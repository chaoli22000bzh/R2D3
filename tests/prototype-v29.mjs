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
 for(const [colorScheme,viewport] of [["light",{width:1440,height:950}],["dark",{width:1440,height:950}]]){
  const page=await browser.newPage({colorScheme,viewport,reducedMotion:"reduce",acceptDownloads:true}),errors=[],failed=[];
  page.on("pageerror",e=>errors.push(e.message));page.on("requestfailed",r=>failed.push(r.url()));
  page.setDefaultTimeout(3000);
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
   const frame=page.getByRole("dialog",{name:"Diagnostic"});
   const btn=(p,name)=>p.getByRole("button",{name,exact:true});
   const heading=page.locator(".d3-ticket-heading");
   await heading.waitFor();
   async function drag(selector,delta,property){
    const box=await frame.locator(selector).boundingBox(),before=await frame.boundingBox();
    const x=box.x+15,y=box.y+box.height/2;
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+delta,y);await page.mouse.up();
    assert.equal((await frame.boundingBox())[property],before[property]+delta);
   }
   await drag(".r2-admin-titlebar",-40,"x");
   await drag(".r2-admin-resize",-60,"width");
   const popup=page.waitForEvent("popup");
   await btn(frame,"Détacher").click();
   const child=await popup;
   child.setDefaultTimeout(3000);
   child.on("pageerror",e=>errors.push(e.message));
   assert.equal(await child.evaluate(()=>document.documentElement.dataset.ctpTheme),colorScheme==="dark"?"dark":"pure");
   const windowId=async p=>(await (await p.context().newCDPSession(p)).send("Browser.getWindowForTarget")).windowId;
   assert.notEqual(await windowId(page),await windowId(child));
   assert.equal(await page.locator(".diagnostic-target").count(),0);
   await btn(heading,"Diagnostic").click();
   assert.equal(page.context().pages().length,2);
   await page.locator(".d3-note-add [contenteditable=true],.d3-note-add textarea").first().fill("Note parallèle");
   await btn(page,"Ajouter un suivi").click();
   const pc=child.locator(".diagnostic-target.diagnostic-selected");
   await pc.getByRole("button",{name:"Sur place",exact:true}).click();
   await pc.locator('[data-app="network-command"]:visible').first().click();
   await pc.getByRole("textbox",{name:"Commande Windows"}).fill("ipconfig /all");
   await pc.getByRole("textbox",{name:"Commande Windows"}).press("Enter");
   await child.getByRole("button",{name:"Formuler une hypothèse",exact:true}).click();
   await child.getByRole("button",{name:"Liaison indisponible",exact:true}).click();
   await child.getByText("Intervention / vérification",{exact:true}).waitFor();
   await child.getByRole("button",{name:"Le réseau fonctionne-t-il ?",exact:true}).click();
   await child.getByText("Je ne peux pas le confirmer.",{exact:true}).waitFor();
   await btn(child,"Rattacher").click();
   await frame.getByText("Je ne peux pas le confirmer.",{exact:true}).waitFor();
   await btn(frame,"Fermer Diagnostic").click();
   await btn(heading,"Diagnostic").click();
   await frame.getByText("Je ne peux pas le confirmer.",{exact:true}).waitFor();
   await btn(frame,"Fermer Diagnostic").click();
   assert.equal(await page.locator(".d3-ticket-heading .d3-state-1").textContent(),"En cours");
   await page.locator("#demo-role").selectOption("system-admin");await nav("Sauvegardes").click();
   const download=page.waitForEvent("download");await page.getByRole("button",{name:"Exporter la sauvegarde",exact:true}).click();
   const data=await readFile(await (await download).path()),saved=JSON.parse(data.toString());
   assert.equal(saved.format,"r2d3-functional-state");assert.equal(saved.diagnostic.sessions.length,2);
   assert.equal(saved.d3.tickets[0].status,"En cours");assert.equal(saved.autonomous.definition.diagnosticDefinitions.length,2);
   const diag=saved.diagnostic.sessions.find(s=>s.ticketId==="T1");assert.equal(diag.diagnostic.phase,"work");
   assert.ok(diag.observations.find(o=>o.id==="ip").result.observation.text.includes("PC01"));assert.equal(diag.observations[0].actorId,"user-1");
   assert.equal(diag.observations.filter(o=>o.id==="ip").length,1);
   assert.equal(saved.d3.tickets[0].notes.filter(n=>JSON.stringify(n).includes("Note parallèle")).length,1);
   assert.deepEqual(diag.chat.history.map(m=>m.id),["greeting","check","check"]);
   assert.equal(saved.d3.events.filter(e=>e.action==="note.add").length,1);
   assert.equal(Object.hasOwn(diag,"remote"),false);
   await restore(data);await page.locator("#demo-role").selectOption("user-1");await openTicket();
   await page.getByText("Intervention / vérification",{exact:true}).waitFor();await page.getByText("Je ne peux pas le confirmer.",{exact:true}).waitFor();
   assert.equal(await page.locator('.remote-access[data-state="connected"]').count(),0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"Débordement horizontal.");
   await btn(page,"Fermer Diagnostic").click();
   await page.locator("#demo-role").selectOption("system-admin");await nav("Sauvegardes").click();
   const again=page.waitForEvent("download");
   await btn(page,"Exporter la sauvegarde").click();
   const restored=JSON.parse(await readFile(await (await again).path()));
   const after=restored.diagnostic.sessions.find(s=>s.ticketId==="T1");
   for(const k of ["observations","turns","decisions","chat"])assert.deepEqual(after[k],diag[k]);
   assert.deepEqual(restored.d3.tickets[0].notes,saved.d3.tickets[0].notes);
   assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);console.log("OK prototype Diagnostic",colorScheme,viewport.width);
  }finally{await page.close();}
 }
}finally{await browser.close();}
