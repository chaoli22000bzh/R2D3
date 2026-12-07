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

test("A2.4.5e : Wi-Fi vers DMZ via routeur, double panne et restauration",()=>{
 const f=fixture(),r=f.r;
 const p=r.createProfile("L2").profile;ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"P",start:1,count:3}));
 for(const c of ["ethernet-switching","vlan"])ok(r.setProfileNetworkCapability(p.id,c,true));
 const sw=r.createAsset(p.id,{name:"SW"}).asset;
 ok(addSwitchVlan(r,sw.id,10,"VLAN10"));ok(setSwitchTrunkPort(r,sw.id,sw.ports[0].id,[10]));ok(setSwitchAccessPort(r,sw.id,sw.ports[1].id,10));
 const router=createRouter(r,{name:"RTR",ports:3}).asset;
 ok(configureRouterPort(r,router.id,router.ports[0].id,{role:"lan",mode:"static",address:"192.168.10.1",prefix:24}));
 ok(configureRouterPort(r,router.id,router.ports[1].id,{role:"dmz",mode:"static",address:"192.168.20.1",prefix:24}));
 const srv=r.createAsset(f.pc.profileId,{name:"DMZ"}).asset,lan=a=>a.ports.find(p=>p.type==="ethernet-rj45");
 const config=(address,gateway)=>({mode:"static",status:"connected",address,prefix:24,gateway,dns:[]});
 ok(r.setAssetInterfaceIpv4(f.pc.id,f.port.id,config("192.168.10.10","192.168.10.1")));
 ok(r.setAssetInterfaceIpv4(srv.id,lan(srv).id,config("192.168.20.10","192.168.20.1")));
 ok(r.setAssetClientWifi(f.pc.id,f.port.id,{ssid:"PRO",security:"wpa2-personal",password:"secret123"}));
 const wire=(x,y)=>{const c=r.createCable().cable;ok(r.connectCableEnd(c.id,0,x.id));ok(r.connectCableEnd(c.id,1,y.id));return c;};
 const uplink=wire(lan(f.ap),sw.ports[0]);wire(sw.ports[1],router.ports[0]);wire(router.ports[1],lan(srv));
 const scenario=f.scenario();let h=createAssembly({scenario});
 const cmd=(id,type,targetId,params)=>{const a=h.dispatch({commandVersion:1,id,type,targetId,params});assert.equal(a.status,"applied",JSON.stringify(a));};
 const ping=(reverse=false)=>h.query({type:"network.ping",sourceId:reverse?srv.id:f.pc.id,sourcePortId:reverse?lan(srv).id:f.port.id,targetId:reverse?f.pc.id:srv.id,targetPortId:reverse?f.port.id:lan(srv).id});
 cmd("connect","network.wifi.connect",f.pc.id,{portId:f.port.id,apId:f.ap.id,ssidId:f.ssid.id});
 assert.equal(ping().success,true,JSON.stringify(ping()));assert.equal(ping(true).success,false);assert.match(ping(true).reason,/DMZ/);
 cmd("bad-gateway","network.ipv4.set",f.pc.id,{portId:f.port.id,configuration:config("192.168.10.10","192.168.10.254")});
 cmd("cut","cable.detach",uplink.id,{end:1});assert.equal(ping().success,false);
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);assert.equal(ping().success,false);assert.deepEqual(h.exportState(),saved);
 cmd("restore","cable.attach",uplink.id,{end:1,portId:sw.ports[0].id});assert.equal(ping().success,false);assert.match(ping().reason,/Passerelle/);
 cmd("fix-gateway","network.ipv4.set",f.pc.id,{portId:f.port.id,configuration:config("192.168.10.10","192.168.10.1")});assert.equal(ping().success,true);assert.equal(ping(true).success,false);
 cmd("disconnect","network.wifi.disconnect",f.pc.id,{portId:f.port.id});assert.equal(ping().success,false);
});

