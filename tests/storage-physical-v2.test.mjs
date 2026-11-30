import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,restoreAssetRegistry,installDesktopProfile} from "../src/asset-profiles.js";
import {inspectPhysicalDisks} from "../src/storage-physical-v2.js";
function setup(){
 const r=createAssetRegistry(),p=installDesktopProfile(r).profile,a=r.createAsset(p.id,{name:"PC01"}).asset;
 r.addAssetComponent(a.id,"disk",{type:"SSD",interface:"NVMe",quantite:1,capaciteGo:1000});
 r.addAssetComponent(a.id,"disk",{type:"HDD",interface:"SATA",quantite:4,capaciteGo:4000});
 return {r,id:a.id};
}
test("Projection de cinq disques depuis le registre réel, sans mutation",()=>{
 const {r,id}=setup(),before=r.exportState(),v=inspectPhysicalDisks(r,id);
 assert.equal(v.success,true);assert.equal(v.disks.length,5);assert.equal(v.totalGo,17000);
 assert.deepEqual(v.disks.map(d=>d.capacityGo),[1000,4000,4000,4000,4000]);
 assert.equal(new Set(v.disks.map(d=>d.id)).size,5);assert.deepEqual(r.exportState(),before);
});
test("Identifiants stables après restauration et modification de quantité",()=>{
 const {r,id}=setup(),v=inspectPhysicalDisks(r,id),restored=restoreAssetRegistry(r.exportState());
 assert.deepEqual(inspectPhysicalDisks(restored,id),v);
 const component=r.getAsset(id).disks[1];
 assert.equal(r.updateAssetComponent(id,"disk",component.id,{...component,quantite:5}).success,true);
 assert.deepEqual(inspectPhysicalDisks(r,id).disks.slice(0,5),v.disks);
});
test("Actif absent et inventaire vide",()=>{
 const {r,id}=setup();assert.equal(inspectPhysicalDisks(r,"absent").code,"asset_not_found");
 for(const d of r.getAsset(id).disks)r.removeAssetComponent(id,"disk",d.id);
 assert.deepEqual(inspectPhysicalDisks(r,id).disks,[]);assert.equal(inspectPhysicalDisks(r,id).totalGo,0);
});
test("Données invalides refusées sans résultat partiel",()=>{
 const row={id:"disk-1",quantite:1,capaciteGo:500};
 for(const disks of [[row,row],[row,{...row,id:"disk-2",quantite:0}],[{...row,capaciteGo:NaN}]]){
  assert.deepEqual(inspectPhysicalDisks({getAsset:()=>({disks})},"pc"),{success:false,code:"invalid_inventory"});
 }
});
