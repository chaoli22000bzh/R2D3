/* Chronologie pédagogique commune. Les journaux D3 et Diagnostic restent
 * propriétaires de leurs données : les entrées de référence ne les recopient pas.
 * Ni identité authentifiée, ni note, ni second stockage de parc. */
const clone=v=>JSON.parse(JSON.stringify(v));
const str=v=>typeof v==="string"&&v.length>0&&v.length<=512;
const obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const rev=v=>Number.isSafeInteger(v)&&v>=0;
const origins=new Set(["actor","student","simulated","system"]);
const statuses=new Set(["reussie","echouee","refusee","annulee","impossible"]);
const sources=new Set(["assembly","radio","users","services","windows.command","scanner.ip","remote","d3","chat","diagcore","diagnostic.query","system"]);
const outcomes=new WeakMap();
export const traceOperationId=result=>obj(result)?outcomes.get(result):undefined;
const uid=()=>globalThis.crypto?.randomUUID?.()??("local-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2));
const fields=new Set(("id assetId targetId sourceId sourcePortId targetPortId portId fromPortId toPortId cableId end placeId profileId modelId componentId spaceId diskId volumeId partitionId raidId readerId accountId machineId groupId sessionId userId serviceId ticketId scenarioId scenarioVersion name manufacturer model type kind mode medium address ip ipv4 prefix gateway dns mac macAddress peerAddress network mask vlan vlanId pvid nativeVlan allowedVlans tagged untagged enabled active poweredOn automatic bridge role direction status state connected available reachable found success executed changed passed revision code count total processed port ports interfaces addresses records recordType value values ssid band channel width security radius x y floorId planId length capacity size sizeBytes letter format filesystem level raidLevel members disks volumes partitions destination path fileId folderId jobId function operation request result data lease dnsResult rows effects params configuration config field supportLevel assetIds accountRefs serviceIds radioTransitions transitions buildingId z floors apId bssid rssi quality subnet start endAddress protocol record source destinationId oldValue newValue allowed actorSessionId first last refused rangeCount cancelled stale").split(" "));
const sensitive=/password|passwd|secret|credential|token|authorization|partnerid|pincode|passphrase|pin\b|privatekey|pre.shared.key|psk/i;
// Liste positive : pas de texte libre de message, de mot de passe, de formulaire
// ni de dump intégral d'un objet métier. Les textes D3/ChatCore restent à leur source.
function safe(value,depth=0){
 if(depth>7)return undefined;
 if(value===null||typeof value==="boolean"||typeof value==="number"&&Number.isFinite(value))return value;
 if(typeof value==="string")return value.slice(0,512);
 if(Array.isArray(value))return value.slice(0,2048).map(x=>safe(x,depth+1)??null);
 if(!obj(value))return undefined;
 const privateValue=typeof value.field==="string"&&sensitive.test(value.field)||typeof value.type==="string"&&sensitive.test(value.type);
 return Object.fromEntries(Object.entries(value).filter(([k])=>fields.has(k)&&!sensitive.test(k)&&!(privateValue&&["value","oldValue","newValue"].includes(k))).map(([k,v])=>[k,safe(v,depth+1)]).filter(([,v])=>v!==undefined));
}
export function traceWindowsCommand(command){
 const line=String(command??"").trim().toLowerCase().replace(/\s+/g," ");
 if(/^(?:ipconfig(?: \/(?:all|displaydns|flushdns|release|renew))?|arp -a|arp -d \*)$/.test(line))return line;
 if(/^(?:ping|nslookup(?: -(?:type|querytype)=(?:a|aaaa|cname|mx|txt|ptr))?) [a-z0-9._-]{1,253}$/.test(line))return line;
 return "commande_non_reconnue";
}
function cleanRequest(spec){
 const request=safe(spec.request)??{};
 if(spec.source==="assembly"&&/^(?:identity\.command|outlook\.|mail\.|cloud\.|scan\.(?:smb|smtp)\.)/.test(spec.action)){
  // Les formulaires d'authentification et leurs réponses ne sont pas
  // copiés. Conserver des références et le type d'opération seulement.
  const p=spec.request?.params??{},q=p.request??{};
  return safe({params:{operation:p.operation,sessionId:p.sessionId,portId:p.portId,accountId:p.accountId,request:{type:q.type,actorSessionId:q.actorSessionId,params:{machineId:q.params?.machineId,accountId:q.params?.accountId,groupId:q.params?.groupId}}}})??{};
 }
 if(spec.source==="windows.command")request.command=traceWindowsCommand(spec.request?.command);
 if(spec.source==="scanner.ip"&&typeof spec.request?.range==="string"&&/^[0-9./ -]{1,64}$/.test(spec.request.range))request.range=spec.request.range;
 return request;
}
function cleanOutcome(spec,result,status){
 let v=safe(result)??{};
 if(spec.source==="assembly"&&/^(?:identity\.command|outlook\.|mail\.|cloud\.|scan\.(?:smb|smtp)\.)/.test(spec.action))v=safe({status:result?.status,code:result?.code,changed:result?.changed,revision:result?.revision,result:{success:result?.result?.success,code:result?.result?.code}})??{};
 const state=status??(result===false?"refusee":result?.status==="rejected"?"refusee":result?.status==="unavailable"?"impossible":result?.cancelled||result?.stale?"annulee":result?.success===false||result?.result?.success===false||result?.status==="error"?"echouee":"reussie");
 if(spec.source==="windows.command"&&traceWindowsCommand(spec.request?.command)!=="commande_non_reconnue"&&typeof result?.output==="string")v.output=result.output.slice(0,65536);
 if(spec.source==="windows.command"&&traceWindowsCommand(spec.request?.command)==="commande_non_reconnue")v.code="unknown_command";
 return {status:state,result:obj(v)?v:{}};
}
const keyOf=s=>({scenarioId:s.scenarioId,scenarioVersion:s.scenarioVersion,ticketId:s.ticketId??null});
function validContext(c){return obj(c)&&str(c.actorId)&&origins.has(c.provenance)&&(c.ticketId===null||str(c.ticketId))&&(c.step===null||str(c.step))&&["explicit","active","none"].includes(c.ticketBinding);}
function checkSafe(v,depth=0){
 if(depth>12)return false;
 if(Array.isArray(v))return v.every(x=>checkSafe(x,depth+1));
 if(obj(v))return Object.entries(v).every(([k,x])=>!sensitive.test(k)&&checkSafe(x,depth+1));
 return v===null||typeof v==="boolean"||typeof v==="string"||typeof v==="number"&&Number.isFinite(v);
}
export function createPedagogicalTrace({scope,scenario,clock,getContext,getRevision,getTicket=()=>null,saved,legacy=false,workspaceId=uid()}){
 const fixed={studentId:scope.studentId,tpId:scope.tpId};
 const definition={scenarioId:scenario.scenarioId,scenarioVersion:scenario.scenarioVersion};
 const generation=scope.generation??null;
 if(generation!==null&&(!Number.isSafeInteger(generation)||generation<1))throw Error("Génération pédagogique invalide.");
 let identity=scope.copyId??workspaceId,coverage=legacy?"since-import":"since-start",entries=[],sequence=0,disposed=false,active=null;
 const ids=new Set(),pending=new Set();
 if(saved!==undefined){
  if(!obj(saved)||saved.format!=="r2d3-pedagogical-trace"||saved.schemaVersion!==1||saved.scope?.studentId!==fixed.studentId||saved.scope?.tpId!==fixed.tpId||
   saved.definition?.scenarioId!==definition.scenarioId||saved.definition?.scenarioVersion!==definition.scenarioVersion||
   !str(saved.workspaceId)||scope.copyId!=null&&saved.workspaceId!==scope.copyId||scope.generation!=null&&saved.generation!==scope.generation||
   !(saved.generation===null||Number.isSafeInteger(saved.generation)&&saved.generation>=1)||!["since-start","since-import"].includes(saved.coverage)||!Array.isArray(saved.entries))throw Error("Traçabilité incompatible avec la copie.");
  identity=saved.workspaceId;coverage=saved.coverage;
  for(const e of saved.entries){
   if(!obj(e)||e.sequence!==sequence+1||!str(e.operationId)||ids.has(e.operationId)||!sources.has(e.source)||!str(e.action)||!validContext(e.context)||!statuses.has(e.outcome?.status)||!rev(e.revisionBefore)||!rev(e.revisionAfter)||!str(e.at)||!Array.isArray(e.effects)||!checkSafe(e))throw Error("Trace pédagogique invalide ou dupliquée.");
   if(e.ref!==undefined&&(!obj(e.ref)||!["d3","chat","diagcore","observation"].includes(e.ref.source)))throw Error("Référence pédagogique invalide.");
   sequence=e.sequence;ids.add(e.operationId);entries.push(clone(e));
  }
 }
 const savedGeneration=saved?.generation??generation;
 function context(spec){
  const c=getContext(),explicit=Object.hasOwn(spec,"ticketId"),ticketId=explicit?spec.ticketId??null:getTicket(c.actorId)?.id??null;
  const result={actorId:c.actorId,provenance:spec.provenance??c.provenance,step:typeof c.step==="string"?c.step:null,ticketId,ticketBinding:explicit?"explicit":ticketId?"active":"none"};
  if(spec.diagnostic)result.diagnostic=keyOf(spec.diagnostic);
  if(!validContext(result))throw Error("Contexte de trace invalide.");
  return result;
 }
 const duplicate=()=>({status:"rejected",code:"duplicate_command",message:"Commande déjà enregistrée."});
 const stale=()=>({status:"rejected",success:false,code:"trace_context_obsolete",message:"Contexte de travail obsolète.",output:"Contexte de travail obsolète."});
 function start(spec){
  if(disposed)throw Error("Contexte de trace détruit.");
  if(!sources.has(spec.source)||!str(spec.action))throw Error("Action de trace invalide.");
  const operationId=spec.operationId??("trace:"+identity+":"+(sequence+1));
  if(!str(operationId)||ids.has(operationId))return null;
  const e={sequence:sequence+1,operationId,source:spec.source,action:spec.action,context:context(spec),
   at:String(clock()),revisionBefore:spec.revisionBefore??getRevision(),targetId:str(spec.targetId)?spec.targetId:null,request:cleanRequest(spec),effects:[]};
  if(!rev(e.revisionBefore)||!str(e.at))throw Error("Révision de trace invalide.");
  sequence=e.sequence;ids.add(operationId);entries.push(e);pending.add(e);
  let done=false;
  const stillValid=()=>!disposed&&(!spec.guardActor||getContext().actorId===e.context.actorId);
  function finish(result,{status,ref}={}){
   if(done||disposed)return result;
   const o=cleanOutcome(spec,result,status);
   e.outcome=o;e.revisionAfter=getRevision();if(ref!==undefined){e.ref=clone(ref);e.outcome.result={};}
   pending.delete(e);done=true;
   if(obj(result))outcomes.set(result,e.operationId);
   return result;
  }
  function within(fn){if(!stillValid())return stale();const previous=active;active=e;try{return fn();}finally{active=previous;}}
  return {operationId,finish,within,valid:stillValid};
 }
 function run(spec,fn,options={}){
  if(disposed)return stale();
  // Le wrapper d'une façade et celui de l'hôte peuvent voir la même mutation.
  // Une seule intention ; les autres commandes natives sont des effets corrélés.
  if(active){
   if(spec.operationId&&(spec.operationId===active.operationId||active.effects.some(f=>f.operationId===spec.operationId)))return fn();
   const parent=active;
   const effect={source:spec.source,action:spec.action,provenance:spec.provenance??"system",targetId:str(spec.targetId)?spec.targetId:null,request:cleanRequest(spec),...(str(spec.operationId)?{operationId:spec.operationId}:{})};
   parent.effects.push(effect);
   try{const r=fn();effect.outcome=cleanOutcome(spec,r,typeof options.status==="function"?options.status(r):options.status);if(obj(r))outcomes.set(r,effect.operationId??parent.operationId);return r;}
   catch(error){effect.outcome={status:options.errorStatus??"echouee",result:{code:"exception"}};throw error;}
  }
  const op=start(spec);if(!op)return duplicate();
  const finish=r=>op.finish(r,{status:typeof options.status==="function"?options.status(r):options.status,ref:options.ref?.(r)});
  try{const r=op.within(fn);if(r&&typeof r.then==="function")return r.then(finish,error=>{op.finish({code:"exception"},{status:options.errorStatus??"echouee"});throw error;});return finish(r);}
  catch(error){op.finish({code:"exception"},{status:options.errorStatus??"echouee"});throw error;}
 }
 function reference(spec,ref){
  if(disposed)return false;
  const op=start(spec);if(!op)return false;
  op.finish({}, {ref,status:"reussie"});return true;
 }
 function exportState(){
  if(pending.size)throw Error("Une action pédagogique est en cours ; attendre son résultat avant export.");
  return clone({format:"r2d3-pedagogical-trace",schemaVersion:1,scope:fixed,definition,workspaceId:identity,generation:savedGeneration,coverage,entries});
 }
 return Object.freeze({run,begin:start,reference,exportState,hasEntries:()=>entries.length>0||saved!==undefined,has:id=>ids.has(id)||entries.some(e=>e.effects.some(f=>f.operationId===id)),dispose(){disposed=true;pending.clear();}});
}
/* Façade de contexte : ne donne aucun droit ni nouvelle méthode métier.
 * Les fonctions passent toujours par le contrôleur/dispatch d'origine. */
export function bindTraceContext(assembly,diagnostic){
 if(!assembly?.traceOperation)return assembly;
 return Object.freeze({...assembly,traceOperation:(spec,fn,options)=>assembly.traceOperation({...spec,ticketId:diagnostic.ticketId??null,diagnostic},fn,options),beginTrace:spec=>assembly.beginTrace({...spec,ticketId:diagnostic.ticketId??null,diagnostic})});
}
/* Projection de lecture pour C2. Les références manquantes restent explicites.
 * Aucun contrôle pédagogique, aucune note et aucune preuve serveur. */
export function extractPedagogicalEvidence(raw){
 if(raw?.format!=="r2d3-functional-state")throw Error("Sauvegarde fonctionnelle requise.");
 const trace=raw.pedagogicalTrace,events=raw.d3?.events??[],sessions=raw.diagnostic?.sessions??[];
 const refKey=(s,r)=>s.scenarioId===r.scenarioId&&s.scenarioVersion===r.scenarioVersion&&(s.ticketId??null)===(r.ticketId??null);
 const referenced=new Set();
 const resolve=r=>{
  if(r.source==="d3"){const e=events.find(e=>e.revision===r.revision);if(e)referenced.add("d3:"+e.revision);return e?{event:e,ticket:raw.d3.tickets.find(t=>t.id===e.ticketId)?.notes?.find(n=>n.id===e.details?.noteId)??null}:null;}
  const s=sessions.find(s=>refKey(s,r));if(!s)return null;
  const prefix=JSON.stringify([s.scenarioId,s.scenarioVersion,s.ticketId]);
  if(r.source==="chat"){const t=s.turns.find(t=>t.historyIndex===r.historyIndex);if(!t)return null;referenced.add(prefix+":chat:"+t.historyIndex);return {turn:t,messages:s.chat?.history?.slice(t.historyIndex,t.historyIndex+2)??[]};}
  if(r.source==="diagcore"){const d=s.decisions?.find(d=>d.historyIndex===r.historyIndex);if(!d)return null;referenced.add(prefix+":diagcore:"+d.historyIndex);return {decision:d,history:s.diagnostic?.history?.[d.historyIndex]??null};}
  if(r.source==="observation"){const o=s.observations.find(o=>o.operationId===r.operationId);if(o)referenced.add(prefix+":observation:"+o.operationId);return o??null;}
  return null;
 };
 const timeline=(trace?.entries??[]).map(e=>{const reference=e.ref?resolve(e.ref):null;return {...e,...(e.ref?{reference,referenceMissing:reference===null}:{})};});
 // Les observations liées à une intention native gardent leur résultat de
 // contrôle propre ; on ne les transforme pas en deuxième opération élève.
 const controls=[],unsequenced=[];
 for(const s of sessions){
  const prefix=JSON.stringify([s.scenarioId,s.scenarioVersion,s.ticketId]),key=keyOf(s);
  for(const o of s.observations){const linked=timeline.find(e=>e.operationId===o.operationId||e.effects?.some(f=>f.operationId===o.operationId));controls.push({...key,...o,sequence:linked?.sequence??null});if(!linked&&!referenced.has(prefix+":observation:"+o.operationId))unsequenced.push({source:"observation",...key,operationId:o.operationId});}
  for(const t of s.turns)if(!referenced.has(prefix+":chat:"+t.historyIndex))unsequenced.push({source:"chat",...key,historyIndex:t.historyIndex});
  for(const d of s.decisions??[])if(!referenced.has(prefix+":diagcore:"+d.historyIndex))unsequenced.push({source:"diagcore",...key,historyIndex:d.historyIndex});
 }
 for(const e of events)if(!referenced.has("d3:"+e.revision))unsequenced.push({source:"d3",revision:e.revision});
 return clone({format:"r2d3-pedagogical-evidence",schemaVersion:1,scope:raw.scope,workspaceId:trace?.workspaceId??null,generation:trace?.generation??null,identityAuthority:"not-authenticated-by-json",coverage:trace?.coverage??"legacy",timeline,controls,unsequenced,diagnostic:sessions,d3:raw.d3??null});
}
