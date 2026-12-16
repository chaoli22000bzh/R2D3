// Recette P01-P03 sur la distribution candidate, sans NAS ni Internet.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFileSync,statSync} from "node:fs";
import {resolve,extname,sep} from "node:path";
import {fileURLToPath} from "node:url";
import {createRequire} from "node:module";
import {newNoLabContext} from "../recette-v30/no-lab-network.mjs";
import {createProductFixture} from "../fixtures/diagnostic-product-v29.mjs";
const {chromium}=createRequire(import.meta.url)("playwright");
const dist=fileURLToPath(new URL("../../distribution/portails/30.1.0/",import.meta.url));
const manifest=JSON.parse(readFileSync(resolve(dist,"manifest.json"),"utf8"));
assert.equal(manifest.version,"30.1.0");
assert.equal(manifest.sourceSha,"9fbfed62134aad9039ed278c634ef48871eaab75");
const fixture=createProductFixture();fixture.start();fixture.setActor("system-admin");
const park=fixture.exportPark();fixture.bank.destroy();
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json",".svg":"image/svg+xml",".webp":"image/webp"};
const server=createServer((req,res)=>{
 try{
  const path=decodeURIComponent(new URL(req.url,"http://127.0.0.1").pathname);
  if(path==="/host.html"){res.writeHead(200,{"content-type":mime[".html"]});return res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><iframe id="park" title="Parc pédagogique" style="width:100%;height:90vh"></iframe>');}
  if(!path.startsWith("/dist/"))throw Error("outside");
  const target=resolve(dist,path.slice(6));
  if(!target.startsWith(resolve(dist)+sep)||!statSync(target).isFile())throw Error("outside");
  res.writeHead(200,{"content-type":mime[extname(target)]||"application/octet-stream"});res.end(readFileSync(target));
 }catch{res.writeHead(404);res.end("Not found");}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port;
let browser;
try{
 browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox"]}:{});
 for(const [actorId,supportLevel,viewport,colorScheme] of [["user-1",1,{width:1280,height:850},"light"],["user-2",2,{width:390,height:844},"dark"]]){
  const guard=await newNoLabContext(browser,{allowedOrigins:[origin],viewport,colorScheme});
  try{
   const page=await guard.context.newPage(),bad=[],downloads=[];
   page.on("response",r=>{if(r.status()>=400)bad.push(r.url());});page.on("download",d=>downloads.push(d.suggestedFilename()));
   await page.goto(origin+"/host.html");
   await page.evaluate(async({park,actorId,supportLevel})=>{
    const {mountPedagogicalPark}=await import("/dist/src/pedagogical-bridge-v30-1.js");
    window.deposits=[];window.rejectDeposit=false;
    window.handle=await mountPedagogicalPark({iframe:document.getElementById("park"),applicationUrl:"/dist/index.html",park,actorId,supportLevel,deposit:async data=>{
     window.deposits.push(data);
     return window.rejectDeposit?{ok:false,code:"FAILED"}:{ok:true,data:{depositId:"fictif"},revision:1};
    }});
   },{park,actorId,supportLevel});
   const frame=page.frameLocator("#park"),role=frame.locator("#demo-role");
   assert.equal(await role.inputValue(),actorId);assert.equal(await role.isDisabled(),true);
   assert.match(await frame.locator("#actor-role").textContent(),new RegExp("N"+supportLevel));
   assert.equal(await role.locator('option[value="system-admin"]').count(),0);
   await frame.getByRole("link",{name:"PC01",exact:true}).waitFor();
   assert.equal(await frame.getByRole("button",{name:"Sauvegardes",exact:true}).count(),0);
   await role.evaluate(select=>{const o=new Option("Administration","system-admin");select.add(o);select.value="system-admin";select.dispatchEvent(new Event("change"));});
   assert.equal(await role.inputValue(),actorId);
   assert.deepEqual(await page.evaluate(()=>window.handle.submit()),{ok:true,depositId:"fictif",revision:1});
   const received=await page.evaluate(()=>window.deposits[0]);
   assert.equal(received.actorId,actorId);
   assert.equal(received.state.format,"r2d3-functional-state");
   assert.deepEqual(received.state.users,park.users);
   assert.deepEqual(received.state.d3,park.d3);
   assert.deepEqual(received.state.pedagogicalTrace,park.pedagogicalTrace);
   assert.ok(received.state.autonomous);
   await page.evaluate(()=>{window.rejectDeposit=true;});
   assert.equal((await page.evaluate(()=>window.handle.submit())).ok,false);
   assert.equal(await role.inputValue(),actorId);assert.deepEqual(downloads,[]);
   await page.evaluate(()=>window.handle.destroy());
   // L'acteur inexistant est refusé sans démarrage professeur.
   const refused=await page.evaluate(async({park,supportLevel})=>{
    const {mountPedagogicalPark}=await import("/dist/src/pedagogical-bridge-v30-1.js");
    try{await mountPedagogicalPark({iframe:document.getElementById("park"),applicationUrl:"/dist/index.html",park,actorId:"absent",supportLevel,deposit:()=>{throw Error("unexpected");}});return false;}catch{return true;}
   },{park,supportLevel});
   assert.equal(refused,true);assert.deepEqual(bad,[]);guard.assertClean();
   console.log("PASS V30.1 : "+actorId+" "+colorScheme);
  }finally{await guard.context.close();}
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));}
