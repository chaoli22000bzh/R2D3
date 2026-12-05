/* R2D3 box Internet : chemin LAN -> routeur -> WAN avec PAT sortant V1.
 * Infrastructure opérateur implicite ; aucun câble WAN ni FAI matériel.
 * Clients DHCP issus du Core partagé ; endpoints Internet explicitement fournis
 * par le scénario, jamais supposés répondre.
 */
import {createBoxLanDhcpSession} from "./box-lan-dhcp-v1.js?dhcp-sync-v1=1";
import {createEngine} from "./r2d3-core.js";
import {ethernetPortReachable} from "./ethernet-switching-v1.js?dhcp-wired-v1=1";
const fail=(code,message)=>({success:false,code,message});
const ipNumber=v=>{
 if(typeof v!=="string"||!/^\d{1,3}(\.\d{1,3}){3}$/.test(v))return null;
 const octets=v.split(".").map(Number);
 return octets.some(x=>x>255)?null:octets.reduce((n,x)=>((n*256+x)>>>0),0);
};
const sameSubnet=(a,b,prefix)=>{
 const x=ipNumber(a),y=ipNumber(b);
 return x!==null&&y!==null&&Number.isInteger(prefix)&&prefix>=1&&prefix<=30&&
  (x&((0xffffffff<<(32-prefix))>>>0))===(y&((0xffffffff<<(32-prefix))>>>0));
};
const ports={http:80,https:443,dns:53};
const clone=x=>JSON.parse(JSON.stringify(x));
/* Validations communes, sans acquisition DHCP ni translation de ports. */
export function validBoxInternetWan(wan){
 return !!wan&&ipNumber(wan.address)!==null&&ipNumber(wan.gateway)!==null&&sameSubnet(wan.address,wan.gateway,wan.prefix);
}
export function validBoxInternetLanClient(configured,lan){
 if(!configured||!lan||!sameSubnet(configured.address,lan.address,lan.prefix))return false;
 const prefix=lan.prefix,router=lan.address,address=ipNumber(configured.address);
 const mask=(0xffffffff<<(32-prefix))>>>0;
 const network=(ipNumber(router)&mask)>>>0,broadcast=(network|(~mask>>>0))>>>0;
 return configured.prefix===prefix&&configured.gateway===router&&address!==network&&address!==broadcast&&address!==ipNumber(router);
}
export function validBoxInternetService(s){
 return !!s&&typeof s.id==="string"&&!!s.id&&ipNumber(s.address)!==null&&Object.hasOwn(ports,s.kind)&&typeof s.available==="boolean";
}