test("A2.6.2 : salle d'attente Wi-Fi DMZ, DHCP LAN relayé et isolation",()=>{
 const f=fixture(),r=f.r;
 const guest={...f.ssid,name:"VISITEURS",clientIsolation:true};
 ok(configureWifiAp(r,f.ap.id,{ssids:[guest]}));
 const p=r.createProfile("L2").profile;ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"P",start:1,count:3}));
 for(const c of ["ethernet-switching","vlan"])ok(r.setProfileNetworkCapability(p.id,c,true));
 const sw=r.createAsset(p.id,{name:"SW-DMZ"}).asset;
 ok(addSwitchVlan(r,sw.id,10,"VISITEURS"));ok(setSwitchTrunkPort(r,sw.id,sw.ports[0].id,[10]));ok(setSwitchAccessPort(r,sw.id,sw.ports[1].id,10));
 const router=createRouter(r,{name:"RTR",ports:3}).asset;
 ok(configureRouterPort(r,router.id,router.ports[0].id,{role:"dmz",mode:"static",address:"192.168.10.1",prefix:24}));
 ok(configureRouterPort(r,router.id,router.ports[1].id,{role:"lan",mode:"static",address:"192.168.20.1",prefix:24}));
 const sp=r.createProfile("Serveur DHCP").profile;ok(r.addPortGroup(sp.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));ok(r.setProfileNetworkCapability(sp.id,"dhcp-server",true));
 const srv=r.createAsset(sp.id,{name:"DHCP-LAN"}).asset;
 ok(r.setAssetInterfaceIpv4(srv.id,srv.ports[0].id,{mode:"static",status:"connected",address:"192.168.20.2",prefix:24,gateway:"192.168.20.1",dns:[]}));
 ok(r.setAssetDhcpServerConfig(srv.id,{assetId:srv.id,enabled:true,pools:[{id:"guest",start:"192.168.10.100",end:"192.168.10.110",prefix:24,gateway:"192.168.10.1",dns:[],leaseSeconds:3600}]}));
 ok(setInterfaceIpHelper(r,router.id,router.ports[0].id,"192.168.20.2",true));
 const other=r.createAsset(f.pc.profileId,{name:"VISITEUR2"}).asset;
 const wifi=a=>a.ports.find(p=>p.type==="wifi"),lan=a=>a.ports.find(p=>p.type==="ethernet-rj45");
 for(const a of [f.pc,other]){
  ok(r.setAssetInterfaceIpv4(a.id,wifi(a).id,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
  ok(r.setAssetClientWifi(a.id,wifi(a).id,{ssid:guest.name,security:guest.security,password:guest.password}));
 }
 const wire=(x,y)=>{const c=r.createCable().cable;ok(r.connectCableEnd(c.id,0,x.id));ok(r.connectCableEnd(c.id,1,y.id));return c;};
 wire(lan(f.ap),sw.ports[0]);wire(sw.ports[1],router.ports[0]);const relay=wire(router.ports[1],srv.ports[0]);
 const scenario=f.scenario();let h=createAssembly({scenario});
 const cmd=(id,type,targetId,params)=>{const res=h.dispatch({commandVersion:1,id,type,targetId,params});assert.equal(res.status,"applied",JSON.stringify(res));return res.result;};
 for(const a of [f.pc,other])cmd("connect-"+a.id,"network.wifi.connect",a.id,{portId:wifi(a).id,apId:f.ap.id,ssidId:guest.id});
 const a=cmd("lease1","network.dhcp.request",f.pc.id,{portId:f.port.id});
 const b=cmd("lease2","network.dhcp.request",other.id,{portId:wifi(other).id});
 assert.equal(a.configuration.address,"192.168.10.100");assert.equal(b.configuration.address,"192.168.10.101");
 assert.equal(a.lease.serverId,srv.id+"/dhcp-service");assert.equal(b.lease.serverId,a.lease.serverId);
 const ping=(target,port)=>h.query({type:"network.ping",sourceId:f.pc.id,sourcePortId:f.port.id,targetId:target.id,targetPortId:port.id});
 assert.equal(ping(srv,srv.ports[0]).success,false);assert.equal(ping(other,wifi(other)).success,false);
 const key=f.pc.id+"/interface/"+f.port.id,read=()=>h.exportState().modules.network;
 const lease=structuredClone(read().objectsById[key].config.ipv4.lease);
 cmd("cut","cable.detach",relay.id,{end:1});cmd("t1","simulation.advanceTime","simulation-clock",{seconds:1800});
 assert.equal(read().runtime[key].dhcpLeasePhase,"t1-failed");assert.deepEqual(read().objectsById[key].config.ipv4.lease,lease);
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);
 cmd("restore","cable.attach",relay.id,{end:1,portId:srv.ports[0].id});
 cmd("t2","simulation.advanceTime","simulation-clock",{seconds:1350});
 assert.equal(read().runtime[key].dhcpLeasePhase,"renewed-t2");
 assert.equal(read().objectsById[key].config.ipv4.address,"192.168.10.100");
 assert.equal(ping(srv,srv.ports[0]).success,false);assert.equal(ping(other,wifi(other)).success,false);
});

