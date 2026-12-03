/* A2.3.1 : observation des chemins DHCP directs déjà modélisés.
 * Aucun calcul de bail, aucun pont entre interfaces, aucune APIPA fictive.
 */
import {restoreEngine} from "./r2d3-core.js";
import {interfaceObjectId} from "./assembly-network-projection-v1.js";
export function observeDirectDhcp(registry,assetId,portId){
 const client=registry.getAsset(assetId);
 const port=registry.listAssetNetworkInterfaces(assetId).find(p=>p.id===portId);
 const unknown=(reason)=>({status:"unavailable",reason});
 if(!client||!port)return unknown("interface_missing");
 if(client.status!=="En service")return unknown("client_offline");
 if(port.ipv4?.mode!=="dhcp")return unknown("not_dhcp_client");
 if(port.type!=="ethernet-rj45")return unknown("radio_not_evaluated");
 const candidates=[];
 for(const a of registry.listAssets()){
  if(a.id===assetId)continue;
  for(const p of a.ports.filter(p=>p.type==="ethernet-rj45")){
   if(!registry.explorePhysicalPath(portId,p.id).connected)continue;
   candidates.push({asset:a,port:p});
  }
 }
 if(candidates.length===0)return {status:"ok",kind:"no_direct_peer"};
 if(candidates.length!==1)return unknown("ambiguous_path");
 const {asset:a,port:p}=candidates[0];
 if(!a.networkCapabilities?.includes("ipv4-router")||!a.dhcpServerConfig)
  return unknown("peer_not_evaluated");
 const iface=a.routerConfig?.interfaces?.[p.id];
 if(!iface||!["lan","dmz"].includes(iface.role)||iface.mode!=="static")
  return unknown("router_interface_not_evaluated");
 const pools=a.dhcpServerConfig.pools.filter(x=>x.portId===p.id);
 if(a.ipHelperConfig?.helpers?.["interface:"+p.id]?.enabled)
  return unknown("relay_not_evaluated");
 if(pools.length!==1)return unknown("pool_not_evaluated");
 const pool=pools[0];
 if(pool.gateway!==iface.address||pool.prefix!==iface.prefix)
  return unknown("pool_interface_mismatch");
 return {status:"ok",kind:"direct_router",serverId:interfaceObjectId(a.id,p.id),poolId:pool.id,
  enabled:a.status==="En service"&&a.dhcpServerConfig.enabled};
}

/* Transaction candidate : aucune mutation du registre ni de l'état fourni.
 * Seuls les chemins démontrés sont soumis au Core.
 */
export function requestDirectDhcpCandidate({registry,projection,state,assetId,portId,commandId}){
 const observation=observeDirectDhcp(registry,assetId,portId);
 if(observation.status!=="ok"||!["direct_router","no_direct_peer"].includes(observation.kind))
  return {success:false,code:"dhcp_path_not_evaluated",observation};
 const engine=restoreEngine(projection.scenario,state);
 const targetId=interfaceObjectId(assetId,portId);
 const response=engine.dispatch({commandVersion:1,id:commandId,type:"dhcp.request",targetId,
  params:observation.kind==="direct_router"?{serverId:observation.serverId,poolId:observation.poolId}:{}});
 if(response.status!=="applied")return {success:false,code:response.code||"core_rejected"};
 const next=engine.exportState(),client=next.objectsById[targetId],ip=client.config.ipv4;
 const dhcpStatus=next.runtime[targetId]?.dhcpStatus;
 if(!["lease","lease-retained","apipa"].includes(dhcpStatus))return {success:false,code:"dhcp_outcome_deferred"};
 return {success:true,state:next,dhcpStatus,configuration:{mode:"dhcp",status:observation.kind==="no_direct_peer"?"disconnected":"connected",address:ip.address,prefix:ip.prefix,
  gateway:client.config.networkOptions.gateway,dns:client.config.networkOptions.dns},lease:ip.lease};
}