export function createBoxInternetSession({registry,boxId,clients=[],services=[]}={}){
 const box=registry?.getAsset?.(boxId);
 if(!box?.boxConfig)return fail("box_missing","Box introuvable.");
 if(box.status!=="En service")return fail("box_offline","Box hors service.");
 if(box.boxConfig.mode==="bridge")return fail("bridge_mode","Routage et PAT sortant désactivés en mode bridge.");
 if(!registry.getBoxWanEffective)return fail("wan_missing","Adressage WAN non disponible.");
 const lan=createBoxLanDhcpSession({registry,boxId,clients});
 if(!lan.success)return lan;
 if(!Array.isArray(services)||services.some(s=>!s||typeof s.id!=="string"||
   !s.id||ipNumber(s.address)===null||!["http","https","dns"].includes(s.kind)||
   typeof s.available!=="boolean"))
   return fail("service_catalog","Services Internet invalides.");
 const keys=services.map(s=>s.address+":"+s.kind);
 if(new Set(keys).size!==keys.length)return fail("service_duplicate","Services Internet ambigus.");
 const nat=new Map();
 let nextPort=40000;
 function request({clientId,interfaceId,targetAddress,service="http",sourcePort=50000}={}){
  const current=registry.getAsset(boxId);
  if(!current||current.status!=="En service")return fail("box_offline","Box hors service.");
  if(current.boxConfig.mode==="bridge")return fail("bridge_mode","Routage et PAT sortant désactivés en mode bridge.");
  const wan=registry.getBoxWanEffective(boxId);
  if(!validBoxInternetWan(wan))
    return fail("wan_invalid","WAN sans IPv4/passerelle valide.");
  if(JSON.stringify(current.boxConfig.wan)!==JSON.stringify(box.boxConfig.wan)||
     JSON.stringify(current.boxConfig.lan)!==JSON.stringify(box.boxConfig.lan))
    return fail("out_of_sync","Configuration de la box modifiée : recréer la session.");
  if(!["http","https","dns"].includes(service)||ipNumber(targetAddress)===null||
     !Number.isInteger(sourcePort)||sourcePort<1024||sourcePort>65535)
    return fail("request_invalid","Destination, service ou port source invalide.");
  const client=registry.getAsset(clientId);
  if(!client||client.status!=="En service")return fail("client_offline","Client hors service.");
  const matches=lan.clients.filter(x=>x.assetId===clientId&&(!interfaceId||x.portId===interfaceId));
  if(matches.length!==1)return fail(matches.length?"ambiguous_interface":"client_missing",
   "Interface du client absente ou ambiguë.");
  const admission=matches[0];
  const configured=client.interfaceIpv4?.[admission.portId];
  let obtained;
  if(configured?.mode==="static"){
   // Une IPv4 fixe ne déclenche jamais DHCP, ni sur cette interface,
   // ni sur les autres interfaces de l'équipement.
   const connected=lan.checkClient(clientId,admission.portId);
   if(!connected.success)return connected;
   if(!validBoxInternetLanClient(configured,current.boxConfig.lan))
    return fail("client_network","Adresse IPv4 fixe, préfixe ou passerelle incompatibles avec le LAN de la box.");
   obtained={address:configured.address,prefix:configured.prefix,
    gateway:configured.gateway,code:"static"};
  }else{
   // Seuls les clients DHCP passent par le moteur DHCP commun.
   const persisted=current.boxConfig.dhcpState?.clients??[];
   for(const peer of lan.clients){
    if(peer.assetId===clientId&&peer.portId===admission.portId)continue;
    const prior=registry.getAsset(peer.assetId)?.interfaceIpv4?.[peer.portId];
    if(prior?.mode!=="dhcp"||!prior.address||prior.address.startsWith("169.254."))continue;
    if(persisted.some(c=>c.assetId===peer.assetId&&c.portId===peer.portId))continue;
    const repaired=lan.request(peer.assetId,peer.portId);
    if(!repaired.success)return repaired;
   }
   obtained=lan.request(clientId,admission.portId);
   if(!obtained.success)return obtained;
   if(!sameSubnet(obtained.address,current.boxConfig.lan.address,current.boxConfig.lan.prefix)||
      obtained.gateway!==current.boxConfig.lan.address||
      !["lease","lease-retained"].includes(obtained.code))
    return fail("client_network","Client sans adresse LAN et passerelle DHCP valides.");
  }
  // Un PC peut disposer simultanément de RJ45 et de Wi-Fi : seul le
  // support choisi pour cette session doit servir à valider son accès.
  if(admission.medium==="ethernet"){
   const cp=client.ports.filter(p=>p.type==="ethernet-rj45");
   const linked=cp.flatMap(port=>current.boxConfig.ports.lanPortIds.filter(p=>
     ethernetPortReachable(registry,port.id,p)).map(lanPortId=>({port,lanPortId})));
   if(linked.length!==1)
    return fail(linked.length?"ambiguous_lan":"link_down",
     linked.length?"Plusieurs ports Ethernet du PC sont raccordés au LAN.":"PC non raccordé au LAN.");
  }
  const endpoint=services.find(s=>s.address===targetAddress&&s.kind===service);
  if(!endpoint)return fail("service_unknown","Aucun service Internet simulé à cette destination.");
  if(!endpoint.available)return fail("service_offline","Service Internet simulé arrêté.");
  const key=[clientId,admission.portId,obtained.address,sourcePort,targetAddress,service].join("|");
  if(!nat.has(key))nat.set(key,nextPort++);
  const externalPort=nat.get(key);
  return {success:true,code:"internet_service_reached",clientId,interfaceId:admission.portId,service,
    target:{id:endpoint.id,address:targetAddress,port:ports[service]},
    route:{gateway:obtained.gateway,wanGateway:wan.gateway},
    nat:{protocol:service==="dns"?"udp":"tcp",internalAddress:obtained.address,
      internalPort:sourcePort,externalAddress:wan.address,externalPort},
    reason:"Service distant atteint par routage IPv4 et PAT sortant simulés."};
 }
 return {success:true,code:"internet_session",boxId,
  request,lanSession:lan,listNat:()=>[...nat].map(([key,externalPort])=>({key,externalPort}))};
}

/* Accès Internet en mode bridge : passage logique strict LAN 1 <-> WAN.
 * L'IPv4 du PC est une configuration explicite du scénario, sans DHCP de box,
 * sans adresse inventée et sans traduction NAT/PAT.
 */
