import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,restoreAssetRegistry,installDesktopProfile} from "../src/asset-profiles.js";
import {analyzeLayout,changeLayout} from "../src/storage-layout-v2.js";
function setup(){
 const r=createAssetRegistry(),p=installDesktopProfile(r).profile,id=r.createAsset(p.id,{name:"PC"}).asset.id;
 const disk=r.addAssetComponent(id,"disk",{capaciteGo:1000,type:"SSD NVMe"}).component.id;
 const other=r.addAssetComponent(id,"disk",{capaciteGo:4000,type:"HDD"}).component.id;
 const layout=()=>r.inspectStorageLayout(id).supports;
 const create=(name,capacity,startMB=0,supportId=disk,unit="Go")=>r.applyStorageLayout(id,"create",{name,capacity,startMB,supportId,unit});
 const modify=(volumeId,name,capacity)=>r.applyStorageLayout(id,"modify",{volumeId,name,capacity,unit:"Go"});
 const remove=volumeId=>r.applyStorageLayout(id,"remove",{volumeId});
 return {r,id,disk,other,layout,create,modify,remove};
}
test("Positions, extension contiguë à droite seulement et réduction",()=>{
 const {r,create,modify,layout}=setup();
 const a=create("Système",250).volume,b=create("Documents",500,250000).volume;
 assert.equal(a.startMB,0);assert.equal(b.startMB,250000);
 const before=r.exportState();
 assert.equal(modify(a.id,"Refus",350).code,"insufficient_contiguous_space");
 assert.deepEqual(r.exportState(),before);
 assert.equal(modify(a.id,"Système",150).success,true);
 assert.deepEqual(layout()[0].segments.map(x=>[x.kind,x.startMB,x.lengthMB]),[["volume",0,150000],["free",150000,100000],["volume",250000,500000],["free",750000,250000]]);
 assert.equal(modify(b.id,"Documents",800).success,false);
 assert.equal(modify(b.id,"Archives",700).success,true);
 assert.equal(layout()[0].volumes[1].startMB,250000);
 assert.equal(modify(a.id,"Système",250).success,true);
});
test("Création ciblée, refus malgré total libre suffisant, fusion des zones",()=>{
 const {r,create,modify,remove,layout}=setup();
 const a=create("A",250).volume,b=create("B",500,250000).volume;
 modify(a.id,"A",150);const before=r.exportState();
 assert.equal(create("C",200,150000).success,false);assert.equal(create("C",300,750000).success,false);
 assert.equal(create("C",1,100000).success,false);assert.deepEqual(r.exportState(),before);
 const c=create("C",75,150000).volume;assert.equal(c.startMB,150000);
 remove(b.id);assert.deepEqual(layout()[0].segments.at(-1),{kind:"free",startMB:225000,lengthMB:775000});
 remove(c.id);assert.deepEqual(layout()[0].segments.at(-1),{kind:"free",startMB:150000,lengthMB:850000});
 const d=create("D",20,150000).volume;assert.notEqual(d.id,c.id);
});
test("Protections par position, pas seulement somme des capacités",()=>{
 const {r,id,disk,other,create,remove,layout}=setup();
 const a=create("A",250).volume;create("B",500,250000);remove(a.id);
 const before=r.exportState();
 assert.equal(r.updateAssetComponent(id,"disk",disk,{capaciteGo:600}).code,"capacity_in_use");
 
 assert.deepEqual(r.exportState(),before);
 assert.equal(r.updateAssetComponent(id,"disk",disk,{capaciteGo:750}).success,true);
 assert.equal(r.removeAssetComponent(id,"disk",other).success,true);
 assert.equal(layout()[0].volumes[0].startMB,250000);
});
test("Restauration fidèle et refus de chevauchements, références et positions invalides",()=>{
 const {r,id,create,modify,other,layout}=setup();
 const a=create("A",250).volume,b=create("B",500,250000).volume;
 modify(a.id,"A",100);create("C","2,5",0,other,"To");
 const saved=r.exportState(),restored=restoreAssetRegistry(saved);
 assert.deepEqual(restored.exportState(),saved);assert.deepEqual(restored.inspectStorageLayout(id).supports,layout());
 for(const corrupt of [v=>v.startMB=50000,v=>v.startMB=-1,v=>v.startMB=900000,v=>v.supportId="missing",v=>v.lengthMB=0,v=>v.id=a.id]){
  const broken=structuredClone(saved);corrupt(broken.storageLayout.volumes.find(x=>x.id===b.id));assert.throws(()=>restoreAssetRegistry(broken));
 }
});
test("Moteur générique : support RAID futur sans inventaire parallèle",()=>{
 const supports=[{id:"raid-1",capacityMB:1000000}];
 const a=changeLayout(supports,undefined,"create",{supportId:"raid-1",startMB:0,name:"A",capacity:100,unit:"Go"});
 assert.equal(a.success,true);assert.equal(analyzeLayout(supports,a.state).supports[0].unallocatedMB,900000);
});
test("Refus extension à gauche et capacité invalide, modification atomique",()=>{
 const {r,create,remove,modify}=setup();
 const a=create("A",250).volume,b=create("B",750,250000).volume;remove(a.id);const before=r.exportState();
 assert.equal(modify(b.id,"Nouveau",800).code,"insufficient_contiguous_space");
 for(const n of [0,-1,0.0001,Infinity])assert.equal(modify(b.id,"Nouveau",n).success,false);
 assert.deepEqual(r.exportState(),before);
});

test("Retrait, réinstallation, transfert et sauvegarde des volumes par support",()=>{
 const {r,id,disk,create,layout}=setup();
 const a=create("Système",250).volume;const b=create("Documents",500,250000).volume;
 const initial=layout()[0];
 assert.equal(r.detachPhysicalDisk(id,disk).success,true);
 assert.equal(layout().some(d=>d.id===disk),false);
 assert.equal(r.listDetachedDisks()[0].id,disk);
 assert.equal(r.applyStorageLayout(id,"remove",{volumeId:b.id}).success,false);
 const saved=r.exportState(), restored=restoreAssetRegistry(saved);
 assert.deepEqual(restored.exportState(),saved);
 assert.equal(restored.attachPhysicalDisk(id,disk).success,true);
 assert.deepEqual(restored.inspectStorageLayout(id).supports.find(d=>d.id===disk),initial);
 assert.equal(restored.attachPhysicalDisk(id,disk).success,false);
 const pc2=restored.createAsset(restored.getAsset(id).profileId,{name:"PC02"}).asset.id;
 assert.equal(restored.detachPhysicalDisk(id,disk).success,true);
 assert.equal(restored.attachPhysicalDisk(pc2,disk).success,true);
 assert.deepEqual(restored.inspectStorageLayout(pc2).supports[0],initial);
 assert.equal(restored.applyStorageLayout(id,"modify",{volumeId:a.id,name:"Interdit",capacity:100}).success,false);
 assert.equal(restored.removeAsset(pc2).success,true);
 assert.equal(restored.listDetachedDisks().some(d=>d.id===disk),true);
 assert.equal(restored.attachPhysicalDisk(id,disk).success,true);
 assert.deepEqual(restored.inspectStorageLayout(id).supports.find(d=>d.id===disk),initial);
});
