// D3-02 : gestes et acquisitions natifs, consultations dans le véritable lecteur Outlook assemblé.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {createServer} from "node:http";
import {readFileSync} from "node:fs";
import {resolve,sep} from "node:path";
import {fixture,targets} from "./canon-fixture.mjs";
import {withOriginals} from "./originals-delivery.mjs";
import {defaults} from "../src/canon-scan.js";
import {readOriginalsEvidence} from "../src/originals-evidence.js";
const {chromium,firefox}=createRequire(import.meta.url)("playwright");
const data=withOriginals(fixture("smtp"));
const server=createServer((req,res)=>{
 const path=resolve("."+req.url.split("?")[0]);
 if(!path.startsWith(process.cwd()+sep)||!/[.](css|js)$/.test(path))return res.end('<!doctype html><meta charset="utf-8"><div id="root"></div>');
 try{res.setHeader("Content-Type",path.endsWith('.js')?'text/javascript':'text/css');res.end(readFileSync(path));}catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
try{
 for(const engine of [firefox,chromium]){
  const name=engine.name();if(process.env.BROWSER&&process.env.BROWSER!==name)continue;
  const browser=await engine.launch({executablePath:process.env[name.toUpperCase()+"_PATH"],args:name==="chromium"?["--no-sandbox","--disable-gpu"]:[]});
  try{for(const theme of ["light","dark"]){
   const page=await browser.newPage({viewport:{width:1024,height:600}}),errors=[];
   page.on("pageerror",e=>errors.push(String(e)));
   await page.goto("http://127.0.0.1:"+server.address().port+"/");
   await page.addStyleTag({url:"/src/windows-c2.css"});
   await page.evaluate(async({data,theme,defaults,targets})=>{
    const {raw,pc,mfc,sessionId}=data;
    document.documentElement.dataset.ctpTheme=theme;
    const identityModule=await import("/vendor/identity-access-v1/identity-access-core.js");
    const {preparePark,resolveSmbCredential}=await import("/src/general-park-v28.js");
    const {createFunctionalHost}=await import("/src/functional-host-v26.js");
    const {mountAssemblyOutlook}=await import("/src/assembly-outlook-ui-v1.js");
    const {scenario,initialAssembly}=preparePark({mode:"import",raw,identityModule});
    const bank=window.bank=createFunctionalHost({scenario,initialAssembly,identityModule,resolveSmbCredential,authoring:true,scope:raw.scope,initialUsers:raw.users,can:()=>true,getContext:()=>({actorId:"user-4",provenance:"student"}),clock:()=>new Date().toISOString()});
    bank.restore(raw);
    const commandId=()=>crypto.randomUUID();
    const send=(type,params)=>{const r=bank.assembly.dispatch({type,targetId:mfc.id,params,id:commandId(),commandVersion:1});if(!r.result?.success)throw Error(JSON.stringify(r));return r.result;};
    const revision=()=>bank.assembly.query({type:"winprint.originals",targetId:mfc.id}).revision;
    window.gesture=(action,source,sheet,to)=>send("winprint.originals",{action,source,sheet,...(to?{to}:{}),revision:revision()});
    window.scan=(source,name)=>{send("winprint.acquire",{revision:revision(),settings:{...defaults,source}});const r=send("winprint.canonStart",{destination:"smtp",...targets.smtp,name,settings:defaults,acquisition:revision()});send("scan.submit",{canonId:r.detail033.id});};
    window.mail=()=>{window.mailView?.destroy();const old=document.getElementById("nativeMail");old?.remove();const root=document.createElement("section");root.id="nativeMail";document.body.append(root);window.mailView=mountAssemblyOutlook({root,assembly:bank.assembly,assetId:pc.id,session:{id:sessionId},commandId});};
    window.messageId=name=>{const job=bank.exportState().assembly.modules.canonScan[0].jobs.find(j=>j.name===name+".pdf");const r=bank.assembly.query({type:"outlook.messages",targetId:pc.id,sessionId,email:targets.smtp.to});return r.messages.find(m=>job.delivery.messageIds.includes(m.canonicalId)).id;};
   },{data,theme,defaults,targets});
   const scan=(source,name)=>page.evaluate(([source,name])=>window.scan(source,name),[source,name]);
   const gesture=(...args)=>page.evaluate(args=>window.gesture(...args),args);
   const open=async(name,pages)=>{
    await page.evaluate(()=>window.mail());const mail=page.locator("#nativeMail");
    const id=await page.evaluate(name=>window.messageId(name),name);
    await mail.locator(`[data-message="${id}"]`).click();
    await mail.locator('[data-action="preview-attachment"]').first().click();await mail.locator("dialog canvas").waitFor();
    for(let i=2;i<=pages;i++){await mail.getByRole("button",{name:"Suivante"}).click();await mail.getByText(`Page ${i} sur ${pages}`).waitFor();}
   };
   const proof=async()=>readOriginalsEvidence(await page.evaluate(()=>bank.exportState().pedagogicalTrace),{scanner:data.mfc.id,pc:data.pc.id,actorId:"user-4",expectedPages:[1,2,3]});
   const verdict=async()=>{const p=await proof();return [p.technical,p.documentary,p.procedure];};
   await scan("adf","Initial");await open("Initial",1);assert.deepEqual(await verdict(),[true,false,false]);
   await gesture("move","output","s1","plate");await scan("plate","Comparatif1");await scan("plate","Comparatif2");await open("Comparatif2",1);
   await gesture("move","plate","s1","desk");await gesture("move","output",null,"desk");await gesture("flip","desk",null);await gesture("reverse","desk",null);await gesture("move","desk",null,"adf");
   await scan("adf","Corrige");await open("Corrige",3);assert.deepEqual(await verdict(),[true,true,true]);
   await scan("plate","Blanc");assert.deepEqual(await verdict(),[true,false,true]);
   assert.deepEqual(errors,[]);console.log(name,theme,"O4 PASS");await page.close();
  }}finally{await browser.close();}
 }
}finally{server.close();}
