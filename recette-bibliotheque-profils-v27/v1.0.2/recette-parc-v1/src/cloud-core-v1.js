/* Stockage cloud pédagogique autonome. Aucun appel réseau réel. */
const copy=v=>JSON.parse(JSON.stringify(v));
const str=v=>typeof v==="string"&&v.length>0&&v===v.trim();
const name=v=>str(v)&&v.length<=120&&v!=="."&&v!==".."&&!/[\\/\x00-\x1f\x7f]/.test(v);
const pathValid=v=>v==="/"||(str(v)&&v.startsWith("/")&&v.slice(1).split("/").every(name));
const unique=a=>new Set(a).size===a.length;
const normalizeUrl=v=>{if(!str(v))return null;try{const u=new URL(v);if(u.protocol!=="https:"||!u.hostname||u.username||u.password||u.search||u.hash)return null;return u.href.replace(/\/$/,"");}catch{return null;}};
const messages={authenticated:"Connexion réussie.",folders:"Dossiers disponibles.",files:"Fichiers disponibles.",deposited:"Document enregistré dans le Cloud.",disconnected:"Déconnexion effectuée.",service_changed:"État du service enregistré.",invalid_url:"Adresse du service Cloud incorrecte.",service_unavailable:"Service Cloud indisponible.",network_unreachable:"Service Cloud inaccessible.",network_unknown:"Connectivité non vérifiée.",auth_failed:"Identifiant ou mot de passe incorrect.",account_disabled:"Compte désactivé.",session_invalid:"Connexion utilisateur requise.",folder_not_found:"Dossier de destination introuvable.",invalid_file:"Nom de fichier invalide.",file_exists:"Un fichier de ce nom existe déjà.",invalid_config:"Configuration incorrecte."};
const ok=(code,data={})=>({success:true,code,message:messages[code],...data});
const fail=code=>({success:false,code,message:messages[code]});
function validate(s){
 if(!s||s.version!==1||!s.service||!normalizeUrl(s.service.url)||typeof s.service.enabled!=="boolean"||!Array.isArray(s.accounts))throw Error("Etat Cloud invalide.");
 for(const a of s.accounts){
  if(!a||![a.id,a.login,a.password,a.label].every(str)||typeof a.enabled!=="boolean"||!Array.isArray(a.folders)||!a.folders.length)throw Error("Compte Cloud invalide.");
  for(const f of a.folders)if(!f||!str(f.id)||!pathValid(f.path)||!Array.isArray(f.files)||!f.files.every(name)||!unique(f.files.map(x=>x.toLowerCase())))throw Error("Dossier Cloud invalide.");
  if(!unique(a.folders.map(f=>f.id))||!unique(a.folders.map(f=>f.path.toLowerCase())))throw Error("Dossiers Cloud en double.");
 }
 if(!unique(s.accounts.map(a=>a.id))||!unique(s.accounts.map(a=>a.login.toLowerCase())))throw Error("Comptes Cloud en double.");
}
export function createCloudCore({service,accounts=[],saved,observe}={}){
 if(typeof observe!=="function")throw Error("Observation réseau obligatoire.");
 const state=copy(saved===undefined?{version:1,service,accounts}:saved);validate(state);state.service.url=normalizeUrl(state.service.url);
 // Sessions volatiles ; identité opaque par instance, impossible à réutiliser après restauration.
 const sessions=new Map();
 // Transaction facultative de l'hôte assemblé : les sessions restent volatiles.
 let transaction=null;
 function begin(){if(transaction)throw Error("Transaction Cloud déjà ouverte.");transaction=copy(state);}
 function commit(){transaction=null;}
 function rollback(){if(transaction){state.service=transaction.service;state.accounts=transaction.accounts;transaction=null;}}

 function network(sourceId){
  if(!state.service.enabled)return fail("service_unavailable");
  if(!str(sourceId))return fail("network_unknown");
  let r;try{r=observe({sourceId,url:state.service.url});}catch{return fail("network_unknown");}
  if(r?.status==="reachable")return null;
  const code=r?.status==="unreachable"?"network_unreachable":"network_unknown";
  return {...fail(code),...(str(r?.code)?{networkCode:r.code}:{})};
 }
 function authenticate({url,login,password,sourceId}={}){
  if(normalizeUrl(url)!==state.service.url)return fail("invalid_url");
  const unavailable=network(sourceId);if(unavailable)return unavailable;
  const a=state.accounts.find(a=>typeof login==="string"&&a.login.toLowerCase()===login.trim().toLowerCase());
  if(!a||a.password!==password)return fail("auth_failed");
  if(!a.enabled)return fail("account_disabled");
  const sessionId=globalThis.crypto.randomUUID();
  sessions.set(sessionId,{accountId:a.id,sourceId});
  return ok("authenticated",{sessionId,identity:{accountId:a.id,label:a.label}});
 }
 function access(sessionId){
  const s=sessions.get(sessionId);if(!s)return {error:fail("session_invalid")};
  const a=state.accounts.find(a=>a.id===s.accountId);if(!a?.enabled)return {error:fail("account_disabled")};
  const error=network(s.sourceId);return error?{error}:{account:a};
 }
 function listFolders({sessionId}={}){
  const a=access(sessionId);return a.error??ok("folders",{folders:a.account.folders.map(({id,path})=>({id,path}))});
 }
 function folder(sessionId,folderId){
  const a=access(sessionId);if(a.error)return a;
  const f=a.account.folders.find(f=>f.id===folderId);return f?{folder:f}:{error:fail("folder_not_found")};
 }
 function listFiles({sessionId,folderId}={}){
  const r=folder(sessionId,folderId);return r.error??ok("files",{files:copy(r.folder.files)});
 }
 function deposit({sessionId,folderId,file}={}){
  const r=folder(sessionId,folderId);if(r.error)return r.error;
  if(!name(file))return fail("invalid_file");
  if(r.folder.files.some(f=>f.toLowerCase()===file.toLowerCase()))return fail("file_exists");
  r.folder.files.push(file);return ok("deposited",{file});
 }
 function disconnect({sessionId}={}){return sessions.delete(sessionId)?ok("disconnected"):fail("session_invalid");}
 function setServiceEnabled(enabled){if(typeof enabled!=="boolean")return fail("invalid_config");state.service.enabled=enabled;return ok("service_changed");}
 return {authenticate,listFolders,listFiles,deposit,disconnect,setServiceEnabled,begin,commit,rollback,exportState:()=>copy(state)};
}
