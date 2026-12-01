import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,restoreAssetRegistry,installDesktopProfile} from "../src/asset-profiles.js";
import {analyzeLayout,changeLayout} from "../src/storage-layout-v2.js";
function setup(){
 const r=createAssetRegistry(),p=installDesktopProfile(r).profile;
 assert.equal(r.addPortGroup(p.id,{type:"usb-a",prefix:"USB",start:1,count:2}).success,true);
 const id=r.createAsset(p.id,{name:"PC"}).asset.id;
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

test("RAID 5 : capacité Core, volumes sur grappe, membres indisponibles comme supports autonomes",()=>{
 const {r,id}=setup();
 const disks=Array.from({length:5},()=>r.addAssetComponent(id,"disk",{capaciteGo:4000,type:"HDD"}).component.id);
 const members=disks.map((diskId,i)=>({diskId,role:i===4?"spare":"active"}));
 const g=r.createAssetRaid(id,"5",members).raid;
 assert.equal(r.listAssetRaids(id)[0].calculated.capacitiesTB.usable,12);
 const support=()=>r.inspectStorageLayout(id).supports.find(d=>d.id===g.id);
 assert.equal(support().capacityMB,12000000);
 assert.ok(r.inspectStorageLayout(id).supports.every(d=>!disks.includes(d.id)));
 assert.equal(r.applyStorageLayout(id,"create",{supportId:disks[0],startMB:0,name:"Interdit",capacity:100}).success,false);
 const v=r.applyStorageLayout(id,"create",{supportId:g.id,startMB:0,name:"Données",capacity:8,unit:"To"}).volume;
 assert.equal(support().unallocatedMB,4000000);
 assert.equal(r.createAssetRaid(id,"1",members.slice(0,2)).success,false);
 assert.equal(r.removeAssetRaid(id,g.id).success,false);
 assert.equal(r.detachPhysicalDisk(id,disks[0]).success,true);
 assert.equal(support().degraded,true);assert.equal(support().available,true);
 assert.equal(r.detachPhysicalDisk(id,disks[1]).success,true);
 assert.equal(support().available,false);assert.deepEqual(support().volumes,[v]);
 assert.equal(r.applyStorageLayout(id,"modify",{volumeId:v.id,name:"X",capacity:9,unit:"To"}).success,false);
 const restored=restoreAssetRegistry(r.exportState());assert.deepEqual(restored.exportState(),r.exportState());
 assert.equal(restored.attachPhysicalDisk(id,disks[0]).success,true);
 assert.equal(restored.attachPhysicalDisk(id,disks[1]).success,true);
 assert.equal(restored.inspectStorageLayout(id).supports.find(d=>d.id===g.id).available,false);
 assert.equal(restored.listAssetRaids(id)[0].failed,true);
 assert.equal(restored.applyStorageLayout(id,"modify",{volumeId:v.id,name:"X",capacity:9,unit:"To"}).success,false);
 const again=restoreAssetRegistry(restored.exportState());
 assert.equal(again.listAssetRaids(id)[0].failed,true);
 assert.equal(again.inspectStorageLayout(id).supports.find(d=>d.id===g.id).available,false);
});
test("RAID : refus d'absorber un disque portant un volume, dissolution vide",()=>{
 const {r,id,disk,other,create}=setup();
 const a=create("A",250).volume;
 const members=[disk,other].map(diskId=>({diskId,role:"active"}));
 assert.equal(r.createAssetRaid(id,"1",members).success,false);
 r.applyStorageLayout(id,"remove",{volumeId:a.id});
 const g=r.createAssetRaid(id,"1",members).raid;
 assert.equal(r.removeAssetRaid(id,g.id).success,true);
 assert.equal(r.inspectStorageLayout(id).supports.length,2);
});

test("RAID 5 : un retrait toléré ne déclenche pas l'état HS",()=>{
 const {r,id}=setup();
 const members=Array.from({length:3},()=>({diskId:r.addAssetComponent(id,"disk",{capaciteGo:4000}).component.id,role:"active"}));
 const g=r.createAssetRaid(id,"5",members).raid;
 r.detachPhysicalDisk(id,members[0].diskId);
 assert.equal(r.listAssetRaids(id)[0].failures.degraded,true);
 assert.equal(r.listAssetRaids(id)[0].failed,false);
 r.attachPhysicalDisk(id,members[0].diskId);
 assert.equal(r.listAssetRaids(id)[0].failures.available,true);
 assert.equal(r.listAssetRaids(id)[0].failed,false);
});

test("Dissolution HS confirmée : volumes ciblés, disques préservés, recréation vide",()=>{
 const {r,id,disk,create}=setup();
 const local=create("Système",250).volume;
 const members=Array.from({length:4},()=>({diskId:r.addAssetComponent(id,"disk",{capaciteGo:4000}).component.id,role:"active"}));
 const g=r.createAssetRaid(id,"5",members).raid;
 const v=create("Documents",8,0,g.id,"To").volume;
 const w=create("Archives",2,8000000,g.id,"To").volume;
 const healthy=r.exportState();
 assert.equal(r.removeAssetRaid(id,g.id,{confirmLoss:true}).code,"raid_in_use");
 assert.deepEqual(r.exportState(),healthy);
 r.detachPhysicalDisk(id,members[0].diskId);r.detachPhysicalDisk(id,members[1].diskId);
 const before=r.exportState();
 assert.equal(r.removeAssetRaid(id,g.id).code,"confirmation_required");
 assert.equal(r.removeAssetRaid(id,g.id,{confirmLoss:false}).code,"confirmation_required");
 assert.deepEqual(r.exportState(),before);
 const removed=r.removeAssetRaid(id,g.id,{confirmLoss:true});
 assert.equal(removed.success,true);assert.equal(removed.removedVolumeCount,2);
 assert.deepEqual(r.exportState().storageLayout.volumes,[local]);
 assert.equal(r.listAssetRaids(id).length,0);
 assert.deepEqual(r.listDetachedDisks().map(d=>d.id),members.slice(0,2).map(m=>m.diskId));
 for(const m of members.slice(0,2))assert.equal(r.attachPhysicalDisk(id,m.diskId).success,true);
 const next=r.createAssetRaid(id,"5",members).raid;
 assert.notEqual(next.id,g.id);
 const layout=r.inspectStorageLayout(id).supports.find(d=>d.id===next.id);
 assert.equal(layout.available,true);assert.equal(layout.unallocatedMB,12000000);
 assert.deepEqual(layout.volumes,[]);
 const fresh=create("Nouveau",1,0,next.id,"To").volume;
 assert.ok(![v.id,w.id,local.id].includes(fresh.id));
 assert.deepEqual(restoreAssetRegistry(r.exportState()).exportState(),r.exportState());
});

test("Hot Spare automatique : progression persistante et capacité figée même si le plus petit membre est remplacé",()=>{
 const {r,id,create}=setup();
 const members=[4000,8000,8000,8000,8000].map((capaciteGo,i)=>({diskId:r.addAssetComponent(id,"disk",{capaciteGo,type:"HDD"}).component.id,role:i===4?"spare":"active"}));
 const g=r.createAssetRaid(id,"5",members).raid;
 const v=create("Documents",8,0,g.id,"To").volume;
 r.detachPhysicalDisk(id,members[0].diskId);
 assert.deepEqual(r.listAssetRaids(id)[0].rebuild,{target:members[0].diskId,spare:members[4].diskId,progress:0});
 assert.equal(r.advanceRaidRebuild(id,g.id,40).success,true);
 const restored=restoreAssetRegistry(r.exportState());
 assert.equal(restored.listAssetRaids(id)[0].rebuild.progress,40);
 assert.equal(restored.advanceRaidRebuild(id,g.id,60).success,true);
 const next=restored.listAssetRaids(id)[0];
 assert.equal(next.rebuild,undefined);assert.equal(next.failures.degraded,false);
 assert.equal(next.calculated.capacitiesTB.usable,12);
 assert.equal(next.calculated.capacitiesTB.rawActive,32);
 assert.equal(next.calculated.capacitiesTB.unused,16);
 assert.equal(next.members[0].diskId,members[4].diskId);
 assert.equal(next.members[0].role,"active");
 const layout=restored.inspectStorageLayout(id).supports.find(d=>d.id===g.id);
 assert.deepEqual(layout.volumes,[v]);assert.equal(layout.unallocatedMB,4000000);
 assert.deepEqual(restoreAssetRegistry(restored.exportState()).exportState(),restored.exportState());
 const spare=restored.addAssetComponent(id,"disk",{capaciteGo:4000,type:"HDD"}).component.id;
 assert.equal(restored.addRaidSpare(id,g.id,spare).success,true);
 assert.equal(restored.listAssetRaids(id)[0].calculated.counts.spare,1);
});
test("Hot Spare : deuxième panne RAID 5 pendant reconstruction, HS persistant",()=>{
 const {r,id}=setup();
 const members=Array.from({length:5},(_,i)=>({diskId:r.addAssetComponent(id,"disk",{capaciteGo:4000,type:"HDD"}).component.id,role:i===4?"spare":"active"}));
 const g=r.createAssetRaid(id,"5",members).raid;
 r.detachPhysicalDisk(id,members[0].diskId);
 assert.equal(r.advanceRaidRebuild(id,g.id,30).success,true);
 r.detachPhysicalDisk(id,members[1].diskId);
 assert.equal(r.listAssetRaids(id)[0].failed,true);
 assert.equal(r.listAssetRaids(id)[0].rebuild,undefined);
 assert.equal(r.advanceRaidRebuild(id,g.id,70).success,false);
 r.attachPhysicalDisk(id,members[0].diskId);r.attachPhysicalDisk(id,members[1].diskId);
 assert.equal(restoreAssetRegistry(r.exportState()).listAssetRaids(id)[0].failed,true);
});
test("Hot Spare plus grand avec plusieurs membres de capacité minimale",()=>{
 const {r,id}=setup();
 const members=[4000,4000,4000,4000,8000].map((capaciteGo,i)=>({diskId:r.addAssetComponent(id,"disk",{capaciteGo,type:"HDD"}).component.id,role:i===4?"spare":"active"}));
 const g=r.createAssetRaid(id,"5",members).raid;
 r.detachPhysicalDisk(id,members[0].diskId);
 assert.equal(r.advanceRaidRebuild(id,g.id,100).success,true);
 const next=r.listAssetRaids(id)[0];assert.equal(next.calculated.capacitiesTB.usable,12);assert.equal(next.calculated.capacitiesTB.unused,4);assert.equal(next.calculated.capacitiesTB.rawTotal,20);
});

test("Lettres : attribution, conflit atomique, modification et retrait sans perte de volume",()=>{
 const {r,id,create,layout}=setup();
 const a=create("Documents",250).volume,b=create("Archives",250,250000).volume;
 assert.equal(r.setVolumeReader(id,a.id,"D").success,true);
 const before=r.exportState();
 assert.equal(r.setVolumeReader(id,b.id,"D").code,"letter_in_use");
 assert.equal(r.setVolumeReader(id,b.id,"DD").code,"invalid_letter");
 assert.deepEqual(r.exportState(),before);
 assert.equal(r.setVolumeReader(id,a.id,"E").success,true);
 assert.equal(r.setVolumeReader(id,b.id,"D").success,true);
 assert.deepEqual(r.listVolumeReaders(id).map(x=>[x.letter,x.volumeId]),[["D",b.id],["E",a.id]]);
 assert.deepEqual(restoreAssetRegistry(r.exportState()).exportState(),r.exportState());
 assert.equal(r.setVolumeReader(id,a.id,null).success,true);
 assert.deepEqual(layout()[0].volumes,[a,b]);
 assert.equal(r.applyStorageLayout(id,"remove",{volumeId:b.id}).success,true);
 assert.deepEqual(r.listVolumeReaders(id),[]);
});
test("Lettres indépendantes par équipement, retrait physique et restauration invalide",()=>{
 const {r,id,disk,create}=setup();
 const p=installDesktopProfile(r).profile,other=r.createAsset(p.id,{name:"PC2"}).asset.id;
 const d=r.addAssetComponent(other,"disk",{capaciteGo:1000}).component.id;
 const a=create("A",250).volume,b=r.applyStorageLayout(other,"create",{supportId:d,startMB:0,name:"B",capacity:250,unit:"Go"}).volume;
 assert.equal(r.setVolumeReader(id,a.id,"D").success,true);
 assert.equal(r.setVolumeReader(other,b.id,"D").success,true);
 const broken=r.exportState();broken.volumeReaders.push({...broken.volumeReaders[0]});
 assert.throws(()=>restoreAssetRegistry(broken),/Affectation de lecteur/);
 assert.equal(r.detachPhysicalDisk(id,disk).success,true);
 assert.deepEqual(r.listVolumeReaders(id),[]);
 assert.equal(r.attachPhysicalDisk(other,disk).success,true);
 assert.equal(r.setVolumeReader(other,a.id,"D").code,"letter_in_use");
 assert.equal(r.setVolumeReader(other,a.id,"E").success,true);
 assert.equal(r.removeAsset(other).success,true);
 assert.deepEqual(r.listVolumeReaders(other),[]);
 assert.deepEqual(restoreAssetRegistry(r.exportState()).exportState(),r.exportState());
});
test("Lettres RAID : HS conserve la réservation mais pas l'accès, dissolution libère",()=>{
 const {r,id,create}=setup();
 const members=Array.from({length:4},()=>({diskId:r.addAssetComponent(id,"disk",{capaciteGo:4000}).component.id,role:"active"}));
 const g=r.createAssetRaid(id,"5",members).raid;
 const a=create("RAID",8,0,g.id,"To").volume;
 assert.equal(r.setVolumeReader(id,a.id,"R").success,true);
 r.detachPhysicalDisk(id,members[0].diskId);assert.equal(r.listVolumeReaders(id)[0].available,true);
 r.detachPhysicalDisk(id,members[1].diskId);assert.equal(r.listVolumeReaders(id)[0].available,false);
 assert.equal(r.setVolumeReader(id,a.id,"T").success,false);
 const rr=restoreAssetRegistry(r.exportState());assert.equal(rr.listVolumeReaders(id)[0].available,false);
 assert.equal(rr.removeAssetRaid(id,g.id,{confirmLoss:true}).success,true);
 assert.deepEqual(rr.listVolumeReaders(id),[]);
});

test("Explorateur V2 : contenu stable, USB sans collision, restauration et mobilité",async()=>{
 const {createStorageCore}=await import("../src/storage-core-v1.js");
 const {createVolumeExplorerStorage}=await import("../src/storage-explorer-adapter-v2.js");
 const {createReaderExplorer}=await import("../src/storage-explorer-ui-v1.js");
 const {r,id,disk,create}=setup();
 const v=create("Documents",250).volume;
 const usb=createStorageCore({spaces:[{id:"usb-1",name:"USB",type:"usb",files:["usb.txt"]}],checkPort:()=>true});
 const a=createVolumeExplorerStorage({registry:r,usbStorage:usb});
 assert.equal(a.setVolumeReader(id,v.id,"D").success,true);
 assert.equal(a.writeFile({assetId:id,letter:"D:",file:"rapport.txt"}).success,true);
 assert.equal(a.writeFile({assetId:id,letter:"D:",file:"RAPPORT.TXT"}).success,false);
 assert.equal(a.writeFile({assetId:id,letter:"D:",file:"../x"}).success,false);
 const exp=createReaderExplorer({getStorage:()=>a,assetId:id});exp.select("D:");assert.deepEqual(exp.snapshot().files.files,["rapport.txt"]);
 assert.equal(a.setVolumeReader(id,v.id,"E").success,true);
 assert.equal(a.listFiles({assetId:id,letter:"D:"}).success,false);
 assert.deepEqual(a.listFiles({assetId:id,letter:"E:"}).files,["rapport.txt"]);
 assert.equal(a.insertUsb({assetId:id,spaceId:"usb-1"}).success,true);
 assert.equal(a.setVolumeReader(id,v.id,"D").success,false);
 assert.deepEqual(a.listFiles({assetId:id,letter:"D:"}).files,["usb.txt"]);
 assert.equal(a.removeUsb({assetId:id,spaceId:"usb-1"}).success,true);
 assert.equal(r.detachPhysicalDisk(id,disk).success,true);
 assert.equal(a.listFiles({assetId:id,letter:"E:"}).success,false);
 const rr=restoreAssetRegistry(r.exportState());
 assert.equal(rr.attachPhysicalDisk(id,disk).success,true);
 assert.equal(rr.setVolumeReader(id,v.id,"F").success,true);
 assert.deepEqual(rr.listVolumeFiles(id,"F").files,["rapport.txt"]);
 assert.equal(rr.applyStorageLayout(id,"remove",{volumeId:v.id}).success,true);
 assert.deepEqual(rr.exportState().volumeFiles,[]);
});

test("Fichiers RAID : accès dégradé, refus HS et suppression ciblée",()=>{
 const {r,id,create}=setup();
 const local=create("Local",250).volume;
 r.setVolumeReader(id,local.id,"C");r.writeVolumeFile(id,"C","local.txt");
 const members=Array.from({length:4},()=>({diskId:r.addAssetComponent(id,"disk",{capaciteGo:4000,type:"HDD"}).component.id,role:"active"}));
 const g=r.createAssetRaid(id,"5",members).raid;
 const v=create("RAID",8,0,g.id,"To").volume;
 assert.equal(r.setVolumeReader(id,v.id,"R").success,true);
 assert.equal(r.writeVolumeFile(id,"R","raid.txt").success,true);
 r.detachPhysicalDisk(id,members[0].diskId);assert.deepEqual(r.listVolumeFiles(id,"R").files,["raid.txt"]);
 r.detachPhysicalDisk(id,members[1].diskId);assert.equal(r.listVolumeFiles(id,"R").success,false);
 assert.equal(r.writeVolumeFile(id,"R","autre.txt").success,false);
 const rr=restoreAssetRegistry(r.exportState());
 assert.equal(rr.listVolumeFiles(id,"R").success,false);
 assert.equal(rr.removeAssetRaid(id,g.id,{confirmLoss:true}).success,true);
 assert.deepEqual(rr.exportState().volumeFiles,[{volumeId:local.id,files:["local.txt"]}]);
});
