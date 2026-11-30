/* Client de configuration SMB : le moteur Identity Access reste propriétaire des ACL et fichiers.
 * Le résolveur fourni par le scénario est responsable des noms/adresses et secrets fictifs.
 */
export function parseSmbUnc(value){
 if(typeof value!=="string"||value.trim()!==value)return null;
 const match=/^\\\\([^\\\/\s]+)\\([^\\\/\x00-\x1f]+)$/.exec(value);
 if(!match||[".",".."].includes(match[2])||match[2].trim()!==match[2])return null;
 return {server:match[1],share:match[2]};
}
const messages={invalid_unc:"Chemin UNC invalide. Format : \\\\serveur\\partage.",server_not_found:"Serveur introuvable.",share_not_found:"Partage introuvable.",credential_rejected:"Identifiant ou mot de passe incorrect.",identity_not_recognized:"Identité non reconnue.",server_unreachable:"Serveur inaccessible.",service_unavailable:"Service SMB indisponible.",share_insufficient_permission:"Droits de partage insuffisants.",ntfs_insufficient_permission:"Droits NTFS insuffisants."};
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
 function authenticate({login,password},path){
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
 function depositAuthenticated(config,document){if(!active||active.path!==config?.path)return failure("credential_rejected");const t=target(config,active);if(!t.success)return t;const r=engine.command({type:"smb.clientFileCreate",params:{...t.params,name:document,content:"Document PDF fictif numérisé."}});return r.success&&r.code==="smb_file_created"?{success:true,code:r.code,message:"Document enregistré dans le dossier réseau."}:failure(r.code);}
 return {test,deposit,authenticate,disconnect,depositAuthenticated};
}
