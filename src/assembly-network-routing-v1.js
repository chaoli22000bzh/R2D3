/* A2.4.3 : sélection de l'autorité L3 par domaines L2 démontrés.
 * Les règles de routage restent dans les moteurs historiques.
 */
import {observeAssemblyLayer2,observeAssemblyEthernet} from "./assembly-network-ethernet-v1.js?v=1.3.0";
import {evaluateInterVlanLogicalEndpoints} from "./inter-vlan-routing-v01.js?v=1.3.0";
import {observeRouterPing} from "./router-routing-v01.js?v=1.3.0";
const unknown=reason=>({status:"unavailable",success:false,reason});
const fail=reason=>({status:"ok",success:false,reason});
const eth=p=>p.type==="ethernet-rj45";
export function observeAssemblyIp(registry,source,target){
 const local=observeAssemblyEthernet(registry,source,target);
 if(!source||!target||local.status!=="ok"||local.storm)return local;
 const l2=observeAssemblyLayer2(registry,source.portId,target.portId);
 if(l2.success||l2.status!=="ok"||l2.storm)return local;
 const assets=[source,target].map(m=>registry.getAsset(m.assetId));
 const ips=[source,target].map(m=>registry.listAssetNetworkInterfaces(m.assetId).find(p=>p.id===m.portId)?.ipv4);
 if(assets.some(a=>a?.status!=="En service")||ips.some(i=>!i?.address))return local;
 if(!source.portId||!target.portId)return local;
 const candidates=[];
 for(const a of registry.listAssets()){
  if(a.status!=="En service"||a.boxConfig)continue;
  if(a.networkCapabilities?.includes("inter-vlan-routing")&&a.routingConfig&&a.vlanConfig){
   const attached=[source,target].map(m=>a.vlanConfig.vlans.filter(v=>
    observeAssemblyLayer2(registry,m.portId,{asset:a,vlanId:v.id}).success));
   if(attached[0].length&&attached[1].length){
    if(attached.some(x=>x.length!==1))return unknown("Plusieurs interfaces VLAN candidates");
    const nums=attached.map(x=>x[0].number);
    if(nums[0]!==nums[1])candidates.push({type:"svi",a,nums});
   }
  }
  if(a.networkCapabilities?.includes("ipv4-router")&&a.routerConfig){
   const attached=[source,target].map(m=>a.ports.filter(eth).filter(p=>
    observeAssemblyLayer2(registry,m.portId,p.id).success));
   if(attached[0].length&&attached[1].length){
    if(attached.some(x=>x.length!==1))return unknown("Plusieurs interfaces routeur candidates");
    const ports=attached.map(x=>x[0]);if(ports[0].id!==ports[1].id)candidates.push({type:"router",a,ports});
   }
  }
 }
 if(candidates.length>1)return unknown("Plusieurs autorités de routage candidates");
 if(!candidates.length)return l2.hasBoundary?unknown("Trajet actif non encore raccordé"):local;
 const c=candidates[0];
 if(c.type==="svi")return evaluateInterVlanLogicalEndpoints(c.a.routingConfig,c.nums,ips);
 const roles=c.ports.map(p=>c.a.routerConfig.interfaces[p.id]?.role);
 if(roles.includes("wan"))return unknown("Transport WAN, PAT et VPN réservés à A2.5");
 // L'adaptateur sélectionne exactement les ports prouvés et expose au moteur
 // historique une vue en lecture seule. Pas de modification du registre.
 if(source.assetId===target.assetId)return unknown("Routage entre interfaces d'un même hôte non pris en charge");
 const selected=new Map([[source.assetId,source.portId],[target.assetId,target.portId]]);
 const view={getAsset(id){const a=registry.getAsset(id);return selected.has(id)?{...a,ports:a.ports.filter(p=>p.id===selected.get(id))}:a;},
  explorePhysicalPath(from,to){const i=[source,target].findIndex(m=>m.portId===from);
   return {connected:i>=0&&c.ports[i].id===to};}};
 return observeRouterPing(view,c.a.id,source.assetId,target.assetId,{[source.assetId]:ips[0],[target.assetId]:ips[1]});
}
