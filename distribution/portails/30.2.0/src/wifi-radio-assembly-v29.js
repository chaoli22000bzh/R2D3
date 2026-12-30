/* Raccordement des moteurs historiques à un instantané du parc assemblé.
 * Calculs en lecture seule. La mutation réelle passe exclusivement par assembly.dispatch.
 * Les coordonnées ne sont jamais injectées dans le moteur IPv4/DHCP. */
import {createAssetRegistry} from "./asset-profiles.js";
import {radioCoverageAt,radioSampleGrid} from "./radio-coverage-core-v1.js";
import {WIFI_CHANNEL_PROFILE,diagnoseWifiChannels} from "./wifi-channel-diagnostic-v1.js";
import {resolveWifiAutoChannels} from "./wifi-auto-channel-v1.js";
import {effectiveWifiRadios} from "./wifi-radio-config-v1.js";
import {updateWifiRoaming} from "./wifi-roaming-v1.js";
import {connectAssemblyWifi,observeWifiAttachment} from "./assembly-network-wifi-v1.js";
import {observeAssemblyLayer2} from "./assembly-network-ethernet-v1.js";
import {RADIO_PLANS_V29,radioSite} from "./wifi-radio-plans-v29.js";
import {reconcileRadioState} from "./wifi-radio-state-v29.js";

