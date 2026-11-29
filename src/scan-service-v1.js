/* R2D3 : socle commun de numérisation V1.
 * PC USB : référence de document uniquement, aucun transfert réel.
 * Le registre demeure la source de vérité du matériel.
 */
const copy=value=>JSON.parse(JSON.stringify(value));
export const SCAN_DESTINATION_TYPES=Object.freeze(["pc_usb","smb","smtp","usb_key","cloud"]);
const validType=value=>SCAN_DESTINATION_TYPES.includes(value);
const validDocument=value=>typeof value==="string"&&value.trim()===value&&value.length>0&&value.length<=120&&!/[\\/\x00-\x1f\x7f]/.test(value)&&/\.pdf$/i.test(value)&&value.length>4;
const errors=Object.freeze({
 asset_missing:"Multifonction introuvable.",
 asset_offline:"Multifonction hors service.",
 scanner_missing:"Composant Scanner absent.",
 pc_missing:"Ordinateur destinataire introuvable.",
 pc_offline:"Ordinateur destinataire hors service.",
 pc_invalid:"Le destinataire doit être un ordinateur.",
 usb_port_missing:"Ports USB-B du multifonction et USB-A du PC requis.",
 usb_disconnected:"Aucune liaison USB directe entre le multifonction et le PC.",
 destination_not_implemented:"Destination de numérisation non encore disponible."
});
const fail=(code,message)=>({success:false,code,message});
function validateState(saved,mfcAssetId){
 if(!saved||saved.version!==1||saved.mfcAssetId!==mfcAssetId||
    !Number.isSafeInteger(saved.nextScanId)||saved.nextScanId<1||!Array.isArray(saved.attempts))
  throw Error("Sauvegarde de numérisation invalide.");
 // Seul le transfert pédagogique PC USB est disponible.
 if(saved.nextScanId!==saved.attempts.length+1||saved.attempts.some((a,i)=>
    !a||a.id!=="scan-"+(i+1)||!validDocument(a.document)||!validType(a.destination)||
    (a.targetAssetId!==undefined&&(a.destination!=="pc_usb"||typeof a.targetAssetId!=="string"||!a.targetAssetId))||
    (a.status==="termine" ? !(a.destination==="pc_usb"&&a.code==="scan_completed"&&a.message==="Document numérisé vers le PC USB."&&typeof a.targetAssetId==="string"&&a.targetAssetId.length>0) :
    a.status!=="erreur"||!Object.hasOwn(errors,a.code)||a.message!==errors[a.code])))
  throw Error("Historique de numérisation invalide.");
 return {version:1,mfcAssetId,nextScanId:saved.nextScanId,attempts:saved.attempts.map(a=>({
  id:a.id,document:a.document,destination:a.destination,status:a.status,code:a.code,message:a.message,...(a.targetAssetId?{targetAssetId:a.targetAssetId}:{})
 }))};
}
export function createScanServiceV1({registry,mfcAssetId,saved}={}){
 if(!registry||typeof registry.getAsset!=="function"||typeof registry.getProfile!=="function"||typeof registry.explorePhysicalPath!=="function")
  throw Error("Registre d'actifs requis.");
 const mfc=registry.getAsset(mfcAssetId);
 if(!mfc||registry.getProfile(mfc.profileId)?.name!=="Photocopieur multifonction laser couleur")
  throw Error("Profil multifonction laser couleur requis.");
 const state=saved===undefined?{version:1,mfcAssetId,nextScanId:1,attempts:[]}:validateState(saved,mfcAssetId);
 function submit(request={}){
  if(!request||typeof request!=="object"||Array.isArray(request))
   return fail("invalid_request","Demande de numérisation invalide.");
  const {document,destination,targetAssetId}=request;
  if(!validType(destination))return fail("invalid_destination","Destination inconnue.");
  const name=typeof document==="string"?document.trim():document;
  if(!validDocument(name))return fail("invalid_document","Nom de document PDF invalide.");
  const current=registry.getAsset(mfcAssetId);
  let code=!current?"asset_missing":current.status!=="En service"?"asset_offline":
    !current.scanner?"scanner_missing":"destination_not_implemented";
  if(code==="destination_not_implemented"&&destination==="pc_usb"){
   const pc=typeof targetAssetId==="string"&&targetAssetId!==mfcAssetId?registry.getAsset(targetAssetId):null;
   if(!pc)code="pc_missing";
   else if(!["Ordinateur","PC fixe"].includes(registry.getProfile(pc.profileId)?.name))code="pc_invalid";
   else if(pc.status!=="En service")code="pc_offline";
   else{
    const from=current.ports.filter(p=>p.type==="usb-b"),to=pc.ports.filter(p=>p.type==="usb-a");
    if(!from.length||!to.length)code="usb_port_missing";
    else{
     const connected=from.some(a=>to.some(b=>{
      const path=registry.explorePhysicalPath(a.id,b.id);
      return path.success===true&&path.connected===true&&path.segments?.length===1&&path.segments[0].kind==="cable";
     }));
     code=connected?"scan_completed":"usb_disconnected";
    }
   }
  }
  const success=code==="scan_completed";
  const message=success?"Document numérisé vers le PC USB.":errors[code];
  const attempt={id:"scan-"+state.nextScanId++,document:name,destination,status:success?"termine":"erreur",code,message,...(destination==="pc_usb"&&typeof targetAssetId==="string"&&targetAssetId?{targetAssetId}:{})};
  state.attempts.push(attempt);
  return {success,code,message,attempt:copy(attempt)};
 }
 function getAttempts(){return copy(state.attempts);}
 function getReceivedDocuments(targetAssetId){
  return copy(state.attempts.filter(a=>a.status==="termine"&&a.destination==="pc_usb"&&a.targetAssetId===targetAssetId)
   .map(a=>({scanId:a.id,document:a.document})));
 }
 function exportState(){return copy(state);}
 return {submit,getAttempts,getReceivedDocuments,exportState};
}
