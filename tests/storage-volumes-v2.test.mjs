import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,restoreAssetRegistry,installDesktopProfile} from "../src/asset-profiles.js";
function setup(){
 const r=createAssetRegistry(),p=installDesktopProfile(r).profile,id=r.createAsset(p.id,{name:"PC01"}).asset.id;
 r.addAssetComponent(id,"disk",{type:"SSD",interface:"NVMe",quantite:1,capaciteGo:1000});
 r.addAssetComponent(id,"disk",{type:"HDD",interface:"SATA",quantite:4,capaciteGo:4000});
 const list=()=>r.listStorageVolumes(id).disks;
 const add=(diskId,name,capacity,unit="Go")=>r.applyStorageVolume(id,"create",{diskId,name,capacity,unit});
 const change=(action,volumeId,raw={})=>r.applyStorageVolume(id,action,{volumeId,...raw});
 const disk=list()[0].id,hdd=list()[1].id;
 return {r,id,list,add,change,disk,hdd};
}
test("Création, allocation, renommage, agrandissement, réduction et suppression",()=>{
 const {list,add,change,disk}=setup();
 const a=add(disk,"Système",250).volume,b=add(disk,"Données",500).volume;
 assert.equal(list()[0].allocatedGo,750);assert.equal(list()[0].unallocatedGo,250);
 assert.equal(change("rename",b.id,{name:"Archives"}).volume.name,"Archives");
 assert.equal(change("resize",b.id,{capacity:700,unit:"Go"}).success,true);
 assert.equal(list()[0].unallocatedGo,50);
 assert.equal(change("resize",a.id,{capacity:150,unit:"Go"}).success,true);
 assert.equal(list()[0].unallocatedGo,150);
 assert.equal(change("remove",a.id).success,true);assert.equal(list()[0].unallocatedGo,300);
 assert.deepEqual(list()[0].volumes,[{...b,name:"Archives",capacityGo:700}]);
 assert.notEqual(add(disk,"Nouveau",100).volume.id,a.id);
});
test("Refus atomiques des capacités et références invalides",()=>{
 const {r,add,change,disk}=setup(),a=add(disk,"Données",800).volume,before=r.exportState();
 for(const n of [0,-1,201,NaN,Infinity,"",true,0.0001])assert.equal(add(disk,"X",n).success,false);
 assert.equal(add("absent","X",1).success,false);
 assert.equal(add(disk," ",1).success,false);
 assert.equal(change("resize",a.id,{capacity:1001,unit:"Go"}).success,false);
 assert.equal(change("resize","absent",{capacity:1,unit:"Go"}).success,false);
 assert.deepEqual(r.exportState(),before);
});
test("Disques indépendants, To décimaux et précision 1 Mo",()=>{
 const {list,add,disk,hdd}=setup();
 assert.equal(add(disk,"Système","0,25","To").success,true);
 assert.equal(add(hdd,"Archives",2.5,"To").success,true);
 assert.equal(add(disk,"Petit","0.001").success,true);
 assert.equal(list()[0].allocatedGo,250.001);assert.equal(list()[0].unallocatedGo,749.999);
 assert.equal(list()[1].unallocatedGo,1500);assert.equal(list()[2].unallocatedGo,4000);
});
test("Protection du registre contre retrait et modification incompatibles",()=>{
 const {r,id,list,add,disk}=setup(),row=r.getAsset(id).disks[0],hddRow=r.getAsset(id).disks[1];
 add(disk,"Système",750);add(list()[4].id,"Données",1000);const before=r.exportState();
 assert.equal(r.removeAssetComponent(id,"disk",row.id).code,"disk_in_use");
 assert.equal(r.removeAsset(id).code,"disk_in_use");
 assert.equal(r.updateAssetComponent(id,"disk",hddRow.id,{...hddRow,quantite:3}).code,"disk_in_use");
 assert.equal(r.updateAssetComponent(id,"disk",row.id,{...row,capaciteGo:700}).code,"capacity_in_use");
 assert.deepEqual(r.exportState(),before);
 assert.equal(r.updateAssetComponent(id,"disk",row.id,{...row,capaciteGo:800}).success,true);
 assert.equal(list()[0].unallocatedGo,50);
});
test("Restauration fidèle, identifiants persistants, anciens états acceptés",()=>{
 const {r,id,add,change,disk}=setup(),legacy=r.exportState();
 assert.deepEqual(restoreAssetRegistry(legacy).exportState(),legacy);
 const a=add(disk,"Système",250).volume;const b=add(disk,"Données",500).volume;
 change("remove",a.id);const saved=r.exportState(),restored=restoreAssetRegistry(saved);
 assert.deepEqual(restored.exportState(),saved);
 assert.equal(restored.listStorageVolumes(id).disks[0].volumes[0].id,b.id);
 assert.notEqual(restored.applyStorageVolume(id,"create",{diskId:disk,name:"Autre",capacity:1,unit:"Go"}).volume.id,a.id);
 for(const modify of [v=>v.diskId="absent",v=>v.capacityGo=1001,v=>v.id="volume-99"]){
  const bad=JSON.parse(JSON.stringify(saved));modify(bad.assets.find(a=>a.id===id).storageVolumes.volumes[0]);assert.throws(()=>restoreAssetRegistry(bad));
 }
});

test("Modification combinée atomique du nom et de la capacité",()=>{
 const {r,list,add,change,disk}=setup(),a=add(disk,"Données",500).volume;
 const b=change("modify",a.id,{name:"Documents",capacity:700,unit:"Go"});
 assert.equal(b.success,true);assert.equal(b.volume.id,a.id);assert.equal(b.volume.name,"Documents");assert.equal(b.volume.capacityGo,700);
 const before=r.exportState();assert.equal(change("modify",a.id,{name:"Archives",capacity:1001,unit:"Go"}).success,false);assert.equal(change("modify",a.id,{name:" ",capacity:600,unit:"Go"}).success,false);assert.deepEqual(r.exportState(),before);
 assert.equal(change("modify",a.id,{name:"Archives",capacity:700,unit:"Go"}).success,true);assert.equal(change("modify",a.id,{name:"Archives",capacity:600,unit:"Go"}).success,true);assert.equal(list()[0].unallocatedGo,400);
});
