import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {createWifiAccessPoint,configureWifiAp} from "../src/wifi-ap-v1.js";
import {addSwitchVlan,setSwitchTrunkPort,setSwitchAccessPort} from "../src/vlan-v1.js";
import {setSwitchVlanInterface} from "../src/inter-vlan-routing-v1.js";
import {configureSwitchDhcp} from "../src/switch-dhcp-service-v1.js";
import {createWifiRadioController} from "../src/wifi-radio-controller-v29.js";
import {mountWifiCoverage} from "../src/wifi-radio-ui-v29.js";
const ok=r=>{if(!r.success)throw Error(JSON.stringify(r));return r;};
const r=createAssetRegistry(),place=ok(r.createPlace({name:"Atelier"})).place;
const ssid={id:"pro",name:"PRO",enabled:true,security:"wpa2-personal",password:"secret123",clientIsolation:false,vlanNumber:10,bands:["2.4"]};
const aps=["AP-A","AP-B"].map(name=>ok(createWifiAccessPoint(r,{name})).asset);
const sp=ok(r.createProfile("Switch L3")).profile;ok(r.addPortGroup(sp.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:3}));
for(const c of ["ethernet-switching","vlan","inter-vlan-routing","dhcp-server"])ok(r.setProfileNetworkCapability(sp.id,c,true));
const sw=ok(r.createAsset(sp.id,{name:"SW"})).asset;ok(addSwitchVlan(r,sw.id,10,"PRO"));ok(setSwitchVlanInterface(r,sw.id,10,"192.168.10.1",24,true));
ok(configureSwitchDhcp(r,sw.id,{enabled:true,pools:[{id:"v10",vlanNumber:10,start:"192.168.10.100",end:"192.168.10.110",prefix:24,gateway:"192.168.10.1",dns:[],leaseSeconds:3600}]}));
const cp=ok(r.createProfile("Portable")).profile;ok(r.addPortGroup(cp.id,{type:"wifi",prefix:"WIFI",start:1,count:1}));ok(r.addPortGroup(cp.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
const pc=ok(r.createAsset(cp.id,{name:"PC"})).asset,host=ok(r.createAsset(cp.id,{name:"SRV"})).asset,port=pc.ports.find(p=>p.type==="wifi"),lan=host.ports.find(p=>p.type==="ethernet-rj45");
ok(r.moveAssetToPlace(pc.id,place.id));ok(r.setAssetClientWifi(pc.id,port.id,{ssid:"PRO",security:ssid.security,password:ssid.password}));
ok(r.setAssetInterfaceIpv4(pc.id,port.id,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
for(const [i,ap] of aps.entries()){ok(r.moveAssetToPlace(ap.id,place.id));ok(configureWifiAp(r,ap.id,{ssids:[ssid]}));ok(setSwitchTrunkPort(r,sw.id,sw.ports[i].id,[10]));ok(r.connectNewCable(ap.ports.find(p=>p.type==="ethernet-rj45").id,sw.ports[i].id,["rj45-male","rj45-male"]));}
ok(setSwitchAccessPort(r,sw.id,sw.ports[2].id,10));ok(r.connectNewCable(lan.id,sw.ports[2].id,["rj45-male","rj45-male"]));ok(r.setAssetInterfaceIpv4(host.id,lan.id,{mode:"static",status:"connected",address:"192.168.10.2",prefix:24,gateway:null,dns:[]}));
const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"wifi-v29-recette",scenarioVersion:"1",registry:r.exportState()};
let assembly=createAssembly({scenario}),seq=0,controller,view;
const make=saved=>createWifiRadioController({assembly,can:()=>true,commandId:()=>"wifi-v29-"+(++seq),saved});
controller=make();
ok(controller.dispatch({type:"radio.plan.set",targetId:place.id,params:{buildingId:place.id,planId:"workshop",floors:[place.id]}}));
for(const [i,a] of [...aps,pc].entries())ok(controller.dispatch({type:"radio.position.set",targetId:a.id,params:{assetId:a.id,buildingId:place.id,x:[24,96,24][i],y:25,z:0}}));
ok(controller.dispatch({type:"radio.client.connect",targetId:pc.id,params:{portId:port.id}}));
const lease=assembly.dispatch({commandVersion:1,id:"dhcp-initial",type:"network.dhcp.request",targetId:pc.id,params:{portId:port.id}});
if(lease.status!=="applied")throw Error(JSON.stringify(lease));
function show(){
 const a=assembly.query({type:"network.wifi.association",targetId:pc.id,portId:port.id}),ip=assembly.query({type:"network.interfaces",targetId:pc.id}).interfaces.find(p=>p.id===port.id).ipv4;
 const ping=assembly.query({type:"network.ping",sourceId:pc.id,sourcePortId:port.id,targetId:host.id,targetPortId:lan.id});
 document.querySelector("#proof").textContent=(aps.find(p=>p.id===a.apId)?.name??"Non associé")+" | "+ip.address+" | Ping : "+(ping.success?"OK":"KO");
}
function mount(){view=mountWifiCoverage({root:document.querySelector("#coverage"),assembly,radio:controller});controller.subscribe(show);assembly.subscribe(show);show();}
mount();
document.querySelector("#save").onclick=()=>{const state=JSON.parse(JSON.stringify({assembly:assembly.exportState(),wifi:controller.exportState()}));view.destroy();assembly=createAssembly({scenario,savedState:state.assembly});controller=make(state.wifi);mount();};
