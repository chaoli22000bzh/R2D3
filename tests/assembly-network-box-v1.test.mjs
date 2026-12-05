import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {createBoxLanDhcpSession} from "../src/box-lan-dhcp-v1.js";
import {createAssemblyAdminRegistry} from "../src/assembly-network-admin-v1.js";
const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
function fixture(){
 const r=createAssetRegistry(),box=r.createBoxComposite("BOX").asset,p=r.createProfile("PC").profile;
 ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 const a=r.createAsset(p.id,{name:"A"}).asset,b=r.createAsset(p.id,{name:"B"}).asset,w=r.createAsset(p.id,{name:"WAN"}).asset;
 const wire=(x,y)=>{const c=r.createCable().cable;ok(r.connectCableEnd(c.id,0,x));ok(r.connectCableEnd(c.id,1,y));return c;};
 const c=box.boxConfig,link=wire(a.ports[0].id,c.ports.lanPortIds[0]);wire(b.ports[0].id,c.ports.lanPortIds[1]);const forbidden=r.createCable().cable;ok(r.connectCableEnd(forbidden.id,0,w.ports[0].id));assert.equal(r.connectCableEnd(forbidden.id,1,c.ports.wanPortId).code,"box_wan_virtual");
 const dhcp=x=>ok(r.setAssetInterfaceIpv4(x.id,x.ports[0].id,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
 dhcp(a);dhcp(b);ok(r.setAssetInterfaceIpv4(w.id,w.ports[0].id,{mode:"static",status:"connected",address:"192.168.1.50",prefix:24,gateway:null,dns:[]}));
 const scenario=()=>({format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a251-box",scenarioVersion:"1",registry:r.exportState()});
 return {r,box,a,b,w,link,scenario};
}
test("A2.5.1 : LAN Box, autorité DHCP commune, WAN isolé, renouvellement et restauration",()=>{
 const f=fixture(),scenario=f.scenario();let h=createAssembly({scenario});
 const cmd=(id,type,targetId,params)=>{const x=h.dispatch({commandVersion:1,id,type,targetId,params});assert.equal(x.status,"applied",JSON.stringify(x));return x.result;};
 const req=(x,id)=>cmd(id,"network.dhcp.request",x.id,{portId:x.ports[0].id});
 const ping=(x,y)=>h.query({type:"network.ping",sourceId:x.id,sourcePortId:x.ports[0].id,targetId:y.id,targetPortId:y.ports[0].id});
 const a=req(f.a,"a"),b=req(f.b,"b");assert.equal(a.configuration.address,"192.168.1.100");assert.equal(b.configuration.address,"192.168.1.101");assert.equal(a.lease.serverId,b.lease.serverId);assert.equal(ping(f.a,f.b).success,true);assert.equal(ping(f.a,f.w).success,false);
 cmd("cut","cable.detach",f.link.id,{end:1});cmd("t1","simulation.advanceTime","simulation-clock",{seconds:1800});
 const key=f.a.id+"/interface/"+f.a.ports[0].id;assert.equal(h.exportState().modules.network.runtime[key].dhcpLeasePhase,"t1-failed");
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);
 cmd("restore","cable.attach",f.link.id,{end:1,portId:f.box.boxConfig.ports.lanPortIds[0]});cmd("t2","simulation.advanceTime","simulation-clock",{seconds:1350});
 assert.equal(h.exportState().modules.network.runtime[key].dhcpLeasePhase,"renewed-t2");assert.equal(ping(f.a,f.b).success,true);
});
test("A2.5.1 : bridge ne fournit ni commutation LAN ni DHCP privé",()=>{
 const f=fixture();ok(f.r.setBoxMode(f.box.id,"bridge"));const h=createAssembly({scenario:f.scenario()});
 const a=h.dispatch({commandVersion:1,id:"a",type:"network.dhcp.request",targetId:f.a.id,params:{portId:f.a.ports[0].id}});assert.equal(a.status,"applied",JSON.stringify(a));assert.equal(a.result.configuration.address,f.r.getBoxWanEffective(f.box.id).address);assert.equal(a.result.lease.serverId,f.box.id+"/internet-dhcp");
 const b=h.dispatch({commandVersion:1,id:"b",type:"network.dhcp.request",targetId:f.b.id,params:{portId:f.b.ports[0].id}});assert.equal(b.status,"applied");assert.equal(b.result.dhcpStatus,"apipa");
});

test("A2.5.1b : Ethernet et Wi-Fi Box partagent les baux et le domaine LAN",()=>{
 const f=fixture(),r=f.r;
 const p=r.createProfile("Portable").profile;ok(r.addPortGroup(p.id,{type:"wifi",prefix:"WIFI",start:1,count:1}));
 const wifi=r.createAsset(p.id,{name:"WIFI"}).asset,port=wifi.ports[0];
 ok(r.setAssetInterfaceIpv4(wifi.id,port.id,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
 ok(r.setAssetClientWifi(wifi.id,port.id,{ssid:"BOX-WIFI",security:"wpa2-personal",password:"12345678"}));
 const scenario=f.scenario();let h=createAssembly({scenario});
 const cmd=(id,type,targetId,params)=>{const a=h.dispatch({commandVersion:1,id,type,targetId,params});assert.equal(a.status,"applied",JSON.stringify(a));return a.result;};
 const q=()=>h.query({type:"network.wifi.association",targetId:wifi.id,portId:port.id});
 assert.equal(q().success,false);cmd("connect","network.wifi.connect",wifi.id,{portId:port.id,apId:f.box.id,ssidId:"ssid-1"});assert.equal(q().success,true);
 const a=cmd("lan","network.dhcp.request",f.a.id,{portId:f.a.ports[0].id}),b=cmd("wifi","network.dhcp.request",wifi.id,{portId:port.id});
 assert.equal(a.configuration.address,"192.168.1.100");assert.equal(b.configuration.address,"192.168.1.101");assert.equal(a.lease.serverId,b.lease.serverId);
 const ping=()=>h.query({type:"network.ping",sourceId:wifi.id,sourcePortId:port.id,targetId:f.a.id,targetPortId:f.a.ports[0].id});
 assert.equal(ping().success,true);const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);assert.equal(ping().success,true);
 cmd("disconnect","network.wifi.disconnect",wifi.id,{portId:port.id});assert.equal(ping().success,false);
 ok(r.setBoxMode(f.box.id,"bridge"));h=createAssembly({scenario:f.scenario()});
 assert.equal(h.dispatch({commandVersion:1,id:"bridge",type:"network.wifi.connect",targetId:wifi.id,params:{portId:port.id,apId:f.box.id,ssidId:"ssid-1"}}).status,"rejected");
});

test("A2.5.1c : DHCP opérateur Bridge persistant, coupure, restauration et WAN statique",()=>{
 const f=fixture();ok(f.r.setBoxMode(f.box.id,"bridge"));const scenario=f.scenario(),wan=f.r.getBoxWanEffective(f.box.id);let h=createAssembly({scenario});
 const cmd=(id,type,targetId,params)=>{const a=h.dispatch({commandVersion:1,id,type,targetId,params});assert.equal(a.status,"applied",JSON.stringify(a));return a.result;};
 const req=()=>cmd("wan","network.dhcp.request",f.a.id,{portId:f.a.ports[0].id});
 const a=req();assert.equal(a.configuration.address,wan.address);assert.equal(a.configuration.gateway,wan.gateway);assert.deepEqual(a.configuration.dns,wan.dns);
 const key=f.a.id+"/interface/"+f.a.ports[0].id;
 cmd("cut","cable.detach",f.link.id,{end:1});cmd("t1","simulation.advanceTime","simulation-clock",{seconds:1800});
 assert.equal(h.exportState().modules.network.runtime[key].dhcpLeasePhase,"t1-failed");
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);
 cmd("restore","cable.attach",f.link.id,{end:1,portId:f.box.boxConfig.ports.lanPortIds[0]});cmd("t2","simulation.advanceTime","simulation-clock",{seconds:1350});
 assert.equal(h.exportState().modules.network.runtime[key].dhcpLeasePhase,"renewed-t2");
 ok(f.r.setBoxWanConfig(f.box.id,{mode:"static",address:"90.14.10.250",prefix:24,gateway:"90.14.10.1",dns:["8.8.8.8"]}));h=createAssembly({scenario:f.scenario()});
 assert.equal(req().dhcpStatus,"apipa");
});

test("A2.5.2a : Internet NAT transparent, aucune acquisition implicite, coupure et reprise",()=>{
 const f=fixture(),scenario={...f.scenario(),internetServices:[{id:"web",address:"80.10.246.50",kind:"http",available:true},{id:"secure",address:"80.10.246.50",kind:"https",available:false}]};
 let h=createAssembly({scenario});
 const cmd=(id,type,targetId,params)=>{const a=h.dispatch({commandVersion:1,id,type,targetId,params});assert.equal(a.status,"applied",JSON.stringify(a));return a.result;};
 const q=(service="http",targetAddress="80.10.246.50")=>h.query({type:"network.internet",sourceId:f.a.id,sourcePortId:f.a.ports[0].id,service,targetAddress});
 const before=h.exportState();assert.equal(q().success,false);assert.deepEqual(h.exportState(),before);
 cmd("lease","network.dhcp.request",f.a.id,{portId:f.a.ports[0].id});
 const assigned=h.exportState();assert.equal(q().success,true,JSON.stringify(q()));assert.equal(q().nat,undefined);assert.equal(q("https").success,false);assert.equal(q("http","80.10.246.51").status,"unavailable");assert.deepEqual(h.exportState(),assigned);
 cmd("cut","cable.detach",f.link.id,{end:1});assert.equal(q().success,false);
 cmd("link","cable.attach",f.link.id,{end:1,portId:f.box.boxConfig.ports.lanPortIds[0]});assert.equal(q().success,true);
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.equal(q().success,true);assert.deepEqual(h.exportState(),saved);
});
test("A2.5.2a : Bridge LAN1, bail opérateur explicite, aucune translation",()=>{
 const f=fixture();ok(f.r.setBoxMode(f.box.id,"bridge"));
 const scenario={...f.scenario(),internetServices:[{id:"web",address:"80.10.246.50",kind:"http",available:true}]};
 const h=createAssembly({scenario});
 const q=x=>h.query({type:"network.internet",sourceId:x.id,sourcePortId:x.ports[0].id,service:"http",targetAddress:"80.10.246.50"});
 const before=h.exportState();assert.equal(q(f.a).success,false);assert.deepEqual(h.exportState(),before);
 for(const x of [f.a,f.b])assert.equal(h.dispatch({commandVersion:1,id:"lease-"+x.id,type:"network.dhcp.request",targetId:x.id,params:{portId:x.ports[0].id}}).status,"applied");
 const saved=h.exportState();assert.equal(q(f.a).success,true,JSON.stringify(q(f.a)));assert.equal(q(f.a).mode,"bridge");assert.equal(q(f.a).nat,undefined);assert.equal(q(f.b).success,false);assert.deepEqual(h.exportState(),saved);
});

test("A2.5.4 : administration Box canonique, WAN statique, bridge et restauration",()=>{
 const f=fixture(),scenario=f.scenario();let h=createAssembly({scenario}),n=0;
 const facade=createAssemblyAdminRegistry({assembly:h,commandId:()=>"box-admin-"+(++n)});
 const wan={mode:"static",address:"90.14.10.250",prefix:24,gateway:"90.14.10.1",dns:["8.8.8.8"]};
 ok(facade.setBoxWanConfig(f.box.id,wan));
 assert.deepEqual(facade.getAsset(f.box.id).boxConfig.wan,wan);
 const before=h.exportState();assert.equal(facade.setBoxMode(f.box.id,"invalid").success,false);assert.deepEqual(h.exportState(),before);
 ok(facade.setBoxMode(f.box.id,"bridge"));
 assert.equal(facade.getAsset(f.box.id).boxConfig.mode,"bridge");
 const lease=h.dispatch({commandVersion:1,id:"bridge-lease",type:"network.dhcp.request",targetId:f.a.id,params:{portId:f.a.ports[0].id}});
 assert.equal(lease.status,"applied");assert.equal(lease.result.dhcpStatus,"apipa");
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);
});

test("A2.5.1 migration : bail historique conservé, seconde attribution distincte et restauration",()=>{
 const f=fixture();
 const old=createBoxLanDhcpSession({registry:f.r,boxId:f.box.id,clients:[{assetId:f.a.id,portId:f.a.ports[0].id,medium:"ethernet"}]});
 ok(old);const lease=old.request(f.a.id);ok(lease);
 const scenario=f.scenario(),h=createAssembly({scenario});
 const key=f.a.id+"/interface/"+f.a.ports[0].id;
 const migrated=h.exportState();
 assert.equal(migrated.modules.network.objectsById[key].config.ipv4.address,lease.address);
 assert.equal(migrated.modules.network.objectsById[key].config.ipv4.lease.serverId,f.box.id+"/box-lan-dhcp");
 assert.equal(migrated.modules.network.objectsById[key].config.ipv4.lease.expires-migrated.modules.network.simulationClock,lease.lease.expires);
 assert.equal(migrated.modules.registry.assets.find(a=>a.id===f.box.id).boxConfig.dhcpState.clients.length,0);
 const b=h.dispatch({commandVersion:1,id:"next-lease",type:"network.dhcp.request",targetId:f.b.id,params:{portId:f.b.ports[0].id}});
 assert.equal(b.status,"applied",JSON.stringify(b));assert.equal(b.result.configuration.address,"192.168.1.101");
 const saved=h.exportState();assert.deepEqual(createAssembly({scenario,savedState:saved}).exportState(),saved);
});

function legacyFixture(count=1,elapsed=0){
 const f=fixture(),clients=[f.a,f.b].slice(0,count);
 const old=createBoxLanDhcpSession({registry:f.r,boxId:f.box.id,clients:clients.map(a=>({assetId:a.id,portId:a.ports[0].id,medium:"ethernet"}))});
 ok(old);
 const leases=clients.map(a=>{const x=old.request(a.id);ok(x);return x;});
 const state=f.r.getAsset(f.box.id).boxConfig.dhcpState;
 ok(f.r.setBoxDhcpState(f.box.id,{...state,clock:elapsed}));
 return {...f,clients,leases};
}
test("A2.5.1 migration : 40 minutes restantes après 20 minutes écoulées",()=>{
 const f=legacyFixture(1,1200),scenario=f.scenario(),h=createAssembly({scenario});
 const s=h.exportState(),n=s.modules.network,ip=n.objectsById[f.a.id+"/interface/"+f.a.ports[0].id].config.ipv4;
 assert.equal(ip.address,f.leases[0].address);
 assert.equal(ip.lease.expires-n.simulationClock,2400);
 assert.equal(n.simulationClock-ip.lease.start,1200);
 assert.deepEqual(createAssembly({scenario,savedState:s}).exportState(),s);
});
test("A2.5.1 migration : bail expiré, adresse réattribuable",()=>{
 const f=legacyFixture(1,3600),h=createAssembly({scenario:f.scenario()});
 const a=h.exportState().modules.network.objectsById[f.a.id+"/interface/"+f.a.ports[0].id].config.ipv4;
 assert.equal(a.lease,null);assert.equal(a.address,null);
 const b=h.dispatch({commandVersion:1,id:"expired-reuse",type:"network.dhcp.request",targetId:f.b.id,params:{portId:f.b.ports[0].id}});
 assert.equal(b.status,"applied",JSON.stringify(b));assert.equal(b.result.configuration.address,f.leases[0].address);
});
test("A2.5.1 migration : deux baux simultanés conservés après 20 minutes",()=>{
 const f=legacyFixture(2,1200),scenario=f.scenario(),h=createAssembly({scenario});
 const s=h.exportState(),n=s.modules.network;
 for(const [i,a] of f.clients.entries()){
  const ip=n.objectsById[a.id+"/interface/"+a.ports[0].id].config.ipv4;
  assert.equal(ip.address,f.leases[i].address);assert.equal(ip.lease.expires-n.simulationClock,2400);
 }
 assert.notEqual(f.leases[0].address,f.leases[1].address);
 assert.deepEqual(createAssembly({scenario,savedState:s}).exportState(),s);
});

test("Bridge statique : DNS absent ou erroné ne bloque pas HTTP numérique",()=>{
 for(const dns of [[],["192.0.2.53"]]){
  const f=fixture();
  const wan={mode:"static",address:"90.14.10.250",prefix:24,gateway:"90.14.10.1",dns:["8.8.8.8"]};
  ok(f.r.setBoxWanConfig(f.box.id,wan));ok(f.r.setBoxMode(f.box.id,"bridge"));
  ok(f.r.setAssetInterfaceIpv4(f.a.id,f.a.ports[0].id,{...wan,status:"connected",dns}));
  const h=createAssembly({scenario:{...f.scenario(),internetServices:[{id:"web",address:"80.10.246.50",kind:"http",available:true}]}});
  const q=h.query({type:"network.internet",sourceId:f.a.id,sourcePortId:f.a.ports[0].id,service:"http",targetAddress:"80.10.246.50"});
  assert.equal(q.success,true,JSON.stringify(q));
 }
});
