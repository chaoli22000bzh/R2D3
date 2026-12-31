import {drivers,validPort} from "./windows-printers-v1.js";

export const fresh=()=>({running:true,startup:"auto",next:1,paused:[],jobs:[]});
const unique=a=>Array.isArray(a)&&new Set(a).size===a.length;
const positive=n=>Number.isSafeInteger(n)&&n>0;
const text=s=>typeof s==="string"&&s.trim().length>0&&s.length<=120&&!/[\x00-\x1f]/.test(s);
const shape=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).sort().join(" ")===keys.split(" ").sort().join(" ");
const asset=id=>typeof id==="string"&&/^asset-\d+$/.test(id);
const modes=["auto","delayed","manual","disabled"];
const active=j=>!["printed","cancelled"].includes(j.status);
const summary=j=>({jobId:j.jobId,status:j.status,reason:j.reason,test:j.test});
function validJob(j,s,local){
 if(!shape(j,"id jobId name pages test status reason sent receipt")||!positive(j.id)||!positive(j.jobId)||j.jobId>=s.next||
    !text(j.name)||!positive(j.pages)||j.pages>9999||typeof j.test!=="boolean"||j.test&&j.pages!==1||
    !["queued","processing","paused","blocked","printed","cancelled"].includes(j.status)||
    (j.status==="blocked"?!text(j.reason):j.reason!==null)||!Number.isFinite(Date.parse(j.sent))||
    active(j)&&!local?.devices.some(d=>d.id===j.id))return false;
 const r=j.receipt;
 return j.status!=="printed"?r===null:shape(r,"printerId nativeId model driver endpoint computer installation completed")&&
 asset(r.printerId)&&/^job-[1-9][0-9]*$/.test(r.nativeId)&&text(r.model)&&drivers.includes(r.driver)&&validPort(r.endpoint)&&
 text(r.computer)&&text(r.installation)&&Number.isFinite(Date.parse(r.completed));
}
export function restoreSpool(raw,locals,registry,print){
 if(raw===undefined)return {version:1,pcs:{},emptyTrays:[]};
 const invalid=()=>{throw Error("Spouleur Windows invalide.")};
 if(!shape(raw,"version pcs emptyTrays")||raw.version!==1||!unique(raw.emptyTrays)||raw.emptyTrays.some(x=>!Object.hasOwn(print,x))||
    !raw.pcs||typeof raw.pcs!=="object"||Array.isArray(raw.pcs))invalid();
 const receipts=new Set();
 for(const [pc,s] of Object.entries(raw.pcs)){
  const local=locals[pc];
  if(!asset(pc)||!registry.getAsset(pc)||!shape(s,"running startup next paused jobs")||
     typeof s.running!=="boolean"||!modes.includes(s.startup)||!positive(s.next)||
     !unique(s.paused)||s.paused.some(i=>!local?.devices.some(d=>d.id===i))||
     !Array.isArray(s.jobs)||s.jobs.length>256||!s.jobs.every(j=>validJob(j,s,local))||
     !unique(s.jobs.map(j=>j.jobId))||!unique(s.jobs.filter(j=>j.status==="processing").map(j=>j.id)))invalid();
  for(const j of s.jobs)if(j.receipt&&print[j.receipt.printerId]){
   const native=print[j.receipt.printerId].jobs.find(x=>x.id===j.receipt.nativeId);
   if(native?.status!=="imprime"||native.sourceAssetId!==pc||native.document!==j.name||native.pages!==j.pages||receipts.has(native))invalid();
   receipts.add(native);
  }
 }
 return structuredClone(raw);
}
export function compatible(driver,device){
 // Catalogue pédagogique. Aucun pilote ne détermine le modèle physique.
 if(driver===drivers[3])return true;
 const model=device.model.toLowerCase().replace(/[^a-z0-9]/g,"");
 const ref=["hll5210dn","hll8260cdw","c3826i",null,"mfcl5700dn","hll6410dn"][drivers.indexOf(driver)];
 return !!ref&&model.includes(ref);
}
export function queueHead(s,id){
 if(!s.running||s.paused.includes(id))return null;
 const ready=j=>j.id===id&&active(j)&&j.status!=="paused";
 return s.jobs.find(j=>ready(j)&&j.status==="processing")??s.jobs.find(ready);
}
export function operate({state,local,pc,op,p,identify,deliver,computer,now}){
 const s=structuredClone(state),d=local.devices.find(x=>x.id===p.id);
 const endpoint=d&&local.ports.find(t=>t.name===d.port);
 const proof={operation:op,pc,id:d?.id??null,changed:false};
 const result=(code,success=true,data={})=>({success,code,detail033:{...proof,...data},state:s});
 const fail=(code,message)=>({...result(code,false),message});
 const change=(code,before,after,data={})=>result(code,true,{before,after,changed:true,...data});
 const service=()=>({running:s.running,startup:s.startup});
 if(op==="service"){
  const before=service();
  if(p.action==="startup"&&modes.includes(p.mode))s.startup=p.mode;
  else if(p.action==="stop"&&s.running)s.running=false;
  else if((p.action==="start"&&!s.running)||(p.action==="restart"&&s.running)){
   if(s.startup==="disabled")return fail("service_disabled","Le service est désactivé.");
   s.running=true;
  }else return fail("invalid_service","Commande de service indisponible.");
  if(p.action==="restart"||!s.running)for(const j of s.jobs)if(j.status==="processing")j.status="queued";
  if(p.action==="startup"&&before.startup===s.startup)return result("unchanged");
  return change("spooler_saved",before,service(),{action:p.action,scope:"computer"});
 }
 if(op==="inspect"&&["services","spooler","run"].includes(p.page))
  return result("viewed",true,{page:p.page,...service()});
 if(!d)return fail("no_installation","Imprimante introuvable.");
 const paused=s.paused.includes(d.id);
 const jobs=s.jobs.filter(j=>j.id===d.id&&active(j));
 if(op==="inspect"&&p.page==="queue")return result("viewed",true,{page:p.page,paused,running:s.running,count:jobs.length});
 if(op==="test"||op==="document"){
  const test=op==="test",name=test?"Page de test Windows":p.name,pages=test?1:p.pages;
  Object.assign(proof,{test,endpoint,driver:d.driver});
  if(!s.running)return fail("spooler_stopped","Le service Spouleur d’impression local n’est pas en cours d’exécution.");
  if(!text(name)||!positive(pages)||pages>9999)return fail("invalid_document","Document ou nombre de pages invalide.");
  if(jobs.length>=48||s.jobs.length>=256&&s.jobs.every(active)||!positive(s.next+1))return fail("queue_full","File d’impression pleine.");
  const found=identify(endpoint);
  if(found.device){
   proof.device=found.device;
   if(!compatible(d.driver,found.device))return fail("incompatible_driver","Ce pilote ne permet pas d’imprimer sur ce périphérique.");
  }
  if(s.jobs.length>=256)s.jobs.splice(s.jobs.findIndex(j=>!active(j)),1);
  const j={id:d.id,jobId:s.next++,name:name.trim(),pages,test,status:"queued",reason:null,sent:now,receipt:null};
  s.jobs.push(j);
  return change("windows_queued",null,summary(j),{jobId:j.jobId,pages});
 }
 if(!s.running)return fail("spooler_stopped","Le spouleur est arrêté.");
 if(op==="pause"){
  if(typeof p.paused!=="boolean"||paused===p.paused)return fail("invalid_pause","État de la file inchangé.");
  if(paused)s.paused=s.paused.filter(id=>id!==d.id);else s.paused.push(d.id);
  return change("queue_changed",{paused},{paused:p.paused},{scope:"queue"});
 }
 if(op==="job"||op==="all"){
  const batch=op==="all",scope=batch?"collective":"individual";
  const selected=jobs.filter(j=>(batch||j.jobId===p.jobId)&&
   (p.action==="pause"?j.status!=="paused":p.action==="resume"?j.status==="paused":p.action==="cancel"||!batch&&p.action==="restart"));
  if(!selected.length)return fail("job_unavailable","Aucun document concerné.");
  const before=selected.map(summary);
  for(const j of selected){
   j.status=p.action==="pause"?"paused":p.action==="cancel"?"cancelled":"queued";j.reason=null;
  }
  return change("jobs_changed",before,selected.map(summary),{scope,action:p.action});
 }
 const j=queueHead(s,d.id);
 if(op!=="advance"||!j||p.jobId!==j.jobId)return fail("no_work","Aucun travail disponible.");
 const before=summary(j),found=identify(endpoint);
 Object.assign(proof,{automatic:true,jobId:j.jobId,test:j.test,endpoint,driver:d.driver,device:found.device??null});
 let reason=!found.device?found.code:!compatible(d.driver,found.device)?"incompatible_driver":null;
 if(!reason&&j.status==="processing"){
  const out=deliver(found,j,d);
  if(out.success){
   j.status="printed";j.reason=null;
   j.receipt={printerId:found.device.assetId,nativeId:out.job.id,model:found.device.model,driver:d.driver,endpoint,computer,installation:d.name,completed:now};
   return change("job_printed",before,summary(j),{nativeId:out.job.id});
  }
  reason=out.code;
 }
 if(reason){
  if(j.reason===reason)return result("still_blocked",false);
  j.reason=reason;j.status="blocked";
  return {...change(reason,before,summary(j)),success:false};
 }
 j.status="processing";j.reason=null;
 return change("job_processing",before,summary(j));
}
