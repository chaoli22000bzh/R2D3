import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {validDnsConfig} from "../src/r2d3-core.js";
import {addSwitchVlan,setSwitchAccessPort,setSwitchTrunkPort} from "../src/vlan-v1.js";
import {setSwitchInterVlanRouting,setSwitchVlanInterface} from "../src/inter-vlan-routing-v1.js";
import {setSwitchAccessRule} from "../src/inter-vlan-access-policy-v1.js";
const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
test("A2.3.4b : projection DNS unique, indépendante des cartes",()=>{
 const r=createAssetRegistry(),p=r.createProfile("Serveur").profile;
 ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:2}));
 ok(r.setProfileNetworkCapability(p.id,"dns-server",true));
 const a=r.createAsset(p.id,{name:"SRV-DNS"}).asset;
 const zones=[{domain:"atelier.test",records:[{name:"atelier.test",type:"A",value:"192.168.10.10"}]},
 {domain:"autre.test",records:[{name:"autre.test",type:"A",value:"192.168.20.10"}]}];
 ok(r.setAssetDnsServerConfig(a.id,{assetId:a.id,enabled:true,zones}));
 for(const [i,port] of a.ports.entries())ok(r.setAssetInterfaceIpv4(a.id,port.id,{mode:"static",status:"disconnected",address:"192.168."+(10+i*10)+".2",prefix:24,gateway:null,dns:[]}));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a234b",scenarioVersion:"1",registry:r.exportState()};
 const h=createAssembly({scenario});
 const projected=h.query({type:"network.projection"}).scenario;
 const objects=projected.objects.filter(o=>o.assetId===a.id);
 assert.equal(objects.length,3);
 const service=objects.find(o=>o.id===a.id+"/dns-service");
 assert.deepEqual(service.config,{dnsZones:zones,dnsEnabled:true});
 assert.deepEqual(service.ports,[]);
 assert.equal(objects.filter(o=>o.config.dnsZones!==undefined).length,1);
 assert.equal(projected.links.some(l=>l.endpoints.some(e=>e.objectId===service.id)),false);
 const saved=h.exportState();assert.deepEqual(createAssembly({scenario,savedState:saved}).exportState(),saved);
 assert.equal(validDnsConfig({dnsEnabled:true,dnsZones:zones}),true);
 assert.equal(validDnsConfig({dnsEnabled:true,dnsZone:zones[0]}),true);
 assert.equal(validDnsConfig({dnsEnabled:true,dnsZones:zones,dnsZone:zones[0]}),false);
 assert.equal(validDnsConfig({dnsEnabled:true,dnsZones:[zones[0],{...zones[0],domain:"ATELIER.TEST"}]}),false);
});

test("A2.3.4c : résolution directe sur serveur multicarte, zones et coupure",()=>{
 const r=createAssetRegistry(),p=r.createProfile("Serveur").profile,pc=r.createProfile("PC").profile;
 ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:2}));
 ok(r.addPortGroup(pc.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 ok(r.setProfileNetworkCapability(p.id,"dns-server",true));
 const a=r.createAsset(p.id,{name:"SRV-DNS"}).asset,b=r.createAsset(pc.id,{name:"PC"}).asset;
 const zones=[{domain:"atelier.test",records:[{name:"atelier.test",type:"A",value:"192.168.10.10"},{name:"www.atelier.test",type:"CNAME",value:"atelier.test"}]},
 {domain:"autre.test",records:[{name:"autre.test",type:"A",value:"192.168.20.10"}]}];
 ok(r.setAssetDnsServerConfig(a.id,{assetId:a.id,enabled:true,zones}));
 const config=(address,dns=[])=>({mode:"static",status:"connected",address,prefix:24,gateway:null,dns});
 ok(r.setAssetInterfaceIpv4(a.id,a.ports[0].id,config("192.168.10.2")));
 ok(r.setAssetInterfaceIpv4(a.id,a.ports[1].id,config("192.168.20.2")));
 ok(r.setAssetInterfaceIpv4(b.id,b.ports[0].id,config("192.168.10.3",["192.168.10.2"])));
 const cable=r.createCable().cable;
 ok(r.connectCableEnd(cable.id,0,a.ports[0].id));ok(r.connectCableEnd(cable.id,1,b.ports[0].id));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a234c",scenarioVersion:"1",registry:r.exportState()};
 const h=createAssembly({scenario});
 const lookup=(name,serverAddress)=>h.query({type:"network.dns.resolve",targetId:b.id,portId:b.ports[0].id,name,serverAddress});
 assert.equal(lookup("www.atelier.test").address,"192.168.10.10");
 assert.equal(lookup("autre.test").address,"192.168.20.10");
 assert.equal(lookup("autre.test").serverId,a.id+"/dns-service");
 assert.equal(lookup("autre.test","192.168.20.2").status,"unavailable");
 assert.equal(lookup("absent.atelier.test").found,false);
 assert.equal(h.dispatch({commandVersion:1,id:"cut",type:"cable.detach",targetId:cable.id,params:{end:1}}).status,"applied");
 assert.equal(lookup("autre.test").status,"unavailable");
});

