import {observeVpnTopology,vpnLanAnchors,vpnDestinationDeclared,observeVpnRoute,selectVpnPath} from "./assembly-network-vpn-routes-v1.js";
import {vpnSelector,vpnSelectorIncludes,vpnSelectorKey} from "./vpn-site-config-v1.js";
/* A2.3.1 : observation des chemins DHCP directs déjà modélisés.
 * Aucun calcul de bail, aucun pont entre interfaces, aucune APIPA fictive.
 */
import {observePublicTransport} from "./assembly-internet-transport-v1.js";
import {observeWifiAttachment} from "./assembly-network-wifi-v1.js?v=1.3.0";
import {observeAssemblyLayer2,createAssemblyLayer2Observer,hasCompatibleEthernetPath} from "./assembly-network-ethernet-v1.js?v=1.3.0";
import {restoreEngine} from "./r2d3-core.js?v=1.3.0";
import {validateRouterRelayInterfaces} from "./router-dhcp-service-v1.js?v=1.3.0";
import {observeSiteVpnRelay} from "./router-vpn-site-v01.js";
import {checkAssemblyConflicts} from "./assembly-network-conflicts-v1.js?v=1.3.0";
import {interfaceObjectId} from "./assembly-network-projection-v1.js?v=1.3.0";
const subnet=(address,prefix)=>{
 if(typeof address!=="string"||!Number.isInteger(prefix)||prefix<1||prefix>30)return null;
 const n=address.split(".").reduce((v,x)=>(v*256+Number(x))>>>0,0);
 return (n&((0xffffffff<<(32-prefix))>>>0))>>>0;
};
const noResponse=reason=>({status:"ok",kind:"relay_no_response",reason});
const unknownRelay=reason=>({status:"unavailable",reason});
// Uniquement le LAN du VPN site à site existant. Pas de route de secours
// pour une interface locale déjà candidate, ni de diffusion DHCP sur le WAN.
function observeVpnRelay(registry,authority,clientPortId,server,serverPort,serverDomain){
 if(serverPort.integrated||registry.listAssets().some(a=>Array.isArray(a.routerConfig?.siteVpns))){
  const topology=observeVpnTopology(registry),iface=authority.routerConfig?.interfaces?.[clientPortId];
  const source={routerId:authority.id,address:iface?.address,network:vpnSelector(iface?.address,iface?.prefix),kind:"lan",
   conflict:checkAssemblyConflicts(registry,[{assetId:authority.id,portId:clientPortId}])};
  if(vpnDestinationDeclared(topology,source,serverPort.ipv4.address)){
   const targets=relayServiceAnchors(registry,topology,server,serverPort);
   if(targets.length!==1||!source.network||authority.status!=="En service"||iface.role!=="lan"||iface.mode!=="static"||
      targets[0].routerId===authority.id)return noResponse("relay_path_down");
   const result=observeVpnRoute(registry,topology,source,targets[0]);
   return result.success?{status:"ok",enabled:true}:noResponse(result.code);
  }
  if(serverPort.integrated||Array.isArray(authority.routerConfig?.siteVpns))return noResponse("relay_path_down");
 }
 const local=authority.routerConfig?.siteVpn;
 if(!local||!local.enabled||clientPortId!==local.lanPortId)return noResponse("relay_path_down");
 if(subnet(serverPort.ipv4.address,local.remotePrefix)!==subnet(local.remoteNetwork,local.remotePrefix))return noResponse("relay_path_down");
 const peers=registry.listAssets().filter(a=>a.id!==authority.id&&a.routerConfig?.siteVpn&&
  a.routerConfig.interfaces?.[a.routerConfig.siteVpn.wanPortId]?.address===local.peerAddress);
 if(peers.length>1)return unknownRelay("relay_vpn_peer_not_determined");
 if(peers.length!==1)return noResponse("relay_path_down");
 const peer=peers[0],remote=peer.routerConfig.siteVpn;
 if(!serverDomain.sourcePorts.includes(remote.lanPortId))return noResponse("relay_path_down");
 const endpoints=[{assetId:server.id,portId:serverPort.id},
  ...[ [authority,local],[peer,remote] ].flatMap(([a,c])=>[c.wanPortId,c.lanPortId].map(portId=>({assetId:a.id,portId})))];
 if(checkAssemblyConflicts(registry,endpoints))return noResponse("ip_conflict");
 const view={getAsset:id=>registry.getAsset(id),observeSiteVpnWan:(a,b)=>observePublicTransport(registry,a,b),explorePhysicalPath:(from,to)=>({connected:observeAssemblyLayer2(registry,from,to).success})};
 const result=observeSiteVpnRelay(view,authority.id,peer.id,clientPortId,server.id,serverPort.id,serverPort.ipv4);
 return result.success?{status:"ok",enabled:true}:noResponse(result.code);
}
// Une destination de service intégrée est une véritable interface L3, pas un hôte fictif.
function infrastructureServiceEndpoints(asset,address){
 if(asset.routerConfig)return Object.entries(asset.routerConfig.interfaces).filter(([,i])=>
  ["lan","dmz"].includes(i.role)&&i.mode==="static"&&i.address===address)
  .map(([id,ipv4])=>({id,ipv4,endpoint:id,integrated:"router"}));
 if(asset.routingConfig?.routingEnabled)return (asset.vlanConfig?.vlans??[]).flatMap(v=>{
  const ipv4=asset.routingConfig.interfaces[v.number];
  return ipv4?.enabled&&ipv4.address===address?[{id:"svi:"+v.id,ipv4,endpoint:{asset,vlanId:v.id},vlan:v.number,integrated:"switch"}]:[];
 });
 return [];
}
function relayServiceAnchors(registry,topology,asset,port){
 if(!port.integrated)return vpnLanAnchors(registry,topology,{assetId:asset.id,portId:port.id,layer2:port.id,ip:port.ipv4});
 if(port.integrated==="router"){
  const iface=asset.routerConfig.interfaces[port.id];
  if(iface.role!=="lan"||!topology.entries.some(e=>e.router.id===asset.id&&e.tunnel.lanPortIds.includes(port.id)))return [];
  return [{routerId:asset.id,portId:port.id,address:iface.address,network:vpnSelector(iface.address,iface.prefix),kind:"lan",
   conflict:checkAssemblyConflicts(registry,[{assetId:asset.id,portId:port.id}])}];
 }
 // Le switch ne possède pas de terminaison VPN : son uplink et les routes
 // de la terminaison doivent réellement être configurés.
 const uplink=asset.routingConfig.vpnUplink,transit=asset.vlanConfig.vlans.find(v=>v.number===uplink?.vlan);
 const ip=transit&&asset.routingConfig.interfaces[transit.number];
 if(!ip?.enabled||!uplink.nextHop||!Array.isArray(uplink.networks))return [];
 const anchors=[];
 for(const router of topology.routers){
  for(const [id,i] of Object.entries(router.routerConfig.interfaces)){
   if(i.role!=="lan"||i.mode!=="static"||i.address!==uplink.nextHop||i.prefix!==ip.prefix||
      subnet(i.address,i.prefix)!==subnet(ip.address,ip.prefix)||
      !topology.entries.some(e=>e.router.id===router.id&&e.tunnel.lanPortIds.includes(id))||
      !observeAssemblyLayer2(registry,{asset,vlanId:transit.id},id).success)continue;
   const network=vpnSelector(port.ipv4.address,port.ipv4.prefix);
   const route=router.routerConfig.vpnLanRoutes?.[id];
   if(port.vlan!==transit.number&&(route?.nextHop!==ip.address||!Array.isArray(route.networks)||!route.networks.some(n=>n&&vpnSelectorKey(n)===vpnSelectorKey(network))))continue;
   anchors.push({routerId:router.id,portId:id,address:port.ipv4.address,network,kind:"lan",uplink,
    conflict:checkAssemblyConflicts(registry,[{assetId:asset.id,portId:port.id},{assetId:asset.id,portId:"svi:"+transit.id},{assetId:router.id,portId:id}])});
  }
 }
 return anchors;
}
function relayLocalReturn(asset,port,relayAddress,nextHop){
 if(!port.integrated)return true; // comportement historique du serveur autonome
 if(subnet(relayAddress,port.ipv4.prefix)===subnet(port.ipv4.address,port.ipv4.prefix))return true;
 if(port.integrated==="router"){
  const route=asset.routerConfig.vpnLanRoutes?.[port.id];
  return route?.nextHop===nextHop&&Array.isArray(route.networks)&&route.networks.some(n=>n&&vpnSelectorIncludes(n,relayAddress))&&subnet(route.nextHop,port.ipv4.prefix)===subnet(port.ipv4.address,port.ipv4.prefix);
 }
 const uplink=asset.routingConfig.vpnUplink;
 return uplink?.vlan===port.vlan&&uplink.nextHop===nextHop&&Array.isArray(uplink.networks)&&uplink.networks.some(n=>n&&vpnSelectorIncludes(n,relayAddress))&&subnet(uplink.nextHop,port.ipv4.prefix)===subnet(port.ipv4.address,port.ipv4.prefix);
}
function observeSwitchVpnRelay(registry,authority,vlanNumber,iface,asset,port){
 const vlan=authority.vlanConfig.vlans.find(v=>v.number===vlanNumber);
 if(!vlan)return noResponse("relay_vlan_not_determined");
 const topology=observeVpnTopology(registry);
 const sources=relayServiceAnchors(registry,topology,authority,{id:"svi:"+vlan.id,ipv4:iface,vlan:vlanNumber,integrated:"switch"});
 const targets=relayServiceAnchors(registry,topology,asset,port);
 if(sources.length!==1||targets.length!==1||sources[0].routerId===targets[0].routerId||
    !vpnDestinationDeclared(topology,sources[0],port.ipv4.address))return noResponse("relay_path_down");
 const proof=observeVpnRoute(registry,topology,sources[0],targets[0]);
 return proof.success?{status:"ok",enabled:true}:noResponse(proof.code);
}
function observeRelay(registry,assetId,portId,authority,clientInterface,iface,helper){
 const servers=[];
 for(const a of registry.listAssets()){
  if(a.id===assetId||a.id===authority.id||!a.dhcpServerConfig)continue;
  if(a.routerConfig||a.routingConfig){
   for(const port of infrastructureServiceEndpoints(a,helper.serverAddress))servers.push({asset:a,port});
   continue;
  }
  if(a.networkCapabilities.some(c=>["ethernet-switching","wifi-ap","box-internet"].includes(c)))continue;
  for(const p of registry.listAssetNetworkInterfaces(a.id)){
   if(["ethernet-rj45","ethernet-fibre"].includes(p.type)&&p.ipv4?.mode==="static"&&p.ipv4.address===helper.serverAddress)
    servers.push({asset:a,port:p});
  }
 }
 let selected=servers;
 // Choose the declared destination before checking availability, never
 // the first answering server among otherwise homonymous networks.
 if(servers.length>1&&typeof clientInterface!=="number"&&iface&&Array.isArray(authority.routerConfig?.siteVpns)){
  const topology=observeVpnTopology(registry);
  if(vpnDestinationDeclared(topology,{routerId:authority.id},helper.serverAddress)){
   selected=servers.filter(({asset,port})=>relayServiceAnchors(registry,topology,asset,port).some(target=>target.routerId!==authority.id&&selectVpnPath(topology.declaredEdges,authority.id,target.routerId,iface.address,port.ipv4.address).success));
  }else{
   selected=servers.filter(({port})=>{
    const domain=observeAssemblyLayer2(registry,port.endpoint??port.id,port.endpoint??port.id);
    return authority.ports.some(p=>domain.sourcePorts.includes(p.id)&&
     ["lan","dmz"].includes(authority.routerConfig.interfaces[p.id]?.role)&&
     subnet(helper.serverAddress,authority.routerConfig.interfaces[p.id].prefix)===subnet(authority.routerConfig.interfaces[p.id].address,authority.routerConfig.interfaces[p.id].prefix));
   });
  }
 }
 if(selected.length!==1)return unknownRelay("relay_server_not_determined");
 const {asset,port}=selected[0];
 if(asset.status!=="En service")return noResponse("offline");
 const isVlan=typeof clientInterface==="number";
 let viaVpn=false;
 if(!iface||subnet(iface.address,iface.prefix)===null)return unknownRelay("relay_client_interface_invalid");
 if(isVlan){
  if(!authority.routingConfig?.routingEnabled||!iface.enabled)return noResponse("routing_or_svi_disabled");
  const serverDomain=observeAssemblyLayer2(registry,port.endpoint??port.id,port.endpoint??port.id);
  if(serverDomain.storm)return noResponse("broadcast_storm");
  if(serverDomain.status!=="ok")return unknownRelay("relay_server_domain_not_evaluated");
  const vlans=authority.vlanConfig.vlans.filter(v=>serverDomain.sourceVlans.some(x=>x.assetId===authority.id&&x.vlanId===v.id));
  if(!vlans.length){
   const result=observeSwitchVpnRelay(registry,authority,clientInterface,iface,asset,port);
   if(!result.enabled)return result;
   viaVpn=true;
  }else{
  if(vlans.length!==1||vlans[0].number===clientInterface)return unknownRelay("relay_vlan_not_determined");
  const svi=authority.routingConfig.interfaces[String(vlans[0].number)];
  if(!svi?.enabled)return noResponse("server_svi_disabled");
  if(!relayLocalReturn(asset,port,iface.address,svi.address))return noResponse("relay_return_down");
  if(subnet(svi.address,svi.prefix)===null||subnet(helper.serverAddress,svi.prefix)!==subnet(svi.address,svi.prefix))
   return noResponse("server_network");
  // L'exception DHCP ne rend jamais le trafic IP ordinaire autorisé.
  }
 }else{
  // Le domaine client est déjà prouvé par observeDirectDhcp, y compris
  // pour un SSID associé. Le domaine serveur doit atteindre le même routeur.
  const domain=observeAssemblyLayer2(registry,port.endpoint??port.id,port.endpoint??port.id);
  if(domain.storm)return noResponse("broadcast_storm");
  if(domain.status!=="ok")return unknownRelay("relay_server_domain_not_evaluated");
  const ports=authority.ports.filter(p=>["ethernet-rj45","ethernet-fibre"].includes(p.type)&&domain.sourcePorts.includes(p.id));
  const protectedVpn=Array.isArray(authority.routerConfig?.siteVpns)&&vpnDestinationDeclared(observeVpnTopology(registry),{routerId:authority.id},helper.serverAddress);
  if(!ports.length||protectedVpn){
   // Une destination appartenant à un LAN local ne doit jamais basculer
   // artificiellement vers le VPN après une coupure de câble.
   const localDestination=Object.values(authority.routerConfig.interfaces).some(i=>["lan","dmz"].includes(i.role)&&i.mode==="static"&&subnet(i.address,i.prefix)!==null&&subnet(helper.serverAddress,i.prefix)===subnet(i.address,i.prefix));
   if(localDestination&&!protectedVpn)return noResponse("relay_path_down");
   const path=observeVpnRelay(registry,authority,clientInterface.id,asset,port,domain);
   if(!path.enabled)return path;
   viaVpn=true;
  }else{
   if(ports.length!==1)return unknownRelay("relay_router_port_not_determined");
   const path=validateRouterRelayInterfaces(registry,authority.id,clientInterface.id,ports[0].id,helper.serverAddress);
   if(!path.success)return unknownRelay(path.code);
   if(!relayLocalReturn(asset,port,iface.address,authority.routerConfig.interfaces[ports[0].id].address))return noResponse("relay_return_down");
  }
 }
 if(port.integrated&&checkAssemblyConflicts(registry,[{assetId:asset.id,portId:port.id}]))return noResponse("ip_conflict");
 const source=subnet(iface.address,iface.prefix);
 const pools=asset.dhcpServerConfig.pools.filter(p=>(!port.integrated||p.scope==="remote")&&p.prefix===iface.prefix&&
  subnet(p.start,p.prefix)===source&&subnet(p.end,p.prefix)===source);
 if(!asset.dhcpServerConfig.enabled||pools.length===0)
  return noResponse(asset.dhcpServerConfig.enabled?"missing_pool":"service_disabled");
 if(pools.length!==1)return unknownRelay("relay_pool_not_determined");
 return {status:"ok",kind:viaVpn?"relay_vpn":isVlan?"relay_vlan":"relay_router",serverId:asset.id+"/dhcp-service",poolId:pools[0].id,enabled:true};
}
function observePeer(registry,assetId,portId,a,p){
 const unknown=reason=>({status:"unavailable",reason});
 const infrastructure=!!a.boxConfig||a.networkCapabilities.some(c=>/switch|router|routeur|routing|vlan|access-point|wifi-ap|box|stp/i.test(c));
 if(!infrastructure&&a.dhcpServerConfig){
  if(a.status!=="En service"||!a.dhcpServerConfig.enabled)
   return {status:"ok",kind:"relay_no_response",reason:a.status!=="En service"?"offline":"service_disabled"};
  const iface=registry.listAssetNetworkInterfaces(a.id).find(x=>x.id===p.id)?.ipv4;
  if(iface?.mode!=="static")return unknown("standalone_interface_not_evaluated");
  const source=subnet(iface.address,iface.prefix);
  if(source===null)return unknown("standalone_interface_not_evaluated");
  const pools=a.dhcpServerConfig.pools.filter(x=>x.prefix===iface.prefix&&
   subnet(x.start,x.prefix)===source&&subnet(x.end,x.prefix)===source);
  if(!pools.length)return {status:"ok",kind:"relay_no_response",reason:"missing_pool"};
  if(pools.length!==1)return unknown("standalone_pool_not_determined");
  return {status:"ok",kind:"direct_standalone",serverId:a.id+"/dhcp-service",poolId:pools[0].id,enabled:true};
 }
 if(!a.networkCapabilities?.includes("ipv4-router")||!a.dhcpServerConfig)
  return unknown("peer_not_evaluated");
 const iface=a.routerConfig?.interfaces?.[p.id];
 if(!iface||!["lan","dmz"].includes(iface.role)||iface.mode!=="static")
  return unknown("router_interface_not_evaluated");
 const pools=a.dhcpServerConfig.pools.filter(x=>x.portId===p.id);
 const helper=a.ipHelperConfig?.helpers?.["interface:"+p.id];
 if(helper?.enabled){
  if(pools.length&&a.dhcpServerConfig.enabled)return unknown("local_and_relay_candidates");
  return observeRelay(registry,assetId,portId,a,p,iface,helper);
 }
 if(helper?.enabled===false&&pools.length===0)
  return {status:"ok",kind:"relay_no_response",reason:"helper_disabled"};
 if(pools.length===0)return {status:"ok",kind:"relay_no_response",reason:"missing_pool"};
 if(!a.dhcpServerConfig.enabled&&pools.length!==1)return noResponse("service_disabled");
 if(pools.length!==1)return unknown("pool_not_evaluated");
 const pool=pools[0];
 if((pool.gateway!=null&&pool.gateway!==iface.address)||pool.prefix!==iface.prefix||subnet(pool.start,pool.prefix)!==subnet(iface.address,iface.prefix))
  return unknown("pool_interface_mismatch");
 return {status:"ok",kind:"direct_router",serverId:interfaceObjectId(a.id,p.id),poolId:pool.id,
  enabled:a.status==="En service"&&a.dhcpServerConfig.enabled};
}

