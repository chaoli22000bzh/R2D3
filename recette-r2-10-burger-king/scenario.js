/* TP R2-10 : état initial de l'inventaire GLPI. Données fictives de formation.
 * Aucun moteur modifié. Les noms et les ports des switches/serveurs suivent R2-10_Initialisation.sql.
 * Adaptation native Box : WAN1 cuivre et LAN1 au lieu de Fibre et LAN01.
 */
import {createAssetRegistry} from "../recette-bibliotheque-profils-v27/v1.0.4/src/asset-profiles.js";
export const sites=[
 {suffix:"Saint-Gregoire",name:"Saint-Grégoire",serverPort:"LAN15",boxPort:"LAN24"},
 {suffix:"Cesson",name:"Cesson",serverPort:"LAN16",boxPort:"LAN23"},
 {suffix:"Republique",name:"République",serverPort:"LAN16",boxPort:"LAN23"}
];
const must=r=>{if(!r?.success)throw Error(r?.message??"Initialisation R2-10 refusée");return r;};
const port=(a,name)=>{const p=a.ports.find(p=>p.name===name);if(!p)throw Error(a.name+" : port "+name+" absent");return p.id;};
export function buildInitialRegistry(){
 const r=createAssetRegistry(undefined,{explicitInternet:true,seedInternet:true});
 const connect=(a,b)=>must(r.connectNewCable(a,b,["rj45-male","rj45-male"]));
 const swId=must(r.createProfile("Switch non administrable")).profile.id;
 must(r.addPortGroup(swId,{type:"ethernet-rj45",prefix:"LAN",start:1,count:24,digits:2}));
 must(r.setProfileNetworkCapability(swId,"ethernet-switching",true));
 const srvId=must(r.createProfile("Ordinateur")).profile.id;
 const existing=r.getProfile(srvId).fields.find(f=>f.key==="type_ordinateur");
 if(!existing)must(r.addField(srvId,{key:"type_ordinateur",label:"Type d'ordinateur",type:"select",options:["PC fixe","PC portable","Serveur","Tout-en-un","Tablette","Smartphone"]}));
 must(r.addPortGroup(srvId,{type:"ethernet-rj45",prefix:"Eth",start:0,count:1,digits:1}));
 for(const site of sites){
  const placeId=must(r.createPlace({name:site.name})).place.id;
  const sw=must(r.createAsset(swId,{name:"BK-SW-"+site.suffix,model:"Switch 24 ports",status:"En service"})).asset;
  const srv=must(r.createAsset(srvId,{name:"BK-SRV-"+site.suffix,model:"Serveur local",status:"En service"})).asset;
  must(r.setAssetField(srv.id,"type_ordinateur","Serveur"));
  const box=must(r.createBoxComposite("orange-Livebox-"+site.suffix,null,"Orange")).asset;
  must(r.updateAsset(box.id,{model:"Livebox",status:"En service"}));
  for(const a of [sw,srv,box])must(r.moveAssetToPlace(a.id,placeId));
  const inet=must(r.addInternetPort("ethernet-rj45")).port;
  connect(port(srv,"Eth0"),port(sw,site.serverPort));
  if(site.suffix==="Republique"){
   connect(inet.id,port(box,"WAN1"));
   connect(port(box,"LAN1"),port(sw,site.boxPort));
  }else{
   connect(port(sw,site.boxPort),port(box,"LAN1"));
   connect(port(box,"WAN1"),inet.id);
  }
 }
 return r.exportState();
}
export function makeScenario(empty=false){return {format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"tp-r2-10-burger-king",scenarioVersion:"1.0.0",registry:empty?createAssetRegistry(undefined,{explicitInternet:true}).exportState():buildInitialRegistry()};}
