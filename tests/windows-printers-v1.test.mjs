import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,installDesktopProfile,installMonochromePrinterProfile,installColorPrinterProfile,installColorMfcProfile} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {createWifiAccessPoint,configureWifiAp} from "../src/wifi-ap-v1.js";
import {addSwitchVlan,setSwitchAccessPort,setSwitchTrunkPort} from "../src/vlan-v1.js";
import {mediaCases,addTestSwitchPorts,usePrinterMedium,wireTestPorts} from "./assembly-test-media.mjs";
const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
import {fixture} from "./windows-spool-fixture.mjs";
import {createFunctionalHost} from "../src/functional-host-v26.js";
import {drivers} from "../src/windows-printers-v1.js";
import {initialUsers} from "./fixtures/diagnostic-product-v29.mjs";
const endpoint={ip:"192.168.10.12",number:9100,name:"IP_ancienne"};
function setup(){
 const f=fixture(),{scenario,pc}=f;
 let n=0,allow=true;
 const bank=createFunctionalHost({scenario,scope:{studentId:"test",tpId:"test"},initialUsers,
  can:action=>allow||action==="save.export",getContext:()=>({actorId:"user-1",provenance:"student"}),clock:()=>new Date().toISOString()});
 const a=bank.assembly;
 const send=(op,params={},targetId=pc.id,expectedRevision=a.getSnapshot().revision)=>a.dispatch({
  type:"winprint."+op,commandVersion:1,targetId,params,id:"wp-"+(++n),expectedRevision});
 const read=(targetId=pc.id)=>a.query({type:"winprint.state",targetId});
 const install=(ep=endpoint,name="Laser")=>send("install",{endpoint:ep,name,driver:drivers[2]});
 return {...f,bank,a,send,read,install,deny:()=>allow=false};
}
test("EVO033 : adresses, service TCP, mauvais pilote, identification sans impression",()=>{
 const {install,a,imp,pc,read,send,bank}=setup();
 assert.equal(a.query({type:"winprint.discovery",targetId:pc.id}).items.length,2);
 const initial=bank.exportState().assembly.modules.print;
 assert.equal(install({...endpoint,ip:"192.168.10.99"}).changed,true);
 assert.equal(read().devices[0],null);
 const config={id:1,driver:drivers[2],port:endpoint.name,ports:[endpoint]};
 assert.equal(send("probe",{endpoint:{...endpoint,number:9101}}).result.success,false);
 assert.equal(send("properties",config).changed,true);
 assert.equal(read().devices[0].assetId,imp.id);
 assert.equal(read().state.devices[0].driver,drivers[2]);
 assert.equal(send("properties",config).changed,false);
 assert.deepEqual(bank.exportState().assembly.modules.print,initial);
 const rows=bank.exportState().pedagogicalTrace.entries;
 assert.equal(rows[1].outcome.status,"echouee");
 assert.equal(rows[1].r2.detail033.identification.port,9101);
 assert.equal(rows[2].r2.detail033.before.installation.endpoint.ip,"192.168.10.99");
 assert.equal(rows[2].r2.detail033.after.installation.endpoint.ip,endpoint.ip);
 assert.equal(rows[3].r2.detail033.changed,false);
 a.dispatch({commandVersion:1,id:"stop",type:"print.setEnabled",targetId:imp.id,params:{enabled:false}});
 assert.equal(send("probe",{endpoint}).result.code,"service_disabled");
 assert.equal(read().devices[0],null);
});
test("EVO033 : isolation, consultation, reprise, refus, anciennes copies",()=>{
 const {install,read,pc2,pc,bank,send,deny}=setup();
 const old=bank.exportState();
 assert.equal(old.assembly.modules.windowsPrinters,undefined);
 install();assert.equal(read(pc2.id).state.devices.length,0);
 assert.equal(send("view",{id:1,page:"ports"}).changed,false);
 const saved=bank.exportState();
 assert.equal(saved.pedagogicalTrace.entries.at(-1).r2.detail033.endpoint.name,endpoint.name);
 assert.equal(send("remove",{id:1},pc.id,0).code,"revision_conflict");
 assert.equal(send("remove",{id:1}).changed,true);
 bank.restore(saved);assert.equal(read().state.devices.length,1);
 bank.restore(old);assert.equal(read().state.devices.length,0);
 deny();assert.equal(install().code,"forbidden");
});
test("EVO033 : ports partagés, défaut automatique, préférences et validation",()=>{
 const {install,read,send}=setup();
 install();install(endpoint,"Laser 2");assert.equal(read().state.ports.length,1);
 assert.equal(send("properties",{id:1,driver:drivers[1],port:"autre",ports:[]}).code,"port_in_use");
 assert.equal(send("default",{id:2}).changed,true);
 assert.equal(send("automatic",{enabled:true}).changed,true);
 assert.equal(send("default",{id:1}).status,"rejected");
 assert.equal(install({...endpoint,ip:"256.0.0.1"},"Erreur").status,"rejected");
 const prefs={...read().state.devices[0].prefs,format:"A3"};
 assert.equal(send("preferences",{id:1,prefs}).status,"rejected");
 assert.equal(send("preferences",{id:1,prefs:{...prefs,format:"A4",orientation:"Paysage"}}).changed,true);
});
test("EVO033 : dernier usage unique, défaut manuel, absence de double attribution",()=>{
 const {install,read,send,pc,imp,mfc,a,bank}=setup();
 install();const ep={ip:"192.168.10.13",number:9100,name:"MFC"};
 install(ep,"Multifonction");
 let seq=0;
 const use=x=>a.dispatch({type:"print.submit",commandVersion:1,id:"submit-"+(++seq),targetId:x.id,
  params:{sourceAssetId:pc.id,sourcePortId:pc.ports[0].id,targetPortId:x.ports[0].id,document:"document.pdf",pages:1}});
 assert.equal(use(mfc).result.code,"job_queued");
 assert.equal(read().state.defaultId,1);
 assert.equal(read().state.lastId,2);
 send("automatic",{enabled:true});assert.equal(read().state.defaultId,2);
 use(imp);assert.equal(read().state.defaultId,1);
 const r=bank.exportState().pedagogicalTrace.entries.at(-1).r2;
 assert.equal(r.detail033.after.defaultId,1);assert.equal(r.detail295.status,"en_attente");
 install(ep,"Autre installation");use(mfc);assert.equal(read().state.defaultId,1);
});
test("EVO033 : aucune mutation sur sauvegarde incohérente et refus de port mal formé",()=>{
 const {bank,install,read,send,pc}=setup();
 install();
 const bad=bank.exportState();
 bad.assembly.modules.windowsPrinters[pc.id].devices[0].port="absent";
 assert.throws(()=>bank.restore(bad));
 assert.equal(read().state.devices[0].port,endpoint.name);
 for(const number of [0,65536,1.5,"9100"]){
  const r=send("properties",{id:1,port:endpoint.name,driver:drivers[0],ports:[{...endpoint,number}]});
  assert.equal(r.status,"rejected");
 }
 assert.equal(read().state.ports[0].number,9100);
});

