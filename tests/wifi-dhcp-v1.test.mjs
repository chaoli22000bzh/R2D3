import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createRouter,configureRouterPort} from "../src/router-interfaces-v1.js";
import {configureRouterDhcp} from "../src/router-dhcp-service-v1.js";
import {createWifiAccessPoint,configureWifiAp,getWifiConfig} from "../src/wifi-ap-v1.js";
import {requestWifiRouterDhcp,formatWifiDhcpResult} from "../src/wifi-dhcp-v1.js";
function fixture(){
 const registry=createAssetRegistry(),ap=createWifiAccessPoint(registry,{name:"AP-01"}).asset;
 const router=createRouter(registry,{name:"RTR-01",ports:2}).asset;
 const profile=registry.createProfile("PC Wi-Fi").profile;
 assert.equal(registry.addPortGroup(profile.id,{type:"wifi",prefix:"WLAN",start:1,count:1}).success,true);
 const client=registry.createAsset(profile.id,{name:"PC portable"}).asset;
 const cable=registry.createCable().cable;
 assert.equal(registry.connectCableEnd(cable.id,0,ap.ports.find(p=>p.type==="ethernet-rj45").id).success,true);
 assert.equal(registry.connectCableEnd(cable.id,1,router.ports[1].id).success,true);
 assert.equal(configureRouterPort(registry,router.id,router.ports[1].id,{role:"lan",mode:"static",address:"192.168.10.1",prefix:24}).success,true);
 const pools=[{id:"wifi10",portId:router.ports[1].id,start:"192.168.10.100",end:"192.168.10.110",prefix:24,gateway:"192.168.10.1",dns:["192.168.10.1"],leaseSeconds:3600}];
 assert.equal(configureRouterDhcp(registry,router.id,{enabled:true,pools}).success,true);
 const ssids=[{...getWifiConfig(registry,ap.id).ssids[0],security:"wpa2-personal",password:"Ciel2026!",bands:["5"]}];
 assert.equal(configureWifiAp(registry,ap.id,{ssids}).success,true);
 const args={registry,apId:ap.id,routerId:router.id,clientId:client.id,password:"Ciel2026!",bands:["5"]};
 return {registry,ap,router,client,cable,pools,args};
}
test("Wi-Fi : attribution par le Core DHCP après vérification du câble physique",()=>{
 const f=fixture(),r=requestWifiRouterDhcp(f.args);
 assert.equal(r.success,true,JSON.stringify(r));
 assert.equal(r.address,"192.168.10.100");
 assert.equal(r.prefix,24);assert.equal(r.gateway,"192.168.10.1");
 assert.deepEqual(r.dns,["192.168.10.1"]);
});
test("Wi-Fi : câble débranché, aucune attribution, service restauré",()=>{
 const f=fixture();assert.equal(f.registry.disconnectCableEnd(f.cable.id,1).success,true);
 assert.equal(requestWifiRouterDhcp(f.args).code,"link_down");
 assert.equal(f.registry.connectCableEnd(f.cable.id,1,f.router.ports[1].id).success,true);
 assert.equal(requestWifiRouterDhcp(f.args).address,"192.168.10.100");
});
test("Wi-Fi : arrêt du DHCP, APIPA par moteur partagé, puis réactivation",()=>{
 const f=fixture();
 assert.equal(configureRouterDhcp(f.registry,f.router.id,{enabled:false,pools:f.pools}).success,true);
 const fail=requestWifiRouterDhcp(f.args);
 assert.equal(fail.code,"apipa",JSON.stringify(fail));assert.match(fail.address,/^169\.254\./);
 assert.equal(configureRouterDhcp(f.registry,f.router.id,{enabled:true,pools:f.pools}).success,true);
 assert.equal(requestWifiRouterDhcp(f.args).address,"192.168.10.100");
});
test("Wi-Fi : une authentification refusée n'attribue aucun bail",()=>{
 const f=fixture();assert.equal(requestWifiRouterDhcp({...f.args,password:"incorrect"}).code,"authentication_failed");
 assert.equal(configureWifiAp(f.registry,f.ap.id,{enabled:false}).success,true);
 assert.equal(requestWifiRouterDhcp(f.args).code,"ap_disabled");
});

test("MAC.3 : DHCP Wi-Fi routeur utilise la MAC du registre et conserve la MAC explicite",()=>{
 const f=fixture(),mac=f.client.ports[0].macAddress;
 assert.ok(mac);
 assert.equal(requestWifiRouterDhcp(f.args).macAddress,mac);
 assert.equal(requestWifiRouterDhcp({...f.args,macAddress:"02-00-00-00-10-99"}).macAddress,"02-00-00-00-10-99");
});

