import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,installColorMfcProfile,installMonochromePrinterProfile} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {createAssemblyAdminRegistry} from "../src/assembly-network-admin-v1.js";
import {mountRouterAdmin} from "../src/router-admin-ui-v1.js";
import {projectActivePark} from "../src/archir-core-v1.js";
import {createRouter,configureRouterPort} from "../src/router-interfaces-v1.js";
import {setInterfaceIpHelper} from "../src/ip-helper-v1.js";
import {configureSiteVpn,upsertSiteVpn} from "../src/router-vpn-site-v01.js";
import {configureRemoteVpn} from "../src/router-vpn-remote-v1.js";
import {addBoxPatRule} from "../src/box-pat-v1.js";
import {addRouterPatRule} from "../src/router-pat-v1.js";
import {classifyIPv4} from "../vendor/ipcalc/address-classification.js";
import {isAutomaticInternetAddress,staticInternetPlan} from "../src/internet-addressing-v1.js";

const yes=r=>{assert.equal(r.success,true,JSON.stringify(r));return r;};
const port=a=>a.ports[0].id;
const endpoint=(a,portId=port(a))=>({assetId:a.id,portId});
const wireTypes={"ethernet-rj45":"rj45-male","ethernet-fibre":"lc-plug"};
function fixture(options){
 const r=createAssetRegistry(undefined,options);
 const profiles=new Map();
 function host(name,type="ethernet-rj45",capability){
  const key=[type,capability].filter(Boolean).join(" ");
  if(!profiles.has(key)){
   const profile=yes(r.createProfile("Hôte "+key)).profile;
   yes(r.addPortGroup(profile.id,{type,prefix:"P",start:1,count:1}));
   if(capability)yes(r.setProfileNetworkCapability(profile.id,capability,true));
   profiles.set(key,profile);
  }
  return yes(r.createAsset(profiles.get(key).id,{name})).asset;
 }
 function wire(a,b,type="ethernet-rj45"){
  return yes(r.connectNewCable(a,b,[wireTypes[type],wireTypes[type]])).cable;
 }
 function attach(a,type="ethernet-rj45",portId=port(a)){
  const point=yes(r.addInternetPort(type)).port;
  return {point,cable:wire(portId,point.id,type)};
 }
 function ip(a,address,prefix,gateway,portId=port(a)){
  yes(r.setAssetInterfaceIpv4(a.id,portId,address?{mode:"static",status:"connected",address,prefix,gateway,dns:["192.0.2.1"]}:
   {mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
 }
 function router(name,wanType="ethernet-rj45",twoWan=false){
  const profile=yes(r.createProfile(name+" profil")).profile;
  yes(r.addPortGroup(profile.id,{type:wanType,prefix:"W",start:1,count:twoWan?2:1}));
  yes(r.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"L",start:1,count:1}));
  yes(r.setProfileNetworkCapability(profile.id,"ipv4-router",true));
  const a=yes(r.createAsset(profile.id,{name})).asset;
  if(twoWan)yes(configureRouterPort(r,a.id,a.ports[1].id,{role:"wan",mode:"dhcp"}));
  return a;
 }
 function routerIp(a,p,role,address,prefix,gateway){
  yes(configureRouterPort(r,a.id,a.ports[p].id,{role,mode:"static",address,prefix,gateway}));
 }
 function assemble(services=[]){
  const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"internet-v1",scenarioVersion:"1",registry:r.exportState(),internetServices:services};
  let h=createAssembly({scenario}),command=0;
  const dispatch=(type,targetId,params)=>h.dispatch({commandVersion:1,id:"act-"+(++command),type,targetId,params});
  const act=(...args)=>{const a=dispatch(...args);assert.equal(a.status,"applied",JSON.stringify(a));return a.result;};
  const query=(type,params)=>h.query({type,...params});
  const probe=(source,target,type="network.ping",extra={})=>query(type,{sourceId:source.assetId,sourcePortId:source.portId,
   targetId:target.assetId,targetPortId:target.portId,...extra});
  return {query,dispatch,act,probe,state:()=>h.exportState(),current:()=>h,restore(saved=h.exportState()){h=createAssembly({scenario,savedState:saved});}};
 }
 return {r,host,attach,wire,ip,router,routerIp,assemble};
}
const catalog=[{id:"catalogue",address:"80.10.246.50",kind:"http",available:true}];
const internet=(h,a,address=catalog[0].address,service="http")=>h.query("network.internet",{sourceId:a.id,sourcePortId:port(a),targetAddress:address,service});
const readIp=(h,a,p=port(a))=>h.query("network.interfaces",{targetId:a.id}).interfaces.find(x=>x.id===p).ipv4;
const service=(h,a,enabled=true)=>h.act("network.setApplicationService",a.id,{portId:port(a),service:"http",enabled});

test("R-INT-01 · objet unique, cuivre et fibre séparés, débranchement et restauration",()=>{
 const f=fixture(),a=f.host("Cuivre"),b=f.host("Fibre","ethernet-fibre"),box=yes(f.r.createBoxComposite("Box")).asset;
 const x=f.attach(a),y=f.attach(b,"ethernet-fibre");
 assert.equal(f.r.connectNewCable(x.point.id,y.point.id,["rj45-male","lc-plug"]).success,false);
 const h=f.assemble(),q=(fromPortId,toPortId)=>h.query("cable.path",{fromPortId,toPortId}).connected;
 assert.equal(q(port(a),x.point.id),true);
 assert.equal(q(port(b),y.point.id),true);
 assert.equal(q(x.point.id,y.point.id),false);
 assert.equal(h.probe(endpoint(a),endpoint(b),"network.layer2").success,false);
 const model=projectActivePark(h.current());
 assert.equal(model.nodes.filter(n=>n.kind==="internet").length,1);
 assert.ok(model.edges.some(e=>e.kind==="internet"&&e.ends[0].node===box.id));
 assert.ok(model.edges.some(e=>e.medium==="fibre"&&e.cableIds.includes(y.cable.id)));
 h.act("cable.detach",x.cable.id,{end:1});assert.equal(q(port(a),x.point.id),false);
 h.restore();h.act("cable.attach",x.cable.id,{end:1,portId:x.point.id});assert.equal(q(port(a),x.point.id),true);
});

test("R-INT-02 · attributions publiques, multi-WAN, bail conservé et plage sans plafond de 210",()=>{
 const f=fixture(),router=f.router("Deux WAN","ethernet-rj45",true),box=yes(f.r.createBoxComposite("Box")).asset;
 const a=f.host("Client"),b=f.host("Serveur","ethernet-fibre");
 const first=f.attach(a);
 f.attach(b,"ethernet-fibre");f.attach(router);f.attach(router,"ethernet-rj45",router.ports[1].id);
 f.ip(a);f.ip(b);
 const allAddresses=new Set();
 // 211 box distinctes traversent la création et le moteur DHCP du registre.
 for(let i=0;i<211;i++){
  const id=yes(f.r.createBoxComposite("Box "+i)).asset.id;
  const address=f.r.getBoxWanEffective(id).address;
  assert.ok(isAutomaticInternetAddress(address));allAddresses.add(address);
 }
 assert.equal(allAddresses.size,211);
 const h=f.assemble();
 const ips=[readIp(h,a),readIp(h,b),readIp(h,router),readIp(h,router,router.ports[1].id),h.query("network.box.wan",{targetId:box.id}).configuration];
 assert.equal(new Set(ips.map(x=>x.address)).size,ips.length);
 assert.ok(new Set(ips.map(x=>x.prefix)).size>1);
 for(const ip of ips){assert.equal(classifyIPv4(ip.address).type,"global");assert.ok(isAutomaticInternetAddress(ip.address));assert.notEqual(ip.address,ip.gateway);}
 const before=readIp(h,a).address;
 h.act("cable.detach",first.cable.id,{end:1});
 assert.equal(readIp(h,a).address,before);
 h.restore();
 h.act("cable.attach",first.cable.id,{end:1,portId:first.point.id});
 assert.equal(readIp(h,a).address,before);
});

