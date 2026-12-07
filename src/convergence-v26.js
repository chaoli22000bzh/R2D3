import {createAssembly} from "./assembly-v1.js";
import {createParc} from "./parc-core-v1.js";
import {createUsers} from "./users-core-v1.js";
import {createUsersAdapters} from "./users-adapters-v1.js";
import {createD3} from "./d3-core-v1.js";
import {createD3Adapters} from "./d3-adapters-v1.js";

export const CONVERGENCE_VERSION = "1.0.0";
const copy = structuredClone;
const normalize = value => String(value).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const reject = (code, message) => ({status:"rejected", code, message});
const forbidden = () => reject("forbidden", "Action non autorisée.");

export function createConvergence({
 scenario, scope, getContext, clock, can = () => false, commandId = () => crypto.randomUUID(),
 identityModule, resolveSmbCredential, initialUsers, d3: d3Options = {}
} = {}) {
 if (![scope?.studentId, scope?.tpId].every(id => typeof id === "string" && id.trim())) {
  throw Error("Le contexte élève et TP est obligatoire.");
 }
 if (typeof getContext !== "function" || typeof clock !== "function") throw Error("Contexte et horloge hôte requis.");
 const instanceScope = {studentId:scope.studentId, tpId:scope.tpId};
 const definition = copy(scenario);
 const people = copy(initialUsers);
 const actors = copy(d3Options.actors ?? []);
 const initialTickets = copy(d3Options.initialTickets ?? []);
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
 const permits = (action, target) => can(action, target, context()) === true;

 function build(saved, seed) {
  const native = createAssembly({scenario:definition, savedState:saved?.assembly, identityModule, resolveSmbCredential});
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
   return {session, reference};
  }});
  const users = createUsers({adapters:sources, initialState:people});
  if (saved && Object.hasOwn(saved, "users")) users.restore(saved.users);
  const asset = id => native.query({type:"asset.get", targetId:id}).asset;
  const listAssets = () => native.query({type:"asset.list"}).assets;
  const projectAsset = a => ({id:a.id, label:a.name, detail:[a.model, a.serialNumber].filter(Boolean).join(" · ")});
  const findAssets = (assets, query) => assets.map(projectAsset).filter(a => normalize(a.label+" "+a.detail+" "+a.id).includes(normalize(query.trim())));
  const projectUser = u => ({
   id:u.id,
   label:[u.firstName, u.lastName].join(" "),
   detail:[u.email, u.serviceIds.map(id => users.listServices().find(s => s.id === id)?.name).filter(Boolean).join(", "), u.id, ...(u.active ? [] : ["Inactif"])].filter(Boolean).join(" · ")
  });
  const adapters = createD3Adapters({
   users:{
    get:id => projectUser(users.getUser(id)),
    search:query => users.listUsers({search:query}).map(projectUser)
   },
   assets:{
    get:id => asset(id) ? projectAsset(asset(id)) : null,
    search:query => findAssets(listAssets(), query),
    searchByUser:(id, query) => {
     const ids = new Set(users.getUser(id).assetIds);
     return findAssets(listAssets().filter(a => ids.has(a.id)), query);
    }
   }
  });
  const tickets = createD3({
   ...d3Options, actors, clock, scope:instanceScope,
   initialTickets:seed ? initialTickets : [],
   authorize:(action, payload, ctx) => permits("d3."+action, payload) &&
    (d3Options.authorize?.(action, payload, ctx) ?? true),
   guard:(action, payload, ctx, state) => {
    const current = state.tickets.find(t => t.id === payload.ticketId);
    if (action === "create" || action === "qualify") {
     for (const [field, adapter] of [["requester",adapters.users],["asset",adapters.assets]]) {
      const id = payload[field];
      if (id != null && id !== current?.[field] && !adapter.get(id)?.available) {
       throw Error("Référence indisponible : "+id);
      }
     }
    }
    return d3Options.guard?.(action, payload, ctx, state) ?? true;
   }
  });
  if (saved && Object.hasOwn(saved, "d3")) tickets.restore(saved.d3);
  return {native, users, tickets, adapters, getAgdlpSession};
 }

 const start = build(null, true);
 const initial = {users:start.users.exportState(), d3:start.tickets.export()};
 let current = start;
 let deleting = false;
 const assembly = {
  query: request => current.native.query(request),
  getSnapshot: () => current.native.getSnapshot(),
  subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  dispatch(command) {
   if (!command || !permits(command.type, command.targetId)) return forbidden();
   if (deleting) return reject("command_busy", "Une suppression est déjà en cours.");
   let event;
   const unsubscribe = current.native.subscribe(value => { event = value; });
   try {
    if (command.type !== "asset.remove") return current.native.dispatch(command);
    deleting = true;
    return current.users.removeAssetWith(command.targetId, () => current.native.dispatch(command));
   } finally {
    deleting = false;
    unsubscribe();
    if (event) emit(event);
   }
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
  const result = current.users[method](...args);
  emit({type:"users."+method});
  return result;
 };
 const parc = createParc({assembly, commandId, can:permits, users:{
  listForAsset:users.usersForAsset,
  setForAsset(id, ids) {
   try {
    current.users.setForAsset(id, ids);
    emit({type:"users.associate", targetId:id});
    return {status:"applied"};
   } catch (error) {
    return reject("invalid_association", error.message);
   }
  }
 }});
 const format = "r2d3-convergence-state";
 function exportState() {
  if (!permits("save.export", null)) throw Error("Export non autorisé.");
  return {format, version:1, scope:copy(instanceScope),
   assembly:current.native.exportState(), users:current.users.exportState(), d3:current.tickets.export()};
 }
 function replace(candidate) {
  current = candidate;
  emit({type:"convergence.restore"});
 }
 function restore(raw) {
  if (!permits("save.restore", null)) throw Error("Restauration non autorisée.");
  if (raw?.format === "r2d3-assembly-state") {
   replace(build({...initial, assembly:raw}, false));
   return;
  }
  if (raw?.format !== format || raw.version !== 1 || !raw.assembly ||
      raw.scope?.tpId !== instanceScope.tpId || raw.scope?.studentId !== instanceScope.studentId ||
      Object.hasOwn(raw,"users") && !raw.users || Object.hasOwn(raw,"d3") && !raw.d3) {
   throw Error("Sauvegarde incompatible avec le contexte élève et TP.");
  }
  replace(build({...initial, ...raw}, false));
 }
 const tickets = {
  command: (action, payload) => current.tickets.command(action, payload, context()),
  observe: () => current.tickets.observe(),
  isBusy: id => current.tickets.isBusy(id),
  subscribe(listener) {
   let unsubscribe = current.tickets.subscribe(listener);
   const onReplace = ({type}) => {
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
  assembly, parc, users, tickets,
  adapters: {
   get users() { return current.adapters.users; },
   get assets() { return current.adapters.assets; }
  },
  permits, context, exportState, restore,
  reset() {
   if (!permits("save.reset", null)) throw Error("Réinitialisation non autorisée.");
   replace(build(initial, false));
  }
 };
}
