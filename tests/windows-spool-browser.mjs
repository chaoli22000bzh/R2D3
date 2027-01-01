// Recette hors ligne du lot B sur parc synthétique.
import {createRequire} from "node:module";
import {createServer} from "node:http";
import {readFileSync} from "node:fs";
import {resolve,sep} from "node:path";
import assert from "node:assert/strict";
const {chromium,firefox}=createRequire(import.meta.url)("playwright");
import {fixture} from "./windows-spool-fixture.mjs";
import {initialUsers} from "./fixtures/diagnostic-product-v29.mjs";
const {scenario,pc,imp}=fixture();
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
 page.setDefaultTimeout(10000);
 const errors=[];page.on("pageerror",e=>{errors.push(String(e));console.error(e.message)});
 await page.goto("http://127.0.0.1:"+server.address().port+"/");
 await page.addStyleTag({url:"/src/windows-c2.css"});
 await page.addStyleTag({content:"body{margin:0}.c2win-desktop{height:540px!important}"});
 await page.evaluate(async({scenario,pc,imp,initialUsers,dark})=>{
  document.documentElement.dataset.ctpTheme=dark?"dark":"light";
  const {mountAssemblyDesktop}=await import("/src/assembly-desktop-ui-v1.js");

  const {createFunctionalHost}=await import("/src/functional-host-v26.js");
  const {mountAssemblyAdmin}=await import("/src/assembly-network-admin-ui-v1.js");
  const bank=createFunctionalHost({scenario,scope:{studentId:"test",tpId:"test"},initialUsers,
   can:()=>true,getContext:()=>({actorId:"user-1",provenance:"student"}),clock:()=>new Date().toISOString()});
  const assembly=bank.assembly,commandId=()=>crypto.randomUUID();
  window.bank=bank;
  window.state=()=>assembly.query({type:"winprint.state",targetId:pc.id});
  window.send=(op,params={},targetId=pc.id)=>assembly.dispatch({commandVersion:1,id:commandId(),targetId,type:"winprint."+op,params});
  window.physical=()=>assembly.query({type:"winprint.output",targetId:imp.id});
  window.showPrinter=()=>{
   const p=document.createElement("section");document.body.append(p);
   mountAssemblyAdmin({root:p,assembly,commandId,fixedAssetId:imp.id});
  };
  send("install",{name:"Bureau",driver:"Pilote générique PCL 6",endpoint:{ip:"192.168.10.12",number:9100,name:"IP_ancienne"}});
  send("service",{action:"stop"});
  mountAssemblyDesktop({root:document.getElementById("root"),assembly,assetId:pc.id,commandId});
 },{scenario,pc,imp,initialUsers,dark});
 const app=id=>page.locator('.c2win-icons [data-app="'+id+'"]').click();
 const click=id=>page.locator('[data-do="'+id+'"]').click();
 const spool=id=>page.locator('[data-spool="'+id+'"]:visible').first().click();
 await app("winprint");
 await click("forms");await click("serverPorts");await click("drivers");await page.locator("footer [data-do=list]").first().click();
 await click("open:1");await click("test");
 assert.match(await page.locator(".notice").first().innerText(),/Spouleur/);
 await page.locator('[data-hosted-window="winprint"] button[aria-label="Réduire"]').click();
 await page.locator('[data-c2="start"]').click({button:"right"});
 await page.locator('.c2win-start:visible [data-app="run"]').click();await page.fill("#command","services.msc");await page.press("#command","Enter");
 await page.locator('[data-service="7"]').click({button:"right"});
 await spool("props");await page.selectOption("#startup","manual");await spool("apply");
 await spool("start");await spool("ok");
 assert.equal(await page.evaluate(()=>state().spool.running),true);
 await page.locator('[data-hosted-window="services"] .c2win-window-controls button').last().click();
 await page.locator('.c2win-hosted-task[aria-label="Afficher Imprimantes et scanners"]').click();
 await click("extra");await click("pause");await click("test");await click("queue");
 await page.locator("[data-job]").click({button:"right"});await spool("pause:1");
 await spool("batch");await spool("resume:all");
 assert.equal(await page.evaluate(()=>physical().jobs.length),0);
 await page.locator('[data-hosted-window="print-queue-1"] .c2win-window-controls button').last().click();
 await click("pause");
 await page.waitForFunction(()=>physical().jobs.length===1,null,{timeout:15000});
 await page.evaluate(()=>showPrinter());
 await page.locator('.pw [data-key="network"]').click();
 const card=page.locator(".pw .pw-card:visible").filter({hasText:"IMP01"}).first();
 assert.equal(await card.locator("dd").first().innerText(),"192.168.10.12");
 assert.equal(await page.getByRole("button",{name:"Configuration réseau",exact:true}).count(),0);
 await page.locator('.pw [data-key="queue"]').click();
 await page.locator('[data-spool^="preview:"]').first().click();
 assert.match(await page.locator(".pw-page article").innerText(),/IP_ancienne/);
 await page.evaluate(()=>{
  const d=state().state.devices[0],ports=state().state.ports;
  window.props=(driver,number)=>send("properties",{id:d.id,port:d.port,driver,ports:ports.map(x=>({...x,number}))});
  send("service",{action:"stop"});send("test",{id:1});send("service",{action:"start"});
 });
 const facts=()=>page.evaluate(async({pc,imp})=>{
  const {readPrintEvidence}=await import("/src/windows-print-evidence-v1.js");
  return readPrintEvidence(bank.exportState().pedagogicalTrace,{pc:pc.id,id:1,printerId:imp.id,requireFailure:true});
 },{pc,imp});
 assert.equal((await facts()).afterCorrection,false);
 const incompatible=await page.evaluate(()=>{
  props("Canon imageRUNNER ADVANCE DX C3826i",9100);
  return send("test",{id:1}).result;
 });
 assert.equal(incompatible.code,"incompatible_driver");
 assert.equal(await page.evaluate(()=>physical().jobs.length),1);
 await page.evaluate(()=>{props("Pilote générique PCL 6",9101);send("test",{id:1})});
 await page.waitForFunction(()=>state().spool.jobs.at(-1).status==="blocked");
 await page.evaluate(()=>props("Pilote générique PCL 6",9100));
 await page.waitForFunction(()=>physical().jobs.length===2,null,{timeout:15000});
 assert.equal((await facts()).afterCorrection,false);
 await page.evaluate(()=>send("test",{id:1}));
 await page.waitForFunction(()=>physical().jobs.length===3,null,{timeout:15000});
 assert.equal((await facts()).afterCorrection,true);
 const stored=await page.evaluate(()=>{const s=bank.exportState();bank.restore(s);return s.pedagogicalTrace.entries});
 const proofs=stored.filter(e=>e.action.startsWith("winprint.")).map(e=>e.r2.detail033);
 assert.ok(proofs.some(d=>d.scope==="individual"));
 assert.ok(proofs.some(d=>d.scope==="collective"));
 assert.ok(proofs.some(d=>d.operation==="advance"&&d.after?.status==="printed"&&d.nativeId));
 assert.ok(proofs.some(d=>d.operation==="preview"));
 assert.equal(await page.evaluate(()=>physical().jobs.length),3);
 await page.evaluate(()=>bank.destroy());
 assert.deepEqual(errors,[]);console.log("PASS lot B",name,dark?"sombre":"clair");await page.close();
 }
 }finally{await browser.close()}
 }
}finally{server.close()}
