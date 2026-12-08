// Recette V05 à lancer par le coordinateur après validation Node.
// Aucun lancement automatique de Chromium ni changement de workflow.
import assert from "node:assert/strict";
import {chromium} from "playwright";
const base=process.env.ARCHIR_BASE_URL??"http://127.0.0.1:8766/";
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE});
try{
 for(const [width,height,colorScheme] of [[390,844,"dark"],[768,1024,"light"],[1366,900,"dark"]]){
  const page=await browser.newPage({viewport:{width,height},colorScheme});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(new URL("vpn-site-demo/",base).href);
  await page.evaluate(async()=>{
   const {createAssetRegistry}=await import("../src/asset-profiles.js");
   const {createRouter,configureRouterPort}=await import("../src/router-interfaces-v1.js");
   const {upsertSiteVpn}=await import("../src/router-vpn-site-v01.js");
   const {configureRemoteVpn}=await import("../src/router-vpn-remote-v1.js");
   const {createAssembly}=await import("../src/assembly-v1.js");
   const {createAssemblyAdminRegistry}=await import("../src/assembly-network-admin-v1.js");
   const {mountRouterAdmin}=await import("../src/router-admin-ui-v1.js");
   const ok=r=>{if(!r.success)throw Error(JSON.stringify(r));return r};
   const r=createAssetRegistry(undefined,{explicitInternet:true});
   const profile=ok(r.createProfile("Hôte recette VPN")).profile;
   ok(r.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
   const wan=["93.15.10.44","94.81.10.20","95.15.10.44","96.81.10.20"],gw=["93.15.10.1","94.81.10.1","95.15.10.1","96.81.10.1"];
   const routers=wan.map((_,i)=>ok(createRouter(r,{name:"Site "+"ABCD"[i]})).asset);
   const hosts=wan.map((_,i)=>ok(r.createAsset(profile.id,{name:"PC "+"ABCD"[i]})).asset);
   const nets=wan.map((_,i)=>({network:"192.168."+((i+1)*10)+".0",prefix:24}));
   const wire=(a,b)=>ok(r.connectNewCable(a,b,["rj45-male","rj45-male"]));
   for(let i=0;i<4;i++){
    const a=routers[i],p=hosts[i].ports[0].id,n=(i+1)*10;
    ok(configureRouterPort(r,a.id,a.ports[0].id,{role:"wan",mode:"static",address:wan[i],prefix:24,gateway:gw[i]}));
    ok(configureRouterPort(r,a.id,a.ports[1].id,{role:"lan",mode:"static",address:"192.168."+n+".1",prefix:24}));
    wire(a.ports[0].id,ok(r.addInternetPort("ethernet-rj45")).port.id);wire(a.ports[1].id,p);
    ok(r.setAssetInterfaceIpv4(hosts[i].id,p,{mode:"static",status:"connected",address:"192.168."+n+".10",prefix:24,gateway:"192.168."+n+".1",dns:[]}));
   }
   const put=(i,j)=>ok(upsertSiteVpn(r,routers[i].id,{wanPortId:routers[i].ports[0].id,lanPortIds:[routers[i].ports[1].id],peerAddress:wan[j],localNetworks:[nets[i]],remoteNetworks:[nets[j]],metric:1,sharedKey:"recette-"+Math.max(i,j),enabled:true}));
   put(0,1);for(let i=1;i<4;i++)put(i,0);
   ok(configureRemoteVpn(r,routers[0].id,{wanPortId:routers[0].ports[0].id,lanPortId:routers[0].ports[1].id,vpnNetwork:"10.80.0.0",vpnPrefix:28,accounts:[],enabled:true}));
   const assembly=createAssembly({scenario:{format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"multi-vpn-ui",scenarioVersion:"1",registry:r.exportState(),internetServices:[]}});
   let seq=0;const registry=createAssemblyAdminRegistry({assembly,commandId:()=>"vpn-ui-"+(++seq)});
   document.body.innerHTML='<main id="vpn-admin" style="max-width:100%;margin:0 auto"></main>';
   mountRouterAdmin({root:document.getElementById("vpn-admin"),registry,assetId:routers[0].id});
   window.recipe={routers,hosts,wan,nets,registry,assembly};
  });
  const root=page.locator("#vpn-admin"),query=()=>page.evaluate(()=>{const {registry,routers}=window.recipe;return registry.getAsset(routers[0].id).routerConfig});
  const ping=(i,j)=>page.evaluate(([i,j])=>{const {assembly,hosts}=window.recipe;return assembly.query({type:"network.ping",sourceId:hosts[i].id,sourcePortId:hosts[i].ports[0].id,targetId:hosts[j].id,targetPortId:hosts[j].ports[0].id}).success},[i,j]);
  const data=await page.evaluate(()=>{const {routers,wan,nets}=window.recipe;return {wan,nets,lan:routers[0].ports[1].id,port:routers[0].ports[0].id}});
  await root.locator('[data-page="site-vpn"]').click();
  assert.equal(await ping(0,1),true);assert.equal(await ping(1,0),true);
  for(const i of [2,3]){
   await root.locator('[data-site-vpn-action="new"]').click();
   const form=root.locator('form[data-form="site-vpn"]');
   await form.locator('[name=wanPortId]').selectOption(data.port);
   await form.locator('input[name=lanPortIds][value="'+data.lan+'"]').check();
   await form.locator('[name=peerAddress]').fill(data.wan[i]);
   await form.locator('[name=localNetworks]').fill(data.nets[0].network+"/24");
   await form.locator('[name=remoteNetworks]').fill("incorrect");
   await form.locator('[name=sharedKey]').fill("recette-"+i);
   await form.locator('[name=enabled]').check();
   assert.equal(await form.locator('[name=sharedKey]').getAttribute("type"),"password");
   await form.locator('[data-site-vpn-action=eye]').click();
   assert.equal(await form.locator('[name=sharedKey]').getAttribute("type"),"text");
   await form.locator('[data-site-vpn-action=eye]').click();
   assert.equal(await form.locator('[name=sharedKey]').getAttribute("type"),"password");
   await form.locator('button[type=submit]').click();
   assert.notEqual(await form.locator("[data-site-vpn-feedback]").textContent(),"");
   assert.equal(await form.locator('[name=remoteNetworks]').inputValue(),"incorrect");
   await form.locator('[name=remoteNetworks]').fill(data.nets[i].network+"/24");
   await form.locator('button[type=submit]').click();
   assert.equal((await query()).siteVpns.length,i);
   assert.equal(await ping(0,i),true);assert.equal(await ping(i,0),true);
   assert.equal(await form.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  }
  const initial=(await query()).siteVpns;
  const c=initial.find(t=>t.peerAddress===data.wan[2]),d=initial.find(t=>t.peerAddress===data.wan[3]);
  const action=(a,id)=>root.locator('[data-site-vpn-action="'+a+'"][data-tunnel-id="'+id+'"]');
  await action("edit",c.id).click();
  const form=root.locator('form[data-form="site-vpn"]');
  await form.locator('[name=metric]').fill("9");await form.locator('button[type=submit]').click();
  assert.equal((await query()).siteVpns.find(t=>t.id===c.id).metric,9);
  await action("toggle",c.id).click();assert.equal(await ping(0,2),false);assert.equal(await ping(2,0),false);
  assert.equal(await ping(0,1),true);assert.equal(await ping(0,3),true);
  await action("toggle",c.id).click();assert.equal(await ping(2,0),true);
  await action("delete",d.id).click();assert.equal(await ping(3,0),false);assert.equal(await ping(0,1),true);
  assert.deepEqual((await query()).siteVpns.map(t=>t.id),initial.filter(t=>t.id!==d.id).map(t=>t.id));
  await root.locator('[data-page="vpn"]').click();
  const add=root.locator('form[data-form="vpn-add"]');
  await add.locator('[name=username]').fill("recette");await add.locator('[name=password]').fill("demo");
  await add.locator('button[type=submit]').click();
  const remote=root.locator('form[data-form="vpn"]');
  await remote.locator('[name=vpnNetwork]').fill("10.99.0.0");
  const password=root.locator('form[data-form="vpn-password"]');
  await password.locator('[name=password]').fill("nouveau");await password.locator('button[type=submit]').click();
  assert.equal((await query()).remoteVpn.vpnNetwork,"10.80.0.0");
  assert.equal((await query()).remoteVpn.accounts[0].password,"nouveau");
  await root.locator('[data-vpn-user-action="toggle"]').click();assert.equal((await query()).remoteVpn.accounts[0].enabled,false);
  await root.locator('[data-vpn-user-action="remove"]').click();assert.deepEqual((await query()).remoteVpn.accounts,[]);
  assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{await browser.close()}
