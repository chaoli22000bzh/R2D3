import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createEngine,restoreEngine} from "../src/r2d3-core.js";
import {createAssetRegistry,restoreAssetRegistry} from "../src/asset-profiles.js";
import {createRouter,configureRouterPort} from "../src/router-interfaces-v1.js";
import {createWifiAccessPoint,configureWifiAp} from "../src/wifi-ap-v1.js";
import {addSwitchVlan} from "../src/vlan-v1.js";
import {setSwitchAccessRule} from "../src/inter-vlan-access-policy-v1.js";
import {createAssembly} from "../src/assembly-v1.js";
const ok=r=>{assert.equal(r.success,true,JSON.stringify(r));return r;};
const fixture=()=>JSON.parse(readFileSync(new URL("../scenarios/atelier-dhcp-v1.json",import.meta.url),"utf8"));
const blank={mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]};
const ip=(address,prefix=24)=>({mode:"static",status:"connected",address,prefix,gateway:null,dns:[]});
test("V25 DHCP-01/02/03/06 : grande étendue sans options, exclusions, dernière plage, bail et reprise",()=>{
 const s=fixture(),server=s.objects.find(o=>o.id==="srv-dhcp"),printer=s.objects.find(o=>o.id==="printer-dhcp");
 server.config.ipv4.address="10.0.0.10";server.config.ipv4.prefix=8;
 printer.config.ipv4.address="10.0.0.50";printer.config.ipv4.prefix=8;
 delete server.config.dhcpPool;
 const pool={id:"large",start:"10.0.0.0",end:"10.255.255.255",prefix:8,leaseSeconds:60,
  exclusions:["10.0.0.1"],reservations:[{mac:"02-00-03-AA-BB-CC",address:"10.0.0.2"}]};
 server.config.dhcpPools=[pool];
 let e=createEngine(s),seq=0;
 const raw=(type,targetId,params={})=>e.dispatch({commandVersion:1,id:"audit-"+(++seq),type,targetId,params});
 const cmd=(type,targetId,params)=>{const a=raw(type,targetId,params);assert.equal(a.status,"applied",JSON.stringify(a));return a;};
 const read=()=>e.getSnapshot().objectsById["pc-dhcp"].config;
 const req=()=>cmd("dhcp.request","pc-dhcp");
 const time=seconds=>cmd("simulation.advanceTime","simulation-clock",{seconds});
 req();assert.equal(read().ipv4.address,"10.0.0.3");assert.equal(read().ipv4.prefix,8);
 assert.deepEqual(read().networkOptions,{gateway:null,dns:[]});
 assert.equal(e.query({type:"network.ping",sourceId:"pc-dhcp",targetId:"printer-dhcp"}).success,true);
 const initial=structuredClone(read()),before=e.exportState();
 assert.equal(raw("dhcp.addPool",server.id,{pool:{...pool,id:"overlap"}}).status,"rejected");assert.deepEqual(e.exportState(),before);
 cmd("dhcp.removePool",server.id,{poolId:pool.id});
 assert.deepEqual(e.query({type:"dhcp.pools",serverId:server.id}),{status:"ok",enabled:true,pools:[]});
 assert.equal(e.query({type:"dhcp.leases",serverId:server.id}).leases.length,1);
 req();assert.deepEqual(read(),initial);
 time(30);assert.deepEqual(read(),initial);
 const saved=e.exportState();assert.ok(JSON.stringify(saved).length<25000);
 e=restoreEngine(s,saved);assert.deepEqual(e.exportState(),saved);
 time(30);assert.equal(read().ipv4.lease,null);assert.match(read().ipv4.address,/^169\.254\./);
 assert.equal(e.query({type:"dhcp.leases",serverId:server.id}).leases.length,0);
 cmd("dhcp.addPool",server.id,{pool});req();assert.equal(read().ipv4.address,"10.0.0.3");
 assert.equal(read().ipv4.lease.start,60);
});
test("V25 DHCP-03/04 : autorités isolées puis concurrentes, aucune attribution arbitraire",()=>{
 const r=createAssetRegistry(),pcp=ok(r.createProfile("PC")).profile,sp=ok(r.createProfile("Serveur DHCP")).profile,wp=ok(r.createProfile("Switch simple")).profile;
 for(const p of [pcp,sp])ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 ok(r.setProfileNetworkCapability(sp.id,"dhcp-server",true));
 ok(r.addPortGroup(wp.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:3}));
 ok(r.setProfileNetworkCapability(wp.id,"ethernet-switching",true));
 const [a,b]=["A","B"].map(name=>ok(r.createAsset(pcp.id,{name:"PC-"+name})).asset);
 const [s,t]=["A","B"].map(name=>ok(r.createAsset(sp.id,{name:"DHCP-"+name})).asset);
 const [x,y]=["A","B"].map(name=>ok(r.createAsset(wp.id,{name:"SW-"+name})).asset);
 const port=a=>a.ports[0].id;
 const wire=(a,b)=>ok(r.connectNewCable(a,b,["rj45-male","rj45-male"])).cable;
 const pool={id:"common",start:"192.168.10.100",end:"192.168.10.110",prefix:24,leaseSeconds:60};
 for(const [i,srv] of [s,t].entries()){
  ok(r.setAssetInterfaceIpv4(srv.id,port(srv),ip("192.168.10."+(2+i))));
  ok(r.setAssetDhcpServerConfig(srv.id,{assetId:srv.id,enabled:true,pools:[pool]}));
 }
 for(const pc of [a,b])ok(r.setAssetInterfaceIpv4(pc.id,port(pc),blank));
 wire(port(a),x.ports[0].id);wire(port(s),x.ports[1].id);
 wire(port(b),y.ports[0].id);const moving=wire(port(t),y.ports[1].id);
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"v25-authority",scenarioVersion:"1",registry:r.exportState()};
 let h=createAssembly({scenario}),seq=0;
 const raw=(type,targetId,params)=>h.dispatch({commandVersion:1,id:"audit-"+(++seq),type,targetId,params});
 const cmd=(type,targetId,params)=>{const a=raw(type,targetId,params);assert.equal(a.status,"applied",JSON.stringify(a));return a.result;};
 const req=pc=>cmd("network.dhcp.request",pc.id,{portId:port(pc)});
 assert.equal(req(a).configuration.address,"192.168.10.100");assert.equal(req(b).configuration.address,"192.168.10.100");
 const key=a.id+"/interface/"+port(a),read=()=>h.exportState().modules.network.objectsById[key].config;
 const initial=structuredClone(read());
 cmd("cable.detach",moving.id,{end:1});cmd("cable.attach",moving.id,{end:1,portId:x.ports[2].id});
 const before=h.exportState(),ambiguous=raw("network.dhcp.request",a.id,{portId:port(a)});
 assert.equal(ambiguous.status,"rejected");assert.equal(ambiguous.code,"dhcp_path_not_evaluated");assert.deepEqual(h.exportState(),before);assert.deepEqual(read(),initial);
 cmd("network.dhcp.configure",t.id,{configuration:{assetId:t.id,enabled:false,pools:[pool]}});
 assert.equal(req(a).configuration.address,"192.168.10.100");
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);
});
test("V25 IPV4-05 : seules les nouvelles configurations classiques /1 à /30 sont admises",()=>{
 const r=createAssetRegistry(),rt=ok(createRouter(r)).asset,p=ok(r.createProfile("PC")).profile;
 ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 const pc=ok(r.createAsset(p.id,{name:"PC"})).asset,port=pc.ports[0].id;
 for(const prefix of [1,30]){
  ok(r.setAssetInterfaceIpv4(pc.id,port,ip("10.0.0.2",prefix)));
  ok(configureRouterPort(r,rt.id,rt.ports[1].id,{role:"lan",mode:"static",address:"10.0.0.1",prefix}));
 }
 const before=r.exportState();
 for(const prefix of [0,31,32]){
  assert.equal(r.setAssetInterfaceIpv4(pc.id,port,ip("10.0.0.2",prefix)).success,false);
  assert.equal(configureRouterPort(r,rt.id,rt.ports[1].id,{role:"lan",mode:"static",address:"10.0.0.1",prefix}).success,false);
  assert.deepEqual(r.exportState(),before);
 }
 assert.deepEqual(restoreAssetRegistry(before).exportState(),before);
 const e=createEngine(fixture()),saved=e.exportState();
 for(const prefix of [0,31,32])assert.equal(e.dispatch({commandVersion:1,id:"prefix-"+prefix,type:"network.setIPv4",targetId:"printer-dhcp",params:{mode:"static",address:"10.0.0.2",interfaceId:"eth0",prefix}}).status,"rejected");
 assert.deepEqual(e.exportState(),saved);
});
test("V25 LIM-01 : 17 SSID, 65 règles L3, 129 PAT, 129 ports routeur, restauration",()=>{
 const r=createAssetRegistry();
 const ap=ok(createWifiAccessPoint(r)).asset,base=ap.wifiConfig.ssids[0];
 const ssids=Array.from({length:17},(_,i)=>({...base,id:"ssid-"+(i+1),name:"PRO-"+(i+1)}));
 ok(configureWifiAp(r,ap.id,{ssids}));
 const rt=ok(createRouter(r,{name:"RTR-129",ports:129})).asset;
 assert.equal(rt.ports.length,129);assert.equal(new Set(rt.ports.map(p=>p.macAddress)).size,129);
 const box=ok(r.createBoxComposite("BOX-129")).asset;
 const rules=Array.from({length:129},(_,i)=>({id:"pat-"+(i+1),wanPortId:box.boxConfig.ports.wanPortId,protocol:"tcp",externalPort:10000+i,internalAddress:"192.168.1.20",internalPort:80,enabled:true}));
 ok(r.setBoxPatRules(box.id,rules));assert.equal(r.getAsset(box.id).boxConfig.patRules.length,129);
 const wifi=structuredClone(r.getAsset(box.id).boxConfig.wifi);
 wifi.ssids=ssids.map(({vlanNumber,...s})=>s);
 ok(r.setBoxWifiConfig(box.id,wifi));
 const p=ok(r.createProfile("Switch L3")).profile;
 ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:2}));
 for(const cap of ["ethernet-switching","vlan","inter-vlan-routing"])ok(r.setProfileNetworkCapability(p.id,cap,true));
 const sw=ok(r.createAsset(p.id,{name:"SW-65"})).asset;
 for(let n=2;n<=10;n++)ok(addSwitchVlan(r,sw.id,n,"VLAN"+n));
 let count=0;
 for(let a=1;a<=10;a++)for(let b=1;b<=10;b++)if(a!==b&&count<65)ok(setSwitchAccessRule(r,sw.id,{id:"rule-"+(++count),sourceVlan:a,targetVlan:b,enabled:true}));
 assert.equal(r.getAsset(sw.id).routingConfig.accessRules.length,65);
 const saved=r.exportState();assert.deepEqual(restoreAssetRegistry(saved).exportState(),saved);
 assert.equal(r.setBoxPatRules(box.id,[...rules,{...rules[0],id:"pat-130"}]).success,false);
 assert.equal(configureWifiAp(r,ap.id,{ssids:[...ssids,ssids[0]]}).success,false);
 assert.equal(setSwitchAccessRule(r,sw.id,{id:"invalid",sourceVlan:4095,targetVlan:1,enabled:true}).success,false);
 assert.deepEqual(r.exportState(),saved);
});
test("V25 DHCP-01/02 : box sans passerelle ni DNS, suppression du dernier pool avec bail actif",()=>{
 const r=createAssetRegistry(),box=ok(r.createBoxComposite("BOX-DHCP")).asset,p=ok(r.createProfile("PC")).profile;
 ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 const pc=ok(r.createAsset(p.id,{name:"PC"})).asset,port=pc.ports[0].id;
 ok(r.setAssetInterfaceIpv4(pc.id,port,blank));ok(r.connectNewCable(port,box.boxConfig.ports.lanPortIds[0],["rj45-male","rj45-male"]));
 const lan={...box.boxConfig.lan,pools:[{...box.boxConfig.lan.pools[0],gateway:null,dns:[],leaseSeconds:60}]};
 ok(r.setBoxLanConfig(box.id,lan));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"v25-box-empty",scenarioVersion:"1",registry:r.exportState()};
 let h=createAssembly({scenario}),seq=0;
 const cmd=(type,targetId,params)=>{const a=h.dispatch({commandVersion:1,id:"box-audit-"+(++seq),type,targetId,params});assert.equal(a.status,"applied",JSON.stringify(a));return a.result;};
 const req=()=>cmd("network.dhcp.request",pc.id,{portId:port});
 const first=req();assert.equal(first.configuration.gateway,null);assert.deepEqual(first.configuration.dns,[]);
 const key=pc.id+"/interface/"+port,read=()=>h.exportState().modules.network.objectsById[key].config;
 const initial=structuredClone(read());
 cmd("network.admin.configure",box.id,{operation:"setBoxLanConfig",args:[{...lan,pools:[]}]});
 assert.deepEqual(read(),initial);assert.equal(req().dhcpStatus,"lease-retained");
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);
 cmd("simulation.advanceTime","simulation-clock",{seconds:60});assert.equal(read().ipv4.lease,null);assert.match(read().ipv4.address,/^169\.254\./);
 cmd("network.admin.configure",box.id,{operation:"setBoxLanConfig",args:[lan]});
 assert.equal(req().dhcpStatus,"lease");assert.equal(read().networkOptions.gateway,null);
});

