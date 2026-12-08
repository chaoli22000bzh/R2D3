import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,computerTypeFieldDefinition,desktopFieldDefinitions} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {executeWindowsNetworkCommand} from "../src/assembly-windows-network-v1.js";
import {addSwitchVlan,setSwitchAccessPort,setSwitchTrunkPort} from "../src/vlan-v1.js";
import {createWifiAccessPoint,configureWifiAp} from "../src/wifi-ap-v1.js";
import {configureSwitchDhcp} from "../src/switch-dhcp-service-v1.js";
import {setSwitchVlanInterface} from "../src/inter-vlan-routing-v1.js";
const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
function fixture(){
 const r=createAssetRegistry(),p=r.createProfile("PC").profile;
 ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:2}));ok(r.addPortGroup(p.id,{type:"wifi",prefix:"WIFI",start:1,count:1}));
 ok(r.addField(p.id,computerTypeFieldDefinition));for(const field of desktopFieldDefinitions)ok(r.addField(p.id,field));
 const make=name=>r.createAsset(p.id,{name}).asset;
 const a=make("A"),b=make("B"),c=make("C"),d=make("D");
 const s=r.createProfile("SW").profile;ok(r.addPortGroup(s.id,{type:"ethernet-rj45",prefix:"P",start:1,count:6}));
 for(const cap of ["ethernet-switching","vlan","inter-vlan-routing","dhcp-server"])ok(r.setProfileNetworkCapability(s.id,cap,true));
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

