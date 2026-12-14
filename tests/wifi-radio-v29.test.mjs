import {projectActivePark} from "../src/archir-core-v1.js";
import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {createWifiAccessPoint,configureWifiAp} from "../src/wifi-ap-v1.js";
import {updateWifiRoaming} from "../src/wifi-roaming-v1.js";
import {addSwitchVlan,setSwitchAccessPort,setSwitchTrunkPort} from "../src/vlan-v1.js";
import {configureSwitchDhcp} from "../src/switch-dhcp-service-v1.js";
import {setSwitchAccessRule} from "../src/inter-vlan-access-policy-v1.js";
import {setSwitchInterVlanRouting,setSwitchVlanInterface} from "../src/inter-vlan-routing-v1.js";
import {createRouter,configureRouterPort} from "../src/router-interfaces-v1.js";
import {configureRouterDhcp} from "../src/router-dhcp-service-v1.js";
import {setInterfaceIpHelper} from "../src/ip-helper-v1.js";
const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
function fixture(){
 const r=createAssetRegistry(),ap=createWifiAccessPoint(r,{name:"AP"}).asset;
 const ssid={id:"pro",name:"PRO",enabled:true,security:"wpa2-personal",password:"secret123",clientIsolation:false,vlanNumber:10,bands:["5"]};
 ok(configureWifiAp(r,ap.id,{enabled:true,ssids:[ssid]}));
 const p=r.createProfile("Portable").profile;
 ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));ok(r.addPortGroup(p.id,{type:"wifi",prefix:"WIFI",start:1,count:1}));
 const pc=r.createAsset(p.id,{name:"PC"}).asset,port=pc.ports.find(p=>p.type==="wifi");
 ok(r.setAssetInterfaceIpv4(pc.id,port.id,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
 const scenario=()=>({format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a245a",scenarioVersion:"1",registry:r.exportState()});
 return {r,ap,ssid,pc,port,scenario};
}
import {createWifiRadioController} from "../src/wifi-radio-controller-v29.js";
import {emptyRadioState,setRadioPlan,setRadioPosition,restoreRadioState} from "../src/wifi-radio-state-v29.js";
import {observeRadioCoverage} from "../src/wifi-radio-assembly-v29.js";
test("V29 / AUD-021 : contrôleur radio, vrai bail et réseau de gestion",()=>{
 const f=fixture(),r=f.r;
 const checked=result=>{ok(result);return result;};
 const aps=[f.ap,checked(createWifiAccessPoint(r,{name:"AP-B"})).asset,checked(createWifiAccessPoint(r,{name:"AP-C"})).asset];
 const place=checked(r.createPlace({name:"Atelier"})).place;
 for(const a of [...aps,f.pc])ok(r.moveAssetToPlace(a.id,place.id));
 for(const [i,ap] of aps.entries()){
  ok(configureWifiAp(r,ap.id,{enabled:true,ssids:[{...f.ssid,bands:["2.4"],vlanNumber:i===2?20:10}]}));
  ok(r.setAssetManagementConfig(ap.id,{assetId:ap.id,mode:"static",address:"192.168.1."+(11+i),prefix:24,gateway:null,dns:[],lease:null}));
 }
 const p=checked(r.createProfile("Switch L3 AUD-021")).profile;
 ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:5}));
 for(const cap of ["ethernet-switching","vlan","inter-vlan-routing","dhcp-server"])ok(r.setProfileNetworkCapability(p.id,cap,true));
 const sw=checked(r.createAsset(p.id,{name:"SW-AUD-021"})).asset;
 for(const n of [10,20])ok(addSwitchVlan(r,sw.id,n,"VLAN"+n));
 for(const [i,ap] of aps.entries()){
  ok(setSwitchTrunkPort(r,sw.id,sw.ports[i].id,[1,10,20]));
  ok(r.connectNewCable(ap.ports.find(q=>q.type==="ethernet-rj45").id,sw.ports[i].id,["rj45-male","rj45-male"]));
 }
 for(const n of [10,20])ok(setSwitchVlanInterface(r,sw.id,n,"192.168."+n+".1",24,true));
 ok(configureSwitchDhcp(r,sw.id,{enabled:true,pools:[10,20].map(n=>({id:"v"+n,vlanNumber:n,start:"192.168."+n+".100",end:"192.168."+n+".110",prefix:24,gateway:"192.168."+n+".1",dns:[],leaseSeconds:3600}))}));
 const hosts=[10,20].map(n=>checked(r.createAsset(f.pc.profileId,{name:"SRV-V"+n})).asset);
 const lan=x=>x.ports.find(q=>q.type==="ethernet-rj45");
 for(const [i,n] of [10,20].entries()){
  ok(setSwitchAccessPort(r,sw.id,sw.ports[i+3].id,n));
  ok(r.connectNewCable(lan(hosts[i]).id,sw.ports[i+3].id,["rj45-male","rj45-male"]));
  ok(r.setAssetInterfaceIpv4(hosts[i].id,lan(hosts[i]).id,{mode:"static",status:"connected",address:"192.168."+n+".2",prefix:24,gateway:"192.168."+n+".1",dns:[]}));
 }
 ok(r.setAssetClientWifi(f.pc.id,f.port.id,{ssid:"PRO",security:"wpa2-personal",password:"secret123"}));
 const scenario=f.scenario();let h=createAssembly({scenario});
 let seq=0;const cmd=(type,targetId,params)=>{const a=h.dispatch({commandVersion:1,id:"roam-audit-"+(++seq),type,targetId,params});assert.equal(a.status,"applied",JSON.stringify(a));return a.result;};
 const query=type=>h.query({type,targetId:f.pc.id,portId:f.port.id});
 const ping=i=>h.query({type:"network.ping",sourceId:f.pc.id,sourcePortId:f.port.id,targetId:hosts[i].id,targetPortId:lan(hosts[i]).id});
 const key=f.pc.id+"/interface/"+f.port.id;
 const read=()=>h.exportState().modules.network.objectsById[key].config;
 const mgmt=()=>aps.map(ap=>h.query({type:"asset.get",targetId:ap.id}).asset.managementConfig);
 const beforeMgmt=mgmt();
 const controller=createWifiRadioController({assembly:h,can:()=>true,commandId:()=>"radio-"+(++seq)});
 const put=(a,x)=>controller.dispatch({type:"radio.position.set",targetId:a.id,params:{assetId:a.id,buildingId:place.id,x,y:25,z:0}});
 ok(controller.dispatch({type:"radio.plan.set",targetId:place.id,params:{buildingId:place.id,planId:"workshop",floors:[place.id]}}));
 // L'implantation initiale décrit la position du matériel déjà raccordé.
 for(const [i,ap] of aps.entries())ok(put(ap,[24,96,116][i]));
 ok(put(f.pc,24));
 const initial=controller.dispatch({type:"radio.client.connect",targetId:f.pc.id,params:{portId:f.port.id}});
 assert.equal(initial.apId,aps[0].id);assert.equal(query("network.wifi.association").apId,aps[0].id);
 const first=cmd("network.dhcp.request",f.pc.id,{portId:f.port.id});
 assert.equal(first.configuration.address,"192.168.10.100",JSON.stringify(first));assert.equal(first.lease.poolId,"v10");
 const initialConfig=structuredClone(read());
 assert.equal(ping(0).success,true);assert.equal(ping(1).success,false);
 const moved=put(f.pc,96).roaming[0];
 assert.equal(moved.code,"wifi_roamed");assert.equal(moved.apId,aps[1].id);assert.notEqual(moved.bssid,initial.bssid);
 assert.equal(query("network.wifi.association").apId,aps[1].id);
 assert.equal(query("network.wifi.domain").vlanNumber,10);
 assert.deepEqual(read(),initialConfig);assert.equal(ping(0).success,true);assert.equal(ping(1).success,false);
 assert.deepEqual(mgmt(),beforeMgmt);
 const center=put(f.pc,60).roaming[0];assert.equal(center.code,"wifi_unchanged");assert.equal(center.apId,aps[1].id);
 const different=put(f.pc,116).roaming[0];
 assert.ok(!different.candidates.some(a=>a.apId===aps[2].id));assert.notEqual(different.apId,aps[2].id);
 assert.deepEqual(read(),initialConfig);
 const back=put(f.pc,24).roaming[0];assert.equal(back.apId,aps[0].id);assert.equal(back.bssid,initial.bssid);assert.equal(query("network.wifi.association").apId,aps[0].id);
 assert.deepEqual(read(),initialConfig);assert.equal(ping(0).success,true);
 const saved=h.exportState(),radioSaved=controller.exportState();h=createAssembly({scenario,savedState:saved});
 const restored=createWifiRadioController({assembly:h,can:()=>true,commandId:()=>"restored-"+(++seq),saved:JSON.parse(JSON.stringify(radioSaved))});
 assert.deepEqual(restored.exportState(),radioSaved);
 assert.deepEqual(h.exportState(),saved);assert.equal(query("network.wifi.association").apId,aps[0].id);
 assert.deepEqual(read(),initialConfig);assert.deepEqual(mgmt(),beforeMgmt);assert.equal(ping(0).success,true);
});

