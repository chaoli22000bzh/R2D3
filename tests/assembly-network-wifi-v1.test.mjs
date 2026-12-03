import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {createWifiAccessPoint,configureWifiAp} from "../src/wifi-ap-v1.js";
import {addSwitchVlan,setSwitchAccessPort,setSwitchTrunkPort} from "../src/vlan-v1.js";
import {configureSwitchDhcp} from "../src/switch-dhcp-service-v1.js";
import {setSwitchAccessRule} from "../src/inter-vlan-access-policy-v1.js";
import {setSwitchInterVlanRouting,setSwitchVlanInterface} from "../src/inter-vlan-routing-v1.js";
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

test("A2.4.5b : association distincte du Trunk, domaine VLAN et coupure montante",()=>{
 const f=fixture(),r=f.r;
 const p=r.createProfile("Switch VLAN").profile;ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"P",start:1,count:4}));for(const c of ["ethernet-switching","vlan"])ok(r.setProfileNetworkCapability(p.id,c,true));
 const sw=r.createAsset(p.id,{name:"SW"}).asset;
 for(const n of [10,20])ok(addSwitchVlan(r,sw.id,n,"VLAN"+n));
 ok(setSwitchTrunkPort(r,sw.id,sw.ports[0].id,[10,20]));ok(setSwitchAccessPort(r,sw.id,sw.ports[1].id,10));ok(setSwitchAccessPort(r,sw.id,sw.ports[2].id,20));
 const wire=(x,y)=>{const c=r.createCable().cable;ok(r.connectCableEnd(c.id,0,x.id));ok(r.connectCableEnd(c.id,1,y.id));return c;};
 const uplink=wire(f.ap.ports.find(p=>p.type==="ethernet-rj45"),sw.ports[0]);
 const pc2=r.createAsset(f.pc.profileId,{name:"PC2"}).asset,pc3=r.createAsset(f.pc.profileId,{name:"PC3"}).asset;
 const lan=x=>x.ports.find(p=>p.type==="ethernet-rj45");wire(lan(pc2),sw.ports[1]);wire(lan(pc3),sw.ports[2]);
 ok(r.setAssetClientWifi(f.pc.id,f.port.id,{ssid:"PRO",security:"wpa2-personal",password:"secret123"}));
 const scenario=f.scenario();let h=createAssembly({scenario});
 const cmd=(id,type,targetId,params)=>{const a=h.dispatch({commandVersion:1,id,type,targetId,params});assert.equal(a.status,"applied",JSON.stringify(a));return a.result;};
 const query=type=>h.query({type,targetId:f.pc.id,portId:f.port.id});
 assert.equal(query("network.wifi.domain").code,"not_associated");
 cmd("connect","network.wifi.connect",f.pc.id,{portId:f.port.id,apId:f.ap.id,ssidId:f.ssid.id});
 const d=query("network.wifi.domain");assert.equal(d.success,true,JSON.stringify(d));assert.equal(d.vlanNumber,10);assert.ok(d.sourcePorts.includes(lan(pc2).id));assert.ok(!d.sourcePorts.includes(lan(pc3).id));
 const saved=h.exportState();assert.deepEqual(h.exportState(),saved);h=createAssembly({scenario,savedState:saved});assert.deepEqual(query("network.wifi.domain"),d);
 cmd("cut","cable.detach",uplink.id,{end:1});assert.equal(query("network.wifi.association").success,true);assert.equal(query("network.wifi.domain").code,"link_down");
 cmd("restore","cable.attach",uplink.id,{end:1,portId:sw.ports[0].id});assert.equal(query("network.wifi.domain").success,true);
 ok(setSwitchTrunkPort(r,sw.id,sw.ports[0].id,[20]));h=createAssembly({scenario:f.scenario()});
 cmd("connect","network.wifi.connect",f.pc.id,{portId:f.port.id,apId:f.ap.id,ssidId:f.ssid.id});
 assert.equal(query("network.wifi.association").success,true);assert.equal(query("network.wifi.domain").code,"vlan_blocked");
});

