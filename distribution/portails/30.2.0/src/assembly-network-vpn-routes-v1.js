/* VPN route observation over configured, authenticated tunnels only.
 * No general routing protocol: both directed routes are proven independently.
 */
import {siteVpnTunnels,vpnSelector,vpnSelectorKey,vpnSelectorIncludes,vpnSelectorsOverlap} from "./vpn-site-config-v1.js";
import {observeAssemblyLayer2} from "./assembly-network-ethernet-v1.js?v=1.3.0";
import {checkAssemblyConflicts} from "./assembly-network-conflicts-v1.js?v=1.3.0";
import {observePublicTransport,publicDestination} from "./assembly-internet-transport-v1.js";
import {observePatPath} from "./assembly-network-pat-v1.js";
import {evaluateInterVlanLogicalEndpoints} from "./inter-vlan-routing-v01.js?v=1.3.0";
import {validBoxInternetLanClient} from "./box-internet-v1.js?v=1.3.0";
const fail=(code,reason)=>({status:"ok",success:false,code,reason,message:reason});
const live=a=>a?.status==="En service";
const key=e=>JSON.stringify([e.router.id,e.tunnel.id]);
const equalNetworks=(a,b)=>a.length===b.length&&a.every(x=>b.some(y=>vpnSelectorKey(x)===vpnSelectorKey(y)));
const matches=(list,address)=>list.some(s=>s&&vpnSelectorIncludes(s,address));
const wan=e=>e.router.routerConfig.interfaces?.[e.tunnel.wanPortId];
const end=e=>({assetId:e.router.id,portId:e.tunnel.wanPortId});
const advertised=e=>e.tunnel.publishedAddress??wan(e)?.address;
const advertisedPort=e=>e.tunnel.publishedPort??e.tunnel.transport?.port;
function endpointValid(e){
 const w=wan(e),t=e.tunnel;
 if(!live(e.router))return fail("device_down","Routeur arrêté");
 if(!e.router.ports.some(p=>p.id===t.wanPortId&&["ethernet-rj45","ethernet-fibre"].includes(p.type))||
    w?.role!=="wan"||w.mode!=="static"||!vpnSelector(w.address,w.prefix))
  return fail("wan_static_required","WAN de la terminaison VPN invalide ou non statique");
 for(const id of t.lanPortIds){
  const l=e.router.routerConfig.interfaces?.[id];
  const n=vpnSelector(l?.address,l?.prefix);
  if(!e.router.ports.some(p=>p.id===id)||l?.role!=="lan"||l.mode!=="static"||!n)
   return fail("lan_invalid","Interface LAN du VPN invalide");
 }
 if(t.localNetworks.some(a=>t.remoteNetworks.some(b=>vpnSelectorsOverlap(a,b))))
  return fail("network_overlap","Réseaux locaux et distants chevauchants");
 return {success:true};
}
function reciprocal(a,b){
 return a.router.id!==b.router.id&&a.tunnel.peerAddress===advertised(b)&&b.tunnel.peerAddress===advertised(a)&&
  (a.tunnel.peerTunnelId===undefined||a.tunnel.peerTunnelId===b.tunnel.id)&&
  (b.tunnel.peerTunnelId===undefined||b.tunnel.peerTunnelId===a.tunnel.id)&&
  (b.tunnel.publishedAddress===undefined&&a.tunnel.peerPort===undefined||a.tunnel.peerPort===advertisedPort(b))&&
  (a.tunnel.publishedAddress===undefined&&b.tunnel.peerPort===undefined||b.tunnel.peerPort===advertisedPort(a))&&
  equalNetworks(a.tunnel.localNetworks,b.tunnel.remoteNetworks)&&equalNetworks(a.tunnel.remoteNetworks,b.tunnel.localNetworks);
}
function transportTo(registry,a,b){
 const t=b.tunnel;
 if(!t.publishedAddress)return observePublicTransport(registry,end(a),end(b));
 if(a.tunnel.transport?.protocol!==t.transport?.protocol)
  return fail("transport_invalid","Protocoles VPN incompatibles");
 const owners=publicDestination(registry,t.publishedAddress);
 if(owners.length!==1)return fail("wrong_peer","Adresse publique du pair VPN absente ou ambiguë");
 return observePatPath(registry,end(a),{gatewayId:owners[0].assetId,wanAddress:t.publishedAddress,
  protocol:t.transport.protocol,port:t.publishedPort},
  (target,rule)=>target.assetId===b.router.id&&target.portId===t.wanPortId&&rule.internalPort===t.transport.port);
}
function pairState(registry,a,b){
 for(const e of [a,b]){const status=endpointValid(e);if(!status.success)return status;}
 if(!a.tunnel.enabled||!b.tunnel.enabled)return fail("tunnel_off","Tunnel VPN désactivé");
 if(a.tunnel.transport&&b.tunnel.transport&&a.tunnel.transport.protocol!==b.tunnel.transport.protocol)
  return fail("transport_invalid","Protocoles VPN incompatibles");
 const direct=!a.tunnel.publishedAddress&&!b.tunnel.publishedAddress&&observeAssemblyLayer2(registry,end(a).portId,end(b).portId).success;
 if((!direct||!a.tunnel.legacy||!b.tunnel.legacy||a.tunnel.sharedKey!==undefined||b.tunnel.sharedKey!==undefined)&&
    (!a.tunnel.sharedKey||a.tunnel.sharedKey!==b.tunnel.sharedKey))
  return fail("authentication_failed","Clés partagées incompatibles");
 if(checkAssemblyConflicts(registry,[end(a),end(b)]))return fail("ip_conflict","Conflit IPv4 WAN");
 if(direct){
  const x=wan(a),y=wan(b),nx=vpnSelector(x.address,x.prefix),ny=vpnSelector(y.address,y.prefix);
  if(x.address===y.address||vpnSelectorKey(nx)!==vpnSelectorKey(ny))
   return fail("wan_mismatch","Réseaux WAN directs incompatibles");
 }else{
  const forward=transportTo(registry,a,b);
  if(!forward.success)return fail("wan_unreachable",forward.reason??"Transport VPN aller indisponible");
  const reverse=transportTo(registry,b,a);
  if(!reverse.success)return fail("wan_unreachable",reverse.reason??"Transport VPN retour indisponible");
 }
 return {status:"ok",success:true,code:"operational",reason:"Transport VPN aller et retour démontré"};
}
export function observeVpnTopology(registry){
 const routers=registry.listAssets().filter(a=>a.routerConfig&&a.networkCapabilities?.includes("ipv4-router"));
 const entries=routers.flatMap(router=>siteVpnTunnels(router.routerConfig).map(tunnel=>({router,tunnel})));
 const peers=new Map(entries.map(a=>[key(a),entries.filter(b=>reciprocal(a,b))]));
 const edges=[],declaredEdges=[],observations=[],states=new Map();
 for(const a of entries){
  const candidates=peers.get(key(a));
  const b=candidates.length===1&&peers.get(key(candidates[0])).length===1?candidates[0]:null;
  const local=endpointValid(a);
  let state=!local.success?local:!a.tunnel.enabled?fail("tunnel_off","Tunnel VPN désactivé"):
   !b?fail(candidates.length>1?"ambiguous_peer":"wrong_peer","Pair VPN absent, non réciproque ou ambigu"):null;
  if(!state){
   const pairKey=JSON.stringify([key(a),key(b)].sort());
   if(!states.has(pairKey))states.set(pairKey,pairState(registry,a,b));
   state=states.get(pairKey);
  }
  observations.push({kind:"site à site",sourceId:a.router.id,tunnelId:a.tunnel.id,
   targetId:b?.router.id??null,peerTunnelId:b?.tunnel.id??null,wanPortId:a.tunnel.wanPortId,
   lanPortIds:[...a.tunnel.lanPortIds],peerAddress:a.tunnel.peerAddress,localNetworks:a.tunnel.localNetworks,
   remoteNetworks:a.tunnel.remoteNetworks,metric:a.tunnel.metric,enabled:a.tunnel.enabled,
   active:state.success,state:state.code,reason:state.reason});
  if(b){
   const edge={from:a.router.id,to:b.router.id,tunnelId:a.tunnel.id,peerTunnelId:b.tunnel.id,
    metric:a.tunnel.metric,localNetworks:a.tunnel.localNetworks,remoteNetworks:a.tunnel.remoteNetworks};
   declaredEdges.push(edge);
   if(state.success)edges.push(edge);
  }
 }
 const topology={routers,entries,edges,declaredEdges,observations};
 // Preserve the transport graph for conflict diagnosis; do not make a
 // conflicting domain appear valid by removing its edges before validation.
 const checked=new Map();
 for(const o of observations.filter(o=>o.active)){
  if(!checked.has(o.sourceId)){
   const domain=validateVpnDomain(registry,topology,o.sourceId);
   for(const id of component(topology,o.sourceId))checked.set(id,domain);
  }
  const domain=checked.get(o.sourceId);
  if(!domain.success){o.active=false;o.state=domain.code;o.reason=domain.reason;}
 }
 return topology;
}
// Dijkstra with positive integral costs, then hop count and stable tunnel IDs.
// Equal costs may use either explicitly configured valid route to the same real
// network. The stable tie-break is independent of inventory/insertion order.
function cmp(a,b){
 return a.cost<b.cost?-1:a.cost>b.cost?1:a.path.length-b.path.length||
  (a.signature<b.signature?-1:a.signature>b.signature?1:0);
}
export function selectVpnPath(edges,from,to,sourceAddress,targetAddress){
 const initial={router:from,cost:0n,path:[],signature:""};
 const best=new Map([[from,initial]]),open=[initial];
 while(open.length){
  open.sort(cmp);const node=open.shift();
  if(best.get(node.router)!==node)continue;
  if(node.router===to)return {success:true,metric:node.cost<=BigInt(Number.MAX_SAFE_INTEGER)?Number(node.cost):String(node.cost),path:node.path};
  for(const edge of edges){
   if(edge.from!==node.router||!matches(edge.localNetworks,sourceAddress)||!matches(edge.remoteNetworks,targetAddress))continue;
   const candidate={router:edge.to,cost:node.cost+BigInt(edge.metric),path:[...node.path,edge],
    signature:node.signature+JSON.stringify([edge.from,edge.tunnelId,edge.to,edge.peerTunnelId])};
   if(!best.has(edge.to)||cmp(candidate,best.get(edge.to))<0){best.set(edge.to,candidate);open.push(candidate);}
  }
 }
 return fail("vpn_route_down","Aucun chemin VPN configuré et opérationnel vers cette destination");
}
export function vpnDestinationDeclared(topology,anchor,address){
 return topology.entries.some(e=>e.router.id===anchor.routerId&&matches(e.tunnel.remoteNetworks,address));
}
function attached(registry,first,second){
 const path=observeAssemblyLayer2(registry,first,second);
 return path.success&&!path.storm;
}
function routedLanAnchors(registry,router,portId,iface,endpoint){
 const route=router.routerConfig.vpnLanRoutes?.[portId];
 if(!route||!Array.isArray(route.networks)||!matches(route.networks,endpoint.ip.address))return [];
 const routerEnd={assetId:router.id,portId};
 const anchors=[];
 for(const sw of registry.listAssets()){
  const config=sw.routingConfig,uplink=config?.vpnUplink;
  if(!live(sw)||!config?.routingEnabled||uplink?.nextHop!==iface.address||!Array.isArray(uplink.networks))continue;
  const transit=sw.vlanConfig?.vlans.find(v=>v.number===uplink.vlan);
  const svi=transit&&config.interfaces[transit.number];
  if(!svi?.enabled||svi.address!==route.nextHop||
     !validBoxInternetLanClient({...svi,gateway:iface.address},iface)||
     !attached(registry,portId,{asset:sw,vlanId:transit.id}))continue;
  for(const vlan of sw.vlanConfig.vlans){
   const lan=config.interfaces[vlan.number];
   const network=vpnSelector(lan?.address,lan?.prefix);
   if(vlan.id===transit.id||!network||!route.networks.some(n=>n&&vpnSelectorKey(n)===vpnSelectorKey(network)))continue;
   const client={assetId:endpoint.assetId,portId:endpoint.portId};
   if(!attached(registry,endpoint.layer2,{asset:sw,vlanId:vlan.id}))continue;
   const numbers=[vlan.number,transit.number],clients=[endpoint.ip,{...iface,gateway:svi.address}];
   // Validate both adjacent subnets before applying directional ACLs to the request.
   if(!evaluateInterVlanLogicalEndpoints({...config,accessRules:[]},numbers,clients).success)continue;
   const conflict=checkAssemblyConflicts(registry,[client,routerEnd,
    {assetId:sw.id,portId:"svi:"+vlan.id},{assetId:sw.id,portId:"svi:"+transit.id}]);
   anchors.push({routerId:router.id,address:endpoint.ip.address,network,portId,kind:"lan",conflict,
    uplink,fromLan:()=>evaluateInterVlanLogicalEndpoints(config,numbers,clients),
    toLan:()=>evaluateInterVlanLogicalEndpoints(config,[...numbers].reverse(),[...clients].reverse())});
  }
 }
 return anchors;
}
export function vpnLanAnchors(registry,topology,endpoint){
 if(!endpoint?.ip?.address||!endpoint.layer2)return [];
 const result=[];
 for(const a of topology.routers){
  if(!live(a))continue;
  const configured=topology.entries.filter(e=>e.router.id===a.id).flatMap(e=>e.tunnel.lanPortIds);
  if(a.routerConfig.remoteVpn)configured.push(...Object.entries(a.routerConfig.interfaces).filter(([,i])=>i.role==="lan").map(([id])=>id));
  for(const id of new Set(configured)){
   const i=a.routerConfig.interfaces?.[id];
   if(i?.role!=="lan"||i.mode!=="static")continue;
   if(validBoxInternetLanClient(endpoint.ip,i)&&attached(registry,endpoint.layer2,id)){
    const conflict=checkAssemblyConflicts(registry,[{assetId:endpoint.assetId,portId:endpoint.portId},{assetId:a.id,portId:id}]);
    result.push({routerId:a.id,address:endpoint.ip.address,network:vpnSelector(i.address,i.prefix),portId:id,kind:"lan",conflict});
   }else{
    result.push(...routedLanAnchors(registry,a,id,i,endpoint));
   }
  }
 }
 return result;
}
function component(topology,from){
 const seen=new Set([from]),queue=[from];
 for(let i=0;i<queue.length;i++)for(const e of topology.edges)if(e.from===queue[i]&&!seen.has(e.to)){seen.add(e.to);queue.push(e.to);}
 return seen;
}
function overlappingDomains(registry,topology,from){
 const routers=component(topology,from),networks=[];
 for(const a of topology.routers.filter(x=>routers.has(x.id))){
  const ports=new Set(topology.entries.filter(e=>e.router.id===a.id).flatMap(e=>e.tunnel.lanPortIds));
  if(a.routerConfig.remoteVpn)for(const [id,i] of Object.entries(a.routerConfig.interfaces))if(i.role==="lan")ports.add(id);
  for(const id of ports){
   const i=a.routerConfig.interfaces?.[id],n=vpnSelector(i?.address,i?.prefix);
   if(i?.role==="lan"&&i.mode==="static"&&n)networks.push({routerId:a.id,portId:id,network:n,kind:"lan"});
  }
  const v=a.routerConfig.remoteVpn,n=vpnSelector(v?.vpnNetwork,v?.vpnPrefix);
  if(v?.enabled&&n)networks.push({routerId:a.id,network:n,kind:"nomade"});
 }
 for(let i=0;i<networks.length;i++)for(let j=i+1;j<networks.length;j++){
  const a=networks[i],b=networks[j];
  if(!vpnSelectorsOverlap(a.network,b.network))continue;
  if(a.kind==="lan"&&b.kind==="lan"&&vpnSelectorKey(a.network)===vpnSelectorKey(b.network)&&
     observeAssemblyLayer2(registry,a.portId,b.portId).success)continue;
  return true;
 }
 return false;
}
export function validateVpnDomain(registry,topology,routerId){
 return overlappingDomains(registry,topology,routerId)?fail("network_overlap","Réseaux IPv4 distincts interconnectés chevauchants"):{success:true};
}
export function observeVpnRoute(registry,topology,source,target){
 if(!source||!target)return fail("vpn_destination_unknown","Terminaison VPN ou LAN distant non déterminé");
 if(source.conflict||target.conflict)return fail("ip_conflict","Conflit IPv4 sur une interface du chemin VPN");
 if(source.uplink&&!matches(source.uplink.networks,target.address)||
    target.uplink&&!matches(target.uplink.networks,source.address))
  return fail("vpn_return_down","Route du switch vers le réseau VPN absente");
 for(const access of [source.fromLan?.(),target.toLan?.()])if(access&&!access.success)return access;
 const domain=validateVpnDomain(registry,topology,source.routerId);
 if(!domain.success)return domain;
 const forward=selectVpnPath(topology.edges,source.routerId,target.routerId,source.address,target.address);
 if(!forward.success)return forward;
 const reverse=selectVpnPath(topology.edges,target.routerId,source.routerId,target.address,source.address);
 if(!reverse.success)return fail("vpn_return_down","Chemin VPN retour indisponible");
 return {status:"ok",success:true,reason:"Chemins VPN aller et retour démontrés",forward,reverse};
}
