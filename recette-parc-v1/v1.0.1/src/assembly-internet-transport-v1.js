/* Observations IPv4 aux frontières du parc. Les liens ne relaient aucune trame. */
import {ipv4ToInt} from "./r2d3-core.js?v=1.3.0";
import {internetPool,networkOf,publicIpv4,staticInternetPlan} from "./internet-addressing-v1.js";
import {observeAssemblyLayer2} from "./assembly-network-ethernet-v1.js?v=1.3.0";
import {observeWifiAttachment} from "./assembly-network-wifi-v1.js?v=1.3.0";
import {checkAssemblyConflicts,conflictFailure} from "./assembly-network-conflicts-v1.js?v=1.3.0";
import {validBoxInternetLanClient,validBoxInternetWan} from "./box-internet-v1.js?v=1.3.0";

const live=a=>a?.status==="En service";
const eq=(a,b)=>ipv4ToInt(a)!==null&&ipv4ToInt(a)===ipv4ToInt(b);
const inRange=(ip,network)=>!!network&&ipv4ToInt(ip)!==null&&ipv4ToInt(ip)>=network.first&&ipv4ToInt(ip)<=network.last;
export function overlappingNetworks(a,b){
 const left=networkOf(a?.address,a?.prefix),right=networkOf(b?.address,b?.prefix);
 return !!left&&!!right&&left.first<=right.last&&right.first<=left.last;
}
export const transportFailure=reason=>({status:"ok",success:false,reason});
const ambiguous=reason=>({status:"unavailable",success:false,reason});
const proof=(ip,domain,details={})=>({status:"ok",success:true,path:"internet",ip,domain,...details});

export function assemblyInterfaceIp(registry,{assetId,portId}){
 const a=registry.getAsset(assetId);
 if(a?.boxConfig){
  if(portId===a.boxConfig.ports.wanPortId&&a.boxConfig.mode==="router")return registry.getBoxWanEffective(assetId);
  if(portId===a.boxConfig.components.router.lanPortId&&a.boxConfig.mode==="router")return a.boxConfig.lan;
 }
 const iface=a?.routerConfig?.interfaces?.[portId];
 return iface?.mode==="static"?iface:registry.listAssetNetworkInterfaces(assetId).find(p=>p.id===portId)?.ipv4;
}

function validAccessAddress(ip,domain){
 const fixed=ip?.mode==="static";
 const assigned=fixed?staticInternetPlan(ip.address,ip.prefix):internetPool(domain);
 if(!assigned)return false;
 const bounds=networkOf(fixed?assigned.network:domain.network,fixed?assigned.prefix:domain.prefix);
 return ip?.prefix===(fixed?assigned.prefix:domain.prefix)&&inRange(ip.address,bounds)&&
  ipv4ToInt(ip.address)>bounds.first&&ipv4ToInt(ip.address)<bounds.last&&
  !eq(ip.address,assigned.gateway)&&eq(ip.gateway,assigned.gateway);
}

function publicOwners(registry,address){
 const owners=[];
 for(const a of registry.listAssets()){
  if(a.boxConfig){
   const portId=a.boxConfig.ports.wanPortId;
   if(eq(assemblyInterfaceIp(registry,{assetId:a.id,portId})?.address,address))owners.push({assetId:a.id,portId});
   continue;
  }
  for(const p of registry.listAssetNetworkInterfaces(a.id)){
   const iface=a.routerConfig?.interfaces[p.id];
   if(iface&&iface.role!=="wan")continue;
   if(eq(p.ipv4?.address,address))owners.push({assetId:a.id,portId:p.id});
  }
 }
 return owners;
}

export function publicDestination(registry,address){
 if(!publicIpv4(address))return [];
 return publicOwners(registry,address);
}

