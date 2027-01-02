import {modeCode,profileFor,validSettings,duplexName} from "./brother-driver.js";
import {protect,validVerifier} from "./print-kdf.js?v=1";
import {drivers,validPort} from "./windows-printers-v1.js";

export const fresh=()=>({running:true,startup:"auto",next:1,paused:[],jobs:[]});
const unique=a=>Array.isArray(a)&&new Set(a).size===a.length;
const positive=n=>Number.isSafeInteger(n)&&n>0;
const text=s=>typeof s==="string"&&s.trim().length>0&&s.length<=120&&!/[\x00-\x1f]/.test(s);
const shape=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).sort().join(" ")===keys.split(" ").sort().join(" ");
const asset=id=>typeof id==="string"&&/^asset-\d+$/.test(id);
const modes=["auto","delayed","manual","disabled"];
const active=j=>!["printed","cancelled","transferred"].includes(j.status);
const summary=j=>({jobId:j.jobId,status:j.status,reason:j.reason,test:j.test});
export const secureDriver=driver=>[drivers[0],drivers[1]].includes(driver);
export const colorDriver=driver=>[drivers[1],drivers[2]].includes(driver);
const validMode=(mode,driver)=>mode==="mono"||mode==="color"&&colorDriver(driver)||mode==="auto"&&driver===drivers[1];
export const resolvedMode=o=>o?.mode==="auto"?o.contentMode:o?.mode;
export const validDocumentRef=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
const proofOptions=j=>j.options?{
 ...(j.options.documentRef?{documentRef:j.options.documentRef}:{}),
 ...("preferenceMode" in j.options?{preferenceMode:j.options.preferenceMode,contentMode:j.options.contentMode}:{}),requestedMode:j.options.mode,modeOrigin:j.options.origin,protected:j.options.protected,duplex:j.options.duplex}:{};
