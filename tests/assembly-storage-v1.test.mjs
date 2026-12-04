import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,installDesktopProfile,installColorMfcProfile} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
function fixture(){
 const r=createAssetRegistry(),p=installDesktopProfile(r).profile,m=installColorMfcProfile(r).profile;
 ok(r.addPortGroup(p.id,{type:"usb-a",prefix:"USB",start:1,count:2}));
 ok(r.addPortGroup(m.id,{type:"usb-a",prefix:"USB",start:1,count:1}));
 const pc=r.createAsset(p.id,{name:"PC01"}).asset,pc2=r.createAsset(p.id,{name:"PC02"}).asset;
 const mfc=r.createAsset(m.id,{name:"MFC01"}).asset,mfc2=r.createAsset(m.id,{name:"MFC02"}).asset;
 const disk=r.addAssetComponent(pc.id,"disk",{type:"SSD NVMe",capaciteGo:1000}).component.id;
 const volume=(letter,startMB)=>{const v=r.applyStorageLayout(pc.id,"create",{supportId:disk,startMB,name:"Volume "+letter,capacity:1,unit:"Go"});ok(v);ok(r.setVolumeReader(pc.id,v.volume.id,letter));return v.volume.id;};
 const d=volume("D",0),f=volume("F",1000);
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a32a",scenarioVersion:"1",registry:r.exportState(),storage:{spaces:[{id:"usb-1",name:"Clé USB",type:"usb",files:["rapport.pdf"]}]}};
 return {scenario,pc,pc2,mfc,mfc2,d,f};
}
test("A3.2a : un support quatre équipements, lettre libre, refus atomiques et reprise",()=>{
 const {scenario,pc,pc2,mfc,mfc2,f}=fixture();let h=createAssembly({scenario}),n=0;
 const port=a=>a.ports.find(p=>p.type==="usb-a").id;
 const cmd=(type,targetId,params)=>h.dispatch({commandVersion:1,id:"u"+(++n),type,targetId,params});
 const apply=(type,targetId,params)=>{const r=cmd(type,targetId,params);assert.equal(r.status,"applied",JSON.stringify(r));ok(r.result);return r.result;};
 const reject=(type,targetId,params,code)=>{const before=h.exportState(),r=cmd(type,targetId,params);assert.equal(r.status,"rejected",JSON.stringify(r));if(code)assert.equal(r.code,code);assert.deepEqual(h.exportState(),before);};
 const mount=a=>apply("storage.usb.mount",a.id,{spaceId:"usb-1",portId:port(a)});
 const remove=a=>apply("storage.usb.remove",a.id,{spaceId:"usb-1"});
 const readers=a=>h.query({type:"storage.readers",targetId:a.id}).readers;
 const files=(a,letter)=>h.query({type:"storage.files",targetId:a.id,letter});
 const pristine=h.exportState();assert.equal(pristine.schemaVersion,5);
 const old=structuredClone(pristine);old.schemaVersion=3;delete old.modules.storage;delete old.modules.scan;
 assert.deepEqual(createAssembly({scenario,savedState:old}).exportState(),pristine);
 assert.equal(h.query({type:"storage.usb.list"}).spaces[0].mount,null);
 assert.equal(h.query({type:"storage.usb.list"}).spaces[0].files,undefined);
 mount(mfc);assert.equal(readers(mfc)[0].displayLetter,false);assert.deepEqual(files(mfc,"D:").files,["rapport.pdf"]);
 reject("storage.usb.mount",pc.id,{spaceId:"usb-1",portId:port(pc)},"already_mounted");
 reject("asset.remove",mfc.id,{},"usb_mounted");
 reject("cable.connect","registry",{fromPortId:port(mfc),toPortId:port(pc)},"port_unavailable");
 const cable=apply("cable.create","registry",{}).cable;
 reject("cable.attach",cable.id,{end:0,portId:port(mfc)},"port_unavailable");
 remove(mfc);assert.equal(files(mfc,"D:").success,false);
 mount(pc);assert.deepEqual(files(pc,"E:").files,["rapport.pdf"]);
 assert.equal(readers(pc).find(r=>r.type==="usb").letter,"E:");
 reject("storage.volume.setReader",pc.id,{volumeId:f,letter:"E"},"letter_in_use");
 remove(pc);mount(pc2);assert.deepEqual(files(pc2,"D:").files,["rapport.pdf"]);remove(pc2);
 mount(mfc2);assert.deepEqual(files(mfc2,"D:").files,["rapport.pdf"]);
 assert.deepEqual(h.exportState().modules.print,pristine.modules.print);
 assert.deepEqual(h.exportState().modules.network,pristine.modules.network);
 const saved=h.exportState();h=createAssembly({scenario,savedState:JSON.parse(JSON.stringify(saved))});assert.deepEqual(h.exportState(),saved);
 assert.equal(h.dispatch({commandVersion:1,id:"u"+n,type:"storage.usb.remove",targetId:mfc2.id,params:{spaceId:"usb-1"}}).code,"duplicate_command");
 assert.deepEqual(h.exportState(),saved);
 for(const mutate of [s=>delete s.modules.storage,s=>s.modules.storage.mounts[0].assetId="missing",s=>s.modules.storage.mounts[0].portId="missing",s=>s.modules.storage.spaces[0].id="other",s=>s.schemaVersion=3]){
  const bad=structuredClone(saved);mutate(bad);assert.throws(()=>createAssembly({scenario,savedState:bad}));
 }
 remove(mfc2);assert.equal(files(mfc2,"D:").success,false);mount(pc);assert.deepEqual(files(pc,"E:").files,["rapport.pdf"]);
 assert.equal(createAssembly({scenario}).query({type:"storage.usb.list"}).spaces[0].mount,null);
});

