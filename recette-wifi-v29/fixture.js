/* Fixture produit V29 : deux AP et les moteurs natifs. Aucune donnée radio fictive
 * à la place du parc, aucun accès privé à l'interface du produit. */
import {createAssetRegistry} from "../src/asset-profiles.js";
import {emptyGeneralScenario} from "../src/general-profiles-v27.js";
import {createFunctionalHost} from "../src/functional-host-v26.js";
import {createWifiAccessPoint,configureWifiAp} from "../src/wifi-ap-v1.js";
import {addSwitchVlan,setSwitchTrunkPort,setSwitchAccessPort} from "../src/vlan-v1.js";
import {setSwitchVlanInterface} from "../src/inter-vlan-routing-v1.js";
import {configureSwitchDhcp} from "../src/switch-dhcp-service-v1.js";
import {exportAutonomousPark} from "../src/general-park-v28.js";
const ok=r=>{if(!r?.success)throw Error(JSON.stringify(r));return r;};
export function wifiV29Fixture({disjoint=false,near=false,hostOptions={}}={}){
 const scenario=emptyGeneralScenario();scenario.scenarioId="wifi-v29-produit";scenario.storage.spaces=[];
 const r=createAssetRegistry(scenario.registry),place=ok(r.createPlace({name:"Atelier"})).place;
 const ssid={id:"pro",name:"PRO",enabled:true,security:"wpa2-personal",password:"secret123",clientIsolation:false,vlanNumber:10,bands:["2.4"]};
 const aps=["AP-A","AP-B"].map(name=>ok(createWifiAccessPoint(r,{name})).asset);
 const sp=ok(r.createProfile("Switch L3 Wi-Fi")).profile;
 ok(r.addPortGroup(sp.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:3}));
 for(const c of ["ethernet-switching","vlan","inter-vlan-routing","dhcp-server"])ok(r.setProfileNetworkCapability(sp.id,c,true));
 const switchFor=i=>{
  const sw=ok(r.createAsset(sp.id,{name:"SW-"+i})).asset;
  ok(addSwitchVlan(r,sw.id,10,"PRO"));ok(setSwitchVlanInterface(r,sw.id,10,"192.168."+i+".1",24,true));
  ok(configureSwitchDhcp(r,sw.id,{enabled:true,pools:[{id:"v10-"+i,vlanNumber:10,start:"192.168."+i+".100",end:"192.168."+i+".110",prefix:24,gateway:"192.168."+i+".1",dns:[],leaseSeconds:3600}]}));
  return sw;
 };
 const switches=[switchFor(10)];if(disjoint)switches.push(switchFor(20));
 const cp=r.listProfiles().find(p=>p.name==="Ordinateur");
 const pc=ok(r.createAsset(cp.id,{name:"PC-WIFI"})).asset,host=ok(r.createAsset(cp.id,{name:"PC-LAN"})).asset;
 for(const a of [pc,host])ok(r.setAssetField(a.id,"type_ordinateur","PC portable"));
 const port=pc.ports.find(p=>p.type==="wifi"),lan=host.ports.find(p=>p.type==="ethernet-rj45");
 ok(r.moveAssetToPlace(pc.id,place.id));
 ok(r.setAssetClientWifi(pc.id,port.id,{ssid:"PRO",security:ssid.security,password:ssid.password}));
 ok(r.setAssetInterfaceIpv4(pc.id,port.id,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
 for(const [i,ap] of aps.entries()){
  ok(r.moveAssetToPlace(ap.id,place.id));ok(configureWifiAp(r,ap.id,{enabled:true,ssids:[ssid]}));
  const sw=switches[disjoint?i:0],uplink=sw.ports[disjoint?0:i];
  ok(setSwitchTrunkPort(r,sw.id,uplink.id,[10]));
  ok(r.connectNewCable(ap.ports.find(p=>p.type==="ethernet-rj45").id,uplink.id,["rj45-male","rj45-male"]));
 }
 const sw=switches[0];
 ok(setSwitchAccessPort(r,sw.id,sw.ports[2].id,10));ok(r.connectNewCable(lan.id,sw.ports[2].id,["rj45-male","rj45-male"]));
 ok(r.setAssetInterfaceIpv4(host.id,lan.id,{mode:"static",status:"connected",address:"192.168.10.2",prefix:24,gateway:null,dns:[]}));
 scenario.registry=r.exportState();
 let seq=0,allow=true;
 const scope={studentId:"autonome",tpId:scenario.scenarioId};
 const newHost=(definition=scenario)=>createFunctionalHost({...hostOptions,scenario:definition,scope,authoring:true,can:(action)=>allow||action.startsWith("save."),
  getContext:()=>({actorId:"system-admin",provenance:"student"}),d3:{systemActors:[{id:"system-admin",label:"Administration"}]},
  clock:()=>"2026-12-14T18:00:00Z",commandId:()=>"wifi-v29-"+(++seq)});
 const bank=newHost(),bX=near?48:96;
 const command=(target,type,params,id="cmd-"+(++seq))=>bank.assembly.dispatch({commandVersion:1,id,type,targetId:target,params,expectedRevision:bank.assembly.getSnapshot().revision});
 const put=(a,x,y=25)=>bank.radio.dispatch({type:"radio.position.set",targetId:a.id,params:{assetId:a.id,buildingId:place.id,x,y,z:0}});
 function setup(){
  ok(bank.radio.dispatch({type:"radio.plan.set",targetId:place.id,params:{buildingId:place.id,planId:"workshop",floors:[place.id]}}));
  ok(put(aps[0],24));ok(put(aps[1],bX));ok(put(pc,24));
 }
 const connect=()=>command(pc.id,"network.wifi.connect",{portId:port.id,automatic:true});
 const request=()=>command(pc.id,"network.dhcp.request",{portId:port.id});
 const query=type=>bank.assembly.query({type,targetId:pc.id,portId:port.id});
 const ping=()=>bank.assembly.query({type:"network.ping",sourceId:pc.id,sourcePortId:port.id,targetId:host.id,targetPortId:lan.id});
 const save=()=>JSON.parse(JSON.stringify(exportAutonomousPark(bank,scenario)));
 return {bank,newHost,scenario,scope,place,aps,pc,port,host,bX,setup,put,command,connect,request,query,ping,save,
  setAllowed:v=>{allow=v;}};
}