test("Wi-Fi : résultat Core APIPA épuisée distinct d'une attribution APIPA",()=>{
 const identity={clientId:"pc",apId:"ap",routerPortId:"lan"};
 const snapshot={runtime:{pc:{dhcpStatus:"apipa-exhausted"}},objectsById:{pc:{config:{
  ipv4:{mode:"dhcp",interfaceId:"wifi-logical",address:null,prefix:null,lease:null},
  networkOptions:{gateway:null,dns:[]},macAddress:"02-00-00-00-00-01"
 }}}};
 const exhausted=formatWifiDhcpResult(snapshot,identity);
 assert.equal(exhausted.success,false);
 assert.equal(exhausted.code,"apipa-exhausted");
 assert.match(exhausted.message,/épuisée/);
 assert.equal(exhausted.address,null);
 assert.equal(exhausted.prefix,null);
 assert.equal(exhausted.lease,null);
 assert.equal(exhausted.gateway,null);
 assert.deepEqual(exhausted.dns,[]);
 snapshot.runtime.pc.dhcpStatus="apipa";
 Object.assign(snapshot.objectsById.pc.config.ipv4,{address:"169.254.10.20",prefix:16});
 const assigned=formatWifiDhcpResult(snapshot,identity);
 assert.equal(assigned.success,false,"Le succès historique signifie bail DHCP attribué");
 assert.equal(assigned.code,"apipa");
 assert.equal(assigned.address,"169.254.10.20");
 assert.equal(assigned.prefix,16);
 assert.equal(assigned.lease,null);
 assert.equal(assigned.gateway,null);
 assert.deepEqual(assigned.dns,[]);
});

test("Wi-Fi : attribution DHCP du routeur via un raccordement exclusivement fibre LC",()=>{
 const registry=createAssetRegistry();
 const good=r=>assert.equal(r.success,true,JSON.stringify(r));
 const rp=registry.createProfile("Routeur fibre");good(rp);
 good(registry.addPortGroup(rp.profile.id,{type:"ethernet-fibre",prefix:"SFP",start:1,count:2}));
 for(const cap of ["ipv4-router","dhcp-server","ip-helper"])
  good(registry.setProfileNetworkCapability(rp.profile.id,cap,true));
 const rr=registry.createAsset(rp.profile.id,{name:"RTR-FIBRE"});good(rr);
 const router=rr.asset,lan=router.ports[1];
 const apProfile=registry.createProfile("Point d'accès Wi-Fi fibre");good(apProfile);
 good(registry.addPortGroup(apProfile.profile.id,{type:"ethernet-fibre",prefix:"SFP",start:1,count:1}));
 good(registry.addPortGroup(apProfile.profile.id,{type:"wifi",prefix:"RADIO",start:1,count:1}));
 good(registry.setProfileNetworkCapability(apProfile.profile.id,"wifi-ap",true));
 const ar=registry.createAsset(apProfile.profile.id,{name:"AP-FIBRE"});good(ar);
 const ap=ar.asset,apPort=ap.ports.find(p=>p.type==="ethernet-fibre");
 const cp=registry.createProfile("PC Wi-Fi");good(cp);
 good(registry.addPortGroup(cp.profile.id,{type:"wifi",prefix:"WLAN",start:1,count:1}));
 const cr=registry.createAsset(cp.profile.id,{name:"PC portable"});good(cr);
 const client=cr.asset;
 assert.equal(ap.ports.some(p=>p.type==="ethernet-rj45"),false);
 assert.equal(router.ports.some(p=>p.type==="ethernet-rj45"),false);
 const cable=registry.createCable({connectors:["lc-plug","lc-plug"]});good(cable);
 good(registry.connectCableEnd(cable.cable.id,0,apPort.id));
 good(registry.connectCableEnd(cable.cable.id,1,lan.id));
 assert.equal(registry.explorePhysicalPath(apPort.id,lan.id).connected,true);
 good(configureRouterPort(registry,router.id,lan.id,{role:"lan",mode:"static",address:"192.168.10.1",prefix:24}));
 good(configureRouterDhcp(registry,router.id,{enabled:true,pools:[
  {id:"wifi10",portId:lan.id,start:"192.168.10.100",end:"192.168.10.110",prefix:24,gateway:"192.168.10.1",dns:["192.168.10.1"],leaseSeconds:3600}
 ]}));
 const ssids=[{...getWifiConfig(registry,ap.id).ssids[0],security:"wpa2-personal",password:"Ciel2026!",bands:["5"]}];
 good(configureWifiAp(registry,ap.id,{ssids}));
 const result=requestWifiRouterDhcp({registry,apId:ap.id,routerId:router.id,clientId:client.id,password:"Ciel2026!",bands:["5"]});
 good(result);
 assert.equal(result.code,"lease");
 assert.equal(result.address,"192.168.10.100");
 assert.equal(result.prefix,24);
 assert.equal(result.gateway,"192.168.10.1");
 assert.deepEqual(result.dns,["192.168.10.1"]);
 assert.equal(result.routerPortId,lan.id);
 assert.ok(result.lease);
 const args={registry,apId:ap.id,routerId:router.id,clientId:client.id,password:"Ciel2026!",bands:["5"]};
 good(registry.disconnectCableEnd(cable.cable.id,1));
 const disconnected=requestWifiRouterDhcp(args);
 assert.equal(disconnected.success,false);
 assert.equal(disconnected.code,"link_down");
 good(registry.connectCableEnd(cable.cable.id,1,lan.id));
 const reconnected=requestWifiRouterDhcp(args);
 good(reconnected);
 assert.equal(reconnected.code,"lease");
 assert.equal(reconnected.address,"192.168.10.100");
});