test("Archir : association Wi-Fi effective, sans câble montant ni IPv4, et déconnexion",()=>{
 const f=fixture(),h=createAssembly({scenario:f.scenario()});
 const cmd=(id,type,params)=>h.dispatch({commandVersion:1,id,type,targetId:f.pc.id,params:{portId:f.port.id,...params}});
 const links=()=>projectActivePark(h).edges.filter(e=>e.kind==="wifi");
 assert.equal(links().length,0);
 assert.equal(cmd("configure","network.wifi.set",{configuration:{ssid:"PRO",security:"wpa2-personal",password:"secret123"}}).status,"applied");assert.equal(links().length,0);
 assert.equal(cmd("connect","network.wifi.connect",{apId:f.ap.id,ssidId:f.ssid.id}).status,"applied");
 const before=h.exportState(),edges=links();assert.equal(edges.length,1);assert.deepEqual(edges[0].ends.map(e=>e.node),[f.pc.id,f.ap.id]);assert.deepEqual(edges[0].cableIds,[]);assert.equal(edges[0].ssid,"PRO");assert.deepEqual(h.exportState(),before);
 assert.ok(projectActivePark(h).groups.some(g=>g.includes(f.pc.id)&&g.includes(f.ap.id)));
 assert.equal(cmd("disconnect","network.wifi.disconnect",{}).status,"applied");assert.equal(links().length,0);
});

