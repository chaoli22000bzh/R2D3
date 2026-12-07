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
  if(ownAddress&&ethernet({type:e.medium})&&view.explorePhysicalPath(e.portId,wan.portId).connected){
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
  if(route.kind!=="direct")view.observeRemoteVpnWan=()=>route;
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
 function current(clientId){
  const entry=sessions.get(clientId);
  if(!entry)return fail("disconnected","VPN déconnecté");
  const valid=validateRemoteVpnSession(view,entry.session);
  if(!valid.success){disconnect(clientId);return valid;}
  const e=endpoint(clientId,entry.portId),cfg=registry.getAsset(entry.session.routerId)?.routerConfig?.remoteVpn;
  if(!e||!cfg||e.ip.address!==entry.sourceIp||conflict(e,...routerEnds(entry.session.routerId,cfg)))return fail("network_down","Accès VPN interrompu");
  select(e);
  const route=remotePath(e,entry.connection);
  if(!route.success||route.wanIp.address!==entry.session.serverAddress)return fail("network_down","Accès VPN interrompu");
  return {success:true,entry,e,cfg,route};
 }
 function status(clientId){
  const c=current(clientId);
  return c.success?{success:true,connected:true,session:{...c.entry.session,serverAddress:c.entry.connection.serverAddress,dnsServers:[...c.entry.session.dnsServers]}}:{...c,connected:false};
 }
 function remote(q){
  const c=current(q.clientId),t=endpoint(q.targetId,q.targetPortId);
  if(!c.success)return c;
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
  const s=endpoint(q.sourceId,q.sourcePortId),t=endpoint(q.targetId,q.targetPortId);
  const a=registry.getAsset(q.routerAId)?.routerConfig?.siteVpn,b=registry.getAsset(q.routerBId)?.routerConfig?.siteVpn;
  if(!s||!t||!a||!b)return fail("vpn_missing","Interfaces ou tunnels absents");
  select(s,t);
  if(conflict(s,t,...routerEnds(q.routerAId,a),...routerEnds(q.routerBId,b)))return fail("ip_conflict","Conflit IPv4");
  return observeSiteVpnPing(view,q.routerAId,q.routerBId,s.assetId,t.assetId,addresses(s,t));
 }
 function reach(source,target){
  const entry=sessions.get(source.assetId);
  const sip=assemblyInterfaceIp(registry,source),tip=assemblyInterfaceIp(registry,target);
  if(entry?.portId===source.portId){
   const router=registry.getAsset(entry.session.routerId);
   const lan=router?.routerConfig.interfaces[router.routerConfig.remoteVpn?.lanPortId];
   if(matchesNetwork(tip?.address,lan?.address,lan?.prefix))
    return remote({clientId:source.assetId,targetId:target.assetId,targetPortId:target.portId});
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
 function links(){
  const logical=[];
  for(const [clientId] of sessions){
   const c=current(clientId);
   if(c.success)logical.push({kind:"nomade",sourceId:clientId,targetId:c.entry.session.routerId});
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
 return {connect,disconnect,status,remote,site,reach,effectiveDns,links};
}