// A2.4.4b : une diffusion DHCP reste dans le domaine L2 démontré.
// Aucun choix de serveur selon l'ordre d'inventaire ; les relais directs
// et les relais commutés partagent la preuve de domaine Ethernet.
export function observeDirectDhcp(registry,assetId,portId){
 const client=registry.getAsset(assetId);
 const management=portId==="management";
 const port=management&&client?.managementConfig&&!client.boxConfig&&(client.vlanConfig||client.networkCapabilities.includes("wifi-ap"))?{id:portId,type:"management",ipv4:client.managementConfig}:registry.listAssetNetworkInterfaces(assetId).find(p=>p.id===portId);
 const unknown=(reason)=>({status:"unavailable",reason});
 if(!client||!port)return unknown("interface_missing");
 if(client.status!=="En service")return unknown("client_offline");
 if(port.ipv4?.mode!=="dhcp")return unknown("not_dhcp_client");
 if(client.boxConfig?.wanDomain&&portId===client.boxConfig.ports.wanPortId)
  return {status:"ok",kind:"internet_wan",serverId:client.id+"/internet-dhcp",poolId:"internet-wan",enabled:true};
 if(port.type==="cellular"){
  const cell=client.cellularConfig?.[portId];
  return cell?.active&&cell.sim?{status:"ok",kind:"internet_wan",serverId:portId+"/internet-dhcp",poolId:"internet-wan",enabled:true}:
   {status:"ok",kind:"no_direct_peer"};
 }
 let endpoint=portId;
 if(management){
  if(client.vlanConfig){
   const vlan=client.vlanConfig.vlans.find(v=>v.number===1);
   if(!vlan)return unknown("management_vlan_missing");
   endpoint={asset:client,vlanId:vlan.id};
  }else if(client.wifiConfig&&client.ports.filter(p=>["ethernet-rj45","ethernet-fibre"].includes(p.type)).length===1)endpoint={asset:client,vlanId:"management"};
  else return unknown("management_endpoint_not_evaluated");
 }else if(port.type==="wifi"){
  if(!port.clientWifi)return unknown("radio_not_evaluated");
  const path=observeWifiAttachment(registry,assetId,portId);
  if(!path.success)return path.status==="ok"?{status:"ok",kind:"no_direct_peer",reason:path.code}:unknown(path.code);
  endpoint=path.endpoint;
 }else if(!["ethernet-rj45","ethernet-fibre"].includes(port.type))return unknown("radio_not_evaluated");
 const domain=observeAssemblyLayer2(registry,endpoint,endpoint);
 if(domain.storm)return {status:"ok",kind:"relay_no_response",reason:"broadcast_storm"};
 if(domain.status!=="ok")return unknown("ethernet_domain_not_evaluated");
 const candidates=[],pending=[];
 const explicit=registry.usesExplicitInternet();
 const staticBridge=explicit&&registry.listAssets().some(a=>a.boxConfig?.mode==="bridge"&&
  a.boxConfig.wan.mode==="static"&&domain.sourcePorts.includes(a.boxConfig.ports.lanPortIds[0]));
 for(const point of registry.getInternet().ports){
  if(!staticBridge&&domain.sourcePorts.includes(point.id))candidates.push({status:"ok",kind:"internet_wan",
   serverId:point.id+"/internet-dhcp",poolId:"internet-wan",enabled:true});
 }
 for(const a of registry.listAssets()){
  if((a.id===assetId&&!management)||a.status!=="En service")continue;
  const caps=a.networkCapabilities??[];
  if(a.boxConfig){
   const c=a.boxConfig;
   if((domain.sourceBoxes??[]).includes(a.id)&&c.mode==="router"){
    // Les baux des anciennes sessions autonomes ne doivent pas être réalloués.
    if(c.dhcpState?.clients?.length){pending.push("legacy_box_leases_not_migrated");continue;}
    if(c.lan.dhcpEnabled&&c.lan.pools.length===1)candidates.push({status:"ok",kind:"box_lan",serverId:a.id+"/box-lan-dhcp",poolId:c.lan.pools[0].id,enabled:true});
    else if(c.lan.dhcpEnabled&&c.lan.pools.length>1)pending.push("box_pool_not_determined");
   }else if(!explicit&&c.mode==="bridge"&&domain.sourcePorts.includes(c.ports.lanPortIds[0])){
    // Périmètre historique : un client filaire directement raccordé à LAN1.
    if(!["ethernet-rj45","ethernet-fibre"].includes(port.type)){pending.push("bridge_client_not_determined");continue;}
    if(c.wan.mode==="dhcp"&&(c.wanDomain||registry.getBoxWanEffective(a.id)?.address))candidates.push({status:"ok",kind:"box_bridge_wan",serverId:a.id+"/internet-dhcp",poolId:"internet-wan",enabled:true});
    else candidates.push(noResponse("bridge_static_wan"));
   }
   continue;
  }
  const attachedVlans=(domain.sourceVlans??[]).filter(v=>v.assetId===a.id);
  if(attachedVlans.length&&caps.includes("inter-vlan-routing")){
   for(const v of attachedVlans){
    const number=a.vlanConfig.vlans.find(x=>x.id===v.vlanId)?.number;
    const helper=a.ipHelperConfig?.helpers?.["vlan:"+number];
    if(helper?.enabled){
     if(a.dhcpServerConfig?.enabled&&a.dhcpServerConfig.pools.some(p=>p.vlanNumber===number)){pending.push("local_and_relay_candidates");continue;}
     candidates.push(observeRelay(registry,assetId,portId,a,number,a.routingConfig?.interfaces?.[String(number)],helper));continue;
    }
    if(!a.dhcpServerConfig?.enabled)continue;
    const pools=a.dhcpServerConfig.pools.filter(p=>p.vlanNumber===number);
    if(!pools.length)continue;
    if(pools.length!==1){pending.push("switch_pool_not_determined");continue;}
    const pool=pools[0],svi=a.routingConfig?.interfaces?.[String(number)];
    if(!svi?.enabled||pool.prefix!==svi.prefix||(pool.gateway!=null&&pool.gateway!==svi.address)||
       subnet(pool.start,pool.prefix)!==subnet(svi.address,svi.prefix)||
       subnet(pool.end,pool.prefix)!==subnet(svi.address,svi.prefix)){
     pending.push("switch_pool_interface_mismatch");continue;
    }
    candidates.push({status:"ok",kind:"switch_l3",serverId:a.id+"/dhcp-service",poolId:pool.id,enabled:true});
   }
  }
  for(const p of a.ports.filter(p=>["ethernet-rj45","ethernet-fibre"].includes(p.type)&&domain.sourcePorts.includes(p.id))){
   if(a.boxConfig||caps.some(c=>/wifi-ap|access-point|box/i.test(c))){pending.push("active_boundary_not_evaluated");continue;}
   if(!a.dhcpServerConfig&&!caps.includes("ipv4-router"))continue;
   if(a.routerConfig?.interfaces[p.id]?.role!=="wan")candidates.push(observePeer(registry,assetId,portId,a,p));
  }
 }
 if(pending.length)return unknown(pending[0]);
 const unresolved=candidates.filter(o=>o.status!=="ok");
 if(unresolved.length)return unresolved[0];
 const available=candidates.filter(o=>o.enabled===true);
 const unique=[...new Map(available.map(o=>[o.serverId+"|"+o.poolId,o])).values()];
 if(unique.length>1)return unknown("multiple_dhcp_authorities");
 if(unique.length===1)return unique[0];
 if(candidates.length)return candidates[0];
 // Preserve the distinction between an unplugged port and a connected
 // segment with no responding DHCP server.
 const wire=management||port.type==="wifi"?null:registry.explorePhysicalPath(portId,portId);
 const physical=!wire||wire.fromReachable.some(p=>p.assetId&&p.portId!==portId&&p.portType===port.type&&
  hasCompatibleEthernetPath(registry,port,{id:p.portId,type:p.portType}));
 return physical?{status:"ok",kind:"relay_no_response",reason:"no_server"}:{status:"ok",kind:"no_direct_peer"};
}