test("A2.3.4d : cache positif et négatif, coupure, restauration, TTL et purge",()=>{
 const r=createAssetRegistry(),p=r.createProfile("Serveur").profile,pc=r.createProfile("PC").profile;
 ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:2}));
 ok(r.addPortGroup(pc.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 ok(r.setProfileNetworkCapability(p.id,"dns-server",true));
 const a=r.createAsset(p.id,{name:"SRV-DNS"}).asset,b=r.createAsset(pc.id,{name:"PC"}).asset;
 const zones=[{domain:"atelier.test",records:[{name:"atelier.test",type:"A",value:"192.168.10.10"},{name:"www.atelier.test",type:"CNAME",value:"atelier.test"}]},
 {domain:"autre.test",records:[{name:"autre.test",type:"A",value:"192.168.20.10"}]}];
 ok(r.setAssetDnsServerConfig(a.id,{assetId:a.id,enabled:true,zones}));
 const config=(address,dns=[])=>({mode:"static",status:"connected",address,prefix:24,gateway:null,dns});
 ok(r.setAssetInterfaceIpv4(a.id,a.ports[0].id,config("192.168.10.2")));
 ok(r.setAssetInterfaceIpv4(a.id,a.ports[1].id,config("192.168.20.2")));
 ok(r.setAssetInterfaceIpv4(b.id,b.ports[0].id,config("192.168.10.3",["192.168.10.2"])));
 const cable=r.createCable().cable;
 ok(r.connectCableEnd(cable.id,0,a.ports[0].id));ok(r.connectCableEnd(cable.id,1,b.ports[0].id));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a234c",scenarioVersion:"1",registry:r.exportState()};

 let h=createAssembly({scenario});
 const cmd=(id,type,params={},targetId=b.id)=>{const res=h.dispatch({commandVersion:1,id,type,targetId,params});assert.equal(res.status,"applied",JSON.stringify(res));return res.result;};
 const resolve=(id,name)=>cmd(id,"network.dns.clientResolve",{portId:b.ports[0].id,name}).dnsResult;
 const cache=()=>h.query({type:"network.dns.cache",targetId:b.id,portId:b.ports[0].id}).entries;
 assert.equal(resolve("r1","autre.test").fromCache,false);
 assert.equal(resolve("r2","absent.atelier.test").found,false);
 assert.equal(cache().length,2);
 cmd("cut","cable.detach",{end:1},cable.id);
 assert.equal(resolve("r3","autre.test").fromCache,true);
 assert.equal(resolve("r4","absent.atelier.test").fromCache,true);
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);
 cmd("tick","simulation.advanceTime",{seconds:61},"simulation-clock");
 assert.equal(resolve("r5","absent.atelier.test").status,"unavailable");
 assert.equal(resolve("r6","autre.test").fromCache,true);
 cmd("tick2","simulation.advanceTime",{seconds:240},"simulation-clock");
 assert.equal(cache().length,0);
 assert.equal(resolve("r7","autre.test").status,"unavailable");
 cmd("reconnect","cable.attach",{end:1,portId:b.ports[0].id},cable.id);
 assert.equal(resolve("r8","autre.test").found,true);
 cmd("flush","network.dns.flushCache",{portId:b.ports[0].id});assert.equal(cache().length,0);
 assert.equal(resolve("r9","autre.test").fromCache,false);
});