function localQueue(){
 const f=fixture(),assembly=createAssembly({scenario:f.scenario});
 let n=0;
 const send=(op,params={},targetId=f.pc.id)=>assembly.dispatch({commandVersion:1,id:"b-"+(++n),type:"winprint."+op,targetId,params}).result;
 const read=()=>assembly.query({type:"winprint.state",targetId:f.pc.id}).spool;
 const advance=()=>send("advance",{id:1,jobId:assembly.query({type:"winprint.pending"}).items[0]?.jobId});
 const output=()=>assembly.query({type:"winprint.output",targetId:f.imp.id}).jobs;
 ok(send("install",{name:"Bureau",driver:drivers[3],endpoint}));
 return {...f,assembly,send,read,advance,output};
}
test("EVO033 B : file locale, portée, reprise, annulation et sortie physique",()=>{
 const {send,advance,output,read,pc,pc2,assembly,scenario}=localQueue();
 for(const name of ["Un","Deux"])ok(send("document",{id:1,name,pages:3}));
 const action=(jobId,action)=>send("job",{id:1,jobId,action});
 ok(action(1,"pause"));
 assert.equal(send("all",{id:1,action:"pause"}).detail033.scope,"collective");
 assert.equal(send("all",{id:1,action:"resume"}).detail033.after.length,2);
 assert.equal(action(2,"cancel").detail033.scope,"individual");
 assert.equal(advance().code,"job_processing");assert.equal(output().length,0);
 assert.equal(advance().code,"job_printed");
 assert.deepEqual(read().jobs.map(j=>j.status),["printed","cancelled"]);
 assert.equal(output().length,1);
 assert.equal(assembly.query({type:"winprint.state",targetId:pc2.id}).spool.jobs.length,0);
 const saved=assembly.exportState();
 assert.deepEqual(createAssembly({scenario,savedState:saved}).exportState().modules.windowsSpool,saved.modules.windowsSpool);
 saved.modules.windowsSpool.pcs[pc.id].jobs[0].receipt.nativeId="job-555";
 assert.throws(()=>createAssembly({scenario,savedState:saved}));
});
test("EVO033 B : spouleur arrêté, mode désactivé, pause, papier et vraie page de test",()=>{
 const {send,advance,output,imp,pc,read}=localQueue();
 const service=(action,mode)=>send("service",{action,mode});
 ok(service("stop"));ok(service("startup","disabled"));
 assert.equal(service("start").success,false);
 assert.equal(send("test",{id:1}).code,"spooler_stopped");
 ok(service("startup","manual"));ok(service("start"));ok(service("restart"));
 ok(send("pause",{id:1,paused:true}));ok(send("test",{id:1}));
 assert.equal(advance().success,false);
 ok(send("pause",{id:1,paused:false}));ok(send("paper",{available:false},imp.id));
 ok(advance());assert.equal(advance().code,"paper_empty");assert.equal(output().length,0);
 assert.equal(send("preview",{pc:pc.id,jobId:1},imp.id),undefined);
 ok(send("paper",{available:true},imp.id));ok(advance());ok(advance());
 assert.equal(read().jobs[0].receipt.printerId,imp.id);
 assert.equal(send("preview",{pc:pc.id,jobId:1},imp.id).detail033.nativeId,output()[0].receipt.nativeId);
});
test("EVO033 B : mauvais TCP puis pilote incompatible, identification indépendante",()=>{
 const {send,advance,output,imp,assembly,scenario,pc}=localQueue();
 const prop=(driver,number)=>send("properties",{id:1,driver,port:endpoint.name,ports:[{...endpoint,number}]});
 ok(prop(drivers[2],9101));ok(send("test",{id:1}));
 assert.equal(advance().code,"tcp_port_unavailable");
 assert.ok(send("network",{},imp.id).detail033.addresses.includes(endpoint.ip));
 ok(prop(drivers[2],9100));
 assert.equal(advance().code,"incompatible_driver");
 assert.equal(send("test",{id:1}).success,false);assert.equal(output().length,0);
 ok(prop(drivers[3],9100));ok(advance());ok(advance());
 assert.equal(output()[0].receipt.driver,drivers[3]);
 assert.notEqual(output()[0].receipt.model,drivers[2]);
 const saved=assembly.exportState();
 const restored=createAssembly({scenario,savedState:saved}).exportState();
 const page=restored.modules.windowsSpool.pcs[pc.id].jobs[0];
 assert.equal(page.options.driver,drivers[2]);
 assert.equal(page.receipt.driver,drivers[3]);
 assert.equal(page.options.mode,"mono");
});
test("R18 : un document en attente conserve le pilote initial après correction du port",()=>{
 const {send,advance,output,read}=localQueue();
 const configure=(driver,number)=>send("properties",{id:1,driver,port:endpoint.name,ports:[{...endpoint,number}]});
 ok(configure(drivers[2],9101));
 ok(send("document",{id:1,name:"image.png",mode:"color",pages:1}));
 assert.equal(advance().code,"tcp_port_unavailable");
 ok(configure(drivers[3],9100));
 assert.equal(advance().code,"incompatible_driver");
 assert.equal(read().jobs[0].options.mode,"color");
 assert.equal(output().length,0);
});