function boxWan(registry,a){
 const wan=registry.getBoxWanEffective(a.id);
 if(registry.usesExplicitInternet()){
  const portId=a.boxConfig.ports.wanPortId;
  const segment=observeAssemblyLayer2(registry,portId,portId);
  const points=registry.getInternet().ports.filter(p=>segment.sourcePorts?.includes(p.id));
  if(segment.status!=="ok"||segment.storm||points.length!==1)return transportFailure("Raccordement WAN de la box indisponible");
  return validAccessAddress({...wan,mode:a.boxConfig.wan.mode},points[0])?
   proof(wan,points[0].id,{boxId:a.id,mode:a.boxConfig.mode,wanPortId:portId}):transportFailure("Configuration WAN de la box invalide");
 }
 if(!validBoxInternetWan(wan)||!publicIpv4(wan?.address)||
    (a.boxConfig.wan.mode==="static"? !validAccessAddress(wan,a.boxConfig.wanDomain):
     a.boxConfig.wanDomain&&!validAccessAddress({...wan,mode:"dhcp"},a.boxConfig.wanDomain)))return transportFailure("Configuration WAN de la box invalide");
 return proof(wan,a.id,{boxId:a.id,mode:a.boxConfig.mode,wanPortId:a.boxConfig.ports.wanPortId});
}

function directAccess(registry,a,p,ip,domain){
 const points=registry.getInternet().ports.filter(point=>domain.sourcePorts.includes(point.id));
 const bridges=registry.listAssets().filter(b=>live(b)&&b.boxConfig?.mode==="bridge"&&domain.sourcePorts.includes(b.boxConfig.ports.lanPortIds[0]));
 if(registry.usesExplicitInternet()&&bridges.length){
  if(points.length!==1||bridges.length!==1)return transportFailure("Raccordement WAN Bridge indisponible");
  const bridge=bridges[0],mode=bridge.boxConfig.wan.mode;
  const wan=bridge.boxConfig.wan;
  if(ip.mode!==mode||mode==="static"&&(!eq(ip.address,wan.address)||ip.prefix!==wan.prefix||!eq(ip.gateway,wan.gateway)))
   return transportFailure("Configuration IPv4 du client incompatible avec le WAN Bridge");
  return validAccessAddress(ip,points[0])?proof(ip,points[0].id,{boxId:bridge.id,mode:"bridge"}):
   transportFailure("Adresse, préfixe ou passerelle WAN incorrects");
 }
 if(points.length+bridges.length>1)return ambiguous("Plusieurs accès Internet sur le segment");
 if(points.length){
  if(!validAccessAddress(ip,points[0]))return transportFailure("Adresse, préfixe ou passerelle WAN incorrects");
  return proof(ip,points[0].id);
 }
 if(bridges.length){
  if(!["ethernet-rj45","ethernet-fibre"].includes(p.type))return transportFailure("Client Ethernet requis en mode Bridge");
  const bridge=bridges[0],config=bridge.boxConfig;
  if(config.wanDomain&&config.wan.mode==="dhcp"){
   if(ip.mode!=="dhcp"||!validAccessAddress(ip,config.wanDomain))return transportFailure("Bail WAN Bridge absent ou incompatible");
   return proof(ip,bridge.id,{boxId:bridge.id,mode:"bridge"});
  }
  const uplink=boxWan(registry,bridge);
  if(!uplink.success)return uplink;
  if(!eq(ip.address,uplink.ip.address)||ip.prefix!==uplink.ip.prefix||!eq(ip.gateway,uplink.ip.gateway)||ip.mode!==bridges[0].boxConfig.wan.mode)
   return transportFailure("Configuration IPv4 du client incompatible avec le WAN Bridge");
  return proof(ip,uplink.domain,{boxId:uplink.boxId,mode:"bridge"});
 }
 return null;
}

