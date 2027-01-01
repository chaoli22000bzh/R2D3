import {protect,matches,validVerifier} from "./print-kdf.js?v=1";
import {nativeProfileName} from "./profile-kind-v28.js?v=28.1";
import {createDeviceJournal} from "./device-journal-v1.js";
/* Impression réseau pédagogique V1 : travaux fictifs, port RAW TCP 9100.
 * Aucune socket réelle, aucun pilote ni moteur de rendu papier.
 * La continuité L2/IPv4 provient des moteurs réseau partagés.
 */
import {ethernetPortReachable,observeEthernetNetworkPing} from "./ethernet-switching-v1.js";

const copy=v=>JSON.parse(JSON.stringify(v));
const error=(code,message)=>({success:false,code,message});
const validName=n=>typeof n==="string"&&n.trim().length>0&&n.trim().length<=120;
const validPin=pin=>typeof pin==="string"&&/^\d{4}$/.test(pin);
const validPrintMode=m=>m===undefined||["mono","color"].includes(m);
const isColor=j=>j.printMode==="color";
const securePending=j=>j.security?.released===false;
const orderOf=(j,index)=>j.readyOrder??index;
const validJob=j=>!!j&&(j.interrupting===undefined||j.interrupting===true&&["en_cours","erreur"].includes(j.status))&&typeof j.id==="string"&&/^job-[1-9]\d*$/.test(j.id)&&
 typeof j.sourceAssetId==="string"&&j.sourceAssetId.length>0&&
 validName(j.document)&&Number.isInteger(j.pages)&&j.pages>=1&&j.pages<=9999&&validPrintMode(j.printMode)&&
 ["en_attente","en_cours","imprime","erreur","annule"].includes(j.status)&&
 (j.error===null||typeof j.error==="string")&&
 (j.readyOrder===undefined||j.readyOrder===null||Number.isSafeInteger(j.readyOrder)&&j.readyOrder>=0)&&
 (j.security===undefined||j.security&&typeof j.security.released==="boolean"&&(j.security.released||validPin(j.security.pin)||validVerifier(j.security.verifier))&&
  (!securePending(j)||j.status==="en_attente"&&j.readyOrder===null))&&
 (j.security!==undefined||j.readyOrder!==null);