test("V25 DHCP-04 : Core autonome refuse deux autorités sans modifier un bail valide",()=>{
 const s=fixture(),first=s.objects.find(o=>o.id==="srv-dhcp"),sw=s.objects.find(o=>o.id==="sw-dhcp");
 const second=structuredClone(first);second.id="srv-second";second.name="Deuxième DHCP";second.config.ipv4.address="192.168.10.3";
 second.config.macAddress="02-00-03-AA-BB-DD";second.config.dhcpEnabled=false;
 sw.ports.push({id:"3",type:"rj45"});s.objects.push(second);
 s.links.push({id:"second-dhcp",kind:"ethernet-cable",connected:true,endpoints:[{objectId:second.id,portId:"eth0"},{objectId:sw.id,portId:"3"}]});
 const e=createEngine(s);let seq=0;
 const cmd=(type,targetId,params={})=>e.dispatch({commandVersion:1,id:"core-audit-"+(++seq),type,targetId,params});
 assert.equal(cmd("dhcp.request","pc-dhcp").status,"applied");
 const initial=e.getSnapshot().objectsById["pc-dhcp"].config;
 assert.equal(cmd("dhcp.setServerEnabled",second.id,{enabled:true}).status,"applied");
 const before=e.exportState();
 assert.equal(cmd("dhcp.request","pc-dhcp").code,"dhcp_authority_ambiguous");
 assert.deepEqual(e.exportState(),before);
 assert.equal(cmd("dhcp.setServerEnabled",second.id,{enabled:false}).status,"applied");
 assert.equal(cmd("dhcp.request","pc-dhcp").status,"applied");
 assert.deepEqual(e.getSnapshot().objectsById["pc-dhcp"].config,initial);
});

