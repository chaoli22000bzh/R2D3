// G6: real browser consumer, restricted to the generated distribution.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFileSync,statSync} from "node:fs";
import {resolve,extname,sep} from "node:path";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";
import {newNoLabContext} from "./no-lab-network.mjs";
const distribution=fileURLToPath(new URL("../../distribution/portails/30.0.0/",import.meta.url));
const fixtures=fileURLToPath(new URL("../fixtures/portals-v30/",import.meta.url));
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json; charset=utf-8",".webp":"image/webp",".svg":"image/svg+xml"};
const prefix="/dist/";
const html='<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><link rel="stylesheet" href="/dist/assembly-park-demo/shared/cabling-frontpanel.css"><link rel="stylesheet" href="/dist/src/outlook.css"><link rel="stylesheet" href="/dist/src/shared-ui/v1/buttons.css"></head><body class="c2-buttons"><button id="feedback">Test</button><div id="cables"></div><pre id="ping"></pre><div id="outlook"></div></body></html>';
const server=createServer((req,res)=>{
 try{
  const path=decodeURIComponent(new URL(req.url,"http://127.0.0.1").pathname);
  if(path==="/consumer.html"){res.writeHead(200,{"content-type":mime[".html"]});return res.end(html);}
  const base=path.startsWith(prefix)?distribution:path.startsWith("/fixtures/")?fixtures:null;
  if(!base)throw Error("outside");
  const relative=path.slice(path.startsWith(prefix)?prefix.length:"/fixtures/".length);
  const target=resolve(base,relative);
  if(!target.startsWith(resolve(base)+sep)||!statSync(target).isFile())throw Error("outside");
  res.writeHead(200,{"content-type":mime[extname(target)]||"application/octet-stream"});
  res.end(readFileSync(target));
 }catch{res.writeHead(404);res.end("Not found");}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port;
let browser;const guards=[];
try{
 browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox"]}:{});
 const g=await newNoLabContext(browser,{allowedOrigins:[origin],viewport:{width:1200,height:850}});
 guards.push(g);
 const p=await g.context.newPage();
 const failures=[];p.on("response",response=>{if(response.status()>=400)failures.push(response.url()+" "+response.status());});
 assert.equal((await p.goto(origin+"/consumer.html",{waitUntil:"networkidle"})).status(),200);
 const ids=await p.evaluate(async()=>{
  const base=new URL("/dist/",location.href),load=path=>import(new URL(path,base));
  const manifest=await(await fetch(new URL("manifest.json",base))).json();
  if(manifest.version!=="30.0.0"||manifest.sourceSha!=="686addde327f92bbcd7418b1ae0fe940b7c3b04d")throw Error("version");
  for(const [path,names] of Object.entries(manifest.api)){
   const ns=await load(path);for(const n of names)if(!Object.hasOwn(ns,n))throw Error(path+" "+n);
  }
  await load("src/shared-ui/v1/button-feedback.js");
  const {createAssetRegistry}=await load("src/asset-profiles.js");
  const {mountCablingFrontpanel}=await load("adapters/portals-cabling-adapter.js");
  const r=createAssetRegistry(),p=r.createProfile("Poste").profile;
  if(!r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1,digits:1}).success)throw Error("port");
  const a=r.createAsset(p.id,{name:"PC01"}).asset,b=r.createAsset(p.id,{name:"PC02"}).asset;
  const place=r.createPlace({name:"Bureau"}).place;
  r.moveAssetToPlace(a.id,place.id);r.moveAssetToPlace(b.id,place.id);
  mountCablingFrontpanel({root:document.getElementById("cables"),registry:r,showCableList:true});
  const {createPingAnimator}=await load("src/ping-animation-v29.js");
  const ping=createPingAnimator(document.getElementById("ping"),{intervalMs:10});
  ping.run({sourceName:"PC1",sourceAddress:"192.168.1.1",targetAddress:"192.168.1.2",outcome:{success:true}});
  const scenario=await(await fetch(new URL("scenarios/atelier-mail-v1.json",base))).json();
  const {connectMailOutlook}=await load("adapters/mail-outlook-adapter.js");
  const bridge=connectMailOutlook(document.getElementById("outlook"),scenario);
  window.g6={r,bridge,account:scenario.accounts[0],x:a.ports[0].id,y:b.ports[0].id};
  return {x:a.ports[0].id,y:b.ports[0].id,sheets:[...document.querySelectorAll("link[rel=stylesheet]")].every(l=>!!l.sheet)};
 });
 assert.equal(ids.sheets,true);
 await p.locator('[data-port-id='+JSON.stringify(ids.x)+']').click();
 await p.locator('[data-port-id='+JSON.stringify(ids.y)+']').click();
 assert.equal(await p.evaluate(()=>window.g6.r.explorePhysicalPath(window.g6.x,window.g6.y).connected),true);
 await p.waitForFunction(()=>document.getElementById("ping").textContent.includes("reçus = 4"));
 await p.locator(".ou-gear").click();
 await p.locator('#ou-account [name="smtpAuthMode"]').selectOption("separate");
 const account=await p.evaluate(()=>window.g6.account);
 for(const [name,value] of Object.entries({email:"contact@atelier-kerwen.fr",incomingHost:"imap.entreprise.fr",incomingUsername:"contact@atelier-kerwen.fr",incomingPassword:account.settings.incomingPassword,outgoingHost:"smtp.entreprise.fr",outgoingUsername:"smtp-agent",outgoingPassword:account.settings.outgoingPassword}))await p.locator('#ou-account [name="'+name+'"]').fill(value);
 await p.locator('#ou-account button[type="submit"]').click();
 await p.waitForFunction(()=>window.g6.bridge.outlook.getAccounts().length===1);
 await p.locator(".ou-settings").waitFor({state:"detached"});
 await p.locator(".ou-message").getByText("Incident messagerie").click();
 await p.waitForFunction(()=>window.g6.bridge.getSnapshot().messages[0].read===true);
 assert.equal(await p.evaluate(()=>window.g6.bridge.inject({from:"client@exemple.fr",to:"contact@atelier-kerwen.fr",subject:"Signalement G6",body:"Fictif"}).success),true);
 await p.waitForFunction(()=>window.g6.bridge.getSnapshot().messages.filter(m=>m.folder==="inbox").length===2);
 const before=await p.evaluate(()=>window.g6.bridge.getSnapshot().messages.length);
 await p.locator('[data-action="compose"]').click();
 await p.locator("#ou-to").fill("contact@atelier-kerwen.fr");
 await p.locator("#ou-subject").fill("Test distribution G6");
 await p.locator('#ou-compose-form textarea[name="body"]').fill("Fictif");
 await p.locator('#ou-compose-form button[type="submit"]').click();
 await p.waitForFunction(()=>window.g6.bridge.getSnapshot().messages.some(m=>m.folder==="sent"&&m.subject==="Test distribution G6"));
 const after=await p.evaluate(()=>({canonical:window.g6.bridge.getSnapshot().messages,ui:window.g6.bridge.outlook.getMessages()}));
 assert.equal(after.canonical.length,before+2);
 for(const records of [after.canonical,after.ui])for(const folder of ["sent","inbox"])assert.equal(records.filter(m=>m.subject==="Test distribution G6"&&m.folder===folder).length,1);
 assert.deepEqual(failures,[]);g.assertClean();await p.close();
 // Full product document, same distribution, isolated origins; no automatic TP loading presumed.
 for(const viewport of [{width:1280,height:850},{width:390,height:844}]){
  const guard=await newNoLabContext(browser,{allowedOrigins:[origin],viewport,colorScheme:viewport.width<400?"dark":"light"});
  guards.push(guard);const page=await guard.context.newPage();const bad=[];
  page.on("response",r=>{if(r.status()>=400)bad.push(r.url()+" "+r.status());});
  assert.equal((await page.goto(origin+"/dist/index.html",{waitUntil:"networkidle"})).status(),200);
  await page.locator("#parc").waitFor({state:"visible"});
  await page.waitForFunction(()=>document.querySelector("#actor-role")?.textContent?.includes("Administrateur"));
  assert.deepEqual(bad,[]);guard.assertClean();await page.close();
 }
 console.log("PASS G6 : API navigateur, câblage, ping, Outlook, démarrage produit PC et mobile");
}finally{
 for(const g of guards)await g.context.close();
 if(browser)await browser.close();
 await new Promise(r=>server.close(r));
}
