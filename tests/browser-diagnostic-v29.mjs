/* A lancer seulement sur autorisation, sur le serveur de recette du candidat.
 * Le contrôle du résultat Windows est bloquant jusqu'au raccordement onResult. */
import assert from "node:assert/strict";
import {chromium} from "playwright";
const base=process.env.DIAGNOSTIC_URL;if(!base)throw Error("DIAGNOSTIC_URL doit désigner tests/fixtures/diagnostic-native-v29.html");
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
try{
 for(const [file,count] of [["tests-legacy.html",10],["tests.html",11]]){
  const page=await browser.newPage({reducedMotion:"reduce"}),errors=[];page.on("pageerror",e=>errors.push(e.message));
  try{
   await page.goto(new URL("diagnostic-history-v29/"+file,base).href);
   await page.locator("#run").click();await page.waitForFunction(n=>document.querySelectorAll("#results li").length===n,count,{timeout:60000});
   const rows=await page.locator("#results li").allTextContents();assert.equal(rows.length,count);assert.ok(rows.every(t=>t.startsWith("OK :")),rows.join("\n"));assert.deepEqual(errors,[]);
  }finally{await page.close();}
 }
 for(const viewport of [{width:1440,height:950},{width:390,height:844}])for(const theme of ["pure","dark"]){
  const page=await browser.newPage({viewport,colorScheme:theme==="dark"?"dark":"light",reducedMotion:"reduce"}),errors=[];page.on("pageerror",e=>errors.push(e.message));
  const remote=id=>page.evaluate(id=>window.diagnosticRecette.remote().find(x=>x.name===id),id);
  const state=()=>page.evaluate(()=>window.diagnosticRecette.observe());
  try{
   const url=new URL(base);url.searchParams.set("theme",theme);await page.goto(url.href);await page.waitForFunction(()=>window.diagnosticRecette);
   assert.equal(await page.locator("html").getAttribute("data-ctp-theme"),theme);
   const layout=await page.locator(".diagnostic-workspace").evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length);assert.equal(layout,viewport.width>850?2:1);
   const pc=page.locator(".diagnostic-target.diagnostic-selected");await pc.getByRole("button",{name:"TeamViewer",exact:true}).click();
   assert.equal((await remote("PC01")).authorized,false);
   await page.getByRole("button",{name:"Puis-je prendre la main ?",exact:true}).click();
   await page.waitForFunction(()=>window.diagnosticRecette.remote().find(x=>x.name==="PC01").authorized);
   const frame=pc.frameLocator('iframe[title="TeamViewer"]');
   await frame.locator("#partner").fill("000");await frame.locator(".connect").click();assert.equal(await frame.locator(".remote-password").isVisible(),false);
   await frame.locator("#partner").fill("847216390");await frame.locator(".connect").click();await frame.locator("#remote-pass").fill("000");await frame.locator("#remote-confirm").click();
   assert.equal((await remote("PC01")).state,"closed");
   await frame.locator("#remote-pass").fill("683512");await frame.locator("#remote-confirm").click();
   await page.waitForFunction(()=>window.diagnosticRecette.remote().find(x=>x.name==="PC01").state==="connected");
   const before=(await state()).chat.history.length;
   await pc.locator('[data-app="network-command"]:visible').first().click();
   await pc.getByRole("textbox",{name:"Commande Windows"}).fill("ipconfig /all");await pc.getByRole("textbox",{name:"Commande Windows"}).press("Enter");
   await page.waitForFunction(()=>window.diagnosticRecette.observe().diagnostic.completed.includes("ip"));
   const result=await state();assert.equal(result.chat.history.length,before);assert.ok(result.observations.find(o=>o.id==="ip").result.observation.text.includes("PC01"));
   await page.getByRole("button",{name:"SRV-FICHIERS",exact:true}).click();const srv=page.locator(".diagnostic-target.diagnostic-selected");
   await srv.getByRole("button",{name:"Bureau à distance",exact:true}).click();await srv.getByRole("combobox",{name:"Nom d’utilisateur"}).click();await srv.getByRole("option",{name:"Domaine : technicien",exact:true}).click();
   await srv.locator('input[name="rds-password"]').fill("0");await srv.getByRole("button",{name:"Connexion",exact:true}).click();assert.equal((await remote("SRV-FICHIERS")).state,"closed");
   await srv.locator('input[name="rds-password"]').fill("1");await srv.getByRole("button",{name:"Connexion",exact:true}).click();
   await page.waitForFunction(()=>window.diagnosticRecette.remote().find(x=>x.name==="SRV-FICHIERS").state==="connected");
   assert.equal((await remote("PC01")).state,"connected");assert.equal((await state()).chat.history.length,before);
   const saved=await page.evaluate(()=>window.diagnosticRecette.capture());await page.evaluate(saved=>window.diagnosticRecette.restore(saved),saved);
   assert.equal((await remote("PC01")).state,"closed");assert.equal((await remote("PC01")).authorized,false);assert.equal((await remote("SRV-FICHIERS")).state,"closed");
   assert.equal((await state()).chat.history.length,before);assert.ok((await state()).diagnostic.completed.includes("ip"));
   const sizes=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));assert.ok(sizes.scroll<=sizes.width+2,JSON.stringify(sizes));
   assert.deepEqual(errors,[]);console.log("OK Diagnostic",viewport.width,theme);
  }finally{await page.close();}
 }
}finally{await browser.close();}
