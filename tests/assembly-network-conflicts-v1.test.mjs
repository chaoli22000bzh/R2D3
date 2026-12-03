import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {addSwitchVlan,setSwitchAccessPort,setSwitchTrunkPort} from "../src/vlan-v1.js";
import {createWifiAccessPoint,configureWifiAp} from "../src/wifi-ap-v1.js";
import {setSwitchVlanInterface} from "../src/inter-vlan-routing-v1.js";
const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
function fixture(){
 const r=createAssetRegistry(),p=r.createProfile("PC").profile;
 ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:2}));ok(r.addPortGroup(p.id,{type:"wifi",prefix:"WIFI",start:1,count:1}));
 const make=name=>r.createAsset(p.id,{name}).asset;
 const a=make("A"),b=make("B"),c=make("C"),d=make("D");
 const s=r.createProfile("SW").profile;ok(r.addPortGroup(s.id,{type:"ethernet-rj45",prefix:"P",start:1,count:6}));
 for(const cap of ["ethernet-switching","vlan","inter-vlan-routing"])ok(r.setProfileNetworkCapability(s.id,cap,true));
 const sw=r.createAsset(s.id,{name:"SW"}).asset;
 for(const n of [10,20])ok(addSwitchVlan(r,sw.id,n,"VLAN"+n));
 for(const i of [0,1,2])ok(setSwitchAccessPort(r,sw.id,sw.ports[i].id,10));
 ok(setSwitchAccessPort(r,sw.id,sw.ports[3].id,20));ok(setSwitchTrunkPort(r,sw.id,sw.ports[4].id,[10,20]));
 const wire=(x,y)=>{const c=r.createCable().cable;ok(r.connectCableEnd(c.id,0,x.id));ok(r.connectCableEnd(c.id,1,y.id));return c;};
 const ip=(a,p,host)=>ok(r.setAssetInterfaceIpv4(a.id,p.id,{mode:"static",status:"connected",address:"192.168.10."+host,prefix:24,gateway:"192.168.10.1",dns:[]}));
 for(const [i,x] of [a,b,c,d].entries()){wire(x.ports[0],sw.ports[i]);ip(x,x.ports[0],i===1?11:10);}
 const scenario=()=>({format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a246a",scenarioVersion:"1",registry:r.exportState()});
 return {r,a,b,c,d,sw,wire,ip,scenario};
}
const conflicts=h=>h.query({type:"network.ipv4Conflicts"}).conflicts;
const ping=(h,a,b,ap=a.ports[0],bp=b.ports[0])=>h.query({type:"network.ping",sourceId:a.id,sourcePortId:ap.id,targetId:b.id,targetPortId:bp.id});
test("A2.4.6a : troisième équipement en conflit, VLAN isolé et correction",()=>{
 const f=fixture(),{a,b,c,d}=f;const scenario=f.scenario();let h=createAssembly({scenario});
 assert.equal(conflicts(h).length,1);assert.equal(ping(h,a,b).conflict,true);
 const saved=h.exportState();assert.deepEqual(h.exportState(),saved);h=createAssembly({scenario,savedState:saved});assert.deepEqual(conflicts(h),conflicts(createAssembly({scenario})));
 const result=h.dispatch({commandVersion:1,id:"fix",type:"network.ipv4.set",targetId:c.id,params:{portId:c.ports[0].id,configuration:{mode:"static",status:"connected",address:"192.168.10.12",prefix:24,gateway:"192.168.10.1",dns:[]}}});
 assert.equal(result.status,"applied");assert.equal(conflicts(h).length,0);assert.equal(ping(h,a,b).success,true);
 assert.equal(ping(h,a,d).success,false);
});
test("A2.4.6a : collision Wi-Fi/Ethernet et SVI dans le domaine réel",()=>{
 const f=fixture(),{r,a,b,c,d,sw}=f;
 f.ip(c,c.ports[0],12);
 const ap=createWifiAccessPoint(r,{name:"AP"}).asset;
 ok(configureWifiAp(r,ap.id,{enabled:true,ssids:[{id:"s",name:"PRO",enabled:true,security:"open",password:"",clientIsolation:false,vlanNumber:10,bands:["5"]}]}));
 f.wire(ap.ports.find(p=>p.type==="ethernet-rj45"),sw.ports[4]);
 const radio=d.ports.find(p=>p.type==="wifi");f.ip(d,radio,10);ok(r.setAssetClientWifi(d.id,radio.id,{ssid:"PRO",security:"open",password:""}));
 const h=createAssembly({scenario:f.scenario()});
 assert.equal(conflicts(h).length,0);
 assert.equal(h.dispatch({commandVersion:1,id:"connect",type:"network.wifi.connect",targetId:d.id,params:{portId:radio.id,apId:ap.id,ssidId:"s"}}).status,"applied");
 assert.equal(conflicts(h).length,1);assert.equal(ping(h,a,b).conflict,true);
 assert.equal(h.dispatch({commandVersion:1,id:"disconnect",type:"network.wifi.disconnect",targetId:d.id,params:{portId:radio.id}}).status,"applied");
 assert.equal(conflicts(h).length,0);
 ok(setSwitchVlanInterface(r,sw.id,10,"192.168.10.10",24));
 const h2=createAssembly({scenario:f.scenario()});assert.equal(conflicts(h2).length,1);assert.equal(ping(h2,a,b).conflict,true);
});