export function createBoxBridgeInternetSession({registry,boxId,clients=[],services=[]}={}){
 const box=registry?.getAsset?.(boxId);
 if(!box?.boxConfig)return fail("box_missing","Box introuvable.");
 if(box.status!=="En service")return fail("box_offline","Box hors service.");
 if(box.boxConfig.mode!=="bridge")return fail("router_mode","La box doit être en mode Bridge.");
 if(!Array.isArray(clients)||clients.length!==1||!clients[0]?.assetId)
  return fail("clients_invalid","Indiquer un seul PC ou routeur sur LAN 1.");
 if(!Array.isArray(services)||services.some(s=>!s||typeof s.id!=="string"||!s.id||
    ipNumber(s.address)===null||!["http","https","dns"].includes(s.kind)||
    typeof s.available!=="boolean"))
  return fail("service_catalog","Services Internet invalides.");
 if(new Set(services.map(s=>s.address+":"+s.kind)).size!==services.length)
  return fail("service_duplicate","Services Internet ambigus.");
 const {assetId:clientId}=clients[0];
 const firstWan=registry.getBoxWanEffective?.(boxId);
 const firstLan1=box.boxConfig.ports.lanPortIds[0];
 const wanMode=box.boxConfig.wan.mode;
 const coreServerId=boxId+"/internet-dhcp",corePoolId="internet-wan",clientPortId="bridge-client";
 let dhcpCore=null,dhcpMac=null;
 if(wanMode==="dhcp"&&(!firstWan?.address||!firstWan?.gateway||!Array.isArray(firstWan.dns)))
  return fail("wan_invalid","Attribution WAN Internet indisponible.");
 function initializeDhcp(port){
  const mac=registry.getAssetInterfaceMac(clientId,port.id);
  if(!mac)return fail("missing_mac","Interface sans adresse MAC dans le registre.");
  if(dhcpCore&&dhcpMac===mac)return {success:true};
  try{
   dhcpCore=createEngine({format:"r2d3-scenario",schemaVersion:1,
    scenarioId:"bridge-internet-"+boxId,scenarioVersion:"1.0.0",
    capabilities:{network:true},
    objects:[
     {id:coreServerId,kind:"ethernet-endpoint",name:"DHCP Internet virtuel",
      ports:[{id:"internet-port",type:"rj45"}],
      config:{dhcpEnabled:true,dhcpPools:[{id:corePoolId,
       start:firstWan.address,end:firstWan.address,prefix:firstWan.prefix,
       gateway:firstWan.gateway,dns:[...firstWan.dns],leaseSeconds:3600}]}},
     {id:clientId,kind:"pc-windows",name:"Client LAN 1 du bridge",
      ports:[{id:clientPortId,type:"rj45"}],
      config:{macAddress:mac,ipv4:{interfaceId:clientPortId,mode:"dhcp",
       address:null,prefix:null,lease:null},
       networkOptions:{gateway:null,dns:[]}}}
    ],
    links:[{id:"internet-bridge-link",kind:"ethernet-cable",connected:true,
     endpoints:[{objectId:clientId,portId:clientPortId},
       {objectId:coreServerId,portId:"internet-port"}]}]});
  }catch(error){return fail("dhcp_core_invalid",error.message);}
  dhcpMac=mac;
  return {success:true};
 }
 if(wanMode==="dhcp"){
  const initialPorts=(registry.getAsset(clientId)?.ports??[]).filter(p=>p.type==="ethernet-rj45"&&registry.explorePhysicalPath(p.id,firstLan1).connected);
  if(initialPorts.length===1){const result=initializeDhcp(initialPorts[0]);if(!result.success)return result;}
 }

 function request({clientId:requestedId=clientId,targetAddress,service="http",
   sourcePort=50000,clientIpv4}={}){
  const current=registry.getAsset(boxId);
  if(!current||current.status!=="En service")return fail("box_offline","Box hors service.");
  if(current.boxConfig.mode!=="bridge")return fail("bridge_mode_changed","Box repassée en mode Routeur.");
  if(requestedId!==clientId)return fail("client_missing","Client absent de la session Bridge.");
  const wan=registry.getBoxWanEffective?.(boxId);
  if(!wan||ipNumber(wan.address)===null||ipNumber(wan.gateway)===null||
      !sameSubnet(wan.address,wan.gateway,wan.prefix))
   return fail("wan_invalid","WAN sans adressage valide.");
  if(JSON.stringify(wan)!==JSON.stringify(firstWan))
   return fail("out_of_sync","Adressage WAN modifié : recréer la session.");
  if(!["http","https","dns"].includes(service)||ipNumber(targetAddress)===null||
      !Number.isInteger(sourcePort)||sourcePort<1024||sourcePort>65535)
   return fail("request_invalid","Service, destination ou port source invalide.");
  const client=registry.getAsset(clientId);
  if(!client||client.status!=="En service"||client.id===boxId)
   return fail("client_offline","PC ou routeur absent ou hors service.");
  const cp=client.ports.filter(p=>p.type==="ethernet-rj45");
  if(!cp.length)return fail("client_port","Équipement sans port Ethernet.");
  const matches=cp.flatMap(port=>current.boxConfig.ports.lanPortIds.filter(id=>
    registry.explorePhysicalPath(port.id,id).connected).map(lanPortId=>({port,lanPortId})));
  if(matches.length!==1)return fail(matches.length?"ambiguous_lan":"link_down",
    matches.length?"Plusieurs raccordements Ethernet vers la box.":"Aucun lien LAN valide.");
  if(matches[0].lanPortId!==firstLan1)
   return fail("bridge_port_inactive","Seul LAN 1 est actif en mode Bridge.");
  let assigned;
  if(wanMode==="dhcp"){
   if(clientIpv4?.mode==="static" || clientIpv4?.address)
    return fail("client_mode","Le WAN est en DHCP : le PC doit utiliser DHCP.");
   const initialized=initializeDhcp(matches[0].port);
   if(!initialized.success)return initialized;
   const snap=dhcpCore.getSnapshot();
   const response=dhcpCore.dispatch({commandVersion:1,
    id:"bridge-wan-dhcp-"+(snap.revision+1),type:"dhcp.request",targetId:clientId,
    params:{serverId:coreServerId,poolId:corePoolId}});
   if(response.status!=="applied")
    return fail("dhcp_core_rejected",response.message||response.code||"Requête DHCP refusée.");
   const updated=dhcpCore.getSnapshot(),ipv4=updated.objectsById[clientId].config.ipv4;
   const status=updated.runtime?.[clientId]?.dhcpStatus;
   if(!["lease","lease-retained"].includes(status)||!ipv4.lease)
    return fail("dhcp_unavailable","Aucun bail DHCP Internet attribué.");
   assigned={mode:"dhcp",address:ipv4.address,prefix:ipv4.prefix,
    gateway:updated.objectsById[clientId].config.networkOptions.gateway,
    dns:[...updated.objectsById[clientId].config.networkOptions.dns],
    lease:clone(ipv4.lease)};
  }else{
   if(clientIpv4?.mode==="dhcp")
    return fail("client_mode","Le WAN est statique : configure le PC manuellement.");
   if(!clientIpv4||ipNumber(clientIpv4.address)===null||
      !Number.isInteger(clientIpv4.prefix)||clientIpv4.prefix<1||clientIpv4.prefix>30||
      ipNumber(clientIpv4.gateway)===null)
    return fail("client_ipv4_invalid","Configuration IPv4 statique du client invalide.");
   assigned={mode:"static",...clientIpv4};
  }
  if(assigned.prefix!==wan.prefix||
     !sameSubnet(assigned.address,wan.address,wan.prefix)||
     assigned.address!==wan.address||assigned.address===wan.gateway||
     assigned.gateway!==wan.gateway)
   return fail("client_network","Le PC doit utiliser l'adresse WAN, son préfixe et sa passerelle.");
  if(!Array.isArray(assigned.dns)||assigned.dns.length!==wan.dns.length||
      assigned.dns.some((x,i)=>ipNumber(x)===null||x!==wan.dns[i]))
   return fail("client_dns","Les DNS du client doivent correspondre aux DNS WAN.");
  const endpoint=services.find(s=>s.address===targetAddress&&s.kind===service);
  if(!endpoint)return fail("service_unknown","Service Internet simulé inconnu.");
  if(!endpoint.available)return fail("service_offline","Service Internet simulé arrêté.");
  return {success:true,code:"bridge_internet_service_reached",clientId,service,
    target:{id:endpoint.id,address:targetAddress,port:ports[service]},
    client:{...assigned,sourcePort},
    route:{gateway:assigned.gateway,wanGateway:wan.gateway,lanPortId:firstLan1},
    nat:null,reason:"Service Internet atteint par passage LAN 1 vers WAN sans routage ni NAT/PAT de la box."};
 }
 return {success:true,code:"bridge_internet_session",boxId,request,
  get dhcpEngine(){return dhcpCore;},listNat:()=>[]};
}