import {readPrintEvidence} from "../src/windows-print-evidence-v1.js";
test("B9 : les commandes collectives ne prouvent jamais un geste individuel",()=>{
 for(const mask of [0,1,2,3,4,7]){
  const {bank,send,pc,imp,install}=setup();
  try{
   send("install",{name:"Bureau",endpoint,driver:drivers[3]});
   for(const name of ["Un","Deux"])send("document",{id:1,name,pages:1});
   send("job",{id:1,action:"pause",jobId:1});
   const steps=["pause","resume","cancel"].map((action,i)=>({operation:"job",scope:"individual",jobId:[2,1,2][i],action}));
   for(const [i,{action,jobId}] of steps.entries()){
    if(mask&(1<<i))send("all",{id:1,action});else send("job",{id:1,jobId,action});
   }
   const trace=bank.exportState().pedagogicalTrace;
   const facts=readPrintEvidence(trace,{pc:pc.id,id:1,printerId:imp.id,steps});
   assert.equal(facts.procedure,mask===0);
  }finally{bank.destroy()}
 }
});
test("B6 B8 : ordre de consultation, dernière intervention et sortie native",()=>{
 const pc="asset-1",printerId="asset-2",id=1,trace={entries:[]};
 const evidence=()=>readPrintEvidence(trace,{pc,printerId,id,requireNetwork:true});
 function add(operation,data,targetId=pc){
  trace.entries.push({sequence:trace.entries.length+1,source:"assembly",action:"winprint."+operation,targetId,
   outcome:{status:"reussie"},r2:{detail033:{operation,id,changed:true,...data}}});
 }
 const prop=()=>add("properties",{after:{installation:{id}},identification:{success:true,device:{assetId:printerId},address:"192.168.10.12"}});
 const read=()=>add("network",{addresses:["192.168.10.12"],changed:false},printerId);
 prop();read();assert.equal(evidence().procedure,false);
 prop();assert.ok(evidence().priorRead);assert.equal(evidence().procedure,false);
 const complete=jobId=>add("advance",{automatic:true,jobId,test:true,after:{status:"printed"},device:{assetId:printerId},nativeId:"job-"+jobId});
 add("test",{jobId:1});complete(1);assert.equal(evidence().afterCorrection,true);assert.equal(evidence().procedure,true);
 add("service",{action:"stop"});add("service",{action:"start"});
 assert.equal(evidence().afterCorrection,false);assert.equal(evidence().test,null);
 add("test",{jobId:2});add("service",{action:"restart"});complete(2);assert.equal(evidence().afterCorrection,false);
 add("test",{jobId:3});complete(3);assert.equal(evidence().afterCorrection,true);
 trace.entries.at(-1).r2={v:1,limite:true};assert.equal(evidence().test,null);
});

