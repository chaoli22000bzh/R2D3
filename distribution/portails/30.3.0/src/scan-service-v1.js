import {nativeProfileName} from "./profile-kind-v28.js?v=28.1";
import {createStorageCore} from "./storage-core-v1.js";
import {createVolumeExplorerStorage} from "./storage-explorer-adapter-v2.js";
/* Socle commun de numérisation R2D3 V1.
 * Clé USB directement insérée : références PDF fictives, aucun fichier réel.
 * Le registre d'actifs reste la source de vérité du matériel.
 */
const copy=v=>JSON.parse(JSON.stringify(v));
export const SCAN_DESTINATION_TYPES=Object.freeze(["usb_key","smb","smtp","cloud"]);
const validType=v=>SCAN_DESTINATION_TYPES.includes(v);
const validAuthor=v=>v&&typeof v.accountId==="string"&&v.accountId.length>0&&typeof v.label==="string"&&v.label.length>0&&v.label.length<=256;
const validDocument=v=>typeof v==="string"&&v.trim()===v&&v.length>4&&v.length<=120&&!/[\\/\x00-\x1f\x7f]/.test(v)&&/\.(?:pdf|jpg|tif)$/i.test(v);
const errors=Object.freeze({
 asset_missing:"Multifonction introuvable.",asset_offline:"Multifonction hors service.",
 scanner_missing:"Composant Scanner absent.",destination_not_implemented:"Destination de numérisation non encore disponible.",
 usb_port_missing:"Aucun port USB-A disponible sur le multifonction.",
 usb_port_occupied:"Port USB occupé par un câble.",
 usb_absent:"Aucune clé USB insérée.",usb_already_inserted:"Clé USB déjà insérée.",
 usb_inserted:"Clé USB insérée.",usb_removed:"Clé USB retirée.",
 usb_file_exists:"Un document de ce nom existe déjà sur la clé USB.",
 usb_storage_error:"Le document ne peut pas être enregistré sur la clé USB.",
 scan_completed:"Document enregistré sur la clé USB.",
 cloud_completed:"Document enregistré dans le Cloud.",cloud_invalid_url:"Adresse du service Cloud incorrecte.",cloud_service_unavailable:"Service Cloud indisponible.",cloud_network_unreachable:"Service Cloud inaccessible.",cloud_network_unknown:"Connectivité non vérifiée.",cloud_dns_failed:"Résolution DNS impossible.",cloud_auth_failed:"Identifiant ou mot de passe incorrect.",cloud_account_disabled:"Compte désactivé.",cloud_session_invalid:"Connexion utilisateur requise.",cloud_folder_not_found:"Dossier de destination introuvable.",cloud_invalid_file:"Nom de fichier invalide.",cloud_file_exists:"Un fichier de ce nom existe déjà.",cloud_transfer_error:"Dépôt Cloud impossible.",
 smtp_completed:"Document envoyé par e-mail.",smtp_unreachable:"Serveur SMTP inaccessible.",smtp_unavailable:"Service SMTP indisponible.",smtp_auth_failed:"Identifiant ou mot de passe SMTP incorrect.",smtp_invalid_config:"Configuration SMTP incorrecte.",smtp_invalid_recipient:"Adresse du destinataire incorrecte.",smtp_mailbox_missing:"Boîte de réception introuvable.",smtp_dns_failed:"Résolution DNS impossible.",smtp_transfer_error:"Envoi SMTP impossible.",
 smb_completed:"Document enregistré dans le dossier réseau.",smb_invalid_unc:"Chemin UNC invalide.",smb_server_not_found:"Serveur introuvable.",smb_share_not_found:"Partage introuvable.",smb_credential_rejected:"Identifiant ou mot de passe incorrect.",smb_identity_not_recognized:"Identité non reconnue.",smb_server_unreachable:"Serveur inaccessible.",smb_service_unavailable:"Service SMB indisponible.",smb_network_status_unknown:"État du réseau inconnu.",smb_service_status_unknown:"État du service SMB inconnu.",smb_domain_controller_unavailable:"Contrôleur de domaine inaccessible.",smb_domain_status_unknown:"État du domaine inconnu.",smb_share_insufficient_permission:"Droits de partage insuffisants.",smb_ntfs_insufficient_permission:"Droits NTFS insuffisants.",smb_invalid_file:"Document déjà existant ou nom invalide.",smb_transfer_error:"Dépôt SMB impossible."
});
const fail=(code,message=errors[code])=>({success:false,code,message});
const good=code=>({success:true,code,message:errors[code]});
const cloudErrors=Object.keys(errors).filter(k=>k.startsWith("cloud_")&&k!=="cloud_completed");
const smtpErrors=Object.keys(errors).filter(k=>k.startsWith("smtp_")&&k!=="smtp_completed");
const smbErrors=Object.keys(errors).filter(k=>k.startsWith("smb_")&&k!=="smb_completed");
function validateState(saved,mfcAssetId){
 if(!saved||![1,2,3].includes(saved.version)||saved.mfcAssetId!==mfcAssetId||
 !Number.isSafeInteger(saved.nextScanId)||saved.nextScanId<1||!Array.isArray(saved.attempts))
  throw Error("Sauvegarde de numérisation invalide.");
 const attemptErrors=["asset_missing","asset_offline","scanner_missing","destination_not_implemented","usb_port_missing","usb_port_occupied","usb_absent","usb_file_exists","usb_storage_error",...smbErrors,...smtpErrors,...cloudErrors];
 if(saved.nextScanId!==saved.attempts.length+1||saved.attempts.some((a,i)=>
 !a||(a.timestamp!==undefined&&!Number.isFinite(Date.parse(a.timestamp)))||a.id!=="scan-"+(i+1)||!validDocument(a.document)||!validType(a.destination)||a.targetAssetId!==undefined||(a.author!==undefined&&(!["smb","cloud"].includes(a.destination)||!validAuthor(a.author)||Object.keys(a.author).some(k=>!["accountId","label"].includes(k))))||
 (a.status==="termine"?!(saved.version>=2&&a.code==="scan_completed"&&((a.destination==="usb_key"&&a.message===errors.scan_completed)||(saved.version===3&&a.destination==="smb"&&a.message===errors.smb_completed)||(saved.version===3&&a.destination==="smtp"&&a.message===errors.smtp_completed)||(saved.version===3&&a.destination==="cloud"&&a.message===errors.cloud_completed))):
 a.status!=="erreur"||!attemptErrors.includes(a.code)||a.message!==errors[a.code]||
 (a.code.startsWith("usb_")&&a.destination!=="usb_key")||(a.code.startsWith("smb_")&&a.destination!=="smb")||(a.code.startsWith("smtp_")&&a.destination!=="smtp")||(a.code.startsWith("cloud_")&&a.destination!=="cloud"))))
  throw Error("Historique de numérisation invalide.");
 const port=saved.version===2?saved.usbPortId:null;
 if(port!==null&&(typeof port!=="string"||!port.length))throw Error("État de clé USB invalide.");
 return {version:3,mfcAssetId,nextScanId:saved.nextScanId,legacyPort:port,attempts:saved.attempts.map(a=>({
 id:a.id,document:a.document,destination:a.destination,status:a.status,code:a.code,message:a.message,...(a.timestamp?{timestamp:a.timestamp}:{}),...(a.author?{author:{accountId:a.author.accountId,label:a.author.label}}:{})
 }))};
}
export function createScanServiceV1({registry,mfcAssetId,saved,smbClient,smtpClient,cloudClient,sharedStorage,spaceId,now=()=>new Date()}={}){
 if(!registry||typeof registry.getAsset!=="function"||typeof registry.getProfile!=="function")throw Error("Registre d'actifs requis.");
 const mfc=registry.getAsset(mfcAssetId);
 if(!mfc||nativeProfileName(registry.getProfile(mfc.profileId))!=="Photocopieur multifonction laser couleur")throw Error("Profil multifonction laser couleur requis.");
 const state=saved===undefined?{version:3,mfcAssetId,nextScanId:1,attempts:[]}:validateState(saved,mfcAssetId);
 const shared=sharedStorage!==undefined;
 const keyId=shared?spaceId:"usb-"+mfcAssetId;
 function usbPorts(assetId=mfcAssetId){return (registry.getAsset(assetId)?.ports??[]).filter(p=>p.type==="usb-a");}
 function checkPort(assetId,portId){const p=usbPorts(assetId).find(p=>p.id===portId);return !!p&&!p.connectedCableIds?.length;}
 // Migration unique des anciennes sauvegardes ; les nouveaux fichiers ne sont jamais déduits du journal.
 if(shared&&saved!==undefined&&(saved.version!==3||Object.keys(saved).some(k=>!["version","mfcAssetId","nextScanId","attempts"].includes(k))))throw Error("Sauvegarde scan partagé invalide.");
 const legacyFiles=shared?[]:[...new Map(state.attempts.filter(a=>a.destination==="usb_key"&&a.status==="termine").map(a=>[a.document.toLowerCase(),a.document])).values()];
 if(!shared&&saved?.version===3&&!saved.storage)throw Error("Sauvegarde StorageCore invalide.");
 const usbStorage=shared?null:createStorageCore({spaces:[{id:keyId,name:"Clé USB",type:"usb",files:legacyFiles}],mounts:state.legacyPort?[{spaceId:keyId,assetId:mfcAssetId,portId:state.legacyPort,letter:"D:"}]:[],saved:saved?.version===3?saved.storage:undefined,checkPort});
 const combined=!shared&&typeof registry.listVolumeReaders==="function"?createVolumeExplorerStorage({registry,usbStorage}):null;
 const storage=shared?sharedStorage:combined?{...combined,mountUsb:combined.mountFirstAvailableUsb}:usbStorage;
 if((!shared||keyId!==undefined)&&!storage.exportState().spaces.some(s=>s.id===keyId&&s.type==="usb"))throw Error("Clé USB invalide.");
 delete state.legacyPort;
 function mount(){return storage.exportState().mounts.find(m=>m.spaceId===keyId&&m.assetId===mfcAssetId);}
 function portError(){
  const m=mount();if(!m)return "usb_absent";
  const port=usbPorts().find(p=>p.id===m.portId);
  if(!port)return "usb_port_missing";
  if(port.connectedCableIds?.length)return "usb_port_occupied";
  return null;
 }
 function insertUsbKey(){
  if(shared)return fail("shared_usb_control","Utiliser le montage USB du parc.");
  if(storage.exportState().mounts.some(m=>m.spaceId===keyId))return fail("usb_already_inserted");
  const ports=usbPorts();
  if(!ports.length)return fail("usb_port_missing");
  const port=ports.find(p=>checkPort(mfcAssetId,p.id)&&!storage.exportState().mounts.some(m=>m.assetId===mfcAssetId&&m.portId===p.id));
  if(!port)return fail("usb_port_occupied");
  const r=storage.mountUsb({spaceId:keyId,assetId:mfcAssetId,portId:port.id,letter:"D:"});
  return r.success?good("usb_inserted"):fail("usb_storage_error");
 }
 function removeUsbKey(){
  if(shared)return fail("shared_usb_control","Utiliser le retrait USB du parc.");
  return storage.removeUsb({spaceId:keyId,assetId:mfcAssetId}).success?good("usb_removed"):fail("usb_absent");
 }
 function getUsbKey(){
  const m=mount(),available=!!m&&portError()===null;
  return {inserted:!!m,portId:m?.portId??null,available,documents:available?storage.listFiles({assetId:mfcAssetId,letter:m.letter}).files.map(document=>({document})):[]};
 }
 function submit(request={}){
  if(!request||typeof request!=="object"||Array.isArray(request))return fail("invalid_request","Demande de numérisation invalide.");
  const {document,destination}=request;
  let delivery;
  if(!validType(destination))return fail("invalid_destination","Destination inconnue.");
  const name=typeof document==="string"?document.trim():document;
  if(!validDocument(name))return fail("invalid_document","Nom de document invalide.");
  const identity=destination==="smb"?smbClient?.getIdentity?.():destination==="cloud"?cloudClient?.getIdentity?.():null;
  const author=validAuthor(identity)?{accountId:identity.accountId,label:identity.label}:null;
  const current=registry.getAsset(mfcAssetId);
  let code=!current?"asset_missing":current.status!=="En service"?"asset_offline":!current.scanner?"scanner_missing":"destination_not_implemented";
  if(code==="destination_not_implemented"&&destination==="usb_key"){
   code=portError();
   if(!code){const r=storage.writeFile({assetId:mfcAssetId,letter:mount().letter,file:name});code=r.success?"scan_completed":r.code==="file_exists"?"usb_file_exists":"usb_storage_error";}
  }
  if(code==="destination_not_implemented"&&destination==="smb"&&smbClient?.deposit){
   const r=smbClient.deposit(request.config,name);delivery=r.delivery;
   code=r.success&&r.code==="smb_file_created"?"smb_completed":smbErrors.includes("smb_"+r.code)?"smb_"+r.code:"smb_transfer_error";
  }
  if(code==="destination_not_implemented"&&destination==="smtp"&&smtpClient?.send){
   const r=smtpClient.send(request.config,request.to,name);delivery=r.delivery;
   code=r.success?"smtp_completed":smtpErrors.includes(r.code)?r.code:"smtp_transfer_error";
  }
  if(code==="destination_not_implemented"&&destination==="cloud"&&cloudClient?.deposit){
   const r=cloudClient.deposit(request.config,name);
   const mapped=r.networkCode==="dns_failed"?"cloud_dns_failed":"cloud_"+r.code;
   code=r.success&&r.code==="deposited"?"cloud_completed":cloudErrors.includes(mapped)?mapped:"cloud_transfer_error";
  }
  const success=["scan_completed","smb_completed","smtp_completed","cloud_completed"].includes(code),message=errors[code];if(success)code="scan_completed";
  const attempt={id:"scan-"+state.nextScanId++,document:name,destination,status:success?"termine":"erreur",code,message,timestamp:now().toISOString(),...(author?{author}:{})};
  state.attempts.push(attempt);
  return {success,code,message,attempt:copy(attempt),...(success&&delivery?{delivery}:{})};
 }
 return {submit,insertUsbKey,removeUsbKey,getUsbKey,getAttempts:()=>copy(state.attempts),getStorage:()=>storage,getUsbSpaceId:()=>keyId,exportState:()=>copy(shared?state:{...state,storage:storage.exportState()})};
}
