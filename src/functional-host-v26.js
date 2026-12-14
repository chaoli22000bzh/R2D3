import {createAssembly} from "./assembly-v1.js";
import {prepareServiceChange,serviceDefinitions,withServiceDefinitions} from "./service-authoring-v27.js";
import {createParc} from "./parc-core-v1.js";
import {createUsers} from "./users-core-v1.js";
import {createUsersAdapters} from "./users-adapters-v1.js";
import {createD3} from "./d3-core-v1.js";
import {createD3ActorSource} from "./d3-adapters-v1.js";
import {createFunctionalAdapters} from "./functional-adapters-v26.js";
import {createWifiRadioController} from "./wifi-radio-controller-v29.js";

export const CONVERGENCE_VERSION = "1.0.0";
const copy = structuredClone;
const reject = (code, message) => ({status:"rejected", code, message});
const forbidden = () => reject("forbidden", "Action non autorisée.");

export function createFunctionalHost({
 scenario, scope, getContext, clock, can = () => false, commandId = () => crypto.randomUUID(),
 identityModule, resolveSmbCredential, initialAssembly, authoring=false, usersInitial, initialUsers = usersInitial, d3Options = {}, d3 = d3Options, openAgdlp
} = {}) {
 if (![scope?.studentId, scope?.tpId].every(id => typeof id === "string" && id.trim())) {
  throw Error("Le contexte élève et TP est obligatoire.");
 }
 if (typeof getContext !== "function" || typeof clock !== "function") throw Error("Contexte et horloge hôte requis.");
 const instanceScope = {studentId:scope.studentId, tpId:scope.tpId};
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
 const permits = (action, target) => {const ctx=context();return (!current||current.tickets.getActor(ctx.actorId)?.active===true)&&can(action,target,ctx)===true;};

 function build(saved, seed, candidateDefinition=definition) {
  const native = createAssembly({scenario:candidateDefinition, savedState:saved?.assembly, identityModule, resolveSmbCredential});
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
  let initializing = seed;
  const tickets = createD3({
   ...d3, actorSource:createD3ActorSource(users,systemActors), clock, scope:instanceScope,
   initialTickets:seed ? initialTickets : [],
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
  native.subscribe(e=>{
   if(current?.native===native&&e.type==="network.hosted"&&e.commandId.startsWith("resume-"))emit(e);
  });
  // Le candidat radio est validé avant publication, sur son propre registre.
  // Les commandes du contrôleur restent soumises aux permissions du host.
  const radio=createWifiRadioController({assembly:native,can:permits,commandId,saved:saved?.wifiRadio});
  radio.subscribe(()=>{if(current?.radio===radio&&!publishingNative)emit({type:"radio.change",revision:native.getSnapshot().revision});});
  return {native, users, tickets, adapters, radio};
 }

 const start = build(initialAssembly===undefined?null:{assembly:initialAssembly}, true);
 const initial = {...(initialAssembly===undefined?{}:{assembly:copy(initialAssembly)}),users:start.users.exportState(), d3:start.tickets.export()};
 current = start;
 let deleting = false;
 const assembly = {
  query: request => request?.type==="radio.client.status"
   ?current.radio.observeClient(request.targetId,request.portId):current.native.query(request),
  getSnapshot: () => current.native.getSnapshot(),
  subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  dispatch(command) {
   if (!command || !permits(command.type==="network.hosted"?"services.configure":command.type, command.targetId)) return forbidden();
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
 };
 const readUsers = ["listServices","listAssets","listAccounts","getUser","getPhoto","listUsers","usersForAsset","openAgdlp","canOpenAgdlp"];
 const writeUsers = ["addService","renameService","removeService","addUser","updateUser","setActive"];
 const users = Object.fromEntries(readUsers.map(method => [method, (...args) => current.users[method](...args)]));
 for (const method of writeUsers) users[method] = (...args) => {
  if (!permits("users."+method, args[0])) throw Error("Action non autorisée.");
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
  emit({type:"users."+method});
  return result;
 };
 const parc = createParc({assembly, commandId, can:permits, users:{
  listForAsset:users.usersForAsset,
  setForAsset(id, ids) {
   const result=current.adapters.parc.setForAsset(id,ids);
   if(result.status==="applied")emit({type:"users.associate",targetId:id});
   return result;
  }
 }});
 const format = "r2d3-functional-state";
 const radio={
  getState:()=>current.radio.getState(),
  can:(action,target)=>current.radio.can(action,target),
  dispatch:command=>current.radio.dispatch(command)
  // Les vues reçoivent les changements radio sur assembly.subscribe,
  // comme les autres mutations du parc ; pas de double publication.
 };
 function radioSave(candidate=current){
  const value=candidate.radio.exportState();
  return value.radio.plans.length||value.radio.positions.length||value.requests.length?{wifiRadio:value}:{};
 }
 function exportState() {
  if (!permits("save.export", null)) throw Error("Export non autorisé.");
  return {format, version:authoring?2:1, scope:copy(instanceScope),
   ...(authoring?{serviceDefinitions:serviceDefinitions(definition)}:{}),
   assembly:current.native.exportState(), users:current.users.exportState(), d3:current.tickets.export(), ...radioSave()};
 }
 function replace(candidate,candidateDefinition=definition) {
  definition=candidateDefinition;
  current = candidate;
  emit({type:"convergence.restore"});
 }
 function restore(raw) {
  if (!permits("save.restore", null)) throw Error("Restauration non autorisée.");
  if (raw?.format === "r2d3-assembly-state") {
   replace(build({...initial, assembly:raw}, false));
   return;
  }
  if (raw?.format !== format || !(raw.version===1||authoring&&raw.version===2) || !raw.assembly ||
      raw.scope?.tpId !== instanceScope.tpId || raw.scope?.studentId !== instanceScope.studentId ||
      Object.hasOwn(raw,"users") && !raw.users || Object.hasOwn(raw,"d3") && !raw.d3) {
   throw Error("Sauvegarde incompatible avec le contexte élève et TP.");
  }
  const candidateDefinition=raw.version===2?withServiceDefinitions(definition,raw.serviceDefinitions):definition;
  replace(build({...initial, ...raw}, false,candidateDefinition),candidateDefinition);
 }
 const tickets = {
  command: (action, payload) => current.tickets.command(action, payload, context()),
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
 return {
  assembly, parc, users, tickets, radio,
  adapters: {
   get users() { return current.adapters.d3.users; },
   get assets() { return current.adapters.d3.assets; }
  },
  permits, context, exportState, restore,
  ...(authoring?{configureServices(operation){
   if(!permits("services.configure",operation?.assetId))throw Error("Action non autorisée.");
   const before={assembly:current.native.exportState(),users:current.users.exportState(),d3:current.tickets.export(),...radioSave()};
   const change=prepareServiceChange({scenario:definition,state:before.assembly,assembly,operation});
   const candidate=build({...before,assembly:change.state},false,change.scenario);
   for(const c of change.activate){if(!permits(c.type,c.targetId))throw Error("Activation non autorisée.");const r=candidate.native.dispatch({commandVersion:1,id:commandId(),...c});if(r.status!=="applied")throw Error(r.message??r.code);}
   replace(candidate,change.scenario);
   return {success:true};
  },serviceDefinitions:()=>serviceDefinitions(definition)}:{}),
  reset() {
   if (!permits("save.reset", null)) throw Error("Réinitialisation non autorisée.");
   replace(build(initial, false,initialDefinition),copy(initialDefinition));
  }
 };
}

export {createFunctionalHost as createConvergence};
