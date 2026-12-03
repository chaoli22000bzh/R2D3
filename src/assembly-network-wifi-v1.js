/* A2.4.5a : association explicite, distincte du profil Wi-Fi et de l'IPv4.
 * Le registre clientWifi conserve le choix de borne ; aucune association
 * n'est créée par une lecture, aucun calcul de couverture sans coordonnées.
 */
import {associateWifiClient} from "./wifi-ap-v1.js?v=1.3.0";
const failure=(code,message)=>({success:false,code,message});
export function observeWifiAssociation(registry,assetId,portId){
 const client=registry.getAsset(assetId),port=registry.listAssetNetworkInterfaces(assetId).find(p=>p.id===portId);
 if(!client||port?.type!=="wifi"||client.wifiConfig||client.boxConfig)return failure("invalid_client","Interface Wi-Fi cliente requise.");
 if(client.status!=="En service")return failure("client_offline","Équipement hors service.");
 const config=port.clientWifi,selection=config?.association;
 if(!selection)return failure("not_associated","Client non associé.");
 const ap=registry.getAsset(selection.apId),ssid=ap?.wifiConfig?.ssids.find(s=>s.id===selection.ssidId);
 if(!ssid||ssid.name!==config.ssid)return failure("ssid_unavailable","Réseau Wi-Fi non disponible.");
 return associateWifiClient(registry,{apId:selection.apId,ssidId:selection.ssidId,password:config.password,bands:[selection.band],security:[config.security]});
}
export function connectAssemblyWifi(registry,assetId,portId,apId,ssidId){
 const client=registry.getAsset(assetId),port=registry.listAssetNetworkInterfaces(assetId).find(p=>p.id===portId);
 if(!client||port?.type!=="wifi"||client.wifiConfig||client.boxConfig)return failure("invalid_client","Interface Wi-Fi cliente requise.");
 if(client.status!=="En service")return failure("client_offline","Équipement hors service.");
 const config=port.clientWifi;
 const ssid=registry.getAsset(apId)?.wifiConfig?.ssids.find(s=>s.id===ssidId);
 if(!config||!ssid||ssid.name!==config.ssid)return failure("ssid_unavailable","SSID configuré et réseau sélectionné différents.");
 // Capacités radio par défaut du moteur historique, faute de profil radio
 // client raccordé. Ne pas présumer une compatibilité 6 GHz.
 const result=associateWifiClient(registry,{apId,ssidId,password:config.password,security:[config.security]});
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
