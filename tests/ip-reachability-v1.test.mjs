import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,restoreAssetRegistry} from "../src/asset-profiles.js";
import {createRouter,configureRouterPort} from "../src/router-interfaces-v1.js";
import {configureRemoteVpn,connectRemoteVpn,setRemoteVpnEnabled,validateRemoteVpnSession} from "../src/router-vpn-remote-v1.js";
import {createIpReachability} from "../src/ip-reachability-v1.js";
import {createEngine} from "../src/r2d3-core.js";
function fixture(){
 const registry=createAssetRegistry(),router=createRouter(registry,{name:"RTR-01"}).asset;
 const profile=registry.createProfile("PC RJ45").profile;
 assert.ok(registry.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"NIC",start:1,count:1}).success);
 const nomad=registry.createAsset(profile.id,{name:"PC-NOMADE"}).asset;
 const server=registry.createAsset(profile.id,{name:"SRV-LOCAL"}).asset;
 const cable=(a,b)=>{
  const c=registry.createCable().cable;
  assert.ok(registry.connectCableEnd(c.id,0,a).success);
  assert.ok(registry.connectCableEnd(c.id,1,b).success);
  return c.id;
 };
 const wan=router.ports[0].id,lan=router.ports[1].id;
 const wanCable=cable(nomad.ports[0].id,wan),lanCable=cable(server.ports[0].id,lan);
 assert.ok(configureRouterPort(registry,router.id,wan,{role:"wan",mode:"static",address:"203.0.113.10",prefix:24}).success);
 assert.ok(configureRouterPort(registry,router.id,lan,{role:"lan",mode:"static",address:"192.168.10.1",prefix:24}).success);
 const addresses={
  [nomad.id]:{address:"203.0.113.20",prefix:24,gateway:"203.0.113.10"},
  [server.id]:{address:"192.168.10.10",prefix:24,gateway:"192.168.10.1"}
 };
 for(const a of [nomad,server])assert.ok(registry.setAssetInterfaceIpv4(a.id,a.ports[0].id,{mode:"static",status:"connected",...addresses[a.id],dns:[]}).success);
 const settings={wanPortId:wan,lanPortId:lan,vpnNetwork:"10.8.0.0",vpnPrefix:24,username:"eleve",password:"demo",enabled:true};
 const credentials={serverAddress:"203.0.113.10",username:"eleve",password:"demo"};
 const configure=()=>configureRemoteVpn(registry,router.id,settings);
 const connect=(options=credentials)=>connectRemoteVpn(registry,router.id,nomad.id,addresses,options);
 return {registry,router,nomad,server,wan,lan,wanCable,lanCable,addresses,settings,credentials,configure,connect};
}

function setup(){
 const f=fixture();assert.ok(f.configure().success);
 const host=createIpReachability({registry:f.registry});
 const connect=()=>host.connect({routerId:f.router.id,clientId:f.nomad.id,credentials:f.credentials});
 const ping=()=>host.observe({sourceId:f.nomad.id,targetId:f.server.id});
 return {...f,host,connect,ping};
}
test("IP-VPN: no WAN bypass, successful connection, cable recovery",()=>{
 const f=setup();assert.equal(f.ping().code,"vpn_required");assert.ok(f.connect().success);
 assert.equal(f.ping().success,true,JSON.stringify(f.ping()));
 f.registry.disconnectCableEnd(f.wanCable,1);assert.equal(f.ping().success,false);
 f.registry.connectCableEnd(f.wanCable,1,f.wan);assert.equal(f.ping().success,true);
});
for(const event of ["router","client","vpn","account"])test("IP-VPN: permanent invalidation "+event,()=>{
 const f=setup();assert.ok(f.connect().success);
 if(event==="router"||event==="client"){
  const id=event==="router"?f.router.id:f.nomad.id;
  assert.ok(f.registry.updateAsset(id,{status:"Hors service"}).success);
  assert.ok(f.registry.updateAsset(id,{status:"En service"}).success);
 }else if(event==="vpn"){
  assert.ok(setRemoteVpnEnabled(f.registry,f.router.id,false).success);
  assert.ok(setRemoteVpnEnabled(f.registry,f.router.id,true).success);
 }else{
  assert.ok(configureRemoteVpn(f.registry,f.router.id,{...f.settings,accounts:[{username:"eleve",password:"demo",enabled:false}]}).success);
  assert.ok(f.configure().success);
 }
 assert.equal(f.ping().success,false);assert.equal(f.host.getSession(f.nomad.id),null);
 assert.ok(f.connect().success);assert.equal(f.ping().success,true);
});
test("IP-VPN: restored registry does not accept old session",()=>{
 const f=fixture();assert.ok(f.configure().success);
 const old=f.connect();assert.ok(old.success);
 assert.equal(validateRemoteVpnSession(restoreAssetRegistry(f.registry.exportState()),old.session).success,false);
});
test("IP-VPN: injected Core checks service through host, no fallback",()=>{
 const f=setup();
 const objects=[f.nomad,f.server].map((a,i)=>({id:"n"+i,assetId:a.id,name:a.name,kind:"ethernet-endpoint",ports:[{id:"eth0",type:"rj45"}],config:{ipv4:{interfaceId:"eth0",mode:"static",address:f.addresses[a.id].address,prefix:24},...(i?{applicationServices:{smb:true}}:{})},runtime:{}}));
 const engine=createEngine({format:"r2d3-scenario",schemaVersion:1,scenarioId:"ip-vpn",scenarioVersion:"1.0.0",capabilities:{network:true},objects,links:[]},f.host.coreOptions({[f.nomad.id]:"n0",[f.server.id]:"n1"}));
 const probe=()=>engine.query({type:"network.applicationReachability",sourceId:"n0",targetId:"n1",service:"smb"});
 assert.equal(probe().status,"unreachable");assert.ok(f.connect().success);assert.equal(probe().status,"reachable");
 f.host.disconnect(f.nomad.id);assert.equal(probe().status,"unreachable");
});
