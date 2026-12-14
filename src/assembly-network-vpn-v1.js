import {observeVpnTopology,vpnLanAnchors,vpnDestinationDeclared,observeVpnRoute,selectVpnPath,validateVpnDomain} from "./assembly-network-vpn-routes-v1.js";
import {vpnSelector,vpnSelectorIncludes} from "./vpn-site-config-v1.js";
/* Le registre et le Core démontrent les trajets ; les moteurs VPN gèrent les tunnels. */
import {connectRemoteVpn,validateRemoteVpnSession,disconnectRemoteVpn,observeRemoteVpnPing} from "./router-vpn-remote-v1.js";
import {observeSiteVpnPing,validateSiteVpnPair} from "./router-vpn-site-v01.js";
import {observeAssemblyLayer2} from "./assembly-network-ethernet-v1.js?v=1.3.0";
import {checkAssemblyConflicts} from "./assembly-network-conflicts-v1.js?v=1.3.0";
import {validBoxInternetLanClient} from "./box-internet-v1.js?v=1.3.0";
import {observeWifiAttachment} from "./assembly-network-wifi-v1.js?v=1.3.0";
import {assemblyInterfaceIp,observePublicTransport,publicDestination} from "./assembly-internet-transport-v1.js";
import {observePatPath} from "./assembly-network-pat-v1.js";
import {networkOf} from "./internet-addressing-v1.js";
import {ipv4ToInt} from "./r2d3-core.js?v=1.3.0";