function access(registry,endpoint,targetAddress,allowNat){
 const {assetId,portId}=endpoint;
 const a=registry.getAsset(assetId),p=a?.ports.find(p=>p.id===portId);
 const ip=assemblyInterfaceIp(registry,endpoint);
 if(!live(a)||!p||!ip?.address)return transportFailure("Interface hors service ou sans IPv4");
 if(a.boxConfig?.ports.wanPortId===portId)return boxWan(registry,a);
 if(p.type==="cellular"){
  const cell=a.cellularConfig?.[portId];
  return cell?.active&&cell.sim&&validAccessAddress(ip,cell)?proof(ip,portId,{medium:"cellular"}):
   transportFailure("Connexion mobile inactive ou sans attribution IPv4 valide");
 }
 const path=p.type==="wifi"?observeWifiAttachment(registry,assetId,portId):{success:true,endpoint:portId};
 if(!path.success)return {status:path.status,success:false,reason:path.reason};
 const domain=observeAssemblyLayer2(registry,path.endpoint,path.endpoint);
 if(!domain.success)return domain;
 if(checkAssemblyConflicts(registry,[endpoint]))return conflictFailure();
 const direct=directAccess(registry,a,p,ip,domain);
 if(direct)return direct;
 if(!allowNat)return transportFailure("Destination publique sans raccordement Internet effectif");
 if(!ip.gateway||inRange(targetAddress,networkOf(ip.address,ip.prefix)))return transportFailure("Aucun prochain saut vers Internet");
 const gateways=[];
 for(const gateway of registry.listAssets().filter(live)){
  const box=gateway.boxConfig;
  if(box?.mode==="router"&&domain.sourceBoxes.includes(gateway.id)&&eq(ip.gateway,box.lan.address)){
   gateways.push({gateway,portId:box.components.router.lanPortId,iface:box.lan});continue;
  }
  for(const [id,iface] of Object.entries(gateway.routerConfig?.interfaces??{})){
   if(iface.mode==="static"&&["lan","dmz"].includes(iface.role)&&domain.sourcePorts.includes(id)&&eq(ip.gateway,iface.address))
    gateways.push({gateway,portId:id,iface});
  }
 }
 if(gateways.length!==1)return gateways.length?ambiguous("Plusieurs passerelles locales") : transportFailure("Passerelle LAN inaccessible");
 const {gateway,portId:gatewayPort,iface}=gateways[0];
 if(!validBoxInternetLanClient(ip,iface)||checkAssemblyConflicts(registry,[{assetId:gateway.id,portId:gatewayPort}]))
  return transportFailure("Configuration LAN ou passerelle incorrecte");
 let uplink;
 if(gateway.boxConfig)uplink=boxWan(registry,gateway);
 else{
  // Sans route configurée, un choix WAN ambigu est conservé comme tel.
  const ports=Object.entries(gateway.routerConfig.interfaces).filter(([,i])=>i.role==="wan").map(([portId])=>portId);
  const routes=ports.map(portId=>access(registry,{assetId:gateway.id,portId},targetAddress,false)).filter(x=>x.success);
  uplink=routes.length===1?routes[0]:routes.length?ambiguous("Plusieurs sorties WAN utilisables"):transportFailure("Aucune sortie WAN utilisable");
 }
 if(!uplink.success)return uplink;
 if(overlappingNetworks(iface,uplink.ip))return ambiguous("Réseaux LAN et WAN chevauchants");
 return {...uplink,nextHop:{assetId:gateway.id,portId:gatewayPort,address:iface.address},
  nat:{internalAddress:ip.address,externalAddress:uplink.ip.address}};
}

export function observeInternetEgress(registry,source,targetAddress){
 if(!publicIpv4(targetAddress))return transportFailure("Destination Internet non publique");
 const route=access(registry,source,targetAddress,true);
 if(!route.success)return route;
 const owners=publicOwners(registry,route.ip.address);
 if(owners.length>1)return conflictFailure();
 if(inRange(targetAddress,networkOf(route.ip.address,route.ip.prefix)))return transportFailure("Destination vue sur le segment WAN local");
 return route;
}

export function observePublicTransport(registry,source,target,{icmp=false}={}){
 const to=assemblyInterfaceIp(registry,target);
 if(!publicIpv4(to?.address))return transportFailure("Destination Internet non publique");
 if(publicOwners(registry,to.address).length!==1)return conflictFailure();
 const receiver=registry.getAsset(target.assetId);
 if(icmp&&receiver?.routerConfig?.interfaces?.[target.portId]?.role==="wan"&&receiver.routerConfig.interfaces[target.portId].respondToPing!==true)
  return transportFailure("Réponse au ping WAN désactivée");
 const out=observeInternetEgress(registry,source,to.address);
 if(!out.success)return out;
 const inbound=access(registry,target,out.ip.address,false);
 if(!inbound.success)return inbound;
 if(out.domain===inbound.domain||inRange(out.ip.address,networkOf(to.address,to.prefix)))
  return transportFailure("Chemin de retour Internet non démontré");
 return {...out,returnAddress:out.nat?.internalAddress??out.ip.address,reason:"Trajet IPv4 Internet aller et retour démontré"};
}

export function observeCellularInternet(registry,assetId,portId){
 const a=registry.getAsset(assetId);
 if(!a?.ports.some(p=>p.id===portId&&p.type==="cellular"))return false;
 return access(registry,{assetId,portId},null,false).success;
}
