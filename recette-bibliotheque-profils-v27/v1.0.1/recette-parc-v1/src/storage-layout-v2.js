/* Spatial allocation. Canonical positions and lengths in decimal MB.
 * Supports are supplied by the registry; no duplicate disk inventory.
 * The same interval engine can later accept a RAID usable support.
 */
const ok=(code,data={})=>({success:true,code,...data});
const fail=(code,message)=>({success:false,code,message});
const copy=x=>JSON.parse(JSON.stringify(x));
export function capacityMB(value,unit="Go"){
 if(typeof value==="string"){value=value.trim();if(!/^\d+(?:[.,]\d+)?$/.test(value))return null;value=Number(value.replace(",","."));}
 if(typeof value!=="number"||!Number.isFinite(value)||value<=0||!["Go","To","Mo"].includes(unit))return null;
 const n=value*({Go:1000,To:1000000,Mo:1}[unit]),i=Math.round(n);
 return Number.isSafeInteger(i)&&i>0&&Math.abs(n-i)<=1e-6?i:null;
}
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const validName=n=>typeof n==="string"&&n===n.trim()&&n.length>0&&n.length<=120&&!/[\x00-\x1f\x7f]/.test(n);
const empty=()=>({version:1,nextId:1,volumes:[]});
export function analyzeLayout(supports,state=empty()){
 if(!Array.isArray(supports)||!state||state.version!==1||!integer(state.nextId)||state.nextId<1||!Array.isArray(state.volumes))return fail("invalid_layout","État de stockage invalide.");
 const map=new Map();
 for(const d of supports){
  if(!d||typeof d.id!=="string"||!d.id||!integer(d.capacityMB)||d.capacityMB<1||map.has(d.id))return fail("invalid_support","Support de stockage invalide.");
  map.set(d.id,{...d,volumes:[]});
 }
 const ids=new Set();
 for(const v of state.volumes){
  if(!v||typeof v.id!=="string"||!/^volume-[1-9]\d*$/.test(v.id)||!integer(Number(v.id.slice(7)))||Number(v.id.slice(7))>=state.nextId||ids.has(v.id)||!validName(v.name)||!integer(v.startMB)||!integer(v.lengthMB)||v.lengthMB<1)return fail("invalid_volume","Volume invalide.");
  const d=map.get(v.supportId);
  if(!d)return fail("disk_in_use","Support absent : supprimer ses volumes avant de le retirer.");
  if(v.startMB>d.capacityMB||v.lengthMB>d.capacityMB-v.startMB)return fail("capacity_in_use","La capacité du support ne couvre pas les volumes existants.");
  ids.add(v.id);d.volumes.push(copy(v));
 }
 for(const d of map.values()){
  d.volumes.sort((a,b)=>a.startMB-b.startMB);
  let cursor=0;d.segments=[];d.allocatedMB=0;
  for(const v of d.volumes){
   if(v.startMB<cursor)return fail("overlap","Chevauchement de volumes interdit.");
   if(v.startMB>cursor)d.segments.push({kind:"free",startMB:cursor,lengthMB:v.startMB-cursor});
   d.segments.push({kind:"volume",...v});cursor=v.startMB+v.lengthMB;d.allocatedMB+=v.lengthMB;
  }
  if(cursor<d.capacityMB)d.segments.push({kind:"free",startMB:cursor,lengthMB:d.capacityMB-cursor});
  d.unallocatedMB=d.capacityMB-d.allocatedMB;
 }
 return ok("layout_valid",{supports:[...map.values()]});
}
export function changeLayout(supports,previous,action,raw={}){
 if(!raw||typeof raw!=="object")return fail("invalid_request","Paramètres invalides.");
 const state=copy(previous??empty()),before=analyzeLayout(supports,state);
 if(!before.success)return before;
 let v;
 if(action==="create"){
  const d=before.supports.find(x=>x.id===raw.supportId);
  if(!d)return fail("support_not_found","Support introuvable.");
  const zone=d.segments.find(x=>x.kind==="free"&&x.startMB===raw.startMB);
  if(!zone)return fail("zone_not_found","Sélectionner une zone non allouée.");
  const n=capacityMB(raw.capacity,raw.unit);
  if(n===null)return fail("invalid_capacity","Capacité positive requise, précision 1 Mo.");
  if(n>zone.lengthMB)return fail("insufficient_contiguous_space","Capacité insuffisante dans la zone sélectionnée.");
  const name=typeof raw.name==="string"?raw.name.trim():"";
  if(!validName(name))return fail("invalid_name","Nom de volume obligatoire (120 caractères maximum).");
  if(!integer(state.nextId+1))return fail("id_exhausted","Identifiants épuisés.");
  v={id:"volume-"+state.nextId++,supportId:d.id,name,startMB:zone.startMB,lengthMB:n};state.volumes.push(v);
 }else{
  const i=state.volumes.findIndex(x=>x.id===raw.volumeId);
  if(i<0)return fail("volume_not_found","Volume introuvable.");
  v=state.volumes[i];
  if(action==="remove")state.volumes.splice(i,1);
  else if(action==="modify"){
   const name=typeof raw.name==="string"?raw.name.trim():"",n=capacityMB(raw.capacity,raw.unit);
   if(!validName(name))return fail("invalid_name","Nom de volume obligatoire (120 caractères maximum).");
   if(n===null)return fail("invalid_capacity","Capacité positive requise, précision 1 Mo.");
   const d=before.supports.find(x=>x.id===v.supportId),end=v.startMB+v.lengthMB;
   const right=d.segments.find(x=>x.kind==="free"&&x.startMB===end);
   if(n-v.lengthMB>(right?.lengthMB??0))return fail("insufficient_contiguous_space","Espace non alloué contigu à droite insuffisant.");
   v.name=name;v.lengthMB=n;
  }else return fail("invalid_action","Action inconnue.");
 }
 const checked=analyzeLayout(supports,state);
 if(!checked.success)return checked;
 return ok("volume_"+({create:"created",modify:"modified",remove:"removed"}[action]),{state,volume:copy(v)});
}
export function diskSupports(asset){
 return (asset.disks??[]).map(d=>({id:d.id,capacityMB:capacityMB(d.capaciteGo),type:d.type}));
}
export function validateDiskLayout(asset){
 if(asset.storageLayout===undefined)return ok("layout_valid");
 return analyzeLayout(diskSupports(asset),asset.storageLayout);
}