test("A3.3a : scan par deux MFC sur le même support, journal indépendant et transfert PC",()=>{
 const {scenario,pc,pc2,mfc,mfc2}=fixture();let h=createAssembly({scenario}),n=0;
 const cmd=(type,targetId,params)=>h.dispatch({commandVersion:1,id:"s"+(++n),type,targetId,params});
 const apply=(type,a,params)=>{const r=cmd(type,a.id,params);assert.equal(r.status,"applied",JSON.stringify(r));assert.equal(r.result.success,true,JSON.stringify(r));return r.result;};
 const mount=a=>apply("storage.usb.mount",a,{spaceId:"usb-1",portId:a.ports.find(p=>p.type==="usb-a").id});
 const remove=a=>apply("storage.usb.remove",a,{spaceId:"usb-1"});
 const scan=(a,document,code="scan_completed")=>{const r=cmd("scan.submit",a.id,{destination:"usb_key",spaceId:"usb-1",document});assert.equal(r.status,"applied",JSON.stringify(r));assert.equal(r.result.code,code);assert.equal(r.result.success,code==="scan_completed");return r;};
 const attempts=a=>h.query({type:"scan.attempts",targetId:a.id}).attempts;
 const files=(a,letter)=>h.query({type:"storage.files",targetId:a.id,letter}).files;
 const initial=h.exportState(),legacy=structuredClone(initial);legacy.schemaVersion=4;delete legacy.modules.scan;
 assert.deepEqual(createAssembly({scenario,savedState:legacy}).exportState(),initial);
 scan(mfc,"absent.pdf","usb_absent");
 mount(mfc);scan(mfc,"scan01.pdf");
 scan(mfc,"SCAN01.PDF","usb_file_exists");
 scan(mfc2,"ailleurs.pdf","usb_absent");
 const before=h.exportState();
 for(const params of [{destination:"smb",spaceId:"usb-1",document:"x.pdf"},{destination:"usb_key",spaceId:"missing",document:"x.pdf"},{destination:"usb_key",spaceId:"usb-1",document:"x.exe"}]){
  assert.equal(cmd("scan.submit",mfc.id,params).status,"rejected");assert.deepEqual(h.exportState(),before);
 }
 remove(mfc);mount(pc);assert.deepEqual(files(pc,"E:"),["rapport.pdf","scan01.pdf"]);remove(pc);
 mount(mfc2);apply("asset.update",mfc2,{info:{status:"Hors service"}});
 scan(mfc2,"offline.pdf","asset_offline");apply("asset.update",mfc2,{info:{status:"En service"}});
 apply("component.remove",mfc2,{kind:"scanner",componentId:"scanner-1"});scan(mfc2,"missing.pdf","scanner_missing");
 apply("component.add",mfc2,{kind:"scanner",info:{}});scan(mfc2,"scan02.pdf");
 remove(mfc2);mount(pc2);assert.deepEqual(files(pc2,"D:"),["rapport.pdf","scan01.pdf","scan02.pdf"]);
 assert.equal(attempts(mfc).length,3);assert.equal(attempts(mfc2).length,4);
 const saved=h.exportState();assert.equal(saved.schemaVersion,5);assert.ok(Object.values(saved.modules.scan).every(v=>!("storage" in v)));
 h=createAssembly({scenario,savedState:JSON.parse(JSON.stringify(saved))});assert.deepEqual(h.exportState(),saved);
 assert.deepEqual(files(pc2,"D:"),["rapport.pdf","scan01.pdf","scan02.pdf"]);
 for(const mutate of [s=>delete s.modules.scan,s=>s.modules.scan[mfc.id].storage=s.modules.storage,s=>s.modules.scan[mfc.id].nextScanId=99,s=>s.modules.scan[mfc.id]=null]){
  const bad=structuredClone(saved);mutate(bad);assert.throws(()=>createAssembly({scenario,savedState:bad}));
 }
});
