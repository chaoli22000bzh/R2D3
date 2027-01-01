// D3-02 : gestes et acquisitions natifs, consultations dans le véritable lecteur Outlook assemblé.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {createServer} from "node:http";
import {readFileSync} from "node:fs";
import {resolve,sep} from "node:path";
const raw=JSON.parse(readFileSync(process.argv[2],"utf8"));
const scanner=process.argv[3],goal=raw.autonomous.definition.canonScan.find(d=>d.scanner===scanner).goal;
const sessionId=raw.assembly.modules.identity.sessions.find(s=>s.machineId===goal.pc&&s.active).id;
const data={raw,pc:{id:goal.pc},mfc:{id:scanner},sessionId,goal};
const count=raw.autonomous.definition.scanOriginals.devices.find(v=>v.scanner===scanner).initial.adf.length;
const {chromium,firefox}=createRequire(import.meta.url)("playwright");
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
   const page=await browser.newPage({viewport:{width:1536,height:780}}),errors=[];
   page.on("pageerror",e=>errors.push(String(e)));
   await page.goto("http://127.0.0.1:"+server.address().port+"/");
   await page.addStyleTag({url:"/src/windows-c2.css"});
   page.setDefaultTimeout(45000);
   for(const v of ["c2-parc-theme-v27","parc-ui-v1","printer-admin-ui-v1","mfc-admin-ui-v1","printer-window"])await page.addStyleTag({url:"/src/"+v+".css"});
   await page.evaluate(async({data,theme})=>{
    document.body.className="parc-ui";
    const {mountAssemblyAdmin}=await import("/src/assembly-network-admin-ui-v1.js");
    const {raw,pc,mfc,sessionId}=data;
    document.documentElement.dataset.ctpTheme=theme;
    const identityModule=await import("/vendor/identity-access-v1/identity-access-core.js");
    const {preparePark,resolveSmbCredential}=await import("/src/general-park-v28.js");
    const {createFunctionalHost}=await import("/src/functional-host-v26.js");
    const {mountAssemblyOutlook}=await import("/src/assembly-outlook-ui-v1.js");
    const {scenario,initialAssembly}=preparePark({mode:"import",raw,storageV29:true,identityModule});
    const bank=window.bank=createFunctionalHost({scenario,initialAssembly,storageV29:true,identityModule,resolveSmbCredential,authoring:true,scope:raw.scope,initialUsers:raw.users,can:()=>true,getContext:()=>({actorId:raw.users.users[0].id,provenance:"student"}),clock:()=>new Date().toISOString()});
    bank.restore(raw);
    const commandId=()=>crypto.randomUUID();
    const root=document.getElementById("root");
    root.style.maxWidth="1080px";
    mountAssemblyAdmin({root,assembly:bank.assembly,fixedAssetId:mfc.id,commandId});
    window.jobs=()=>bank.assembly.query({type:"winprint.canonState",targetId:mfc.id}).jobs;
    window.mail=()=>{window.mailView?.destroy();const old=document.getElementById("nativeMail");old?.remove();const root=document.createElement("section");root.id="nativeMail";document.body.append(root);window.mailView=mountAssemblyOutlook({root,assembly:bank.assembly,assetId:pc.id,session:{id:sessionId},commandId});};
    window.messageId=()=>{
     const job=window.jobs().at(-1);
     return bank.assembly.query({type:"outlook.messages",targetId:pc.id,sessionId,email:data.goal.to}).messages.find(m=>job.delivery.messageIds.includes(m.canonicalId)).id;
    };
   },{data,theme});
   const ids=new Set();
   const open=async(pages)=>{
    const id=await page.evaluate(()=>{window.mail();return window.messageId()});
    ids.add(id);
    const mail=page.locator("#nativeMail");
    await mail.locator(`[data-message="${id}"]`).click();
    await mail.locator('[data-action="preview-attachment"]').first().click();await mail.locator("dialog canvas").waitFor();
    for(let i=2;i<=pages;i++){await mail.getByRole("button",{name:"Suivante"}).click();await mail.getByText(`Page ${i} sur ${pages}`).waitFor();}
    await page.evaluate(()=>{window.mailView.destroy();window.mailView=null;document.getElementById("nativeMail").remove()});
   };
   const panel=page.locator("#root [data-canon]").first();
   const tap=name=>panel.getByRole("button",{name,exact:true}).first().click();
   const scan=async(plate=false)=>{
    await tap("Lire et Envoyer");await tap("Carnet d’adresses");await tap(goal.to);await tap("OK");await tap("Début");
    if(plate)await tap("Début envoi");
    await tap("OK");
    return page.evaluate(()=>window.jobs().at(-1).document.pages.map(p=>[p.quality,p.face]));
   };
   const hardware=page.locator(".pw-hardware-window");
   const show=()=>page.locator("[data-hardware-open]").click();
   const hide=()=>hardware.getByText("Fermer",{exact:true}).click();
   const zone=k=>hardware.locator('[data-zone="'+k+'"]');
   const put=k=>zone(k).getByText("Déposer ici",{exact:true}).click();
   const stack=k=>zone(k).locator(".pw-original-line button").click();
   const lid=()=>hardware.locator("#open").click();
   await open(count);
   const bad=await scan();assert.equal(bad.length,count);assert.ok(bad.every(([q])=>q==="showThrough"));await open(count);
   await show();await lid();await zone("output").getByRole("button",{name:"Feuille 1",exact:true}).click();await put("plate");await lid();await hide();
   const good=await scan(true);assert.equal(good[0][0],"readable");await open(1);
   await show();await lid();await stack("plate");await put("desk");await stack("output");await put("desk");
   await hardware.getByText("Retourner la pile",{exact:true}).click();await hardware.getByText("Inverser l’ordre",{exact:true}).click();
   await put("adf");await lid();await hide();
   const fixed=await scan();assert.deepEqual(fixed,bad.map(([,f])=>["readable",-f]));await open(count);
   assert.equal(ids.size,4);
   assert.deepEqual(errors,[]);console.log(name,theme,"Outlook + Canon PASS");await page.close();
  }}finally{await browser.close();}
 }
}finally{server.close();}
