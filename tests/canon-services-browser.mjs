// Recette externe en lecture seule. Toutes les modifications restent en mémoire.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {createServer} from "node:http";
import {readFileSync} from "node:fs";
import {resolve,sep} from "node:path";
const raw=JSON.parse(readFileSync(process.argv[2],"utf8"));
const data={raw,id:process.argv[3]||raw.autonomous.definition.canonScan[0].scanner};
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
   const page=await browser.newPage({viewport:{width:1366,height:768}}),errors=[];
   page.on("pageerror",e=>errors.push(String(e)));
   page.on("console",m=>{if(["warning","error"].includes(m.type()))errors.push(m.text())});
   await page.goto("http://127.0.0.1:"+server.address().port+"/");
   await page.addStyleTag({url:"/src/windows-c2.css"});
   page.setDefaultTimeout(60000);
   await page.addStyleTag({url:"/vendor/identity-access-v1/identity-login-ui-v1.css"});
   for(const v of ["c2-parc-theme-v27","parc-ui-v1","printer-admin-ui-v1","mfc-admin-ui-v1","printer-window"])await page.addStyleTag({url:"/src/"+v+".css"});
   await page.evaluate(async({data,theme})=>{
    document.body.className="parc-ui";
    const {mountAssemblyAdmin}=await import("/src/assembly-network-admin-ui-v1.js");
    const {raw,id}=data;
    const {mountAdminWindow}=await import("/src/r2-admin-window-v1.js");
    const {mountIdentityLogin}=await import("/vendor/identity-access-v1/identity-login-ui-v1.js");
    document.documentElement.dataset.ctpTheme=theme;
    const identityModule=await import("/vendor/identity-access-v1/identity-access-core.js");
    const {preparePark,resolveSmbCredential,exportAutonomousPark}=await import("/src/general-park-v28.js");
    const {createFunctionalHost}=await import("/src/functional-host-v26.js");
    window.start=(raw,edit)=>{
     window.ui?.destroy();
     const {scenario,initialAssembly}=preparePark({mode:"import",raw,storageV29:true,identityModule});
     const actorId=raw.users.users[edit?0:1].id;
     const bank=createFunctionalHost({scenario,initialAssembly,storageV29:true,identityModule,resolveSmbCredential,authoring:true,scope:raw.scope,initialUsers:raw.users,can:type=>edit||!["component.update","scan.smb.configure","scan.smtp.configure","scan.smb.authenticate"].includes(type),getContext:()=>({actorId,provenance:"student"}),clock:()=>new Date().toISOString()});
     bank.restore(raw);
     const assembly=bank.assembly;
     window.rejected=type=>assembly.dispatch({commandVersion:1,id:crypto.randomUUID(),type,targetId:id,
      expectedRevision:assembly.getSnapshot().revision,params:type==="scan.smtp.configure"?read("scan.smtp.config").config:
       type==="scan.smb.configure"?{paths:[]}:{kind:"scanner",componentId:read("asset.get").asset.scanner.id,
        info:{type:"Mixte",adfFeuilles:100,rectoVerso:true,resolution:"600 dpi",format:"A4 et A3"}}}).status;
     window.read=type=>assembly.query({type,targetId:id});
     window.save=()=>exportAutonomousPark(bank,scenario);
     const root=document.getElementById("root");
     root.replaceChildren();
     const frame=mountAdminWindow({root,title:"Administration · "+read("asset.get").asset.name});
     frame.show();
     window.ui=mountAssemblyAdmin({root:frame.content,assembly,fixedAssetId:id,commandId:()=>crypto.randomUUID(),mountIdentityLogin,permits:bank.permits});
    };
    start(raw,true);
   },{data,theme});
   const q=s=>page.locator(s),click=s=>q(s).click(),services=()=>click('[data-key="scanner"]');
   const tab=i=>q(".pw-services [role=tab]").nth(i).click();
   const sheet=page.getByRole("button",{name:"Fiche équipement",exact:true});
   const host=q("[data-mail] [name=host]");
   await sheet.click();
   assert.ok(await q("dialog[open] select[name=feeder]").isVisible());
   await q("dialog[open] button").first().click();
   await services();
   assert.equal(await sheet.count(),1);
   for(const [i,key] of ["scanner","smb","smtp","cloud"].entries()){
    await tab(i);
    if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+"/"+name+"-"+theme+"-"+key+".png"});
    assert.ok(await page.evaluate(()=>{const el=document.querySelector(".r2-admin-content");return el.scrollWidth<=el.clientWidth&&el.scrollHeight<=el.clientHeight;}),key);
   }
   await tab(2);
   const before=await host.inputValue();
   const valid=await page.evaluate(()=>{
    const form=document.querySelector("[data-mail]"),host=form.elements.host;
    const good=["SRV-MAIL","smtp.exemple.test","serveur2","192.168.10.1","0.0.0.0","255.255.255.255","a","a".repeat(63)+".test",("a".repeat(63)+".").repeat(3)+"b".repeat(61),"mail-01.lan"];
    const bad=["bad host/","bad host","bad/host"," bad","bad ","bad\\host","bad:587","https://smtp.test","a@b","smtp_test","?",".test","host..test","-test","a-.fr","256.0.0.1","1.2.3","1.2.3.4.5","01.1.1.1","192.168.0.-1","","a".repeat(64)+".net",("a".repeat(63)+".").repeat(3)+"b".repeat(62),"192.168.10.999"];
    return [...good,...bad].filter(value=>{
     host.value=value;host.dispatchEvent(new Event("input",{bubbles:true}));
     return form.querySelector("button:last-child").disabled===good.includes(value);
    });
   });
   assert.deepEqual(valid,[]);
   await tab(3);
   const url=q("[data-cloud-url]");
   await url.fill("https://test:rejected@example.test");
   assert.equal(await url.evaluate(v=>v.checkValidity()),false);
   await url.fill("https://recette.test");
   await tab(2);
   await host.fill("bad host/");
   assert.ok(await q("[data-mail] button:last-child").isDisabled());
   await host.evaluate(el=>el.form.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true})));
   assert.equal(await page.evaluate(()=>read("scan.smtp.config").config.host),before);
   await tab(1);
   await q("[data-path] input").fill("\\\\server\\partage");
   await tab(2);assert.equal(await host.inputValue(),"bad host/");
   await q("[data-mail] button[type=button]").click();
   assert.equal(await host.inputValue(),before);
   await host.fill("smtp.recette.test");
   await click("[data-mail] button:last-child");
   assert.equal(await page.evaluate(()=>read("scan.smtp.config").config.host),"smtp.recette.test");
   await click('[data-key="remote"]');
   await page.getByRole("button",{name:"Réglages/Enregistrement",exact:true}).click();
   assert.ok((await q(".pw-remote").innerText()).includes("smtp.recette.test"));
   await click('[data-key="queue"]');
   assert.ok(await q('[data-mfc-section="printing"]').isVisible());
   await click('[data-key="journal"]');
   assert.ok(await q('[data-mfc-section="journal"] table').isVisible());
   await services();
   await tab(1);
   await click("[data-path] button");
   assert.ok(await page.evaluate(()=>read("scan.smb.config").paths.includes("\\\\server\\partage")));
   await tab(3);assert.equal(await url.inputValue(),"https://recette.test");
   await sheet.click();
   assert.equal(await q("dialog[open] input").count(),0);
   assert.equal(await q("dialog[open] select").inputValue(),"");
   if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+"/"+name+"-"+theme+"-edit.png"});
   await q("dialog[open] select[name=feeder]").selectOption("none");
   await q("dialog[open] button").last().click();
   assert.ok(await q("dialog[open] [role=status]").innerText());
   const previous=await page.evaluate(()=>read("asset.get").asset.scanner.adfFeuilles);
   assert.ok(previous>0);
   const capacity=previous===100?200:100;
   await q("dialog[open] select[name=feeder]").selectOption(capacity===200?"c1":"ba1");
   await q("dialog[open] button").last().click();
   assert.equal(await page.evaluate(()=>read("asset.get").asset.scanner.adfFeuilles),capacity);
   assert.equal(await q("[data-feeder]").count(),1);
   await page.evaluate(()=>start(save(),false));
   await services();
   assert.equal(await page.evaluate(()=>read("asset.get").asset.scanner.adfFeuilles),capacity);
   await sheet.click();
   assert.ok(await q("dialog[open]").innerText().then(s=>s.includes("Lecture seule")));
   assert.equal(await q("dialog[open] :is(select,input)").count(),0);
   if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+"/"+name+"-"+theme+"-readonly.png"});
   await q("dialog[open] button").click();
   await tab(1);
   assert.ok(await q("[data-path] input").isDisabled());
   assert.ok(await q("[data-account=smb] [name=login]").isDisabled());
   assert.ok(await q("[data-service=smb] li button").first().isDisabled());
   await tab(2);
   assert.ok(await host.isDisabled());
   assert.ok(await q("[data-mail] button:last-child").isDisabled());
   for(const action of ["component.update","scan.smb.configure","scan.smtp.configure"])
    assert.equal(await page.evaluate(type=>rejected(type),action),"rejected");
   await tab(2);assert.equal(await host.inputValue(),"smtp.recette.test");
   assert.ok(await page.evaluate(()=>read("scan.smb.config").paths.includes("\\\\server\\partage")));
   assert.deepEqual(errors,[]);
   console.log(name,theme,"PASS S1 34/34, S2, SMB, SMTP, Cloud, reprise, capacité du chargeur");
   await page.close();
  }}finally{await browser.close();}
 }
}finally{server.close();}