// Même preuve à l'acquisition et aux renouvellements, jamais pour le ping.
export function assemblyLinkLocalDomain(registry,projection){
 const mapping=new Map(projection.mapping.map(m=>[m.objectId,m]));
 let observe;
 const endpoint=m=>{
  if(!m)return null;
  const a=registry.getAsset(m.assetId);
  if(!a||a.status!=="En service")return null;
  if(a.boxConfig?.mode==="router"&&m.portId===a.boxConfig.components.router.lanPortId)
   return {endpoint:{asset:a,vlanId:"box-lan"}};
  if(m.medium==="management"){
   const vlan=a.vlanConfig?.vlans.find(v=>v.number===1);
   if(vlan)return {endpoint:{asset:a,vlanId:vlan.id}};
   if(a.wifiConfig)return {endpoint:{asset:a,vlanId:"management"}};
   return null;
  }
  if(m.medium==="wifi")return observeWifiAttachment(registry,m.assetId,m.portId);
  if(m.medium==="cellular")return {endpoint:m.portId,cellular:true};
  return {endpoint:m.portId};
 };
 return ({sourceId,targetId})=>{
  const a=endpoint(mapping.get(sourceId));
  const b=endpoint(mapping.get(targetId));
  if(!a||!b)return undefined;
  if(a.cellular||b.cellular)return a.endpoint===b.endpoint;
  if(a.success===false||b.success===false)return undefined;
  if(a.association&&b.association&&a.association.apId===b.association.apId&&a.association.ssidId===b.association.ssidId&&a.association.clientIsolation)return false;
  observe??=createAssemblyLayer2Observer(registry);
  const proof=observe(a.endpoint,b.endpoint);
  return proof.status==="ok"&&!proof.storm?proof.success:undefined;
 };
}
export function assemblyDhcpTransport(registry,projection){
 const observe=({clientId})=>{
  const m=projection.mapping.find(x=>x.objectId===clientId);
  return m?observeDirectDhcp(registry,m.assetId,m.portId):{status:"unavailable",reason:"interface_missing"};
 };
 return {observeLinkLocalDomain:assemblyLinkLocalDomain(registry,projection),observeDhcpAcquisition:observe,observeDhcpReachability:({clientId,serverId,poolId})=>{
  const o=observe({clientId});
  return o.status==="ok"&&o.enabled===true&&o.serverId===serverId&&o.poolId===poolId;
 }};
}

