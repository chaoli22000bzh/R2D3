/* R2D3 : socle commun de numérisation V1.
 * Quatre destinations : clé USB directe, SMB, SMTP, cloud. Aucun transfert réel.
 * Le registre demeure la source de vérité du matériel.
 */
const copy=value=>JSON.parse(JSON.stringify(value));
export const SCAN_DESTINATION_TYPES=Object.freeze(["usb_key","smb","smtp","cloud"]);
const validType=value=>SCAN_DESTINATION_TYPES.includes(value);
const validDocument=value=>typeof value==="string"&&value.trim()===value&&value.length>0&&value.length<=120&&!/[\\/\x00-\x1f\x7f]/.test(value)&&/\.pdf$/i.test(value)&&value.length>4;
const errors=Object.freeze({
 asset_missing:"Multifonction introuvable.",
 asset_offline:"Multifonction hors service.",
 scanner_missing:"Composant Scanner absent.",
 destination_not_implemented:"Destination de numérisation non encore disponible."
});
const fail=(code,message)=>({success:false,code,message});
function validateState(saved,mfcAssetId){
 if(!saved||saved.version!==1||saved.mfcAssetId!==mfcAssetId||
    !Number.isSafeInteger(saved.nextScanId)||saved.nextScanId<1||!Array.isArray(saved.attempts))
  throw Error("Sauvegarde de numérisation invalide.");
 // Aucun transport actif dans ce socle ; les anciennes sauvegardes PC USB sont refusées explicitement.
 if(saved.nextScanId!==saved.attempts.length+1||saved.attempts.some((a,i)=>
    !a||a.id!=="scan-"+(i+1)||!validDocument(a.document)||!validType(a.destination)||
    a.targetAssetId!==undefined||a.status!=="erreur"||!Object.hasOwn(errors,a.code)||a.message!==errors[a.code]))
  throw Error("Historique de numérisation invalide.");
 return {version:1,mfcAssetId,nextScanId:saved.nextScanId,attempts:saved.attempts.map(a=>({
  id:a.id,document:a.document,destination:a.destination,status:a.status,code:a.code,message:a.message
 }))};
}
export function createScanServiceV1({registry,mfcAssetId,saved}={}){
 if(!registry||typeof registry.getAsset!=="function"||typeof registry.getProfile!=="function")
  throw Error("Registre d'actifs requis.");
 const mfc=registry.getAsset(mfcAssetId);
 if(!mfc||registry.getProfile(mfc.profileId)?.name!=="Photocopieur multifonction laser couleur")
  throw Error("Profil multifonction laser couleur requis.");
 const state=saved===undefined?{version:1,mfcAssetId,nextScanId:1,attempts:[]}:validateState(saved,mfcAssetId);
 function submit(request={}){
  if(!request||typeof request!=="object"||Array.isArray(request))
   return fail("invalid_request","Demande de numérisation invalide.");
  const {document,destination}=request;
  if(!validType(destination))return fail("invalid_destination","Destination inconnue.");
  const name=typeof document==="string"?document.trim():document;
  if(!validDocument(name))return fail("invalid_document","Nom de document PDF invalide.");
  const current=registry.getAsset(mfcAssetId);
  const code=!current?"asset_missing":current.status!=="En service"?"asset_offline":
    !current.scanner?"scanner_missing":"destination_not_implemented";
  const message=errors[code];
  const attempt={id:"scan-"+state.nextScanId++,document:name,destination,status:"erreur",code,message};
  state.attempts.push(attempt);
  return {success:false,code,message,attempt:copy(attempt)};
 }
 function getAttempts(){return copy(state.attempts);}
 function exportState(){return copy(state);}
 return {submit,getAttempts,exportState};
}