test("A2.3.4e : six types, modification des zones, cache préservé et rejet atomique",()=>{
 const r=createAssetRegistry(),p=r.createProfile("Serveur").profile,pc=r.createProfile("PC").profile;
 ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:2}));
 ok(r.addPortGroup(pc.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 ok(r.setProfileNetworkCapability(p.id,"dns-server",true));
 const a=r.createAsset(p.id,{name:"SRV-DNS"}).asset,b=r.createAsset(pc.id,{name:"PC"}).asset;
 const zones=[{domain:"atelier.test",records:[{name:"atelier.test",type:"A",value:"192.168.10.10"},{name:"www.atelier.test",type:"CNAME",value:"atelier.test"}]},
 {domain:"autre.test",records:[{name:"autre.test",type:"A",value:"192.168.20.10"}]}];
 ok(r.setAssetDnsServerConfig(a.id,{assetId:a.id,enabled:true,zones}));
 const config=(address,dns=[])=>({mode:"static",status:"connected",address,prefix:24,gateway:null,dns});
 ok(r.setAssetInterfaceIpv4(a.id,a.ports[0].id,config("192.168.10.2")));
 ok(r.setAssetInterfaceIpv4(a.id,a.ports[1].id,config("192.168.20.2")));
 ok(r.setAssetInterfaceIpv4(b.id,b.ports[0].id,config("192.168.10.3",["192.168.10.2"])));
 const cable=r.createCable().cable;
 ok(r.connectCableEnd(cable.id,0,a.ports[0].id));ok(r.connectCableEnd(cable.id,1,b.ports[0].id));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a234c",scenarioVersion:"1",registry:r.exportState()};

 const h=createAssembly({scenario});
 const cmd=(id,type,targetId,params)=>h.dispatch({commandVersion:1,id,type,targetId,params});
 const configure=(id,configuration)=>cmd(id,"network.dns.configure",a.id,{configuration});
 const resolve=(name,recordType)=>h.query({type:"network.dns.resolve",targetId:b.id,portId:b.ports[0].id,name,recordType});
 const extended=structuredClone(zones);
 extended[0].records.push(
 {name:"atelier.test",type:"AAAA",value:"2001:db8::10"},
 {name:"atelier.test",type:"MX",value:"mail.atelier.test",priority:10},
 {name:"atelier.test",type:"TXT",value:"v=spf1 mx -all"},
 {name:"10.10.168.192.in-addr.arpa",type:"PTR",value:"atelier.test"});
 const configuration={assetId:a.id,enabled:true,zones:extended};
 assert.equal(configure("configure",configuration).status,"applied");
 for(const [name,type,value] of [
 ["atelier.test","A","192.168.10.10"],
 ["atelier.test","AAAA","2001:db8::10"],
 ["www.atelier.test","CNAME","atelier.test"],
 ["atelier.test","MX","mail.atelier.test"],
 ["atelier.test","TXT","v=spf1 mx -all"],
 ["192.168.10.10","PTR","atelier.test"]]){
  const res=resolve(name,type);assert.equal(res.found,true,JSON.stringify(res));assert.equal(res.records[0].value,value);
 }
 const alias=cmd("alias","network.dns.clientResolve",b.id,{portId:b.ports[0].id,name:"www.atelier.test",recordType:"CNAME"});
 assert.equal(alias.status,"applied");assert.equal(alias.result.dnsResult.records[0].value,"atelier.test");
 const aliasSaved=h.exportState();assert.deepEqual(createAssembly({scenario,savedState:aliasSaved}).exportState(),aliasSaved);
 const cached=cmd("cache","network.dns.clientResolve",b.id,{portId:b.ports[0].id,name:"atelier.test"});
 assert.equal(cached.result.dnsResult.address,"192.168.10.10");
 const updated=structuredClone(configuration);
 updated.zones[0].records[0].value="192.168.10.20";
 updated.zones[0].records=updated.zones[0].records.filter(r=>r.type!=="TXT");
 assert.equal(configure("change",updated).status,"applied");
 assert.equal(resolve("atelier.test","A").address,"192.168.10.20");
 assert.equal(resolve("atelier.test","TXT").found,false);
 const still=cmd("cached","network.dns.clientResolve",b.id,{portId:b.ports[0].id,name:"atelier.test"});
 assert.equal(still.result.dnsResult.address,"192.168.10.10");assert.equal(still.result.dnsResult.fromCache,true);
 const before=h.exportState(),invalid=structuredClone(updated);invalid.zones[0].records[0].value="not-an-ip";
 assert.equal(configure("invalid",invalid).status,"rejected");assert.deepEqual(h.exportState(),before);
 assert.equal(configure("disable",{...updated,enabled:false}).status,"applied");
 assert.equal(resolve("atelier.test","A").status,"unavailable");
 const saved=h.exportState();assert.deepEqual(createAssembly({scenario,savedState:saved}).exportState(),saved);
});