test("R-INT-03 et 04 · transport bidirectionnel, NAT de box et prochain saut ARP canonique",()=>{
 const f=fixture(),a=f.host("Client LAN"),b=f.host("Serveur public","ethernet-fibre"),box=yes(f.r.createBoxComposite("Box")).asset;
 const lan=box.boxConfig.lan;
 const link=f.wire(port(a),box.boxConfig.ports.lanPortIds[0]);
 f.ip(a,"192.168.1.110",24,lan.address);
 const wan=f.attach(b,"ethernet-fibre");f.ip(b,"94.81.10.20",24,"94.81.10.1");
 const h=f.assemble(),ping=()=>h.probe(endpoint(a),endpoint(b));
 const route=yes(ping());
 assert.equal(route.nat.internalAddress,"192.168.1.110");
 assert.equal(route.returnAddress,"192.168.1.110");
 assert.equal(route.nat.externalAddress,h.query("network.box.wan",{targetId:box.id}).configuration.address);
 assert.equal(internet(h,a,"94.81.10.20").success,false);
 service(h,b);yes(internet(h,a,"94.81.10.20"));
 const saved=h.state();
 h.act("network.arpLearn",a.id,{portId:port(a),peerId:b.id,peerPortId:port(b)});
 const arp=h.query("network.arpTable",{sourceId:a.id,sourcePortId:port(a)}).entries;
 assert.equal(arp.length,1);assert.equal(arp[0].address,lan.address);
 assert.equal(arp[0].mac.toUpperCase(),f.r.getAssetInterfaceMac(box.id,box.boxConfig.components.router.lanPortId));
 assert.notEqual(arp[0].mac.toUpperCase(),f.r.getAssetInterfaceMac(b.id,port(b)));
 assert.equal(internet(h,a,"94.81.10.22").success,false);
 h.act("cable.detach",wan.cable.id,{end:1});assert.equal(ping().success,false);
 h.act("cable.attach",wan.cable.id,{end:1,portId:wan.point.id});yes(ping());
 h.act("cable.detach",link.id,{end:1});assert.equal(ping().success,false);
 h.restore(saved);yes(ping());
});

test("R-INT-03 · adresses statiques, erreurs de retour et conflits entre points Internet",()=>{
 const f=fixture(),a=f.host("A"),b=f.host("B","ethernet-fibre"),c=f.host("C");
 f.attach(a);f.attach(b,"ethernet-fibre");f.attach(c);
 f.ip(a,"93.15.10.44",24,"93.15.10.1");f.ip(b,"94.81.10.20",24,"94.81.10.1");
 const h=f.assemble(),ping=(x,y)=>h.probe(endpoint(x),endpoint(y));
 const set=(x,address,prefix,gateway)=>h.act("network.ipv4.set",x.id,{portId:port(x),configuration:{mode:"static",status:"connected",address,prefix,gateway,dns:[]}});
 yes(ping(a,b));yes(ping(b,a));
 assert.deepEqual(staticInternetPlan("94.81.10.20",24),{network:"94.81.10.0",prefix:24,gateway:"94.81.10.1"});
 set(b,"94.81.10.20",24,"94.81.10.254");assert.equal(ping(a,b).success,false);
 set(b,"94.81.10.20",25,"94.81.10.254");assert.equal(ping(a,b).success,false);
 set(b,"94.81.10.20",24,"94.81.10.1");yes(ping(a,b));
 set(c,"94.81.10.20",24,"94.81.10.1");assert.equal(ping(a,b).conflict,true);
});

test("R-INT-05 · VPN site à site cuivre/LC, clé et coupure avec retour",()=>{
 const f=fixture(),a=f.router("RTR A"),b=f.router("RTR B","ethernet-fibre"),x=f.host("LAN A"),y=f.host("LAN B","ethernet-rj45","dns-server");
 f.routerIp(a,0,"wan","93.15.10.44",24,"93.15.10.1");
 f.routerIp(b,0,"wan","94.81.10.20",24,"94.81.10.1");
 f.routerIp(a,1,"lan","192.168.10.1",24);f.routerIp(b,1,"lan","192.168.20.1",24);
 f.ip(x,"192.168.10.10",24,"192.168.10.1");f.ip(y,"192.168.20.10",24,"192.168.20.1");
 yes(f.r.setAssetInterfaceIpv4(x.id,port(x),{mode:"static",status:"connected",address:"192.168.10.10",prefix:24,
  gateway:"192.168.10.1",dns:["192.168.20.10"]}));
 yes(f.r.setAssetDnsServerConfig(y.id,{assetId:y.id,enabled:true,zones:[
  {domain:"intersites.test",records:[{name:"srv.intersites.test",type:"A",value:"192.168.20.10",ttl:120}]}
 ]}));
 f.wire(port(x),a.ports[1].id);f.wire(port(y),b.ports[1].id);
 f.attach(a);const wan=f.attach(b,"ethernet-fibre");
 for(const [router,peerAddress,remoteNetwork] of [[a,"94.81.10.20","192.168.20.0"],[b,"93.15.10.44","192.168.10.0"]]){
  yes(configureSiteVpn(f.r,router.id,{wanPortId:port(router),lanPortId:router.ports[1].id,peerAddress,remoteNetwork,remotePrefix:24,sharedKey:"exercice",enabled:true}));
 }
 const h=f.assemble(),ping=()=>h.probe(endpoint(x),endpoint(y));
 const resolve=()=>h.query("network.dns.resolve",{targetId:x.id,portId:port(x),name:"srv.intersites.test"});
 yes(ping());yes(h.probe(endpoint(y),endpoint(x)));
 assert.equal(resolve().address,"192.168.20.10");
 const valid=f.r.getAsset(b.id).routerConfig;
 const configure=config=>h.act("network.admin.configure",b.id,{operation:"setAssetRouterConfig",args:[config]});
 configure({...valid,siteVpn:{...valid.siteVpn,sharedKey:"erronée"}});assert.equal(ping().success,false);assert.equal(resolve().address,undefined);
 configure({...valid,siteVpn:{...valid.siteVpn,peerAddress:"93.15.10.45"}});
 assert.equal(ping().success,false);
 const lanId=b.ports[1].id;
 for(const [address,prefix] of [["192.168.10.1",24],["192.168.20.1",16]]){
  configure({...valid,interfaces:{...valid.interfaces,[lanId]:{...valid.interfaces[lanId],address,prefix}}});
  const refused=h.probe(endpoint(x),endpoint(y),"network.vpn.site.ping",{routerAId:a.id,routerBId:b.id});
  assert.equal(refused.success,false);assert.equal(refused.code,"network_overlap");
 }
 configure(valid);yes(ping());
 h.act("cable.detach",wan.cable.id,{end:1});assert.equal(ping().success,false);
 h.act("cable.attach",wan.cable.id,{end:1,portId:wan.point.id});yes(ping());
});

