import {createR2D3IdentityHost,createR2D3IdentityIntegration} from "./identity-access-host.js";
const kinds=new Set(["computer","server","mfc"]);
/* Une vue vivante du parc ; aucune copie du moteur réseau ou annuaire. */
function hostOptions({assembly,machines}){
 if(!assembly?.query||!Array.isArray(machines))throw Error("Parc et correspondances Identity Access requis");
 const assetRegistry={getAsset:id=>assembly.query({type:"asset.list"}).assets.find(a=>a.id===id)};
 const mapping=()=>assembly.query({type:"network.projection"}).mapping;
 const entries=new Map();
 for(const m of machines){
  if(!m||typeof m.assetId!=="string"||typeof m.portId!=="string"||!kinds.has(m.kind)||entries.has(m.assetId))throw Error("Correspondance Identity Access invalide");
  const asset=assetRegistry.getAsset(m.assetId);
  const p=mapping().find(p=>p.assetId===m.assetId&&p.portId===m.portId&&!p.configurationDeferred&&["ethernet-rj45","ethernet-fibre","wifi","cellular"].includes(p.medium));
  if(!asset||!p)throw Error("Interface Identity Access non projetée");
  entries.set(m.assetId,{...m,objectId:p.objectId});
 }
 const byObject=new Map([...entries.values()].map(m=>[m.objectId,m]));
 if(byObject.size!==entries.size)throw Error("Correspondance réseau non injective");
 const current=m=>m&&mapping().some(p=>p.objectId===m.objectId&&p.assetId===m.assetId&&p.portId===m.portId&&!p.configurationDeferred&&["ethernet-rj45","ethernet-fibre","wifi","cellular"].includes(p.medium));
 const networkEngine={
  getSnapshot(){
   const state=assembly.query({type:"network.snapshot"}).state;
   return {simulationClock:state.simulationClock,objectsById:Object.fromEntries([...byObject].filter(([,m])=>current(m)&&state.objectsById[m.objectId]?.assetId===m.assetId).map(([id])=>[id,state.objectsById[id]]))};
  },
  query(q){
   const target=byObject.get(q.targetId),source=byObject.get(q.sourceId);
   if(!current(target)||!["ad-ds","smb"].includes(q.service))return {status:"unknown"};
   if(q.type==="network.applicationService")return assembly.query({type:q.type,targetId:target.assetId,portId:target.portId,service:q.service});
   if(q.type==="network.applicationReachability"&&current(source))return assembly.query({type:q.type,sourceId:source.assetId,sourcePortId:source.portId,targetId:target.assetId,targetPortId:target.portId,service:q.service});
   return {status:"unknown"};
  }
 };
 return {assetRegistry,networkEngine,assetToNetworkId:Object.fromEntries([...entries].map(([id,m])=>[id,m.objectId])),assetKinds:Object.fromEntries([...entries].map(([id,m])=>[id,m.kind]))};
}
export function createAssemblyIdentityHost(options){return createR2D3IdentityHost(hostOptions(options));}
export function createAssemblyIdentityIntegration({assembly,machines,identityModule,scenario,savedState}){
 return createR2D3IdentityIntegration({identityModule,scenario,savedState,...hostOptions({assembly,machines})});
}