test("A2.4.6a : VLAN locaux distincts reliés en Access et interfaces du même actif",()=>{
 const f=fixture(),{r,a,b,c,d,sw}=f;
 f.ip(c,c.ports[0],12);
 const profile=r.createProfile("SW2").profile;ok(r.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"P",start:1,count:3}));
 for(const cap of ["ethernet-switching","vlan"])ok(r.setProfileNetworkCapability(profile.id,cap,true));
 const sw2=r.createAsset(profile.id,{name:"SW2"}).asset;
 ok(addSwitchVlan(r,sw2.id,30,"VLAN30"));
 for(const p of sw2.ports)ok(setSwitchAccessPort(r,sw2.id,p.id,30));
 ok(setSwitchAccessPort(r,sw.id,sw.ports[5].id,10));
 f.ip(a,a.ports[1],10);f.wire(a.ports[1],sw2.ports[1]);
 const link=f.wire(sw.ports[5],sw2.ports[0]);
 const scenario=f.scenario(),h=createAssembly({scenario});
 const pairs=conflicts(h);assert.equal(pairs.length,1);assert.deepEqual(new Set(pairs[0].interfaces.map(i=>i.portId)),new Set([a.ports[0].id,a.ports[1].id]));
 assert.equal(ping(h,a,b).conflict,true);
 const cmd=(id,type,targetId,params)=>{const a=h.dispatch({commandVersion:1,id,type,targetId,params});assert.equal(a.status,"applied",JSON.stringify(a));return a.result;};
 cmd("cut","cable.detach",link.id,{end:1});assert.equal(conflicts(h).length,0);assert.equal(ping(h,a,b).success,true);
 cmd("restore","cable.attach",link.id,{end:1,portId:sw2.ports[0].id});assert.equal(conflicts(h).length,1);
});
test("A2.4.6a : statique dans la plage, bail réel et effet DNS sans exclusion fictive",()=>{
 const f=fixture(),{r,a,b,c,d,sw}=f;
 f.ip(a,a.ports[0],100);f.ip(b,b.ports[0],2);f.ip(c,c.ports[0],12);
 // Serveur DNS sur un actif autonome raccordé au même VLAN.
 const sp=r.createProfile("DNS").profile;ok(r.addPortGroup(sp.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));ok(r.setProfileNetworkCapability(sp.id,"dns-server",true));
 const srv=r.createAsset(sp.id,{name:"DNS"}).asset;f.ip(srv,srv.ports[0],3);
 ok(r.setAssetDnsServerConfig(srv.id,{assetId:srv.id,enabled:true,zones:[{domain:"atelier.test",records:[{name:"host.atelier.test",type:"A",value:"192.168.10.3",ttl:120}]}]}));
 ok(setSwitchAccessPort(r,sw.id,sw.ports[5].id,10));f.wire(srv.ports[0],sw.ports[5]);
 ok(setSwitchVlanInterface(r,sw.id,10,"192.168.10.1",24));
 ok(configureSwitchDhcp(r,sw.id,{enabled:true,pools:[{id:"v10",vlanNumber:10,start:"192.168.10.100",end:"192.168.10.110",prefix:24,gateway:"192.168.10.1",dns:["192.168.10.3"],leaseSeconds:600}]}));
 ok(r.setAssetInterfaceIpv4(c.id,c.ports[0].id,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
 ok(r.setAssetInterfaceIpv4(a.id,a.ports[0].id,{mode:"static",status:"connected",address:"192.168.10.100",prefix:24,gateway:"192.168.10.1",dns:["192.168.10.3"]}));
 const scenario=f.scenario(),h=createAssembly({scenario});
 const cmd=(id,type,targetId,params)=>{const a=h.dispatch({commandVersion:1,id,type,targetId,params});assert.equal(a.status,"applied",JSON.stringify(a));return a.result;};
 const dns=id=>cmd(id,"network.dns.clientResolve",a.id,{portId:a.ports[0].id,name:"host.atelier.test"}).dnsResult;
 assert.equal(conflicts(h).length,0);assert.equal(dns("before").address,"192.168.10.3");
 const lease=cmd("lease","network.dhcp.request",c.id,{portId:c.ports[0].id});assert.equal(lease.configuration.address,"192.168.10.100");
 assert.equal(conflicts(h).length,1);assert.equal(ping(h,a,b).conflict,true);
 assert.equal(dns("cached").fromCache,true);
 cmd("flush","network.dns.flushCache",a.id,{portId:a.ports[0].id});assert.equal(dns("blocked").status,"unavailable");
 const leaseBefore=h.exportState().modules.network.objectsById[c.id+"/interface/"+c.ports[0].id].config.ipv4.lease;
 cmd("fix","network.ipv4.set",a.id,{portId:a.ports[0].id,configuration:{mode:"static",status:"connected",address:"192.168.10.99",prefix:24,gateway:"192.168.10.1",dns:["192.168.10.3"]}});
 assert.equal(conflicts(h).length,0);assert.equal(ping(h,a,b).success,true);assert.equal(dns("again").address,"192.168.10.3");
 assert.deepEqual(h.exportState().modules.network.objectsById[c.id+"/interface/"+c.ports[0].id].config.ipv4.lease,leaseBefore);
});

test("A2.4.6b : notification locale Windows, aucun détail tiers ni alerte pour Linux",()=>{
 const f=fixture(),{r,a,b,c,d}=f;
 ok(r.setAssetField(a.id,"systeme_exploitation","Windows 11"));
 ok(r.setAssetField(b.id,"systeme_exploitation","Microsoft Windows 10"));
 ok(r.setAssetField(c.id,"systeme_exploitation","Linux"));
 ok(r.setAssetField(d.id,"systeme_exploitation","Windows 11"));
 const scenario=f.scenario();let h=createAssembly({scenario});
 const notice=x=>h.query({type:"network.notifications",targetId:x.id});
 const expected={status:"ok",notifications:[{code:"ipv4_conflict",message:"Windows a détecté un conflit d'adresses IP."}]};
 assert.deepEqual(notice(a),expected);for(const x of [b,c,d])assert.deepEqual(notice(x),{status:"ok",notifications:[]});
 const saved=h.exportState();assert.deepEqual(h.exportState(),saved);h=createAssembly({scenario,savedState:saved});assert.deepEqual(notice(a),expected);
 const result=h.dispatch({commandVersion:1,id:"fix",type:"network.ipv4.set",targetId:c.id,params:{portId:c.ports[0].id,configuration:{mode:"static",status:"connected",address:"192.168.10.12",prefix:24,gateway:"192.168.10.1",dns:[]}}});
 assert.equal(result.status,"applied");assert.deepEqual(notice(a),{status:"ok",notifications:[]});
});

test("IPv4 numérique : destination locale malgré doublon dans un VLAN isolé",()=>{
 const f=fixture();f.ip(f.c,f.c.ports[0],12);
 const h=createAssembly({scenario:f.scenario()});
 const q=()=>h.query({type:"network.pingAddress",sourceId:f.b.id,sourcePortId:f.b.ports[0].id,address:"192.168.10.10"});
 assert.equal(q().success,true,JSON.stringify(q()));
});
test("APIPA : allocation par VLAN et conflit réel après rapprochement",()=>{
 const f=fixture();
 for(const a of [f.a,f.b])ok(f.r.setAssetInterfaceIpv4(a.id,a.ports[0].id,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
 f.ip(f.c,f.c.ports[0],12);
 const scenario=f.scenario();let h=createAssembly({scenario});
 const cmd=(id,type,targetId,params)=>{const a=h.dispatch({commandVersion:1,id,type,targetId,params});assert.equal(a.status,"applied",JSON.stringify(a));return a.result;};
 const request=(a,suffix="")=>cmd("req-"+a.id+suffix,"network.dhcp.request",a.id,{portId:a.ports[0].id}).configuration;
 const a=request(f.a),b=request(f.b);
 assert.equal(a.prefix,16);assert.equal(a.gateway,null);assert.deepEqual(a.dns,[]);
 assert.notEqual(a.address,b.address);
 cmd("isolated-duplicate","network.ipv4.set",f.d.id,{portId:f.d.ports[0].id,configuration:{mode:"static",status:"connected",address:a.address,prefix:16,gateway:null,dns:[]}});
 assert.equal(conflicts(h).length,0);
 cmd("release-a","network.dhcp.release",f.a.id,{portId:f.a.ports[0].id});
 assert.equal(request(f.a,"-again").address,a.address);
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);
 const config=structuredClone(f.r.getAsset(f.sw.id).vlanConfig);
 config.ports[f.sw.ports[3].id]={...config.ports[f.sw.ports[3].id],vlanId:config.vlans.find(v=>v.number===10).id};
 cmd("join-vlans","network.admin.configure",f.sw.id,{operation:"setAssetVlanConfig",args:[config]});
 assert.equal(conflicts(h).length,1);
});
test("ARP assemblé : apprentissage local, cache par interface, purge et restauration",()=>{
 const f=fixture();f.ip(f.c,f.c.ports[0],12);f.ip(f.b,f.b.ports[1],40);
 const scenario=f.scenario();let h=createAssembly({scenario});
 const table=(port=f.b.ports[0])=>h.query({type:"network.arpTable",sourceId:f.b.id,sourcePortId:port.id}).entries;
 const cmd=(id,type,params)=>h.dispatch({commandVersion:1,id,type,targetId:f.b.id,params});
 assert.deepEqual(table(),[]);
 assert.equal(cmd("arp-local","network.arpLearn",{portId:f.b.ports[0].id,peerId:f.a.id,peerPortId:f.a.ports[0].id}).status,"applied");
 assert.deepEqual(table(),[{address:"192.168.10.10",mac:f.r.getAssetInterfaceMac(f.a.id,f.a.ports[0].id).toLowerCase(),type:"dynamique"}]);
 assert.deepEqual(table(f.b.ports[1]),[]);
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);
 assert.equal(cmd("arp-isolated","network.arpLearn",{portId:f.b.ports[0].id,peerId:f.d.id,peerPortId:f.d.ports[0].id}).status,"rejected");
 assert.equal(cmd("arp-clear","network.arpClear",{portId:f.b.ports[0].id}).status,"applied");assert.deepEqual(table(),[]);
});

test("IPv4 numérique : une interface sans adresse ne répond pas à une destination invalide",()=>{
 const r=createAssetRegistry(),profile=r.createProfile("Client sans adresse").profile;
 ok(r.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 const {asset}=r.createAsset(profile.id,{name:"Client"});
 const portId=asset.ports[0].id;
 ok(r.setAssetInterfaceIpv4(asset.id,portId,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"invalid-address",scenarioVersion:"1",registry:r.exportState()};
 const h=createAssembly({scenario});
 for(const address of [null,undefined,"","169.254.10.256"]){
  const result=h.query({type:"network.pingAddress",sourceId:asset.id,sourcePortId:portId,address});
  assert.equal(result.success,false);
  assert.equal(result.status,"unavailable");
 }
});

test("IP et DNS assemblés : accès numérique avec DNS absent ou erroné, résolution par DNS joignable",()=>{
 const f=fixture();
 f.ip(f.c,f.c.ports[0],12);
 const profile=f.r.createProfile("Serveur DNS").profile;
 ok(f.r.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 ok(f.r.setProfileNetworkCapability(profile.id,"dns-server",true));
 const {asset:server}=f.r.createAsset(profile.id,{name:"DNS"});
 f.ip(server,server.ports[0],53);
 ok(f.r.setAssetDnsServerConfig(server.id,{assetId:server.id,enabled:true,zones:[
  {domain:"atelier.test",records:[{name:"host.atelier.test",type:"A",value:"192.168.10.10"}]},
 ]}));
 ok(setSwitchAccessPort(f.r,f.sw.id,f.sw.ports[5].id,10));
 f.wire(server.ports[0],f.sw.ports[5]);
 const portId=f.b.ports[0].id;
 for(const dns of [[],["192.168.10.250"],["192.168.10.53"]]){
  ok(f.r.setAssetInterfaceIpv4(f.b.id,portId,{mode:"static",status:"connected",address:"192.168.10.11",prefix:24,gateway:null,dns}));
  const h=createAssembly({scenario:f.scenario()});
  const numeric=h.query({type:"network.pingAddress",sourceId:f.b.id,sourcePortId:portId,address:"192.168.10.10"});
  assert.equal(numeric.success,true,JSON.stringify(numeric));
  const result=h.query({type:"network.dns.resolve",targetId:f.b.id,portId,name:"host.atelier.test"});
  const expected=dns[0]==="192.168.10.53";
  assert.equal(result.found===true,expected,JSON.stringify(result));
  if(expected)assert.equal(result.address,"192.168.10.10");
 }
});

test("IPv4 : conflit sur fibre LC, séparation physique et reconnexion",()=>{
 const r=createAssetRegistry(),profile=r.createProfile("Client fibre").profile;
 ok(r.addPortGroup(profile.id,{type:"ethernet-fibre",prefix:"LAN",start:1,count:1}));
 const {asset:a}=r.createAsset(profile.id,{name:"A"}),{asset:b}=r.createAsset(profile.id,{name:"B"});
 const sp=r.createProfile("Switch fibre").profile;
 ok(r.addPortGroup(sp.id,{type:"ethernet-fibre",prefix:"P",start:1,count:2}));
 for(const cap of ["ethernet-switching","vlan"])ok(r.setProfileNetworkCapability(sp.id,cap,true));
 const {asset:sw1}=r.createAsset(sp.id,{name:"SW1"}),{asset:sw2}=r.createAsset(sp.id,{name:"SW2"});
 for(const sw of [sw1,sw2])for(const p of sw.ports)ok(setSwitchAccessPort(r,sw.id,p.id,1));
 const address="192.168.10.10";
 for(const x of [a,b])ok(r.setAssetInterfaceIpv4(x.id,x.ports[0].id,{mode:"static",status:"connected",address,prefix:24,gateway:null,dns:[]}));
 const wire=(x,y)=>{
  const result=r.createCable({connectors:["lc-plug","lc-plug"]});ok(result);
  const c=result.cable;ok(r.connectCableEnd(c.id,0,x.id));ok(r.connectCableEnd(c.id,1,y.id));return c;
 };
 wire(a.ports[0],sw1.ports[0]);wire(b.ports[0],sw2.ports[0]);
 const link=wire(sw1.ports[1],sw2.ports[1]);
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"ipv4-fibre-conflict",scenarioVersion:"1",registry:r.exportState()};
 const h=createAssembly({scenario});
 const checkConflict=()=>{
  const pairs=conflicts(h);assert.equal(pairs.length,1);
  assert.deepEqual(new Set(pairs[0].interfaces.map(i=>i.portId)),new Set([a.ports[0].id,b.ports[0].id]));
 };
 const cmd=(id,type,params)=>{
  const result=h.dispatch({commandVersion:1,id,type,targetId:link.id,params});
  assert.equal(result.status,"applied",JSON.stringify(result));
 };
 checkConflict();
 cmd("cut-fibre","cable.detach",{end:1});assert.equal(conflicts(h).length,0);
 cmd("restore-fibre","cable.attach",{end:1,portId:sw2.ports[1].id});checkConflict();
 const result=h.dispatch({commandVersion:1,id:"fix-fibre-ipv4",type:"network.ipv4.set",targetId:b.id,params:{portId:b.ports[0].id,configuration:{mode:"static",status:"connected",address:"192.168.10.11",prefix:24,gateway:null,dns:[]}}});
 assert.equal(result.status,"applied",JSON.stringify(result));
 assert.equal(conflicts(h).length,0);
 assert.equal(ping(h,a,b).success,true);

});

test("IPv4 : conflit RJ45 et fibre LC sur switch mixte, isolation par VLAN",()=>{
 const r=createAssetRegistry();
 const makeClient=(name,type)=>{
  const p=r.createProfile(name).profile;
  ok(r.addPortGroup(p.id,{type,prefix:"LAN",start:1,count:1}));
  const {asset}=r.createAsset(p.id,{name});
  ok(r.setAssetInterfaceIpv4(asset.id,asset.ports[0].id,{mode:"static",status:"connected",address:"192.168.10.10",prefix:24,gateway:null,dns:[]}));
  return asset;
 };
 const a=makeClient("Client RJ45","ethernet-rj45"),b=makeClient("Client LC","ethernet-fibre");
 const sp=r.createProfile("Switch mixte").profile;
 ok(r.addPortGroup(sp.id,{type:"ethernet-rj45",prefix:"GE",start:1,count:1}));
 ok(r.addPortGroup(sp.id,{type:"ethernet-fibre",prefix:"SFP",start:1,count:1}));
 for(const cap of ["ethernet-switching","vlan"])ok(r.setProfileNetworkCapability(sp.id,cap,true));
 const {asset:sw}=r.createAsset(sp.id,{name:"SW"});
 const copper=sw.ports.find(p=>p.type==="ethernet-rj45"),fibre=sw.ports.find(p=>p.type==="ethernet-fibre");
 for(const n of [10,20])ok(addSwitchVlan(r,sw.id,n,"VLAN"+n));
 for(const p of [copper,fibre])ok(setSwitchAccessPort(r,sw.id,p.id,10));
 const wire=(x,y,connector)=>{
  const result=r.createCable({connectors:[connector,connector]});ok(result);
  ok(r.connectCableEnd(result.cable.id,0,x.id));ok(r.connectCableEnd(result.cable.id,1,y.id));
 };
 wire(a.ports[0],copper,"rj45-male");wire(b.ports[0],fibre,"lc-plug");
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"ipv4-mixed-vlan-conflict",scenarioVersion:"1",registry:r.exportState()};
 const h=createAssembly({scenario});
 const pairs=conflicts(h);assert.equal(pairs.length,1);
 assert.deepEqual(new Set(pairs[0].interfaces.map(i=>i.portId)),new Set([a.ports[0].id,b.ports[0].id]));
 const config=structuredClone(r.getAsset(sw.id).vlanConfig);
 config.ports[fibre.id]={...config.ports[fibre.id],vlanId:config.vlans.find(v=>v.number===20).id};
 const result=h.dispatch({commandVersion:1,id:"isolate-fibre-vlan",type:"network.admin.configure",targetId:sw.id,params:{operation:"setAssetVlanConfig",args:[config]}});
 assert.equal(result.status,"applied",JSON.stringify(result));
 assert.equal(conflicts(h).length,0);
 const reunitedConfig=structuredClone(config);
 reunitedConfig.ports[fibre.id]={...reunitedConfig.ports[fibre.id],vlanId:reunitedConfig.vlans.find(v=>v.number===10).id};
 const reunited=h.dispatch({commandVersion:1,id:"rejoin-fibre-vlan",type:"network.admin.configure",targetId:sw.id,params:{operation:"setAssetVlanConfig",args:[reunitedConfig]}});
 assert.equal(reunited.status,"applied",JSON.stringify(reunited));
 const reappeared=conflicts(h);assert.equal(reappeared.length,1);
 assert.deepEqual(new Set(reappeared[0].interfaces.map(i=>i.portId)),new Set([a.ports[0].id,b.ports[0].id]));
 const saved=h.exportState();
 const restored=createAssembly({scenario,savedState:saved});
 assert.deepEqual(restored.exportState(),saved);
 assert.deepEqual(conflicts(restored),reappeared);
});

test("AUD-018 : commandes Windows sur caches réels, interfaces et doublons isolés",()=>{
 const f=fixture(),{r,a,b,c,d}=f;
 f.ip(c,c.ports[0],12);
 f.ip(b,b.ports[1],40);f.ip(c,c.ports[1],41);f.wire(b.ports[1],c.ports[1]);
 const scenario=f.scenario();let h=createAssembly({scenario});
 let seq=0;const commandId=()=> "audit-windows-"+(++seq);
 const run=(asset,command,portId)=>executeWindowsNetworkCommand({assembly:h,assetId:asset.id,portId,commandId,command});
 const table=(asset,i=0)=>h.query({type:"network.arpTable",sourceId:asset.id,sourcePortId:asset.ports[i].id}).entries;
 const entry=(asset,i,address)=>({address,mac:r.getAssetInterfaceMac(asset.id,asset.ports[i].id).toLowerCase(),type:"dynamique"});
 const before=h.exportState();
 assert.equal(run(b,"arp -a").success,true);
 assert.equal(run(b,"ping 192.168.10.10").success,false);
 assert.equal(run(b,"ping 192.168.10.999",b.ports[0].id).success,false);
 assert.deepEqual(h.exportState(),before);
 assert.equal(run(b,"ping 192.168.10.10",b.ports[0].id).success,true);
 assert.deepEqual(table(b),[entry(a,0,"192.168.10.10")]);
 assert.notEqual(table(b)[0].mac,r.getAssetInterfaceMac(d.id,d.ports[0].id).toLowerCase());
 assert.deepEqual(table(b,1),[]);
 assert.equal(run(b,"ping 192.168.10.41",b.ports[1].id).success,true);
 assert.deepEqual(table(b,1),[entry(c,1,"192.168.10.41")]);
 assert.equal(run(a,"ping 192.168.10.11",a.ports[0].id).success,true);
 const snapshot=h.exportState(),listed=run(b,"ARP -A");
 assert.equal(listed.success,true);assert.ok(listed.output.includes("192.168.10.11"));assert.ok(listed.output.includes("192.168.10.40"));
 assert.ok(listed.output.includes(table(b)[0].mac));assert.ok(listed.output.includes(table(b,1)[0].mac));
 assert.deepEqual(h.exportState(),snapshot);
 h=createAssembly({scenario,savedState:snapshot});assert.deepEqual(h.exportState(),snapshot);
 assert.equal(run(b,"arp -d *").success,true);
 assert.deepEqual(table(b),[]);assert.deepEqual(table(b,1),[]);assert.deepEqual(table(a),[entry(b,0,"192.168.10.11")]);
 const changed=h.dispatch({commandVersion:1,id:commandId(),type:"network.ipv4.set",targetId:c.id,params:{portId:c.ports[0].id,configuration:{mode:"static",status:"connected",address:"192.168.10.10",prefix:24,gateway:"192.168.10.1",dns:[]}}});
 assert.equal(changed.status,"applied");const ambiguous=h.exportState();
 assert.equal(run(b,"ping 192.168.10.10",b.ports[0].id).success,false);
 assert.equal(h.dispatch({commandVersion:1,id:commandId(),type:"network.arpLearn",targetId:b.id,params:{portId:b.ports[0].id,peerAddress:"192.168.10.10"}}).status,"rejected");
 assert.deepEqual(table(b),[]);assert.deepEqual(h.exportState(),ambiguous);
 assert.equal(run(b,"ping 192.168.10.41",b.ports[1].id).success,true);
 assert.deepEqual(table(b,1),[entry(c,1,"192.168.10.41")]);
});
