import {createAssetRegistry,installDesktopProfile} from "../src/asset-profiles.js";
import {createRouter,configureRouterPort} from "../src/router-interfaces-v1.js";
import {configureSiteVpn} from "../src/router-vpn-site-v01.js";
import {addSwitchVlan,setSwitchAccessPort} from "../src/vlan-v1.js";
import {setSwitchInterVlanRouting,setSwitchVlanInterface} from "../src/inter-vlan-routing-v1.js";

export function internationalScenario(){
 const registry=createAssetRegistry(undefined,{explicitInternet:true});
 const ok=result=>{
  if(!result.success)throw Error(result.message??result.reason);
  return result;
 };
 const copper="ethernet-rj45";
 const wire=(a,b)=>ok(registry.connectNewCable(a,b,["rj45-male","rj45-male"]));
 const place=(name,parent)=>ok(registry.createPlace({name,parentId:parent?.id})).place;
 const assign=(asset,location)=>ok(registry.moveAssetToPlace(asset.id,location.id));
 const desktop=ok(installDesktopProfile(registry)).profile;
 ok(registry.addPortGroup(desktop.id,{type:copper,prefix:"LAN",start:1,count:1}));
 const switchProfile=l3=>{
  const profile=ok(registry.createProfile(l3?"Switch L3":"Switch L2")).profile;
  ok(registry.addPortGroup(profile.id,{type:copper,prefix:"GE",start:1,count:8}));
  for(const cap of ["ethernet-switching","vlan",...(l3?["inter-vlan-routing"]:[])]){
   ok(registry.setProfileNetworkCapability(profile.id,cap,true));
  }
  return profile;
 };
 const l2=switchProfile(false),l3=switchProfile(true);
 function site(country,city,core=false){
  const area=place(city,place(country)),office=place("Bureaux",area),rack=place("Baie réseau",area);
  place("Extension",area);
  const sw=ok(registry.createAsset((core?l3:l2).id,{name:"SW "+city})).asset;
  assign(sw,rack);
  return {city,area,office,rack,sw,nextPort:0};
 }
 const hub=site("France","Lyon",true);
 const branches=[site("Belgique","Namur"),site("Espagne","Bilbao"),site("Irlande","Cork")];
 const access=(site,portId,vlan)=>{
  const port=site.sw.ports[site.nextPort++];
  ok(setSwitchAccessPort(registry,site.sw.id,port.id,vlan));
  wire(port.id,portId);
 };
 function local(site,{label,vlan,subnet,prefix,wan}){
  ok(addSwitchVlan(registry,site.sw.id,vlan,vlan===10?"Bureaux":label));
  const router=ok(createRouter(registry,{name:"RTR "+site.city+(site===hub?" – "+label:"")})).asset;
  assign(router,site.area);
  const [outside,inside]=router.ports;
  ok(configureRouterPort(registry,router.id,outside.id,{role:"wan",mode:"static",address:wan+".5",prefix:29,gateway:wan+".1"}));
  wire(outside.id,ok(registry.addInternetPort(copper)).port.id);
  ok(configureRouterPort(registry,router.id,inside.id,{role:"lan",mode:"static",address:subnet+".1",prefix}));
  access(site,inside.id,vlan);
  const pc=ok(registry.createAsset(desktop.id,{name:"Poste "+site.city+(site===hub?" – "+label:"")})).asset;
  ok(registry.setAssetField(pc.id,"type_ordinateur","PC fixe"));
  assign(pc,site.office);
  access(site,pc.ports[0].id,vlan);
  ok(registry.setAssetInterfaceIpv4(pc.id,pc.ports[0].id,{mode:"static",status:"connected",address:subnet+".10",prefix,gateway:subnet+".1",dns:[]}));
  return {router,outside,inside,pc,subnet,prefix,wan};
 }
 const pairs=branches.map((branch,i)=>[
  local(hub,{label:branch.city,vlan:[10,20,30][i],subnet:"10.80."+i,prefix:[25,26,27][i],wan:"94.81."+i}),
  local(branch,{label:branch.city,vlan:10,subnet:"10.81."+i,prefix:[26,27,24][i],wan:"94.82."+i}),
 ]);
 for(const [a,b] of pairs)for(const [local,remote] of [[a,b],[b,a]]){
  ok(configureSiteVpn(registry,local.router.id,{wanPortId:local.outside.id,lanPortId:local.inside.id,
   peerAddress:remote.wan+".5",remoteNetwork:remote.subnet+".0",remotePrefix:remote.prefix,sharedKey:"recette-internationale",enabled:true}));
 }
 const transit=pairs[0][0].router.ports[2];
 ok(addSwitchVlan(registry,hub.sw.id,90,"Transit"));
 ok(configureRouterPort(registry,pairs[0][0].router.id,transit.id,{role:"lan",mode:"static",address:"10.90.0.1",prefix:30}));
 access(hub,transit.id,90);
 ok(setSwitchInterVlanRouting(registry,hub.sw.id,true));
 ok(setSwitchVlanInterface(registry,hub.sw.id,90,"10.90.0.2",30));
 ok(addSwitchVlan(registry,hub.sw.id,91,"Services"));
 ok(setSwitchVlanInterface(registry,hub.sw.id,91,"10.90.1.1",28));
 const reserve=ok(registry.createAsset(desktop.id,{name:"Poste en réserve"})).asset;
 ok(registry.setAssetField(reserve.id,"type_ordinateur","PC fixe"));
 return {format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"archir-international",scenarioVersion:"1.0.0",registry:registry.exportState()};
}