for(const kind of ["box","routeur"])test("R-INT-06 · mobile, VPN interne publié par "+kind+", révocation et Internet indépendant",()=>{
 const f=fixture(),mobile=f.host("Smartphone","cellular"),server=f.router("VPN"),target=f.host("Serveur LAN");
 const gateway=kind==="box"?yes(f.r.createBoxComposite("Box")).asset:f.router("Passerelle");
 const lanAddress=kind==="box"?"192.168.1.1":"192.168.44.1";
 const outside=kind==="box"?f.r.getBoxWanEffective(gateway.id).address:"94.81.10.20";
 const internal=kind==="box"?"192.168.1.80":"192.168.44.80";
 const lanPort=kind==="box"?gateway.boxConfig.ports.lanPortIds[0]:gateway.ports[1].id;
 if(kind==="routeur"){
  f.routerIp(gateway,0,"wan",outside,24,"94.81.10.1");
  f.routerIp(gateway,1,"lan",lanAddress,24);
  f.attach(gateway);
 }
 f.routerIp(server,0,"wan",internal,24,lanAddress);
 f.routerIp(server,1,"lan","192.168.20.1",24);
 f.ip(target,"192.168.20.50",24,"192.168.20.1");
 f.wire(lanPort,port(server));f.wire(server.ports[1].id,port(target));
 const config={wanPortId:port(server),lanPortId:server.ports[1].id,vpnNetwork:"10.66.0.0",vpnPrefix:24,
  transport:{protocol:"udp",port:37114},accounts:[{username:"user",password:"fictif",enabled:true}],enabled:true};
 yes(configureRemoteVpn(f.r,server.id,config));
 const opts={protocol:"udp",externalPort:37115,internalAddress:internal,internalPort:37114};
 if(kind==="box")yes(addBoxPatRule(f.r,gateway.id,opts));
 else yes(addRouterPatRule(f.r,gateway.id,{...opts,wanPortId:port(gateway)}));
 const h=f.assemble(catalog),toggle=active=>h.act("network.cellular.configure",mobile.id,{portId:port(mobile),sim:"5G",active});
 const status=()=>h.query("network.vpn.remote.status",{clientId:mobile.id});
 const connect=(extra={})=>h.dispatch("network.vpn.remote.connect",mobile.id,{clientPortId:port(mobile),routerId:server.id,
  serverAddress:outside,port:37115,protocol:"udp",username:"user",password:"fictif",...extra});
 assert.equal(internet(h,mobile).success,false);
 assert.equal(h.dispatch("network.cellular.configure",mobile.id,{portId:port(mobile),sim:null,active:true}).status,"rejected");
 toggle(true);yes(internet(h,mobile));
 assert.equal(connect({port:37116}).status,"rejected");assert.equal(connect({password:"erroné"}).status,"rejected");
 assert.equal(connect().status,"applied");assert.equal(status().connected,true);
 yes(h.probe(endpoint(mobile),endpoint(target)));
 toggle(false);assert.equal(status().connected,false);assert.equal(internet(h,mobile).success,false);
 toggle(true);assert.equal(status().connected,true);
 const serverCfg=f.r.getAsset(server.id).routerConfig;
 h.act("network.admin.configure",server.id,{operation:"setAssetRouterConfig",args:[
  {...serverCfg,remoteVpn:{...serverCfg.remoteVpn,accounts:[{username:"user",password:"fictif",enabled:false}]}}
 ]});
 assert.equal(status().connected,false);assert.equal(h.probe(endpoint(mobile),endpoint(target)).success,false);
 h.act("network.vpn.remote.disconnect",mobile.id,{});yes(internet(h,mobile));
 const saved=h.state();h.restore(saved);
 assert.equal(h.query("network.cellular.status",{targetId:mobile.id,portId:port(mobile)}).connected,true);
 assert.equal(status().connected,false);assert.deepEqual(h.state(),saved);
 assert.ok(projectActivePark(h.current()).edges.some(e=>e.kind==="cellular"));
});

test("R-INT-07 et 08 · catalogue, serveur réel, collisions, sauvegardes et lecture pure",()=>{
 const f=fixture(),a=f.host("Client"),b=f.host("Web");
 f.attach(a);f.attach(b);
 f.ip(a,"93.15.10.44",24,"93.15.10.1");f.ip(b,"94.81.10.20",24,"94.81.10.1");
 const h=f.assemble([...catalog,{id:"collision",address:"94.81.10.20",kind:"https",available:true}]);
 service(h,b);yes(internet(h,a));
 assert.equal(internet(h,a,"94.81.10.20").success,false);
 assert.equal(internet(h,a,"94.81.10.20","https").success,false);
 assert.equal(h.probe(endpoint(a),endpoint(b),"network.applicationReachability",{service:"http"}).status,"reachable");
 service(h,b,false);
 assert.equal(h.probe(endpoint(a),endpoint(b),"network.applicationReachability",{service:"http"}).status,"unreachable");
 const saved=h.state();h.restore(saved);
 assert.equal(internet(h,a,"94.81.10.20").success,false);yes(internet(h,a));
 assert.deepEqual(h.state(),saved);
});

test("R-INT-02 · épuisement d’un domaine WAN, coupure, expiration et reprise DHCP",()=>{
 const f=fixture(),profile=yes(f.r.createProfile("Commutateur WAN")).profile;
 yes(f.r.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"P",start:1,count:7}));
 yes(f.r.setProfileNetworkCapability(profile.id,"ethernet-switching",true));
 const sw=yes(f.r.createAsset(profile.id,{name:"SW"})).asset;
 f.r.addInternetPort("ethernet-rj45"); // Le second domaine utilise le préfixe /29.
 const access=f.attach(sw);
 const clients=Array.from({length:6},(_,i)=>{
  const a=f.host("Client "+i);f.ip(a);f.wire(port(a),sw.ports[i+1].id);return a;
 });
 const h=f.assemble(),assigned=clients.filter(a=>isAutomaticInternetAddress(readIp(h,a).address));
 assert.equal(assigned.length,5);
 const overflow=clients.find(a=>!assigned.includes(a));
 const absent=h.act("network.dhcp.request",overflow.id,{portId:port(overflow)});
 assert.equal(absent.dhcpStatus,"apipa");assert.match(absent.configuration.address,/^169\.254\./);
 h.act("cable.detach",access.cable.id,{end:1});
 h.act("simulation.advanceTime","simulation-clock",{seconds:3599});
 assert.ok(isAutomaticInternetAddress(readIp(h,assigned[0]).address));
 h.act("simulation.advanceTime","simulation-clock",{seconds:1});
 assert.ok(!isAutomaticInternetAddress(readIp(h,assigned[0]).address));
 const saved=h.state();h.restore(saved);assert.deepEqual(h.state(),saved);
 h.act("cable.attach",access.cable.id,{end:1,portId:access.point.id});
 assert.equal(clients.filter(a=>isAutomaticInternetAddress(readIp(h,a).address)).length,5);
});

test("R-INT-03 · le ping du WAN est distinct du service et non activé par défaut",()=>{
 const f=fixture(),a=f.host("Client"),r=f.router("Routeur"),b=f.host("Serveur HTTP");
 f.attach(a);f.attach(r);
 f.ip(a,"93.15.10.44",24,"93.15.10.1");
 f.routerIp(r,0,"wan","94.81.10.20",24,"94.81.10.1");
 f.routerIp(r,1,"lan","192.168.10.1",24);
 f.ip(b,"192.168.10.10",24,"192.168.10.1");f.wire(port(b),r.ports[1].id);
 yes(addRouterPatRule(f.r,r.id,{wanPortId:port(r),protocol:"tcp",externalPort:6500,internalAddress:"192.168.10.10",internalPort:80}));
 const h=f.assemble(),ping=()=>h.probe(endpoint(a),endpoint(r));
 const web=(patch={})=>h.query("network.internet",{sourceId:a.id,sourcePortId:port(a),targetAddress:"94.81.10.20",service:"http",port:6500,...patch});
 assert.equal(ping().success,false);assert.equal(web().success,false);
 service(h,b);yes(web());assert.equal(ping().success,false);
 const cfg=f.r.getAsset(r.id).routerConfig;
 cfg.interfaces[port(r)].respondToPing=true;
 h.act("network.admin.configure",r.id,{operation:"setAssetRouterConfig",args:[cfg]});
 yes(ping());assert.equal(web({protocol:"udp"}).success,false);assert.equal(web({port:6501}).success,false);
 service(h,b,false);assert.equal(web().success,false);yes(ping());
});