import {configureRouterDhcp} from "../src/router-dhcp-service-v1.js";
import {configureSwitchDhcp} from "../src/switch-dhcp-service-v1.js";
import {setSwitchVlanInterface} from "../src/inter-vlan-routing-v1.js";

test("AUD-022 : deux clients reprennent un bail à expiration, puis autorités concurrentes",()=>{
 const r=createAssetRegistry(),pcp=ok(r.createProfile("PC")).profile,sp=ok(r.createProfile("DHCP")).profile,wp=ok(r.createProfile("Switch simple")).profile;
 for(const p of [pcp,sp])ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 ok(r.setProfileNetworkCapability(sp.id,"dhcp-server",true));
 ok(r.addPortGroup(wp.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:5}));
 ok(r.setProfileNetworkCapability(wp.id,"ethernet-switching",true));
 const clients=[0,1].map(i=>ok(r.createAsset(pcp.id,{name:"PC"+i})).asset);
 const servers=[0,1,2].map(i=>ok(r.createAsset(sp.id,{name:"DHCP"+i})).asset);
 const sw=ok(r.createAsset(wp.id,{name:"SW"})).asset,port=a=>a.ports[0].id;
 for(const [i,a] of [...clients,...servers].entries())ok(r.connectNewCable(port(a),sw.ports[i].id,["rj45-male","rj45-male"]));
 const pools=[100,150,200].map(n=>({id:"lan",start:"192.168.10."+n,end:"192.168.10."+(n+10),prefix:24,leaseSeconds:60}));
 const config=(i,enabled)=>({assetId:servers[i].id,enabled,pools:[pools[i]]});
 for(const [i,s] of servers.entries()){
  ok(r.setAssetInterfaceIpv4(s.id,port(s),ip("192.168.10."+(2+i))));
  ok(r.setAssetDhcpServerConfig(s.id,config(i,i===0)));
 }
 for(const pc of clients)ok(r.setAssetInterfaceIpv4(pc.id,port(pc),blank));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"audit-expiry",scenarioVersion:"1",registry:r.exportState()};
 let h=createAssembly({scenario}),seq=0;
 const cmd=(type,targetId,params)=>{const a=h.dispatch({commandVersion:1,id:"expiry-"+(++seq),type,targetId,params});assert.equal(a.status,"applied",JSON.stringify(a));return a.result;};
 const req=pc=>cmd("network.dhcp.request",pc.id,{portId:port(pc)});
 const enable=(i,enabled)=>cmd("network.dhcp.configure",servers[i].id,{configuration:config(i,enabled)});
 const time=seconds=>cmd("simulation.advanceTime","simulation-clock",{seconds});
 const read=pc=>h.exportState().modules.network.objectsById[pc.id+"/interface/"+port(pc)].config.ipv4;
 const runtime=pc=>h.exportState().modules.network.runtime[pc.id+"/interface/"+port(pc)];
 assert.deepEqual(clients.map(pc=>req(pc).configuration.address),["192.168.10.100","192.168.10.101"]);
 const initial=clients.map(read);
 enable(0,false);enable(1,true);time(59);
 assert.deepEqual(clients.map(read),initial);
 for(const pc of clients)assert.equal(runtime(pc).dhcpLeasePhase,"t2-failed");
 const before=h.exportState();h=createAssembly({scenario,savedState:before});assert.deepEqual(h.exportState(),before);
 time(1);
 assert.deepEqual(clients.map(pc=>read(pc).address),["192.168.10.150","192.168.10.151"]);
 for(const pc of clients){
  assert.equal(read(pc).lease.start,60);assert.equal(read(pc).lease.expires,120);
  assert.equal(read(pc).lease.serverId,servers[1].id+"/dhcp-service");
  assert.equal(runtime(pc).dhcpLeasePhase,"reacquired-expiry");
 }
 const resumed=h.exportState();h=createAssembly({scenario,savedState:resumed});assert.deepEqual(h.exportState(),resumed);
 time(30);for(const pc of clients)assert.equal(read(pc).lease.start,90);
 h=createAssembly({scenario,savedState:before});enable(2,true);time(1);
 for(const pc of clients){
  assert.equal(read(pc).lease,null);assert.match(read(pc).address,/^169\.254\./);
  assert.match(runtime(pc).error,/indéterminée/);
 }
 assert.equal(new Set(clients.map(pc=>read(pc).address)).size,2);
 enable(2,false);
 assert.deepEqual(clients.map(pc=>req(pc).configuration.address),["192.168.10.150","192.168.10.151"]);
});