const fail=(code,message)=>({success:false,status:"ok",code,message,reason:message});
const ethernet=p=>["ethernet-rj45","ethernet-fibre"].includes(p.type);
const matchesNetwork=(address,network,prefix)=>{
 const range=networkOf(network,prefix),ip=ipv4ToInt(address);
 return !!range&&ip!==null&&ip>=range.first&&ip<=range.last;
};
export function createAssemblyVpn(registry){
 const sessions=new Map(),selected=new Map();
 const view={
  vpnSessionRegistry:registry,
  getAsset(id){const a=registry.getAsset(id);return a&&selected.has(id)?{...a,ports:a.ports.filter(p=>p.id===selected.get(id).portId)}:a;},
  explorePhysicalPath(from,to){
   const locate=portId=>[...selected.values()].find(e=>e.portId===portId)?.layer2??portId;
   return {connected:observeAssemblyLayer2(registry,locate(from),locate(to)).success};
  },
  observeSiteVpnWan:(a,b)=>observePublicTransport(registry,a,b),
  getVpnEpoch:id=>registry.getVpnEpoch(id),
  getVpnAccountEpoch:(id,user)=>registry.getVpnAccountEpoch(id,user)
 };
 const endpoint=(assetId,portId)=>{
  const a=registry.getAsset(assetId),p=a?.ports.find(p=>p.id===portId);
  const ip=assemblyInterfaceIp(registry,{assetId,portId});
  if(!p||!ip?.address||a.status!=="En service")return null;
  const wifi=p.type==="wifi"?observeWifiAttachment(registry,assetId,portId):null;
  if(wifi&&!wifi.success)return null;
  return {assetId,portId,ip,layer2:wifi?.endpoint??portId,medium:p.type};
 };
 const select=(...ends)=>{selected.clear();for(const e of ends)selected.set(e.assetId,e);};
 const conflict=(...ends)=>checkAssemblyConflicts(registry,ends);
 const addresses=(...ends)=>Object.fromEntries(ends.map(e=>[e.assetId,e.ip]));
 const routerEnds=(id,cfg)=>[{assetId:id,portId:cfg.wanPortId},{assetId:id,portId:cfg.lanPortId}];
 function remotePath(e,q){
  const cfg=registry.getAsset(q.routerId)?.routerConfig?.remoteVpn;
  if(!cfg)return fail("vpn_missing","Équipement VPN introuvable");
  const iface=registry.getAsset(q.routerId)?.routerConfig?.interfaces?.[cfg.wanPortId];
  if(iface?.mode!=="static"||iface.role!=="wan")return fail("wan_static_required","Le WAN de la terminaison VPN doit être statique");
  const wan={assetId:q.routerId,portId:cfg.wanPortId},wanIp=assemblyInterfaceIp(registry,wan);
  if(!wanIp?.address)return fail("vpn_missing","Adresse du service VPN indisponible");
  const ownAddress=wanIp.address===q.serverAddress;
  const transport=cfg.transport;
  // Les scénarios historiques sans port de service utilisent leur segment WAN direct.
  if(ownAddress&&view.explorePhysicalPath(e.portId,wan.portId).connected){
   if(!validBoxInternetLanClient(e.ip,wanIp))return fail("network_down","Adresse IP ou passerelle incorrecte");
   if(transport&&(transport.protocol!==q.protocol||transport.port!==Number(q.port)))
    return fail("transport_invalid","Protocole ou port VPN incorrect");
   return {success:true,kind:"direct",wanIp};
  }
  if(!transport||transport.protocol!==q.protocol||!Number.isInteger(Number(q.port)))
   return fail("transport_invalid","Protocole ou port VPN incorrect");
  if(ownAddress){
   if(transport.port!==Number(q.port))return fail("transport_invalid","Port VPN incorrect");
   const route=observePublicTransport(registry,e,wan);
   return route.success?{success:true,kind:"internet",wanIp}:route;
  }
  const owners=publicDestination(registry,q.serverAddress);
  if(owners.length!==1)return fail("wrong_server","Adresse publique VPN absente ou ambiguë");
  const published=observePatPath(registry,e,{gatewayId:owners[0].assetId,wanAddress:q.serverAddress,protocol:q.protocol,port:q.port},
   (target,rule)=>target.assetId===q.routerId&&target.portId===cfg.wanPortId&&rule.internalPort===transport.port);
  return published.success?{success:true,kind:"published",wanIp}:published;
 }
 function connect(q){
  const e=endpoint(q.clientId,q.clientPortId),cfg=registry.getAsset(q.routerId)?.routerConfig?.remoteVpn;
  if(!e||!cfg)return fail("vpn_missing","Interface cliente ou VPN absent");
  select(e);
  if(conflict(e,...routerEnds(q.routerId,cfg)))return fail("ip_conflict","Conflit IPv4");
  const route=remotePath(e,q);
  if(!route.success)return route;
  const domain=validateVpnDomain(registry,observeVpnTopology(registry),q.routerId);
  if(!domain.success)return domain;
  view.observeRemoteVpnWan=()=>route;
  let result;
  try{result=connectRemoteVpn(view,q.routerId,q.clientId,addresses(e),{...q,serverAddress:route.wanIp.address});}
  finally{delete view.observeRemoteVpnWan;}
  if(!result.success)return result;
  const old=sessions.get(q.clientId);if(old)disconnectRemoteVpn(old.session);
  const connection={routerId:q.routerId,serverAddress:q.serverAddress,protocol:q.protocol,port:q.port};
  sessions.set(q.clientId,{session:result.session,portId:e.portId,sourceIp:e.ip.address,connection});
  return {success:true,session:{...result.session,serverAddress:q.serverAddress,dnsServers:[...result.session.dnsServers]}};
 }
 function disconnect(clientId){
  const entry=sessions.get(clientId);
  if(entry)disconnectRemoteVpn(entry.session);
  sessions.delete(clientId);return {success:true};
 }
 function invalidateRemoval(assetId,wifiDisconnected){
  for(const [clientId,entry] of sessions){
   if(clientId===assetId||entry.session.routerId===assetId||
      wifiDisconnected.some(port=>port.assetId===clientId&&port.portId===entry.portId))disconnect(clientId);
  }
 }
 function current(clientId){
  const entry=sessions.get(clientId);
  if(!entry)return fail("disconnected","VPN déconnecté");
  const valid=validateRemoteVpnSession(view,entry.session);
  if(!valid.success){disconnect(clientId);return valid;}
  const e=endpoint(clientId,entry.portId),cfg=registry.getAsset(entry.session.routerId)?.routerConfig?.remoteVpn;
  if(!e||!cfg||conflict(e,...routerEnds(entry.session.routerId,cfg)))return fail("network_down","Accès VPN interrompu");
  select(e);
  const route=remotePath(e,entry.connection);
  if(!route.success||route.wanIp.address!==entry.session.serverAddress)return fail("network_down","Accès VPN interrompu");
  return {success:true,entry,e,cfg,route};
 }
 function sessionInfo(clientId){
  const entry=sessions.get(clientId);
  if(!entry)return null;
  if(!validateRemoteVpnSession(view,entry.session).success){disconnect(clientId);return null;}
  return {...entry.session,serverAddress:entry.connection.serverAddress,dnsServers:[...entry.session.dnsServers]};
 }
 function status(clientId){
  const c=current(clientId);
  if(c.success)return {success:true,connected:true,session:{...c.entry.session,serverAddress:c.entry.connection.serverAddress,dnsServers:[...c.entry.session.dnsServers]}};
  // Une coupure de transport ne supprime pas une session encore valide.
  const retained=sessionInfo(clientId);
  return {...c,connected:false,...(retained?{session:retained}:{})};
 }
 function sessionEntry(e){
  const entry=e&&sessions.get(e.assetId);
  return entry&&entry.portId===e.portId?entry:null;
 }
 const anyMulti=()=>registry.listAssets().some(a=>Array.isArray(a.routerConfig?.siteVpns));
 function virtualAnchor(entry){
  const cfg=registry.getAsset(entry.session.routerId)?.routerConfig?.remoteVpn;
  return {routerId:entry.session.routerId,address:entry.session.vpnAddress,
   network:vpnSelector(cfg?.vpnNetwork,cfg?.vpnPrefix),kind:"nomade"};
 }
 function onRouterLan(routerId,address){
  const a=registry.getAsset(routerId);
  const routes=a?.routerConfig?.vpnLanRoutes??{};
  if(Object.values(routes).some(route=>Array.isArray(route?.networks)&&
     route.networks.some(network=>network&&vpnSelectorIncludes(network,address))))return true;
  return Object.values(a?.routerConfig?.interfaces??{}).some(i=>i.role==="lan"&&i.mode==="static"&&
   vpnSelectorIncludes(vpnSelector(i.address,i.prefix)??{},address));
 }
 // Virtual destination must be explicitly identified by its assigned IPv4.
 function routedReach(source,target,{targetVpnAddress,routerAId,routerBId,resolveIdentity=false}={}){
  if(!source||!target)return null;
  const topology=observeVpnTopology(registry),sourceEntry=sessionEntry(source),targetEntry=sessionEntry(target);
  const targetVirtual=targetVpnAddress!==undefined;
  if(targetVirtual&&targetEntry?.session.vpnAddress!==targetVpnAddress)return null;
  const s=endpoint(source.assetId,source.portId),t=endpoint(target.assetId,target.portId);
  const targetIp=targetVirtual?targetVpnAddress:assemblyInterfaceIp(registry,target)?.address;
  const targets=targetVirtual?[virtualAnchor(targetEntry)]:vpnLanAnchors(registry,topology,t);
  let sources=vpnLanAnchors(registry,topology,s).filter(a=>vpnDestinationDeclared(topology,a,targetIp)||
   targetVirtual&&a.routerId===targetEntry.session.routerId);
  if(sourceEntry){
   const a=virtualAnchor(sourceEntry),local=targetVirtual?targetEntry.session.routerId===a.routerId:onRouterLan(a.routerId,targetIp);
   if(local||vpnDestinationDeclared(topology,a,targetIp)){
    const c=current(source.assetId);
    if(!c.success)return c;
    sources=[a];
   }
  }
  if(routerAId)sources=sources.filter(a=>a.routerId===routerAId);
  if(!sources.length)return null;
  if(sources.length!==1)return fail("ambiguous","Plusieurs terminaisons VPN sources");
  const a=sources[0];
  const destinations=targets.filter(b=>(!routerBId||b.routerId===routerBId)&&
   (a.kind==="nomade"||b.kind==="nomade"||a.routerId!==b.routerId));
  if(destinations.length!==1)return fail("vpn_destination_unknown","Réseau ou session VPN distant non déterminé");
  const b=destinations[0];
  if(resolveIdentity&&a.routerId!==b.routerId&&
     !selectVpnPath(topology.declaredEdges,a.routerId,b.routerId,a.address,b.address).success)return null;
  if(targetVirtual){const c=current(target.assetId);if(!c.success)return c;}
  const result=observeVpnRoute(registry,topology,a,b);
  return result.success?{...result,source:{assetId:source.assetId,portId:source.portId,address:a.address,
   ...(a.kind==="nomade"?{sessionId:sourceEntry.session.sessionId}:{})},
   target:{assetId:target.assetId,portId:target.portId,address:b.address,
   ...(b.kind==="nomade"?{sessionId:targetEntry.session.sessionId}:{})}}:result;
 }
 // Select an addressed physical endpoint using declared paths, not by
 // probing duplicate addresses until one happens to reply. Transport failures
 // must not change the selected identity.
 function declaredDestination(source,target,address){
  if(!source||!target)return false;
  const topology=observeVpnTopology(registry);
  const a=endpoint(source.assetId,source.portId),b=endpoint(target.assetId,target.portId);
  const sourceEntry=sessionEntry(source);
  const sources=sourceEntry?[virtualAnchor(sourceEntry)]:vpnLanAnchors(registry,topology,a);
  const targets=vpnLanAnchors(registry,topology,b);
  return sources.some(x=>targets.some(y=>y.address===address&&x.routerId!==y.routerId&&
   selectVpnPath(topology.declaredEdges,x.routerId,y.routerId,x.address,y.address).success));
 }
 function resolveVirtualAddress(source,address){
  const candidates=[];
  for(const [clientId,entry] of sessions){
   if(entry.session.vpnAddress!==address)continue;
   if(!validateRemoteVpnSession(view,entry.session).success)continue;
   if(clientId===source.assetId&&entry.portId===source.portId){
    const c=current(clientId);candidates.push({target:{assetId:clientId,portId:entry.portId},
     result:c.success?{status:"ok",success:true,reason:"Adresse IPv4 VPN locale"}:c});
    continue;
   }
   const target={assetId:clientId,portId:entry.portId};
   const result=routedReach(source,target,{targetVpnAddress:address,resolveIdentity:true});
   if(result)candidates.push({target,result});
  }
  if(candidates.length>1)return {result:fail("ambiguous","Adresse IPv4 VPN ambiguë")};
  if(candidates.length)return candidates[0];
  // A protected virtual pool is still protected when its session or its
  // configured path is absent. A homonymous pool in an isolated site does
  // not by itself authorize or block this source.
  if(!registry.listAssets().some(r=>{
   const c=r.routerConfig?.remoteVpn,n=vpnSelector(c?.vpnNetwork,c?.vpnPrefix);
   return n&&vpnSelectorIncludes(n,address);
  }))return null;
  const topology=observeVpnTopology(registry),e=endpoint(source.assetId,source.portId);
  const anchors=vpnLanAnchors(registry,topology,e);
  const entry=sessionEntry(source);if(entry)anchors.push(virtualAnchor(entry));
  const pools=topology.routers.filter(r=>{
   const c=r.routerConfig.remoteVpn,n=vpnSelector(c?.vpnNetwork,c?.vpnPrefix);
   return n&&vpnSelectorIncludes(n,address);
  });
  const required=anchors.some(a=>pools.some(r=>r.id===a.routerId)||
   pools.length>0&&vpnDestinationDeclared(topology,a,address));
  return required?{result:fail("vpn_destination_unknown","Aucune session VPN valide pour cette adresse")}:null;
 }
 function remote(q){
  const entry=sessions.get(q.clientId),targetEntry=sessions.get(q.targetId);
  const virtual=q.targetVpnAddress??(targetEntry&&targetEntry.portId===q.targetPortId?targetEntry.session.vpnAddress:undefined);
  if(entry){
   const routed=routedReach({assetId:q.clientId,portId:entry.portId},{assetId:q.targetId,portId:q.targetPortId},
    {targetVpnAddress:virtual});
   if(routed)return routed;
  }
  const c=current(q.clientId),t=endpoint(q.targetId,q.targetPortId);
  if(!c.success)return c;
  if(virtual!==undefined)return fail("vpn_destination_unknown","Adresse VPN distante non attribuée à cette interface");
  if(!t||t.assetId===q.clientId)return fail("target_missing","Interface distante absente");
  select(c.e,t);
  if(conflict(t,...routerEnds(c.entry.session.routerId,c.cfg)))return fail("ip_conflict","Conflit IPv4");
  if(!view.explorePhysicalPath(t.portId,c.cfg.lanPortId).connected)return fail("network_down","LAN distant inaccessible");
  if(c.route.kind!=="direct"||!ethernet({type:t.medium})){
   view.observeRemoteVpnLan=(gateway,_target,ip)=>validBoxInternetLanClient(ip,assemblyInterfaceIp(registry,gateway))?
    {status:"ok",success:true}:fail("address_invalid","Adresse ou passerelle du LAN distant invalide");
  }
  try{return observeRemoteVpnPing(view,c.entry.session,t.assetId,addresses(c.e,t));}
  finally{delete view.observeRemoteVpnLan;}
 }
 function site(q){
  if(anyMulti()){
   const routed=routedReach({assetId:q.sourceId,portId:q.sourcePortId},{assetId:q.targetId,portId:q.targetPortId},
    {routerAId:q.routerAId,routerBId:q.routerBId});
   if(routed)return routed;
   if(Array.isArray(registry.getAsset(q.routerAId)?.routerConfig?.siteVpns)||Array.isArray(registry.getAsset(q.routerBId)?.routerConfig?.siteVpns))
    return fail("vpn_route_down","Aucun chemin VPN configuré");
  }
  const s=endpoint(q.sourceId,q.sourcePortId),t=endpoint(q.targetId,q.targetPortId);
  const a=registry.getAsset(q.routerAId)?.routerConfig?.siteVpn,b=registry.getAsset(q.routerBId)?.routerConfig?.siteVpn;
  if(!s||!t||!a||!b)return fail("vpn_missing","Interfaces ou tunnels absents");
  select(s,t);
  if(conflict(s,t,...routerEnds(q.routerAId,a),...routerEnds(q.routerBId,b)))return fail("ip_conflict","Conflit IPv4");
  return observeSiteVpnPing(view,q.routerAId,q.routerBId,s.assetId,t.assetId,addresses(s,t));
 }
 function reach(source,target,options={}){
  if(anyMulti()||sessionEntry(source)||options.targetVpnAddress!==undefined){
   const routed=routedReach(source,target,options);
   if(routed)return routed;
   if(options.targetVpnAddress!==undefined)return fail("vpn_route_down","Adresse IPv4 VPN inaccessible");
  }
  const entry=sessions.get(source.assetId);
  const sip=assemblyInterfaceIp(registry,source),tip=assemblyInterfaceIp(registry,target);
  if(entry?.portId===source.portId){
   const router=registry.getAsset(entry.session.routerId);
   const lan=router?.routerConfig.interfaces[router.routerConfig.remoteVpn?.lanPortId];
   if(matchesNetwork(tip?.address,lan?.address,lan?.prefix)){
    const result=remote({clientId:source.assetId,targetId:target.assetId,targetPortId:target.portId});
    return result.success?{...result,virtualSource:true}:result;
   }
  }
  const pairs=[];
  for(const a of registry.listAssets().filter(a=>a.routerConfig?.siteVpn)){
   const cfg=a.routerConfig.siteVpn,lan=a.routerConfig.interfaces[cfg.lanPortId];
   if(sip?.gateway!==lan?.address||!matchesNetwork(sip?.address,lan?.address,lan?.prefix)||
      !matchesNetwork(tip?.address,cfg.remoteNetwork,cfg.remotePrefix))continue;
   const sourcePath=source.medium==="wifi"?observeWifiAttachment(registry,source.assetId,source.portId):{success:true,endpoint:source.portId};
   if(!sourcePath.success||!observeAssemblyLayer2(registry,sourcePath.endpoint,cfg.lanPortId).success)continue;
   pairs.push({a,cfg});
  }
  if(pairs.length===0)return null;
  if(pairs.length!==1)return fail("ambiguous","Plusieurs chemins VPN candidats");
  const {a,cfg}=pairs[0];
  const peers=registry.listAssets().filter(b=>b.id!==a.id&&b.routerConfig?.siteVpn&&
   assemblyInterfaceIp(registry,{assetId:b.id,portId:b.routerConfig.siteVpn.wanPortId})?.address===cfg.peerAddress);
  if(peers.length!==1)return fail("wrong_peer","Pair VPN absent ou ambigu");
  return site({routerAId:a.id,routerBId:peers[0].id,sourceId:source.assetId,sourcePortId:source.portId,targetId:target.assetId,targetPortId:target.portId});
 }
 function effectiveDns(source,configured){
  const entry=sessions.get(source.assetId);
  if(!entry||entry.portId!==source.portId||!current(source.assetId).success)return configured;
  return [...entry.session.dnsServers];
 }
 function tunnels(){
  const logical=observeVpnTopology(registry).observations;
  for(const [clientId,entry] of sessions){
   if(!validateRemoteVpnSession(view,entry.session).success)continue;
   const c=current(clientId);
   logical.push({kind:"nomade",sourceId:clientId,targetId:entry.session.routerId,
    sessionId:entry.session.sessionId,vpnAddress:entry.session.vpnAddress,clientPortId:entry.portId,
    active:c.success,state:c.success?"operational":c.code,reason:c.success?"Session VPN opérationnelle":c.reason});
  }
  return logical;
 }
 function links(){
  const logical=[];
  for(const [clientId] of sessions){
   const c=current(clientId);
   if(c.success)logical.push({kind:"nomade",sourceId:clientId,targetId:c.entry.session.routerId});
  }
  if(anyMulti()){
   const seen=new Set();
   for(const e of observeVpnTopology(registry).observations.filter(e=>e.active)){
    const key=JSON.stringify([[e.sourceId,e.tunnelId],[e.targetId,e.peerTunnelId]].map(x=>JSON.stringify(x)).sort());
    if(!seen.has(key)){seen.add(key);logical.push(e);}
   }
   return logical;
  }
  const routers=registry.listAssets().filter(a=>a.routerConfig?.siteVpn?.enabled);
  for(const [i,a] of routers.entries())for(const b of routers.slice(i+1)){
   select();
   const pair=validateSiteVpnPair(view,a.id,b.id);
   if(pair.success&&(pair.routed||view.explorePhysicalPath(pair.ca.wanPortId,pair.cb.wanPortId).connected))
    logical.push({kind:"site à site",sourceId:a.id,targetId:b.id});
  }
  return logical;
 }
 return {connect,disconnect,invalidateRemoval,status,remote,site,reach,effectiveDns,links,tunnels,resolveVirtualAddress,sessionInfo,declaredDestination};
}