test("R-INT-04 · LAN 1 en bridge sans traduction, restauration et retour en mode routeur",()=>{
 const f=fixture(),a=f.host("Client bridge"),b=f.host("Public"),box=yes(f.r.createBoxComposite("Box bridge")).asset;
 yes(f.r.setBoxMode(box.id,"bridge"));
 f.wire(port(a),box.boxConfig.ports.lanPortIds[0]);f.attach(b);
 f.ip(a);f.ip(b,"94.81.10.20",24,"94.81.10.1");
 const h=f.assemble(),ping=()=>h.probe(endpoint(a),endpoint(b));
 const ip=h.act("network.dhcp.request",a.id,{portId:port(a)}).configuration;
 assert.ok(isAutomaticInternetAddress(ip.address));assert.equal(yes(ping()).nat,undefined);
 const saved=h.state();h.restore(saved);assert.deepEqual(h.state(),saved);yes(ping());
 h.act("network.admin.configure",box.id,{operation:"setBoxMode",args:["router"]});
 assert.equal(ping().success,false);
 h.act("network.dhcp.request",a.id,{portId:port(a)});
 assert.ok(yes(ping()).nat.externalAddress);
});

test("R-INT-08 · restauration d’un ancien WAN DHCP routeur sans état projeté",()=>{
 const f=fixture(),router=f.router("Ancien routeur"),h=f.assemble();
 const saved=h.state(),key=router.id+"/interface/"+port(router);
 delete saved.modules.network.objectsById[key].config.ipv4;
 delete saved.modules.network.objectsById[key].config.networkOptions;
 h.restore(saved);
 const ip=readIp(h,router);
 assert.equal(ip.mode,"dhcp");assert.equal(ip.address,null);
 const migrated=h.state();h.restore(migrated);assert.deepEqual(h.state(),migrated);
});

test("R-INT-06 · nomades en Ethernet direct, Wi-Fi derrière NAT et bridge",()=>{
 const f=fixture(),vpn=f.router("VPN public","ethernet-fibre"),server=f.host("Ressource"),direct=f.host("Direct"),
  wifi=f.host("Wi-Fi","wifi"),bridged=f.host("Bridge"),
  box=yes(f.r.createBoxComposite("Box Wi-Fi")).asset,bridge=yes(f.r.createBoxComposite("Box bridge")).asset;
 f.routerIp(vpn,0,"wan","94.81.10.20",24,"94.81.10.1");f.attach(vpn,"ethernet-fibre");
 f.routerIp(vpn,1,"lan","192.168.40.1",24);
 f.ip(server,"192.168.40.10",24,"192.168.40.1");f.wire(port(server),vpn.ports[1].id);
 f.attach(direct);f.ip(direct);
 f.ip(wifi);yes(f.r.setAssetClientWifi(wifi.id,port(wifi),{ssid:"BOX-WIFI",security:"wpa2-personal",password:"12345678"}));
 yes(f.r.setBoxMode(bridge.id,"bridge"));f.wire(port(bridged),bridge.boxConfig.ports.lanPortIds[0]);f.ip(bridged);
 yes(configureRemoteVpn(f.r,vpn.id,{wanPortId:port(vpn),lanPortId:vpn.ports[1].id,vpnNetwork:"10.52.0.0",vpnPrefix:24,
  transport:{protocol:"tcp",port:33188},accounts:[{username:"user",password:"fictif",enabled:true}],enabled:true}));
 const h=f.assemble(catalog);
 h.act("network.wifi.connect",wifi.id,{portId:port(wifi),apId:box.id,ssidId:"ssid-1"});
 for(const a of [wifi,bridged])h.act("network.dhcp.request",a.id,{portId:port(a)});
 for(const a of [direct,wifi,bridged]){
  yes(internet(h,a));
  h.act("network.vpn.remote.connect",a.id,{clientPortId:port(a),routerId:vpn.id,serverAddress:"94.81.10.20",
   protocol:"tcp",port:33188,username:"user",password:"fictif"});
  yes(h.probe(endpoint(a),endpoint(server)));
  h.act("network.vpn.remote.disconnect",a.id,{});
  yes(internet(h,a));assert.equal(h.probe(endpoint(a),endpoint(server)).success,false);
 }
});

test("INT-C03 · WAN physique, NAT, bridge LAN 1 et persistance",()=>{
 const f=fixture({explicitInternet:true}),box=yes(f.r.createBoxComposite("Box")).asset;
 const client=f.host("Client"),fiber=f.host("Fibre","ethernet-fibre");
 const wan=box.boxConfig.ports.wanPortId,lan=box.boxConfig.ports.lanPortIds[0];
 f.wire(port(client),lan);f.ip(client,"192.168.1.101",24,"192.168.1.1");
 const second=f.attach(fiber,"ethernet-fibre");
 const h=f.assemble(catalog);
 assert.equal(h.query("network.box.wan",{targetId:box.id}).configuration,null);
 assert.equal(internet(h,client).success,false);
 const point=h.act("cable.internet.add","registry",{type:"ethernet-rj45"}).port;
 const cable=h.act("cable.connect","registry",{fromPortId:wan,toPortId:point.id,connectors:["rj45-male","rj45-male"]}).cable;
 const lease=h.query("network.box.wan",{targetId:box.id}).configuration;
 assert.ok(isAutomaticInternetAddress(lease.address));
 assert.equal(internet(h,client).success,true);
 const path=(fromPortId,toPortId)=>h.query("cable.path",{fromPortId,toPortId}).connected;
 assert.equal(path(port(client),point.id),false);
 h.act("cable.detach",cable.id,{end:1});
 assert.equal(internet(h,client).success,false);
 h.restore();
 h.act("cable.attach",cable.id,{end:1,portId:point.id});
 assert.deepEqual(h.query("network.box.wan",{targetId:box.id}).configuration,lease);
 assert.equal(internet(h,client).success,true);
 h.act("network.admin.configure",box.id,{operation:"setBoxMode",args:["bridge"]});
 h.act("network.ipv4.set",client.id,{portId:port(client),configuration:{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}});
 assert.equal(path(port(client),point.id),true);
 assert.equal(path(port(client),second.point.id),false);
 assert.equal(internet(h,client).success,true);
 h.restore();
 assert.equal(internet(h,client).success,true);
 assert.equal(h.probe(endpoint(client),endpoint(fiber),"network.layer2").success,false);
});

test("INT-C01 · synthèse WAN avec un bail effectif et un port sans bail",()=>{
 const f=fixture({explicitInternet:true}),router=f.router("Deux WAN","ethernet-rj45",true);
 const link=f.attach(router);
 const h=f.assemble(),root={innerHTML:"",addEventListener(){},removeEventListener(){}};
 const registry=createAssemblyAdminRegistry({assembly:h.current(),commandId:()=>"admin"});
 const ui=mountRouterAdmin({root,registry,assetId:router.id});
 const lease=readIp(h,router);
 for(const value of [lease.address+"/"+lease.prefix,lease.gateway,...lease.dns])assert.ok(root.innerHTML.includes(value));
 assert.match(root.innerHTML,/Non attribuée/);
 h.act("cable.detach",link.cable.id,{end:1});
 ui.refresh();
 assert.ok(root.innerHTML.includes(lease.address));
 h.act("cable.attach",link.cable.id,{end:1,portId:link.point.id});
 ui.refresh();
 assert.ok(root.innerHTML.includes(lease.address));
});

