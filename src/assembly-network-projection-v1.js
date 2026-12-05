/* A2.2 : projection dérivée du registre, sans seconde topologie éditable. */
import {createEngine} from "./r2d3-core.js?v=1.3.0";
// Convention MAC historique des clients DHCP, stable par identifiant de port.
export const interfaceMacAddress=id=>{
 const n=Number(String(id).match(/\d+$/)?.[0]??0);
 return [2,0,1,(n>>>16)&255,(n>>>8)&255,n&255].map(x=>x.toString(16).padStart(2,"0").toUpperCase()).join("-");
};
export const interfaceObjectId=(assetId,portId)=>assetId+"/interface/"+portId;
export function projectAssemblyNetwork(registry,definition){
 const objects=[],links=[],mapping=[],deferred=[];
 const endpoints=new Map();
 for(const asset of registry.listAssets()){
  // Les équipements actifs d'infrastructure ont leurs propres moteurs.
  const capabilities=asset.networkCapabilities??[];
  const infrastructure=!!asset.boxConfig||capabilities.some(c=>/switch|router|routeur|routing|vlan|access-point|wifi-ap|box|stp/i.test(c));
  if(infrastructure)deferred.push({assetId:asset.id,reason:"active_infrastructure"});
  // Un service autonome possède une seule autorité de baux, indépendante
  // des interfaces physiques sur lesquelles il reçoit les requêtes.
  if((!infrastructure||capabilities.includes("inter-vlan-routing"))&&asset.dhcpServerConfig?.pools.length){
   objects.push({id:asset.id+"/dhcp-service",assetId:asset.id,kind:"dhcp-server",
    name:asset.name+" / DHCP",ports:[],config:{dhcpPools:asset.dhcpServerConfig.pools.map(({vlanNumber,...pool})=>pool),
    dhcpEnabled:asset.status==="En service"&&asset.dhcpServerConfig.enabled}});
  }
  // Un client de gestion logique par switch ou borne Wi-Fi.
  // Aucun câble fictif ni port physique supplémentaire dans le registre.
  if(!asset.boxConfig&&(capabilities.includes("vlan")||capabilities.includes("wifi-ap"))&&asset.managementConfig){
   const v=asset.managementConfig,id=interfaceObjectId(asset.id,"management"),portId=asset.id+"/management-port";
   const mac=registry.getAssetInterfaceMac?.(asset.id,"management")??asset.managementMacAddress??interfaceMacAddress(asset.id).replace(/^02-00-01-/,"02-00-02-");
   objects.push({id,assetId:asset.id,kind:"network-interface",name:asset.name+" / Gestion",
    ports:[{id:portId,type:"rj45"}],config:{macAddress:mac,
    ipv4:v.mode==="static"?{mode:"static",address:v.address,prefix:v.prefix,interfaceId:portId}:{mode:"dhcp",address:null,prefix:null,lease:null,interfaceId:portId},
    networkOptions:v.mode==="static"?{gateway:v.gateway??null,dns:[...(v.dns??[])]}:{gateway:null,dns:[]}}});
   mapping.push({objectId:id,assetId:asset.id,portId:"management",medium:"management",administrativeStatus:asset.status,configurationDeferred:false});
  }
  // Autorité LAN de la box dans le même Core ; aucun allocateur historique de session.
  if(asset.boxConfig?.lan.pools.length){
   const c=asset.boxConfig;
   objects.push({id:asset.id+"/box-lan-dhcp",assetId:asset.id,kind:"dhcp-server",name:asset.name+" / DHCP LAN",ports:[],config:{dhcpPools:c.lan.pools.map(({portId,...pool})=>pool),dhcpEnabled:asset.status==="En service"&&c.mode==="router"&&c.lan.dhcpEnabled}});
  }
  // WAN opérateur implicite : une seule adresse réservée par box, accessible sur LAN1 en bridge.
  if(asset.boxConfig?.wan.mode==="dhcp"){
   const wan=registry.getBoxWanEffective(asset.id);
   if(wan?.address&&wan.gateway)objects.push({id:asset.id+"/internet-dhcp",assetId:asset.id,kind:"dhcp-server",name:asset.name+" / DHCP Internet",ports:[],config:{dhcpPools:[{id:"internet-wan",start:wan.address,end:wan.address,prefix:wan.prefix,gateway:wan.gateway,dns:[...wan.dns],leaseSeconds:3600}],dhcpEnabled:asset.status==="En service"&&asset.boxConfig.mode==="bridge"}});
  }
  if(asset.dnsServerConfig){
   objects.push({id:asset.id+"/dns-service",assetId:asset.id,kind:"dns-server",
    name:asset.name+" / DNS",ports:[],config:{dnsZones:asset.dnsServerConfig.zones,
    dnsEnabled:asset.status==="En service"&&asset.dnsServerConfig.enabled}});
  }
  for(const port of registry.listAssetNetworkInterfaces(asset.id)){
   const id=interfaceObjectId(asset.id,port.id),v=port.ipv4;
   const config={macAddress:registry.getAssetInterfaceMac?.(asset.id,port.id)??port.macAddress??interfaceMacAddress(port.id)};
   if(v&&!infrastructure){
    config.ipv4=v.mode==="static"?{mode:"static",address:v.address,prefix:v.prefix,interfaceId:port.id}:
     {mode:"dhcp",address:null,prefix:null,lease:null,interfaceId:port.id};
    config.networkOptions=v.mode==="static"?{gateway:v.gateway??null,dns:[...(v.dns??[])]}:{gateway:null,dns:[]};
   }
   // Un serveur DHCP de routeur est projeté sur le port de sa plage,
   // jamais sur un objet commun qui relierait LAN, WAN et DMZ.
   const iface=asset.routerConfig?.interfaces?.[port.id];
   if(capabilities.includes("ipv4-router")&&asset.dhcpServerConfig&&
      iface?.mode==="static"&&["lan","dmz"].includes(iface.role)){
    const pools=asset.dhcpServerConfig.pools.filter(p=>p.portId===port.id)
     .map(({portId,...pool})=>pool);
    if(pools.length){
     config.dhcpPools=pools;
     config.dhcpEnabled=asset.status==="En service"&&asset.dhcpServerConfig.enabled;
    }
   }
   objects.push({id,assetId:asset.id,kind:"network-interface",name:asset.name+" / "+port.name,
    ports:[{id:port.id,type:port.type==="wifi"?"wifi":"rj45"}],config});
   mapping.push({objectId:id,assetId:asset.id,portId:port.id,medium:port.type,
    administrativeStatus:asset.status,physicalOccupied:port.type==="ethernet-rj45"&&!!port.connectedCableIds?.length,
    radioAssociation:port.type==="wifi"?"not_evaluated":null,configurationDeferred:infrastructure});
   if(port.type==="ethernet-rj45")endpoints.set(port.id,{objectId:id,portId:port.id});
  }
 }
 // Un objet passif par emplacement : pas de continuité entre deux slots.
 for(const item of [...registry.listWallOutlets(),...registry.listPanels()]){
  for(const slot of item.ports){
   const id=item.id+"/passive/"+slot.id;
   const ports=[slot.front,slot.back].map(p=>({id:p.id,type:"rj45"}));
   objects.push({id,kind:"passive-ethernet",name:item.name+" / "+slot.label,ports,config:{}});
   for(const p of ports)endpoints.set(p.id,{objectId:id,portId:p.id});
  }
 }
 for(const cable of registry.listCables()){
  if(cable.internalBoxId)continue;
  const a=endpoints.get(cable.ends[0]?.portId),b=endpoints.get(cable.ends[1]?.portId);
  if(a&&b&&cable.connectors.every(c=>c==="rj45-male"))links.push({id:cable.id,connected:true,endpoints:[a,b]});
 }
 const scenario={format:"r2d3-scenario",schemaVersion:1,scenarioId:definition.scenarioId+"/network",
  scenarioVersion:definition.scenarioVersion,capabilities:{network:true},objects,links};
 // Même validation que le moteur consommateur ; aucune commande ni état publié.
 createEngine(scenario);
 return {scenario,mapping,deferred,coverage:{physicalEthernet:true,ipReachability:false,wifiAssociation:false,services:false}};
}
