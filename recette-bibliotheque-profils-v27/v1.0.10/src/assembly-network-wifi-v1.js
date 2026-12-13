/* A2.4.5a : association explicite, distincte du profil Wi-Fi et de l'IPv4.
 * Le registre clientWifi conserve le choix de borne ; aucune association
 * n'est créée par une lecture, aucun calcul de couverture sans coordonnées.
 */
import {associateWifiClient} from "./wifi-ap-v1.js?v=1.3.0";
import {hasCompatibleEthernetPath,supportsUntaggedWifiPeer} from "./assembly-network-ethernet-v1.js";
const failure=(code,message)=>({success:false,code,message});
// Réutiliser la négociation radio historique via la projection de la borne interne.
const apView=a=>a?.boxConfig?{...a,networkCapabilities:["wifi-ap"],wifiConfig:{assetId:a.id,...a.boxConfig.wifi,enabled:a.boxConfig.mode==="router"&&a.boxConfig.wifi.enabled}}:a;
const radioRegistry=registry=>({getAsset:id=>apView(registry.getAsset(id))});
export function observeWifiAssociation(registry,assetId,portId){
 const client=registry.getAsset(assetId),port=registry.listAssetNetworkInterfaces(assetId).find(p=>p.id===portId);
 if(!client||port?.type!=="wifi"||client.wifiConfig||client.boxConfig)return failure("invalid_client","Interface Wi-Fi cliente requise.");
 if(client.status!=="En service")return failure("client_offline","Équipement hors service.");
 const config=port.clientWifi,selection=config?.association;
 if(!selection)return failure("not_associated","Client non associé.");
 const ap=apView(registry.getAsset(selection.apId)),ssid=ap?.wifiConfig?.ssids.find(s=>s.id===selection.ssidId);
 if(!ssid||ssid.name!==config.ssid)return failure("ssid_unavailable","Réseau Wi-Fi non disponible.");
 return associateWifiClient(radioRegistry(registry),{apId:selection.apId,ssidId:selection.ssidId,password:config.password,bands:[selection.band],security:[config.security]});
}
export function connectAssemblyWifi(registry,assetId,portId,apId,ssidId){
 const client=registry.getAsset(assetId),port=registry.listAssetNetworkInterfaces(assetId).find(p=>p.id===portId);
 if(!client||port?.type!=="wifi"||client.wifiConfig||client.boxConfig)return failure("invalid_client","Interface Wi-Fi cliente requise.");
 if(client.status!=="En service")return failure("client_offline","Équipement hors service.");
 const config=port.clientWifi;
 const ssid=apView(registry.getAsset(apId))?.wifiConfig?.ssids.find(s=>s.id===ssidId);
 if(!config||!ssid||ssid.name!==config.ssid)return failure("ssid_unavailable","SSID configuré et réseau sélectionné différents.");
 // Capacités radio par défaut du moteur historique, faute de profil radio
 // client raccordé. Ne pas présumer une compatibilité 6 GHz.
 const result=associateWifiClient(radioRegistry(registry),{apId,ssidId,password:config.password,security:[config.security]});
 if(!result.success)return result;
 const saved=registry.setAssetClientWifi(assetId,portId,{ssid:config.ssid,security:config.security,password:config.password,association:{apId,ssidId,band:result.band}});
 return saved.success?{...saved,association:result}:saved;
}
export function disconnectAssemblyWifi(registry,assetId,portId){
 const port=registry.listAssetNetworkInterfaces(assetId).find(p=>p.id===portId);
 if(port?.type!=="wifi")return failure("invalid_client","Interface Wi-Fi cliente requise.");
 if(!port.clientWifi?.association)return {success:true,code:"already_disconnected"};
 const {association,...config}=port.clientWifi;
 return registry.setAssetClientWifi(assetId,portId,config);
}

// A2.4.5b : identifier le véritable point d'entrée L2 du SSID.
// L'association radio n'est pas une preuve de transport Ethernet.
export function observeWifiAttachment(registry,assetId,portId){
 const association=observeWifiAssociation(registry,assetId,portId);
 const fail=(code,reason,status="ok")=>({status,success:false,code,reason});
 if(!association.success)return fail(association.code,association.message);
 const ap=registry.getAsset(association.apId);
 if(ap.boxConfig)return {status:"ok",success:true,code:"path_ok",association,endpoint:{asset:ap,vlanId:"box-lan"}};
 const ssid=ap.wifiConfig.ssids.find(s=>s.id===association.ssidId);
 const uplinks=ap.ports.filter(p=>["ethernet-rj45","ethernet-fibre"].includes(p.type));
 if(uplinks.length!==1)return fail("unsupported_ap_ports","Un unique port Ethernet montant est requis.","unavailable");
 const peers=[];
 for(const a of registry.listAssets())if(a.id!==ap.id)for(const p of a.ports.filter(p=>["ethernet-rj45","ethernet-fibre"].includes(p.type))){
  if(hasCompatibleEthernetPath(registry,uplinks[0],p))peers.push({asset:a,port:p});
 }
 if(!peers.length)return fail("link_down","Liaison montante interrompue.");
 if(peers.length!==1)return fail("ambiguous_path","Plusieurs ports montants candidats.","unavailable");
 const {asset,port}=peers[0];
 if(asset.status!=="En service")return fail("offline","Équipement montant hors service.");
 if(ssid.vlanNumber==null){
  if(!supportsUntaggedWifiPeer(asset,port))
   return fail("untagged_uplink_not_evaluated","Transport non étiqueté non pris en charge sur ce port.","unavailable");
  const config=asset.vlanConfig?.ports[port.id];
  const vlan=config?.mode==="access"?asset.vlanConfig.vlans.find(v=>v.id===config.vlanId):null;
  return {status:"ok",success:true,code:"path_ok",association,vlanNumber:vlan?.number??null,endpoint:{asset:ap,vlanId:"radio-untagged"}};
 }
 if(!asset.vlanConfig||!asset.networkCapabilities?.includes("ethernet-switching"))return fail("uplink_not_evaluated","Transport VLAN étiqueté non raccordé.","unavailable");
 if(!Number.isInteger(ssid.vlanNumber))return fail("ssid_vlan_missing","Aucun VLAN affecté au SSID.","unavailable");
 const config=asset.vlanConfig.ports[port.id],vlan=asset.vlanConfig.vlans.find(v=>v.number===ssid.vlanNumber);
 if(config?.mode!=="trunk")return fail("trunk_required","Port montant Trunk requis.");
 if(!vlan)return fail("vlan_missing","VLAN du SSID absent.");
 if(!config.allowedVlanIds.includes(vlan.id))return fail("vlan_blocked","VLAN du SSID non autorisé sur le Trunk.");
 return {status:"ok",success:true,code:"path_ok",association,vlanNumber:vlan.number,endpoint:{asset,vlanId:vlan.id}};
}
