import {checkOriginalsHistory} from "./scan-originals.js";
import {createAssembly} from "./assembly-v1.js";
import {startStorageRaidClock} from "./storage-raid-clock-v29.js";
import {prepareServiceChange,serviceDefinitions,withServiceDefinitions} from "./service-authoring-v27.js";
import {createParc,categoryOf} from "./parc-core-v1.js";
import {createUsers} from "./users-core-v1.js";
import {createUsersAdapters} from "./users-adapters-v1.js";
import {createD3} from "./d3-core-v1.js";
import {createD3ActorSource} from "./d3-adapters-v1.js";
import {createFunctionalAdapters} from "./functional-adapters-v26.js";
import {createDiagnosticHost} from "./diagnostic-host-v29.js";
import {createDiagnosticCatalog} from "./diagnostic-definitions-v29.js";
import {createWifiRadioController} from "./wifi-radio-controller-v29.js";
import {createPedagogicalTrace} from "./pedagogical-trace-v29.js";

export const CONVERGENCE_VERSION = "1.0.0";
const copy = structuredClone;
const reject = (code, message) => ({status:"rejected", code, message});
const forbidden = () => reject("forbidden", "Action non autorisée.");

export function createFunctionalHost({
 scenario, scope, getContext, clock, can = () => false, commandId = () => crypto.randomUUID(),
 identityModule, resolveSmbCredential, initialAssembly, storageV29=false, canUseUsb=()=>false, authoring=false, usersInitial, initialUsers = usersInitial, d3Options = {}, d3 = d3Options, openAgdlp, diagnosticOptions = {}, pedagogicalDeposit, pedagogicalLaunch
} = {}) {
 if (![scope?.studentId, scope?.tpId].every(id => typeof id === "string" && id.trim())) {
  throw Error("Le contexte élève et TP est obligatoire.");
 }
 if (typeof getContext !== "function" || typeof clock !== "function") throw Error("Contexte et horloge hôte requis.");
 const instanceScope = {studentId:scope.studentId, tpId:scope.tpId};
 const lockedActor=pedagogicalLaunch===undefined?null:{
  id:pedagogicalLaunch?.actorId,level:pedagogicalLaunch?.supportLevel
 };
 if(lockedActor&&(!authoring||typeof lockedActor.id!=="string"||!lockedActor.id.trim()||
  lockedActor.id==="system-admin"||![1,2].includes(lockedActor.level)||
  pedagogicalLaunch?.state?.format!=="r2d3-functional-state"||pedagogicalLaunch.state.version!==2||
  !pedagogicalLaunch.state.users||!pedagogicalLaunch.state.d3))
  throw Error("Contexte de lancement pédagogique invalide.");
 const actorAllowed=(tickets,ctx)=>!lockedActor||ctx.actorId===lockedActor.id&&
  tickets?.getActor(lockedActor.id)?.active===true&&tickets.getActor(lockedActor.id).supportLevel===lockedActor.level;
 let definition = copy(scenario);
 const initialDefinition=copy(scenario);
 const people = copy(initialUsers);
 if (d3.actors?.length) throw Error("Définition D3 incompatible : les techniciens doivent être déclarés dans Users.");
 const systemActors = copy(d3.systemActors ?? []);
 const initialTickets = copy(d3.initialTickets ?? []);
 const listeners = new Set();
 const emit = event => {
  for (const listener of [...listeners]) {
   try { listener(copy(event)); } catch {/* La publication est déjà validée. */}
  }
 };
 const context = () => {
  const {actorId, provenance, step = null} = getContext();
  if (typeof actorId !== "string" || !["actor","student","simulated","system"].includes(provenance)) {
   throw Error("Identité et provenance hôte requises.");
  }
  return {actorId, provenance, step, scope:copy(instanceScope)};
 };
 let current=null, publishingNative=false;
 // Aucune commande hôte d'un utilisateur inactif, même avec une permission de scénario.
 const usbAction=action=>action==="storage.usb.mount"||action==="storage.usb.remove";
 // Le rattachement se fait uniquement depuis une fiche ordinateur pour les techniciens.
 const assignable = target=>{
  if(!current||typeof target!=="string")return false;
  const a=current.native.query({type:"asset.get",targetId:target}).asset;
  if(!a||a.boxConfig||a.wifiConfig||a.vlanConfig||a.routerConfig)return false;
  const p=current.native.query({type:"profile.list"}).profiles.find(x=>x.id===a.profileId);
  return !!p&&["Ordinateurs","Écrans"].includes(categoryOf(a,p));
 };
 // P17 est réservé aux fiches ordinaires du service pédagogique explicite.
 const serviceP17=pedagogicalLaunch?.state?.users?.services?.find(s=>s.name==="TP-P17")?.id;
 const ordinary=u=>!!serviceP17&&u?.supportLevel===0&&u.accountRefs.length===0&&
  u.serviceIds.length===1&&u.serviceIds[0]===serviceP17;
 const permits = (action, target) => {
  if(action==="storage.raid.rebuild.tick")return false;
  const ctx=context();
  if(current&&!current.tickets.getActor(ctx.actorId)?.active)return false;
  if(lockedActor&&["users.addUser","users.updateUser","users.setActive"].includes(action)){
   return !!serviceP17&&!!current&&actorAllowed(current.tickets,ctx)&&can(action,target,ctx)===true&&
    (action==="users.addUser"||ordinary(current.users.getUser(target))&&current.users.getUser(target).active);
  }
  if(lockedActor&&(!current||!actorAllowed(current.tickets,ctx)||action.startsWith("save.")||
    action.startsWith("users.")&&action!=="users.associate"||action==="identity.agdlp"))return false;
  // La permission globale (cible nulle) reste celle du scénario autonome.
  // Une séance verrouillée ou une permission limitée à la fiche exige un ordinateur ou un écran.
  if(action==="users.associate"){
   if(lockedActor)return assignable(target)&&can(action,target,ctx)===true;
   if(can(action,target,ctx)!==true)return false;
   return target==null||can(action,null,ctx)===true||assignable(target);
  }
  return can(action,target,ctx)===true||storageV29&&usbAction(action)&&canUseUsb(action,target,getContext(),current?.native)===true;
 };

 function build(saved, seed, candidateDefinition=definition) {
  const native = createAssembly({scenario:candidateDefinition, savedState:saved?.assembly, identityModule, resolveSmbCredential,storageV29,
   // L'identité provient de l'hôte, jamais des paramètres d'une commande.
   getScanActor:()=>{
    const {actorId,provenance}=context();
    return provenance==="actor"||provenance==="student"?actorId:null;
   }
  });
  checkOriginalsHistory(candidateDefinition.scanOriginals,saved?.assembly?.modules?.scanOriginals,saved?.pedagogicalTrace,saved?.assembly?.modules?.canonScan);
  const readIdentity = request => native.query({type:"identity.query", request});
  function getAgdlpSession() {
   const sessionId = getContext().identitySessionId;
   const session = readIdentity({type:"session.list"}).data?.items.find(s => s.id === sessionId && s.active);
   if (!session) return null;
   const account = readIdentity({type:"account.list"}).data?.items.find(a => a.id === session.accountId);
   return account?.enabled && !account.locked ? session : null;
  }
  const sources = createUsersAdapters({assembly:native, openAgdlp(reference) {
   const session = getAgdlpSession();
   if (!permits("identity.agdlp", reference) || !session) throw Error("Une session Windows habilitée est requise.");
   return openAgdlp ? openAgdlp({session, reference}) : {session, reference};
  }});
  const users = createUsers({adapters:sources, initialState:people});
  if (saved && Object.hasOwn(saved, "users")) users.restore(saved.users);
  const adapters = createFunctionalAdapters({assembly:native,users});
  const diagnosticCatalog=createDiagnosticCatalog(candidateDefinition.diagnosticDefinitions);
  let diagnostic;
  let initializing = seed;
  const tickets = createD3({
   ...d3, actorSource:createD3ActorSource(users,systemActors), clock, scope:instanceScope,
   initialTickets:seed ? initialTickets : [],
   canClose:(ticket,ctx)=>(d3.canClose?.(ticket,ctx)??true)&&diagnosticCatalog.canCloseTicket(ticket.id,key=>diagnostic?.observe(key)??null),
   authorize:(action, payload, ctx) => initializing || permits("d3."+action, payload) &&
    (d3.authorize?.(action, payload, ctx) ?? true),
   guard:(action, payload, ctx, state) => {
    const current = state.tickets.find(t => t.id === payload.ticketId);
    if (action === "create" || action === "qualify") {
     for (const [field, adapter] of [["requester",adapters.d3.users],["asset",adapters.d3.assets]]) {
      const id = payload[field];
      if (id != null && id !== current?.[field] && !adapter.get(id)?.available) {
       throw Error("Référence indisponible : "+id);
      }
     }
    }
    return d3.guard?.(action, payload, ctx, state) ?? true;
   }
  });
  initializing = false;
  if (saved && Object.hasOwn(saved,"d3")) {
   const savedScope=saved.d3.scope;
   if(savedScope?.tpId!==instanceScope.tpId||savedScope?.studentId!==instanceScope.studentId) {
    throw Error("Sauvegarde D3 incompatible avec le contexte élève et TP.");
   }
   tickets.restore({...saved.d3,scope:instanceScope});
  }
  // Le catalogue et les projections appartiennent au candidat, pas à l'ancien
  // parc. Les résolveurs de C2 sont injectés par le code hôte, jamais par le JSON.
  const diagnosticAssembly=Object.freeze({query:q=>q?.type==="radio.client.status"?radio.observeClient(q.targetId,q.portId):native.query(q),getSnapshot:native.getSnapshot,
   subscribe(fn){const unNative=native.subscribe(fn),unRadio=radio.subscribe(()=>fn({type:"radio.change"}));return ()=>{unNative();unRadio();};}});
  const environment={assembly:diagnosticAssembly,tickets,users,scope:copy(instanceScope)};
  const keyOf=k=>JSON.stringify([k.scenarioId,k.scenarioVersion,k.ticketId??null]);
  const diagnosticList=()=>{
   const entries=[...diagnosticCatalog.list(),...(diagnosticOptions.listDefinitions?.(environment)??[])];
   const seen=new Set();
   return entries.map(k=>{
    if(typeof k?.scenarioId!=="string"||!k.scenarioId||typeof k.scenarioVersion!=="string"||!k.scenarioVersion||k.ticketId!=null&&typeof k.ticketId!=="string"||seen.has(keyOf(k)))throw Error("Catalogue diagnostic incompatible.");
    seen.add(keyOf(k));return {scenarioId:k.scenarioId,scenarioVersion:k.scenarioVersion,ticketId:k.ticketId??null,label:k.label??"Diagnostic"};
   });
  };
  const ticketFor=id=>tickets.observe().tickets.find(t=>t.id===id);
  const descriptor=k=>diagnosticCatalog.describe(k)??diagnosticOptions.describe?.(k,environment)??null;
  const resolveDefinition=k=>{
   if(k.ticketId!=null&&!ticketFor(k.ticketId)||!diagnosticList().some(x=>keyOf(x)===keyOf(k)))return null;
   return diagnosticCatalog.resolveDefinition(k)??diagnosticOptions.resolveDefinition?.(k,environment)??null;
  };
  function canDiagnostic(request){
   const ctx=context(),{action,scenarioId,scenarioVersion,ticketId=null,assetId}=request;
   const k={scenarioId,scenarioVersion,ticketId};
   if(!tickets.getActor(ctx.actorId)?.active||!actorAllowed(tickets,ctx)||!resolveDefinition(k))return false;
   if(ticketId!==null){
    const t=ticketFor(ticketId),currentActor=t?.escalation?.n2??t?.assignee;
    if(!t||currentActor!==ctx.actorId||!["En cours","Résolu"].includes(t.status))return false;
    // Le titulaire initial demeure l'interlocuteur du demandeur en escalade.
    if(action==="chat.send"&&t.escalation)return false;
    // Une confirmation de résolution est possible sans rouvrir ni modifier
    // le ticket ; une nouvelle intervention technique exige En cours.
    if(t.status==="Résolu"&&!["diagnostic.open","chat.send","diagnostic.choose","diagnostic.close"].includes(action))return false;
   }
   if(assetId!==undefined){
    const d=descriptor(k),ids=[...(d?.access?.targets??[]),...(d?.technicalTargets??[])].map(t=>t.assetId);
    if(ids.length&&!ids.includes(assetId))return false;
   }
   const permission=action.startsWith("diagnostic.")?action:"diagnostic."+action;
   return can(permission,{...k,...(assetId===undefined?{}:{assetId})},ctx)===true&&
    (diagnosticOptions.canInteract?.({...request,context:ctx},environment)??true)===true;
  }
  // Le candidat radio est validé avant publication, sur son propre registre.
  // Les commandes du contrôleur restent soumises aux permissions du host.
  const radio=createWifiRadioController({assembly:native,can:permits,commandId,saved:saved?.wifiRadio});
  const trace=createPedagogicalTrace({
   read295:(kind,id,portId)=>{
    // Lecture locale seulement lors d’une commande Outlook, jamais au rafraîchissement.
    if(kind==="user298")return users.getUser(id);
    if(kind==="admin298")return native.exportState().modules.identity.administratorAssignments.some(a=>
     a.principalId===id.principalId&&a.scope===id.scope&&a.machineId===id.machineId);
    if(kind==="mail297")return Object.fromEntries(Object.entries(native.exportState().modules.mail)
     .map(([server,m])=>[server,m.events.length]));
    if(kind==="vpn297"){
     const v=native.query({type:"network.vpn.remote.status",clientId:id});
     if(!v.success||!v.connected)return null;
     const {routerId,sessionId,serverAddress,vpnAddress}=v.session;
     return {routerId,sessionId,serverAddress,vpnAddress};
    }

    if(kind==="printer296")return native.query({type:"print.status",targetId:id}).printer;
    if(kind==="usb296")return native.query({type:"storage.usb.list"}).spaces;
    if(kind==="files296")return native.query({type:"storage.files",targetId:id,letter:portId}).files;
    if(kind==="service296"){
     const p=portId;
     if(p.service==="dns"||p.service==="dhcp"){
      const a=native.query({type:"asset.get",targetId:id}).asset;
      const config=a[p.service+"ServerConfig"];
      return !config?"absent":a[p.service+"RestartAt"]?"restarting":config.enabled?"available":"unavailable";
     }
     return native.query({type:"network.applicationService",targetId:id,portId:p.portId,service:p.service}).status;
    }

    if(kind==="links")return users.usersForAsset(id).map(u=>u.id);
    if(kind==="linksNTFS")return native.exportState().modules.identity.groupMemberships;
    if(kind==="asset295")return native.query({type:"asset.get",targetId:id}).asset;
    return native.query({type:"network.wifi.association",targetId:id,portId});
   },
   readR2:kind=>kind==="vlan"||kind==="dhcp"?native.getSnapshot():native.exportState().modules,scope,scenario:candidateDefinition,clock,getContext:context,getRevision:()=>native.getSnapshot().revision,
   getTicket:actorId=>tickets.currentTicket(actorId),saved:saved?.pedagogicalTrace,legacy:!seed});
  diagnostic=createDiagnosticHost({assembly:diagnosticAssembly,scope:instanceScope,clock,getContext:context,trace,
   resolveDefinition,canInteract:canDiagnostic,engines:diagnosticOptions.engines??globalThis,
   saved:saved&&Object.hasOwn(saved,"diagnostic")?saved.diagnostic:undefined,onError:diagnosticOptions.onError});
  const unDiagnostic=tickets.subscribe(()=>diagnostic.refreshContext());
  const unNative=native.subscribe(e=>{
   if(current?.native===native&&(e.type==="network.hosted"&&e.commandId.startsWith("resume-")||e.type==="storage.raid.rebuild.tick")){
    // La progression RAID reste une conséquence native dans l'état Storage ;
    // chaque tick n'est pas une nouvelle action pédagogique.
    if(e.type==="network.hosted")trace.run({source:"system",action:e.type,targetId:e.targetId,operationId:e.commandId,provenance:"system",ticketId:null,revisionBefore:Math.max(0,e.revision-1)},()=>({status:"applied",revision:e.revision}));
    emit(e);
   }
  });
  const unRadio=radio.subscribe(()=>{if(current?.radio===radio&&!publishingNative)emit({type:"radio.change",revision:native.getSnapshot().revision});});
  return {native, users, tickets, adapters,radio,diagnostic,trace,diagnosticList,descriptor,canDiagnostic,
   destroyDiagnostic(){unDiagnostic();diagnostic.destroy();},
   dispose(){trace.dispose();unRadio();unNative();this.destroyDiagnostic();}};

 }

 const start = build(initialAssembly===undefined?null:{assembly:initialAssembly}, true);
 const initial = {...(initialAssembly===undefined?{}:{assembly:copy(initialAssembly)}),users:start.users.exportState(), d3:start.tickets.export()};
 current = start;
 const stopStorageClock=storageV29?startStorageRaidClock({getAssembly:()=>current&&({getSnapshot:current.native.getSnapshot,dispatch:current.native.dispatchStorageTick})}):()=>{};
 let deleting = false;
 const assembly = {
  query: request => request?.type==="radio.client.status"
   ?current.radio.observeClient(request.targetId,request.portId):current.native.query(request),
  getSnapshot: () => current.native.getSnapshot(),
  subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  traceOperation:(spec,fn,options)=>current.trace.run(spec,fn,options),
  beginTrace:spec=>current.trace.begin(spec),
  dispatch(command) {
   if(!command||typeof command.type!=="string")return current.trace.run({source:"assembly",action:"assembly.invalid"},()=>forbidden());
   return current.trace.run({source:"assembly",action:command.type,targetId:command.targetId,operationId:typeof command.id==="string"&&command.id?command.id:undefined,request:command},()=>dispatchNative(command));
  }
 };
 function dispatchNative(command,automatic=false){
   if(command?.type==="winprint.advance"&&!automatic)return forbidden();
   if(!command||command.type==="storage.raid.rebuild.tick")return forbidden();
   const allowed=automatic||permits(command.type==="network.hosted"?"services.configure":command.type,command.targetId);
   // Une autorisation USB ne donne aucun droit sur les volumes locaux,
   // les autres destinations du scanner, ni sur les services.
   const usbScoped=storageV29&&!allowed&&["storage.file.write","scan.submit"].includes(command.type)&&
    permits("storage.usb.mount",command.targetId)&&(
     command.type==="storage.file.write"
      ? current.native.query({type:"storage.readers",targetId:command.targetId}).readers?.some(r=>r.type==="usb"&&r.available&&r.letter===command.params?.letter)
      : command.params?.destination==="usb_key"&&current.native.query({type:"storage.usb.list"}).spaces?.some(s=>s.id===command.params.spaceId&&s.mount?.assetId===command.targetId)
    );
   if(!allowed&&!usbScoped)return forbidden();
   if (deleting) return reject("command_busy", "Une suppression est déjà en cours.");
   // Conserver l'autorisation network.wifi.connect, y compris via les
   // façades Windows et accès distant, sans second chemin privilégié.
   if(command.type==="network.wifi.connect"&&command.params?.automatic===true&&
      current.radio.observeClient(command.targetId,command.params.portId).positioned){
    const revision=current.native.getSnapshot().revision;
    if(command.commandVersion!==1||typeof command.id!=="string"||!command.id||
       typeof command.params.portId!=="string"||Object.keys(command.params).some(k=>!["portId","automatic"].includes(k)))
     return reject("invalid_command","Paramètres ou cible invalides.");
    if(command.expectedRevision!==undefined&&command.expectedRevision!==revision)
     return reject("revision_conflict","Révision attendue différente.");
    const result=current.radio.dispatch({type:"radio.client.connect",targetId:command.targetId,params:{portId:command.params.portId},id:command.id});
    return result.success?{status:"applied",revision:current.native.getSnapshot().revision,
     changed:revision!==current.native.getSnapshot().revision,result:{...result,message:result.reason??result.message}}:reject(result.code,result.message);
   }
   let event, response;
   const unsubscribe = current.native.subscribe(value => { event = value; });
   try {
    if (command.type !== "asset.remove") response=current.native.dispatch(command);
    else {
     deleting = true;
     response=current.users.removeAssetWith(command.targetId, () => current.native.dispatch(command));
    }
   } finally {
    deleting = false;
    unsubscribe();
    if(event){
     // Publication après la transaction native et les bascules associées.
     // Un défaut du raccordement radio ne peut annuler une commande déjà appliquée.
     publishingNative=true;
     try{
      if(response?.status==="applied"){
       const transitions=current.radio.afterNative(command);
       if(transitions.length)response={...response,revision:current.native.getSnapshot().revision,radioTransitions:transitions};
      }
     }catch(error){if(response?.status==="applied")response={...response,radioWarning:error.message};}
     finally{publishingNative=false;emit({...event,revision:current.native.getSnapshot().revision});}
    }
   }
   if(!event&&response?.status==="applied"&&["network.wifi.disconnect","network.wifi.set"].includes(command.type)){
    // Une déconnexion déjà sans association peut annuler une intention.
    current.radio.afterNative(command);
   }
   return response;
 }
 const readUsers = ["listServices","listAssets","listAccounts","getUser","getPhoto","listUsers","usersForAsset","openAgdlp","canOpenAgdlp"];
 const writeUsers = ["addService","renameService","removeService","addUser","updateUser","setActive"];
 const users = Object.fromEntries(readUsers.map(method => [method, (...args) => current.users[method](...args)]));
 for (const method of writeUsers) users[method] = (...args) => current.trace.run({source:"users",action:"users."+method,targetId:typeof args[0]==="string"?args[0]:null,
  request:typeof args[0]==="object"?args[0]:typeof args[1]==="object"?args[1]:{value:args[1]}},()=>{
  if (!permits("users."+method, args[0])) throw Error("Action non autorisée.");
  if(lockedActor&&["addUser","updateUser","setActive"].includes(method)){
   if(method==="setActive"){
    if(args[1]!==false)throw Error("Seule la désactivation est autorisée.");
   }else{
    const before=method==="addUser"?{supportLevel:0,accountRefs:[]} : current.users.getUser(args[0]);
    const patch=method==="addUser"?args[0]:args[1];
    if(!ordinary({...before,...patch}))throw Error("Choisissez uniquement TP-P17, sans compte ni niveau de support.");
   }
  }
  if ((method === "addUser" || method === "updateUser") && !permits("users.associate", null)) {
   const patch = method === "addUser" ? args[0] : args[1];
   const before = method === "updateUser" ? current.users.getUser(args[0]) : {};
   if (["assetIds","accountRefs"].some(key => Object.hasOwn(patch, key) &&
    JSON.stringify(patch[key]) !== JSON.stringify(before[key] ?? []))) throw Error("Rattachement non autorisé.");
  }
  if (method === "updateUser" || method === "setActive") {
   const [id, value] = args;
   const before = current.users.getUser(id);
   const levelChange = method === "updateUser" && Object.hasOwn(value,"supportLevel") && value.supportLevel !== before.supportLevel;
   const deactivation = method === "setActive" && value === false && before.active;
   if ((levelChange || deactivation) && current.tickets.hasOpenResponsibility(id)) {
    throw Error((levelChange?"Modification du niveau impossible : ":"Désactivation impossible : ")+"technicien lié à un ticket non clôturé ou à une escalade active.");
   }
  }
  const result = current.users[method](...args);
  current.diagnostic.refreshContext();
  emit({type:"users."+method});
  return result;
 },{errorStatus:"refusee"});
 const parc = createParc({assembly, commandId, can:permits, users:{
  listForAsset:users.usersForAsset,
  setForAsset(id, ids) {
   return current.trace.run({source:"users",action:"users.associate",targetId:id,request:{userId:ids}},()=>{
    if(!permits("users.associate",id))return forbidden();
    if(lockedActor){
     if(!Array.isArray(ids)||new Set(ids).size!==ids.length)return forbidden();
     const wanted=new Set(ids);
     if(current.users.listUsers().some(u=>!u.active&&u.assetIds.includes(id)!==wanted.has(u.id)))return forbidden();
    }
    const result=current.adapters.parc.setForAsset(id,ids);
    if(result.status==="applied")emit({type:"users.associate",targetId:id});
    return result;
   });
  }
 }});
 const format = "r2d3-functional-state";
 const radio={
  getState:()=>current.radio.getState(),
  can:(action,target)=>current.radio.can(action,target),
  dispatch:command=>current.trace.run({source:"radio",action:command?.type??"radio.invalid",targetId:command?.targetId,operationId:command?.id,request:command},()=>current.radio.dispatch(command))
  // Les vues reçoivent les changements radio sur assembly.subscribe,
  // comme les autres mutations du parc ; pas de double publication.
 };
 function radioSave(candidate=current){
  const value=candidate.radio.exportState();
  return value.radio.plans.length||value.radio.positions.length||value.requests.length?{wifiRadio:value}:{};
 }
 function traceSave(candidate=current){return candidate.trace.hasEntries()?{pedagogicalTrace:candidate.trace.exportState()}:{};}
 // Sérialiseur commun privé : aucune nouvelle permission d’export administratif.
 function serializeState() {
  const diagnostic=current.diagnostic.exportState();
  return {format, version:authoring?2:1, scope:copy(instanceScope),
   ...(authoring?{serviceDefinitions:serviceDefinitions(definition)}:{}),
   assembly:current.native.exportState(), users:current.users.exportState(), d3:current.tickets.export(),
   ...radioSave(), ...traceSave(), ...(diagnostic.sessions.length?{diagnostic}:{})};
 }
 function exportState() {
  if (!permits("save.export", null)) throw Error("Export non autorisé.");
  return serializeState();
 }
 // Raccordement candidat C2 : le transport appartient exclusivement à l’hôte.
 // Désactivé sans transport injecté ; aucun accès au JSON dans le retour élève.
 let submitting=false, destroyed=false;
 async function submitPedagogicalWork() {
  const fail=(code,message)=>({ok:false,code,message});
  if(destroyed||!authoring||typeof pedagogicalDeposit!=="function")
   return fail("UNAVAILABLE","Remise pédagogique indisponible.");
  const ctx=context(),actor=current.tickets.getActor(ctx.actorId);
  if(!actor?.active||![1,2].includes(actor.supportLevel)||!permits("pedagogical.submit",null))
   return fail("UNAUTHORIZED","Remise pédagogique non autorisée.");
  if(submitting)return fail("CONFLICT","Une remise est déjà en cours.");
  submitting=true;
  try{
   // L’export des traces refuse une opération encore en cours ; ne pas la tronquer.
   const state=serializeState();
   const result=await pedagogicalDeposit({state,actorId:ctx.actorId});
   // L’hôte doit relayer un acquittement de dépôt durable, jamais le simple envoi.
   if(result?.ok===true&&typeof result.depositId==="string"&&result.depositId.trim()&&
      Number.isSafeInteger(result.revision)&&result.revision>=0)
    return {ok:true,depositId:result.depositId,revision:result.revision};
   if(result?.ok===false&&["UNAVAILABLE","UNAUTHORIZED","INVALID","CONFLICT","TOO_LARGE","FAILED"].includes(result.code))
    return fail(result.code,"Remise non confirmée. Réessayer si autorisé.");
   return fail("FAILED","Le dépôt n’a pas été confirmé.");
  }catch{
   return fail("FAILED","Remise impossible : vérifier les actions en cours et la connexion.");
  }finally{submitting=false;}
 }
 function replace(candidate,candidateDefinition=definition) {
  const previous=current;
  // Le candidat a intégralement passé les validations, y compris diagnostic.
  // Une erreur de destruction d'une ancienne vue ne doit pas annuler le commit.
  try{previous?.dispose();}catch{/* Nettoyage isolé. */}
  definition=candidateDefinition;
  current = candidate;
  emit({type:"convergence.restore"});
 }
 function restore(raw) {
  if (!permits("save.restore", null)) throw Error("Restauration non autorisée.");
  return restoreState(raw);
 }
 // Initialisation privée, appelée uniquement par le constructeur pédagogique.
 function restoreState(raw) {
  if (raw?.format === "r2d3-assembly-state") {
   replace(build({...initial, assembly:raw}, false));
   return;
  }
  if (raw?.format !== format || !(raw.version===1||authoring&&raw.version===2) || !raw.assembly ||
      raw.scope?.tpId !== instanceScope.tpId || raw.scope?.studentId !== instanceScope.studentId ||
      Object.hasOwn(raw,"users") && !raw.users || Object.hasOwn(raw,"d3") && !raw.d3 ||
      Object.hasOwn(raw,"diagnostic") && !raw.diagnostic || Object.hasOwn(raw,"pedagogicalTrace")&&!raw.pedagogicalTrace) {
   throw Error("Sauvegarde incompatible avec le contexte élève et TP.");
  }
  const candidateDefinition=raw.version===2?withServiceDefinitions(definition,raw.serviceDefinitions):definition;
  replace(build({...initial, ...raw}, false,candidateDefinition),candidateDefinition);
 }
 const tickets = {
  command: (action, payload, {operationId}={}) => {
   const candidate=current,ctx=context(),before=candidate.tickets.observe().revision;
   return candidate.trace.run({source:"d3",action:"d3."+action,ticketId:payload?.ticketId??null,operationId,request:{ticketId:payload?.ticketId}},()=>candidate.tickets.command(action,payload,ctx),
    {errorStatus:"refusee",ref:()=>{const state=candidate.tickets.observe(),revision=state.revision;return revision>before?{source:"d3",revision,ticketId:state.events.at(-1)?.ticketId??null}:undefined;}});
  },
  observe: () => current.tickets.observe(),
  list: filters => current.tickets.list(filters),
  isBusy: id => current.tickets.isBusy(id),
  getActor: id => current.tickets.getActor(id),
  listTechnicians: () => current.tickets.listTechnicians(),
  hasOpenResponsibility: id => current.tickets.hasOpenResponsibility(id),
  assignmentRoute: (id,destination) => current.tickets.assignmentRoute(id,destination,context()),
  assignedCount: id => current.tickets.assignedCount(id),
  currentTicket: id => current.tickets.currentTicket(id),
  subscribe(listener) {
   let unsubscribe = current.tickets.subscribe(listener);
   const onReplace = ({type}) => {
    if (type.startsWith("users.")) { listener(current.tickets.observe()); return; }
    if (type !== "convergence.restore") return;
    unsubscribe();
    unsubscribe = current.tickets.subscribe(listener);
    listener(current.tickets.observe());
   };
   listeners.add(onReplace);
   return () => { unsubscribe(); listeners.delete(onReplace); };
  }
 };
 const diagnostic={
  list({ticketId=null}={}){return current.diagnosticList().filter(k=>k.ticketId===ticketId&&current.canDiagnostic({action:"diagnostic.open",...k}));},
  can(key,action="diagnostic.open",assetId){return current.canDiagnostic({...key,action,assetId});},
  describe(key){if(!current.canDiagnostic({...key,action:"diagnostic.open"}))throw Error("Diagnostic non autorisé.");return current.descriptor(key);},
  open(key){return current.diagnostic.open(key);},
  refreshContext(){current.diagnostic.refreshContext();},
  destroy(){current.destroyDiagnostic();}
 };
 // Une progression est une conséquence système et ne donne aucun crédit de manipulation.
 let printTimer=null;
 const wake=new Set();
 function schedulePrint(event){
  if(destroyed)return;
  if(event?.type==="convergence.restore"){clearTimeout(printTimer);printTimer=null;wake.clear()}
  const waiting=current.native.query({type:"winprint.pending"}).items;
  const key=j=>j.pc+"/"+j.jobId;
  if(event&&event.type!=="winprint.advance")for(const j of waiting)if(j.status==="blocked")wake.add(key(j));
  if(printTimer)return;
  const ready=waiting.filter(j=>j.status!=="blocked"||wake.has(key(j)));
  if(!ready.length)return;
  printTimer=setTimeout(()=>{
   printTimer=null;
   if(destroyed)return;
   for(const task of ready){
    const {pc,id,jobId,status}=task;
    if(!current.native.query({type:"winprint.pending"}).items.some(j=>j.pc===pc&&j.id===id&&j.jobId===jobId&&j.status===status))continue;
    wake.delete(key(task));
    const c={commandVersion:1,targetId:pc,type:task.hardware?"print.advance":"winprint.advance",params:task.hardware?{}:{id,jobId},id:commandId()};
    current.trace.run({source:"assembly",action:c.type,operationId:c.id,targetId:pc,request:c,provenance:"system",ticketId:null},()=>dispatchNative(c,true));
   }
   schedulePrint();
  },2200);
  printTimer.unref?.();
 }
 listeners.add(schedulePrint);
 schedulePrint({type:"initial"});
 if(lockedActor){
  try{
   restoreState(pedagogicalLaunch.state);
   if(!actorAllowed(current.tickets,context()))throw Error("Technicien N1/N2 actif attendu.");
  }catch(error){clearTimeout(printTimer);stopStorageClock();current.dispose();listeners.clear();throw error;}
 }
 return {
  assembly, parc, users, tickets,radio,diagnostic,
  adapters: {
   get users() { return current.adapters.d3.users; },
   get assets() { return current.adapters.d3.assets; }
  },
  permits, context, exportState, restore, submitPedagogicalWork,
  destroy(){destroyed=true;clearTimeout(printTimer);stopStorageClock();current.dispose();listeners.clear();},
  ...(authoring?{configureServices(operation){
   const source=current, spec={source:"services",action:operation?.type??"services.invalid",targetId:operation?.assetId,request:{assetId:operation?.assetId,portId:operation?.portId}};
   let candidate;
   try{
    if(!permits("services.configure",operation?.assetId))throw Error("Action non autorisée.");
    const diagnosticState=current.diagnostic.exportState();
    const before={assembly:current.native.exportState(),users:current.users.exportState(),d3:current.tickets.export(),
     ...radioSave(), pedagogicalTrace:source.trace.exportState(), ...(diagnosticState.sessions.length?{diagnostic:diagnosticState}:{})};
    // Le candidat est reconstruit avant application. Lire l'état initial sur l'ancien hôte.
    if(["mail.service.set","http.service.set","cloud.service.set","identity.smb.enable"].includes(operation.type)){
     const service=operation.type==="identity.smb.enable"?"smb":operation.type==="cloud.service.set"?"https":operation.service??"http";
     const portId=operation.portId;
     const before=source.native.query({type:"network.applicationService",targetId:operation.assetId,portId,service}).status;
     spec.measure296={portId,service,before};
    }
    const change=prepareServiceChange({scenario:definition,state:before.assembly,assembly,operation});
    candidate=build({...before,assembly:change.state},false,change.scenario);
    const result=candidate.trace.run({...spec,revisionBefore:source.native.getSnapshot().revision},()=>{
     for(const c of change.activate){if(!permits(c.type,c.targetId))throw Error("Activation non autorisée.");const r=candidate.native.dispatch({commandVersion:1,id:commandId(),...c});if(r.status!=="applied")throw Error(r.message??r.code);}
     return {success:true};
    });
    replace(candidate,change.scenario);return result;
   }catch(e){candidate?.dispose();return source.trace.run(spec,()=>{throw e;},{errorStatus:"refusee"});}
  },serviceDefinitions:()=>serviceDefinitions(definition)}:{}),
  reset() {
   if (!permits("save.reset", null)) throw Error("Réinitialisation non autorisée.");
   replace(build(initial, false,initialDefinition),copy(initialDefinition));
  }
 };
}

export {createFunctionalHost as createConvergence};
