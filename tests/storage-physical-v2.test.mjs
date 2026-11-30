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

test("Quantité de 1 à 99 contrôlée dans le registre et la projection",()=>{
 const {r,id}=setup(),row=r.getAsset(id).disks[1],before=r.exportState();
 assert.equal(r.updateAssetComponent(id,"disk",row.id,{...row,quantite:100}).success,false);
 assert.equal(r.addAssetComponent(id,"disk",{quantite:100,capaciteGo:1}).success,false);
 assert.deepEqual(r.exportState(),before);
 assert.equal(r.updateAssetComponent(id,"disk",row.id,{...row,quantite:99}).success,true);
 assert.equal(inspectPhysicalDisks(r,id).disks.length,100);
 assert.equal(inspectPhysicalDisks({getAsset:()=>({disks:[{id:"disk-1",quantite:100,capaciteGo:1}]})},id).success,false);
});
test("Séries individuelles facultatives et sauvegardées",()=>{
 const {r,id}=setup(),row=r.getAsset(id).disks[1];
 assert.equal(r.setPhysicalDiskSerial(id,row.id,1,"ABC-01").success,true);
 assert.equal(r.setPhysicalDiskSerial(id,row.id,2,"ABC-02").success,true);
 const v=inspectPhysicalDisks(r,id);
 assert.deepEqual(v.disks.map(d=>d.numeroSerie),["","ABC-01","ABC-02","",""]);
 assert.deepEqual(inspectPhysicalDisks(restoreAssetRegistry(r.exportState()),id),v);
 const before=r.exportState();
 assert.equal(r.setPhysicalDiskSerial(id,row.id,99,"X").success,false);
 assert.deepEqual(r.exportState(),before);
});
test("Identifiants retirés jamais réutilisés après réduction et suppression",()=>{
 const {r,id}=setup(),row=r.getAsset(id).disks[1],before=inspectPhysicalDisks(r,id);
 r.updateAssetComponent(id,"disk",row.id,{...row,quantite:2});
 r.updateAssetComponent(id,"disk",row.id,{...row,quantite:4});
 const v=inspectPhysicalDisks(r,id);
 assert.deepEqual(v.disks.slice(0,3),before.disks.slice(0,3));
 assert.ok(v.disks.slice(3).every(d=>!before.disks.some(x=>x.id===d.id)));
 r.removeAssetComponent(id,"disk",row.id);
 const restored=restoreAssetRegistry(r.exportState());
 restored.addAssetComponent(id,"disk",{quantite:4,capaciteGo:4000});
 assert.ok(inspectPhysicalDisks(restored,id).disks.slice(1).every(d=>!v.disks.some(x=>x.id===d.id)));
});
test("Ancienne sauvegarde sans métadonnées physiques restaurée",()=>{
 const {r,id}=setup(),saved=r.exportState(),asset=saved.assets.find(a=>a.id===id);
 delete asset.nextDiskComponent;
 for(const d of asset.disks){delete d.physicalSlots;delete d.nextPhysicalSlot}
 const restored=restoreAssetRegistry(saved);
 assert.deepEqual(restored.exportState(),saved);
 assert.equal(inspectPhysicalDisks(restored,id).totalGo,17000);
 const row=restored.getAsset(id).disks[1];
 restored.updateAssetComponent(id,"disk",row.id,{...row,quantite:2});
 restored.updateAssetComponent(id,"disk",row.id,{...row,quantite:4});
 assert.deepEqual(inspectPhysicalDisks(restored,id).disks.map(d=>d.ordinal),[1,1,2,5,6]);
});
