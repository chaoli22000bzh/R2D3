/* Réserve ST-A01. Transformation d'enveloppe StorageCore V1, sans moteur parallèle.
 * L'assemblage est seul responsable de la validation, de la transaction et du commit.
 */
const copy=value=>JSON.parse(JSON.stringify(value));
function addReserve(state){
 let number=1;
 const ids=new Set(state.spaces.map(s=>s.id));
 while(ids.has("usb-v29-"+number))number++;
 const id="usb-v29-"+number;
 state.spaces.push({id,name:"Clé USB "+number,type:"usb",files:[]});
 state.usbReserveId=id;
 return state;
}
function assertShape(state){
 if(!state||state.version!==1||!Array.isArray(state.spaces)||!Array.isArray(state.mounts))throw Error("État StorageCore invalide.");
}
function assertReserve(state){
 const id=state.usbReserveId;
 const reserve=state.spaces.find(s=>s.id===id);
 if(typeof id!=="string"||!reserve||reserve.type!=="usb"||!Array.isArray(reserve.files)||reserve.files.length||state.mounts.some(m=>m.spaceId===id))throw Error("Réserve USB incohérente.");
}
/* Import ancien : tous les supports historiques sont conservés, même vides.
 * Import moderne : la réserve est validée et conservée exactement.
 */
export function ensureUsbReserve(input){
 assertShape(input);
 const state=copy(input);
 if(Object.hasOwn(state,"usbReserveId")){assertReserve(state);return state;}
 return addReserve(state);
}
/* Appeler uniquement sur le résultat exporté d'un montage réussi par StorageCore.
 * Le montage lui-même et ses protections restent entièrement ceux de V1/V2.
 */
export function renewUsbReserveAfterMount(input,spaceId){
 assertShape(input);
 const state=copy(input);
 if(state.usbReserveId!==spaceId){assertReserve(state);return state;}
 const reserve=state.spaces.find(s=>s.id===spaceId);
 if(!reserve||reserve.type!=="usb"||!Array.isArray(reserve.files)||reserve.files.length||!state.mounts.some(m=>m.spaceId===spaceId))throw Error("Montage réussi de la réserve requis.");
 return addReserve(state);
}