test("A2.4.5c : autorité DHCP commune Ethernet/Wi-Fi, DNS et reprise du bail",()=>{
 const f=fixture(),r=f.r;
 const p=r.createProfile("L3").profile;ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"P",start:1,count:4}));
 for(const c of ["ethernet-switching","vlan","inter-vlan-routing","dhcp-server"])ok(r.setProfileNetworkCapability(p.id,c,true));
 const sw=r.createAsset(p.id,{name:"SW"}).asset;
 ok(addSwitchVlan(r,sw.id,10,"VLAN10"));ok(setSwitchTrunkPort(r,sw.id,sw.ports[0].id,[10]));
 for(const i of [1,2])ok(setSwitchAccessPort(r,sw.id,sw.ports[i].id,10));
 ok(setSwitchVlanInterface(r,sw.id,10,"192.168.10.1",24));
 ok(configureSwitchDhcp(r,sw.id,{enabled:true,pools:[{id:"v10",vlanNumber:10,start:"192.168.10.100",end:"192.168.10.110",prefix:24,gateway:"192.168.10.1",dns:["192.168.10.2"],leaseSeconds:3600}]}));
 const pc2=r.createAsset(f.pc.profileId,{name:"PC2"}).asset,lan=pc2.ports.find(p=>p.type==="ethernet-rj45");
 ok(r.setAssetInterfaceIpv4(pc2.id,lan.id,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
 const sp=r.createProfile("DNS").profile;ok(r.addPortGroup(sp.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));ok(r.setProfileNetworkCapability(sp.id,"dns-server",true));
 const srv=r.createAsset(sp.id,{name:"DNS"}).asset;
 ok(r.setAssetInterfaceIpv4(srv.id,srv.ports[0].id,{mode:"static",status:"connected",address:"192.168.10.2",prefix:24,gateway:"192.168.10.1",dns:[]}));
 ok(r.setAssetDnsServerConfig(srv.id,{assetId:srv.id,enabled:true,zones:[{domain:"atelier.test",records:[{name:"host.atelier.test",type:"A",value:"192.168.10.2",ttl:120}]}]}));
 const wire=(x,y)=>{const c=r.createCable().cable;ok(r.connectCableEnd(c.id,0,x.id));ok(r.connectCableEnd(c.id,1,y.id));return c;};
 const uplink=wire(f.ap.ports.find(p=>p.type==="ethernet-rj45"),sw.ports[0]);wire(lan,sw.ports[1]);wire(srv.ports[0],sw.ports[2]);
 ok(r.setAssetClientWifi(f.pc.id,f.port.id,{ssid:"PRO",security:"wpa2-personal",password:"secret123"}));
 const scenario=f.scenario();let h=createAssembly({scenario});
 const cmd=(id,type,targetId,params)=>{const a=h.dispatch({commandVersion:1,id,type,targetId,params});assert.equal(a.status,"applied",JSON.stringify(a));return a.result;};
 cmd("connect","network.wifi.connect",f.pc.id,{portId:f.port.id,apId:f.ap.id,ssidId:f.ssid.id});
 const a=cmd("wifi","network.dhcp.request",f.pc.id,{portId:f.port.id}),b=cmd("lan","network.dhcp.request",pc2.id,{portId:lan.id});
 assert.equal(a.configuration.address,"192.168.10.100");assert.equal(b.configuration.address,"192.168.10.101");assert.equal(a.lease.serverId,b.lease.serverId);
 const dns=id=>cmd(id,"network.dns.clientResolve",f.pc.id,{portId:f.port.id,name:"host.atelier.test"}).dnsResult;
 assert.equal(dns("resolve").address,"192.168.10.2");
 cmd("cut","cable.detach",uplink.id,{end:1});assert.equal(dns("cached").fromCache,true);
 cmd("t1","simulation.advanceTime","simulation-clock",{seconds:1800});
 const key=f.pc.id+"/interface/"+f.port.id,read=()=>h.exportState().modules.network;
 assert.equal(read().runtime[key].dhcpLeasePhase,"t1-failed");assert.equal(dns("expired").status,"unavailable");
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);
 cmd("restore","cable.attach",uplink.id,{end:1,portId:sw.ports[0].id});cmd("t2","simulation.advanceTime","simulation-clock",{seconds:1350});
 assert.equal(read().runtime[key].dhcpLeasePhase,"renewed-t2");assert.equal(dns("again").address,"192.168.10.2");
});