test("AUD-012 : IP Helper via VPN Internet explicite, WAN distincts cuivre/LC, bail et reprise",()=>{
 const f=fixture(),a=yes(createRouter(f.r,{name:"RTR-IPHELPER-A"})).asset,
  b=f.router("RTR-IPHELPER-B","ethernet-fibre"),x=f.host("Client DHCP"),y=f.host("DHCP distant","ethernet-rj45","dhcp-server");
 const wanA=a.ports[0].id,lanA=a.ports[1].id,wanB=b.ports[0].id,lanB=b.ports[1].id;
 f.routerIp(a,0,"wan","93.15.10.44",24,"93.15.10.1");
 f.routerIp(b,0,"wan","94.81.10.20",24,"94.81.10.1");
 f.routerIp(a,1,"lan","192.168.10.1",24);f.routerIp(b,1,"lan","192.168.20.1",24);
 yes(f.r.setAssetInterfaceIpv4(x.id,port(x),{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
 f.ip(y,"192.168.20.2",24,"192.168.20.1");
 yes(f.r.setAssetDhcpServerConfig(y.id,{assetId:y.id,enabled:true,pools:[{
  id:"remote",start:"192.168.10.100",end:"192.168.10.110",prefix:24,gateway:"192.168.10.1",dns:["192.168.20.2"],leaseSeconds:3600
 }]}));
 yes(setInterfaceIpHelper(f.r,a.id,lanA,"192.168.20.2",false));
 f.wire(port(x),lanA);const serverCable=f.wire(port(y),lanB);
 const accessA=f.attach(a),accessB=f.attach(b,"ethernet-fibre");
 assert.notEqual(accessA.point.id,accessB.point.id);
 for(const [router,peerAddress,remoteNetwork] of [[a,"94.81.10.20","192.168.20.0"],[b,"93.15.10.44","192.168.10.0"]])
  yes(configureSiteVpn(f.r,router.id,{wanPortId:port(router),lanPortId:router.ports[1].id,peerAddress,remoteNetwork,remotePrefix:24,sharedKey:"audit-relay",enabled:true}));
 const h=f.assemble(),validA=f.r.getAsset(a.id).routerConfig,validB=f.r.getAsset(b.id).routerConfig;
 const configure=(router,config)=>h.act("network.admin.configure",router.id,{operation:"setAssetRouterConfig",args:[config]});
 const helper=enabled=>yes(setInterfaceIpHelper(createAssemblyAdminRegistry({assembly:h.current(),commandId:()=> "audit-helper-"+enabled}),a.id,lanA,"192.168.20.2",enabled));
 const request=()=>h.act("network.dhcp.request",x.id,{portId:port(x)});
 const noLease=()=>{const result=request();assert.equal(result.dhcpStatus,"apipa",JSON.stringify(result));assert.equal(result.lease,null);};
 const cut=c=>h.act("cable.detach",c.id,{end:1});
 const reconnect=(c,p)=>h.act("cable.attach",c.id,{end:1,portId:p});
 const ping=()=>h.probe(endpoint(x),endpoint(y));
 const key=x.id+"/interface/"+port(x),read=()=>h.state().modules.network;
 // Le WAN n'est pas un segment Ethernet commun : deux accès Internet réels.
 assert.equal(h.probe(endpoint(a,wanA),endpoint(b,wanB),"network.layer2").success,false);
 assert.equal(readIp(h,x).address,null);
 noLease();helper(true);
 configure(b,{...validB,siteVpn:{...validB.siteVpn,enabled:false}});noLease();
 configure(b,{...validB,siteVpn:{...validB.siteVpn,sharedKey:"incorrecte"}});noLease();
 configure(b,{...validB,siteVpn:{...validB.siteVpn,peerAddress:"93.15.10.45"}});noLease();
 configure(b,validB);
 configure(a,{...validA,interfaces:{...validA.interfaces,[wanA]:{...validA.interfaces[wanA],gateway:"93.15.10.254"}}});noLease();
 configure(a,validA);
 h.act("network.ipv4.set",y.id,{portId:port(y),configuration:{mode:"static",status:"connected",address:"192.168.20.2",prefix:24,gateway:"192.168.20.254",dns:[]}});noLease();
 h.act("network.ipv4.set",y.id,{portId:port(y),configuration:{mode:"static",status:"connected",address:"192.168.20.2",prefix:24,gateway:"192.168.20.1",dns:[]}});
 cut(serverCable);noLease();reconnect(serverCable,lanB);
 cut(accessA.cable);noLease();reconnect(accessA.cable,accessA.point.id);
 cut(accessB.cable);noLease();reconnect(accessB.cable,accessB.point.id);
 const first=request();
 assert.equal(first.configuration.address,"192.168.10.100",JSON.stringify(first));
 assert.equal(first.configuration.gateway,"192.168.10.1");assert.deepEqual(first.configuration.dns,["192.168.20.2"]);
 assert.equal(first.lease.serverId,y.id+"/dhcp-service");assert.equal(first.lease.poolId,"remote");yes(ping());
 const lease=structuredClone(read().objectsById[key].config.ipv4.lease);
 cut(accessB.cable);assert.equal(ping().success,false);
 h.act("simulation.advanceTime","simulation-clock",{seconds:1800});
 assert.equal(read().runtime[key].dhcpLeasePhase,"t1-failed");assert.deepEqual(read().objectsById[key].config.ipv4.lease,lease);
 const saved=h.state();h.restore(saved);assert.deepEqual(h.state(),saved);
 reconnect(accessB.cable,accessB.point.id);
 h.act("simulation.advanceTime","simulation-clock",{seconds:1350});
 assert.equal(read().runtime[key].dhcpLeasePhase,"renewed-t2");
 assert.equal(read().objectsById[key].config.ipv4.address,"192.168.10.100");
 assert.equal(read().objectsById[key].config.ipv4.lease.start,3150);yes(ping());
 const restored=h.state();h.restore(restored);assert.deepEqual(h.state(),restored);
});

test("AUD-023 : impression, SMTP et Cloud natifs via VPN Internet explicite",()=>{
 const f=fixture(),r=f.r,a=f.router("RTR-AUD-APP-A"),b=f.router("RTR-AUD-APP-B","ethernet-fibre");
 f.routerIp(a,0,"wan","93.15.10.44",24,"93.15.10.1");
 f.routerIp(b,0,"wan","94.81.10.20",24,"94.81.10.1");
 f.routerIp(a,1,"lan","192.168.10.1",24);f.routerIp(b,1,"lan","192.168.20.1",24);
 const pc=f.host("PC-AUD"),mfc=yes(r.createAsset(yes(installColorMfcProfile(r)).profile.id,{name:"MFC-AUD"})).asset,
  printer=yes(r.createAsset(yes(installMonochromePrinterProfile(r)).profile.id,{name:"IMP-B"})).asset,
  mail=f.host("MAIL-B"),cloud=f.host("CLOUD-B"),dns=f.host("DNS-B","ethernet-rj45","dns-server");
 const lan=a=>a.ports.find(p=>p.type==="ethernet-rj45").id;
 const sw=(name,count)=>{
  const p=yes(r.createProfile(name)).profile;
  yes(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count}));
  yes(r.setProfileNetworkCapability(p.id,"ethernet-switching",true));
  return yes(r.createAsset(p.id,{name})).asset;
 };
 const sa=sw("SW-AUD-A",3),sb=sw("SW-AUD-B",5);
 f.wire(a.ports[1].id,sa.ports[0].id);f.wire(b.ports[1].id,sb.ports[0].id);
 for(const [i,x] of [pc,mfc].entries()){
  f.wire(lan(x),sa.ports[i+1].id);
  yes(r.setAssetInterfaceIpv4(x.id,lan(x),{mode:"static",status:"connected",address:"192.168.10."+(10+i),prefix:24,gateway:"192.168.10.1",dns:["192.168.20.53"]}));
 }
 for(const [i,x] of [printer,mail,cloud,dns].entries()){
  f.wire(lan(x),sb.ports[i+1].id);
  yes(r.setAssetInterfaceIpv4(x.id,lan(x),{mode:"static",status:"connected",address:"192.168.20."+[20,50,51,53][i],prefix:24,gateway:"192.168.20.1",dns:[]}));
 }
 f.attach(a);const wan=f.attach(b,"ethernet-fibre");
 for(const [router,peerAddress,remoteNetwork] of [[a,"94.81.10.20","192.168.20.0"],[b,"93.15.10.44","192.168.10.0"]])
  yes(configureSiteVpn(r,router.id,{wanPortId:port(router),lanPortId:router.ports[1].id,peerAddress,remoteNetwork,remotePrefix:24,sharedKey:"audit-app",enabled:true}));
 const host="smtp.atelier.test",url="https://stockage.atelier.test",email="copieur@atelier.test",recipient="accueil@atelier.test",password="demo-mail";
 yes(r.setAssetDnsServerConfig(dns.id,{assetId:dns.id,enabled:true,zones:[{domain:"atelier.test",records:[
  {name:host,type:"A",value:"192.168.20.50"},{name:"stockage.atelier.test",type:"A",value:"192.168.20.51"}
 ]}]}));
 const smtpConfig={email,host,port:"587",security:"starttls",username:email,password};
 const nativeScenario={accounts:[email,recipient].map(email=>({email,type:"imap",settings:{incomingHost:"imap.atelier.test",incomingPort:"993",incomingSecurity:"ssl",incomingUsername:email,incomingPassword:password,outgoingHost:host,outgoingPort:"587",outgoingSecurity:"starttls",outgoingUsername:email,outgoingPassword:password}})),messages:[]};
 const source={assetId:mfc.id,portId:lan(mfc)};
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"audit-native-apps",scenarioVersion:"1",registry:r.exportState(),storage:{spaces:[]},
  mail:{servers:[{assetId:mail.id,portId:lan(mail),hostNames:[host],scenario:nativeScenario}],sources:[source],smtpConfig:{[mfc.id]:smtpConfig}},
  cloud:{services:[{assetId:cloud.id,portId:lan(cloud),service:{url,enabled:true},accounts:[{id:"julie",login:"julie",password:"demo-julie",label:"Julie",enabled:true,folders:[{id:"f-julie",path:"/Numerisations",files:[]}]}]}],sources:[source]}};
 let h=createAssembly({scenario}),seq=0;
 const cmd=(type,targetId,params)=>{const a=h.dispatch({commandVersion:1,id:"audit-app-"+(++seq),type,targetId,params});assert.equal(a.status,"applied",JSON.stringify(a));return a.result;};
 const service=(asset,service,enabled)=>yes(cmd("network.setApplicationService",asset.id,{portId:lan(asset),service,enabled}));
 const ping=(from,to)=>h.query({type:"network.ping",sourceId:from.id,sourcePortId:lan(from),targetId:to.id,targetPortId:lan(to)});
 const print=document=>cmd("print.submit",printer.id,{sourceAssetId:pc.id,sourcePortId:lan(pc),targetPortId:lan(printer),document,pages:1});
 const smtp=document=>cmd("scan.submit",mfc.id,{destination:"smtp",document,to:recipient});
 const login=password=>cmd("cloud.authenticate",mfc.id,{url,login:"julie",password});
 const upload=document=>cmd("scan.submit",mfc.id,{destination:"cloud",document,folderId:"f-julie"});
 const jobs=()=>h.query({type:"print.jobs",targetId:printer.id}).jobs;
 const messages=()=>h.exportState().modules.mail[mail.id].messages;
 const files=()=>h.exportState().modules.cloud[cloud.id].accounts[0].folders[0].files;
 const counts=()=>[jobs().length,messages().length,files().length];
 const valid=r.getAsset(b.id).routerConfig;
 const configure=config=>cmd("network.admin.configure",b.id,{operation:"setAssetRouterConfig",args:[config]});
 const refuse=(label)=>{
  const before=counts();
  assert.equal(print(label+".pdf").success,false);
  assert.equal(smtp(label+".pdf").success,false);
  assert.equal(upload(label+".pdf").success,false);
  assert.deepEqual(counts(),before);
 };
 service(mail,"smtp",true);service(cloud,"https",true);
 yes(ping(pc,printer));yes(ping(mfc,mail));yes(ping(mfc,cloud));
 assert.equal(login("incorrect").success,false);yes(login("demo-julie"));
 yes(print("initial.pdf"));yes(smtp("initial.pdf"));yes(upload("initial.pdf"));
 assert.deepEqual(counts(),[1,1,1]);
 service(mail,"smtp",false);assert.equal(ping(mfc,mail).success,true);assert.equal(smtp("service.pdf").success,false);service(mail,"smtp",true);
 service(cloud,"https",false);assert.equal(ping(mfc,cloud).success,true);assert.equal(upload("service.pdf").success,false);service(cloud,"https",true);
 assert.deepEqual(counts(),[1,1,1]);
 configure({...valid,siteVpn:{...valid.siteVpn,enabled:false}});refuse("vpn-off");
 configure({...valid,siteVpn:{...valid.siteVpn,sharedKey:"incorrecte"}});refuse("vpn-key");
 configure(valid);
 cmd("cable.detach",wan.cable.id,{end:1});refuse("wan-off");
 // Un travail déjà reçu reste imprimable localement lorsque le VPN est coupé.
 yes(cmd("print.advance",printer.id,{}));yes(cmd("print.advance",printer.id,{}));assert.equal(jobs()[0].status,"imprime");
 cmd("cable.attach",wan.cable.id,{end:1,portId:wan.point.id});
 yes(ping(pc,printer));yes(login("demo-julie"));
 yes(print("reprise.pdf"));yes(smtp("reprise.pdf"));yes(upload("reprise.pdf"));
 assert.deepEqual(counts(),[2,2,2]);assert.deepEqual(files(),["initial.pdf","reprise.pdf"]);
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);
 assert.deepEqual(counts(),[2,2,2]);yes(login("demo-julie"));
});

