/* A2.4.6a : collisions IPv4 effectives, sans mutation ni alerte globale.
 * Les interfaces d'un même actif restent indépendantes.
 */
import {observeAssemblyLayer2} from "./assembly-network-ethernet-v1.js?v=1.3.0";
import {observeWifiAttachment} from "./assembly-network-wifi-v1.js?v=1.3.0";
const valid=address=>typeof address==="string"&&address!==""&&!address.startsWith("169.254.");
const key=(assetId,portId)=>assetId+"/"+portId;
function entries(registry){
 const out=[];
 for(const a of registry.listAssets()){
  if(a.status!=="En service"||a.boxConfig)continue;
  const caps=a.networkCapabilities??[];
  const infrastructure=caps.some(c=>/switch|router|routeur|routing|vlan|access-point|wifi-ap|box|stp/i.test(c));
  if(!infrastructure)for(const p of registry.listAssetNetworkInterfaces(a.id)){
   if(!valid(p.ipv4?.address))continue;
   const path=p.type==="wifi"?observeWifiAttachment(registry,a.id,p.id):{success:true,endpoint:p.id};
   if(path.success)out.push({assetId:a.id,portId:p.id,address:p.ipv4.address,endpoint:path.endpoint,association:path.association});
  }
  if(caps.includes("ipv4-router"))for(const p of a.ports.filter(p=>p.type==="ethernet-rj45")){
   const i=a.routerConfig?.interfaces?.[p.id];
   if(i?.mode==="static"&&valid(i.address))out.push({assetId:a.id,portId:p.id,address:i.address,endpoint:p.id});
  }
  if(caps.includes("inter-vlan-routing"))for(const v of a.vlanConfig?.vlans??[]){
   const i=a.routingConfig?.interfaces?.[String(v.number)];
   if(i?.enabled&&valid(i.address))out.push({assetId:a.id,portId:"svi:"+v.id,address:i.address,endpoint:{asset:a,vlanId:v.id}});
  }
 }
 return out;
}
export function observeAssemblyConflicts(registry){
 const groups=new Map(),conflicts=[];
 for(const e of entries(registry)){
  if(!groups.has(e.address))groups.set(e.address,[]);
  groups.get(e.address).push(e);
 }
 for(const [address,list] of groups)for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
  const a=list[i],b=list[j];
  if(a.association&&b.association&&a.association.apId===b.association.apId&&a.association.ssidId===b.association.ssidId&&a.association.clientIsolation)continue;
  const proof=observeAssemblyLayer2(registry,a.endpoint,b.endpoint);
  if(proof.status==="ok"&&proof.success)conflicts.push({address,interfaces:[a,b].map(e=>({assetId:e.assetId,portId:e.portId}))});
 }
 return conflicts;
}
export function checkAssemblyConflicts(registry,interfaces){
 const selected=new Set(interfaces.map(e=>key(e.assetId,e.portId)));
 return observeAssemblyConflicts(registry).some(c=>c.interfaces.some(e=>selected.has(key(e.assetId,e.portId))));
}
export const conflictFailure=()=>({status:"ok",success:false,conflict:true,reason:"Conflit d'adresse IPv4 détecté, communication non fiable dans cette simulation"});
