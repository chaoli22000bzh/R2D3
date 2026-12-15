/* Raccordement générique. Les scénarios sont fournis par l'hôte de confiance,
 * jamais interprétés depuis du code contenu dans une sauvegarde JSON. */
const copy=v=>JSON.parse(JSON.stringify(v));
const str=v=>typeof v==="string"&&v.trim().length>0;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const scopeOf=s=>({studentId:s?.studentId,tpId:s?.tpId});
const actorOf=c=>({actorId:c?.actorId,provenance:c?.provenance});
const validActor=a=>str(a.actorId)&&str(a.provenance);
const revisionOk=v=>Number.isSafeInteger(v)&&v>=0||str(v);
const resultOk=r=>r&&typeof r.executed==="boolean"&&typeof r.changed==="boolean"&&(!r.changed||r.executed)&&revisionOk(r.revision);
export function createDiagnosticSession({assembly,scope,definition,getContext,clock=()=>new Date().toISOString(),canInteract=()=>false,engines=globalThis,saved,onError=()=>{},trace}){
 if(!assembly?.query||!assembly?.getSnapshot||!assembly?.subscribe||!str(scope?.studentId)||!str(scope?.tpId)||!str(definition?.id)||!str(definition?.version)||typeof getContext!=="function"||(!definition.chat&&!definition.diagnostic))throw Error("Contexte diagnostic invalide.");
 const key={scope:scopeOf(scope),scenarioId:definition.id,scenarioVersion:definition.version,ticketId:definition.ticketId??null};
 if(key.ticketId!==null&&!str(key.ticketId))throw Error("Ticket invalide.");
 if(saved&&(!same(scopeOf(saved.scope),key.scope)||saved.format!=="r2d3-diagnostic-session"||saved.schemaVersion!==1||saved.scenarioId!==key.scenarioId||saved.scenarioVersion!==key.scenarioVersion||saved.ticketId!==key.ticketId||!!saved.chat!==!!definition.chat||!!saved.diagnostic!==!!definition.diagnostic))throw Error("Séance diagnostic incompatible.");
 let disposed=false,remote=null,remoteActor=null,unRemote=()=>{},queue=Promise.resolve(),pending=0,slot=null,serial=0,sending=false;
 const listeners=new Set(),turnListeners=new Set(),observations=[],turns=[],decisions=[],seen=new Set();
 const readActor=()=>actorOf(getContext());
 const metadata=()=>({at:String(clock()),step:getContext()?.step??null});
 const authorized=(action,extra={})=>!disposed&&validActor(readActor())&&canInteract({action,...key,context:readActor(),...extra})===true;
 const currentRevision=()=>definition.getRevision?definition.getRevision(assembly):assembly.getSnapshot().revision;
 const specFor=spec=>({...spec,ticketId:key.ticketId,diagnostic:key,guardActor:true,...(spec.source==="scanner.ip"?{valid:()=>authorized("access")}:{})});
 const traceOperation=(spec,fn,options)=>disposed?{status:"rejected",success:false,code:"trace_context_obsolete",message:"Séance de travail obsolète."}:trace?trace.run(specFor(spec),fn,options):fn();
 const beginTrace=spec=>disposed?null:trace?.begin(specFor(spec));
 if(!revisionOk(currentRevision()))throw Error("Révision technique invalide.");
 const chat=definition.chat?engines.ChatCore.create(definition.chat):null;
 const rules=definition.diagnostic;
 const checks=new Map(),interventions=new Set();
 // Les contrôles de DiagCore consomment une observation déjà produite par
 // l'outil natif. Aucun appel de diagnostic ne rejoue la commande.
 const consume=(id,kind)=>slot?.id===id&&slot.kind===kind?copy(slot.result):{executed:false,changed:false,observation:"Effectue cette opération depuis l’équipement."};
 const scenario=rules?{...rules,groupPicker:true,getRevision:currentRevision,
  groups:rules.groups.map((g,index)=>({...g,checks:(g.checks??[]).map(c=>{checks.set(c.id,index);return {...c,observe:()=>consume(c.id,"verification"),verify:()=>consume(c.id,"verification")};})})),
  interventions:rules.interventions.map(a=>{interventions.add(a.id);return {...a,execute:()=>consume(a.id,"intervention")};}),
  canClose:async context=>{
   const actor=readActor();if(!authorized("diagnostic.close")||typeof rules.canClose!=="function")return false;
   const result=await rules.canClose({...context,assembly,observations:copy(observations)});
   return same(actor,readActor())&&authorized("diagnostic.close")?result:false;
  }}:null;
 const diag=scenario?engines.DiagCore.createWorkflow(scenario):null;
 function snapshot(){return {key:copy(key),pending:pending>0||!!diag?.getState().pending,diagnostic:diag?.getState()??null,chat:chat?.getState()??null,observations:copy(observations),turns:copy(turns),decisions:copy(decisions)};}
 function publish(){if(!disposed&&!sending)for(const fn of [...listeners])try{fn(snapshot());}catch(e){onError(e);}}
 function refreshFacts(){
  if(!chat||!definition.projectFacts||disposed)return;
  const facts=definition.projectFacts({assembly,observations:copy(observations)});
  if(!facts||typeof facts!=="object"||Array.isArray(facts))throw Error("Projection de faits invalide.");
  const old=chat.getState().facts;
  const patch=Object.fromEntries(Object.entries(facts).filter(([k,v])=>!same(old[k],v)));
  if(Object.keys(patch).length)chat.setFacts(copy(patch));
 }
 function unbindRemote(controller=remote){
  if(!remote||remote!==controller)return;
  const old=remote;unRemote();remote=null;remoteActor=null;
  for(const row of old.observe()){old.close(row.assetId,{provenance:"system",cleanup:true});if(row.kind==="computer")old.setTeamViewerAuthorization(row.assetId,false,{provenance:"system",cleanup:true});}
 }
 let lastActor=readActor(),actorGeneration=0;
 function refreshActor(){
  const actor=readActor();
  if(!same(actor,lastActor)){lastActor=actor;actorGeneration++;}
  if(remote&&(!same(readActor(),remoteActor)||!authorized("access")))unbindRemote();
  publish();
 }
 // L'accès est une projection volatile du contrôleur natif fourni par l'hôte.
 // L'instance de conversation ne crée ni session Windows ni annuaire.
 function bindRemote(controller){
  if(disposed||!authorized("access")||!controller?.observe||!controller?.setTeamViewerAuthorization)throw Error("Accès diagnostic indisponible.");
  refreshActor();if(remote&&remote!==controller)throw Error("Contrôleur déjà associé.");
  remote=controller;remoteActor=readActor();unRemote();unRemote=remote.subscribe(()=>publish());
  return controller;
 }
 function send(id){
  if(!trace||disposed)return sendCore(id);
  const before=chat?.getState().history.length??0;
  return traceOperation({source:"chat",action:"chat.send",request:{id}},()=>sendCore(id),
   {ref:()=>turns.at(-1)?.historyIndex===before?{source:"chat",scenarioId:key.scenarioId,scenarioVersion:key.scenarioVersion,ticketId:key.ticketId,historyIndex:before}:undefined});
 }
 function sendCore(id){
  refreshActor();
  if(!chat||sending||!authorized("chat.send"))return false;
  const actor=readActor();refreshFacts();
  if(!chat.available().some(x=>x.id===id))return false;
  const before=chat.getState().history.length;
  sending=true;
  try{
   if(!chat.send(id))return false;
   turns.push({messageId:id,historyIndex:before,...actor,...metadata()});
  }finally{sending=false;}
  const added=chat.getState().history.slice(before);
  // Seul un échange NOUVEAU et autorisé peut délivrer un accord.
  // Une restauration ou un remontage de vue n'active jamais un accès.
  if(remote&&definition.chatAuthorization&&same(actor,readActor())){
   const grant=definition.chatAuthorization({messageId:id,reply:added.at(-1),facts:chat.getState().facts,context:actor});
   if(grant&&str(grant.assetId)&&typeof grant.allowed==="boolean"&&authorized("access",{assetId:grant.assetId}))remote.setTeamViewerAuthorization(grant.assetId,grant.allowed,{provenance:"simulated"});
  }
  for(const fn of [...turnListeners])try{fn(copy(turns.at(-1)));}catch(e){onError(e);}
  publish();return true;
 }
 function choice(id){
  if(!trace||disposed)return choiceCore(id);
  const before=decisions.length;
  return traceOperation({source:"diagcore",action:"diagcore.choose",request:{id}},()=>choiceCore(id),
   {status:result=>decisions.length>before?"reussie":result===false?"refusee":"reussie",
    ref:()=>decisions.length>before?{source:"diagcore",scenarioId:key.scenarioId,scenarioVersion:key.scenarioVersion,ticketId:key.ticketId,historyIndex:decisions.at(-1).historyIndex}:undefined});
 }
 function choiceCore(id){
  if(!diag||!authorized("diagnostic.choose")||pending||diag.getState().pending)return false;
  const c=diag.getState().choices.find(x=>x.id===id&&!x.disabled);
  if(!c||!["hypotheses","hypothesis","close","navigation"].includes(c.kind)||c.kind==="navigation"&&id!=="back-checks")return false;
  const actor=readActor(),meta=metadata();pending++;publish();
  queue=queue.then(async()=>{if(!same(actor,readActor())||!authorized("diagnostic.choose"))return false;
   const before=diag.getHistory().length,result=await diag.choose(id);
   if(!disposed&&["hypothesis","close"].includes(c.kind)&&diag.getHistory().length>before)
    decisions.push({choiceId:id,historyIndex:before,...actor,...meta});
   return result;
  }).catch(e=>{onError(e);return false;}).finally(()=>{pending--;publish();});
  return queue;
 }
 // Appel réservé aux frontières natives : retour d'une commande, action ou
 // observation explicite. Les lectures de rendu passives ne passent pas ici.
 // Le projecteur du scénario réduit la donnée aux preuves utiles, sans secrets.
 function recordNative({operationId,assetId,kind,request,result,actor=readActor(),revision=currentRevision()}){
  refreshActor();
  if(!str(operationId)||!str(assetId)||!str(kind)||!validActor(actor)||!same(actor,readActor())||!authorized("observation",{assetId})||!revisionOk(revision)||seen.has(operationId))return Promise.resolve(false);
  // Une opération significative peut ne pas être un contrôle déclaré.
  // Les façades tracent avant l'exécution ; le chemin de consultation
  // explicite ou un appel hôte direct peut encore fournir un résultat ici.
  if(trace&&!trace.has(operationId)){
   const source=kind==="query"?"diagnostic.query":kind==="windows.command"?"windows.command":"assembly";
   traceOperation({source,action:kind==="windows.command"?"windows.command":request?.type??kind,targetId:assetId,operationId,request},()=>result);
  }
  const projected=definition.projectEvidence?.({assembly,assetId,kind,request,result,revision});
  if(!projected)return Promise.resolve(false);
  if(!str(projected.id)||!["verification","intervention"].includes(projected.kind)||!resultOk(projected.result)||projected.result.revision!==revision||projected.kind==="verification"&&!checks.has(projected.id)&&diag||projected.kind==="intervention"&&!interventions.has(projected.id)&&diag)throw Error("Preuve native incompatible avec le scénario.");
  // Les projecteurs peuvent restituer une observation textuelle/structurée,
  // mais pas les paramètres natifs ni un mot de passe saisi.
  const {executed,changed,passed,observation}=projected.result;
  const evidence=copy({operationId,assetId,...actor,...metadata(),id:projected.id,kind:projected.kind,result:{executed,changed,revision,...(typeof passed==="boolean"?{passed}:{}),...(observation!==undefined?{observation}:{})}});
  const generation=actorGeneration;
  seen.add(operationId);pending++;
  queue=queue.then(async()=>{
   // Une intention native reste tracée même si son contexte a expiré.
   // Vérifier la validité avant de publier une preuve ou de modifier ChatCore.
   if(disposed||generation!==actorGeneration||!same(actor,readActor())||!authorized("observation",{assetId})||currentRevision()!==revision)return false;
   observations.push(evidence);
   refreshFacts();
   if(!diag||generation!==actorGeneration||!same(actor,readActor())||!authorized("observation",{assetId})||currentRevision()!==revision||diag.getState().pending)return false;
   const d=diag.getState();
   if(d.phase==="work")return diag.reportExternal({generation:diag.getGeneration(),operationId,kind:evidence.kind,id:evidence.id,result:evidence.result});
   if(d.phase==="checks"&&evidence.kind==="verification"){
    const group=checks.get(evidence.id);
    // Le contrôle consomme exactement cette observation. La sélection du
    // groupe est celle du workflow historique, jamais un clic DOM simulé.
    if(d.choices.some(c=>c.id==="back-group"))diag.choose("back-group");
    diag.choose("group:"+group);
    slot={id:evidence.id,kind:evidence.kind,result:evidence.result};
    try{
     const before=diag.getHistory().length;
     await diag.choose("check:"+evidence.id);
     const last=diag.getHistory().at(-1);
     return diag.getHistory().length===before+1&&last?.id===evidence.id&&last.executed===true;
    }finally{slot=null;}
   }
   return false;
  }).catch(e=>{onError(e);return false;}).finally(()=>{pending--;publish();});
  publish();return queue;
 }
 function validateSaved(){
  if(!saved)return;
  if(!Array.isArray(saved.observations)||!Array.isArray(saved.turns))throw Error("Historique diagnostic invalide.");
  for(const o of saved.observations){
   if(!str(o.operationId)||seen.has(o.operationId)||!str(o.assetId)||!validActor(o)||!resultOk(o.result)||!str(o.id)||!["verification","intervention"].includes(o.kind)||diag&&(o.kind==="verification"?!checks.has(o.id):!interventions.has(o.id)))throw Error("Preuve sauvegardée invalide.");
   seen.add(o.operationId);observations.push(copy(o));
  }
  if(chat){
   chat.restoreState(saved.chat);
   const h=chat.getState().history;let previous=-1;
   for(const t of saved.turns){
    if(!validActor(t)||!Number.isSafeInteger(t.historyIndex)||t.historyIndex<=previous||h[t.historyIndex]?.role!=="me"||h[t.historyIndex]?.id!==t.messageId||h[t.historyIndex+1]?.role!=="client"||h[t.historyIndex+1]?.id!==t.messageId)throw Error("Provenance du dialogue incompatible.");
    turns.push(copy(t));previous=t.historyIndex;
   }
   if(turns.length!==h.filter(m=>m.role==="me").length)throw Error("Provenance du dialogue incomplète.");
  }else if(saved.turns.length)throw Error("Dialogue absent.");
  if(diag){
   diag.restoreState(saved.diagnostic);
   const history=diag.getHistory();
   if(saved.decisions!==undefined&&!Array.isArray(saved.decisions))throw Error("Décisions sauvegardées invalides.");
   let last=-1;for(const d of saved.decisions??[]){
    if(!validActor(d)||!Number.isSafeInteger(d.historyIndex)||d.historyIndex<=last||!["hypothesis","close"].includes(history[d.historyIndex]?.kind)||!str(d.choiceId))throw Error("Provenance du diagnostic incompatible.");
    decisions.push(copy(d));last=d.historyIndex;
   }
  }else if(saved.decisions?.length)throw Error("Diagnostic absent.");
 }
 try{validateSaved();refreshFacts();}catch(e){diag?.destroy();throw e;}
 const unChat=chat?.subscribe(publish)??(()=>{}),unDiag=diag?.subscribe(publish)??(()=>{});
 const unNative=assembly.subscribe(e=>{try{refreshFacts();refreshActor();}catch(error){onError(error);}});
 const source=chat?Object.freeze({getState:()=>chat.getState(),available:()=>authorized("chat.send")?chat.available():[],send,subscribe(fn){const listener=()=>fn(chat.getState());listeners.add(listener);listener();return()=>listeners.delete(listener);}}):null;
 function exportState(){
  if(disposed||sending||pending||diag?.getState().pending)throw Error("Diagnostic non disponible pour la sauvegarde.");
  return copy({format:"r2d3-diagnostic-session",schemaVersion:1,...key,chat:chat?.exportState()??null,diagnostic:diag?.exportState()??null,observations,turns,decisions});
 }
 return Object.freeze({key:copy(key),chatScenario:definition.chat??null,source,observe:snapshot,choose:choice,recordNative,bindRemote,unbindRemote,refreshActor,getRevision:currentRevision,
  ...(trace?{traceOperation,beginTrace}:{}),
  nextOperationId:()=>{let id;do{id=JSON.stringify([key.scenarioId,key.scenarioVersion,key.ticketId])+":observation:"+(++serial);}while(seen.has(id)||trace?.has(id));return id;},
  whenIdle:()=>queue,exportState,subscribe(fn){listeners.add(fn);fn(snapshot());return()=>listeners.delete(fn);},subscribeTurn(fn){turnListeners.add(fn);return()=>turnListeners.delete(fn);},
  destroy(){if(disposed)return;disposed=true;unNative();unChat();unDiag();unbindRemote();diag?.destroy();listeners.clear();turnListeners.clear();remote=null;}
 });
}
