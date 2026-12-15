import {assertRefus} from "./assert-refus-v29.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createAssembly} from "../src/assembly-v1.js";
import {emptyGeneralScenario} from "../src/general-profiles-v27.js";
import {agency,eth} from "./agency-v27.mjs";

// Export brut réalisé avec les sources ed67db09, sans réécriture V28.
test("V27 : reprise exacte, complément, suppression persistante et profils retirés",()=>{
 const scenario=emptyGeneralScenario();
 const savedState=JSON.parse(readFileSync(new URL("fixtures/hosted-v27.json",import.meta.url)));
 const a=createAssembly({scenario,savedState});
 assert.deepEqual(a.exportState(),savedState);
 let i=0;
 const run=(type,targetId,params)=>a.dispatch({type,targetId,params,commandVersion:1,id:"new-"+ ++i});
 for(const asset of savedState.modules.registry.assets){
  const lifecycle=(service,action)=>run("network.hosted",asset.id,{service,action,confirmed:true});
  assert.equal(run("asset.create","registry",{profileId:asset.profileId,info:{name:"clone"}}).status,"rejected");
  const original=asset.dnsServerConfig?"dns":"dhcp";
  const other=original==="dns"?"dhcp":"dns";
  assert.equal(lifecycle(other,"install").status,"applied");
  assert.equal(lifecycle(original,"uninstall").status,"applied");
  const state=a.exportState();
  const restored=createAssembly({scenario,savedState:state});
  assert.deepEqual(restored.exportState(),state);
  const x=restored.query({type:"asset.get",targetId:asset.id}).asset;
  assert.equal(x[original+"ServerConfig"],undefined);
  assert.ok(x[other+"ServerConfig"]);
  assert.deepEqual(x.ports,asset.ports);
  assert.equal(x.profileId,asset.profileId);
  assert.equal(lifecycle(original,"install").status,"applied");
 }
});

test("Rôles sur serveur SMB, mail et Cloud : droits, indépendance et reprise",()=>{
 const {bank,context,srv,pc,dispatch,send,query}=agency();
 const role=(service,action,confirmed=false)=>dispatch("network.hosted",srv,{service,action,confirmed});
 const before=bank.exportState();
 assert.equal(role("dns","install").status,"rejected");
 context.actorId="user-7";
 assert.equal(dispatch("network.hosted",pc,{service:"dns",action:"install"}).status,"rejected");
 assertRefus(before,bank.exportState(),"network.hosted","network.hosted");
 for(const service of ["dns","dhcp"]){
  assert.equal(role(service,"install").status,"applied");
  assert.equal(role(service,"install").status,"rejected");
  assert.equal(role(service,"uninstall").status,"rejected");
  assert.equal(bank.parc.field(srv.id,"type_ordinateur","PC fixe").status,"rejected");
 }
 assert.equal(role("dhcp","start").status,"applied");
 assert.equal(role("dns","start").status,"applied");
 assert.equal(role("dhcp","uninstall",true).status,"applied");
 const state=bank.exportState();
 bank.restore(state);
 assert.deepEqual(bank.exportState(),state);
 assert.deepEqual(state.serviceDefinitions,before.serviceDefinitions);
 const a=query("asset.get",srv).asset;
 assert.ok(a.dnsServerConfig.enabled);
 assert.equal(a.dhcpServerConfig,undefined);
 assert.equal(a.profileId,srv.profileId);
});