test("A2.4.5d : isolation du SSID, filtrage invités directionnel et indépendance du LAN",()=>{
 const f=fixture(),r=f.r;
 const guest={...f.ssid,id:"guest",name:"GUEST",vlanNumber:20,clientIsolation:true};
 ok(configureWifiAp(r,f.ap.id,{ssids:[f.ssid,guest]}));
 const p=r.createProfile("L3").profile;ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"P",start:1,count:4}));
 for(const c of ["ethernet-switching","vlan","inter-vlan-routing"])ok(r.setProfileNetworkCapability(p.id,c,true));
 const sw=r.createAsset(p.id,{name:"SW"}).asset;
 for(const n of [10,20]){ok(addSwitchVlan(r,sw.id,n,"VLAN"+n));ok(setSwitchVlanInterface(r,sw.id,n,"192.168."+n+".1",24));}
 ok(setSwitchInterVlanRouting(r,sw.id,true));ok(setSwitchTrunkPort(r,sw.id,sw.ports[0].id,[10,20]));ok(setSwitchAccessPort(r,sw.id,sw.ports[1].id,10));ok(setSwitchAccessPort(r,sw.id,sw.ports[2].id,20));
 ok(setSwitchAccessRule(r,sw.id,{id:"guest-deny",sourceVlan:20,targetVlan:10,enabled:true}));
 const make=(name)=>r.createAsset(f.pc.profileId,{name}).asset;
 const g1=make("G1"),g2=make("G2"),wired=make("LAN"),guestLan=make("GuestLAN");
 const wifi=a=>a.ports.find(p=>p.type==="wifi"),lan=a=>a.ports.find(p=>p.type==="ethernet-rj45");
 const ip=(a,p,n,host)=>ok(r.setAssetInterfaceIpv4(a.id,p.id,{mode:"static",status:"connected",address:"192.168."+n+"."+host,prefix:24,gateway:"192.168."+n+".1",dns:[]}));
 for(const [a,s,n,host] of [[f.pc,f.ssid,10,10],[g1,guest,20,10],[g2,guest,20,11]]){
  ip(a,wifi(a),n,host);ok(r.setAssetClientWifi(a.id,wifi(a).id,{ssid:s.name,security:s.security,password:s.password}));
 }
 ip(wired,lan(wired),10,20);ip(guestLan,lan(guestLan),20,20);
 const wire=(x,y)=>{const c=r.createCable().cable;ok(r.connectCableEnd(c.id,0,x.id));ok(r.connectCableEnd(c.id,1,y.id));};
 wire(lan(f.ap),sw.ports[0]);wire(lan(wired),sw.ports[1]);wire(lan(guestLan),sw.ports[2]);
 const build=()=>{const h=createAssembly({scenario:f.scenario()});for(const [a,s] of [[f.pc,f.ssid],[g1,guest],[g2,guest]])assert.equal(h.dispatch({commandVersion:1,id:"connect-"+a.id,type:"network.wifi.connect",targetId:a.id,params:{portId:wifi(a).id,apId:f.ap.id,ssidId:s.id}}).status,"applied");return h;};
 let h=build();
 const ping=(a,b,ap=wifi(a),bp=wifi(b))=>h.query({type:"network.ping",sourceId:a.id,sourcePortId:ap.id,targetId:b.id,targetPortId:bp.id});
 assert.equal(ping(g1,g2).success,false);assert.equal(ping(g1,f.pc).code,"access_denied");
 assert.equal(ping(f.pc,g1).success,true);assert.equal(ping(g1,wired,wifi(g1),lan(wired)).code,"access_denied");
 assert.equal(ping(f.pc,wired,wifi(f.pc),lan(wired)).success,true);assert.equal(ping(g1,guestLan,wifi(g1),lan(guestLan)).success,true);
 const state=h.exportState();assert.deepEqual(h.exportState(),state);
 ok(configureWifiAp(r,f.ap.id,{ssids:[f.ssid,{...guest,clientIsolation:false}]}));h=build();assert.equal(ping(g1,g2).success,true);assert.equal(ping(g1,f.pc).code,"access_denied");
});