for(const medium of ["ethernet-rj45","ethernet-fibre"])test("AUD-008 : association et transport VLAN assemblés via "+medium,()=>{
 const f=fixture(),r=f.r;
 const checked=result=>{ok(result);return result;};
 const copper=medium==="ethernet-rj45";
 const apProfile=checked(r.createProfile("AP AUD-008 "+medium)).profile;
 checked(r.addPortGroup(apProfile.id,{type:medium,prefix:"UP",start:1,count:1}));
 checked(r.addPortGroup(apProfile.id,{type:"wifi",prefix:"RADIO",start:1,count:1}));
 checked(r.setProfileNetworkCapability(apProfile.id,"wifi-ap",true));
 const ap=checked(r.createAsset(apProfile.id,{name:"AP-AUD"})).asset;
 ok(configureWifiAp(r,ap.id,{enabled:true,ssids:[f.ssid]}));
 const sp=checked(r.createProfile("Switch AUD-008 "+medium)).profile;
 checked(r.addPortGroup(sp.id,{type:medium,prefix:"UP",start:1,count:1}));
 checked(r.addPortGroup(sp.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:2}));
 for(const cap of ["ethernet-switching","vlan"])checked(r.setProfileNetworkCapability(sp.id,cap,true));
 const sw=checked(r.createAsset(sp.id,{name:"SW-AUD"})).asset;
 const uplink=sw.ports.find(p=>p.name==="UP1")??sw.ports[0],lanPorts=sw.ports.filter(p=>p.id!==uplink.id);
 for(const n of [10,20])ok(addSwitchVlan(r,sw.id,n,"VLAN"+n));
 ok(setSwitchTrunkPort(r,sw.id,uplink.id,[10,20]));
 ok(setSwitchAccessPort(r,sw.id,lanPorts[0].id,10));ok(setSwitchAccessPort(r,sw.id,lanPorts[1].id,20));
 const wire=(a,b,connector="rj45-male")=>checked(r.connectNewCable(a.id,b.id,[connector,connector])).cable;
 const apPort=ap.ports.find(p=>p.type===medium);
 let cutCable,reconnectPort;
 if(copper){
  const place=checked(r.createPlace({name:"Baie AUD-008"})).place;
  const panel=checked(r.createPanel({name:"BRASSAGE",placeId:place.id,prefix:"P",start:1,count:1})).panel.ports[0];
  const outlet=checked(r.createWallOutlet({name:"PRISE",location:"Salle AUD-008"})).outlet.ports[0];
  wire(apPort,outlet.front);cutCable=wire(outlet.back,panel.back);reconnectPort=panel.back;
  wire(panel.front,uplink);
 }else{
  cutCable=wire(apPort,uplink,"lc-plug");reconnectPort=uplink;
 }
 const hosts=[10,20].map(n=>checked(r.createAsset(f.pc.profileId,{name:"PC-VLAN"+n})).asset);
 const lan=x=>x.ports.find(p=>p.type==="ethernet-rj45");
 const ip=(a,p,address)=>ok(r.setAssetInterfaceIpv4(a.id,p.id,{mode:"static",status:"connected",address,prefix:24,gateway:null,dns:[]}));
 // Même préfixe dans deux VLAN isolés : le ping ne doit pas traverser leur séparation.
 for(const [i,x] of hosts.entries()){wire(lan(x),lanPorts[i]);ip(x,lan(x),"192.168.10."+(20+i));}
 ip(f.pc,f.port,"192.168.10.10");
 ok(r.setAssetClientWifi(f.pc.id,f.port.id,{ssid:"PRO",security:"wpa2-personal",password:"secret123"}));
 const scenario=f.scenario();let h=createAssembly({scenario});
 const cmd=(id,type,targetId,params)=>{const a=h.dispatch({commandVersion:1,id,type,targetId,params});assert.equal(a.status,"applied",JSON.stringify(a));};
 const query=type=>h.query({type,targetId:f.pc.id,portId:f.port.id});
 const ping=i=>h.query({type:"network.ping",sourceId:f.pc.id,sourcePortId:f.port.id,targetId:hosts[i].id,targetPortId:lan(hosts[i]).id});
 cmd("audit-connect","network.wifi.connect",f.pc.id,{portId:f.port.id,apId:ap.id,ssidId:f.ssid.id});
 assert.equal(query("network.wifi.association").success,true);
 const domain=query("network.wifi.domain");assert.equal(domain.success,true,JSON.stringify(domain));assert.equal(domain.vlanNumber,10);
 assert.ok(domain.sourcePorts.includes(lan(hosts[0]).id));assert.ok(!domain.sourcePorts.includes(lan(hosts[1]).id));
 assert.equal(ping(0).success,true);assert.equal(ping(1).success,false);
 cmd("audit-cut","cable.detach",cutCable.id,{end:1});
 assert.equal(query("network.wifi.association").success,true);assert.equal(query("network.wifi.domain").code,"link_down");assert.equal(ping(0).success,false);
 cmd("audit-restore","cable.attach",cutCable.id,{end:1,portId:reconnectPort.id});
 assert.equal(ping(0).success,true);assert.equal(ping(1).success,false);
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});
 assert.deepEqual(h.exportState(),saved);assert.equal(ping(0).success,true);
 ok(setSwitchTrunkPort(r,sw.id,uplink.id,[20]));h=createAssembly({scenario:f.scenario()});
 cmd("audit-connect-blocked","network.wifi.connect",f.pc.id,{portId:f.port.id,apId:ap.id,ssidId:f.ssid.id});
 assert.equal(query("network.wifi.association").success,true);assert.equal(query("network.wifi.domain").code,"vlan_blocked");assert.equal(ping(0).success,false);
});