test("Redémarrages simultanés : vrais clients, délai de trois secondes, reprise et bail",async t=>{
 t.mock.timers.enable({apis:["Date","setTimeout"],now:100000});
 const {bank,context,pc,query,send,dispatch}=agency();
 context.actorId="user-7";
 const servers=query("asset.list").assets;
 const find=service=>servers.find(a=>a[service+"ServerConfig"]);
 const dns=find("dns"),dhcp=find("dhcp");
 const request=()=>dispatch("network.dhcp.request",pc,{portId:eth(pc)});
 const resolve=()=>query("network.dns.resolve",pc,{portId:eth(pc),name:"cloud.agence.test"});
 assert.equal(resolve().address,"192.168.10.4");
 for(const service of ["dns","dhcp"]){
  send("network.hosted",find(service),{service,action:"restart"});
  assert.equal(dispatch("network.hosted",find(service),{service,action:"start"}).status,"rejected");
 }
 const state=bank.exportState();
 t.mock.timers.tick(1000);
 bank.restore(state);
 t.mock.timers.tick(1999);
 assert.equal(resolve().status,"unavailable");
 assert.equal(query("asset.get",dhcp).asset.dhcpServerConfig.enabled,false);
 t.mock.timers.tick(1);
 assert.equal(resolve().address,"192.168.10.4");
 for(const [a,key] of [[dns,"dnsServerConfig"],[dhcp,"dhcpServerConfig"]])
  assert.deepEqual(query("asset.get",a).asset[key],a[key]);
 send("network.hosted",dhcp,{service:"dhcp",action:"restart"});
 send("network.dhcp.release",pc,{portId:eth(pc)});
 assert.notEqual(request().result?.configuration?.address?.startsWith("192.168.10."),true);
 t.mock.timers.tick(3000);
 assert.ok(request().result.configuration.address.startsWith("192.168.10."));
 const current=()=>query("network.interfaces",pc).interfaces.find(p=>p.id===eth(pc)).ipv4;
 const lease=current();
 send("network.hosted",dhcp,{service:"dhcp",action:"uninstall",confirmed:true});
 assert.deepEqual(current(),lease);
});

test("DHCP et DNS sur un même serveur : échéances indépendantes après restauration",t=>{
 t.mock.timers.enable({apis:["Date","setTimeout"],now:100000});
 const {bank,context,query,send,dispatch}=agency();
 context.actorId="user-7";
 const assets=query("asset.list").assets;
 const host=assets.find(a=>a.dhcpServerConfig);
 const dns=assets.find(a=>a.dnsServerConfig);
 const current=()=>query("asset.get",host).asset;
 send("network.hosted",host,{service:"dns",action:"install"});
 send("network.dns.configure",host,{configuration:{...dns.dnsServerConfig,assetId:host.id}});
 const before=current();
 send("network.hosted",host,{service:"dhcp",action:"restart"});
 t.mock.timers.tick(1000);
 assert.deepEqual(current().dnsServerConfig,before.dnsServerConfig);
 send("network.hosted",host,{service:"dns",action:"restart"});
 const saved=bank.exportState();
 t.mock.timers.tick(500);
 bank.restore(saved);
 for(const service of ["dhcp","dns"]){
  const configuration=before[service+"ServerConfig"];
  assert.equal(dispatch("network."+service+".configure",host,{configuration}).status,"rejected");
 }
 t.mock.timers.tick(1499);
 assert.equal(current().dhcpServerConfig.enabled,false);
 t.mock.timers.tick(1);
 assert.deepEqual(current().dhcpServerConfig,before.dhcpServerConfig);
 t.mock.timers.tick(999);
 assert.equal(current().dnsServerConfig.enabled,false);
 t.mock.timers.tick(1);
 assert.deepEqual(current().dnsServerConfig,before.dnsServerConfig);
 assert.deepEqual(current().dhcpServerConfig,before.dhcpServerConfig);
});

