import {createAssemblyIdentityIntegration} from "./assembly-identity-host-v1.js";
import {createSmbScanClient,parseSmbUnc} from "./smb-scan-client-v1.js";
const copy=x=>JSON.parse(JSON.stringify(x));
const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const sameKeys=(o,keys)=>obj(o)&&JSON.stringify(Object.keys(o).sort())===JSON.stringify([...keys].sort());
export function validateSmbPaths(paths){
 return Array.isArray(paths)&&paths.every(p=>parseSmbUnc(p))&&new Set(paths.map(p=>p.toLowerCase())).size===paths.length;
}
export function createAssemblySmb({assembly,definition,identityModule,resolveSmbCredential,savedIdentity,savedConfig}){
 if(!sameKeys(definition,["scenario","machines","servers","scanPaths"])||!obj(definition.servers)||!obj(definition.scanPaths)||typeof resolveSmbCredential!=="function")throw Error("Configuration Identity Access invalide");
 const machines=definition.machines;
 if(!Array.isArray(machines))throw Error("Machines Identity Access invalides");
 const mfcIds=machines.filter(m=>m.kind==="mfc").map(m=>m.assetId);
 const aliases=new Map();
 for(const [name,id] of Object.entries(definition.servers)){
  if(!name||name.trim()!==name||/[\\/\s]/.test(name)||aliases.has(name.toLowerCase())||!machines.some(m=>m.assetId===id&&m.kind==="server"))throw Error("Alias SMB invalide");
  aliases.set(name.toLowerCase(),id);
 }
 const validateConfig=config=>{
  if(!sameKeys(config,mfcIds)||Object.values(config).some(p=>!validateSmbPaths(p)))throw Error("Configuration SMB incompatible");
  return copy(config);
 };
 validateConfig(definition.scanPaths);
 let config=validateConfig(savedConfig??definition.scanPaths);
 const make=savedState=>createAssemblyIdentityIntegration({assembly,machines,identityModule,scenario:definition.scenario,savedState}).engine;
 let engine=make(savedIdentity),candidate=null;
 if(savedIdentity!==undefined&&!sameKeys(savedIdentity,Object.keys(make().exportState())))throw Error("État Identity Access inattendu");
 const clients=new Map(),sessionServers=new Map();
 const resolveServer=name=>typeof name==="string"?aliases.get(name.toLowerCase())??null:null;
 const current=()=>candidate??engine;
 const credential=({machineId,login,password})=>{
  if(typeof login!=="string"||typeof password!=="string")return null;
  const parts=login.split(String.fromCharCode(92));if(parts.length!==2||parts.some(x=>!x))return null;
  const [authority,user]=parts,state=current().exportState();
  const account=state.accounts.find(a=>a.login.toLowerCase()===user.toLowerCase()&&(
   a.kind==="domain"&&a.ownerId===state.domain?.id&&authority.toLowerCase()===state.domain.shortName.toLowerCase()||
   a.kind==="local"&&a.ownerId===machineId&&resolveServer(authority)===machineId));
  if(!account||!account.enabled||account.locked)return null;
  const proof=resolveSmbCredential({machineId,login,password});
  if(proof?.accountId!==account.id||proof.credentialRevision!==account.credentialRevision)return null;
  return {accountId:account.id,credentialRevision:account.credentialRevision,label:account.displayName??account.login};
 };
 for(const id of mfcIds)clients.set(id,createSmbScanClient({sourceMachineId:id,resolveServer,resolveCredential:credential,engine:{
  query:q=>current().query(q),command:c=>{if(!candidate)throw Error("Transaction Identity requise");return candidate.command(c);}
 }}));
 return {
  has:id=>clients.has(id),
  config:id=>copy(config[id]),
  status(id){const c=clients.get(id);return {identity:c.getIdentity(),server:sessionServers.get(id)??null,...c.destinationStatus()};},
  authenticate(id,p){sessionServers.delete(id);const r=clients.get(id).authenticate({login:p.login,password:p.password},config[id],p.server);if(r.success)sessionServers.set(id,p.server);return r;},
  disconnect(id){sessionServers.delete(id);return clients.get(id).disconnect();},
  configure(id,paths){config={...config,[id]:copy(paths)};clients.get(id).disconnect();sessionServers.delete(id);return {success:true};},
  scanClient(id){const c=clients.get(id);return {getIdentity:c.getIdentity,deposit:(p,document)=>config[id].includes(p.path)?c.depositAuthenticated(p,document):{success:false,code:"invalid_unc"}};},
  begin(){if(candidate)throw Error("Transaction Identity déjà ouverte");candidate=make(engine.exportState());},
  command:c=>{if(!candidate)throw Error("Transaction Identity requise");return candidate.command(c);},
  query:q=>current().query(q),
  validate(){make(current().exportState());},
  commit(){if(candidate)engine=candidate;candidate=null;},
  rollback(){candidate=null;},
  exportIdentity:()=>engine.exportState(),
  exportConfig:()=>copy(config)
 };
}