test("AUD-021 : itinérance radio sur parc réel, bail DHCP et séparation du réseau de gestion",()=>{
 const f=fixture(),r=f.r;
 const checked=result=>{ok(result);return result;};
 const aps=[f.ap,checked(createWifiAccessPoint(r,{name:"AP-B"})).asset,checked(createWifiAccessPoint(r,{name:"AP-C"})).asset];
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
 const positions=aps.map((a,i)=>({id:a.id,x:24+i*72,y:25,z:0}));
 // Le laboratoire fournit des coordonnées ; aucune position n'est inventée dans le registre assemblé.
 const choose=(x,previous=null)=>{
  const before=h.exportState();
  const result=updateWifiRoaming({registry:createAssetRegistry(before.modules.registry),accessPoints:positions,client:{x,y:25,z:0},ssid:"PRO",password:"secret123",bands:["2.4"],security:["wpa2-personal"],previous});
  assert.deepEqual(h.exportState(),before);
  return result;
 };
 const connect=selection=>{assert.equal(selection.connected,true,JSON.stringify(selection));cmd("network.wifi.connect",f.pc.id,{portId:f.port.id,apId:selection.apId,ssidId:selection.ssidId});assert.equal(query("network.wifi.association").apId,selection.apId);};
 const initial=choose(24);assert.equal(initial.apId,aps[0].id);connect(initial);
 const first=cmd("network.dhcp.request",f.pc.id,{portId:f.port.id});
 assert.equal(first.configuration.address,"192.168.10.100",JSON.stringify(first));assert.equal(first.lease.poolId,"v10");
 const initialConfig=structuredClone(read());
 assert.equal(ping(0).success,true);assert.equal(ping(1).success,false);
 const moved=choose(96,{...initial,ipv4:initialConfig.ipv4.address});
 assert.equal(moved.code,"wifi_roamed");assert.equal(moved.apId,aps[1].id);assert.notEqual(moved.bssid,initial.bssid);
 connect(moved);
 assert.equal(query("network.wifi.domain").vlanNumber,10);
 assert.deepEqual(read(),initialConfig);assert.equal(ping(0).success,true);assert.equal(ping(1).success,false);
 assert.deepEqual(mgmt(),beforeMgmt);
 const center=choose(60,moved);assert.equal(center.code,"wifi_unchanged");assert.equal(center.apId,aps[1].id);
 const different=choose(168,moved);
 assert.ok(!different.candidates.some(a=>a.apId===aps[2].id));assert.notEqual(different.apId,aps[2].id);
 assert.deepEqual(read(),initialConfig);
 const back=choose(24,moved);assert.equal(back.apId,aps[0].id);assert.equal(back.bssid,initial.bssid);connect(back);
 assert.deepEqual(read(),initialConfig);assert.equal(ping(0).success,true);
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});
 assert.deepEqual(h.exportState(),saved);assert.equal(query("network.wifi.association").apId,aps[0].id);
 assert.deepEqual(read(),initialConfig);assert.deepEqual(mgmt(),beforeMgmt);assert.equal(ping(0).success,true);
});

