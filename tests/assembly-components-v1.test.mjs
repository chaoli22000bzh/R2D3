import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,installDesktopProfile} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
function fixture(){
 const r=createAssetRegistry();
 installDesktopProfile(r);
 const p=r.listProfiles().find(p=>p.name==="Ordinateur");
 const a=r.createAsset(p.id,{name:"PC01"}).asset;
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a1-components",scenarioVersion:"1.0.0",registry:r.exportState()};
 return {a,scenario,host:createAssembly({scenario})};
}
const command=(host,id,type,targetId,params)=>host.dispatch({commandVersion:1,id,type,targetId,params,expectedRevision:host.getSnapshot().revision});
test("A1.3 - RAM, processeur, disque et écran via le registre natif",()=>{
 const {a,host,scenario}=fixture();
 const events=[];host.subscribe(e=>events.push(e));
 for(const [i,kind,info] of [[1,"ram",{quantite:2,capaciteGo:8}],[2,"cpu",{quantite:1}],[3,"disk",{type:"SSD NVMe",interface:"NVMe",capaciteGo:500}],[4,"screen",{diagonale:15.6,resolution:"1920 x 1080",tactile:false,typeDalle:"IPS"}]]){
  const res=command(host,String(i),"component.add",a.id,{kind,info});
  assert.equal(res.status,"applied",JSON.stringify(res));
 }
 const asset=host.query({type:"asset.get",targetId:a.id}).asset;
 assert.equal(asset.ramModules[0].quantite,2);
 assert.equal(asset.processors[0].quantite,1);
 assert.equal(asset.disks[0].capaciteGo,500);
 assert.equal(asset.integratedScreen.tactile,false);
 const ram=asset.ramModules[0].id;
 assert.equal(command(host,"5","component.update",a.id,{kind:"ram",componentId:ram,info:{quantite:1,capaciteGo:16}}).status,"applied");
 assert.equal(command(host,"6","component.remove",a.id,{kind:"ram",componentId:ram}).status,"applied");
 assert.equal(host.query({type:"asset.get",targetId:a.id}).asset.ramModules.length,0);
 assert.equal(events.length,6);
 assert.deepEqual(createAssembly({scenario,savedState:host.exportState()}).exportState(),host.exportState());
});
test("A1.3 - refus d'une RAM invalide et d'un composant inconnu",()=>{
 const {a,host}=fixture(),before=host.exportState();
 assert.equal(command(host,"1","component.add",a.id,{kind:"ram",info:{quantite:0,capaciteGo:8}}).status,"rejected");
 assert.equal(command(host,"2","component.add",a.id,{kind:"inconnu",info:{}}).status,"rejected");
 assert.deepEqual(host.exportState(),before);
});
