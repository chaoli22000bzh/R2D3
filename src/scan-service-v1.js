/* Socle commun de numérisation R2D3 V1.
 * Clé USB directement insérée : références PDF fictives, aucun fichier réel.
 * Le registre d'actifs reste la source de vérité du matériel.
 */
const copy=v=>JSON.parse(JSON.stringify(v));
export const SCAN_DESTINATION_TYPES=Object.freeze(["usb_key","smb","smtp","cloud"]);
const validType=v=>SCAN_DESTINATION_TYPES.includes(v);
const validDocument=v=>typeof v==="string"&&v.trim()===v&&v.length>4&&v.length<=120&&!/[\\/\x00-\x1f\x7f]/.test(v)&&/\.pdf$/i.test(v);
const errors=Object.freeze({
 asset_missing:"Multifonction introuvable.",asset_offline:"Multifonction hors service.",
 scanner_missing:"Composant Scanner absent.",destination_not_implemented:"Destination de numérisation non encore disponible.",
 usb_port_missing:"Aucun port USB-A disponible sur le multifonction.",
 usb_port_occupied:"Port USB occupé par un câble.",
 usb_absent:"Aucune clé USB insérée.",usb_already_inserted:"Clé USB déjà insérée.",
 usb_inserted:"Clé USB insérée.",usb_removed:"Clé USB retirée.",
 scan_completed:"Document enregistré sur la clé USB."
});
const fail=(code,message=errors[code])=>({success:false,code,message});
const good=code=>({success:true,code,message:errors[code]});
function validateState(saved,mfcAssetId){
 if(!saved||![1,2].includes(saved.version)||saved.mfcAssetId!==mfcAssetId||
 !Number.isSafeInteger(saved.nextScanId)||saved.nextScanId<1||!Array.isArray(saved.attempts))
  throw Error("Sauvegarde de numérisation invalide.");
 const attemptErrors=["asset_missing","asset_offline","scanner_missing","destination_not_implemented","usb_port_missing","usb_port_occupied","usb_absent"];
 if(saved.nextScanId!==saved.attempts.length+1||saved.attempts.some((a,i)=>
 !a||a.id!=="scan-"+(i+1)||!validDocument(a.document)||!validType(a.destination)||a.targetAssetId!==undefined||
 (a.status==="termine"?!(saved.version===2&&a.destination==="usb_key"&&a.code==="scan_completed"&&a.message===errors.scan_completed):
 a.status!=="erreur"||!attemptErrors.includes(a.code)||a.message!==errors[a.code]||
 (a.code.startsWith("usb_")&&a.destination!=="usb_key"))))
  throw Error("Historique de numérisation invalide.");
 const port=saved.version===1?null:saved.usbPortId;
 if(port!==null&&(typeof port!=="string"||!port.length))throw Error("État de clé USB invalide.");
 return {version:2,mfcAssetId,nextScanId:saved.nextScanId,usbPortId:port,attempts:saved.attempts.map(a=>({
 id:a.id,document:a.document,destination:a.destination,status:a.status,code:a.code,message:a.message
 }))};
}
export function createScanServiceV1({registry,mfcAssetId,saved}={}){
 if(!registry||typeof registry.getAsset!=="function"||typeof registry.getProfile!=="function")throw Error("Registre d'actifs requis.");
 const mfc=registry.getAsset(mfcAssetId);
 if(!mfc||registry.getProfile(mfc.profileId)?.name!=="Photocopieur multifonction laser couleur")throw Error("Profil multifonction laser couleur requis.");
 const state=saved===undefined?{version:2,mfcAssetId,nextScanId:1,usbPortId:null,attempts:[]}:validateState(saved,mfcAssetId);
 function usbPorts(){return (registry.getAsset(mfcAssetId)?.ports??[]).filter(p=>p.type==="usb-a");}
 function portError(){
  const port=usbPorts().find(p=>p.id===state.usbPortId);
  if(!port)return "usb_port_missing";
  if(port.connectedCableIds?.length)return "usb_port_occupied";
  return null;
 }
 function insertUsbKey(){
  if(state.usbPortId!==null)return fail("usb_already_inserted");
  const ports=usbPorts();
  if(!ports.length)return fail("usb_port_missing");
  const port=ports.find(p=>!p.connectedCableIds?.length);
  if(!port)return fail("usb_port_occupied");
  state.usbPortId=port.id;return good("usb_inserted");
 }
 function removeUsbKey(){
  if(state.usbPortId===null)return fail("usb_absent");
  state.usbPortId=null;return good("usb_removed");
 }
 function getUsbKey(){
  return {inserted:state.usbPortId!==null,portId:state.usbPortId,
   available:state.usbPortId!==null&&portError()===null,
   documents:copy(state.attempts.filter(a=>a.destination==="usb_key"&&a.status==="termine").map(a=>({scanId:a.id,document:a.document})))};
 }
 function submit(request={}){
  if(!request||typeof request!=="object"||Array.isArray(request))return fail("invalid_request","Demande de numérisation invalide.");
  const {document,destination}=request;
  if(!validType(destination))return fail("invalid_destination","Destination inconnue.");
  const name=typeof document==="string"?document.trim():document;
  if(!validDocument(name))return fail("invalid_document","Nom de document PDF invalide.");
  const current=registry.getAsset(mfcAssetId);
  let code=!current?"asset_missing":current.status!=="En service"?"asset_offline":!current.scanner?"scanner_missing":"destination_not_implemented";
  if(code==="destination_not_implemented"&&destination==="usb_key")
   code=state.usbPortId===null?"usb_absent":portError()??"scan_completed";
  const success=code==="scan_completed",message=errors[code];
  const attempt={id:"scan-"+state.nextScanId++,document:name,destination,status:success?"termine":"erreur",code,message};
  state.attempts.push(attempt);
  return {success,code,message,attempt:copy(attempt)};
 }
 return {submit,insertUsbKey,removeUsbKey,getUsbKey,getAttempts:()=>copy(state.attempts),exportState:()=>copy(state)};
}