test("AUD-022 : Core autonome, serveur de remplacement à expiration",()=>{
 const s=fixture(),first=s.objects.find(o=>o.id==="srv-dhcp"),sw=s.objects.find(o=>o.id==="sw-dhcp");
 first.config.dhcpPool.leaseSeconds=60;
 const second=structuredClone(first);second.id="srv-second";second.name="DHCP secours";
 second.config.ipv4.address="192.168.10.3";second.config.macAddress="02-00-03-AA-BB-DD";second.config.dhcpEnabled=false;
 sw.ports.push({id:"3",type:"rj45"});s.objects.push(second);
 s.links.push({id:"second-dhcp",kind:"ethernet-cable",connected:true,endpoints:[{objectId:second.id,portId:"eth0"},{objectId:sw.id,portId:"3"}]});
 const e=createEngine(s);let seq=0;
 const cmd=(type,targetId,params={})=>assert.equal(e.dispatch({commandVersion:1,id:"expiry-core-"+(++seq),type,targetId,params}).status,"applied");
 cmd("dhcp.request","pc-dhcp");
 cmd("dhcp.setServerEnabled",first.id,{enabled:false});cmd("dhcp.setServerEnabled",second.id,{enabled:true});
 cmd("simulation.advanceTime","simulation-clock",{seconds:61});
 const lease=e.getSnapshot().objectsById["pc-dhcp"].config.ipv4.lease;
 assert.equal(lease.serverId,second.id);assert.equal(lease.start,60);assert.equal(lease.expires,120);
 assert.equal(e.getSnapshot().runtime["pc-dhcp"].dhcpLeasePhase,"reacquired-expiry");
});

