/* A1 : composition du parc, sans réimplémenter le registre métier. */
import {restoreAssetRegistry} from "./asset-profiles.js?v=1.2.2";
import {projectAssemblyNetwork,interfaceObjectId} from "./assembly-network-projection-v1.js?v=1.2.2";
import {reconcileAssemblyNetwork} from "./assembly-network-reconcile-v1.js?v=1.2.2";
import {createEngine,restoreEngine} from "./r2d3-core.js?v=1.2.2";

const copy=v=>JSON.parse(JSON.stringify(v));
const obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const id=v=>typeof v==="string"&&v.trim()===v&&v.length>0;
const rev=v=>Number.isSafeInteger(v)&&v>=0;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function validateRegistry(raw){
 if(!obj(raw)||!rev(raw.revision))throw Error("État du registre invalide");
 const registry=restoreAssetRegistry(raw),s=registry.exportState();
 for(const [key,counter,prefix] of [["profiles","nextProfile","profile-"],["assets","nextAsset","asset-"],["places","nextPlace","place-"],["cables","nextCable","cable-"]]){
  const values=s[key];
  if(!Array.isArray(values)||!Number.isSafeInteger(s[counter])||s[counter]<1||
    values.some(v=>!obj(v)||!id(v.id))||new Set(values.map(v=>v.id)).size!==values.length)
   throw Error("Identifiants ou compteur invalides : "+key);
  for(const v of values){
   const n=v.id.startsWith(prefix)?Number(v.id.slice(prefix.length)):NaN;
   if(!Number.isSafeInteger(n)||n<1||n>=s[counter])throw Error("Compteur incohérent : "+key);
  }
 }
 const profiles=new Set(s.profiles.map(p=>p.id));
 if(s.assets.some(a=>!profiles.has(a.profileId)))throw Error("Profil d'actif inconnu");
 return registry;
}
export function createAssembly({scenario,savedState}={}){
 if(!obj(scenario)||scenario.format!=="r2d3-assembly-scenario"||scenario.schemaVersion!==1||
    !id(scenario.scenarioId)||!id(scenario.scenarioVersion)||!obj(scenario.registry))
  throw Error("Scénario assemblé invalide");
 const definition=copy(scenario);
 let registry=validateRegistry(definition.registry),revision=0;
 const applied=new Set(),listeners=new Set();
 let restoredNetwork;
 if(savedState!==undefined){
  const s=copy(savedState);
  if(!obj(s)||s.format!=="r2d3-assembly-state"||![1,2].includes(s.schemaVersion)||
     s.scenarioId!==definition.scenarioId||s.scenarioVersion!==definition.scenarioVersion||
     !rev(s.revision)||!obj(s.modules)||!Array.isArray(s.appliedCommandIds)||
     s.appliedCommandIds.some(x=>!id(x))||new Set(s.appliedCommandIds).size!==s.appliedCommandIds.length||
     s.revision>s.appliedCommandIds.length)
   throw Error("Sauvegarde assemblée incompatible");
  registry=validateRegistry(s.modules.registry);
  if(s.schemaVersion===2){
   if(!obj(s.modules.network))throw Error("État réseau manquant");
   restoredNetwork=s.modules.network;
  }else if(own(s.modules,"network"))throw Error("Sauvegarde V1 avec état réseau inattendu");
  revision=s.revision;
  for(const key of s.appliedCommandIds)applied.add(key);
 }
 let projection=projectAssemblyNetwork(registry,definition);
 let network=restoredNetwork===undefined?createEngine(projection.scenario).exportState():restoreEngine(projection.scenario,restoredNetwork).exportState();
 // A2.2 : aucune commande de service ou d’acquisition n’est encore exposée.
 // Le réseau restauré doit correspondre exactement à la projection du registre.
 if(restoredNetwork!==undefined){
  const expected=createEngine(projection.scenario).exportState();
  if(JSON.stringify(network.linksById)!==JSON.stringify(expected.linksById)||JSON.stringify(network.objectsById)!==JSON.stringify(expected.objectsById)||Object.keys(network.runtime).length||Object.keys(network.domainState).length||network.simulationClock!==0||network.technicalEvidence.length)throw Error("État réseau incohérent avec le registre A2.2");
 }
 let busy=false;
 const reject=(code,message)=>({status:"rejected",code,message,revision});
 const getSnapshot=()=>({revision,registry:registry.exportState()});
 const exportState=()=>({format:"r2d3-assembly-state",schemaVersion:2,
  scenarioId:definition.scenarioId,scenarioVersion:definition.scenarioVersion,revision,
  modules:{registry:registry.exportState(),network:copy(network)},appliedCommandIds:[...applied]});
 function query(q){
  if(!obj(q))return {status:"unavailable",code:"invalid_query"};
  switch(q.type){
   case "registry.snapshot":return {status:"ok",...getSnapshot()};
   case "place.list":return {status:"ok",places:registry.listPlaces()};
   case "asset.list":return {status:"ok",assets:registry.listAssets()};
   case "profile.list":return {status:"ok",profiles:registry.listProfiles()};
   case "cable.list":return {status:"ok",cables:registry.listCables()};
   case "cable.points":return {status:"ok",points:registry.listCablePoints()};
   case "cable.connectors":return {status:"ok",connectors:registry.cableConnectors()};
   case "cable.path":return registry.explorePhysicalPath(q.fromPortId,q.toPortId);
   case "infrastructure.list":return {status:"ok",outlets:registry.listWallOutlets(),panels:registry.listPanels()};
   case "network.projection":return {status:"ok",...copy(projection)};
   case "network.snapshot":return {status:"ok",state:copy(network)};
   case "network.interfaces":{
    const asset=registry.getAsset(q.targetId);
    if(!asset)return {status:"unavailable",code:"not_found"};
    return {status:"ok",interfaces:registry.listAssetNetworkInterfaces(q.targetId)};
   }
   case "asset.get":{
    const asset=registry.getAsset(q.targetId);
    return asset?{status:"ok",asset}:{status:"unavailable",code:"not_found"};
   }
   default:return {status:"unavailable",code:"unsupported_query"};
  }
 }
 function dispatch(c){
  if(busy)return reject("command_busy","Une commande est déjà en cours.");
  if(!obj(c)||c.commandVersion!==1||!id(c.id)||!id(c.type)||!id(c.targetId)||!obj(c.params)||
    (c.expectedRevision!==undefined&&!rev(c.expectedRevision)))
   return reject("invalid_command","Commande invalide.");
  if(applied.has(c.id))return reject("duplicate_command","Commande déjà appliquée.");
  if(c.expectedRevision!==undefined&&c.expectedRevision!==revision)
   return reject("revision_conflict","Révision obsolète.");
  const p=copy(c.params),target=c.targetId;
  let run;
  switch(c.type){
   case "place.create":
    if(target!=="registry"||typeof p.name!=="string"||(p.parentId!=null&&!id(p.parentId)))break;
    run=()=>registry.createPlace(p);break;
   case "asset.create":
    if(target!=="registry"||!id(p.profileId)||!obj(p.info)||typeof p.info.name!=="string")break;
    run=()=>registry.createAsset(p.profileId,p.info);break;
   case "asset.update":
    if(!obj(p.info))break;
    run=()=>registry.updateAsset(target,p.info);break;
   case "asset.move":
    if(!own(p,"placeId")||(p.placeId!==null&&!id(p.placeId)))break;
    run=()=>registry.moveAssetToPlace(target,p.placeId);break;
   case "network.ipv4.set":
    if(!id(p.portId)||!own(p,"configuration")||!(p.configuration===null||obj(p.configuration)))break;
    // Cette commande configure le client ; une acquisition DHCP appartient au moteur.
    if(p.configuration?.mode==="dhcp"&&(p.configuration.address!==null||p.configuration.prefix!==null||p.configuration.gateway!==null||!Array.isArray(p.configuration.dns)||p.configuration.dns.length!==0))break;
    run=()=>registry.setAssetInterfaceIpv4(target,p.portId,p.configuration);break;
   case "network.wifi.set":
    if(!id(p.portId)||!own(p,"configuration")||!(p.configuration===null||obj(p.configuration)))break;
    run=()=>registry.setAssetClientWifi(target,p.portId,p.configuration);break;
   case "asset.field":
    if(!id(p.key)||!own(p,"value"))break;
    run=()=>registry.setAssetField(target,p.key,p.value);break;
   case "component.add":
   case "component.update":
   case "component.remove":{
    if(!["cpu","ram","disk","screen","camera","scanner"].includes(p.kind)||
       (c.type!=="component.remove"&&!obj(p.info))||
       (c.type!=="component.add"&&!id(p.componentId)))break;
    if(p.kind==="cpu"){
     if(c.type==="component.add")run=()=>registry.addAssetProcessor(target,p.info);
     else if(c.type==="component.update")run=()=>registry.updateAssetProcessor(target,p.componentId,p.info);
     else run=()=>registry.removeAssetProcessor(target,p.componentId);
    }else{
     if(c.type==="component.add")run=()=>registry.addAssetComponent(target,p.kind,p.info);
     else if(c.type==="component.update")run=()=>registry.updateAssetComponent(target,p.kind,p.componentId,p.info);
     else run=()=>registry.removeAssetComponent(target,p.kind,p.componentId);
    }
    break;
   }
   case "cable.create":
    if(target!=="registry"||(p.connectors!==undefined&&!Array.isArray(p.connectors)))break;
    run=()=>registry.createCable(p);break;
   case "cable.connect":
    if(target!=="registry"||!id(p.fromPortId)||!id(p.toPortId))break;
    run=()=>{
     const points=registry.listCablePoints(),a=points.find(x=>x.portId===p.fromPortId),b=points.find(x=>x.portId===p.toPortId);
     if(!a||!b)return {success:false,code:"not_found",message:"Port introuvable."};
     const opposite={female:"male",male:"female",socket:"plug",plug:"socket"};
     const connectors=[a,b].map(x=>x.socket?.replace(/-(female|male|socket|plug)$/,(_,v)=>"-"+opposite[v]));
     return registry.connectNewCable(p.fromPortId,p.toPortId,connectors);
    };break;
   case "cable.attach":
    if(![0,1].includes(p.end)||!id(p.portId))break;
    run=()=>registry.connectCableEnd(target,p.end,p.portId);break;
   case "cable.detach":
    if(![0,1].includes(p.end))break;
    run=()=>registry.disconnectCableEnd(target,p.end);break;
   case "cable.remove":
    if(Object.keys(p).length)break;
    run=()=>registry.deleteCable(target);break;
   case "cable.update":
    if(!Array.isArray(p.connectors))break;
    run=()=>registry.updateCableConnectors(target,p.connectors);break;
   case "outlet.create":
    if(target!=="registry"||typeof p.name!=="string"||typeof p.location!=="string")break;
    run=()=>registry.createWallOutlet(p);break;
   case "panel.create":
    if(target!=="registry"||typeof p.name!=="string"||!id(p.placeId))break;
    run=()=>registry.createPanel(p);break;
   case "panel.move":
    if(!id(p.placeId))break;
    run=()=>registry.movePanelToPlace(target,p.placeId);break;
   case "panel.remove":
    if(Object.keys(p).length)break;
    run=()=>registry.removePanel(target);break;
   case "asset.remove":
    if(Object.keys(p).length)break;
    run=()=>registry.removeAsset(target);break;
   default:return reject("unsupported_command","Commande non prise en charge.");
  }
  if(!run)return reject("invalid_command","Paramètres ou cible invalides.");
  busy=true;
  try{
   const before=registry.exportState();
   let result,changed;
   try{
    result=run();
    if(!result.success){
     if(registry.exportState().revision!==before.revision)registry=validateRegistry(before);
     return reject(result.code,result.message);
    }
    changed=registry.exportState().revision!==before.revision;
    if(changed){
     const candidate=projectAssemblyNetwork(registry,definition);
     if(JSON.stringify(candidate.scenario)!==JSON.stringify(projection.scenario)||c.type==="network.ipv4.set"){
      const reset=c.type==="network.ipv4.set"?[interfaceObjectId(target,p.portId)]:[];
      network=reconcileAssemblyNetwork({previousScenario:projection.scenario,previousState:network,nextScenario:candidate.scenario,resetInterfaceIds:reset});
     }
     projection=candidate;
    }
   }catch(e){registry=validateRegistry(before);return reject("network_projection_rejected",e.message);}
   applied.add(c.id);
   if(changed){
    revision++;
    const event={revision,type:c.type,targetId:target,commandId:c.id};
    for(const listener of [...listeners])try{listener(copy(event));}catch{/* Un abonné ne compromet pas la mutation. */}
   }
   return {status:"applied",revision,changed,result:copy(result)};
  }finally{busy=false;}
 }
 function subscribe(listener){
  if(typeof listener!=="function")throw TypeError("Abonné invalide");
  listeners.add(listener);
  return ()=>listeners.delete(listener);
 }
 return {dispatch,query,subscribe,getSnapshot,exportState};
}