function ethernetInterface(asset){
 const ports=asset?.ports?.filter(p=>["ethernet-rj45","ethernet-fibre"].includes(p.type))??[];
 if(ports.length!==1)return null;
 const port=ports[0];
 return {port,ipv4:asset.interfaceIpv4?.[port.id]??null};
}
function reachable(registry,sourceId,printerId){
 const source=registry.getAsset(sourceId),printer=registry.getAsset(printerId);
 if(!source||!printer)return error("asset_missing","PC ou imprimante introuvable.");
 if(sourceId===printerId)return error("invalid_source","Le PC source doit être distinct de l'imprimante.");
 if(source.status!=="En service"||printer.status!=="En service")
  return error("asset_offline","PC ou imprimante hors service.");
 const pc=ethernetInterface(source),imp=ethernetInterface(printer);
 if(!pc||!imp)return error("interface_missing","Un port Ethernet RJ45 par équipement est requis dans ce lot.");
 if(!ethernetPortReachable(registry,pc.port.id,imp.port.id))
  return error("no_ethernet_path","Aucune continuité Ethernet entre le PC et l'imprimante.");
 if(!pc.ipv4?.address||!imp.ipv4?.address||
    !Number.isInteger(pc.ipv4.prefix)||!Number.isInteger(imp.ipv4.prefix))
  return error("ipv4_missing","Adresse IPv4 du PC ou de l'imprimante absente.");
 const ips={
  [sourceId]:{address:pc.ipv4.address,prefix:pc.ipv4.prefix},
  [printerId]:{address:imp.ipv4.address,prefix:imp.ipv4.prefix}
 };
 const ping=observeEthernetNetworkPing(registry,sourceId,printerId,ips);
 if(ping.success!==true)return error("ipv4_unreachable","La communication IPv4 entre le PC et l'imprimante échoue.");
 return {success:true,code:"reachable"};
}
function validateState(v,printerId){
 if(!v||v.version!==1||v.printerAssetId!==printerId||typeof v.enabled!=="boolean"||
  !Number.isInteger(v.nextJobId)||v.nextJobId<1||
  !Array.isArray(v.jobs)||v.jobs.some(j=>!validJob(j)))throw Error("File d'impression invalide.");
 const ids=new Set(v.jobs.map(j=>j.id));
 if(ids.size!==v.jobs.length)throw Error("Identifiants de travaux dupliqués.");
 if(v.jobs.some(j=>Number(j.id.slice(4))>=v.nextJobId))throw Error("Compteur de travaux invalide.");
 if(v.jobs.filter(j=>j.status==="en_cours").length>1)throw Error("Plusieurs travaux en cours.");
 const orders=v.jobs.map((j,i)=>securePending(j)?null:orderOf(j,i)).filter(n=>n!==null);
 if(new Set(orders).size!==orders.length)throw Error("Ordre des travaux dupliqué.");
 return v;
}
export function createPrintServiceV1({registry,printerAssetId,saved,now,observeIpReachability}={}){
 if(!registry||typeof registry.getAsset!=="function")throw Error("Registre d'actifs requis.");
 const printer=registry.getAsset(printerAssetId);
 if(!printer||printer.name===" "||!printer.ports?.some(p=>["ethernet-rj45","ethernet-fibre","wifi"].includes(p.type)))
  throw Error("Imprimante réseau introuvable.");
 const printerType=nativeProfileName(registry.getProfile(printer.profileId));
 if(!["Imprimante laser monochrome","Imprimante laser couleur","Photocopieur multifonction laser couleur"].includes(printerType))
  throw Error("Profil d’imprimante laser requis.");
 const colorPrinter=["Imprimante laser couleur","Photocopieur multifonction laser couleur"].includes(printerType);
 const state=saved?validateState(copy(saved),printerAssetId):{
  version:1,printerAssetId,enabled:true,nextJobId:1,jobs:[]
 };
 for(const job of state.jobs)if(job.security){
  const {released,verifier,pin}=job.security;
  job.security=released?{released:true}:{released:false,verifier:validVerifier(verifier)?verifier:protect(pin)};
 }
 const journal=createDeviceJournal({saved:state.journal??[],now});
 let nextReadyOrder=Math.max(state.jobs.length,...state.jobs.map((j,i)=>securePending(j)?-1:orderOf(j,i)+1),0);
 // Même ensemble et même ordre pour le traitement et la preuve de priorité.
 const readyJobs=()=>state.jobs.map((job,index)=>({job,index}))
  .filter(({job})=>job.status==="en_attente"&&!securePending(job))
  .sort((a,b)=>orderOf(a.job,a.index)-orderOf(b.job,b.index));
 const getJobs=()=>state.jobs.map(j=>{
  const visible=copy(j);
  if(visible.security)visible.security={protected:true,released:j.security.released};
  return visible;
 });
 const view=()=>copy({...state,...(journal.exportState().length?{journal:journal.exportState()}: {})});
 function setEnabled(enabled){
  if(typeof enabled!=="boolean")return error("invalid_enabled","État du service incorrect.");
  state.enabled=enabled;
  return {success:true,code:enabled?"service_enabled":"service_disabled",enabled};
 }
 function submit({sourceAssetId,document,pages,secure=false,pin,printMode="mono"}={},verifier=null){
  if(!state.enabled)return error("service_disabled","Service TCP 9100 désactivé.");
  if(!validName(document)||!Number.isInteger(pages)||pages<1||pages>9999)
   return error("invalid_document","Nom de document ou nombre de pages incorrect.");
  if(typeof secure!=="boolean"||secure&&!(validPin(pin)||validVerifier(verifier))||!secure&&pin!==undefined)
   return error("invalid_pin","Code PIN requis : exactement quatre chiffres.");
  if(!["mono","color"].includes(printMode))return error("invalid_print_mode","Mode d’impression incorrect.");
  if(!colorPrinter&&printMode==="color")return error("color_unavailable","Cette imprimante ne prend pas en charge la couleur.");
  const observation=typeof observeIpReachability==="function"?observeIpReachability({sourceId:sourceAssetId,targetId:printerAssetId}):null;
  const network=typeof observeIpReachability!=="function"?reachable(registry,sourceAssetId,printerAssetId):observation?.status==="ok"&&observation.success===true?{success:true}:error("ipv4_unreachable",observation?.reason||"Communication IPv4 non confirmée.");
  if(!network.success)return network;
  const job={id:"job-"+state.nextJobId++,sourceAssetId,document:document.trim(),pages,status:"en_attente",error:null,
   readyOrder:secure?null:nextReadyOrder++,printMode};
  if(secure)job.security={verifier:verifier??protect(pin),released:false};
  state.jobs.push(job);
  return {success:true,code:"job_queued",job:getJobs().at(-1)};
 }
 function release(jobId,pin){
  const job=state.jobs.find(j=>j.id===jobId);
  if(!job||!job.security||job.security.released||job.status!=="en_attente")
   return error("not_protected","Aucun travail protégé en attente de ce code.");
  if(!validPin(pin)||!matches(pin,job.security.verifier))
   return error("incorrect_pin","Code PIN incorrect. Le document reste protégé.");
  job.security={released:true};
  job.readyOrder=nextReadyOrder++;
  return {success:true,code:"job_released",job:getJobs().find(j=>j.id===jobId)};
 }
 function syncPrinterState(){
  if(registry.getAsset(printerAssetId)?.status==="En service")
   return {success:true,code:"printer_ready"};
  const current=state.jobs.find(j=>j.status==="en_cours");
  if(current){
   current.status="erreur";
   current.error="Imprimante hors service.";
   return {success:false,code:"printer_offline",job:copy(current)};
  }
  return {success:false,code:"queue_paused",message:"Imprimante hors service : les travaux en attente sont conservés."};
 }
 function advance(){
  const printerState=syncPrinterState();
  if(!printerState.success)return printerState;
  const inProgress=state.jobs.find(j=>j.status==="en_cours");
  const candidates=readyJobs();
  const supplies=registry.getAsset(printerAssetId)?.printerConsumables??{toner:100,drum:100};
  const colorAvailable=!colorPrinter||["cyan","magenta","yellow"].every(k=>supplies[k]>0);
  const job=inProgress??candidates.find(x=>!isColor(x.job)||colorAvailable)?.job??candidates[0]?.job;
  if(!job){
   if(state.jobs.some(j=>j.status==="en_attente"&&securePending(j)))
    return error("pin_required","Les travaux restants attendent leur code PIN.");
   return error("queue_empty","Aucun travail en attente ou en cours.");
  }
  if(!state.enabled){
   if(job.status==="en_cours"){
    job.status="erreur";job.error="Service TCP 9100 arrêté pendant le traitement.";
    return {success:false,code:"service_disabled",job:copy(job)};
   }
   return error("queue_paused","Service TCP 9100 désactivé : les travaux en attente sont conservés.");
  }
  if(supplies.toner===0||supplies.drum===0)return error("consumable_empty",supplies.toner===0&&supplies.drum===0?"Toner noir et tambour à remplacer : impression suspendue. Les travaux sont conservés.":supplies.toner===0?"Toner noir à remplacer : impression suspendue. Les travaux sont conservés.":"Tambour à remplacer : impression suspendue. Les travaux sont conservés.");
  if(isColor(job)&&!colorAvailable){
   const names={cyan:"cyan",magenta:"magenta",yellow:"jaune"};
   const missing=["cyan","magenta","yellow"].filter(k=>supplies[k]===0).map(k=>names[k]);
   return error("color_toner_empty","Toner "+missing.join(", ")+" à remplacer : travail couleur suspendu. Les travaux sont conservés.");
  }
  if(job.status==="en_attente"){
   job.status="en_cours";
   return {success:true,code:"job_processing",job:copy(job)};
  }
  delete job.interrupting;job.status="imprime";
  return {success:true,code:"job_printed",job:copy(job)};
 }
 // Les rangs sont réaffectés uniquement aux travaux prêts. Les travaux
 // sécurisés restent hors de la file exécutable tant que le PIN manque.
 function schedule(jobId,action){
  const job=state.jobs.find(j=>j.id===jobId);
  if(!job||securePending(job)||!["en_attente","en_cours"].includes(job.status))
   return error("not_ready","Travail indisponible.");
  const current=state.jobs.find(j=>j.status==="en_cours");
  const position=()=>({
   status:job.status,rank:orderOf(job,state.jobs.indexOf(job)),
   running:state.jobs.find(j=>j.status==="en_cours")?.id??null,
   ...(action==="priority"&&job.status==="en_attente"?{position:readyJobs().findIndex(x=>x.job===job)+1}:{})
  });
  const before=position();
  if(action==="cancel"){
   job.status="annule";delete job.interrupting;
  }else{
   if(job===current||!["priority","interrupt"].includes(action)||!state.enabled||registry.getAsset(printerAssetId)?.status!=="En service")
    return error("priority_unavailable","Priorité indisponible.");
   const ordered=readyJobs().map(x=>x.job).filter(j=>j!==job);
   if(action==="interrupt"){
    if(!current||current.interrupting)return error("cannot_interrupt","Interruption impossible.");
    current.status="en_attente";
    ordered.unshift(current);
    job.status="en_cours";job.interrupting=true;
   }
   ordered.unshift(job);
   ordered.forEach(j=>{j.readyOrder=nextReadyOrder++});
  }
  return {success:true,code:"job_"+action,job:copy(job),before,after:position()};
 }
 function retry(jobId){
  const job=state.jobs.find(j=>j.id===jobId);
  if(!job||job.status!=="erreur")return error("not_retryable","Seul un travail en erreur peut être relancé.");
  if(!state.enabled||registry.getAsset(printerAssetId)?.status!=="En service")
   return error("printer_unavailable","Imprimante ou service indisponible.");
  delete job.interrupting;job.status="en_attente";job.error=null;job.readyOrder=nextReadyOrder++;
  return {success:true,code:"job_requeued",job:copy(job)};
 }
 const labels={job_queued:"Travail reçu et placé en attente.",job_processing:"Impression en cours.",job_printed:"Document imprimé.",job_released:"Travail libéré.",job_requeued:"Travail relancé.",service_enabled:"Service TCP 9100 activé.",service_disabled:"Service TCP 9100 désactivé."};
 function log(r,document=""){if(r.success&&r.code!=="job_printed")return r;journal.record({function:"print",destination:"TCP 9100",document:r.job?.document??document,result:r,message:r.message??r.job?.error??labels[r.code]??r.code});return r;}
 return {schedule,submit:(req,verifier)=>log(submit(req,verifier),req?.document),release:(id,pin)=>log(release(id,pin),state.jobs.find(j=>j.id===id)?.document),advance:()=>{const r=advance();return ["queue_empty","pin_required"].includes(r.code)?r:log(r);},syncPrinterState:()=>{const r=syncPrinterState();return r.job?log(r):r;},retry:id=>log(retry(id),state.jobs.find(j=>j.id===id)?.document),setEnabled:value=>log(setEnabled(value)),getJournal:journal.exportState,getJobs,exportState:view,getStatus:()=>({printerAssetId,port:9100,enabled:state.enabled,colorPrinter,waiting:state.jobs.filter(j=>j.status==="en_attente").length,protectedWaiting:state.jobs.filter(securePending).length,consumables:copy(registry.getAsset(printerAssetId)?.printerConsumables??{toner:100,drum:100})})};
}