test("EVO033 B : isolation des travaux existants, du PIN et des consommables",()=>{
 const {send,advance,output,assembly,pc,imp,read}=localQueue();
 let i=0;
 const native=(op,params={})=>assembly.dispatch({type:"print."+op,commandVersion:1,id:"native-"+(++i),targetId:imp.id,params}).result;
 const request={sourceAssetId:pc.id,sourcePortId:pc.ports[0].id,targetPortId:imp.ports[0].id,document:"Autre document",pages:1};
 ok(native("submit",{...request,secure:true,pin:"1273"}));
 ok(native("submit",request));ok(send("test",{id:1}));ok(advance());
 assert.equal(advance().code,"printer_busy");
 assert.equal(output().length,0);
 assert.equal(assembly.query({type:"print.jobs",targetId:imp.id}).jobs[1].status,"en_attente");
 ok(native("advance"));ok(native("advance"));
 ok(native("setConsumables",{levels:{toner:0,drum:100}}));
 ok(advance());assert.equal(advance().code,"consumable_empty");
 assert.equal(output().length,0);
 ok(native("setConsumables",{levels:{toner:100,drum:100}}));ok(advance());ok(advance());
 const jobs=assembly.query({type:"print.jobs",targetId:imp.id}).jobs;
 assert.equal(jobs.length,3);assert.equal(jobs[0].security.released,false);
 assert.equal(output()[0].receipt.nativeId,jobs[2].id);
 assert.ok(!JSON.stringify(read()).includes('"pin"'));
});
test("EVO033 B : ancienne copie, arrêt du service, travail conservé et refus de progression par l’élève",()=>{
 const {bank,pc,send,read}=setup();
 try{
  const old=bank.exportState();assert.ok(!old.assembly.modules.windowsSpool);
  send("install",{name:"Bureau",endpoint,driver:drivers[3]});
  send("test",{id:1});
  assert.equal(send("advance",{id:1,jobId:1}).status,"rejected");
  send("service",{action:"stop"});
  const saved=bank.exportState();bank.restore(saved);
  assert.equal(read().spool.jobs.length,1);assert.equal(read().spool.running,false);
  assert.equal(send("test",{id:1}).result.success,false);
  const proof=bank.exportState().pedagogicalTrace.entries.at(-1);
  assert.equal(proof.outcome.status,"echouee");assert.equal(proof.r2.detail033.test,true);
  bank.restore(old);assert.equal(read().spool.jobs.length,0);
  assert.ok(!bank.exportState().assembly.modules.windowsSpool);
 }finally{bank.destroy()}
});

