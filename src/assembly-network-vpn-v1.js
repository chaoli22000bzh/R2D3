/* A2.5.3 : adaptation des chemins Ethernet prouvés aux moteurs VPN historiques. */
import {connectRemoteVpn,validateRemoteVpnSession,disconnectRemoteVpn,observeRemoteVpnPing} from "./router-vpn-remote-v1.js";
import {observeSiteVpnPing} from "./router-vpn-site-v01.js";
import {observeAssemblyLayer2} from "./assembly-network-ethernet-v1.js?v=1.3.0";
import {checkAssemblyConflicts} from "./assembly-network-conflicts-v1.js?v=1.3.0";
const fail=(code,message)=>({success:false,status:"ok",code,message});
export function createAssemblyVpn(registry){
 const sessions=new Map(),selected=new Map();
 const view={
  getAsset(id){const a=registry.getAsset(id);return a&&selected.has(id)?{...a,ports:a.ports.filter(p=>p.id===selected.get(id))}:a;},
  explorePhysicalPath(from,to){return {connected:observeAssemblyLayer2(registry,from,to).success};},
  getVpnEpoch:id=>registry.getVpnEpoch(id),
  getVpnAccountEpoch:(id,user)=>registry.getVpnAccountEpoch(id,user)
 };
 const endpoint=(assetId,portId)=>{
  const a=registry.getAsset(assetId),p=a?.ports.find(p=>p.id===portId&&p.type==="ethernet-rj45");
  const ip=registry.listAssetNetworkInterfaces(assetId)?.find(p=>p.id===portId)?.ipv4;
  return p&&ip?.address?{assetId,portId,ip}:null;
 };
 const select=(...ends)=>{selected.clear();for(const e of ends)selected.set(e.assetId,e.portId);};
 const conflict=(...ends)=>checkAssemblyConflicts(registry,ends);
 const addresses=(...ends)=>Object.fromEntries(ends.map(e=>[e.assetId,e.ip]));
 const routerEnds=(id,cfg)=>[{assetId:id,portId:cfg.wanPortId},{assetId:id,portId:cfg.lanPortId}];
 function connect(q){
  const e=endpoint(q.clientId,q.clientPortId),cfg=registry.getAsset(q.routerId)?.routerConfig?.remoteVpn;
  if(!e||!cfg)return fail("vpn_missing","Interface cliente ou VPN absent");
  select(e);
  if(conflict(e,...routerEnds(q.routerId,cfg)))return fail("ip_conflict","Conflit IPv4");
  const result=connectRemoteVpn(view,q.routerId,q.clientId,addresses(e),q);
  if(result.success){
   const old=sessions.get(q.clientId);if(old)disconnectRemoteVpn(old.session);
   sessions.set(q.clientId,{session:result.session,portId:e.portId,sourceIp:JSON.stringify(e.ip)});
   return {success:true,session:{...result.session,dnsServers:[...result.session.dnsServers]}};
  }
  return result;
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
  if(!valid.success)return valid;
  const e=endpoint(clientId,entry.portId),cfg=registry.getAsset(entry.session.routerId)?.routerConfig?.remoteVpn;
  if(!e||!cfg||JSON.stringify(e.ip)!==entry.sourceIp||!view.explorePhysicalPath(e.portId,cfg.wanPortId).connected||conflict(e,...routerEnds(entry.session.routerId,cfg)))return fail("network_down","Accès VPN interrompu");
  return {success:true,entry,e,cfg};
 }
 function status(clientId){
  const c=current(clientId);
  return c.success?{success:true,connected:true,session:{...c.entry.session,dnsServers:[...c.entry.session.dnsServers]}}:{...c,connected:false};
 }
 function remote(q){
  const c=current(q.clientId),t=endpoint(q.targetId,q.targetPortId);
  if(!c.success)return c;
  if(!t||t.assetId===q.clientId)return fail("target_missing","Interface distante absente");
  select(c.e,t);
  if(conflict(t,...routerEnds(c.entry.session.routerId,c.cfg)))return fail("ip_conflict","Conflit IPv4");
  if(!view.explorePhysicalPath(t.portId,c.cfg.lanPortId).connected)return fail("network_down","LAN distant inaccessible");
  return observeRemoteVpnPing(view,c.entry.session,t.assetId,addresses(c.e,t));
 }
 function site(q){
  const s=endpoint(q.sourceId,q.sourcePortId),t=endpoint(q.targetId,q.targetPortId);
  const a=registry.getAsset(q.routerAId)?.routerConfig?.siteVpn,b=registry.getAsset(q.routerBId)?.routerConfig?.siteVpn;
  if(!s||!t||!a||!b)return fail("vpn_missing","Interfaces ou tunnels absents");
  select(s,t);
  if(conflict(s,t,...routerEnds(q.routerAId,a),...routerEnds(q.routerBId,b)))return fail("ip_conflict","Conflit IPv4");
  return observeSiteVpnPing(view,q.routerAId,q.routerBId,s.assetId,t.assetId,addresses(s,t));
 }
 // Le chemin VPN est observé sans créer de session ni de tunnel artificiel.
 function reach(source,target){
  const entry=sessions.get(source.assetId);
  if(entry&&entry.portId===source.portId){
   const result=remote({clientId:source.assetId,targetId:target.assetId,targetPortId:target.portId});
   if(result.success)return result;
  }
  const routers=registry.listAssets().filter(a=>a.routerConfig?.siteVpn?.enabled);
  for(const a of routers)for(const b of routers){
   if(a.id===b.id)continue;
   const result=site({routerAId:a.id,routerBId:b.id,sourceId:source.assetId,sourcePortId:source.portId,targetId:target.assetId,targetPortId:target.portId});
   if(result.success)return result;
  }
  return null;
 }
 function effectiveDns(source,configured){
  const entry=sessions.get(source.assetId);
  if(!entry||entry.portId!==source.portId||!current(source.assetId).success)return configured;
  return [...entry.session.dnsServers];
 }
 return {connect,disconnect,status,remote,site,reach,effectiveDns};
}
