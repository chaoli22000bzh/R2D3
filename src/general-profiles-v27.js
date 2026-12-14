/* C02 : initialisation des profils locaux historiques via le registre natif.
 * Aucun moteur ni modèle de sauvegarde supplémentaire. Les ports ci-dessous
 * sont des exemples de départ modifiables, pas des contraintes matérielles.
 */
import {createAssetRegistry,installDesktopProfile,installScreenProfile,installNetCamProfile,installMonochromePrinterProfile,installColorPrinterProfile,installColorMfcProfile} from "./asset-profiles.js";
const must=r=>{if(!r?.success)throw Error(r?.message??"Opération refusée.");return r;};
const group=(type,prefix,count=1)=>({type,prefix,start:1,count,digits:1});
export function installHistoricalProfiles(registry,legacy=false){
 const ensure=(name,install,groups=[])=>{
  const existing=registry.listProfiles().find(p=>p.name===name);
  if(existing)return existing;
  const p=must(install(registry)).profile;
  for(const g of groups)if(!registry.getProfile(p.id).portGroups.some(x=>x.type===g.type))must(registry.addPortGroup(p.id,g));
  return registry.getProfile(p.id);
 };
 const computer=ensure("Ordinateur",installDesktopProfile,[group("ethernet-rj45","LAN"),group("usb-a","USB",2),group("hdmi","HDMI"),group("wifi","WIFI")]);
 const screen=ensure("Écran",installScreenProfile,[group("hdmi","HDMI"),group("displayport","DP"),group("vga","VGA"),group("dvi","DVI"),group("usb-c","USBC")]);
 const camera=ensure("NetCam",installNetCamProfile,[group("ethernet-rj45","LAN"),group("wifi","WIFI")]);
 const mono=ensure("Imprimante laser monochrome",installMonochromePrinterProfile);
 const color=ensure("Imprimante laser couleur",installColorPrinterProfile);
 const mfc=ensure("Photocopieur multifonction laser couleur",installColorMfcProfile,[group("usb-a","USB")]);
 if(!legacy)return {computer,screen,camera,mono,color,mfc};
 const service=(name,capability)=>ensure(name,r=>{
  const p=must(r.createProfile(name)).profile;
  must(r.addPortGroup(p.id,group("ethernet-rj45","LAN")));
  must(r.setProfileNetworkCapability(p.id,capability,true));
  return {success:true,profile:r.getProfile(p.id)};
 });
 return {computer,screen,camera,mono,color,mfc,dhcp:service("Serveur DHCP","dhcp-server"),dns:service("Serveur DNS","dns-server")};
}
export function emptyGeneralScenario(){
 const registry=createAssetRegistry(undefined,{explicitInternet:true});
 installHistoricalProfiles(registry);
 return {format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"v27-convergence-generale-vide",scenarioVersion:"1.0.0",registry:registry.exportState(),storage:{spaces:[{id:"usb-1",name:"Clé USB",type:"usb",files:[]}]}};
}
