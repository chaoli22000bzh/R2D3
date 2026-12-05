import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
function fixture(){
 const r=createAssetRegistry(),p=r.createProfile("Poste").profile;
 for(const [type,prefix,count] of [["ethernet-rj45","LAN",2],["wifi","WIFI",1]])assert.equal(r.addPortGroup(p.id,{type,prefix,start:1,count,digits:1}).success,true);
 const a=r.createAsset(p.id,{name:"PC01"}).asset,b=r.createAsset(p.id,{name:"PC02"}).asset;
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a22-projection",scenarioVersion:"1.0.0",registry:r.exportState()};
 return {h:createAssembly({scenario}),a,b,p};
}
const cmd=(h,i,type,targetId,params)=>h.dispatch({commandVersion:1,id:String(i),type,targetId,params});
const read=h=>h.query({type:"network.projection"});
test("A2.2.2 - identités stables, topologie dynamique, pas de pont implicite",()=>{
 const {h,a,b,p}=fixture(),first=read(h);
 assert.equal(first.scenario.objects.length,6);
 assert.equal(first.scenario.links.length,0);
 assert.equal(first.coverage.ipReachability,false);
 const [x,y]=a.ports,[z]=b.ports;
 assert.equal(cmd(h,1,"cable.connect","registry",{fromPortId:x.id,toPortId:z.id}).status,"applied");
 const second=read(h);
 assert.equal(second.scenario.links.length,1);
 assert.equal(second.scenario.links[0].endpoints[0].objectId,a.id+"/interface/"+x.id);
 assert.notEqual(a.id+"/interface/"+x.id,a.id+"/interface/"+y.id);
 assert.equal(cmd(h,2,"asset.create","registry",{profileId:p.id,info:{name:"PC03"}}).status,"applied");
 const third=read(h);
 assert.equal(third.scenario.objects.length,9);
 assert.deepEqual(third.scenario.objects.slice(0,6),second.scenario.objects);
 assert.equal(cmd(h,3,"cable.detach",second.scenario.links[0].id,{end:1}).status,"applied");
 assert.equal(read(h).scenario.links.length,0);
 assert.equal(cmd(h,4,"asset.remove",b.id,{}).status,"applied");
 assert.equal(read(h).scenario.objects.length,6);
});
test("A2.2.2 - configuration statique par port, DHCP sans bail, radio non évaluée",()=>{
 const {h,a}=fixture(),eth=a.ports[0],wifi=a.ports.find(p=>p.type==="wifi");
 assert.equal(cmd(h,1,"network.ipv4.set",a.id,{portId:eth.id,configuration:{mode:"static",status:"disconnected",address:"192.168.10.10",prefix:24,gateway:null,dns:[]}}).status,"applied");
 assert.equal(cmd(h,2,"network.ipv4.set",a.id,{portId:wifi.id,configuration:{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}}).status,"applied");
 const p=read(h);
 assert.equal(p.scenario.objects.find(o=>o.id===a.id+"/interface/"+eth.id).config.ipv4.address,"192.168.10.10");
 assert.equal(p.scenario.objects.find(o=>o.id===a.id+"/interface/"+wifi.id).config.ipv4.lease,null);
 assert.equal(p.mapping.find(o=>o.portId===wifi.id).radioAssociation,"not_evaluated");
 assert.equal(p.scenario.links.length,0);
});

test("MAC.3 : projection des MAC persistées et stabilité des identités",()=>{
 const {h,a,b}=fixture(),p=read(h);
 for(const asset of [a,b])for(const port of asset.ports){
  assert.ok(port.macAddress);
  assert.equal(p.scenario.objects.find(o=>o.id===asset.id+"/interface/"+port.id).config.macAddress,port.macAddress);
 }
});