for(const kind of ["router","switch"])test("AUD-022 : exclusion de plus de huit millions d'IPv4 sur "+kind+", sans expansion",()=>{
 const r=createAssetRegistry(),p=ok(r.createProfile("PC")).profile;
 ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 const pc=ok(r.createAsset(p.id,{name:"PC"})).asset,port=pc.ports[0].id;
 ok(r.setAssetInterfaceIpv4(pc.id,port,blank));
 let device,lan;
 if(kind==="router"){
  device=ok(createRouter(r)).asset;lan=device.ports[1].id;
  ok(configureRouterPort(r,device.id,lan,{role:"lan",mode:"static",address:"10.0.0.1",prefix:8}));
 }else{
  const sp=ok(r.createProfile("L3")).profile;
  ok(r.addPortGroup(sp.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:2}));
  for(const cap of ["ethernet-switching","vlan","inter-vlan-routing","dhcp-server"])ok(r.setProfileNetworkCapability(sp.id,cap,true));
  device=ok(r.createAsset(sp.id,{name:"L3"})).asset;lan=device.ports[0].id;
  ok(setSwitchVlanInterface(r,device.id,1,"10.0.0.1",8,true));
 }
 const configure=kind==="router"?configureRouterDhcp:configureSwitchDhcp;
 const range="10.0.0.2-10.127.255.255";
 const pool={id:"large",start:"10.0.0.2",end:"10.255.255.254",prefix:8,leaseSeconds:60,exclusions:[range],...(kind==="router"?{portId:lan}:{vlanNumber:1})};
 ok(configure(r,device.id,{enabled:true,pools:[pool]}));
 assert.deepEqual(r.getAsset(device.id).dhcpServerConfig.pools[0].exclusions,[range]);
 const before=r.exportState();
 for(const invalid of [{...pool,exclusions:[range,"10.0.0.3"]},{...pool,exclusions:["9.0.0.1-10.0.0.2"]},{...pool,reservations:[{mac:"02-00-03-AA-BB-CC",address:"10.0.0.3"}]}]){
  assert.equal(configure(r,device.id,{enabled:true,pools:[invalid]}).success,false);
  assert.deepEqual(r.exportState(),before);
 }
 assert.deepEqual(restoreAssetRegistry(before).exportState(),before);
 ok(r.connectNewCable(port,lan,["rj45-male","rj45-male"]));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"audit-exclusions-"+kind,scenarioVersion:"1",registry:r.exportState()};
 let h=createAssembly({scenario}),seq=0;
 const cmd=(type,targetId,params)=>{const a=h.dispatch({commandVersion:1,id:"exclusions-"+(++seq),type,targetId,params});assert.equal(a.status,"applied",JSON.stringify(a));return a.result;};
 const req=()=>cmd("network.dhcp.request",pc.id,{portId:port});
 const read=()=>h.exportState().modules.network.objectsById[pc.id+"/interface/"+port].config.ipv4;
 assert.equal(req().configuration.address,"10.128.0.0");
 cmd("network.dhcp.configure",device.id,{configuration:{assetId:device.id,enabled:true,pools:[{...pool,exclusions:[range,"10.128.0.0"]}]}});
 cmd("simulation.advanceTime","simulation-clock",{seconds:59});
 assert.equal(read().address,"10.128.0.0");
 cmd("simulation.advanceTime","simulation-clock",{seconds:1});
 assert.equal(read().address,"10.128.0.1");assert.equal(read().lease.start,60);
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);
});
