// Exécuter avec Playwright installé. Pages et modules proviennent exclusivement du dépôt local.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
const {chromium,firefox}=createRequire(import.meta.url)("playwright");
const root=new URL("../",import.meta.url);
const html=`<!doctype html><meta charset="utf-8">
${["c2-parc-theme-v27","parc-ui-v1","printer-admin-ui-v1","mfc-admin-ui-v1","printer-window"].map(name=>'<link rel="stylesheet" href="/src/'+name+'.css">').join("")}
<body class="parc-ui"><div id="parc" style="max-width:1020px;margin:auto"><div class="r2-admin-content"></div></div>
<script type="module">
import {fixture} from "/tests/originals-fixture.mjs";
import {createAssembly} from "/src/assembly-v1.js";
import {mountAssemblyAdmin} from "/src/assembly-network-admin-ui-v1.js";
const {scenario,scanner}=fixture();
const assembly=createAssembly({scenario,storageV29:true,getScanActor:()=>"user-1"});
window.read=()=>assembly.query({type:"winprint.originals",targetId:scanner});
mountAssemblyAdmin({root:document.querySelector(".r2-admin-content"),fixedAssetId:scanner,assembly,commandId:()=>crypto.randomUUID()});
</script>`;
for(const engine of [chromium,firefox]){
 const browser=await engine.launch(engine===chromium&&process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
 try{
  for(const theme of ["light","dark"]){
   const page=await browser.newPage({viewport:{width:1280,height:640},colorScheme:theme});
   const errors=[];
   page.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
   page.setDefaultTimeout(4500);
   await page.route("**/*",async route=>{
    const url=new URL(route.request().url());
    if(url.origin!=="https://recette.test")return route.abort();
    if(url.pathname==="/")return route.fulfill({contentType:"text/html",body:html.replace("<meta",'<html data-ctp-theme="'+theme+'"><meta')});
    const file=new URL(url.pathname.slice(1),root);
    if(!file.href.startsWith(root.href))return route.abort();
    try{await route.fulfill({body:await readFile(file),contentType:file.pathname.endsWith(".css")?"text/css":"text/javascript"});}
    catch{console.error(url.pathname);await route.abort();}
   });
   await page.goto("https://recette.test/");
   await page.context().setOffline(true);
   await page.click('[data-key="physical"]');
   const board=page.locator(".pw-originals");
   const sheet=k=>board.locator('[data-zone="'+k+'"] .pw-original-sheet');
   const click=name=>board.getByRole("button",{name,exact:true}).click();
   assert.equal(await sheet("adf").count(),3);
   assert.equal(await page.getByText("Poser le bon",{exact:true}).count(),0);
   await sheet("adf").first().click();
   await click("Vitre");
   await click("Retourner");
   await click("Plan de travail");
   await board.locator('[data-zone="adf"] button').first().click();
   await click("Retourner la pile");
   await click("Inverser l’ordre");
   await click("Plan de travail");
   await board.locator('[data-zone="desk"] button').first().click();
   await click("Chargeur");
   assert.deepEqual(await page.evaluate(()=>window.read().positions.adf),[1,2,3].map(i=>({sheet:"s"+i,up:"front"})));
   await page.click('[data-key="home"]');
   await page.click('[data-key="physical"]');
   assert.equal(await sheet("adf").count(),3);
   assert.ok(await board.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   assert.deepEqual(errors,[]);
   console.log(engine.name(),theme,"PASS");
   await page.close();
  }
 }finally{await browser.close();}
}
