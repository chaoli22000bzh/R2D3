import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
function fixture(){
 const r=createAssetRegistry(),p=r.createProfile("Poste").profile;
 assert.equal(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1,digits:1}).success,true);
 const a=r.createAsset(p.id,{name:"PC01"}).asset;
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a224",scenarioVersion:"1.0.0",registry:r.exportState()};
 return {scenario,a,p,h:createAssembly({scenario})};
}
const cmd=(h,i,type,targetId,params)=>h.dispatch({commandVersion:1,id:String(i),type,targetId,params});
test("A2.2.4 - migration V1 explicite et export V2 isolé",()=>{
 const {scenario,h}=fixture(),v1=h.exportState();
 v1.schemaVersion=1;delete v1.modules.network;
 const restored=createAssembly({scenario,savedState:v1});
 assert.deepEqual(restored.exportState(),h.exportState());
 assert.equal(restored.exportState().schemaVersion,2);
 restored.query({type:"network.snapshot"}).state.simulationClock=42;
 assert.equal(restored.exportState().modules.network.simulationClock,0);
});
test("A2.2.4 - mutations coordonnées, restauration et refus de divergence",()=>{
 const {scenario,h,a,p}=fixture(),port=a.ports[0].id;
 assert.equal(cmd(h,1,"network.ipv4.set",a.id,{portId:port,configuration:{mode:"static",status:"disconnected",address:"192.168.10.10",prefix:24,gateway:null,dns:[]}}).status,"applied");
 const b=cmd(h,2,"asset.create","registry",{profileId:p.id,info:{name:"PC02"}}).result.asset;
 assert.equal(cmd(h,3,"cable.connect","registry",{fromPortId:port,toPortId:b.ports[0].id}).status,"applied");
 const saved=h.exportState();
 assert.equal(Object.keys(saved.modules.network.linksById).length,1);
 assert.equal(saved.modules.network.objectsById[a.id+"/interface/"+port].config.ipv4.address,"192.168.10.10");
 assert.deepEqual(createAssembly({scenario,savedState:saved}).exportState(),saved);
 for(const mutate of [s=>delete s.modules.network,s=>s.modules.network.objectsById[a.id+"/interface/"+port].config.ipv4.address="192.168.10.99",s=>s.modules.network.linksById["cable-1"].connected=false]){
  const bad=structuredClone(saved);mutate(bad);
  assert.throws(()=>createAssembly({scenario,savedState:bad}));
 }
 assert.equal(cmd(h,4,"asset.remove",a.id,{}).status,"rejected");
 assert.deepEqual(h.exportState(),saved);
});