for(const medium of ["ethernet-rj45","ethernet-fibre"])for(const kind of ["unmanaged","access"])test("AUD-008 : SSID non étiqueté, "+kind+" "+medium+", DHCP et ARP",()=>{
 const f=fixture(),r=f.r,checked=x=>{ok(x);return x;};
 const apProfile=checked(r.createProfile("AP simple")).profile;
 ok(r.addPortGroup(apProfile.id,{type:medium,prefix:"UP",start:1,count:1}));
 ok(r.addPortGroup(apProfile.id,{type:"wifi",prefix:"RADIO",start:1,count:1}));
 ok(r.setProfileNetworkCapability(apProfile.id,"wifi-ap",true));
 const ap=checked(r.createAsset(apProfile.id,{name:"AP-SIMPLE"})).asset;
 const untagged={...f.ssid,vlanNumber:null},tagged={...f.ssid,id:"tagged",name:"TAGGED",vlanNumber:20};
 ok(configureWifiAp(r,ap.id,{ssids:[untagged,tagged]}));
 const sp=checked(r.createProfile("Switch simple")).profile;
 ok(r.addPortGroup(sp.id,{type:medium,prefix:"UP",start:1,count:1}));
 ok(r.addPortGroup(sp.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:3}));
 ok(r.setProfileNetworkCapability(sp.id,"ethernet-switching",true));
 if(kind==="access")ok(r.setProfileNetworkCapability(sp.id,"vlan",true));
 const sw=checked(r.createAsset(sp.id,{name:"SW"})).asset;
 if(kind==="access"){
  for(const n of [20,30])ok(addSwitchVlan(r,sw.id,n,"VLAN"+n));
  for(const p of sw.ports.slice(0,3))ok(setSwitchAccessPort(r,sw.id,p.id,20));
  ok(setSwitchAccessPort(r,sw.id,sw.ports[3].id,30));
 }
 const srvProfile=checked(r.createProfile("Serveur DHCP")).profile;
 ok(r.addPortGroup(srvProfile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 ok(r.setProfileNetworkCapability(srvProfile.id,"dhcp-server",true));
 const srv=checked(r.createAsset(srvProfile.id,{name:"DHCP"})).asset;
 const host=checked(r.createAsset(f.pc.profileId,{name:"PC-LAN"})).asset,other=checked(r.createAsset(f.pc.profileId,{name:"PC-AUTRE"})).asset;
 const lan=a=>a.ports.find(p=>p.type==="ethernet-rj45");
 const wire=(a,b)=>checked(r.connectNewCable(a.id,b.id,Array(2).fill(a.type==="ethernet-fibre"?"lc-plug":"rj45-male"))).cable;
 const uplink=wire(ap.ports.find(p=>p.type===medium),sw.ports[0]);
 for(const [i,a] of [srv,host,other].entries())wire(lan(a),sw.ports[i+1]);
 for(const [i,a] of [srv,host,other].entries())ok(r.setAssetInterfaceIpv4(a.id,lan(a).id,{mode:"static",status:"connected",address:"192.168.20."+(2+i),prefix:24,gateway:null,dns:[]}));
 ok(r.setAssetDhcpServerConfig(srv.id,{assetId:srv.id,enabled:true,pools:[{id:"lan",start:"192.168.20.100",end:"192.168.20.110",prefix:24,leaseSeconds:3600,gateway:null,dns:[]}]}));
 ok(r.setAssetClientWifi(f.pc.id,f.port.id,{ssid:untagged.name,security:untagged.security,password:untagged.password}));
 const scenario=f.scenario();let h=createAssembly({scenario}),seq=0;
 const cmd=(type,targetId,params)=>{const a=h.dispatch({commandVersion:1,id:"untagged-"+(++seq),type,targetId,params});assert.equal(a.status,"applied",JSON.stringify(a));return a.result;};
 const query=type=>h.query({type,targetId:f.pc.id,portId:f.port.id});
 const ping=a=>h.query({type:"network.ping",sourceId:f.pc.id,sourcePortId:f.port.id,targetId:a.id,targetPortId:lan(a).id});
 const connect=ssid=>cmd("network.wifi.connect",f.pc.id,{portId:f.port.id,apId:ap.id,ssidId:ssid.id});
 connect(untagged);
 assert.equal(query("network.wifi.domain").vlanNumber,kind==="access"?20:null);
 const lease=cmd("network.dhcp.request",f.pc.id,{portId:f.port.id});
 assert.equal(lease.configuration.address,"192.168.20.100");assert.equal(ping(host).success,true);assert.equal(ping(other).success,kind==="unmanaged");
 cmd("network.arpLearn",f.pc.id,{portId:f.port.id,peerId:host.id,peerPortId:lan(host).id});
 const arp=h.query({type:"network.arpTable",sourceId:f.pc.id,sourcePortId:f.port.id});
 assert.deepEqual(arp.entries,[{address:"192.168.20.3",mac:r.getAssetInterfaceMac(host.id,lan(host).id).toLowerCase(),type:"dynamique"}]);
 cmd("cable.detach",uplink.id,{end:1});assert.equal(query("network.wifi.association").success,true);assert.equal(ping(host).success,false);
 cmd("cable.attach",uplink.id,{end:1,portId:sw.ports[0].id});assert.equal(ping(host).success,true);
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);assert.equal(ping(host).success,true);
 cmd("network.wifi.set",f.pc.id,{portId:f.port.id,configuration:{ssid:tagged.name,security:tagged.security,password:tagged.password}});
 connect(tagged);assert.equal(query("network.wifi.association").success,true);assert.equal(query("network.wifi.domain").success,false);assert.equal(ping(host).success,false);
 if(kind==="access"){
  ok(setSwitchTrunkPort(r,sw.id,sw.ports[0].id,[20]));
  h=createAssembly({scenario:f.scenario()});connect(untagged);
  assert.equal(query("network.wifi.domain").success,false);
 }
});
for(const kind of ["router","box"])test("AUD-008 : borne autonome RJ45 directement sur LAN "+kind+", DHCP et refus hors LAN",()=>{
 const f=fixture(),r=f.r,checked=x=>{ok(x);return x;};
 const ssid={...f.ssid,vlanNumber:null};
 ok(configureWifiAp(r,f.ap.id,{ssids:[ssid]}));
 const device=kind==="router"?checked(createRouter(r)).asset:checked(r.createBoxComposite("BOX-AP")).asset;
 const portId=kind==="router"?device.ports[1].id:device.boxConfig.ports.lanPortIds[0];
 const wanId=kind==="router"?device.ports[0].id:device.boxConfig.ports.wanPortId;
 if(kind==="router"){
  ok(configureRouterPort(r,device.id,portId,{role:"lan",mode:"static",address:"192.168.10.1",prefix:24}));
  ok(configureRouterDhcp(r,device.id,{enabled:true,pools:[{id:"lan",portId,start:"192.168.10.100",end:"192.168.10.110",prefix:24,gateway:"192.168.10.1",dns:[],leaseSeconds:3600}]}));
 }
 const cable=checked(r.connectNewCable(f.ap.ports.find(p=>p.type==="ethernet-rj45").id,portId,["rj45-male","rj45-male"])).cable;
 ok(r.setAssetClientWifi(f.pc.id,f.port.id,{ssid:ssid.name,security:ssid.security,password:ssid.password}));
 const scenario=f.scenario();let h=createAssembly({scenario}),seq=0;
 const cmd=(type,targetId,params)=>{const a=h.dispatch({commandVersion:1,id:"direct-ap-"+(++seq),type,targetId,params});assert.equal(a.status,"applied",JSON.stringify(a));return a.result;};
 const domain=()=>h.query({type:"network.wifi.domain",targetId:f.pc.id,portId:f.port.id});
 cmd("network.wifi.connect",f.pc.id,{portId:f.port.id,apId:f.ap.id,ssidId:ssid.id});
 assert.equal(domain().success,true);assert.equal(domain().vlanNumber,null);
 const lease=cmd("network.dhcp.request",f.pc.id,{portId:f.port.id});
 assert.equal(lease.configuration.address,kind==="router"?"192.168.10.100":device.boxConfig.lan.pools[0].start);
 cmd("cable.detach",cable.id,{end:1});assert.equal(domain().code,"link_down");
 cmd("cable.attach",cable.id,{end:1,portId});assert.equal(domain().success,true);
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);
 cmd("cable.detach",cable.id,{end:1});
 if(kind==="router")cmd("cable.attach",cable.id,{end:1,portId:wanId});
 else {
  // La box historique a un WAN virtuel : vérifier le refus réel du câble,
  // sans fabriquer un raccordement que le registre interdit.
  const refused=h.dispatch({commandVersion:1,id:"wan-refused",type:"cable.attach",targetId:cable.id,params:{end:1,portId:wanId}});
  assert.equal(refused.status,"rejected");assert.equal(refused.code,"box_wan_virtual");
 }
 assert.equal(domain().success,false);
});

// Recette groupée AUD-008 sur la branche V25 indépendante.
