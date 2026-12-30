/* A2.4.3 : sélection de l'autorité L3 par domaines L2 démontrés.
 * Les règles de routage restent dans les moteurs historiques.
 */
import {assemblyInterfaceIp,observePublicTransport} from "./assembly-internet-transport-v1.js";
import {publicIpv4} from "./internet-addressing-v1.js";
import {checkAssemblyConflicts,conflictFailure} from "./assembly-network-conflicts-v1.js?v=1.3.0";
import {observeWifiAttachment} from "./assembly-network-wifi-v1.js?v=1.3.0";
import {observeAssemblyLayer2,observeAssemblyEthernet,observeProvenEthernetIpv4} from "./assembly-network-ethernet-v1.js?v=1.3.0";
import {evaluateInterVlanLogicalEndpoints} from "./inter-vlan-routing-v01.js?v=1.3.0";
import {observeRouterPing,evaluateRouterLogicalEndpoints} from "./router-routing-v01.js?v=1.3.0";
const unknown=reason=>({status:"unavailable",success:false,reason});
const fail=reason=>({status:"ok",success:false,reason});
const eth=p=>["ethernet-rj45","ethernet-fibre"].includes(p.type);
// Réponse locale ICMP du WAN : aucun transit, aucune translation.
function observeRouterWanIcmp(registry,source,target){
 const router=registry.getAsset(target.assetId);
 const iface=router?.routerConfig?.interfaces?.[target.portId];
 if(!router?.networkCapabilities?.includes("ipv4-router")||iface?.role!=="wan")return null;
 const client=registry.getAsset(source.assetId);
 if(source.configurationDeferred||!["ethernet-rj45","ethernet-fibre"].includes(source.medium)||!["ethernet-rj45","ethernet-fibre"].includes(target.medium)||source.assetId===target.assetId)
  return unknown("Client Ethernet WAN explicite requis");
 if(client?.status!=="En service"||router.status!=="En service")return fail("Équipement hors service");
 if(iface.mode!=="static"||!iface.address)return unknown("Adresse WAN statique requise");
 const ip=registry.listAssetNetworkInterfaces(source.assetId).find(p=>p.id===source.portId)?.ipv4;
 if(!ip?.address)return fail("Adresse IPv4 non attribuée");
 const l2=observeAssemblyLayer2(registry,source.portId,target.portId);
 if(!l2.success||l2.storm)return l2;
 if(iface.respondToPing!==true)return fail("Réponse au ping WAN désactivée");
 if(checkAssemblyConflicts(registry,[source,target]))return conflictFailure();
 return observeProvenEthernetIpv4(source,target,[ip,iface],l2);
}
export function observeAssemblyIp(registry,source,target,{icmp=true}={}){
 if(!source||!target)return unknown("Interfaces clientes explicites requises");
 const wan=icmp?observeRouterWanIcmp(registry,source,target):null;
 if(wan?.success||source.assetId===target.assetId)return wan??fail("Interfaces d'un même hôte");
 const targetAddress=assemblyInterfaceIp(registry,target)?.address;
 const internetTarget=publicIpv4(targetAddress);
 if(source.medium==="cellular"||target.medium==="cellular")
  return observePublicTransport(registry,source,target,{icmp});
 const paths=[source,target].map(m=>m.medium==="wifi"?observeWifiAttachment(registry,m.assetId,m.portId):{status:"ok",success:true,endpoint:m.portId});
 const broken=paths.find(p=>!p.success);
 if(broken)return {status:broken.status,success:false,reason:broken.reason};
 if(paths.every(p=>p.association)&&paths[0].association.apId===paths[1].association.apId&&paths[0].association.ssidId===paths[1].association.ssidId&&paths[0].association.clientIsolation)
  return fail("Isolation des clients Wi-Fi");
 const endpoints=paths.map(p=>p.endpoint);
 const l2=observeAssemblyLayer2(registry,...endpoints);
 const local=observeAssemblyEthernet(registry,source,target,l2);
 if(l2.storm)return l2;
 if(!l2.success&&internetTarget)return observePublicTransport(registry,source,target,{icmp});
 if(wan)return wan;
 if(local.status!=="ok"||local.storm)return local;
 if(l2.success)return checkAssemblyConflicts(registry,[source,target])?conflictFailure():local;
 if(l2.status!=="ok"||l2.storm)return local;
 const assets=[source,target].map(m=>registry.getAsset(m.assetId));
 const ips=[source,target].map(m=>registry.listAssetNetworkInterfaces(m.assetId).find(p=>p.id===m.portId)?.ipv4);
 if(assets.some(a=>a?.status!=="En service")||ips.some(i=>!i?.address))return local;
 if(!source.portId||!target.portId)return local;
 const candidates=[];
 for(const a of registry.listAssets()){
  if(a.status!=="En service"||a.boxConfig)continue;
  if(a.networkCapabilities?.includes("inter-vlan-routing")&&a.routingConfig&&a.vlanConfig){
   const attached=endpoints.map(e=>a.vlanConfig.vlans.filter(v=>
    observeAssemblyLayer2(registry,e,{asset:a,vlanId:v.id}).success));
   if(attached[0].length&&attached[1].length){
    if(attached.some(x=>x.length!==1))return unknown("Plusieurs interfaces VLAN candidates");
    const nums=attached.map(x=>x[0].number);
    if(nums[0]!==nums[1])candidates.push({type:"svi",a,nums});
   }
  }
  if(a.networkCapabilities?.includes("ipv4-router")&&a.routerConfig){
   const attached=endpoints.map(e=>a.ports.filter(eth).filter(p=>
    observeAssemblyLayer2(registry,e,p.id).success));
   if(attached[0].length&&attached[1].length){
    if(attached.some(x=>x.length!==1))return unknown("Plusieurs interfaces routeur candidates");
    const ports=attached.map(x=>x[0]);if(ports[0].id!==ports[1].id)candidates.push({type:"router",a,ports});
   }
  }
 }
 if(candidates.length>1)return unknown("Plusieurs autorités de routage candidates");
 if(!candidates.length)return l2.hasBoundary?unknown("Trajet actif non encore raccordé"):local;
 const c=candidates[0];
 if(c.type==="svi"){
  const result=evaluateInterVlanLogicalEndpoints(c.a.routingConfig,c.nums,ips);
  const gateways=c.nums.map(n=>({assetId:c.a.id,portId:"svi:"+c.a.vlanConfig.vlans.find(v=>v.number===n).id}));
  return result.success&&checkAssemblyConflicts(registry,[source,target,...gateways])?conflictFailure():result;
 }
 const roles=c.ports.map(p=>c.a.routerConfig.interfaces[p.id]?.role);
 if(roles.includes("wan"))return unknown("Transport WAN, PAT et VPN réservés à A2.5");
 // L'adaptateur sélectionne exactement les ports prouvés et expose au moteur
 // historique une vue en lecture seule. Pas de modification du registre.
 if(source.assetId===target.assetId)return unknown("Routage entre interfaces d'un même hôte non pris en charge");
 const checked=result=>result.success&&checkAssemblyConflicts(registry,[source,target,...c.ports.map(p=>({assetId:c.a.id,portId:p.id}))])?conflictFailure():result;
 if(paths.some(p=>p.association))return checked(evaluateRouterLogicalEndpoints(c.ports.map((p,i)=>({port:p,interface:c.a.routerConfig.interfaces[p.id],client:ips[i],asset:assets[i],clientPort:{id:[source,target][i].portId},router:c.a}))));
 const selected=new Map([[source.assetId,source.portId],[target.assetId,target.portId]]);
 const view={getAsset(id){const a=registry.getAsset(id);return selected.has(id)?{...a,ports:a.ports.filter(p=>p.id===selected.get(id))}:a;},
  explorePhysicalPath(from,to){const i=[source,target].findIndex(m=>m.portId===from);
   return {connected:i>=0&&c.ports[i].id===to};}};
 return checked(observeRouterPing(view,c.a.id,source.assetId,target.assetId,{[source.assetId]:ips[0],[target.assetId]:ips[1]}));
}
