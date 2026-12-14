import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,installDesktopProfile,installColorMfcProfile} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {createFunctionalHost} from "../src/functional-host-v26.js";
import {autonomousDefinition,exportAutonomousPark,preparePark} from "../src/general-park-v28.js";
import {tickStorageRaidRebuilds} from "../src/storage-raid-clock-v29.js";

const ok=r=>{assert.equal(r.success,true,JSON.stringify(r));return r;};
const port=a=>a.ports.find(p=>p.type==="usb-a").id;
function fixture(){
 const r=createAssetRegistry(),p=installDesktopProfile(r).profile,m=installColorMfcProfile(r).profile;
 ok(r.addPortGroup(p.id,{type:"usb-a",prefix:"USB",start:1,count:2}));
 ok(r.addPortGroup(m.id,{type:"usb-a",prefix:"USB",start:1,count:1}));
 const pc=r.createAsset(p.id,{name:"PC01"}).asset,pc2=r.createAsset(p.id,{name:"PC02"}).asset,mfc=r.createAsset(m.id,{name:"MFC01"}).asset;
 const disk=ok(r.addAssetComponent(pc.id,"disk",{type:"SSD NVMe",capaciteGo:1000})).component.id;
 const volume=ok(r.applyStorageLayout(pc.id,"create",{supportId:disk,startMB:0,name:"Documents",capacity:100,unit:"Go"})).volume;
 ok(r.setVolumeReader(pc.id,volume.id,"D"));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"storage-v29",scenarioVersion:"1",registry:r.exportState(),storage:{spaces:[{id:"usb-historique",name:"Historique",type:"usb",files:["guide.pdf"]}]}};
 return {scenario,pc,pc2,mfc,disk,volume};
}
function sender(getAssembly){
 let n=0;
 const send=(type,targetId,params)=>{const a=getAssembly();return a.dispatch({commandVersion:1,id:"v29-"+(++n),type,targetId,params,expectedRevision:a.getSnapshot().revision});};
 const apply=(type,targetId,params)=>{const r=send(type,targetId,params);assert.equal(r.status,"applied",JSON.stringify(r));return ok(r.result);};
 return {send,apply};
}
function reserve(a){const keys=a.query({type:"storage.usb.list"}).spaces,rs=keys.filter(k=>k.reserve);assert.equal(rs.length,1);assert.equal(rs[0].mount,null);return rs[0].id;}
const files=(a,asset,letter)=>a.query({type:"storage.files",targetId:asset.id,letter});
test("V29 assemblage : migration additive, réserve, MFC, lettres et transfert après restauration",()=>{
 const {scenario,pc,pc2,mfc}=fixture();
 const original=structuredClone(scenario),legacy=createAssembly({scenario}).exportState();
 let a=createAssembly({scenario,savedState:legacy,storageV29:true});
 const {send,apply}=sender(()=>a);
 const first=reserve(a),mount=(asset,spaceId=first)=>apply("storage.usb.mount",asset.id,{spaceId,portId:port(asset)}),remove=asset=>apply("storage.usb.remove",asset.id,{spaceId:first});
 assert.deepEqual(scenario,original);
 assert.equal(a.exportState().modules.storage.spaces.find(s=>s.id==="usb-historique").files[0],"guide.pdf");
 const initial=a.exportState();
 assert.equal(send("storage.usb.mount",mfc.id,{spaceId:first,portId:"absent"}).status,"rejected");assert.deepEqual(a.exportState(),initial);
 mount(mfc);const next=reserve(a);assert.notEqual(first,next);
 assert.equal(a.query({type:"storage.readers",targetId:mfc.id}).readers[0].displayLetter,false);
 apply("scan.submit",mfc.id,{destination:"usb_key",spaceId:first,document:"scan-v29.pdf"});
 const mounted=a.exportState();assert.equal(send("storage.usb.mount",pc.id,{spaceId:first,portId:port(pc)}).code,"already_mounted");assert.deepEqual(a.exportState(),mounted);
 remove(mfc);mount(pc);assert.deepEqual(files(a,pc,"E:").files,["scan-v29.pdf"]);assert.equal(reserve(a),next);
 apply("storage.file.write",pc.id,{letter:"E:",file:"note.txt"});
 const saved=a.exportState();
 a=createAssembly({scenario,savedState:JSON.parse(JSON.stringify(saved)),storageV29:true});assert.deepEqual(a.exportState(),saved);
 assert.deepEqual(files(a,pc,"E:").files,["scan-v29.pdf","note.txt"]);
 remove(pc);mount(pc2);assert.deepEqual(files(a,pc2,"D:").files,["scan-v29.pdf","note.txt"]);assert.equal(reserve(a),next);
 assert.deepEqual(a.exportState().modules.network,legacy.modules.network);assert.deepEqual(a.exportState().modules.print,legacy.modules.print);
 for(const mutate of [s=>s.modules.storage.usbReserveId="absent",s=>s.modules.storage.spaces.find(k=>k.id===next).files.push("f.txt"),s=>s.modules.storage.mounts[0].portId="absent",s=>s.modules.storage.spaces=s.modules.storage.spaces.filter(k=>k.id!=="usb-historique")]){
  const bad=structuredClone(a.exportState());mutate(bad);assert.throws(()=>createAssembly({scenario,savedState:bad,storageV29:true}));
 }
 const noStorage=structuredClone(scenario);delete noStorage.storage;
 const old=createAssembly({scenario:noStorage}).exportState();
 const upgraded=createAssembly({scenario:noStorage,savedState:old,storageV29:true});
 assert.equal(upgraded.query({type:"storage.usb.list"}).spaces.length,1);reserve(upgraded);
});
test("V29 assemblage : déplacement disque, RAID, progression interne, sauvegarde HS et dissolution",()=>{
 const {scenario,pc,pc2,disk,volume}=fixture();
 let a=createAssembly({scenario,storageV29:true});const {apply,send}=sender(()=>a);
 apply("storage.file.write",pc.id,{letter:"D:",file:"doc.txt"});
 apply("component.remove",pc.id,{kind:"disk",componentId:disk});
 assert.ok(a.query({type:"storage.disk.detached.list",targetId:"registry"}).disks.some(d=>d.id===disk));
 apply("storage.disk.attach",pc2.id,{diskId:disk});apply("storage.volume.setReader",pc2.id,{volumeId:volume.id,letter:"F"});
 assert.deepEqual(files(a,pc2,"F:").files,["doc.txt"]);assert.equal(files(a,pc,"D:").success,false);
 const disks=[4000,8000,8000,8000].map(capaciteGo=>apply("component.add",pc.id,{kind:"disk",info:{type:"HDD",capaciteGo}}).component.id);
 const raid=apply("storage.raid.create",pc.id,{level:"5",members:disks.map((diskId,i)=>({diskId,role:i===3?"spare":"active"}))}).raid.id;
 const observe=()=>a.query({type:"storage.raid.list",targetId:pc.id}).raids.find(g=>g.id===raid);
 assert.equal(observe().calculated.capacitiesTB.usable,8);
 const v=apply("storage.volume.layout",pc.id,{action:"create",info:{supportId:raid,startMB:0,name:"Archives",capacity:1,unit:"To"}}).volume;
 apply("storage.volume.setReader",pc.id,{volumeId:v.id,letter:"D"});apply("storage.file.write",pc.id,{letter:"D:",file:"archives.pdf"});
 apply("component.remove",pc.id,{kind:"disk",componentId:disks[0]});
 const before=a.exportState();assert.equal(send("storage.raid.rebuild.tick",pc.id,{raidId:raid,step:2}).code,"forbidden");assert.deepEqual(a.exportState(),before);
 const tick=()=>{const rr=tickStorageRaidRebuilds({getSnapshot:a.getSnapshot,dispatch:a.dispatchStorageTick});assert.equal(rr.length,1);assert.equal(rr[0].status,"applied",JSON.stringify(rr[0]));};
 for(let i=0;i<20;i++)tick();const mid=a.exportState();assert.equal(observe().rebuild.progress,40);
 a=createAssembly({scenario,savedState:mid,storageV29:true});assert.deepEqual(a.exportState(),mid);
 for(let i=0;i<30;i++)tick();assert.equal(observe().rebuild,undefined);assert.equal(observe().calculated.capacitiesTB.usable,8);assert.ok(observe().members.some(m=>m.diskId===disks[3]&&m.role==="active"));
 assert.deepEqual(files(a,pc,"D:").files,["archives.pdf"]);
 const spare=apply("component.add",pc.id,{kind:"disk",info:{type:"HDD",capaciteGo:8000}}).component.id;apply("storage.raid.spare.add",pc.id,{raidId:raid,diskId:spare});
 apply("component.remove",pc.id,{kind:"disk",componentId:disks[1]});tick();
 apply("component.remove",pc.id,{kind:"disk",componentId:disks[2]});assert.equal(observe().failed,true);assert.equal(observe().rebuild,undefined);
 const hs=a.exportState();a=createAssembly({scenario,savedState:hs,storageV29:true});assert.deepEqual(a.exportState(),hs);
 apply("storage.disk.attach",pc.id,{diskId:disks[1]});apply("storage.disk.attach",pc.id,{diskId:disks[2]});assert.equal(observe().failed,true);assert.equal(files(a,pc,"D:").success,false);
 const old=a.exportState();assert.equal(send("storage.raid.remove",pc.id,{raidId:raid,confirmLoss:false}).code,"confirmation_required");assert.deepEqual(a.exportState(),old);
 apply("storage.raid.remove",pc.id,{raidId:raid,confirmLoss:true});assert.equal(observe(),undefined);assert.ok(a.exportState().modules.registry.storageLayout.volumes.some(x=>x.id===volume.id));assert.deepEqual(files(a,pc2,"F:").files,["doc.txt"]);
});
test("V29 host : droits USB circonscrits, restauration atomique et fichier autonome",()=>{
 const {scenario,pc,pc2,mfc}=fixture(),scope={studentId:"eleve",tpId:"storage-v29"};
 let actorId="admin";
 const initialUsers={format:"r2d3-users",version:1,nextId:3,services:[],users:[
  {id:"user-1",firstName:"Utilisateur",lastName:"Test",active:true,supportLevel:0,serviceIds:[],assetIds:[pc.id],accountRefs:[]},
  {id:"user-2",firstName:"Technicien",lastName:"Test",active:true,supportLevel:1,serviceIds:[],assetIds:[],accountRefs:[]}
 ]};
 const create=(scenario)=>createFunctionalHost({scenario,scope,storageV29:true,authoring:true,initialUsers,d3:{systemActors:[{id:"admin"}]},clock:()=>new Date().toISOString(),getContext:()=>({actorId,provenance:"student"}),can:()=>actorId==="admin"||actorId==="user-2",canUseUsb:(action,id,ctx)=>ctx.actorId==="user-1"&&[pc.id,mfc.id].includes(id)});
 const b=create(scenario);
 try{
  const {send,apply}=sender(()=>b.assembly),first=reserve(b.assembly);
  actorId="user-1";
  assert.equal(send("storage.usb.mount",pc2.id,{spaceId:first,portId:port(pc2)}).code,"forbidden");
  assert.equal(send("component.add",pc.id,{kind:"disk",info:{capaciteGo:1000}}).code,"forbidden");
  assert.equal(send("storage.file.write",pc.id,{letter:"D:",file:"non.txt"}).code,"forbidden");
  assert.equal(send("storage.raid.rebuild.tick",pc.id,{raidId:"raid-1",step:2}).code,"forbidden");
  apply("storage.usb.mount",mfc.id,{spaceId:first,portId:port(mfc)});
  assert.equal(send("scan.submit",mfc.id,{destination:"smb",path:"abc",document:"non.pdf"}).code,"forbidden");
  apply("scan.submit",mfc.id,{destination:"usb_key",spaceId:first,document:"oui.pdf"});
  apply("storage.usb.remove",mfc.id,{spaceId:first});apply("storage.usb.mount",pc.id,{spaceId:first,portId:port(pc)});
  apply("storage.file.write",pc.id,{letter:"E:",file:"oui.txt"});assert.deepEqual(files(b.assembly,pc,"E:").files,["oui.pdf","oui.txt"]);
  assert.throws(()=>b.exportState(),/autorisé/);
  actorId="user-2";apply("storage.usb.remove",pc.id,{spaceId:first});
  actorId="admin";const raw=exportAutonomousPark(b,scenario),original=b.exportState();
  assert.ok(raw.autonomous.definition.storage.spaces.every(s=>s.files.length===0));
  assert.deepEqual(raw.assembly.modules.storage.spaces.find(k=>k.id===first).files,["oui.pdf","oui.txt"]);
  const bad=structuredClone(raw);bad.assembly.modules.storage.usbReserveId="absent";assert.throws(()=>b.restore(bad));assert.deepEqual(b.exportState(),original);
  const wrongDefinition=structuredClone(raw);wrongDefinition.autonomous.definition.storage.spaces.pop();assert.throws(()=>autonomousDefinition(wrongDefinition));
  const {scenario:restored,initialAssembly}=preparePark({mode:"import",raw,storageV29:true},{scenario:autonomousDefinition(raw)});
  assert.deepEqual(initialAssembly,original.assembly);
  const second=create(restored);try{second.restore(raw);assert.deepEqual(exportAutonomousPark(second,restored),raw);}finally{second.destroy();}
  actorId="admin";b.users.setActive("user-1",false);actorId="user-1";
  assert.equal(send("storage.usb.mount",pc.id,{spaceId:reserve(b.assembly),portId:port(pc)}).code,"forbidden");
 }finally{b.destroy();}
});