function validJob(j,s,local){
 const o=j.options;
 if(Object.hasOwn(j,"options")){
  const legacy=shape(o,"mode origin protected duplex driver");
  const ref=o&&Object.hasOwn(o,"documentRef");
  if(ref&&(j.test||!validDocumentRef(o.documentRef)))return false;
  if(legacy?o.mode==="auto":!shape(o,"mode origin protected duplex driver preferenceMode contentMode"+(ref?" documentRef":""))||
    !validMode(o.preferenceMode,o.driver)||![null,"color","mono"].includes(o.contentMode)||
    o.origin==="driver"&&o.mode!==o.preferenceMode||j.test&&o.contentMode!==null)return false;
  if(!validMode(o.mode,o.driver)||!drivers.includes(o.driver)||typeof o.protected!=="boolean"||
    !["driver","job","test"].includes(o.origin)||j.test!==(o.origin==="test")||
    j.test&&(o.mode!=="mono"||o.protected)||o.protected&&!secureDriver(o.driver)||
    !["Recto simple","Recto verso, bord long","Recto verso, bord court"].includes(o.duplex))return false;
 }
 if((active(j)&&!!o?.protected)!==Object.hasOwn(j,"verifier")||Object.hasOwn(j,"verifier")&&!validVerifier(j.verifier))return false;
 if(!shape(j,"id jobId name pages test status reason sent receipt"+(o?" options":"")+(j.settings?" settings":"")+(j.verifier?" verifier":""))||!positive(j.id)||!positive(j.jobId)||j.jobId>=s.next||
    !text(j.name)||!positive(j.pages)||j.pages>9999||typeof j.test!=="boolean"||j.test&&j.pages!==1||
    !["queued","processing","paused","blocked","printed","cancelled","transferred"].includes(j.status)||
    (j.status==="blocked"?!text(j.reason):j.reason!==null)||!Number.isFinite(Date.parse(j.sent))||
    active(j)&&!local?.devices.some(d=>d.id===j.id))return false;
 if(j.settings&&(!validSettings(j.settings,profileFor(o?.driver))||modeCode(j.settings.mode)!==o.mode||
   j.settings.secure!==o.protected||duplexName(j.settings)!==o.duplex||j.test))return false;
 const r=j.receipt;
 if(j.status==="transferred"&&!o?.protected)return false;
 return j.status!=="printed"&&j.status!=="transferred"&&!(j.status==="cancelled"&&r&&o?.protected)?r===null:shape(r,"printerId nativeId model driver endpoint computer installation completed")&&
 asset(r.printerId)&&/^job-[1-9][0-9]*$/.test(r.nativeId)&&text(r.model)&&drivers.includes(r.driver)&&validPort(r.endpoint)&&
 text(r.computer)&&text(r.installation)&&(j.status==="printed"?Number.isFinite(Date.parse(r.completed)):r.completed===null);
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
   if(!native||(j.status==="printed"?native.status!=="imprime":j.status==="cancelled"?native.status!=="annule":!["en_attente","en_cours","erreur"].includes(native.status))||
      j.options&&(resolvedMode(j.options)!==native.printMode||j.options.protected!==!!native.security||(!j.test&&j.options.driver!==j.receipt.driver))||
      native.sourceAssetId!==pc||native.document!==j.name||native.pages!==j.pages||receipts.has(native))invalid();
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
export function operate({state,local,pc,op,p,identify,deliver,computer,now,contentMode=null,documentRef}){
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
  const settings=!test&&(p.settings??d.prefs.brother);
  const preferenceMode=modeCode(d.prefs.mode);
  const secure=!test&&(p.secure??d.prefs.brother?.secure??false);
  if(p.settings!==undefined&&(test||!validSettings(p.settings,profileFor(d.driver))||
    modeCode(p.settings.mode)!==(p.mode??preferenceMode)||p.settings.secure!==secure))
   return fail("invalid_preferences","Paramètres du pilote incorrects.");
  if((test&&p.secure===true)||(p.secure!==undefined&&typeof p.secure!=="boolean")||(secure?(test||!secureDriver(d.driver)||typeof p.pin!=="string"||!/^\d{4}$/.test(p.pin)):p.pin!==undefined))
   return fail("invalid_pin","Vérifiez le pilote et le code à quatre chiffres.");
  if(p.mode!==undefined&&(test||!validMode(p.mode,d.driver)))
   return fail("invalid_print_mode","Mode couleur indisponible.");
  const options={...(!test&&validDocumentRef(documentRef)?{documentRef}:{}),driver:d.driver,mode:test?"mono":p.mode??preferenceMode,preferenceMode,contentMode:test?null:contentMode,
   origin:test?"test":p.mode===undefined?"driver":"job",protected:secure,duplex:test?"Recto simple":settings?duplexName(settings):d.prefs.duplex};
  if(!text(name)||!positive(pages)||pages>9999)return fail("invalid_document","Document ou nombre de pages invalide.");
  if(jobs.length>=48||s.jobs.length>=256&&s.jobs.every(active)||!positive(s.next+1))return fail("queue_full","File d’impression pleine.");
  const found=identify(endpoint);
  if(found.device){
   proof.device=found.device;
   if(!compatible(d.driver,found.device))return fail("incompatible_driver","Ce pilote ne permet pas d’imprimer sur ce périphérique.");
  }
  if(s.jobs.length>=256)s.jobs.splice(s.jobs.findIndex(j=>!active(j)),1);
  const j={id:d.id,jobId:s.next++,name:name.trim(),pages,test,status:"queued",reason:null,sent:now,receipt:null,options};
  if(settings)j.settings={...settings,secure,mode:options.mode==="color"?"Couleur":options.mode==="auto"?"Auto":"Mono"};
  if(secure)j.verifier=protect(p.pin);
  Object.assign(proof,proofOptions(j));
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
   if(p.action==="cancel")delete j.verifier;
   j.status=p.action==="pause"?"paused":p.action==="cancel"?"cancelled":"queued";j.reason=null;
  }
  return change("jobs_changed",before,selected.map(summary),{scope,action:p.action});
 }
 const j=queueHead(s,d.id);
 if(op!=="advance"||!j||p.jobId!==j.jobId)return fail("no_work","Aucun travail disponible.");
 const before=summary(j),found=identify(endpoint);
 Object.assign(proof,proofOptions(j),{automatic:true,jobId:j.jobId,test:j.test,endpoint,driver:d.driver,device:found.device??null});
 let reason=!found.device?found.code:!compatible(d.driver,found.device)?"incompatible_driver":null;
 // La page de test Windows peut repartir avec le pilote corrigé. Les documents gardent leur billet initial.
 if(!reason&&!j.test&&j.options&&j.options.driver!==d.driver)reason="incompatible_driver";
 if(!reason&&j.options?.mode==="auto"&&!resolvedMode(j.options))reason="content_mode_unknown";
 if(!reason&&j.status==="processing"){
  const out=deliver(found,j,d);
  if(out.success){
   const held=out.code==="job_queued";
   j.status=held?"transferred":"printed";j.reason=null;
   delete j.verifier;
   j.receipt={printerId:found.device.assetId,nativeId:out.job.id,model:found.device.model,driver:d.driver,endpoint,computer,installation:d.name,completed:held?null:now};
   return change(held?"job_transferred":"job_printed",before,summary(j),{nativeId:out.job.id,...(!held&&j.options?{actualMode:out.job.printMode}:{})});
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
