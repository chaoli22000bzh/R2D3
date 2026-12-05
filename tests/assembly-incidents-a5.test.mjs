import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
function fixture(scenarioId="a5-parc"){
 const r=createAssetRegistry(),pc=r.createProfile("PC").profile,dns=r.createProfile("DNS").profile;
 for(const p of [pc,dns])ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 ok(r.setProfileNetworkCapability(dns.id,"dns-server",true));
 const pairs=[10,20].map(n=>{
  const client=r.createAsset(pc.id,{name:"PC-"+n}).asset,server=r.createAsset(dns.id,{name:"DNS-"+n}).asset;
  const place=r.createPlace({name:"Salle "+n}).place;
  for(const a of [client,server])ok(r.moveAssetToPlace(a.id,place.id));
  const address="192.168."+n+".2",name="salle"+n+".test";
  const config={assetId:server.id,enabled:false,zones:[{domain:name,records:[{name,type:"A",value:address}]}]};
  ok(r.setAssetDnsServerConfig(server.id,config));
  for(const [a,ip,servers] of [[client,"192.168."+n+".3",[address]],[server,address,[]]])
   ok(r.setAssetInterfaceIpv4(a.id,a.ports[0].id,{mode:"static",status:"connected",address:ip,prefix:24,gateway:null,dns:servers}));
  const c=r.createCable().cable;ok(r.connectCableEnd(c.id,0,client.ports[0].id));ok(r.connectCableEnd(c.id,1,server.ports[0].id));
  return {client,server,address,name,config};
 });
 return {scenario:{format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId,scenarioVersion:"1",registry:r.exportState()},pairs};
}
const observe=(h,p)=>h.query({type:"network.dns.resolve",targetId:p.client.id,portId:p.client.ports[0].id,name:p.name});
const repair=(h,p,id)=>h.dispatch({commandVersion:1,id,type:"network.dns.configure",targetId:p.server.id,params:{configuration:{...p.config,enabled:true}}});
test("A5.1 - deux anomalies natives, correction indépendante, reprise et définition intacte",()=>{
 const {scenario,pairs:[a,b]}=fixture(),initial=structuredClone(scenario);
 let h=createAssembly({scenario});
 const untouched=h.exportState();
 for(const p of [a,b])assert.equal(observe(h,p).status,"unavailable");
 assert.deepEqual(h.exportState(),untouched);
 assert.equal(repair(h,a,"fix-a").status,"applied");
 assert.equal(observe(h,a).address,a.address);
 assert.equal(observe(h,b).status,"unavailable");
 const saved=JSON.parse(JSON.stringify(h.exportState()));
 h=createAssembly({scenario,savedState:saved});
 assert.deepEqual(h.exportState(),saved);
 assert.equal(observe(h,a).address,a.address);
 assert.equal(observe(h,b).status,"unavailable");
 assert.equal(repair(h,a,"fix-a").code,"duplicate_command");
 assert.deepEqual(h.exportState(),saved);
 assert.equal(repair(h,b,"fix-b").status,"applied");
 for(const p of [a,b]){
  assert.equal(observe(h,p).address,p.address);
  assert.equal(h.query({type:"asset.get",targetId:p.server.id}).asset.id,p.server.id);
 }
 assert.deepEqual(scenario,initial);
 for(const p of [a,b])assert.equal(observe(createAssembly({scenario}),p).status,"unavailable");
});
test("A5.1 - isolation de deux copies et de deux définitions, refus de reprise croisée",()=>{
 const {scenario,pairs:[a,b]}=fixture(),other=fixture("a5-autre-parc");
 const h=createAssembly({scenario}),peer=createAssembly({scenario}),next=createAssembly({scenario:other.scenario});
 const peerInitial=peer.exportState(),nextInitial=next.exportState();
 assert.equal(repair(h,a,"fix-a").status,"applied");
 assert.deepEqual(peer.exportState(),peerInitial);
 assert.deepEqual(next.exportState(),nextInitial);
 assert.equal(observe(peer,a).status,"unavailable");
 assert.equal(observe(next,other.pairs[0]).status,"unavailable");
 const saved=h.exportState();
 assert.throws(()=>createAssembly({scenario:other.scenario,savedState:saved}));
 const invalid=structuredClone(saved);invalid.modules.registry.assets[0].profileId="absent";
 assert.throws(()=>createAssembly({scenario,savedState:invalid}));
 assert.deepEqual(h.exportState(),saved);
 assert.equal(observe(h,b).status,"unavailable");
});
