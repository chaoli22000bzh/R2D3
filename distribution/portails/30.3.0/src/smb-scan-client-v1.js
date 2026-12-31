/* Client de configuration SMB : le moteur Identity Access reste propriétaire des ACL et fichiers.
 * Le résolveur fourni par le scénario est responsable des noms/adresses et secrets fictifs.
 */
export function parseSmbUnc(value){
 if(typeof value!=="string"||value.trim()!==value)return null;
 const match=/^\\\\([^\\\/\s]+)\\([^\\\/\x00-\x1f]+)$/.exec(value);
 if(!match||[".",".."].includes(match[2])||match[2].trim()!==match[2])return null;
 return {server:match[1],share:match[2]};
}
const messages={invalid_unc:"Chemin UNC invalide. Format : \\\\serveur\\partage.",server_not_found:"Serveur introuvable.",share_not_found:"Partage introuvable.",credential_rejected:"Identifiant ou mot de passe incorrect.",identity_not_recognized:"Identité non reconnue.",server_unreachable:"Serveur inaccessible.",service_unavailable:"Service SMB indisponible.",network_status_unknown:"État du réseau inconnu.",service_status_unknown:"État du service SMB inconnu.",domain_controller_unavailable:"Contrôleur de domaine inaccessible.",domain_status_unknown:"État du domaine inconnu.",share_insufficient_permission:"Droits de partage insuffisants.",ntfs_insufficient_permission:"Droits NTFS insuffisants."};
const incidentCodes=new Set(["server_unreachable","service_unavailable","network_status_unknown","service_status_unknown","domain_controller_unavailable","domain_status_unknown"]);
const failure=code=>({success:false,code,message:messages[code]??"Connexion SMB impossible ("+code+")."});
export function createSmbScanClient({engine,sourceMachineId,resolveServer,resolveCredential}){
 if(!engine?.query||!engine?.command||typeof resolveServer!=="function"||typeof resolveCredential!=="function")throw Error("Dépendances SMB requises.");
 let active=null;
 function target(config,credential){
  const unc=parseSmbUnc(config?.path);if(!unc)return failure("invalid_unc");
  const machineId=resolveServer(unc.server);if(!machineId)return failure("server_not_found");
  const shares=engine.query({type:"share.list",machineId});if(!shares.success)return failure(shares.code);
  const share=shares.data.items.find(x=>x.name.toLowerCase()===unc.share.toLowerCase());if(!share)return failure("share_not_found");
  credential=credential??resolveCredential({machineId,login:config.login,password:config.password});
  if(!credential?.accountId||!Number.isSafeInteger(credential.credentialRevision))return failure("credential_rejected");
  return {success:true,params:{sourceMachineId,shareId:share.id,credentialAccountId:credential.accountId,credentialRevision:credential.credentialRevision}};
 }
 function test(config){const t=target(config);if(!t.success)return t;const r=engine.query({type:"smb.clientEvaluateAccess",...t.params,operation:"write"});return r.success?{success:true,code:r.code,message:"Connexion SMB et droits d’écriture validés."}:failure(r.code);}
 function deposit(config,document){const t=target(config);if(!t.success)return t;const r=engine.command({type:"smb.clientFileCreate",params:{...t.params,name:document,content:"Document PDF fictif numérisé."}});return r.success&&r.code==="smb_file_created"?{success:true,code:r.code,message:"Document enregistré dans le dossier réseau."}:failure(r.code);}
 function authenticate({login,password},path,server){
  if(server!==undefined){
   active=null;
   if(typeof server!=="string"||!server.trim()||!Array.isArray(path))return failure("server_not_found");
   const machineId=resolveServer(server);if(!machineId)return failure("server_not_found");
   path=path.filter(candidate=>{const unc=parseSmbUnc(candidate);return unc&&unc.server.toLowerCase()===server.toLowerCase()&&resolveServer(unc.server)===machineId;});
   if(!path.length)return failure("server_not_found");
  }
  if(Array.isArray(path)){
   active=null;const allowed=new Map();let identity=null,incident=null,denial=null;
   for(const candidate of path){
    const unc=parseSmbUnc(candidate);if(!unc)continue;const machineId=resolveServer(unc.server);if(!machineId)continue;
    const credential=resolveCredential({machineId,login,password});if(!credential?.accountId||!Number.isSafeInteger(credential.credentialRevision))continue;
    const t=target({path:candidate},credential);if(!t.success){if(t.code==="share_not_found")denial=t.code;continue;}
    const r=engine.query({type:"smb.clientEvaluateAccess",...t.params,operation:"write"});if(identity&&identity.accountId!==credential.accountId)continue;
    if(r.success)identity={accountId:credential.accountId,label:credential.label??login};else if(incidentCodes.has(r.code))incident=r.code;
    else if(["share_insufficient_permission","ntfs_insufficient_permission"].includes(r.code))denial=r.code;
    allowed.set(candidate,{accountId:credential.accountId,credentialRevision:credential.credentialRevision});
   }
   if(!identity)return failure(incident??denial??"credential_rejected");
   for(const [candidate,credential] of allowed)if(credential.accountId!==identity.accountId)allowed.delete(candidate);
   active={...identity,allowed};return {success:true,identity};
  }
  active=null;const unc=parseSmbUnc(path);if(!unc)return failure("invalid_unc");
  const machineId=resolveServer(unc.server);if(!machineId)return failure("server_not_found");
  const credential=resolveCredential({machineId,login,password});
  if(!credential?.accountId||!Number.isSafeInteger(credential.credentialRevision))return failure("credential_rejected");
  const t=target({path},credential);if(!t.success)return t;
  const r=engine.query({type:"smb.clientEvaluateAccess",...t.params,operation:"write"});if(!r.success)return failure(r.code);
  active={accountId:credential.accountId,credentialRevision:credential.credentialRevision,label:credential.label??login,path};
  return {success:true,identity:{accountId:active.accountId,label:active.label}};
 }
 function disconnect(){active=null;return {success:true};}
 function destinationStatus(){if(!active)return {paths:[],incident:null};const entries=active.allowed??new Map([[active.path,active]]);const paths=[];let incident=null;for(const [path,credential] of entries){const t=target({path},credential);const r=t.success?engine.query({type:"smb.clientEvaluateAccess",...t.params,operation:"write"}):t;if(r.success)paths.push(path);else if(incidentCodes.has(r.code)&&!incident)incident=failure(r.code);}return {paths,incident};}
 function destinations(){return destinationStatus().paths;}
 function depositAuthenticated(config,document){const credential=active?.allowed?active.allowed.get(config?.path):active?.path===config?.path?active:null;if(!credential)return failure("credential_rejected");const t=target(config,credential);if(!t.success)return t;const access=engine.query({type:"smb.clientEvaluateAccess",...t.params,operation:"write"});if(!access.success)return failure(access.code);const r=engine.command({type:"smb.clientFileCreate",params:{...t.params,name:document,content:"Document PDF fictif numérisé."}});
  if(!r.success||r.code!=="smb_file_created")return failure(r.code);
  const file=r.data?.file;
  return {success:true,code:r.code,message:"Document enregistré dans le dossier réseau.",
   ...(file?{delivery:{shareId:t.params.shareId,folderId:file.folderId,fileId:file.id}}:{})};
 }
 function getIdentity(){return active?{accountId:active.accountId,label:active.label}:null;}
 return {test,deposit,authenticate,disconnect,destinations,depositAuthenticated,getIdentity,destinationStatus};
}
