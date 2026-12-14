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
 assert.deepEqual(bank.exportState(),before);
 for(const service of ["dns","dhcp"]){
  assert.equal(role(service,"install").status,"applied");
  assert.equal(role(service,"install").status,"rejected");
  assert.equal(role(service,"uninstall").status,"rejected");
  assert.equal(bank.parc.field(srv.id,"type_ordinateur","PC fixe").status,"rejected");
 }
 assert.equal(role("dhcp","start").status,"rejected");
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
