import {createAssetRegistry,installDesktopProfile} from "../src/asset-profiles.js";
import {createRouter,configureRouterPort} from "../src/router-interfaces-v1.js";
import {configureRemoteVpn} from "../src/router-vpn-remote-v1.js";
import {addBoxPatRule} from "../src/box-pat-v1.js";
import {configureSiteVpn,upsertSiteVpn} from "../src/router-vpn-site-v01.js";
import {addSwitchVlan,setSwitchAccessPort,setSwitchTrunkPort} from "../src/vlan-v1.js";
import {setSwitchInterVlanRouting,setSwitchVlanInterface} from "../src/inter-vlan-routing-v1.js";

export function internationalScenario({mesh=false}={}){
 const registry=createAssetRegistry(undefined,{explicitInternet:true,seedInternet:true});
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
 const connectInternet=port=>wire(port.id,ok(registry.addInternetPort(copper)).port.id);
 const hub=site("France","Lyon",true);
 const branches=[site("Belgique","Namur"),site("Espagne","Bilbao"),site("Irlande","Cork")];
 const access=(site,portId,vlan)=>{
  const port=site.sw.ports[site.nextPort++];
  ok(setSwitchAccessPort(registry,site.sw.id,port.id,vlan));
  wire(port.id,portId);
 };
 let hubRouter;
 function local(site,{label,vlan,subnet,prefix,wan}){
  ok(addSwitchVlan(registry,site.sw.id,vlan,vlan===10?"Bureaux":label));
  const shared=mesh&&site===hub;
  const router=shared&&hubRouter||ok(createRouter(registry,{name:"RTR "+site.city+(site===hub&&!shared?" – "+label:""),ports:shared?5:4})).asset;
  const [outside]=router.ports,inside=router.ports[shared?[10,20,30].indexOf(vlan)+1:1];
  if(shared)wan="94.81.0";
  if(!shared||!hubRouter){
   assign(router,site.area);
   ok(configureRouterPort(registry,router.id,outside.id,{role:"wan",mode:"static",address:wan+".5",prefix:29,gateway:wan+".1"}));
   connectInternet(outside);
  }
  if(shared)hubRouter=router;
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
 if(mesh){
  const configurePair=(a,b,metric,enabled=true)=>{
   const create=(local,remote)=>ok(upsertSiteVpn(registry,local.router.id,{
    wanPortId:local.outside.id,lanPortIds:[local.inside.id],peerAddress:remote.wan+".5",
    localNetworks:[{network:local.subnet+".0",prefix:local.prefix}],remoteNetworks:[{network:remote.subnet+".0",prefix:remote.prefix}],
    sharedKey:"recette-fictive",metric,enabled
   })).config;
   const left=create(a,b),right=create(b,a);
   ok(upsertSiteVpn(registry,a.router.id,{...left,peerTunnelId:right.id}));
   ok(upsertSiteVpn(registry,b.router.id,{...right,peerTunnelId:left.id}));
  };
  for(const [a,b] of pairs)configurePair(a,b,1);
  configurePair(pairs[0][0],pairs[0][1],5,false);
  configurePair(pairs[0][1],pairs[1][1],3);
  const remoteSwitch=ok(registry.createAsset(l2.id,{name:"SW Accès Lyon"})).asset;
  assign(remoteSwitch,hub.office);
  ok(addSwitchVlan(registry,remoteSwitch.id,10,"Bureaux"));
  const [trunk,accessPort]=remoteSwitch.ports;
  const coreTrunk=hub.sw.ports[hub.nextPort++];
  ok(setSwitchTrunkPort(registry,hub.sw.id,coreTrunk.id,[10,20,30]));
  ok(setSwitchTrunkPort(registry,remoteSwitch.id,trunk.id,[10]));
  wire(coreTrunk.id,trunk.id);
  const poste=ok(registry.createAsset(desktop.id,{name:"Poste Accès Lyon"})).asset;
  assign(poste,hub.office);
  ok(setSwitchAccessPort(registry,remoteSwitch.id,accessPort.id,10));
  wire(accessPort.id,poste.ports[0].id);
  ok(registry.setAssetInterfaceIpv4(poste.id,poste.ports[0].id,{mode:"static",status:"connected",address:"10.80.0.11",prefix:25,gateway:"10.80.0.1",dns:[]}));
 }else for(const [a,b] of pairs)for(const [local,remote] of [[a,b],[b,a]]){
  ok(configureSiteVpn(registry,local.router.id,{wanPortId:local.outside.id,lanPortId:local.inside.id,
   peerAddress:remote.wan+".5",remoteNetwork:remote.subnet+".0",remotePrefix:remote.prefix,sharedKey:"recette-internationale",enabled:true}));
 }
 const transit=pairs[0][0].router.ports[mesh?4:2];
 ok(addSwitchVlan(registry,hub.sw.id,90,"Transit"));
 ok(configureRouterPort(registry,pairs[0][0].router.id,transit.id,{role:"lan",mode:"static",address:"10.90.0.1",prefix:30}));
 access(hub,transit.id,90);
 ok(setSwitchInterVlanRouting(registry,hub.sw.id,true));
 ok(setSwitchVlanInterface(registry,hub.sw.id,90,"10.90.0.2",30));
 ok(addSwitchVlan(registry,hub.sw.id,91,"Services"));
 ok(setSwitchVlanInterface(registry,hub.sw.id,91,"10.90.1.1",28));
 const reserve=ok(registry.createAsset(desktop.id,{name:"Poste en réserve"})).asset;
 ok(registry.setAssetField(reserve.id,"type_ordinateur","PC fixe"));
 return {format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:mesh?"archir-v26":"archir-international",scenarioVersion:"1.0.0",registry:registry.exportState()};
}

export function referenceScenario(){
 const scenario=internationalScenario({mesh:true});
 const registry=createAssetRegistry(scenario.registry,{seedInternet:true});
 const ok=result=>{
  if(!result.success)throw Error(result.message??result.reason);
  return result;
 };
 const wire=(a,b)=>ok(registry.connectNewCable(a,b,["rj45-male","rj45-male"]));
 function connectInternet(portId){
  const {port}=ok(registry.addInternetPort("ethernet-rj45"));
  wire(portId,port.id);
 }
 const box=ok(registry.createBoxComposite("Passerelle PAT")).asset;
 const vpn=ok(createRouter(registry,{name:"Terminaison nomade"})).asset;
 const [wan,lan]=vpn.ports;
 const desktop=registry.listProfiles().find(p=>p.id===registry.listAssets().find(a=>a.name==="Poste en réserve").profileId);
 ok(registry.setBoxWanConfig(box.id,{mode:"static",address:"94.81.10.5",prefix:29,gateway:"94.81.10.1",dns:[]}));
 connectInternet(box.boxConfig.ports.wanPortId);
 wire(box.boxConfig.ports.lanPortIds[0],wan.id);
 ok(configureRouterPort(registry,vpn.id,wan.id,{role:"wan",mode:"static",address:"192.168.1.80",prefix:24,gateway:"192.168.1.1"}));
 ok(configureRouterPort(registry,vpn.id,lan.id,{role:"lan",mode:"static",address:"192.168.50.1",prefix:24}));
 ok(configureRemoteVpn(registry,vpn.id,{wanPortId:wan.id,lanPortId:lan.id,vpnNetwork:"10.66.0.0",vpnPrefix:24,
  transport:{protocol:"udp",port:37114},accounts:[1,2].map(n=>({username:"recette-"+n,password:"fiction",enabled:true})),enabled:true}));
 ok(addBoxPatRule(registry,box.id,{protocol:"udp",externalPort:37115,internalAddress:"192.168.1.80",internalPort:37114}));
 const sessions=[1,2].map(n=>{
  const client=ok(registry.createAsset(desktop.id,{name:"Poste nomade "+n})).asset;
  const clientPortId=client.ports[0].id;
  connectInternet(clientPortId);
  ok(registry.setAssetInterfaceIpv4(client.id,clientPortId,{mode:"static",status:"connected",address:"94.81."+ (10+n)+".5",prefix:29,gateway:"94.81."+ (10+n)+".1",dns:[]}));
  return {targetId:client.id,params:{routerId:vpn.id,clientPortId,serverAddress:"94.81.10.5",
   protocol:"udp",port:37115,username:"recette-"+n,password:"fiction"}};
 });
 return {scenario:{...scenario,registry:registry.exportState()},sessions};
}