test("AUD-003/014 : deux VPN opérationnels, préfixes distants homonymes, aucun repli sur l'autre passerelle",()=>{
 const f=fixture({explicitInternet:true}),r=f.r;
 const [a,b,c,d]=["A","B","C","D"].map(name=>f.router("RTR-"+name));
 const [x,z,y,w]=["Client A","Client C","Serveur B","Serveur D"].map(name=>f.host(name));
 const routers=[a,b,c,d],wan=["93.15.10.44","94.81.10.20","95.15.10.44","96.81.10.20"];
 const gateways=["93.15.10.1","94.81.10.1","95.15.10.1","96.81.10.1"];
 const lan=["192.168.10.1","192.168.20.1","192.168.10.254","192.168.20.1"];
 const links=routers.map((rt,i)=>{
  f.routerIp(rt,0,"wan",wan[i],24,gateways[i]);f.routerIp(rt,1,"lan",lan[i],24);
  return f.attach(rt);
 });
 assert.equal(new Set(links.map(l=>l.point.id)).size,4);
 const p=yes(r.createProfile("Switch commun")).profile;
 yes(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"P",start:1,count:4}));
 yes(r.setProfileNetworkCapability(p.id,"ethernet-switching",true));
 const sw=yes(r.createAsset(p.id,{name:"SW-AC"})).asset;
 for(const [i,id] of [a.ports[1].id,c.ports[1].id,port(x),port(z)].entries())f.wire(id,sw.ports[i].id);
 f.wire(port(y),b.ports[1].id);f.wire(port(w),d.ports[1].id);
 f.ip(x,"192.168.10.10",24,lan[0]);f.ip(z,"192.168.10.11",24,lan[2]);
 f.ip(y,"192.168.20.10",24,lan[1]);f.ip(w,"192.168.20.10",24,lan[3]);
 for(const [i,rt] of routers.entries())yes(configureSiteVpn(r,rt.id,{wanPortId:port(rt),lanPortId:rt.ports[1].id,peerAddress:wan[i^1],remoteNetwork:i%2?"192.168.10.0":"192.168.20.0",remotePrefix:24,sharedKey:i<2?"tunnel-ab":"tunnel-cd",enabled:true}));
 const h=f.assemble(),ping=(s,t)=>h.probe(endpoint(s),endpoint(t));
 const app=(s,t)=>h.probe(endpoint(s),endpoint(t),"network.applicationReachability",{service:"http"});
 for(const srv of [y,w])service(h,srv);
 const check=(s,t,expected)=>{assert.equal(ping(s,t).success,expected,JSON.stringify(ping(s,t)));assert.equal(app(s,t).status==="reachable",expected,JSON.stringify(app(s,t)));};
 assert.equal(h.probe(endpoint(y),endpoint(w),"network.layer2").success,false);
 check(x,y,true);check(z,w,true);check(x,w,false);check(z,y,false);
 const cfg=r.getAsset(b.id).routerConfig;
 const configure=config=>h.act("network.admin.configure",b.id,{operation:"setAssetRouterConfig",args:[config]});
 configure({...cfg,siteVpn:{...cfg.siteVpn,enabled:false}});check(x,y,false);check(x,w,false);check(z,w,true);
 configure(cfg);check(x,y,true);
 h.act("cable.detach",links[0].cable.id,{end:1});check(x,y,false);check(x,w,false);check(z,w,true);
 h.restore();check(x,y,false);check(z,w,true);
 h.act("cable.attach",links[0].cable.id,{end:1,portId:links[0].point.id});check(x,y,true);check(z,w,true);
 // Une modification explicite de la passerelle, et elle seule, sélectionne l'autre tunnel.
 h.act("network.ipv4.set",x.id,{portId:port(x),configuration:{mode:"static",status:"connected",address:"192.168.10.10",prefix:24,gateway:lan[2],dns:[]}});
 check(x,w,true);check(x,y,false);
});

