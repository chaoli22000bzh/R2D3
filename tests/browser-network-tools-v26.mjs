import assert from "node:assert/strict";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)("playwright");
const base=process.env.NETWORK_TOOLS_URL??"http://127.0.0.1:8766/assembly-park-demo/";
const browser=await chromium.launch();
try{
 for(const [colorScheme,viewport] of [["light",{width:1366,height:900}],["dark",{width:390,height:844}]]){
  const page=await browser.newPage({colorScheme,viewport});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base);
  await page.evaluate(async()=>{
   const {createAssetRegistry}=await import("/src/asset-profiles.js");
   const {createAssembly}=await import("/src/assembly-v1.js");
   const {mountAssemblyDesktop}=await import("/src/assembly-desktop-ui-v1.js");
   const r=createAssetRegistry(),ok=x=>{if(!x.success)throw Error(JSON.stringify(x));return x;};
   const host=ok(r.createProfile("Hôte")).profile,sw=ok(r.createProfile("Switch")).profile;
   ok(r.addPortGroup(host.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
   ok(r.addPortGroup(sw.id,{type:"ethernet-rj45",prefix:"GE",start:1,count:3}));
   ok(r.setProfileNetworkCapability(sw.id,"ethernet-switching",true));
   const pc=ok(r.createAsset(host.id,{name:"PC"})).asset,a=ok(r.createAsset(host.id,{name:"A"})).asset,b=ok(r.createAsset(host.id,{name:"B"})).asset,s=ok(r.createAsset(sw.id,{name:"SW"})).asset;
   for(const [i,h] of [pc,a,b].entries()){
    ok(r.setAssetInterfaceIpv4(h.id,h.ports[0].id,{mode:"static",status:"connected",address:"192.168.10."+(10+i),prefix:24,gateway:null,dns:[]}));
    ok(r.connectNewCable(h.ports[0].id,s.ports[i].id,["rj45-male","rj45-male"]));
   }
   const assembly=createAssembly({scenario:{format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"scanner-browser",scenarioVersion:"1",registry:r.exportState()}});
   const root=document.createElement("main");root.id="network-tools-fixture";document.body.replaceChildren(root);
   let seq=0;mountAssemblyDesktop({root,assembly,assetId:pc.id,commandId:()=> "browser-scan-"+(++seq)});
   window.scannerCache=()=>assembly.query({type:"network.arpTable",sourceId:pc.id,sourcePortId:pc.ports[0].id}).entries.map(e=>e.address);
  });
  const root=page.locator("#network-tools-fixture");
  const open=()=>root.locator(".c2win-icons [data-app=ip-scanner]").click();
  const closeWindow=async()=>{
   await root.locator(".c2win-window > header [data-close]").click();
   await root.locator(".c2win-window").waitFor({state:"detached"});
  };
  assert.equal(await root.locator(".c2win-icons [data-app=ip-scanner] .c2ico.ip-scanner").count(),1);
  await open();
  await root.locator("[name=scan-range]").fill("192.168.10.11-12");
  await root.getByRole("button",{name:"Analyser",exact:true}).click();
  await root.getByRole("button",{name:"Arrêter",exact:true}).click();
  await root.getByText("Analyse arrêtée.",{exact:true}).waitFor();
  const stopped=await page.evaluate(()=>window.scannerCache());
  await page.waitForTimeout(500);
  assert.deepEqual(await page.evaluate(()=>window.scannerCache()),stopped);
  assert.ok(stopped.length<2);
  await root.getByRole("button",{name:"Analyser",exact:true}).click();
  await root.getByText(/Analyse terminée : 2 interface/).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.scannerCache()),["192.168.10.11","192.168.10.12"]);
  // Fermer la fenêtre active avant de cliquer sur un raccourci du bureau.
  await closeWindow();
  assert.deepEqual(await page.evaluate(()=>window.scannerCache()),["192.168.10.11","192.168.10.12"]);
  await root.locator(".c2win-icons [data-app=network-command]").click();
  await root.locator("[name=windows-network-command]").fill("arp -a");
  await root.getByRole("button",{name:"Exécuter",exact:true}).click();
  assert.match(await root.getByRole("log").textContent(),/192\.168\.10\.12/);
  await root.locator("[name=windows-network-command]").fill("arp -d *");
  await root.getByRole("button",{name:"Exécuter",exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>window.scannerCache()),[]);
  await closeWindow();
  await open();await root.locator("[name=scan-range]").fill("192.168.10.11-12");
  await root.getByRole("button",{name:"Analyser",exact:true}).click();
  await closeWindow();
  const closed=await page.evaluate(()=>window.scannerCache());
  await page.waitForTimeout(500);assert.deepEqual(await page.evaluate(()=>window.scannerCache()),closed);
  assert.ok(closed.length<2);assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{await browser.close();}