test("Plans historiques, implantation, diagnostic et auto-canal sans mutation du registre",()=>{
 const f=fixture(),r=f.r,place=r.createPlace({name:"Atelier"}).place,b=createWifiAccessPoint(r,{name:"AP-B"}).asset;
 for(const a of [f.ap,b,f.pc])ok(r.moveAssetToPlace(a.id,place.id));
 const snapshot=()=>r.exportState();
 let state=emptyRadioState();
 const set=result=>{ok(result);state=result.state;};
 set(setRadioPlan(state,snapshot(),{buildingId:place.id,planId:"workshop",floors:[place.id]}));
 const put=(a,x)=>set(setRadioPosition(state,snapshot(),{assetId:a.id,buildingId:place.id,x,y:25,z:0}));
 put(f.ap,30);put(b,31);
 const before=snapshot(),observe=()=>observeRadioCoverage({registry:snapshot(),state,buildingId:place.id,band:"2.4"});
 let view=observe();ok(view);assert.notEqual(view.assignments[0].channel,view.assignments[1].channel);
 assert.equal(view.diagnostic.pairs[0].classification,"canaux_distincts");
 assert.deepEqual(snapshot(),before);
 const radios=channel=>({"2.4":{enabled:true,channel},"5":{enabled:true,channel:36},"6":{enabled:false,channel:"auto"}});
 for(const a of [f.ap,b])ok(configureWifiAp(r,a.id,{radios:radios(6)}));
 view=observe();assert.equal(view.diagnostic.pairs[0].classification,"partage_canal");
 assert.equal(view.assignments[0].channel,6);
 put(b,110);
 // À 80 m dans le même atelier, la grille historique reste couverte en commun.
 view=observe();assert.ok(view.diagnostic.pairs[0].overlapPoints>0);
 assert.equal(view.diagnostic.pairs[0].classification,"partage_canal");
 put(f.ap,10); // De l’autre côté du mur plein à x=20.
 view=observe();assert.equal(view.diagnostic.pairs[0].classification,"reuse_distance");
 assert.equal(view.diagnostic.pairs[0].overlapPoints,0);
 assert.deepEqual(restoreRadioState(JSON.parse(JSON.stringify(state)),snapshot()),state);
 assert.deepEqual(restoreRadioState(undefined,snapshot()),emptyRadioState());
 assert.throws(()=>restoreRadioState({...state,positions:[...state.positions,{...state.positions[0],assetId:"inconnu"}]},snapshot()));
 const cable=r.connectNewCable(f.ap.ports.find(p=>p.type==="ethernet-rj45").id,f.pc.ports.find(p=>p.type==="ethernet-rj45").id,["rj45-male","rj45-male"]);ok(cable);
 const refusal=setRadioPosition(state,snapshot(),{assetId:f.ap.id,buildingId:place.id,x:32,y:25,z:0});
 assert.equal(refusal.code,"asset_connected");
});
test("Parc V28 sans plan : aucune connexion automatique ni altération à l'export",()=>{
 const f=fixture(),h=createAssembly({scenario:f.scenario()}),before=h.exportState();
 const radio=createWifiRadioController({assembly:h,can:()=>true,commandId:()=>"never"});
 assert.deepEqual(radio.getState(),emptyRadioState());assert.deepEqual(h.exportState(),before);
 assert.equal(radio.dispatch({type:"radio.client.connect",targetId:f.pc.id,params:{portId:f.port.id}}).code,"radio_position_missing");
 assert.deepEqual(h.exportState(),before);
});
