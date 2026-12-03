import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {createWifiAccessPoint,configureWifiAp} from "../src/wifi-ap-v1.js";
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
test("A2.4.5a : configuration distincte, authentification, association persistante et déconnexion",()=>{
 const f=fixture(),s=f.scenario();let h=createAssembly({scenario:s});
 const cmd=(id,type,params)=>h.dispatch({commandVersion:1,id,type,targetId:f.pc.id,params:{portId:f.port.id,...params}});
 const observe=()=>h.query({type:"network.wifi.association",targetId:f.pc.id,portId:f.port.id});
 const configure=(id,password)=>cmd(id,"network.wifi.set",{configuration:{ssid:"PRO",security:"wpa2-personal",password}});
 const connect=id=>cmd(id,"network.wifi.connect",{apId:f.ap.id,ssidId:f.ssid.id});
 assert.equal(observe().code,"not_associated");assert.equal(configure("wrong","incorrect123").status,"applied");
 const before=h.exportState();assert.equal(connect("fail").status,"rejected");assert.deepEqual(h.exportState(),before);
 assert.equal(configure("correct","secret123").status,"applied");assert.equal(observe().code,"not_associated");
 assert.equal(connect("connect").status,"applied");assert.equal(observe().success,true);assert.equal(observe().band,"5");
 const saved=h.exportState();assert.deepEqual(saved.modules.network,before.modules.network);h=createAssembly({scenario:s,savedState:saved});
 assert.deepEqual(h.exportState(),saved);assert.equal(observe().success,true);assert.deepEqual(h.exportState(),saved);
 assert.equal(cmd("disconnect","network.wifi.disconnect",{}).status,"applied");assert.equal(observe().code,"not_associated");
 assert.equal(h.query({type:"network.interfaces",targetId:f.pc.id}).interfaces.find(p=>p.id===f.port.id).clientWifi.ssid,"PRO");
 assert.equal(connect("again").status,"applied");assert.equal(configure("change","incorrect123").status,"applied");assert.equal(observe().code,"not_associated");
});
test("A2.4.5a : borne désactivée et incompatibilité de sécurité sans association fictive",()=>{
 const f=fixture();ok(f.r.setAssetClientWifi(f.pc.id,f.port.id,{ssid:"PRO",security:"wpa3-personal",password:"secret123"}));
 let h=createAssembly({scenario:f.scenario()});
 const connect=()=>h.dispatch({commandVersion:1,id:"connect",type:"network.wifi.connect",targetId:f.pc.id,params:{portId:f.port.id,apId:f.ap.id,ssidId:f.ssid.id}});
 assert.equal(connect().code,"security_incompatible");
 ok(f.r.setAssetClientWifi(f.pc.id,f.port.id,{ssid:"PRO",security:"wpa2-personal",password:"secret123"}));ok(configureWifiAp(f.r,f.ap.id,{enabled:false}));
 h=createAssembly({scenario:f.scenario()});assert.equal(connect().code,"ap_disabled");
});