/* Actual assembled mesh: configured selectors explicitly carry transit networks.
 * No synthetic connectivity result or stubbed WAN observer. */
test("MULTI-VPN V02/V03/V04 : maillage réel, métriques, deux nomades, DNS/applications et restauration",()=>{
 const f=fixture({explicitInternet:true}),r=f.r;
 const sites=[f.router("A"),f.router("B"),f.router("C","ethernet-fibre")];
 const hosts=["A","B","C"].map(n=>f.host("Hôte "+n,"ethernet-rj45",n==="C"?"dns-server":undefined));
 const wan=["93.15.10.44","94.81.10.20","95.15.10.44"],gw=["93.15.10.1","94.81.10.1","95.15.10.1"];
 const nets=[10,20,30].map(i=>({network:"192.168."+i+".0",prefix:24}));
 const pool={network:"10.66.0.0",prefix:29},links=[];
 for(let i=0;i<sites.length;i++){
  const a=sites[i],n=[10,20,30][i],media=i===2?"ethernet-fibre":"ethernet-rj45";
  f.routerIp(a,0,"wan",wan[i],24,gw[i]);f.routerIp(a,1,"lan","192.168."+n+".1",24);
  links.push(f.attach(a,media));f.wire(a.ports[1].id,port(hosts[i]));
  f.ip(hosts[i],"192.168."+n+".10",24,"192.168."+n+".1");
 }
 function pair(i,j,left,right,metric=1){
  const put=(from,to,localNetworks,remoteNetworks)=>yes(upsertSiteVpn(r,sites[from].id,{
   wanPortId:port(sites[from]),lanPortIds:[sites[from].ports[1].id],peerAddress:wan[to],
   localNetworks,remoteNetworks,metric,sharedKey:"exercice-"+i+"-"+j,enabled:true
  })).config;
  return [put(i,j,left,right),put(j,i,right,left)];
 }
 const ab=pair(0,1,[nets[0],pool],[nets[1],nets[2]]);
 const bc=pair(1,2,[nets[0],nets[1],pool],[nets[2]]);
 const ac=pair(0,2,[nets[0],pool],[nets[2]]);
 yes(r.setAssetDnsServerConfig(hosts[2].id,{assetId:hosts[2].id,enabled:true,zones:[{
  domain:"multi.test",records:[{name:"srv.multi.test",type:"A",value:"192.168.30.10",ttl:120}]
 }]}));
 const users=["alice","bob","carol"].map(username=>({username,password:"fictif",enabled:true}));
 yes(configureRemoteVpn(r,sites[0].id,{wanPortId:port(sites[0]),lanPortId:sites[0].ports[1].id,
  vpnNetwork:pool.network,vpnPrefix:pool.prefix,dnsServers:["192.168.30.10"],transport:{protocol:"udp",port:37114},accounts:users,enabled:true}));
 const nomads=[f.host("Nomade Alice"),f.host("Nomade Bob")];
 for(let i=0;i<nomads.length;i++){
  f.attach(nomads[i]);f.ip(nomads[i],i?"96.81.10.20":"97.15.10.44",24,i?"96.81.10.1":"97.15.10.1");
 }
 const h=f.assemble(),ping=(s,t)=>h.probe(endpoint(s),endpoint(t));
 const virt=(s,address)=>h.query("network.pingAddress",{sourceId:s.id,sourcePortId:port(s),address});
 const current=(a)=>h.state().modules.registry.assets.find(x=>x.id===a.id).routerConfig;
 const change=(a,t,patch)=>{
  const cfg=current(a);
  h.act("network.admin.configure",a.id,{operation:"setAssetRouterConfig",args:[{
   ...cfg,siteVpns:cfg.siteVpns.map(x=>x.id===t.id?{...x,...patch}:x)
  }]});
 };
 const path=(s,t)=>yes(ping(s,t)).forward.path.map(x=>x.tunnelId);
 const check=(s,t,expected)=>assert.equal(ping(s,t).success,expected,JSON.stringify(ping(s,t)));
 for(const host of hosts)service(h,host);
 for(const [i,j] of [[0,1],[0,2],[1,2],[2,0],[1,0],[2,1]])check(hosts[i],hosts[j],true);
 assert.deepEqual(path(hosts[0],hosts[2]),[ac[0].id]);
 assert.equal(h.probe(endpoint(hosts[0]),endpoint(hosts[2]),"network.applicationReachability",{service:"http"}).status,"reachable");
 change(sites[0],ac[0],{metric:9});
 assert.deepEqual(path(hosts[0],hosts[2]),[ab[0].id,bc[0].id]);
 change(sites[0],ac[0],{metric:1});
 assert.deepEqual(path(hosts[0],hosts[2]),[ac[0].id]);
 change(sites[0],ac[0],{enabled:false});
 assert.deepEqual(path(hosts[0],hosts[2]),[ab[0].id,bc[0].id]);
 check(hosts[0],hosts[1],true);check(hosts[2],hosts[0],true);
 change(sites[0],ac[0],{enabled:true});
 assert.deepEqual(path(hosts[0],hosts[2]),[ac[0].id]);
 const connect=(n,username)=>h.dispatch("network.vpn.remote.connect",n.id,{
  clientPortId:port(n),routerId:sites[0].id,serverAddress:wan[0],port:37114,protocol:"udp",username,password:"fictif"
 });
 const status=n=>h.query("network.vpn.remote.status",{clientId:n.id});
 assert.equal(connect(nomads[0],"alice").status,"applied");
 assert.equal(connect(nomads[1],"alice").status,"rejected");
 assert.equal(status(nomads[0]).connected,true);
 assert.equal(connect(nomads[1],"bob").status,"applied");
 const va=status(nomads[0]).session.vpnAddress,vb=status(nomads[1]).session.vpnAddress;
 assert.notEqual(va,vb);
 service(h,nomads[1]);
 assert.equal(h.probe(endpoint(hosts[1]),endpoint(nomads[1]),"network.applicationReachability",{service:"http",targetVpnAddress:vb}).status,"reachable");
 const resolve=()=>h.query("network.dns.resolve",{targetId:nomads[0].id,portId:port(nomads[0]),name:"srv.multi.test"});
 assert.equal(resolve().address,"192.168.30.10");
 change(sites[0],ac[0],{enabled:false});
 assert.equal(resolve().address,"192.168.30.10");
 change(sites[0],ac[0],{enabled:true});
 for(const n of nomads)for(const host of hosts)check(n,host,true);
 for(const host of hosts){assert.equal(virt(host,va).success,true);assert.equal(virt(host,vb).success,true);}
 assert.equal(virt(nomads[0],vb).success,true);assert.equal(virt(nomads[1],va).success,true);
 assert.equal(h.probe(endpoint(nomads[0]),endpoint(hosts[2]),"network.applicationReachability",{service:"http"}).status,"reachable");
 change(sites[0],ab[0],{enabled:false});
 check(nomads[0],hosts[1],false);check(nomads[0],hosts[2],true);
 assert.equal(virt(hosts[1],va).success,false);assert.equal(virt(hosts[2],va).success,true);
 assert.equal(status(nomads[0]).connected,true);assert.equal(status(nomads[1]).connected,true);
 change(sites[0],ab[0],{enabled:true});check(nomads[0],hosts[1],true);
 const observations=h.query("network.vpn.tunnels",{}).tunnels;
 assert.equal(observations.filter(x=>x.kind==="site à site"&&x.sourceId===sites[0].id).length,2);
 assert.equal(observations.filter(x=>x.kind==="nomade"&&x.active).length,2);
 assert.equal(JSON.stringify(observations).includes("sharedKey"),false);
 // A common WAN outage disables every associated site tunnel, but a temporary
 // interruption must not release the reserved IPv4 or permanently revoke either session.
 h.act("cable.detach",links[0].cable.id,{end:1});
 check(hosts[0],hosts[2],false);assert.equal(status(nomads[0]).connected,false);
 h.act("cable.attach",links[0].cable.id,{end:1,portId:links[0].point.id});
 assert.equal(status(nomads[0]).session.vpnAddress,va);assert.equal(status(nomads[1]).session.vpnAddress,vb);
 assert.deepEqual(path(hosts[0],hosts[2]),[ac[0].id]);
 const cfg=current(sites[0]);
 h.act("network.admin.configure",sites[0].id,{operation:"setAssetRouterConfig",args:[{
  ...cfg,remoteVpn:{...cfg.remoteVpn,accounts:cfg.remoteVpn.accounts.filter(x=>x.username!=="alice")}
 }]});
 assert.equal(status(nomads[0]).connected,false);assert.equal(status(nomads[1]).connected,true);
 assert.equal(connect(nomads[0],"carol").status,"applied");
 assert.notEqual(status(nomads[0]).session.vpnAddress,vb);
 const snapshot=h.state();h.restore(snapshot);
 assert.equal(status(nomads[0]).connected,false);assert.equal(status(nomads[1]).connected,false);
 check(hosts[0],hosts[2],true);
 assert.equal(h.query("network.vpn.tunnels",{}).tunnels.filter(x=>x.kind==="nomade").length,0);
});

