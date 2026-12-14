import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,installNetCamProfile} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {createAssemblyNetCamRegistry} from "../src/assembly-netcam-ui-v1.js";

const ok=r=>{assert.equal(r.success,true,JSON.stringify(r));return r;};
function fixture(){
 const registry=createAssetRegistry(undefined,{explicitInternet:true});
 const profile=ok(installNetCamProfile(registry)).profile;
 ok(registry.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 ok(registry.addPortGroup(profile.id,{type:"wifi",prefix:"WIFI",start:1,count:1}));
 const cam=ok(registry.createAsset(profile.id,{name:"CAM01"})).asset;
 const box=ok(registry.createBoxComposite("BOX01")).asset;
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"bk-r14",scenarioVersion:"1",registry:registry.exportState()};
 const assembly=createAssembly({scenario});
 let seq=0;const commandId=()=>"bk-r14-"+(++seq);
 const adapter=createAssemblyNetCamRegistry({assembly,commandId});
 const lan=cam.ports.find(p=>p.type==="ethernet-rj45"),wifi=cam.ports.find(p=>p.type==="wifi");
 const ip=port=>assembly.query({type:"network.interfaces",targetId:cam.id}).interfaces.find(p=>p.id===port.id).ipv4;
 const request=port=>adapter.requestDhcp({assetId:cam.id,portId:port.id});
 const connect=()=>assembly.dispatch({commandVersion:1,id:commandId(),type:"network.wifi.connect",targetId:cam.id,params:{portId:wifi.id,apId:box.id,ssidId:"ssid-1"}});
 return {registry,cam,box,scenario,assembly,adapter,lan,wifi,ip,request,connect};
}
test("BK-R14 : Ethernet isolé APIPA, radio non configurée sans adresse",()=>{
 const f=fixture();
 const wired=ok(f.request(f.lan));
 assert.equal(wired.code,"apipa");assert.match(f.ip(f.lan).address,/^169\.254\./);assert.equal(f.ip(f.lan).prefix,16);
 assert.equal(f.request(f.wifi).success,false);
 assert.equal(f.ip(f.wifi)?.address??null,null);
 const before=f.assembly.exportState();
 assert.equal(f.request(f.wifi).success,false);
 assert.deepEqual(f.assembly.exportState(),before);
});
test("BK-R14 : authentification Wi-Fi refusée puis bail DHCP natif",()=>{
 const f=fixture();
 assert.equal(f.request(f.wifi).success,false);
 ok(f.adapter.registry.setAssetClientWifi(f.cam.id,f.wifi.id,{ssid:"BOX-WIFI",security:"wpa2-personal",password:"incorrect123"}));
 const before=f.assembly.exportState();
 assert.equal(f.connect().status,"rejected");assert.deepEqual(f.assembly.exportState(),before);
 assert.equal(f.ip(f.wifi)?.address??null,null);
 ok(f.adapter.registry.setAssetClientWifi(f.cam.id,f.wifi.id,{ssid:"BOX-WIFI",security:"wpa2-personal",password:"12345678"}));
 assert.equal(f.connect().status,"applied");
 const dhcp=ok(f.request(f.wifi));
 assert.equal(dhcp.address,"192.168.1.100");assert.equal(f.ip(f.wifi).gateway,"192.168.1.1");
 assert.deepEqual(f.ip(f.wifi).dns,["192.168.1.1"]);
 const saved=f.assembly.exportState();
 assert.deepEqual(createAssembly({scenario:f.scenario,savedState:saved}).exportState(),saved);
});
