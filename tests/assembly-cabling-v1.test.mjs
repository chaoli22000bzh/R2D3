import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
function fixture(){
 const r=createAssetRegistry(),profile=r.createProfile("Poste").profile;
 r.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1,digits:1});
 const a=r.createAsset(profile.id,{name:"PC01"}).asset,b=r.createAsset(profile.id,{name:"PC02"}).asset;
 const place=r.createPlace({name:"Bureau"}).place,other=r.createPlace({name:"Réserve"}).place;
 r.moveAssetToPlace(a.id,place.id);r.moveAssetToPlace(b.id,place.id);
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a2-physical",scenarioVersion:"1.0.0",registry:r.exportState()};
 return {r,scenario,a,b,other,x:a.ports[0].id,y:b.ports[0].id};
}
const command=(h,i,type,targetId,params)=>h.dispatch({commandVersion:1,id:String(i),type,targetId,params,expectedRevision:h.getSnapshot().revision});
test("A2.1 - raccordement rapide natif atomique même au refus du second port",()=>{
 const {r,x,y}=fixture(),before=r.exportState();
 for(const [a,b,c] of [[x,x,["rj45-male","rj45-male"]],[x,"absent",["rj45-male","rj45-male"]],[x,y,["rj45-male","usb-a-plug"]]]){
  assert.equal(r.connectNewCable(a,b,c).success,false);assert.deepEqual(r.exportState(),before);
 }
 const ok=r.connectNewCable(x,y,["rj45-male","rj45-male"]);
 assert.equal(ok.success,true);assert.equal(r.exportState().revision,before.revision+1);
 assert.equal(r.explorePhysicalPath(x,y).connected,true);
});
test("A2.1 - façade, notification unique, refus mouvement et suppression, restauration",()=>{
 const {scenario,a,other,x,y}=fixture(),h=createAssembly({scenario}),events=[];
 h.subscribe(e=>events.push(e));
 const ok=command(h,1,"cable.connect","registry",{fromPortId:x,toPortId:y});
 assert.equal(ok.status,"applied");assert.equal(events.length,1);
 const id=ok.result.cableId,before=h.exportState();
 assert.equal(command(h,2,"cable.connect","registry",{fromPortId:x,toPortId:y}).status,"rejected");
 assert.equal(command(h,3,"asset.move",a.id,{placeId:other.id}).status,"rejected");
 assert.equal(command(h,4,"asset.remove",a.id,{}).status,"rejected");
 assert.deepEqual(h.exportState(),before);assert.equal(events.length,1);
 const path=()=>h.query({type:"cable.path",fromPortId:x,toPortId:y});
 assert.equal(path().connected,true);assert.deepEqual(h.exportState(),before);
 assert.equal(command(h,5,"cable.detach",id,{end:1}).status,"applied");assert.equal(path().connected,false);
 assert.equal(h.query({type:"cable.list"}).cables.length,1);
 assert.equal(command(h,6,"cable.attach",id,{end:1,portId:y}).status,"applied");
 const restored=createAssembly({scenario,savedState:h.exportState()});
 assert.equal(restored.query({type:"cable.path",fromPortId:x,toPortId:y}).connected,true);
 assert.deepEqual(restored.exportState(),h.exportState());
 assert.equal(command(h,7,"cable.remove",id,{}).status,"applied");assert.equal(path().connected,false);
 assert.equal(command(h,8,"asset.move",a.id,{placeId:other.id}).status,"applied");
 assert.equal(createAssembly({scenario}).query({type:"cable.list"}).cables.length,0);
});
test("A2.1 - câble libre et raccordement séparé",()=>{
 const {scenario,x,y}=fixture(),h=createAssembly({scenario});
 const c=command(h,1,"cable.create","registry",{connectors:["rj45-male","rj45-male"]});
 assert.equal(c.status,"applied");const id=c.result.cable.id;
 assert.deepEqual(h.query({type:"cable.list"}).cables[0].ends,[null,null]);
 assert.equal(command(h,2,"cable.attach",id,{end:0,portId:x}).status,"applied");
 assert.equal(h.query({type:"cable.path",fromPortId:x,toPortId:y}).connected,false);
 assert.equal(command(h,3,"cable.attach",id,{end:1,portId:y}).status,"applied");
 assert.equal(h.query({type:"cable.path",fromPortId:x,toPortId:y}).connected,true);
});

test("A2.1 - adaptateur graphique : une commande atomique et aucune mutation directe",async()=>{
 const {createCablingAdapter}=await import("../src/assembly-cabling-ui-v1.js");
 const {connectNewCable}=await import("../assembly-park-demo/shared/cabling-actions.js");
 const {scenario,x,y}=fixture(),h=createAssembly({scenario});
 let seq=0;const a=createCablingAdapter(h,()=>`ui-${++seq}`),events=[];
 h.subscribe(e=>events.push(e));
 const ok=connectNewCable(a,x,y);assert.equal(ok.success,true);
 assert.equal(seq,1);assert.equal(events.length,1);assert.equal(h.getSnapshot().revision,1);
 const before=h.exportState();assert.equal(connectNewCable(a,x,y).success,false);
 assert.deepEqual(h.exportState(),before);assert.equal(events.length,1);
 const cables=a.listCables();cables[0].ends[0]=null;
 assert.equal(a.explorePhysicalPath(x,y).connected,true);
 assert.equal(a.disconnectCableEnd(ok.cableId,1).success,true);
 assert.equal(a.explorePhysicalPath(x,y).connected,false);
 assert.equal(a.connectCableEnd(ok.cableId,1,y).success,true);
 assert.equal(a.explorePhysicalPath(x,y).connected,true);
 assert.equal(a.deleteCable(ok.cableId).success,true);
 assert.equal(a.listCables().length,0);
});