/* Transaction candidate : aucune mutation du registre ni de l'état fourni.
 * Seuls les chemins démontrés sont soumis au Core.
 */
export function requestDirectDhcpCandidate({registry,projection,state,assetId,portId,commandId}){
 const observation=observeDirectDhcp(registry,assetId,portId);
 if(observation.status!=="ok"||!["internet_wan","direct_router","direct_standalone","switch_l3","box_lan","box_bridge_wan","relay_router","relay_vlan","relay_vpn","relay_no_response","no_direct_peer"].includes(observation.kind))
  return {success:false,code:"dhcp_path_not_evaluated",observation};
 const engine=restoreEngine(projection.scenario,state,assemblyDhcpTransport(registry,projection));
 const targetId=interfaceObjectId(assetId,portId);
 const response=engine.dispatch({commandVersion:1,id:commandId,type:"dhcp.request",targetId,
  params:observation.serverId?{serverId:observation.serverId,poolId:observation.poolId}:{}});
 if(response.status!=="applied")return {success:false,code:response.code||"core_rejected"};
 const next=engine.exportState(),client=next.objectsById[targetId],ip=client.config.ipv4;
 const dhcpStatus=next.runtime[targetId]?.dhcpStatus;
 if(!["lease","lease-retained","apipa","apipa-exhausted"].includes(dhcpStatus))return {success:false,code:"dhcp_outcome_deferred"};
 return {success:true,state:next,dhcpStatus,configuration:{mode:"dhcp",status:observation.kind==="no_direct_peer"?"disconnected":"connected",address:ip.address,prefix:ip.prefix,
  gateway:client.config.networkOptions.gateway,dns:client.config.networkOptions.dns},lease:ip.lease};
}