const fail=(code,message)=>({success:false,code,message});
export function projectRadioAp(asset){
 if(!asset)return null;
 const status=asset.poweredOn===false?"Hors service":asset.status;
 if(!asset.boxConfig)return {...asset,status};
 return {...asset,status,networkCapabilities:["wifi-ap"],wifiConfig:{assetId:asset.id,...asset.boxConfig.wifi,
  enabled:asset.boxConfig.mode==="router"&&asset.boxConfig.wifi.enabled}};
}
function radioContext(registry,state,buildingId){
 const clean=reconcileRadioState(state,registry);
 const building=clean.plans.find(p=>p.buildingId===buildingId);
 if(!building)return null;
 const plan=RADIO_PLANS_V29[building.planId],site=radioSite(building.planId);
 const assets=(registry.assets??[]).map(projectRadioAp);
 const byId=new Map(assets.map(a=>[a.id,a]));
 const accessPoints=clean.positions.filter(p=>p.buildingId===buildingId).flatMap(p=>{
  const a=byId.get(p.assetId);
  return a?.wifiConfig?[{id:a.id,name:a.name,x:p.x,y:p.y,z:p.z,
   enabled:a.status==="En service"&&a.wifiConfig.enabled!==false,wifiConfig:a.wifiConfig}]:[];
 });
 return {plan,site,building,accessPoints,byId,positions:clean.positions};
}
function grid(plan,floor){return radioSampleGrid({width:plan.width,height:plan.height,z:floor*3,step:plan.step});}
export function observeRadioCoverage({registry,state,buildingId,floor=0,band="2.4"}){
 const ctx=radioContext(registry,state,buildingId);
 if(!ctx)return fail("radio_plan_missing","Aucun plan radio associé à ce bâtiment.");
 if(!Number.isInteger(floor)||floor<0||floor>=ctx.plan.levels||!["2.4","5","6"].includes(band))
  return fail("invalid_radio_view","Niveau ou bande invalide.");
 const receivers=grid(ctx.plan,floor);
 const transmitters=ctx.accessPoints.filter(a=>a.enabled&&effectiveWifiRadios(a.wifiConfig)[band]?.enabled);
 const coverage=radioCoverageAt({transmitters,receivers,site:ctx.site,profile:WIFI_CHANNEL_PROFILE});
 // Le canal est propre à la radio, non à l'étage affiché. Calculer sur tous les niveaux.
 const samples=Array.from({length:ctx.plan.levels},(_,i)=>grid(ctx.plan,i)).flat();
 const auto=resolveWifiAutoChannels({accessPoints:ctx.accessPoints,receivers:samples,band,site:ctx.site});
 const resolvedChannels=Object.fromEntries(auto.assignments.map(a=>[a.apId,a.channel]));
 const diagnostic=diagnoseWifiChannels({accessPoints:ctx.accessPoints,receivers:samples,band,site:ctx.site,resolvedChannels});
 return {success:true,planId:ctx.building.planId,coverage,assignments:auto.assignments,diagnostic,
  accessPoints:ctx.accessPoints.map(({wifiConfig,...p})=>({...p,radioEnabled:!!effectiveWifiRadios(wifiConfig)[band]?.enabled})),
  unpositioned: [...ctx.byId.values()].filter(a=>a.wifiConfig&&!ctx.positions.some(p=>p.assetId===a.id)).map(a=>({id:a.id,name:a.name}))};
}
// AUD-021 : sélection historique sur copie du registre, puis commande native.
// Vérifier aussi l'identité du domaine L2 avant une bascule avec bail existant.
// Une preuve de domaine reste une observation du moteur Ethernet, jamais une
// identité dérivée du seul numéro VLAN. Les ancres sont les VLAN locaux et LAN box.
export function radioDomainAnchors(proof){
 if(!proof?.success||proof.storm)return [];
 return [...new Set([...(proof.sourceVlans??[]).map(v=>JSON.stringify(["vlan",v.assetId,v.vlanId])),
  ...(proof.sourceBoxes??[]).map(id=>JSON.stringify(["box",id]))])].sort();
}
export function planRadioRoaming({registry,state,assetId,portId,requested=false,lastSelection=null,lastDomain=[]}){
 const position=state.positions.find(p=>p.assetId===assetId);
 if(!position)return fail("radio_position_missing","Client non positionné : parcours Wi-Fi V28 conservé.");
 const ctx=radioContext(registry,state,position.buildingId);
 if(!ctx||!ctx.positions.some(p=>p.assetId===assetId))return fail("radio_plan_missing","Aucun plan radio pour le client.");
 const real=createAssetRegistry(registry);
 const client=real.getAsset(assetId),port=real.listAssetNetworkInterfaces(assetId).find(p=>p.id===portId);
 const config=port?.clientWifi;
 if(!config?.ssid||client?.status!=="En service"||client.poweredOn===false||port.type!=="wifi"||client.wifiConfig||client.boxConfig)
  return fail("invalid_radio_client","Interface Wi-Fi cliente configurée requise.");
 // requested ne peut être activé que par une demande explicite de connexion.
 // lastSelection est le dernier point d'attache en cas de perte de couverture,
 // jamais une association courante ni une source d'adresse IP.
 const selection=config.association??(requested?lastSelection:null);
 if(!config.association&&!requested)return {success:true,code:"wifi_disconnected",command:null};
 const adapter={getAsset:id=>ctx.byId.get(id),listAssets:()=>[...ctx.byId.values()]};
 const oldAp=selection&&adapter.getAsset(selection.apId);
 const oldSsid=oldAp?.wifiConfig?.ssids.find(s=>s.id===selection.ssidId);
 const previous=selection&&oldSsid?{connected:true,apId:selection.apId,ssidId:selection.ssidId,
  ssid:oldSsid.name,vlanNumber:oldSsid.vlanNumber??null,security:oldSsid.security,ipv4:port.ipv4?.address??null}:null;
 const radio=updateWifiRoaming({registry:adapter,accessPoints:ctx.accessPoints,client:position,
  previous,ssid:config.ssid,password:config.password,security:[config.security],site:ctx.site});
 if(!radio.success)return radio;
 const cmd=(type,params)=>({type,targetId:assetId,params:{portId,...params}});
 if(!radio.connected)return {...radio,command:config.association?cmd("network.wifi.disconnect",{}):null,lastSelection:selection};
 if(config.association?.apId===radio.apId&&config.association.ssidId===radio.ssidId&&config.association.band===radio.band)
  return {...radio,command:null};
 const preview=createAssetRegistry(registry);
 const proposed=connectAssemblyWifi(preview,assetId,portId,radio.apId,radio.ssidId);
 if(!proposed.success)return fail(proposed.code,proposed.message);
 let sameDomain=false;
 if(selection){
  const before=createAssetRegistry(registry);
  const old=connectAssemblyWifi(before,assetId,portId,selection.apId,selection.ssidId);
  const a=old.success?observeWifiAttachment(before,assetId,portId):null;
  const b=observeWifiAttachment(preview,assetId,portId);
  if(a?.success&&b.success){
   const proof=observeAssemblyLayer2(preview,a.endpoint,b.endpoint);
   sameDomain=proof.success===true&&!proof.storm;
  }else if(b.success&&lastDomain.length){
   // La radio précédente peut avoir été désactivée. Le domaine déjà
   // observé n'est conservé que si le nouvel attachement démontre
   // encore une ancre L2 commune (pas simplement le même SSID/VLAN).
   const anchors=radioDomainAnchors(observeAssemblyLayer2(preview,b.endpoint,b.endpoint));
   sameDomain=anchors.some(anchor=>lastDomain.includes(anchor));
  }
  // Ne pas substituer un réseau distinct ou non prouvé à une connexion
  // existante sous couvert d'itinérance. La négociation radio reste observable.
  if(!sameDomain){
   const current=radio.candidates.find(c=>config.association?.apId===c.apId&&config.association?.ssidId===c.ssidId);
   if(current)return {...radio,...current,connected:true,changed:false,code:"wifi_domain_not_proven",ipv4:port.ipv4?.address??null,preserveIpv4:false,
    reason:"Le même réseau logique n'est pas démontré. Association actuelle maintenue.",command:null};
   return {success:true,connected:false,changed:!!config.association,code:"wifi_domain_not_proven",
    ipv4:null,preserveIpv4:false,candidates:radio.candidates,lastSelection:selection,
    reason:"Le même réseau logique n'est pas démontré. Bascule automatique non appliquée.",
    command:config.association?cmd("network.wifi.disconnect",{}):null};
  }
 }
 return {...radio,preserveIpv4:sameDomain,command:cmd("network.wifi.connect",{apId:radio.apId,ssidId:radio.ssidId})};
}
