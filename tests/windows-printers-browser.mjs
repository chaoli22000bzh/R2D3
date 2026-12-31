// Exécution locale : node tests/windows-printers-browser.mjs chemin/vers/CyberNet-D3-02.json
import {createRequire} from "node:module";
import {createServer} from "node:http";
import {readFileSync} from "node:fs";
import {resolve,sep} from "node:path";
import assert from "node:assert/strict";
const {chromium,firefox}=createRequire(import.meta.url)("playwright");
const park=JSON.parse(readFileSync(process.argv[2],"utf8"));
const server=createServer((req,res)=>{
 const path=resolve("."+req.url.split("?")[0]);
 if(!path.startsWith(process.cwd()+sep)||!/[.](css|js)$/.test(path)){res.end("<!doctype html><meta charset=utf-8><div id='root'></div>");return}
 try{res.setHeader("Content-Type",path.endsWith(".js")?"text/javascript":"text/css");res.end(readFileSync(path))}
 catch{res.writeHead(404);res.end()}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
try{
 for(const engine of [firefox,chromium]){
 const name=engine.name(),executablePath=process.env[name.toUpperCase()+"_PATH"];
 const browser=await engine.launch({executablePath,args:name==="chromium"?["--no-sandbox","--disable-gpu"]:[]});
 try{
 for(const dark of [false,true]){
 const page=await browser.newPage({viewport:{width:1024,height:600}});
 page.setDefaultTimeout(6000);
 const errors=[];page.on("pageerror",e=>errors.push(String(e)));
 await page.goto("http://127.0.0.1:"+server.address().port+"/");
 await page.addStyleTag({url:"/src/windows-c2.css"});
 await page.addStyleTag({content:"body{margin:0}.c2win-desktop{height:540px!important}"});
 await page.evaluate(async({raw,dark})=>{
  document.documentElement.dataset.ctpTheme=dark?"dark":"light";
  const {mountAssemblyDesktop}=await import("/src/assembly-desktop-ui-v1.js");
  const {preparePark,autonomousDefinition}=await import("/src/general-park-v28.js");
  const identityModule=await import("/vendor/identity-access-v1/identity-access-core.js");
  const {native,scenario}=preparePark({mode:"import",raw,identityModule,storageV29:true},{scenario:autonomousDefinition(raw)});
  const {createFunctionalHost}=await import("/src/functional-host-v26.js");
  const {resolveSmbCredential}=await import("/src/general-park-v28.js");
  const actorId=raw.users.users.find(u=>u.supportLevel===1&&u.active).id;
  const bank=createFunctionalHost({scenario,authoring:true,
   pedagogicalDeposit:async({state})=>{window.deposit=structuredClone(state);return {ok:true,depositId:"local",revision:1}},
   initialAssembly:native.exportState(),initialUsers:raw.users,scope:raw.scope,
   getContext:()=>({actorId,provenance:"student"}),clock:()=>new Date().toISOString(),can:()=>true,storageV29:true,identityModule,resolveSmbCredential});
  const assembly=bank.assembly;
  window.bank=bank;
  const assetId=assembly.query({type:"asset.list"}).assets.find(a=>a.name==="PC01").id;
  window.state=()=>assembly.query({type:"winprint.state",targetId:assetId});
  mountAssemblyDesktop({root:document.getElementById("root"),assembly,assetId,commandId:()=>crypto.randomUUID()});
 },{raw:park,dark});
 const click=op=>page.locator('[data-do="'+op+'"]').click();
 await page.locator('.c2win-icons [data-app="winprint"]').click();
 await click("discover");await click("manual");
 await page.fill("#ip","192.168.10.199");await page.fill("#name","Essai");
 await click("next");await page.selectOption("#driver",{index:2});await click("finish");
 await click("general");await click("ports");await click("configure");
 await page.fill("#ip","192.168.10.61");await page.fill("#number","9101");await click("savePort");
 await click("advanced");await click("ports");await click("apply");
 assert.equal(await page.evaluate(()=>state().devices[0]),null);
 await click("configure");await page.fill("#number","9100");await click("savePort");
 await click("probe");assert.match(await page.locator(".notice").innerText(),/5210/);
 await click("apply");
 const result=await page.evaluate(()=>state());
 assert.match(result.devices[0].model,/5210/);assert.match(result.state.devices[0].driver,/Canon/);
 assert.equal(result.state.ports[0].name,"IP_192.168.10.199");
 await click("addPort");await page.fill("#ip","192.168.10.25");await click("savePort");
 const active=await page.locator(".port").nth(1).innerText();
 assert.match(active,/Utilisé/);assert.doesNotMatch(active,/Libre/);
 await page.getByLabel("Ancrer à gauche").click();
 const box=await page.locator("footer").boundingBox();assert.ok(box.y+box.height<600);
 await page.locator("footer [data-do=manage]").click();await click("general");await click("ports");
 assert.equal(await page.locator(".port").count(),2);
 await click("ok");await page.locator(".path [data-do=list]").click();
 await click("discover");await page.locator('button[data-do^="detect:"]').filter({hasText:"MFC01"}).click();
 await click("finish");await click("preferences");await page.selectOption("#format","A3");await click("prefs");
 assert.equal(await page.evaluate(()=>state().state.devices[1].prefs.format),"A3");
 assert.equal(await page.evaluate(async()=>(await bank.submitPedagogicalWork()).ok),true);
 await page.evaluate(()=>bank.restore(window.deposit));
 assert.equal(await page.evaluate(()=>state().state.devices[1].prefs.format),"A3");
 const proof=await page.evaluate(()=>window.deposit.pedagogicalTrace.entries.filter(e=>e.action==="winprint.properties").map(e=>e.r2.detail033));
 assert.equal(proof[0].before.installation.endpoint.number,9100);
 assert.equal(proof[0].after.installation.endpoint.number,9101);
 assert.equal(proof[1].identification.device.assetId,result.devices[0].assetId);
 assert.deepEqual(errors,[]);console.log("PASS",name,dark?"sombre":"clair");await page.close();
 }
 }finally{await browser.close()}
 }
}finally{server.close()}
