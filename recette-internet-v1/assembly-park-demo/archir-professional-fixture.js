import {createAssetRegistry, installDesktopProfile, installMonochromePrinterProfile, installNetCamProfile} from "../src/asset-profiles.js";
import {createWifiAccessPoint, configureWifiAp} from "../src/wifi-ap-v1.js";
import {connectAssemblyWifi} from "../src/assembly-network-wifi-v1.js";
import {setSwitchTrunkPort} from "../src/vlan-v1.js";

export const professionalParks = {
 "petite-entreprise": {label:"Petite entreprise", count:15, sites:1, access:2, redundant:1},
 pme: {label:"PME", count:30, sites:1, access:4, redundant:3},
 multisite: {label:"Entreprise multisite", count:60, sites:3, access:6, redundant:8},
 lycee: {label:"Lycée", count:100, sites:2, access:10, redundant:18},
 infrastructure: {label:"Grande infrastructure", count:240, sites:5, access:24, redundant:50},
};

export function professionalScenario(key) {
 const park=Object.hasOwn(professionalParks,key)?professionalParks[key]:null;
 if(!park)return null;
 const registry=createAssetRegistry(undefined,{explicitInternet:true,seedInternet:true});
 const must=result=>{if(!result.success)throw Error(result.message);return result;};
 const desktop=must(installDesktopProfile(registry)).profile;
 const printer=must(installMonochromePrinterProfile(registry)).profile;
 const camera=must(installNetCamProfile(registry)).profile;
 const portGroup=(profile,type,prefix,count)=>must(registry.addPortGroup(profile.id,{type,prefix,start:1,count}));
 portGroup(desktop,"ethernet-rj45","LAN",2);
 portGroup(desktop,"wifi","WIFI",1);
 portGroup(camera,"ethernet-rj45","LAN",1);
 const switchProfile=(name,capabilities)=>{
  const profile=must(registry.createProfile(name)).profile;
  portGroup(profile,"ethernet-rj45","GE",24);
  portGroup(profile,"ethernet-fibre","LC",12);
  for(const capability of capabilities)must(registry.setProfileNetworkCapability(profile.id,capability,true));
  return profile;
 };
 const l2=switchProfile("Switch L2",["ethernet-switching","vlan"]);
 const l3=switchProfile("Switch L3",["ethernet-switching","vlan","inter-vlan-routing"]);
 const used=new Set();
 const port=(asset,type)=>asset.ports.find(p=>p.type===type&&!used.has(p.id))?.id;
 const wire=(a,b,fibre=false)=>{
  if(!a||!b)throw Error("Port de recette indisponible");
  const connector=fibre?"lc-plug":"rj45-male";
  must(registry.connectNewCable(a,b,[connector,connector]));
  used.add(a);used.add(b);
 };
 const copper="ethernet-rj45", fibre="ethernet-fibre";
 let count=0;
 function asset(profile,name,place,subtype){
  const device=must(registry.createAsset(profile.id,{name})).asset;
  must(registry.moveAssetToPlace(device.id,place.id));
  if(subtype)must(registry.setAssetField(device.id,"type_ordinateur",subtype));
  count++;
  return device;
 }
 const sites=Array.from({length:park.sites},(_,i)=>{
  const id=i+1,place=must(registry.createPlace({name:i===0?"Siège":"Site "+id})).place;
  const core=asset(l3,"Distribution "+id,place);
  const primary=must(registry.createBoxComposite("Accès Internet "+id)).asset;
  must(registry.moveAssetToPlace(primary.id,place.id));count++;
  wire(primary.boxConfig.ports.wanPortId,must(registry.addInternetPort(copper)).port.id);
  wire(primary.boxConfig.ports.lanPortIds[0],port(core,copper));
  if(i===0&&park.count>=30){
   const secondary=must(registry.createBoxComposite("Accès Internet secours")).asset;
   must(registry.moveAssetToPlace(secondary.id,place.id));count++;
   wire(secondary.boxConfig.ports.wanPortId,must(registry.addInternetPort(copper)).port.id);
   wire(secondary.boxConfig.ports.lanPortIds[0],port(core,copper));
  }
  return {id,place,core};
 });
 const aps=[];
 const access=Array.from({length:park.access},(_,i)=>{
  const {core,place}=sites[i%sites.length],id=i+1;
  const sw=asset(l2,"Accès "+id,place);
  wire(port(core,fibre),port(sw,fibre),true);
  if(i<Math.max(1,Math.floor(park.access/3))){
   const ap=aps.length?asset({id:aps[0].profileId},"Borne "+id,place)
    :must(createWifiAccessPoint(registry,{name:"Borne "+id})).asset;
   if(!aps.length){must(registry.moveAssetToPlace(ap.id,place.id));count++;}
   aps.push(ap);
   const uplink=port(sw,copper);
   wire(port(ap,copper),uplink);
   must(setSwitchTrunkPort(registry,sw.id,uplink,[1]));
   must(configureWifiAp(registry,ap.id,{enabled:true,ssids:[{id:"recette",name:"Bureaux-"+id,
    enabled:true,security:"open",password:"",clientIsolation:false,vlanNumber:1,bands:["5"]}]}));
   const laptop=asset(desktop,"Portable "+id,place,"PC portable");
   const radio=port(laptop,"wifi");
   must(registry.setAssetClientWifi(laptop.id,radio,{ssid:"Bureaux-"+id,security:"open",password:""}));
   must(connectAssemblyWifi(registry,laptop.id,radio,ap.id,"recette"));
   must(registry.setAssetInterfaceIpv4(laptop.id,radio,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
  }
  return {sw,place,core};
 });
 for(const {core,place,id} of sites){
  const server=asset(desktop,"Serveur "+id,place,"Serveur");
  wire(port(server,copper),port(core,copper));
  const storage=asset(desktop,"Stockage "+id,place,"Serveur");
  for(let i=0;i<4;i++)must(registry.addAssetComponent(storage.id,"disk",{type:"HDD SATA",capaciteGo:2000}));
  wire(port(storage,copper),port(core,copper));
 }
 for(const [i,{sw,place}] of access.entries()){
  if(i%3===0)wire(port(asset(printer,"Imprimante "+(i+1),place),copper),port(sw,copper));
  if(i%3===1&&park.count>=30)wire(port(asset(camera,"Caméra "+(i+1),place),copper),port(sw,copper));
 }
 for(let i=0;count<park.count-1;i++){
  const {sw,place}=access[i%access.length];
  const pc=asset(desktop,"Poste "+(i+1),place,"PC fixe");
  wire(port(pc,copper),port(sw,copper));
 }
 asset(desktop,"Poste de réserve",sites[0].place,"PC fixe");
 for(let i=0;i<park.redundant;i++){
  const {sw}=access[i%access.length];
  const other=access[(i+sites.length+(Math.floor(i/access.length)))%access.length].sw;
  wire(port(sw,fibre),port(other,fibre),true);
 }
 return {format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"archir-"+key,
  scenarioVersion:"1.0.0",registry:registry.exportState()};
}
