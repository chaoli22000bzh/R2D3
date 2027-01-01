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
window.ips=()=>assembly.query({type:"asset.get",targetId:scanner}).asset.interfaceIpv4;
window.read=()=>assembly.query({type:"winprint.originals",targetId:scanner});
window.bins=()=>assembly.query({type:"winprint.output",targetId:scanner}).trays;
mountAssemblyAdmin({root:document.querySelector(".r2-admin-content"),fixedAssetId:scanner,assembly,commandId:()=>crypto.randomUUID()});
</script>`;
for(const engine of [chromium,firefox]){
 if(process.env.BROWSER&&engine.name()!==process.env.BROWSER)continue;
 const browser=await engine.launch(engine===chromium&&process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
 try{
  for(const theme of ["light","dark"]){
   const page=await browser.newPage({viewport:{width:1280,height:640},colorScheme:theme});
   const errors=[];
   page.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
   page.setDefaultTimeout(20000);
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
   await page.click('[data-hardware-open]');
   const board=page.locator("[data-hardware]");
   const panel=page.locator("[data-canon]").first();
   const table=page.locator(".pw-table");
   let from="adf";
   const area=k=>table.locator('[data-zone="'+k+'"]');
   const click=name=>(name.startsWith("Feuille")?area(from):table).getByRole("button",{name,exact:true}).click();
   const tap=name=>panel.getByRole("button",{name,exact:true}).first().click();
   const zone=k=>area(from=k).locator(".pw-original-line button").click();
   const put=k=>area(from=k).getByText("Déposer ici",{exact:true}).click();
   const close=()=>page.locator(".pw-hardware-window").getByText("Fermer",{exact:true}).click();
   const open=()=>page.click('[data-hardware-open]');
   const cover=()=>board.locator("#open").click();
   const positions=()=>page.evaluate(()=>window.read().positions);
   assert.ok(await panel.isVisible());
   await board.locator("#one").click();
   await board.locator("#two").click();
   const tray2=page.getByLabel("Feuilles dans la cassette 2");
   const capacity=await page.evaluate(()=>window.bins()[0].count);
   await tray2.fill("27");
   await tray2.locator("..").getByText("Charger",{exact:true}).click();
   assert.deepEqual(await page.evaluate(()=>window.bins().map(t=>t.count)),[capacity,27]);
   await board.locator("#two").click();
   await cover();
   assert.ok(await board.locator(".lift .pivot").count());
   assert.equal(await board.locator("#one").getAttribute("aria-expanded"),"true");
   assert.equal(await board.locator("#adf .sheet").count(),3);
   await click("Feuille 2");await click("Retourner la feuille");
   assert.equal((await positions()).adf[1].up,"front");
   await click("Retourner la feuille");await click("Avant");await click("Après");
   await click("Feuille 1");
   await put("plate");
   await click("Retourner la pile");
   await put("desk");
   await zone("adf");
   await click("Retourner la pile");
   await click("Inverser l’ordre");
   await put("desk");
   await zone("desk");
   await put("adf");
   assert.deepEqual((await positions()).adf,[1,2,3].map(i=>({sheet:"s"+i,up:"front"})));
   await cover();
   await close();await open();
   assert.equal(await board.locator("#adf .sheet").count(),3);
   assert.ok(await board.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   await close();
   await tap("Lire et Envoyer");await tap("Début");
   assert.equal(await panel.locator("footer .grow").textContent(),"Spécifier les destinataires.");
   await panel.locator(".headkeys [data-action='home:']").click();
   await panel.locator(".headkeys button").first().click();
   for(const name of ["Préférences","Réseau","Réglages TCP/IP","Réglages IPv4","Réglages adresse IP"])await tap(name);
   const before=await page.evaluate(()=>window.ips());
   await panel.locator("#dhcp").uncheck();
   await panel.locator("#ip").fill("192.168.10.18");
   await panel.locator("#gateway").fill("");
   await panel.locator("#mask").fill("255.0.255.0");
   await tap("OK");await panel.locator("dialog article").filter({hasText:"Masque de sous-réseau incorrect."}).waitFor();
   assert.deepEqual(await page.evaluate(()=>window.ips()),before);
   await panel.locator("dialog button").click();
   await panel.locator("#mask").fill("255.255.255.128");await tap("OK");
   assert.ok(await page.evaluate(()=>Object.values(window.ips()).some(v=>v.address==="192.168.10.18"&&v.prefix===25)));
   await page.click('[data-key="network"]');
   await page.locator("dd").filter({hasText:/192[.]168[.]10[.]18/}).first().waitFor();
   await page.click('[data-key="home"]');
   await panel.locator(".headkeys [data-action='home:']").click();
   await page.click('[data-key="remote"]');
   const remote=page.locator(".pw-remote");
   for(const name of ["Carnet d’adresses","Liste d’adresses 01","Mémoriser nouveau destinataire…"])await remote.getByRole("button",{name,exact:true}).click();
   await remote.locator("input[type=email]").fill("direction@example.org");
   await remote.getByRole("button",{name:"OK"}).click();
   await remote.getByText("direction@example.org",{exact:true}).waitFor();
   await page.click('[data-key="home"]');
   await tap("Lire et Envoyer");await tap("Carnet d’adresses");await tap("direction@example.org");await tap("OK");
   await panel.locator(".target").filter({hasText:"direction@example.org"}).waitFor();
   await panel.locator(".headkeys [data-action='home:']").click();
   const pixels=()=>panel.locator("canvas").first().evaluate(canvas=>{
    const data=canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data;
    let min=255,max=0;
    for(let i=0;i<data.length;i+=40){min=Math.min(min,data[i]);max=Math.max(max,data[i]);}
    return [min,max];
   });
   async function setup(duplex=false){
    await tap("Lire et Envoyer");await tap("Nouv. destinataire");await tap("E-mail");
    await panel.locator("#address").fill("nom@example.com");await tap("OK");
    if(duplex){
     await panel.getByRole("button",{name:/Original.*Recto/}).click();
     await tap("Recto verso");await tap("OK");
    }
    await tap("Options");await tap("Prévisualisation");await tap("Fermer");await tap("Début");
   }
   await setup(true);
   await panel.getByText(/1 \/ 6/).waitFor();
   assert.equal((await positions()).output.length,3);
   assert.ok((await pixels())[0]<80);
   await tap("Suivante");
   const [min,max]=await pixels();
   assert.ok(min>100&&max<255&&max-min>25);
   await tap("Précédente");await tap("Annuler");
   await setup();await tap("Prévis. et envoyer");
   assert.deepEqual(await pixels(),[255,255]);await tap("Annuler");
   await open();await cover();await zone("output");await click("Feuille 1");await put("plate");
   await click("Retourner la pile");await cover();await close();
   await setup();await tap("Début");await tap("Prévis. et envoyer");
   await panel.getByText(/1 \/ 2/).waitFor();
   assert.ok((await pixels())[0]<80);
   assert.equal((await positions()).output.length,2);
   assert.deepEqual(errors,[]);
   console.log(engine.name(),theme,"PASS");
   await page.close();
  }
 }finally{await browser.close();}
}
