/* Read-only IP path selection. No topology or business state is stored here. */
import {observeEthernetNetworkPing} from "./ethernet-switching-v1.js";
import {observeRegisteredVlanPing} from "./vlan-v1.js";
import {observeRegisteredInterVlanPing} from "./inter-vlan-routing-v1.js";
import {observeRouterPing} from "./router-routing-v01.js";
import {connectRemoteVpn,disconnectRemoteVpn,validateRemoteVpnSession,observeRemoteVpnPing} from "./router-vpn-remote-v1.js";
import {observeSiteVpnPing} from "./router-vpn-site-v01.js";

const unknown=(code,reason)=>({status:"unavailable",success:false,code,reason});
const blocked=(code,reason,path)=>({status:"ok",success:false,code,reason,path});
const num=s=>typeof s==="string"&&/^\d{1,3}(\.\d{1,3}){3}$/.test(s)&&s.split(".").every(x=>Number(x)<=255)?s.split(".").reduce((n,x)=>(n*256+Number(x))>>>0,0):null;
function inside(ip,address,prefix){
 const a=num(ip),b=num(address);
 if(a===null||b===null||!Number.isInteger(prefix)||prefix<1||prefix>32)return false;
 const mask=(0xffffffff<<(32-prefix))>>>0;
 return (a&mask)===(b&mask);
}
const normalize=(r,path)=>({status:r?.status??(r?.code==="unsupported"?"unavailable":"ok"),success:r?.success===true,path,code:r?.code??(r?.success?"reachable":"unreachable"),reason:r?.reason??r?.message??"Communication non confirmée"});
const live=a=>a?.status==="En service";
const eth=p=>p.type==="ethernet-rj45";
export function createIpReachability({registry}={}){
 if(!registry?.listAssets||!registry?.listAssetNetworkInterfaces||!registry?.explorePhysicalPath)throw Error("Registre réseau requis");
 const sessions=new Map();
 function endpoint(id,portId,address){
  const asset=registry.getAsset(id);
  if(!asset)return null;
  const interfaces=registry.listAssetNetworkInterfaces(id).filter(p=>p.ipv4?.address&&(!portId||p.id===portId)&&(!address||p.ipv4.address===address));
  if(interfaces.length!==1||!eth(interfaces[0])||asset.ports.filter(eth).length!==1)return null;
  return {asset,port:interfaces[0],ip:interfaces[0].ipv4};
 }
 const addresses=(a,b)=>({[a.asset.id]:a.ip,...(b?{[b.asset.id]:b.ip}:{})});
 function connect({routerId,clientId,credentials}){
  const client=endpoint(clientId);
  if(!client)return unknown("interface_unsupported","Interface client VPN indéterminée");
  const old=sessions.get(clientId);if(old)disconnectRemoteVpn(old);sessions.delete(clientId);
  const r=connectRemoteVpn(registry,routerId,clientId,addresses(client),credentials);
  if(r.success)sessions.set(clientId,r.session);
  return r.success?{success:true,session:{...r.session,dnsServers:[...r.session.dnsServers]}}:r;
 }
 function disconnect(clientId){const s=sessions.get(clientId);if(s)disconnectRemoteVpn(s);sessions.delete(clientId);}
 function sessionFor(id){const s=sessions.get(id);if(!s)return null;if(!validateRemoteVpnSession(registry,s).success){disconnect(id);return null;}return s;}
 function observe({sourceId,targetId,sourceInterfaceId,targetInterfaceId,targetAddress}={}){
  if(sourceId===targetId)return unknown("same_endpoint","Équipements identiques");
  const a=endpoint(sourceId,sourceInterfaceId),b=endpoint(targetId,targetInterfaceId,targetAddress);
  if(!a||!b)return unknown("interface_unsupported","Interface IPv4 absente, ambiguë ou non prise en charge");
  if(!live(a.asset)||!live(b.asset))return blocked("device_down","Équipement hors service");
  if(a.ip.status!=="connected"||b.ip.status!=="connected")return blocked("interface_down","Interface réseau déconnectée");
  const ips=addresses(a,b),assets=registry.listAssets(),routers=assets.filter(x=>x.routerConfig&&x.networkCapabilities?.includes("ipv4-router"));
  const attached=(e,r,portId)=>registry.explorePhysicalPath(e.port.id,portId).connected;
  const netMatch=(e,i)=>i?.mode==="static"&&inside(e.ip.address,i.address,i.prefix);
  const on=(e,r,p)=>netMatch(e,r.routerConfig.interfaces?.[p]);
  // Identify protected destinations even when a cable or tunnel is down.
  const remote=routers.filter(r=>{
   const c=r.routerConfig.remoteVpn;return c&&on(a,r,c.wanPortId)&&on(b,r,c.lanPortId);
  });
  const site=[];
  for(const ra of routers)for(const rb of routers){
   if(ra.id===rb.id)continue;
   const ca=ra.routerConfig.siteVpn,cb=rb.routerConfig.siteVpn;
   if(ca&&cb&&on(a,ra,ca.lanPortId)&&on(b,rb,cb.lanPortId))site.push([ra,rb]);
  }
  if(remote.length+site.length>1)return unknown("ambiguous_route","Plusieurs chemins VPN possibles");
  if(remote.length){
   const r=remote[0],s=sessionFor(sourceId);
   if(!s||s.routerId!==r.id)return blocked("vpn_required","Connexion VPN requise","vpn-remote");
   return normalize(observeRemoteVpnPing(registry,s,targetId,ips),"vpn-remote");
  }
  if(site.length){const [ra,rb]=site[0];return normalize(observeSiteVpnPing(registry,ra.id,rb.id,sourceId,targetId,ips),"vpn-site");}
  // Direct routing must never authorize unsolicited WAN-to-private access.
  const candidates=[];
  for(const r of routers){
   const entries=Object.entries(r.routerConfig.interfaces??{});
   const from=entries.filter(([p,i])=>netMatch(a,i)&&attached(a,r,p));
   const to=entries.filter(([p,i])=>netMatch(b,i)&&attached(b,r,p));
   for(const [p,i] of from)for(const [q,j] of to)if(p!==q)candidates.push({r,i,j});
  }
  if(candidates.length>1)return unknown("ambiguous_route","Plusieurs routeurs possibles");
  if(candidates.length){
   const {r,i,j}=candidates[0];
   if(i.role==="wan"&&["lan","dmz"].includes(j.role))return blocked("private_access_denied","Accès direct WAN vers réseau privé interdit","routed");
   return normalize(observeRouterPing(registry,r.id,sourceId,targetId,ips),"routed");
  }
  const vlanSwitches=assets.filter(x=>x.vlanConfig);
  if(vlanSwitches.length){
   const l3=vlanSwitches.filter(x=>x.routingConfig&&[a,b].every(e=>x.ports.some(p=>eth(p)&&attached(e,x,p.id))));
   if(l3.length>1)return unknown("ambiguous_route","Plusieurs switchs L3 possibles");
   if(l3.length===1)return normalize(observeRegisteredInterVlanPing(registry,l3[0].id,sourceId,targetId,ips),"routed");
   const l2=observeRegisteredVlanPing(registry,sourceId,targetId,ips);
   if(l2.success)return normalize(l2,"local");
   // No fallback across a VLAN policy; direct simple L2 has no VLAN traversal.
   if(vlanSwitches.some(x=>[a,b].some(e=>x.ports.some(p=>eth(p)&&attached(e,x,p.id)))))return normalize(l2,"local");
   return unknown("unsupported_topology","Topologie VLAN mixte non prise en charge");
  }
  if(inside(a.ip.address,b.ip.address,b.ip.prefix)&&inside(b.ip.address,a.ip.address,a.ip.prefix))
   return normalize(observeEthernetNetworkPing(registry,sourceId,targetId,ips),"local");
  return unknown("unsupported_topology","Chemin réseau non déterminé");
 }
 function coreOptions(assetToNetworkId){
  const entries=Object.entries(assetToNetworkId??{}),inverse=new Map(entries.map(([a,n])=>[n,a]));
  if(inverse.size!==entries.length)throw Error("Correspondance réseau non injective");
  return {
   observeIpReachability(q){
    const sourceId=inverse.get(q.sourceId),targetId=inverse.get(q.targetId);
    if(!sourceId||!targetId||q.sourceAssetId!==sourceId||q.targetAssetId!==targetId)return unknown("mapping_invalid","Correspondance réseau incohérente");
    return observe({sourceId,targetId,targetAddress:q.targetAddress});
   },
   effectiveDnsServers({sourceId,sourceAssetId,configured}){
    const id=inverse.get(sourceId);
    if(!id||id!==sourceAssetId)return [];
    const s=sessionFor(id);
    return s?.dnsServers?.length?[...s.dnsServers,...configured.filter(x=>!s.dnsServers.includes(x))]:configured;
   }
  };
 }
 return {observe,connect,disconnect,coreOptions,getSession(id){const s=sessionFor(id);return s?{...s,dnsServers:[...s.dnsServers]}:null;}};
}
