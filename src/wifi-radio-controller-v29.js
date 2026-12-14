/* Contrôleur de raccordement Wi-Fi. Le scénario hôte reste propriétaire
 * de l'assemblage, des droits, des identifiants de commandes et des sauvegardes.
 * Aucune écriture directe du registre. Pas de replay à la restauration. */
import {restoreRadioState,emptyRadioState,reconcileRadioState,setRadioPlan,setRadioPosition,removeRadioPosition} from "./wifi-radio-state-v29.js";
import {planRadioRoaming,radioDomainAnchors} from "./wifi-radio-assembly-v29.js";

const fail=(code,message)=>({success:false,code,message});
const key=(assetId,portId)=>JSON.stringify([assetId,portId]);
export function createWifiRadioController({assembly,can,commandId,saved}){
 if(typeof can!=="function"||typeof commandId!=="function")throw Error("Droits et identifiants de commandes requis.");
 const registry=()=>assembly.getSnapshot().registry;
 let state=emptyRadioState(),requests=new Map(),busy=false;
 const listeners=new Set();
 const emit=()=>{for(const listener of [...listeners])try{listener();}catch{/* Vue sans effet sur la transaction. */}};
 const configured=(r,assetId,portId)=>{
  const a=r.assets.find(a=>a.id===assetId);
  return a?.ports.some(p=>p.id===portId&&p.type==="wifi")&&a.clientWifi?.[portId];
 };
 function normalize(raw,r){
  if(raw===undefined)return {state:emptyRadioState(),requests:new Map()};
  if(!raw||raw.version!==1||!Object.hasOwn(raw,"radio")||!Array.isArray(raw.requests)||Object.keys(raw).some(k=>!["version","radio","requests"].includes(k)))
   throw Error("Sauvegarde Wi-Fi invalide.");
  const state=restoreRadioState(raw.radio,r),map=new Map();
  for(const entry of raw.requests){
   if(!entry||typeof entry.assetId!=="string"||typeof entry.portId!=="string"||
    !state.positions.some(p=>p.assetId===entry.assetId)||!configured(r,entry.assetId,entry.portId)||
    (entry.lastSelection!==null&&(!entry.lastSelection||typeof entry.lastSelection.apId!=="string"||typeof entry.lastSelection.ssidId!=="string"))||
    map.has(key(entry.assetId,entry.portId))||
    (entry.lastDomain!==undefined&&(!Array.isArray(entry.lastDomain)||entry.lastDomain.some(v=>typeof v!=="string"))))
    throw Error("Demande de connexion Wi-Fi invalide.");
   map.set(key(entry.assetId,entry.portId),structuredClone(entry));
  }
  return {state,requests:map};
 }
 ({state,requests}=normalize(saved,registry()));
 const exportState=()=>({version:1,radio:structuredClone(state),requests:structuredClone([...requests.values()])});
 const restore=raw=>{const next=normalize(raw,registry());state=next.state;requests=next.requests;emit();};
 function reconcile(){
  const r=registry();state=reconcileRadioState(state,r);
  for(const [k,v] of requests)if(!state.positions.some(p=>p.assetId===v.assetId)||!configured(r,v.assetId,v.portId))requests.delete(k);
 }
 function applyRoaming(assetId,portId,{requested=false,nativeCommandId}={}){
  const k=key(assetId,portId),r=registry(),config=configured(r,assetId,portId);
  if(!config||!state.positions.some(p=>p.assetId===assetId))return fail("radio_position_missing","Parcours Wi-Fi V28 conservé.");
  const previous=requests.get(k);
  if(!config.association&&!requested&&!previous)return {success:true,code:"wifi_disconnected"};
  if(!can("network.wifi.connect",assetId))return fail("forbidden","Connexion Wi-Fi non autorisée.");
  const result=planRadioRoaming({registry:r,state,assetId,portId,requested:requested||!!previous,lastSelection:previous?.lastSelection??null,lastDomain:previous?.lastDomain??[]});
  if(!result.success)return result;
  if(result.command){
   if(!can(result.command.type,assetId))return fail("forbidden","Action Wi-Fi non autorisée.");
   const response=assembly.dispatch({commandVersion:1,id:nativeCommandId??commandId(),...result.command,expectedRevision:assembly.getSnapshot().revision});
   if(response.status!=="applied")return fail(response.code??"wifi_command_rejected",response.message??"Commande Wi-Fi refusée.");
  }
  const actual=configured(registry(),assetId,portId)?.association;
  const domain=actual?radioDomainAnchors(assembly.query({type:"network.wifi.domain",targetId:assetId,portId})):[];
  requests.set(k,{assetId,portId,lastSelection:actual?{apId:actual.apId,ssidId:actual.ssidId}:result.lastSelection?{apId:result.lastSelection.apId,ssidId:result.lastSelection.ssidId}:previous?.lastSelection??null,
   lastDomain:domain.length?domain:previous?.lastDomain??[]});
  return result;
 }
 function refreshRoaming(){
  if(busy)return [];
  busy=true;
  try{
   const r=registry(),results=[];
   for(const p of state.positions){
    const a=r.assets.find(a=>a.id===p.assetId);
    if(!a||a.wifiConfig||a.boxConfig)continue;
    for(const port of a.ports.filter(q=>q.type==="wifi")){
     const c=configured(r,a.id,port.id);
     if(c&&(c.association||requests.has(key(a.id,port.id))))results.push(applyRoaming(a.id,port.id));
    }
   }
   return results;
  }finally{busy=false;}
 }
 function dispatch(command){
  const {type,targetId,params={}}=command;
  if(!can(type,targetId))return fail("forbidden","Action non autorisée.");
  const r=registry();let result;
  if(type==="radio.plan.set"&&targetId===params.buildingId)result=setRadioPlan(state,r,params);
  else if(type==="radio.position.set"&&targetId===params.assetId)result=setRadioPosition(state,r,params);
  else if(type==="radio.position.remove")result=removeRadioPosition(state,targetId,r);
  else if(type==="radio.client.connect"){
   if(busy)return fail("command_busy","Une connexion est déjà en cours.");
   busy=true;try{result=applyRoaming(targetId,params.portId,{requested:true,nativeCommandId:command.id});}finally{busy=false;}
   emit();return result;
  }else return fail("unknown_radio_command","Commande radio inconnue.");
  if(!result.success)return result;
  state=result.state;reconcile();
  const roaming=refreshRoaming();emit();
  return {success:true,state:structuredClone(state),roaming};
 }
 // Appel du host uniquement après succès de la transaction native, jamais
 // lors d'une lecture, d'une restauration ou d'une mutation issue du roaming.
 function afterNative(command){
  if(busy||!state.plans.length)return [];
  const {type,targetId,params={}}=command;
  if(["network.wifi.set","network.wifi.disconnect"].includes(type))requests.delete(key(targetId,params.portId));
  reconcile();
  // Une déconnexion volontaire reste volontaire, même si d'autres clients bougent.
  const relevant=type==="asset.move"||type==="asset.remove"||type==="asset.power.set"||type==="asset.update"||
   type==="network.admin.configure"||type==="network.wifi.connect"||type==="cable.attach"||type==="cable.detach"||type==="cable.connect"||type==="cable.remove"||type==="cable.update";
  const results=relevant?refreshRoaming():[];
  emit();return results;
 }
 function observeClient(assetId,portId){
  if(!state.positions.some(p=>p.assetId===assetId))return {positioned:false};
  const r=registry(),config=configured(r,assetId,portId),actual=assembly.query({type:"network.wifi.association",targetId:assetId,portId});
  if(!config?.association||!actual.success||r.assets.find(a=>a.id===assetId)?.poweredOn===false||r.assets.find(a=>a.id===actual.apId)?.poweredOn===false)return {positioned:true,connected:false};
  const result=planRadioRoaming({registry:r,state,assetId,portId});
  const candidate=result.candidates?.find(c=>c.apId===actual.apId&&c.ssidId===actual.ssidId);
  return {positioned:true,connected:true,apId:actual.apId,ssidId:actual.ssidId,band:actual.band,
   ...(candidate?{apName:candidate.apName,bssid:candidate.bssid,rssi:candidate.rssi,quality:candidate.quality}:{})};
 }
 return {getState:()=>structuredClone(state),can,dispatch,afterNative,exportState,restore,observeClient,
  subscribe(listener){listeners.add(listener);return()=>listeners.delete(listener);}};
}
