import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {validDnsConfig} from "../src/r2d3-core.js";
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
