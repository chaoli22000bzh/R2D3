/* StorageCore V2 lot 2 : allocations sur disque indépendant.
 * État porté par l'actif du registre, aucun inventaire ni fichier dupliqué.
 * Capacités en Go décimaux, précision d'allocation : 1 Mo.
 */
import {inspectPhysicalDisks} from "./storage-physical-v2.js";
const ok=(code,data={})=>({success:true,code,...data});
const fail=(code,message)=>({success:false,code,message});
const copy=v=>JSON.parse(JSON.stringify(v));
const empty=()=>({version:1,nextId:1,volumes:[]});
const validName=n=>typeof n==="string"&&n===n.trim()&&n.length>0&&n.length<=120&&!/[\x00-\x1f\x7f]/.test(n);
const physical=a=>inspectPhysicalDisks({getAsset:()=>a},a.id);
function exactMB(n){
 const scaled=n*1000,rounded=Math.round(scaled);
 return Number.isSafeInteger(rounded)&&rounded>0&&Math.abs(scaled-rounded)<=1e-6?rounded:null;
}
function diskMB(n){
 const scaled=n*1000,rounded=Math.round(scaled);
 const mb=Math.abs(scaled-rounded)<=1e-6?rounded:Math.floor(scaled);
 return Number.isSafeInteger(mb)&&mb>=0?mb:null;
}
function requestedMB(value,unit){
 if(unit!=="Go"&&unit!=="To")return null;
 if(typeof value==="string"){
  value=value.trim();
  if(!/^\d+(?:[.,]\d+)?$/.test(value))return null;
  value=Number(value.replace(",","."));
 }
 if(typeof value!=="number"||!Number.isFinite(value)||value<=0)return null;
 return exactMB(value*(unit==="To"?1000:1));
}
function analyze(asset,state){
 if(!state||state.version!==1||!Number.isSafeInteger(state.nextId)||state.nextId<1||!Array.isArray(state.volumes))return fail("invalid_volume_state","État des volumes invalide.");
 const p=physical(asset);
 if(!p.success)return fail("invalid_inventory","Inventaire physique invalide.");
 const disks=new Map(p.disks.map(d=>[d.id,{disk:d,limit:diskMB(d.capacityGo),used:0}]));
 const ids=new Set();
 for(const v of state.volumes){
  if(!v||typeof v.id!=="string"||!/^volume-[1-9]\d*$/.test(v.id)||ids.has(v.id)||!validName(v.name)||typeof v.capacityGo!=="number"||!Number.isSafeInteger(Number(v.id.slice(7)))||Number(v.id.slice(7))>=state.nextId)return fail("invalid_volume_state","Identité ou nom de volume invalide.");
  ids.add(v.id);
  const d=disks.get(v.diskId),mb=exactMB(v.capacityGo);
  if(!d)return fail("disk_in_use","Disque affecté absent : supprimer ses volumes avant de retirer le disque.");
  if(mb===null||d.limit===null||mb>d.limit-d.used)return fail("capacity_in_use","Capacité insuffisante pour les volumes existants.");
  d.used+=mb;
 }
 return ok("volumes_valid",{disks});
}
export function validateStorageVolumes(asset){
 if(asset.storageVolumes===undefined)return ok("volumes_valid");
 return analyze(asset,asset.storageVolumes);
}
export function inspectStorageVolumes(asset){
 if(!asset)return fail("asset_not_found","Équipement introuvable.");
 const state=asset.storageVolumes??empty(),v=analyze(asset,state);
 if(!v.success)return v;
 return ok("volumes_listed",{disks:[...v.disks.values()].map(({disk,limit,used})=>({
  ...disk,allocatedGo:used/1000,unallocatedGo:limit===null?null:(limit-used)/1000,
  volumes:copy(state.volumes.filter(x=>x.diskId===disk.id))
 }))});
}
export function changeStorageVolume(asset,action,raw={}){
 if(!asset)return fail("asset_not_found","Équipement introuvable.");
 if(!raw||typeof raw!=="object")return fail("invalid_volume","Paramètres invalides.");
 const state=copy(asset.storageVolumes??empty()),initial=analyze(asset,state);
 if(!initial.success)return initial;
 let volume;
 if(action==="create"){
  if(!initial.disks.has(raw.diskId))return fail("disk_not_found","Disque physique introuvable.");
  if(typeof raw.name!=="string"||!validName(raw.name.trim()))return fail("invalid_name","Nom de volume obligatoire (120 caractères maximum).");
  const mb=requestedMB(raw.capacity,raw.unit);
  if(mb===null)return fail("invalid_capacity","Capacité strictement positive, en Go ou To (précision 1 Mo).");
  if(!Number.isSafeInteger(state.nextId+1))return fail("invalid_volume_state","Identifiants épuisés.");
  volume={id:"volume-"+state.nextId++,diskId:raw.diskId,name:raw.name.trim(),capacityGo:mb/1000};
  state.volumes.push(volume);
 }else{
  const i=state.volumes.findIndex(v=>v.id===raw.volumeId);
  if(i<0)return fail("volume_not_found","Volume introuvable.");
  volume=state.volumes[i];
  if(action==="rename"||action==="modify"){
   if(typeof raw.name!=="string"||!validName(raw.name.trim()))return fail("invalid_name","Nom de volume obligatoire (120 caractères maximum).");
   volume.name=raw.name.trim();
  }
  if(action==="resize"||action==="modify"){
   const mb=requestedMB(raw.capacity,raw.unit);
   if(mb===null)return fail("invalid_capacity","Capacité strictement positive, en Go ou To (précision 1 Mo).");
   volume.capacityGo=mb/1000;
  }else if(action==="remove")state.volumes.splice(i,1);
  else if(action!=="rename")return fail("invalid_action","Action inconnue.");
 }
 const checked=analyze(asset,state);
 if(!checked.success)return checked;
 return ok("volume_"+({create:"created",rename:"renamed",resize:"resized",modify:"modified",remove:"removed"}[action]),{state,volume:copy(volume)});
}