for(const kind of ["box","routeur"])test("MULTI-VPN A07 : terminaison site à site publiée par PAT "+kind+", transport réel et refus",()=>{
 const f=fixture(),r=f.r,a=f.router("Site A"),b=f.router("Site B privé"),x=f.host("PC A"),y=f.host("PC B");
 const gateway=kind==="box"?yes(r.createBoxComposite("Box B")).asset:f.router("Passerelle B");
 const wanA="93.15.10.44",outside=kind==="box"?r.getBoxWanEffective(gateway.id).address:"94.81.10.20";
 const inside=kind==="box"?"192.168.1.80":"192.168.44.80",gw=kind==="box"?"192.168.1.1":"192.168.44.1";
 if(kind==="routeur"){
  f.routerIp(gateway,0,"wan",outside,24,"94.81.10.1");f.routerIp(gateway,1,"lan",gw,24);f.attach(gateway);
 }
 f.routerIp(a,0,"wan",wanA,24,"93.15.10.1");f.routerIp(a,1,"lan","192.168.10.1",24);f.attach(a);
 f.routerIp(b,0,"wan",inside,24,gw);f.routerIp(b,1,"lan","192.168.20.1",24);
 f.wire(kind==="box"?gateway.boxConfig.ports.lanPortIds[0]:gateway.ports[1].id,port(b));
 f.wire(a.ports[1].id,port(x));f.wire(b.ports[1].id,port(y));
 f.ip(x,"192.168.10.10",24,"192.168.10.1");f.ip(y,"192.168.20.10",24,"192.168.20.1");
 const na={network:"192.168.10.0",prefix:24},nb={network:"192.168.20.0",prefix:24};
 const common={sharedKey:"exercice-pat",enabled:true,transport:{protocol:"udp",port:37114}};
 yes(upsertSiteVpn(r,a.id,{...common,wanPortId:port(a),lanPortIds:[a.ports[1].id],peerAddress:outside,
  localNetworks:[na],remoteNetworks:[nb],peerPort:37115}));
 yes(upsertSiteVpn(r,b.id,{...common,wanPortId:port(b),lanPortIds:[b.ports[1].id],peerAddress:wanA,
  localNetworks:[nb],remoteNetworks:[na],publishedAddress:outside,publishedPort:37115}));
 const opts={protocol:"udp",externalPort:37115,internalAddress:inside,internalPort:37114};
 if(kind==="box")yes(addBoxPatRule(r,gateway.id,opts));
 else yes(addRouterPatRule(r,gateway.id,{...opts,wanPortId:port(gateway)}));
 const h=f.assemble(),check=expected=>{
  assert.equal(h.probe(endpoint(x),endpoint(y)).success,expected);
  assert.equal(h.probe(endpoint(y),endpoint(x)).success,expected);
 };
 check(true);
 const state=()=>h.state().modules.registry.assets.find(t=>t.id===gateway.id);
 const old=kind==="box"?state().boxConfig.patRules:state().routerConfig;
 if(kind==="box")h.act("network.admin.configure",gateway.id,{operation:"setBoxPatRules",args:[old.map(rule=>({...rule,enabled:false}))]});
 else h.act("network.admin.configure",gateway.id,{operation:"setAssetRouterConfig",args:[{...old,patRules:old.patRules.map(rule=>({...rule,enabled:false}))}]});
 check(false);
 if(kind==="box")h.act("network.admin.configure",gateway.id,{operation:"setBoxPatRules",args:[old]});
 else h.act("network.admin.configure",gateway.id,{operation:"setAssetRouterConfig",args:[old]});
 check(true);
 const bCfg=h.state().modules.registry.assets.find(t=>t.id===b.id).routerConfig;
 h.act("network.admin.configure",b.id,{operation:"setAssetRouterConfig",args:[{
  ...bCfg,interfaces:{...bCfg.interfaces,[port(b)]:{role:"wan",mode:"dhcp",address:"",prefix:null,gateway:"",respondToPing:false}}
 }]});
 check(false);
 assert.equal(h.query("network.vpn.tunnels",{}).tunnels.find(t=>t.sourceId===b.id).state,"wan_static_required");
 h.act("network.admin.configure",b.id,{operation:"setAssetRouterConfig",args:[bCfg]});
 check(true);
});