test("A2.4.4a : DNS via Trunk et SVI, filtrage, cache et restauration",()=>{
 const r=createAssetRegistry();
 const profile=(name,count,caps=[])=>{const p=r.createProfile(name).profile;ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count}));for(const c of caps)ok(r.setProfileNetworkCapability(p.id,c,true));return p;};
 const pc=r.createAsset(profile("PC",2).id,{name:"PC01"}).asset;
 const dns=r.createAsset(profile("DNS",2,["dns-server"]).id,{name:"SRV-DNS"}).asset;
 const l2=r.createAsset(profile("L2",4,["ethernet-switching","vlan"]).id,{name:"SW-L2"}).asset;
 const l3=r.createAsset(profile("L3",4,["ethernet-switching","vlan","inter-vlan-routing"]).id,{name:"SW-L3"}).asset;
 const wire=(a,b)=>{const c=r.createCable().cable;ok(r.connectCableEnd(c.id,0,a.id));ok(r.connectCableEnd(c.id,1,b.id));return c;};
 for(const a of [l2,l3]){for(const n of [10,20])ok(addSwitchVlan(r,a.id,n,"VLAN"+n));ok(setSwitchTrunkPort(r,a.id,a.ports[2].id,[10,20]));}
 ok(setSwitchAccessPort(r,l2.id,l2.ports[0].id,10));ok(setSwitchAccessPort(r,l3.id,l3.ports[0].id,20));
 wire(pc.ports[0],l2.ports[0]);wire(dns.ports[0],l3.ports[0]);const trunk=wire(l2.ports[2],l3.ports[2]);
 const ip=(a,address,gateway,dns=[])=>ok(r.setAssetInterfaceIpv4(a.id,a.ports[0].id,{mode:"static",status:"connected",address,prefix:24,gateway,dns}));
 ip(pc,"192.168.10.10","192.168.10.1",["192.168.20.2"]);ip(dns,"192.168.20.2","192.168.20.1");
 ok(r.setAssetDnsServerConfig(dns.id,{assetId:dns.id,enabled:true,zones:[{domain:"atelier.test",records:[{name:"www.atelier.test",type:"A",value:"192.168.20.10",ttl:120}]}]}));
 ok(setSwitchVlanInterface(r,l3.id,10,"192.168.10.1",24));ok(setSwitchVlanInterface(r,l3.id,20,"192.168.20.1",24));ok(setSwitchInterVlanRouting(r,l3.id,true));
 const scenario=()=>({format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a244a",scenarioVersion:"1",registry:r.exportState()});
 const lookup=h=>h.query({type:"network.dns.resolve",targetId:pc.id,portId:pc.ports[0].id,name:"www.atelier.test"});
 let s=scenario(),h=createAssembly({scenario:s});
 assert.equal(lookup(h).address,"192.168.20.10");
 const cmd=(id,type,targetId,params)=>{const res=h.dispatch({commandVersion:1,id,type,targetId,params});assert.equal(res.status,"applied",JSON.stringify(res));return res.result;};
 const cacheResolve=id=>cmd(id,"network.dns.clientResolve",pc.id,{portId:pc.ports[0].id,name:"www.atelier.test"}).dnsResult;
 assert.equal(cacheResolve("r1").found,true);
 cmd("cut","cable.detach",trunk.id,{end:1});assert.equal(lookup(h).status,"unavailable");assert.equal(cacheResolve("r2").fromCache,true);
 const saved=h.exportState();h=createAssembly({scenario:s,savedState:saved});assert.deepEqual(h.exportState(),saved);
 cmd("tick","simulation.advanceTime","simulation-clock",{seconds:121});assert.equal(cacheResolve("r3").status,"unavailable");
 cmd("reconnect","cable.attach",trunk.id,{end:1,portId:l3.ports[2].id});assert.equal(lookup(h).found,true);
 ok(setSwitchAccessRule(r,l3.id,{id:"deny10",sourceVlan:10,targetVlan:20,enabled:true}));h=createAssembly({scenario:scenario()});assert.equal(lookup(h).status,"unavailable");
 ok(setSwitchAccessRule(r,l3.id,{id:"deny10",sourceVlan:10,targetVlan:20,enabled:false}));ok(setSwitchInterVlanRouting(r,l3.id,false));h=createAssembly({scenario:scenario()});assert.equal(lookup(h).status,"unavailable");
});
test("A2.4.4a : DNS local via switch simple sans passerelle",()=>{
 const r=createAssetRegistry(),p=r.createProfile("Serveur").profile,pc=r.createProfile("PC").profile,sp=r.createProfile("Switch").profile;
 for(const [x,count] of [[p,1],[pc,1],[sp,3]])ok(r.addPortGroup(x.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count}));
 ok(r.setProfileNetworkCapability(p.id,"dns-server",true));ok(r.setProfileNetworkCapability(sp.id,"ethernet-switching",true));
 const a=r.createAsset(p.id,{name:"DNS"}).asset,b=r.createAsset(pc.id,{name:"PC"}).asset,sw=r.createAsset(sp.id,{name:"SW"}).asset;
 for(const [x,address,dns] of [[a,"192.168.10.2",[]],[b,"192.168.10.3",["192.168.10.2"]]])ok(r.setAssetInterfaceIpv4(x.id,x.ports[0].id,{mode:"static",status:"connected",address,prefix:24,gateway:null,dns}));
 ok(r.setAssetDnsServerConfig(a.id,{assetId:a.id,enabled:true,zones:[{domain:"atelier.test",records:[{name:"atelier.test",type:"A",value:"192.168.10.10"}]}]}));
 for(const [i,x] of [a,b].entries()){const c=r.createCable().cable;ok(r.connectCableEnd(c.id,0,x.ports[0].id));ok(r.connectCableEnd(c.id,1,sw.ports[i].id));}
 const h=createAssembly({scenario:{format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a244a-local",scenarioVersion:"1",registry:r.exportState()}});
 const before=h.exportState();assert.equal(h.query({type:"network.dns.resolve",targetId:b.id,portId:b.ports[0].id,name:"atelier.test"}).address,"192.168.10.10");assert.deepEqual(h.exportState(),before);
});