test("Serveur NAS sur fibre : dernier port protégé, box exclue, réinstallation vierge",async()=>{
 const {createAssetRegistry,installDesktopProfile}=await import("../src/asset-profiles.js");
 const r=createAssetRegistry();
 const model=installDesktopProfile(r).profile;
 const a=r.createAsset(model.id,{name:"NAS-01"}).asset;
 const box=r.createBoxComposite("BOX").asset;
 assert.ok(r.setAssetField(a.id,"type_ordinateur","Serveur").success);
 const {extensionId}=r.addExtension(a.id,{type:"ethernet-fibre",prefix:"LC",start:1,count:1});
 const change=(service,action)=>r.hostedService(a.id,{service,action,confirmed:true});
 for(const service of ["dns","dhcp"]){
  const before=r.exportState();
  assert.equal(r.hostedService(box.id,{service,action:"install"}).success,false);
  assert.deepEqual(r.exportState(),before);
  assert.ok(change(service,"install").success);
 }
 assert.equal(r.removeExtension(a.id,extensionId).success,false);
 assert.ok(change("dns","start").success);
 assert.ok(change("dns","uninstall").success);
 assert.equal(r.removeExtension(a.id,extensionId).success,false);
 assert.ok(change("dns","install").success);
 assert.deepEqual(r.getAsset(a.id).dnsServerConfig,{assetId:a.id,enabled:false,zones:[]});
 for(const service of ["dns","dhcp"])assert.ok(change(service,"uninstall").success);
 assert.ok(r.removeExtension(a.id,extensionId).success);
 assert.ok(r.setAssetField(a.id,"type_ordinateur","PC fixe").success);
});

test("Second contrôleur AD DS avec SMB, SMTP, IMAP, Cloud, DNS et DHCP sur le même actif",()=>{
 const {bank,context,srv,send,query}=agency();
 context.actorId="user-7";
 bank.configureServices({type:"identity.domain.controller.add",assetId:srv.id,portId:eth(srv)});
 const before=bank.exportState();
 for(const service of ["dhcp","dns"])send("network.hosted",srv,{service,action:"install"});
 send("network.dhcp.configure",srv,{configuration:{assetId:srv.id,enabled:false,pools:[
  {id:"local",start:"192.168.10.180",end:"192.168.10.190",prefix:24,gateway:null,dns:[],leaseSeconds:86400}
 ]}});
 for(const service of ["dns","dhcp"])send("network.hosted",srv,{service,action:"start"});
 const after=bank.exportState();
 assert.deepEqual(after.serviceDefinitions,before.serviceDefinitions);
 for(const key of ["identity","mail","cloud"]){
  assert.ok(after.assembly.modules[key]);
  assert.deepEqual(after.assembly.modules[key],before.assembly.modules[key]);
 }
 const controllers=after.assembly.modules.identity.domain.controllerAssetIds;
 assert.ok(controllers.includes(srv.id));
 assert.equal(controllers.length,2);
 bank.restore(after);
 assert.deepEqual(bank.exportState(),after);
 const a=query("asset.get",srv).asset;
 assert.ok(a.dhcpServerConfig.enabled&&a.dnsServerConfig.enabled);
 assert.deepEqual(a.ports,before.assembly.modules.registry.assets.find(x=>x.id===srv.id).ports);
});

test("DHCP-02 : service actif sans étendue, conservation du bail et reprise après réimport",t=>{
 t.mock.timers.enable({apis:["Date","setTimeout"],now:100000});
 const {bank,context,pc,query,send,dispatch}=agency();
 context.actorId="user-7";
 const server=query("asset.list").assets.find(a=>a.dhcpServerConfig);
 const config=server.dhcpServerConfig;
 const read=()=>query("asset.get",server).asset.dhcpServerConfig;
 const ipv4=()=>query("network.interfaces",pc).interfaces.find(p=>p.id===eth(pc)).ipv4;
 const lease=ipv4();
 const empty={...config,pools:[]};
 send("network.dhcp.configure",server,{configuration:empty});
 assert.deepEqual(read(),empty);
 assert.deepEqual(ipv4(),lease);
 send("network.hosted",server,{service:"dhcp",action:"restart"});
 t.mock.timers.tick(1000);
 bank.restore(bank.exportState());
 t.mock.timers.tick(1999);
 assert.equal(read().enabled,false);
 t.mock.timers.tick(1);
 assert.deepEqual(read(),empty);
 assert.deepEqual(ipv4(),lease);
 send("network.dhcp.release",pc,{portId:eth(pc)});
 dispatch("network.dhcp.request",pc,{portId:eth(pc)});
 assert.ok(!ipv4().address?.startsWith("192.168.10."));
 send("network.dhcp.configure",server,{configuration:config});
 send("network.dhcp.request",pc,{portId:eth(pc)});
 assert.ok(ipv4().address.startsWith("192.168.10."));
});