test("B6 : une reproduction sans nouvelle page ne démontre pas la démarche",()=>{
 const pc="asset-1",printerId="asset-2",trace={entries:[]};
 const check=()=>readPrintEvidence(trace,{pc,id:1,printerId,requireFailure:true});
 const add=(operation,details={},status="reussie")=>trace.entries.push({sequence:trace.entries.length+1,source:"assembly",action:"winprint."+operation,targetId:pc,
  outcome:{status},r2:{detail033:{operation,id:1,changed:status==="reussie",...details}}});
 const print=jobId=>{add("test",{jobId});add("advance",{automatic:true,jobId,test:true,after:{status:"printed"},device:{assetId:printerId},nativeId:"job-"+jobId})};
 assert.equal(check().procedure,null);
 add("test",{},"echouee");add("service",{action:"start"});print(1);
 assert.equal(check().procedure,true);
 add("service",{action:"stop"});add("test",{},"echouee");add("service",{action:"start"});
 assert.equal(check().procedure,false);assert.equal(check().test,null);
 print(2);assert.equal(check().procedure,true);
});

test("EVO033 B : mode de démarrage au retour de l’alimentation",()=>{
 const {pc,assembly,send,read}=localQueue();
 let serial=0;
 const power=poweredOn=>assert.equal(assembly.dispatch({commandVersion:1,id:"power-"+(++serial),targetId:pc.id,type:"asset.power.set",params:{poweredOn}}).status,"applied");
 for(const mode of ["manual","disabled","auto","delayed"]){
  ok(send("service",{action:"startup",mode}));
  power(false);power(true);
  assert.equal(read().running,mode==="auto"||mode==="delayed");
 }
});
