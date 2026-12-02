/* A2.2.3 : réconciliation pure, avant publication par la composition. */
import {createEngine,restoreEngine} from "./r2d3-core.js";
const copy=x=>JSON.parse(JSON.stringify(x));
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const byId=list=>new Map(list.map(o=>[o.id,o]));
const pools=c=>c.dhcpPools??(c.dhcpPool?[{id:"default",...c.dhcpPool}]:[]);
const ipv4Number=s=>s.split(".").reduce((n,x)=>n*256+Number(x),0);
function validLease(ip,objects,clock){
 if(!ip.lease)return true;
 const server=objects[ip.lease.serverId];
 const pool=server&&pools(server.config).find(p=>p.id===(ip.lease.poolId??"default"));
 return !!pool&&!!ip.address&&ip.lease.expires>clock&&ip.prefix===pool.prefix&&
  ipv4Number(ip.address)>=ipv4Number(pool.start)&&ipv4Number(ip.address)<=ipv4Number(pool.end);
}
export function reconcileAssemblyNetwork({previousScenario,previousState,nextScenario,resetInterfaceIds=[]}){
 // Valider les deux scénarios et l'ancien état avant toute conservation.
 const old=restoreEngine(previousScenario,previousState).exportState();
 const next=createEngine(nextScenario).exportState();
 if(old.scenario.scenarioId!==next.scenario.scenarioId||old.scenario.scenarioVersion!==next.scenario.scenarioVersion)
  throw Error("Identité du scénario réseau incompatible");
 const previous=byId(previousScenario.objects);
 const reset=new Set(resetInterfaceIds),stable=new Set();
 for(const object of nextScenario.objects){
  const before=previous.get(object.id),state=old.objectsById[object.id],target=next.objectsById[object.id];
  if(!before||!state||before.assetId!==object.assetId||before.kind!==object.kind||!equal(before.ports,object.ports))continue;
  // Conserver les états de services non modifiés par la projection.
  for(const [key,value] of Object.entries(state.config)){
   if(["ipv4","networkOptions"].includes(key))continue;
   if(equal(before.config[key],object.config[key]))target.config[key]=copy(value);
  }
  if(!reset.has(object.id)&&equal(before.config.ipv4,object.config.ipv4)&&equal(before.config.networkOptions,object.config.networkOptions)){
   for(const key of ["ipv4","networkOptions"])if(state.config[key]!==undefined)target.config[key]=copy(state.config[key]);
   if(target.config.ipv4)stable.add(object.id);
  }
 }
 next.simulationClock=old.simulationClock;
 next.technicalEvidence=copy(old.technicalEvidence);
 for(const id of [...stable]){
  const target=next.objectsById[id],ip=target.config.ipv4;
  if(ip.mode==="dhcp"&&!validLease(ip,next.objectsById,next.simulationClock)){
   target.config.ipv4={...ip,address:null,prefix:null,lease:null};
   target.config.networkOptions={gateway:null,dns:[]};
   stable.delete(id);
  }
 }
 for(const [id,value] of Object.entries(old.runtime))if(stable.has(id))next.runtime[id]=copy(value);
 // DNS en cache demeure valide jusqu'au TTL, même si le serveur devient inaccessible.
 for(const key of ["dnsCaches","dnsLastResults","arpCaches"]){
  const entries=old.domainState[key];
  if(entries===undefined)continue;
  next.domainState[key]={};
  for(const [id,value] of Object.entries(entries))if(stable.has(id)){
   const v=copy(value);
   if(key==="dnsLastResults"&&v?.serverId&&!next.objectsById[v.serverId])continue;
   next.domainState[key][id]=v;
  }
 }
 // Un domaine futur doit avoir une règle explicite, jamais être effacé silencieusement.
 if(Object.keys(old.domainState).some(k=>!["dnsCaches","dnsLastResults","arpCaches"].includes(k)))
  throw Error("État de domaine non pris en charge par la réconciliation");
 next.revision=old.revision+1;
 return restoreEngine(nextScenario,next).exportState();
}
