/* Chronologie pédagogique commune. Les journaux D3 et Diagnostic restent
 * propriétaires de leurs données : les entrées de référence ne les recopient pas.
 * Ni identité authentifiée, ni note, ni second stockage de parc. */
const clone=v=>JSON.parse(JSON.stringify(v));
const str=v=>typeof v==="string"&&v.length>0&&v.length<=512;
const obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const rev=v=>Number.isSafeInteger(v)&&v>=0;
const origins=new Set(["actor","student","simulated","system"]);
const statuses=new Set(["reussie","echouee","refusee","annulee","impossible"]);
const errorCode=e=>{const message=String(e?.message??"");return /non autoris|inactif|interdit/i.test(message)?"forbidden":/non clôturé|escalade active/i.test(message)?"responsibility_conflict":/indisponible|introuvable|joignable/i.test(message)?"unavailable":/invalide|incompatible|interface/i.test(message)?"invalid_request":"exception";};
const sources=new Set(["assembly","radio","users","services","windows.command","scanner.ip","remote","d3","chat","diagcore","diagnostic.query","system"]);
const outcomes=new WeakMap();
export const traceOperationId=result=>obj(result)?outcomes.get(result):undefined;
const uid=()=>globalThis.crypto?.randomUUID?.()??("local-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2));
const fields=new Set(("id assetId targetId sourceId sourcePortId targetPortId portId fromPortId toPortId cableId end placeId profileId modelId componentId spaceId diskId volumeId partitionId raidId readerId accountId machineId groupId sessionId userId serviceId ticketId scenarioId scenarioVersion name manufacturer model type kind mode medium address ip ipv4 prefix gateway dns mac macAddress peerAddress network mask vlan vlanId pvid nativeVlan allowedVlans tagged untagged enabled active poweredOn automatic bridge role direction status state connected available reachable found success executed changed passed revision code count total processed port ports interfaces addresses records recordType value values ssid band channel width security radius x y floorId planId length capacity size sizeBytes letter format filesystem level raidLevel members disks volumes partitions destination path fileId folderId jobId function operation request result data lease dnsResult rows effects params configuration config field supportLevel assetIds accountRefs serviceIds radioTransitions transitions buildingId z floors apId bssid rssi quality subnet start endAddress protocol record source destinationId oldValue newValue allowed actorSessionId first last refused rangeCount cancelled stale info asset fieldId pools zones domain ttl routes route vlans wan lan access trunk roaming service targetAddress serialNumber portCount poe extensionId group color confirmLoss volume partition raid files file assetRefs shortName dnsName accountKind").split(" "));
const sensitive=/password|passwd|secret|credential|token|authorization|partnerid|pincode|passphrase|pin\b|privatekey|pre.shared.key|psk/i;
// Liste positive : pas de texte libre de message, de mot de passe, de formulaire
// ni de dump intégral d'un objet métier. Les textes D3/ChatCore restent à leur source.
function safe(value,depth=0){
 if(depth>7)return undefined;
 if(value===null||typeof value==="boolean"||typeof value==="number"&&Number.isFinite(value))return value;
 if(typeof value==="string")return value.slice(0,512);
 if(Array.isArray(value))return value.slice(0,2048).map(x=>safe(x,depth+1)??null);
 if(!obj(value))return undefined;
 const privateValue=[value.field,value.fieldId,value.key,value.type].some(v=>typeof v==="string"&&sensitive.test(v));
 return Object.fromEntries(Object.entries(value).filter(([k])=>fields.has(k)&&!sensitive.test(k)&&!(privateValue&&["value","oldValue","newValue"].includes(k))).map(([k,v])=>[k,safe(v,depth+1)]).filter(([,v])=>v!==undefined));
}
export function traceWindowsCommand(command){
 const line=String(command??"").trim().toLowerCase().replace(/\s+/g," ");
 if(/^(?:ipconfig(?: \/(?:all|displaydns|flushdns|release|renew))?|arp -a|arp -d \*)$/.test(line))return line;
 if(/^(?:ping|nslookup(?: -(?:type|querytype)=(?:a|aaaa|cname|mx|txt|ptr))?) [a-z0-9._-]{1,253}$/.test(line))return line;
 return "commande_non_reconnue";
}
function cleanRequest(spec){
 const admin=spec.request?.params?.request;
 if(spec.source==="assembly"&&spec.action==="identity.command"&&["administrator.grant","administrator.revoke"].includes(admin?.type)){
  const {principalId,scope,machineId}=admin.params??{};
  if(/^(account|group)-[0-9]{1,12}$/.test(principalId)&&["domain","machine"].includes(scope))
   return {params:{request:{type:admin.type,params:{principalId,scope,...(scope==="machine"&&/^asset-[0-9]+$/.test(machineId)?{machineId}:{})}}}};
 }
 const request=safe(spec.request)??{};
 if(spec.source==="assembly"&&spec.action==="print.submit"&&request.params&&/^asset-[0-9]+$/.test(spec.request.params.sourceAssetId))
  request.params.sourceAssetId=spec.request.params.sourceAssetId;
 if(spec.source==="assembly"&&/^(?:identity\.command|outlook\.|mail\.|cloud\.|scan\.(?:smb|smtp)\.)/.test(spec.action)){
  // Les formulaires d'authentification et leurs réponses ne sont pas
  // copiés. Conserver des références et le type d'opération seulement.
  const p=spec.request?.params??{},q=p.request??{};
  return safe({params:{operation:p.operation,sessionId:p.sessionId,portId:p.portId,accountId:p.accountId,request:{type:q.type,actorSessionId:q.actorSessionId,params:{machineId:q.params?.machineId,accountId:q.params?.accountId,groupId:q.params?.groupId}}}})??{};
 }
 if(spec.source==="assembly"&&spec.action==="asset.field"&&typeof spec.request?.params?.key==="string"&&!sensitive.test(spec.request.params.key))request.params={...request.params,field:spec.request.params.key};
 if(spec.source==="windows.command")request.command=traceWindowsCommand(spec.request?.command);
 if(spec.source==="scanner.ip"&&typeof spec.request?.range==="string"&&/^[0-9./ -]{1,64}$/.test(spec.request.range))request.range=spec.request.range;
 return request;
}
function cleanOutcome(spec,result,status){
 if(spec.source==="assembly"&&spec.request?.params?.request?.type==="ntfs.effectivePermission")
  return {status:result?.success===true?"reussie":"echouee",result:{success:result?.success===true}};
 let v=spec.source==="users"&&str(result)?{id:result}:safe(result)??{};
 if(spec.source==="radio")v=safe({success:result?.success,code:result?.code,roaming:result?.roaming})??{};
 if(spec.source==="assembly"&&obj(v.result?.asset))v.result.asset=safe({id:result.result.asset.id,name:result.result.asset.name,profileId:result.result.asset.profileId});
 if(spec.source==="assembly"&&/^(?:identity\.command|outlook\.|mail\.|cloud\.|scan\.(?:smb|smtp)\.)/.test(spec.action))v=safe({status:result?.status,code:result?.code,changed:result?.changed,revision:result?.revision,result:{success:result?.result?.success,code:result?.result?.code}})??{};
 // Uniquement les références techniques émises par le moteur, jamais les adresses ou secrets.
 if(spec.source==="assembly"&&spec.action==="scan.submit"&&v.result){
  const {attempt,delivery}=result?.result??{};
  if(/^scan-[1-9]\d*$/.test(attempt?.id)){
   v.result.scanId=attempt.id;
   if(delivery?.serverId&&Array.isArray(delivery.messageIds)&&delivery.messageIds.length<=32)
    v.result.delivery={serverId:delivery.serverId,messageIds:[...delivery.messageIds]};
   if(delivery?.fileId)v.result.delivery={shareId:delivery.shareId,folderId:delivery.folderId,fileId:delivery.fileId};
  }
 }
 const state=status??(result===false||result?.code==="forbidden"||result?.status==="rejected"?"refusee":result?.status==="unavailable"?"impossible":result?.cancelled||result?.stale?"annulee":result?.success===false||result?.result?.success===false||result?.status==="error"?"echouee":"reussie");
 if(spec.source==="windows.command"&&traceWindowsCommand(spec.request?.command)!=="commande_non_reconnue"&&typeof result?.output==="string")v.output=result.output;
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
export function createPedagogicalTrace({read295,scope,scenario,clock,getContext,getRevision,getTicket=()=>null,saved,legacy=false,workspaceId=uid()}){
 const fixed={studentId:scope.studentId,tpId:scope.tpId};
 const definition={scenarioId:scenario.scenarioId,scenarioVersion:scenario.scenarioVersion};
 const generation=scope.generation??null;
 if(generation!==null&&(!Number.isSafeInteger(generation)||generation<1))throw Error("Génération pédagogique invalide.");
 let identity=scope.copyId??workspaceId,coverage=legacy?"since-import":"since-start",entries=[],sequence=0,completion=0,disposed=false,active=null;
 if(!str(identity))throw Error("Identifiant de copie pédagogique invalide.");
 let size295=0;const bytes=x=>new TextEncoder().encode(JSON.stringify(x)).length;
 const ids=new Set(),pending=new Set(),completionIds=new Set();
 if(saved!==undefined){
  if(!obj(saved)||saved.format!=="r2d3-pedagogical-trace"||saved.schemaVersion!==1||saved.scope?.studentId!==fixed.studentId||saved.scope?.tpId!==fixed.tpId||
   saved.definition?.scenarioId!==definition.scenarioId||saved.definition?.scenarioVersion!==definition.scenarioVersion||
   !str(saved.workspaceId)||scope.copyId!=null&&saved.workspaceId!==scope.copyId||scope.generation!=null&&saved.generation!==scope.generation||
   !(saved.generation===null||Number.isSafeInteger(saved.generation)&&saved.generation>=1)||!["since-start","since-import"].includes(saved.coverage)||!Array.isArray(saved.entries))throw Error("Traçabilité incompatible avec la copie.");
  identity=saved.workspaceId;coverage=saved.coverage;
  for(const e of saved.entries){if(e.r2)size295+=bytes(e.r2);
   if(!obj(e)||e.sequence!==sequence+1||!str(e.operationId)||ids.has(e.operationId)||!sources.has(e.source)||!str(e.action)||!validContext(e.context)||!statuses.has(e.outcome?.status)||!rev(e.revisionBefore)||!rev(e.revisionAfter)||!str(e.at)||!str(e.completedAt)||!rev(e.completionSequence)||e.completionSequence<1||completionIds.has(e.completionSequence)||!Array.isArray(e.effects)||!checkSafe(e))throw Error("Trace pédagogique invalide ou dupliquée.");
   if(e.ref!==undefined&&(!obj(e.ref)||!["d3","chat","diagcore","observation"].includes(e.ref.source)))throw Error("Référence pédagogique invalide.");
   sequence=e.sequence;ids.add(e.operationId);completionIds.add(e.completionSequence);completion=Math.max(completion,e.completionSequence);
   for(const f of e.effects){
    if(!obj(f)||!sources.has(f.source)||!str(f.action)||!origins.has(f.provenance)||!statuses.has(f.outcome?.status)||f.operationId!==undefined&&(!str(f.operationId)||ids.has(f.operationId)))throw Error("Effet pédagogique invalide ou dupliqué.");
    if(f.operationId!==undefined)ids.add(f.operationId);
   }
   entries.push(clone(e));
  }
  if(completion!==sequence)throw Error("Ordre d'achèvement pédagogique invalide.");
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
  if(disposed)return null;
  if(!sources.has(spec.source))throw Error("Source de trace invalide.");
  if(!str(spec.action))spec={...spec,action:"invalid_request"};
  const operationId=str(spec.operationId)?spec.operationId:("trace:"+identity+":"+(sequence+1));
  if(!str(operationId)||ids.has(operationId))return null;
  const e={sequence:sequence+1,operationId,source:spec.source,action:spec.action,context:context(spec),
   at:String(clock()),revisionBefore:spec.revisionBefore??getRevision(),targetId:str(spec.targetId)?spec.targetId:null,request:cleanRequest(spec),effects:[]};
  if(!rev(e.revisionBefore)||!str(e.at))throw Error("Révision de trace invalide.");
  sequence=e.sequence;ids.add(operationId);entries.push(e);pending.add(e);
  let capture;
  try{capture=capture295(spec,read295)}catch{capture=()=>({v:1,limite:true})}
  let done=false;
  const stillValid=()=>!disposed&&(!spec.guardActor||getContext().actorId===e.context.actorId&&
   (e.context.ticketBinding==="explicit"||(getTicket(e.context.actorId)?.id??null)===e.context.ticketId))&&(!spec.valid||spec.valid()===true);
  function finish(result,{status,ref}={}){
   if(done||disposed)return result;
   const o=cleanOutcome(spec,result,status);
   e.outcome=o;e.revisionAfter=getRevision();e.completedAt=String(clock());e.completionSequence=++completion;if(ref!==undefined){e.ref=clone(ref);e.outcome.result={};if(e.source==="d3"&&str(ref.ticketId))e.context.ticketId=ref.ticketId;}
   if(capture&&o.status==="reussie"){
    try{const packet=capture(result),cost=bytes(packet);
     if(cost>8192||size295+cost>49152)e.r2={v:1,limite:true};
     else{e.r2=packet;size295+=cost}
    }catch{e.r2={v:1,limite:true}}
   }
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
   if(str(spec.operationId)){
    if(spec.operationId===active.operationId)return fn();
    const previousEffect=active.effects.find(f=>f.operationId===spec.operationId);
    if(previousEffect)return previousEffect.outcome?duplicate():fn();
    if(ids.has(spec.operationId))return duplicate();
    ids.add(spec.operationId);
   }
   const parent=active;
   const effect={source:spec.source,action:spec.action,provenance:spec.provenance??"system",targetId:str(spec.targetId)?spec.targetId:null,request:cleanRequest(spec),...(str(spec.operationId)?{operationId:spec.operationId}:{})};
   parent.effects.push(effect);
   try{const r=fn();effect.outcome=cleanOutcome(spec,r,typeof options.status==="function"?options.status(r):options.status);if(obj(r))outcomes.set(r,effect.operationId??parent.operationId);return r;}
   catch(error){effect.outcome={status:options.errorStatus??"echouee",result:{code:errorCode(error)}};throw error;}
  }
  const op=start(spec);if(!op)return duplicate();
  const finish=r=>op.finish(r,{status:typeof options.status==="function"?options.status(r):options.status,ref:options.ref?.(r)});
  try{const r=op.within(fn);if(r&&typeof r.then==="function")return r.then(finish,error=>{op.finish({code:errorCode(error)},{status:options.errorStatus??"echouee"});throw error;});return finish(r);}
  catch(error){op.finish({code:errorCode(error)},{status:options.errorStatus??"echouee"});throw error;}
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
 return Object.freeze({run,begin:start,reference,exportState,hasEntries:()=>entries.length>0||saved!==undefined||!legacy,has:id=>ids.has(id),dispose(){disposed=true;pending.clear();}});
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
 if(trace!==undefined)createPedagogicalTrace({scope:raw.scope,scenario:raw.assembly,clock:()=>"",getContext:()=>({}),getRevision:()=>0,saved:trace});
 const eventById=new Map(events.map(e=>[e.revision,e]));
 const refKey=(s,r)=>s.scenarioId===r.scenarioId&&s.scenarioVersion===r.scenarioVersion&&(s.ticketId??null)===(r.ticketId??null);
 const referenced=new Set();
 const resolve=r=>{
  if(r.source==="d3"){const e=eventById.get(r.revision);if(e)referenced.add("d3:"+e.revision);return e?{event:e,ticket:raw.d3.tickets.find(t=>t.id===e.ticketId)?.notes?.find(n=>n.id===e.details?.noteId)??null}:null;}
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
 const controls=[],unsequenced=[],byOperation=new Map();
 for(const e of timeline){byOperation.set(e.operationId,e);for(const f of e.effects??[])if(f.operationId)byOperation.set(f.operationId,e);}
 for(const s of sessions){
  const prefix=JSON.stringify([s.scenarioId,s.scenarioVersion,s.ticketId]),key=keyOf(s);
  for(const o of s.observations){const linked=byOperation.get(o.operationId);controls.push({...key,...o,sequence:linked?.sequence??null});if(!linked&&!referenced.has(prefix+":observation:"+o.operationId))unsequenced.push({source:"observation",...key,operationId:o.operationId});}
  for(const t of s.turns)if(!referenced.has(prefix+":chat:"+t.historyIndex))unsequenced.push({source:"chat",...key,historyIndex:t.historyIndex});
  for(const d of s.decisions??[])if(!referenced.has(prefix+":diagcore:"+d.historyIndex))unsequenced.push({source:"diagcore",...key,historyIndex:d.historyIndex});
 }
 for(const e of events)if(!referenced.has("d3:"+e.revision))unsequenced.push({source:"d3",revision:e.revision});
 return clone({format:"r2d3-pedagogical-evidence",schemaVersion:1,scope:raw.scope,workspaceId:trace?.workspaceId??null,generation:trace?.generation??null,identityAuthority:"not-authenticated-by-json",coverage:trace?.coverage??"legacy",timeline,controls,unsequenced,diagnostic:sessions,d3:raw.d3??null});
}

// V29.5. Observer uniquement les opérations explicites, sans relire un parc
// complet au fil des rafraîchissements. Aucun libellé d'utilisateur ni clé Wi-Fi.
function capture295(spec,read){
 if(!read)return null;
 const {source,action,targetId:id}=spec,p=spec.request?.params??{},q=p.request;
 if(source==="users"&&["users.addUser","users.updateUser","users.setActive"].includes(action)){
  const before=id?read("user298",id):null;
  return result=>{
   const userId=id??result,after=read("user298",userId);
   const fields=["firstName","lastName","email","phone","mobile","photo","serviceIds","active"]
    .filter(k=>JSON.stringify(before?.[k])!==JSON.stringify(after[k]));
   return {v:1,detail298:{userId,fields,before:before?.active??null,after:after.active}};
  };
 }
 if(source==="assembly"&&action==="identity.command"&&["administrator.grant","administrator.revoke"].includes(q?.type)){
  const {principalId,scope,machineId}=q.params;
  const key={principalId,scope,...(scope==="machine"?{machineId}:{})};
  const before=read("admin298",key);
  return ()=>({v:1,detail298:{...key,before,after:read("admin298",key)}});
 }
 if(source==="users"&&action==="users.associate"){
  const before=read("links",id);
  return ()=>({v:1,detail295:{before,after:read("links",id)}});
 }
 // Mesures ponctuelles. Ne jamais copier les travaux bruts, fichiers, PIN ou identifiants.
 const packet=detail295=>({v:1,detail295});
 if(source==="services"&&spec.measure296){
  const before=spec.measure296;
  return ()=>packet({...before,after:read("service296",id,before)});
 }
 if(source!=="assembly")return null;
 // Références techniques uniquement. Les événements sont résolus lors de la remise.
 if(action==="outlook.operation"&&["validate","send","read"].includes(p.operation)){
  const before=read("mail297");
  return ()=>{
   const moves=Object.entries(read("mail297")).filter(([k,n])=>n>before[k]);
   if(moves.length!==1)return packet({lot297:"mail",event:null});
   const [server,last]=moves[0];
   return packet({lot297:"mail",server,event:before[server]+1,last});
  };
 }
 if(action==="network.vpn.remote.connect"||action==="network.vpn.remote.disconnect"){
  const before=read("vpn297",id);
  return ()=>packet({lot297:"vpn",before,after:read("vpn297",id)});
 }
 if(action==="storage.volume.layout"&&p.action==="create")
  return r=>packet({lot297:"volume",volume:r.result.volume.id,support:p.info.supportId});

 if(["print.submit","print.advance","print.retry","print.release"].includes(action)){
  return r=>{
   const job=r.result.job;
   return packet({jobId:job.id,sourceAssetId:job.sourceAssetId,pages:job.pages,mode:job.printMode,
    status:job.status,protected:!!job.security,released:job.security?.released===true});
  };
 }
 if(action==="print.setConsumables"||action==="print.setEnabled"){
  const measure=()=>{
   const state=read("printer296",id);
   if(action==="print.setEnabled")return state.enabled;
   return Object.fromEntries(["toner","cyan","magenta","yellow","drum"]
    .filter(k=>Number.isFinite(state.consumables[k])).map(k=>[k,state.consumables[k]]));
  };
  const before=measure();
  return ()=>packet({before,after:measure()});
 }
 if(["storage.usb.mount","storage.usb.remove","storage.file.write"].includes(action)){
  const write=action==="storage.file.write";
  const find=()=>read("usb296",id).find(s=>s.type==="usb"&&(write?
   s.mount?.assetId===id&&s.mount?.letter===p.letter:s.id===p.spaceId));
  const before=find();
  if(!before)return null;
  const count=()=>read("files296",id,p.letter)?.length;
  const n=write?count():0;
  return ()=>{
   const after=find(),m=after?.mount??before.mount;
   const proof={spaceId:before.id,letter:m.letter,portId:m.portId,
    before:!!before.mount,after:!!after?.mount};
   if(write){
    const files=read("files296",id,p.letter);
    if(files.length!==n+1||files[n]!==p.file||before.id!==after.id)throw Error("Fichier non confirmé");
    proof.position=n+1;
   }
   return packet(proof);
  };
 }
 if(["network.setApplicationService","network.hosted"].includes(action)){
  const measure=()=>read("service296",id,p);
  const before=measure();
  return ()=>packet({service:p.service,before,after:measure(),...(p.portId?{portId:p.portId}:{operation:p.action})});
 }

 if(action==="identity.query"&&q?.type==="ntfs.effectivePermission"){
  const {folderId,accountId}=q.params;
  return result=>{
   const data=result.data,allowed=new Set(data.groups),routes=new Map([[accountId,[accountId]]]);
   // Un chemin témoin par groupe applicable, sans présumer son exclusivité.
   const links=read("linksNTFS"),byMember=new Map();
   for(const {memberId,memberType,groupId} of links){
    if(!allowed.has(groupId)||!memberId.startsWith(memberType+"-"))continue;
    if(!byMember.has(memberId))byMember.set(memberId,[]);
    byMember.get(memberId).push(groupId);
   }
   for(const [member,path] of routes)for(const next of byMember.get(member)??[])
    if(!routes.has(next))routes.set(next,[...path,next]);
   const grants=[];
   for(const origin of ["explicit","inherited"])for(const entry of data[origin]){
    const path=routes.get(entry.principalId);
    if(path)grants.push({origin,level:entry.level,path});
   }
   return {v:1,detail295:{accountId,folderId,level:data.level,grants}};
  };
 }
 if(action==="network.dns.configure"){
  const snapshot=()=>{
   const cfg=read("asset295",id).dnsServerConfig;
   const records=cfg.zones.flatMap(z=>z.records.filter(r=>["A","CNAME"].includes(r.type))
    .map(r=>JSON.stringify([z.domain,r.name,r.type,r.value,r.ttl??null])));
   return {enabled:cfg.enabled,records};
  };
  const before=snapshot();
  const diff=(a,b)=>{const rest=b.slice(),out=[];for(const x of a){
   const pos=rest.indexOf(x);if(pos<0)out.push(JSON.parse(x));else rest.splice(pos,1);
  }return out};
  return ()=>{
   const after=snapshot();
   return {v:1,detail295:{before:before.enabled,after:after.enabled,
    added:diff(after.records,before.records),removed:diff(before.records,after.records)}};
  };
 }
 if(["network.wifi.set","network.wifi.connect","network.wifi.disconnect"].includes(action)){
  const snapshot=()=>{
   const x=read("asset295",id).clientWifi?.[p.portId];
   if(!x)return null;
   const a=x.association;
   return {ssid:x.ssid,security:x.security,...(a?{apId:a.apId,ssidId:a.ssidId}:{})};
  };
  const before=snapshot(),prior=read("association295",id,p.portId);
  const wasConnected=!!(before?.apId&&prior?.success&&prior.apId===before.apId&&prior.ssidId===before.ssidId);
  return ()=>{
   const after=snapshot(),actual=read("association295",id,p.portId);
   const connected=!!(after?.apId&&actual?.success&&actual.apId===after.apId&&actual.ssidId===after.ssidId);
   return {v:1,detail295:{portId:p.portId,before,after,wasConnected,connected}};
  };
 }
 return null;
}
