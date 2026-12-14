/* Données de raccordement radio V29. Aucune copie des actifs ou de leur configuration.
 * Les références utilisent les identifiants du registre R2. Pas de stockage local parallèle. */
import {RADIO_PLANS_V29} from "./wifi-radio-plans-v29.js";
const fail=(code,message)=>({success:false,code,message});
const ok=state=>({success:true,state});
export const emptyRadioState=()=>({version:1,plans:[],positions:[]});
const getPlan=id=>Object.hasOwn(RADIO_PLANS_V29,id)?RADIO_PLANS_V29[id]:null;
const exact=(x,keys)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export function radioAssetKind(asset){
 if(asset?.wifiConfig||asset?.boxConfig)return "ap";
 if(asset?.ports?.some(p=>p.type==="wifi"))return "client";
 return null;
}
export function placeWithin(registry,child,parent){
 const byId=new Map((registry.places??[]).map(p=>[p.id,p]));
 const visited=new Set();
 for(let id=child;id!=null&&!visited.has(id);id=byId.get(id)?.parentId){
  if(!byId.has(id))return false;
  if(id===parent)return true;
  visited.add(id);
 }
 return false;
}
function validPlan(p,registry){
 const template=getPlan(p?.planId);
 return exact(p,["buildingId","planId","floors"])&&!!template&&
  (registry.places??[]).some(x=>x.id===p.buildingId)&&Array.isArray(p.floors)&&
  p.floors.length===template.levels&&new Set(p.floors).size===p.floors.length&&
  p.floors.every(id=>placeWithin(registry,id,p.buildingId))&&
  p.floors.every((id,i)=>p.floors.every((other,j)=>i===j||!placeWithin(registry,id,other)));
}
function validPosition(p,plans,registry){
 if(!exact(p,["assetId","buildingId","x","y","z"]))return false;
 const a=(registry.assets??[]).find(x=>x.id===p.assetId),site=plans.find(x=>x.buildingId===p.buildingId);
 const plan=getPlan(site?.planId);
 return !!radioAssetKind(a)&&!!plan&&[p.x,p.y,p.z].every(Number.isFinite)&&
  p.x>=0&&p.x<=plan.width&&p.y>=0&&p.y<=plan.height&&
  Number.isInteger(p.z/3)&&p.z>=0&&p.z<plan.levels*3&&
  placeWithin(registry,a.placeId,site.floors[p.z/3]);
}
export function restoreRadioState(raw,registry){
 if(raw===undefined)return emptyRadioState();
 if(!exact(raw,["version","plans","positions"])||raw.version!==1||!Array.isArray(raw.plans)||!Array.isArray(raw.positions)||
  new Set(raw.plans.map(p=>p?.buildingId)).size!==raw.plans.length||
  !raw.plans.every(p=>validPlan(p,registry))||
  new Set(raw.plans.flatMap(p=>p.floors)).size!==raw.plans.reduce((n,p)=>n+p.floors.length,0)||
  new Set(raw.positions.map(p=>p?.assetId)).size!==raw.positions.length||
  !raw.positions.every(p=>validPosition(p,raw.plans,registry)))throw Error("Données de couverture Wi-Fi invalides.");
 return structuredClone(raw);
}
export function hasExternalRadioCable(registry,asset){
 const ports=new Set(asset?.ports?.map(p=>p.id)??[]);
 return (registry.cables??[]).some(c=>!c.internalBoxId&&c.ends?.some(e=>e&&ports.has(e.portId)));
}
// Après une mutation légitime du parc (suppression / déplacement), ne jamais laisser
// une ancienne implantation sur un autre lieu ni un identifiant orphelin.
export function reconcileRadioState(state,registry){
 const plans=state.plans.filter(p=>validPlan(p,registry));
 return {version:1,plans:structuredClone(plans),positions:structuredClone(state.positions.filter(p=>validPosition(p,plans,registry)))};
}
export function setRadioPlan(state,registry,plan){
 if(!validPlan(plan,registry))return fail("invalid_radio_plan","Associer les niveaux du plan aux lieux du bâtiment.");
 const plans=[...state.plans.filter(p=>p.buildingId!==plan.buildingId),structuredClone(plan)];
 if(new Set(plans.flatMap(p=>p.floors)).size!==plans.reduce((n,p)=>n+p.floors.length,0))
  return fail("radio_place_in_use","Un lieu est déjà associé à un plan.");
 // Pas de transposition silencieuse de positions vers une géométrie différente.
 const old=state.plans.find(p=>p.buildingId===plan.buildingId);
 const changed=old&&(old.planId!==plan.planId||old.floors.some((id,i)=>id!==plan.floors[i]));
 if(changed&&state.positions.some(p=>p.buildingId===plan.buildingId&&hasExternalRadioCable(registry,registry.assets.find(a=>a.id===p.assetId))))
  return fail("asset_connected","Débrancher les équipements raccordés avant de changer leur implantation.");
 const positions=state.positions.filter(p=>!changed||p.buildingId!==plan.buildingId);
 return ok(reconcileRadioState({version:1,plans,positions},registry));
}
export function setRadioPosition(state,registry,position){
 if(!validPosition(position,state.plans,registry))return fail("invalid_radio_position","L'équipement doit appartenir au lieu du niveau choisi.");
 const old=state.positions.find(p=>p.assetId===position.assetId);
 const a=registry.assets.find(x=>x.id===position.assetId);
 if(old&&(old.buildingId!==position.buildingId||["x","y","z"].some(k=>old[k]!==position[k]))&&hasExternalRadioCable(registry,a))
  return fail("asset_connected","Débrancher tous les câbles externes de l'équipement avant de le déplacer.");
 return ok({version:1,plans:structuredClone(state.plans),positions:[...state.positions.filter(p=>p.assetId!==position.assetId),structuredClone(position)]});
}
// Désimplantation graphique uniquement. Aucun retrait d'actif ni de câble.
export function removeRadioPosition(state,assetId,registry){
 if(state.positions.some(p=>p.assetId===assetId)&&hasExternalRadioCable(registry,registry.assets.find(a=>a.id===assetId)))
  return fail("asset_connected","Débrancher tous les câbles externes de l'équipement avant de le déplacer.");
 return ok({...structuredClone(state),positions:state.positions.filter(p=>p.assetId!==assetId).map(p=>({...p}))});
}
