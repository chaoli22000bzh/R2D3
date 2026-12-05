import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,installMonochromePrinterProfile,installColorMfcProfile} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {mediaCases,addTestSwitchPorts,usePrinterMedium,wireTestPorts} from "./assembly-test-media.mjs";
const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
function fixture(pcMedium="ethernet-rj45",printerMedium="ethernet-rj45"){
 const r=createAssetRegistry(),pcProfile=r.createProfile("PC").profile,swProfile=r.createProfile("Switch simple").profile;
 ok(r.addPortGroup(pcProfile.id,{type:pcMedium,prefix:"LAN",start:1,count:2}));
 addTestSwitchPorts(r,swProfile,[pcMedium,pcMedium,printerMedium,printerMedium]);
 ok(r.setProfileNetworkCapability(swProfile.id,"ethernet-switching",true));
 const pc=r.createAsset(pcProfile.id,{name:"PC01"}).asset,pc2=r.createAsset(pcProfile.id,{name:"PC02"}).asset;
 const imp=r.createAsset(usePrinterMedium(r,installMonochromePrinterProfile(r).profile,printerMedium).id,{name:"IMP01"}).asset;
 const mfc=r.createAsset(usePrinterMedium(r,installColorMfcProfile(r).profile,printerMedium).id,{name:"MFC01"}).asset,sw=r.createAsset(swProfile.id,{name:"SW"}).asset;
 const assets=[pc,pc2,imp,mfc],cables=assets.map((a,i)=>{
  ok(r.setAssetInterfaceIpv4(a.id,a.ports[0].id,{mode:"static",status:"connected",address:"192.168.10."+(10+i),prefix:24,gateway:null,dns:[]}));
  return wireTestPorts(r,a.ports[0],sw.ports[i]);
 });
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a31a",scenarioVersion:"1",registry:r.exportState()};
 return {scenario,pc,pc2,imp,mfc,cables};
}
for(const [medium,pcMedium,printerMedium] of mediaCases)test("A3.1a : files indépendantes, réseau commun, PIN, consommables et restauration — "+medium,()=>{
 const f=fixture(pcMedium,printerMedium),{scenario,pc,pc2,imp,mfc,cables}=f;let h=createAssembly({scenario}),n=0;
 const raw=(type,targetId,params)=>h.dispatch({commandVersion:1,id:"p"+(++n),type,targetId,params});
 const apply=(type,targetId,params)=>{const a=raw(type,targetId,params);assert.equal(a.status,"applied",JSON.stringify(a));return a.result;};
 const jobs=a=>h.query({type:"print.jobs",targetId:a.id}).jobs;
 const journal=a=>h.query({type:"print.journal",targetId:a.id}).entries;
 const submit=(from,to,extra={})=>apply("print.submit",to.id,{sourceAssetId:from.id,sourcePortId:from.ports[0].id,targetPortId:to.ports[0].id,document:"rapport.pdf",pages:2,...extra});
 assert.equal(h.exportState().schemaVersion,3);
 const old=h.exportState();old.schemaVersion=2;delete old.modules.print;assert.deepEqual(createAssembly({scenario,savedState:old}).exportState(),h.exportState());
 assert.equal(raw("print.submit",imp.id,{sourceAssetId:pc.id,document:"x.pdf",pages:1}).status,"rejected");
 ok(submit(pc,imp,{secure:true,pin:"0123"}));ok(submit(pc2,mfc,{printMode:"color"}));
 assert.equal(jobs(imp).length,1);assert.equal(jobs(mfc).length,1);assert.equal(jobs(imp)[0].security.pin,undefined);
 const untouched=structuredClone(jobs(mfc));
 apply("cable.detach",cables[0].id,{end:1});
 assert.equal(submit(pc,imp).success,false);assert.equal(jobs(imp).length,1);assert.equal(journal(imp).at(-1).success,false);
 assert.equal(submit(pc,imp,{sourcePortId:pc.ports[1].id}).success,false);
 ok(apply("print.release",imp.id,{jobId:"job-1",pin:"0123"}));
 const processing=apply("print.advance",imp.id,{});ok(processing);assert.equal(processing.job.security.pin,undefined);
 ok(apply("asset.update",imp.id,{info:{status:"Hors service"}}));assert.equal(jobs(imp)[0].status,"erreur");
 ok(apply("asset.update",imp.id,{info:{status:"En service"}}));ok(apply("print.retry",imp.id,{jobId:"job-1"}));
 ok(apply("print.setConsumables",imp.id,{levels:{toner:0,drum:100}}));assert.equal(apply("print.advance",imp.id,{}).code,"consumable_empty");
 ok(apply("print.setConsumables",imp.id,{levels:{toner:100,drum:100}}));ok(apply("print.advance",imp.id,{}));ok(apply("print.advance",imp.id,{}));assert.equal(jobs(imp)[0].status,"imprime");
 assert.deepEqual(jobs(mfc),untouched);
 ok(apply("print.setEnabled",mfc.id,{enabled:false}));assert.equal(submit(pc2,mfc).code,"service_disabled");assert.equal(jobs(mfc).length,1);
 const saved=h.exportState();h=createAssembly({scenario,savedState:JSON.parse(JSON.stringify(saved))});assert.deepEqual(h.exportState(),saved);
 assert.equal(h.dispatch({commandVersion:1,id:"p"+n,type:"print.submit",targetId:mfc.id,params:{}}).code,"duplicate_command");
 assert.deepEqual(h.exportState(),saved);
 for(const mutate of [s=>delete s.modules.print,s=>delete s.modules.print[imp.id],s=>s.modules.print[imp.id].printerAssetId=mfc.id,s=>s.schemaVersion=2]){
  const bad=structuredClone(saved);mutate(bad);assert.throws(()=>createAssembly({scenario,savedState:bad}));
 }
 assert.equal(createAssembly({scenario}).query({type:"print.jobs",targetId:imp.id}).jobs.length,0);
});
test("A3.1a : cycle de vie des instances et conservation des autres files",()=>{
 const {scenario,pc,imp,mfc}=fixture();const h=createAssembly({scenario});let n=0;
 const cmd=(type,targetId,params)=>{const r=h.dispatch({commandVersion:1,id:"c"+(++n),type,targetId,params});assert.equal(r.status,"applied",JSON.stringify(r));return r.result;};
 ok(cmd("print.submit",imp.id,{sourceAssetId:pc.id,sourcePortId:pc.ports[0].id,targetPortId:imp.ports[0].id,document:"a.pdf",pages:1}));
 const prior=h.exportState().modules.print[imp.id];
 const created=cmd("asset.create","registry",{profileId:mfc.profileId,info:{name:"MFC02"}}).asset;
 assert.equal(h.query({type:"print.jobs",targetId:created.id}).jobs.length,0);
 assert.deepEqual(h.exportState().modules.print[imp.id],prior);
 cmd("asset.remove",created.id,{});
 assert.equal(h.query({type:"print.jobs",targetId:created.id}).status,"unavailable");
 assert.deepEqual(h.exportState().modules.print[imp.id],prior);
});
