import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,installMonochromePrinterProfile} from "../src/asset-profiles.js";
import {scanNetwork} from "../src/ip-scanner-v1.js";
import {configureWifiAp} from "../src/wifi-ap-v1.js";
import {requestAssetInterfaceDhcp} from "../src/network-client-dhcp-v1.js";
import {requestWifiManagementDhcp} from "../src/wifi-management-dhcp-v1.js";
import {interfaceObjectId} from "../src/assembly-network-projection-v1.js";
import {configureRouterPort} from "../src/router-interfaces-v1.js";
import {configureRouterDhcp} from "../src/router-dhcp-service-v1.js";
import {setInterfaceIpHelper} from "../src/ip-helper-v1.js";
import {observeDirectDhcp} from "../src/assembly-network-dhcp-v1.js";
import {createEngine,restoreEngine} from "../src/r2d3-core.js";
import {createAssembly} from "../src/assembly-v1.js";
import {addSwitchVlan,setSwitchAccessPort,setSwitchTrunkPort} from "../src/vlan-v1.js";
const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
function fixture(){
 const reg=createAssetRegistry();
 const asset=(name,types,caps=[])=>{
  const p=reg.createProfile(name).profile;
  types.forEach((type,i)=>ok(reg.addPortGroup(p.id,{type,prefix:"P"+i+"-",start:1,count:1})));
  caps.forEach(cap=>ok(reg.setProfileNetworkCapability(p.id,cap,true)));
  return reg.createAsset(p.id,{name}).asset;
 };
 const ip=(a,i,n)=>ok(reg.setAssetInterfaceIpv4(a.id,a.ports[i].id,{mode:"static",status:"connected",address:"192.168.10."+n,prefix:24,gateway:null,dns:[]}));
 const wire=(a,b)=>{const connector=a.type==="ethernet-fibre"?"lc-plug":"rj45-male";const c=reg.createCable({connectors:[connector,connector]}).cable;ok(reg.connectCableEnd(c.id,0,a.id));ok(reg.connectCableEnd(c.id,1,b.id));return c;};
 const scenario=()=>({format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"fibre",scenarioVersion:"1",registry:reg.exportState()});
 const ping=(h,a,b,i=0,j=0)=>h.query({type:"network.ping",sourceId:a.id,sourcePortId:a.ports[i].id,targetId:b.id,targetPortId:b.ports[j].id});
 return {reg,asset,ip,wire,scenario,ping};
}
const F="ethernet-fibre",C="ethernet-rj45";
test("Fibre directe : IPv4, rupture, restauration, MAC stable",()=>{
 const f=fixture(),a=f.asset("A",[F]),b=f.asset("B",[F]);
 f.ip(a,0,10);f.ip(b,0,20);
 const mac=f.reg.getAssetInterfaceMac(a.id,a.ports[0].id),peerMac=f.reg.getAssetInterfaceMac(b.id,b.ports[0].id);
 assert.ok(mac);assert.ok(peerMac);assert.notEqual(mac,peerMac);
 const cable=f.wire(a.ports[0],b.ports[0]),scenario=f.scenario(),h=createAssembly({scenario});
 assert.equal(f.ping(h,a,b).success,true);
 assert.equal(h.dispatch({commandVersion:1,id:"cut",type:"cable.detach",targetId:cable.id,params:{end:1}}).status,"applied");
 assert.equal(f.ping(h,a,b).success,false);
 assert.equal(h.dispatch({commandVersion:1,id:"restore",type:"cable.attach",targetId:cable.id,params:{end:1,portId:b.ports[0].id}}).status,"applied");
 const restored=createAssembly({scenario,savedState:h.exportState()});
 assert.equal(f.ping(restored,a,b).success,true);
 const projection=restored.query({type:"network.projection"}).scenario;
 assert.equal(projection.objects.find(o=>o.id===a.id+"/interface/"+a.ports[0].id).config.macAddress,mac);
 assert.equal(scanNetwork({assembly:restored,assetId:a.id,portId:a.ports[0].id,range:"192.168.10.20"}).rows[0].mac,peerMac);
});
test("Cuivre-fibre : trunk LC entre deux switchs, STP et VLAN",()=>{
 const f=fixture(),a=f.asset("A",[C]),b=f.asset("B",[C]),s=f.asset("S1",[C,F,F],["ethernet-switching","vlan"]),t=f.asset("S2",[C,F,F],["ethernet-switching","vlan"]);
 f.ip(a,0,10);f.ip(b,0,20);
 for(const x of [s,t]){ok(addSwitchVlan(f.reg,x.id,10,"V10"));ok(setSwitchAccessPort(f.reg,x.id,x.ports[0].id,10));for(const p of x.ports.slice(1))ok(setSwitchTrunkPort(f.reg,x.id,p.id,[10]));}
 f.wire(a.ports[0],s.ports[0]);f.wire(b.ports[0],t.ports[0]);f.wire(s.ports[1],t.ports[1]);f.wire(s.ports[2],t.ports[2]);
 const o=f.ping(createAssembly({scenario:f.scenario()}),a,b);
 assert.equal(o.success,true);assert.equal(o.loop,true);assert.equal(o.blockedLinks.length,1);
});
test("Interfaces indépendantes et refus RJ45 sur LC",()=>{
 const f=fixture(),a=f.asset("A",[F]),b=f.asset("B",[F,C]),c=f.asset("C",[C]);
 f.ip(a,0,10);f.ip(b,0,20);f.ip(b,1,21);f.ip(c,0,30);
 const wrong=f.reg.createCable().cable;assert.equal(f.reg.connectCableEnd(wrong.id,0,a.ports[0].id).success,false);
 f.wire(a.ports[0],b.ports[0]);f.wire(b.ports[1],c.ports[0]);
 const h=createAssembly({scenario:f.scenario()});
 assert.equal(f.ping(h,a,b).success,true);assert.equal(f.ping(h,a,c).success,false);
});

test("Fibre : VLAN 1 par défaut et restauration d'un ancien inventaire",()=>{
 const f=fixture(),s=f.asset("S",[C,C,F],["ethernet-switching","vlan"]);
 const v=s.vlanConfig.vlans.find(v=>v.number===1);
 for(const p of s.ports)assert.deepEqual(s.vlanConfig.ports[p.id],{mode:"access",vlanId:v.id});
 ok(addSwitchVlan(f.reg,s.id,10,"V10"));ok(setSwitchAccessPort(f.reg,s.id,s.ports[0].id,10));
 const legacy=f.reg.exportState(),old=legacy.assets.find(a=>a.id===s.id);
 delete old.vlanConfig.ports[s.ports[2].id];
 const restored=createAssetRegistry(legacy).getAsset(s.id);
 assert.deepEqual(restored.vlanConfig.ports[s.ports[0].id],old.vlanConfig.ports[s.ports[0].id]);
 assert.deepEqual(restored.vlanConfig.ports[s.ports[2].id],{mode:"access",vlanId:v.id});
});
test("Fibre : un passage passif RJ45 ne convertit pas deux liaisons LC",()=>{
 const f=fixture(),a=f.asset("A",[F]),b=f.asset("B",[F]);
 f.ip(a,0,10);f.ip(b,0,20);
 const outlet=f.reg.createWallOutlet({name:"Prise cuivre",location:"Atelier"});
 ok(outlet);
 const {front,back}=outlet.outlet.ports[0];
 for(const [port,side] of [[a.ports[0],front],[b.ports[0],back]]){
  const created=f.reg.createCable({connectors:["lc-plug","rj45-male"]});
  ok(created);
  ok(f.reg.connectCableEnd(created.cable.id,0,port.id));
  ok(f.reg.connectCableEnd(created.cable.id,1,side.id));
 }
 assert.equal(f.reg.explorePhysicalPath(a.ports[0].id,b.ports[0].id).connected,true);
 const h=createAssembly({scenario:f.scenario()});
 assert.equal(h.query({type:"network.projection"}).scenario.links.length,0);
 assert.equal(f.ping(h,a,b).success,false);
});

test("Fibre : une extension reprend le VLAN de numéro 1 restauré",()=>{
 const f=fixture(),s=f.asset("S",[C,F],["ethernet-switching","vlan"]);
 const state=f.reg.exportState(),saved=state.assets.find(a=>a.id===s.id);
 saved.vlanConfig.vlans[0].id="vlan-default";
 for(const cfg of Object.values(saved.vlanConfig.ports))cfg.vlanId="vlan-default";
 const r=createAssetRegistry(state);
 const extension=r.addExtension(s.id,{type:F,prefix:"LC",start:1,count:1});
 ok(extension);
 const restored=createAssetRegistry(r.exportState()).getAsset(s.id);
 assert.deepEqual(restored.vlanConfig.ports[extension.ports[0].id],{mode:"access",vlanId:"vlan-default"});
});

test("Fibre : DHCP direct et persistance du bail",()=>{
 const f=fixture(),a=f.asset("A",[F]),r=f.asset("R",[C,F],["ipv4-router","dhcp-server"]);
 const p=r.ports[1];
 ok(configureRouterPort(f.reg,r.id,p.id,{role:"lan",mode:"static",address:"192.168.10.1",prefix:24}));
 ok(configureRouterDhcp(f.reg,r.id,{enabled:true,pools:[{id:"lan",portId:p.id,start:"192.168.10.100",end:"192.168.10.110",prefix:24,gateway:"192.168.10.1",dns:[],leaseSeconds:3600}]}));
 ok(f.reg.setAssetInterfaceIpv4(a.id,a.ports[0].id,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
 f.wire(a.ports[0],p);
 assert.equal(observeDirectDhcp(f.reg,a.id,a.ports[0].id).kind,"direct_router");
 const scenario=f.scenario(),h=createAssembly({scenario});
 assert.equal(h.dispatch({commandVersion:1,id:"lease",type:"network.dhcp.request",targetId:a.id,params:{portId:a.ports[0].id}}).status,"applied");
 const saved=h.exportState(),restored=createAssembly({scenario,savedState:saved});
 assert.equal(restored.query({type:"network.interfaces",targetId:a.id}).interfaces[0].ipv4.address,"192.168.10.100");
});
test("Routage mixte, DNS, HTTP et absence de MAC distante",()=>{
 const f=fixture(),a=f.asset("A",[F]),b=f.asset("B",[C],["dns-server"]),r=f.asset("R",[C,F,C],["ipv4-router"]);
 for(const [i,address] of [[1,"192.168.10.1"],[2,"192.168.20.1"]])ok(configureRouterPort(f.reg,r.id,r.ports[i].id,{role:"lan",mode:"static",address,prefix:24}));
 const config=(address,gateway,dns=[])=>({mode:"static",status:"connected",address,prefix:24,gateway,dns});
 ok(f.reg.setAssetInterfaceIpv4(a.id,a.ports[0].id,config("192.168.10.10","192.168.10.1",["192.168.20.2"])));
 ok(f.reg.setAssetInterfaceIpv4(b.id,b.ports[0].id,config("192.168.20.2","192.168.20.1")));
 ok(f.reg.setAssetDnsServerConfig(b.id,{assetId:b.id,enabled:true,zones:[{domain:"atelier.test",records:[{name:"atelier.test",type:"A",value:"192.168.20.2"}]}]}));
 f.wire(a.ports[0],r.ports[1]);f.wire(b.ports[0],r.ports[2]);
 const h=createAssembly({scenario:f.scenario()});
 assert.equal(f.ping(h,a,b).success,true);
 assert.equal(h.query({type:"network.dns.resolve",targetId:a.id,portId:a.ports[0].id,name:"atelier.test"}).address,"192.168.20.2");
 assert.equal(h.dispatch({commandVersion:1,id:"http",type:"network.setApplicationService",targetId:b.id,params:{portId:b.ports[0].id,service:"http",enabled:true}}).status,"applied");
 const reach=service=>h.query({type:"network.applicationReachability",sourceId:a.id,sourcePortId:a.ports[0].id,targetId:b.id,targetPortId:b.ports[0].id,service});
 assert.equal(reach("http").status,"reachable");
 for(const service of ["https","smb","ad-ds","smtp","pop3","imap","m365"]){
  assert.equal(h.dispatch({commandVersion:1,id:"enable-"+service,type:"network.setApplicationService",targetId:b.id,params:{portId:b.ports[0].id,service,enabled:true}}).status,"applied");
  assert.equal(reach(service).status,"reachable");
  assert.equal(h.dispatch({commandVersion:1,id:"disable-"+service,type:"network.setApplicationService",targetId:b.id,params:{portId:b.ports[0].id,service,enabled:false}}).status,"applied");
  assert.equal(reach(service).status,"unreachable");
 }
 assert.equal(scanNetwork({assembly:h,assetId:a.id,portId:a.ports[0].id,range:"192.168.20.2"}).rows[0].mac,"");
});

test("IP Helper : client fibre, serveur cuivre, relais sans pont",()=>{
 const f=fixture(),a=f.asset("A",[F]),b=f.asset("B",[C],["dhcp-server"]),r=f.asset("R",[C,F,C],["ipv4-router","dhcp-server","ip-helper"]);
 for(const [i,address] of [[1,"192.168.10.1"],[2,"192.168.20.1"]])ok(configureRouterPort(f.reg,r.id,r.ports[i].id,{role:"lan",mode:"static",address,prefix:24}));
 ok(f.reg.setAssetInterfaceIpv4(a.id,a.ports[0].id,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
 ok(f.reg.setAssetInterfaceIpv4(b.id,b.ports[0].id,{mode:"static",status:"connected",address:"192.168.20.2",prefix:24,gateway:"192.168.20.1",dns:[]}));
 ok(f.reg.setAssetDhcpServerConfig(b.id,{assetId:b.id,enabled:true,pools:[{id:"remote",start:"192.168.10.100",end:"192.168.10.110",prefix:24,gateway:"192.168.10.1",dns:[],leaseSeconds:3600}]}));
 ok(setInterfaceIpHelper(f.reg,r.id,r.ports[1].id,"192.168.20.2"));
 f.wire(a.ports[0],r.ports[1]);f.wire(b.ports[0],r.ports[2]);
 assert.equal(observeDirectDhcp(f.reg,a.id,a.ports[0].id).kind,"relay_router");
 const h=createAssembly({scenario:f.scenario()});
 assert.equal(h.dispatch({commandVersion:1,id:"relay",type:"network.dhcp.request",targetId:a.id,params:{portId:a.ports[0].id}}).status,"applied");
 assert.equal(h.query({type:"network.interfaces",targetId:a.id}).interfaces[0].ipv4.address,"192.168.10.100");
});

test("Fibre directe : ARP du Core sur projection, MAC du registre et restauration",()=>{
 const f=fixture(),a=f.asset("A",[F]),b=f.asset("B",[F]);
 f.ip(a,0,10);f.ip(b,0,20);f.wire(a.ports[0],b.ports[0]);
 const h=createAssembly({scenario:f.scenario()}),p=h.query({type:"network.projection"}).scenario;
 const ai=a.id+"/interface/"+a.ports[0].id,bi=b.id+"/interface/"+b.ports[0].id;
 const e=createEngine(p);
 assert.equal(e.dispatch({commandVersion:1,id:"learn",type:"network.arpLearn",targetId:ai,params:{peerId:bi}}).status,"applied");
 const entries=e.query({type:"network.arpTable",sourceId:ai}).entries;
 assert.deepEqual(entries,[{address:"192.168.10.20",mac:f.reg.getAssetInterfaceMac(b.id,b.ports[0].id).toLowerCase(),type:"dynamique"}]);
 assert.deepEqual(restoreEngine(p,e.exportState()).query({type:"network.arpTable",sourceId:ai}).entries,entries);
 // Ce test vérifie le Core sur une liaison directe, pas le raccordement ARP assemblé.
});
test("Ancienne projection sans fibre : migration ciblée, refus d'un objet cuivre manquant",()=>{
 const f=fixture(),a=f.asset("A",[C,F]),b=f.asset("B",[F]);
 f.ip(a,0,10);f.wire(a.ports[1],b.ports[0]);
 const scenario=f.scenario(),h=createAssembly({scenario}),old=h.exportState();
 const fibre=new Set([a.id+"/interface/"+a.ports[1].id,b.id+"/interface/"+b.ports[0].id]);
 const n=old.modules.network;
 for(const id of fibre)delete n.objectsById[id];
 for(const [id,l] of Object.entries(n.linksById))if(l.endpoints.some(e=>fibre.has(e.objectId)))delete n.linksById[id];
 const restored=createAssembly({scenario,savedState:old}),now=restored.exportState();
 for(const id of fibre)assert.ok(now.modules.network.objectsById[id]);
 const copper=a.id+"/interface/"+a.ports[0].id;
 assert.deepEqual(now.modules.network.objectsById[copper],n.objectsById[copper]);
 assert.deepEqual(createAssembly({scenario,savedState:now}).exportState(),now);
 const invalid=structuredClone(old);delete invalid.modules.network.objectsById[copper];
 assert.throws(()=>createAssembly({scenario,savedState:invalid}));
});

test("Convergence : APIPA par domaine cuivre/fibre et ARP après rapprochement",()=>{
 const f=fixture(),a=f.asset("A",[F]),b=f.asset("B",[C]),sw=f.asset("SW",[F,C],["ethernet-switching"]);
 const [pa,pb]=[a.ports[0],b.ports[0]];
 for(const host of [a,b])ok(f.reg.setAssetInterfaceIpv4(host.id,host.ports[0].id,{
  mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[],
 }));
 f.wire(pa,sw.ports[0]);const cable=f.wire(pb,sw.ports[1]);
 ok(f.reg.disconnectCableEnd(cable.id,1));
 const scenario=f.scenario(),h=createAssembly({scenario});
 const cmd=(id,type,targetId,params)=>{
  const response=h.dispatch({commandVersion:1,id,type,targetId,params});
  assert.equal(response.status,"applied",JSON.stringify(response));return response.result;
 };
 const request=(id,host,port)=>cmd(id,"network.dhcp.request",host.id,{portId:port.id}).configuration;
 const aIp=request("apipa-a",a,pa),bIp=request("apipa-b",b,pb);
 assert.equal(aIp.prefix,16);assert.equal(bIp.prefix,16);
 cmd("conflict-b","network.ipv4.set",b.id,{portId:pb.id,configuration:{...bIp,mode:"static",address:aIp.address}});
 assert.equal(h.query({type:"network.ipv4Conflicts"}).conflicts.length,0);
 cmd("join","cable.attach",cable.id,{end:1,portId:sw.ports[1].id});
 assert.equal(h.query({type:"network.ipv4Conflicts"}).conflicts.length,1);
 const ping=address=>h.query({type:"network.pingAddress",sourceId:a.id,sourcePortId:pa.id,address});
 assert.equal(ping(aIp.address).conflict,true);
 cmd("dhcp-b","network.ipv4.set",b.id,{portId:pb.id,configuration:{mode:"dhcp",status:"connected",address:null,prefix:null,gateway:null,dns:[]}});
 const next=request("resolve-b",b,pb);
 assert.notEqual(next.address,aIp.address);assert.equal(h.query({type:"network.ipv4Conflicts"}).conflicts.length,0);
 assert.equal(ping(next.address).success,true);
 cmd("arp","network.arpLearn",a.id,{portId:pa.id,peerId:b.id,peerPortId:pb.id});
 const saved=h.exportState(),restored=createAssembly({scenario,savedState:saved});
 assert.deepEqual(restored.exportState(),saved);
 assert.deepEqual(restored.query({type:"network.arpTable",sourceId:a.id,sourcePortId:pa.id}).entries,[
  {address:next.address,mac:f.reg.getAssetInterfaceMac(b.id,pb.id).toLowerCase(),type:"dynamique"},
 ]);
});

test("Convergence : bail fibre et prochain saut LC vers une destination cuivre",()=>{
 const f=fixture(),a=f.asset("A",[F]),b=f.asset("B",[C]),r=f.asset("R",[C,F,C],["ipv4-router","dhcp-server"]);
 const [pa,pb]=[a.ports[0],b.ports[0]];
 for(const [i,address] of [[1,"192.168.10.1"],[2,"192.168.20.1"]])ok(configureRouterPort(f.reg,r.id,r.ports[i].id,{role:"lan",mode:"static",address,prefix:24}));
 const pool={id:"lan",portId:r.ports[1].id,start:"192.168.10.100",end:"192.168.10.110",prefix:24,gateway:"192.168.10.1",dns:["192.0.2.53"],leaseSeconds:3600};
 ok(configureRouterDhcp(f.reg,r.id,{enabled:true,pools:[pool]}));
 ok(f.reg.setAssetInterfaceIpv4(a.id,pa.id,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
 ok(f.reg.setAssetInterfaceIpv4(b.id,pb.id,{mode:"static",status:"connected",address:"192.168.20.25",prefix:24,gateway:"192.168.20.1",dns:[]}));
 const cable=f.wire(pa,r.ports[1]);f.wire(pb,r.ports[2]);
 const scenario=f.scenario();let h=createAssembly({scenario});
 const cmd=(id,type,targetId,params)=>{
  const response=h.dispatch({commandVersion:1,id,type,targetId,params});
  assert.equal(response.status,"applied",JSON.stringify(response));return response.result;
 };
 const first=cmd("lease","network.dhcp.request",a.id,{portId:pa.id});
 assert.equal(first.configuration.address,pool.start);assert.equal(first.dhcpStatus,"lease");
 const ping=()=>h.query({type:"network.pingAddress",sourceId:a.id,sourcePortId:pa.id,address:"192.168.20.25"});
 assert.equal(ping().success,true);
 cmd("arp","network.arpLearn",a.id,{portId:pa.id,peerId:b.id,peerPortId:pb.id});
 const arp=()=>h.query({type:"network.arpTable",sourceId:a.id,sourcePortId:pa.id}).entries;
 const gatewayMac=f.reg.getAssetInterfaceMac(r.id,r.ports[1].id).toLowerCase();
 assert.deepEqual(arp(),[{address:pool.gateway,mac:gatewayMac,type:"dynamique"}]);
 assert.notEqual(gatewayMac,f.reg.getAssetInterfaceMac(b.id,pb.id).toLowerCase());
 cmd("cut","cable.detach",cable.id,{end:1});assert.equal(ping().success,false);
 const retained=cmd("retain","network.dhcp.request",a.id,{portId:pa.id});
 assert.equal(retained.dhcpStatus,"lease-retained");assert.deepEqual(retained.lease,first.lease);
 const saved=h.exportState();
 h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);
 assert.equal(saved.modules.network.objectsById[interfaceObjectId(a.id,pa.id)].config.macAddress,f.reg.getAssetInterfaceMac(a.id,pa.id));
 cmd("attach","cable.attach",cable.id,{end:1,portId:r.ports[1].id});assert.equal(ping().success,true);
 assert.deepEqual(arp(),[{address:pool.gateway,mac:gatewayMac,type:"dynamique"}]);
});

test("Convergence : un client LC obtient un bail LAN via un switch mixte",()=>{
 const f=fixture(),client=f.asset("Client",[F]),sw=f.asset("SW",[F,C],["ethernet-switching"]);
 const created=f.reg.createBoxComposite("Box");ok(created);
 const box=f.reg.getAsset(created.asset.id);
 const lan=box.ports.find(p=>p.id===created.config.ports.lanPortIds[0]);
 f.wire(client.ports[0],sw.ports[0]);f.wire(sw.ports[1],lan);
 const result=requestAssetInterfaceDhcp({registry:f.reg,assetId:client.id,portId:client.ports[0].id});
 ok(result);assert.equal(result.code,"lease");assert.equal(result.address,created.config.lan.pools[0].start);
});

test("Convergence : DHCP de gestion sur un port montant LC",()=>{
 const f=fixture(),ap=f.asset("AP",[F,"wifi"],["wifi-ap"]),r=f.asset("R",[C,F],["ipv4-router","dhcp-server"]);
 ok(configureRouterPort(f.reg,r.id,r.ports[1].id,{role:"lan",mode:"static",address:"192.168.10.1",prefix:24}));
 const pool={id:"lan",portId:r.ports[1].id,start:"192.168.10.100",end:"192.168.10.110",prefix:24,gateway:"192.168.10.1",dns:[],leaseSeconds:3600};
 ok(configureRouterDhcp(f.reg,r.id,{enabled:true,pools:[pool]}));
 ok(f.reg.setAssetManagementConfig(ap.id,{assetId:ap.id,mode:"dhcp",address:null,prefix:null,gateway:null,dns:[],lease:null}));
 f.wire(ap.ports[0],r.ports[1]);
 const result=requestWifiManagementDhcp({registry:f.reg,apId:ap.id});
 ok(result);assert.equal(result.code,"lease");assert.equal(result.address,pool.start);
});

test("ARP : routeur LC, LAN de box et gestion utilisent les MAC canoniques",()=>{
 const f=fixture(),client=f.asset("Client",[F,C]),r=f.asset("R",[C,F],["ipv4-router"]);
 const sw=f.asset("SW",[C,C],["ethernet-switching","vlan"]);
 const boxResult=f.reg.createBoxComposite("Box");ok(boxResult);
 const box=f.reg.getAsset(boxResult.asset.id),boxLan=boxResult.config.components.router.lanPortId;
 ok(configureRouterPort(f.reg,r.id,r.ports[1].id,{role:"lan",mode:"static",address:"192.168.10.1",prefix:24}));
 f.ip(client,0,10);
 ok(f.reg.setAssetInterfaceIpv4(client.id,client.ports[1].id,{mode:"static",status:"connected",address:"192.168.1.10",prefix:24,gateway:null,dns:[]}));
 ok(f.reg.setAssetManagementConfig(sw.id,{assetId:sw.id,mode:"static",address:"192.168.1.2",prefix:24,gateway:null,dns:[],lease:null}));
 f.wire(client.ports[0],r.ports[1]);f.wire(client.ports[1],sw.ports[0]);
 f.wire(sw.ports[1],box.ports.find(p=>p.id===boxResult.config.ports.lanPortIds[0]));
 const scenario=f.scenario(),h=createAssembly({scenario});
 const learn=(id,source,sourcePort,peer,peerPort)=>{
  const response=h.dispatch({commandVersion:1,id,type:"network.arpLearn",targetId:source.id,
   params:{portId:sourcePort,peerId:peer.id,peerPortId:peerPort}});
  assert.equal(response.status,"applied",JSON.stringify(response));
 };
 const entry=(peer,portId,address)=>({address,mac:f.reg.getAssetInterfaceMac(peer.id,portId).toLowerCase(),type:"dynamique"});
 const table=(asset,portId)=>h.query({type:"network.arpTable",sourceId:asset.id,sourcePortId:portId}).entries;
 learn("router",client,client.ports[0].id,r,r.ports[1].id);
 learn("box",client,client.ports[1].id,box,boxLan);
 learn("mgmt-to-client",sw,"management",client,client.ports[1].id);
 learn("client-to-mgmt",client,client.ports[1].id,sw,"management");
 assert.deepEqual(table(client,client.ports[0].id),[entry(r,r.ports[1].id,"192.168.10.1")]);
 assert.deepEqual(table(client,client.ports[1].id),[entry(box,boxLan,boxResult.config.lan.address),entry(sw,"management","192.168.1.2")]);
 assert.deepEqual(table(sw,"management"),[entry(client,client.ports[1].id,"192.168.1.10")]);
 const saved=h.exportState();assert.deepEqual(createAssembly({scenario,savedState:saved}).exportState(),saved);
});

test("Impression Wi-Fi : borne avec uplink LC, VLAN, coupure et reprise",()=>{
 const f=fixture(),client=f.asset("Client",["wifi"]),ap=f.asset("AP",[F,"wifi"],["wifi-ap"]);
 const sw=f.asset("SW",[F,C],["ethernet-switching","vlan"]);
 const printer=f.reg.createAsset(installMonochromePrinterProfile(f.reg).profile.id,{name:"IMP"}).asset;
 const radio=client.ports[0],slot=sw.ports[0];
 f.ip(client,0,10);f.ip(printer,0,20);
 ok(configureWifiAp(f.reg,ap.id,{enabled:true,ssids:[{id:"pro",name:"PRO",enabled:true,security:"open",password:"",clientIsolation:false,vlanNumber:10,bands:["5"]}]}));
 ok(f.reg.setAssetClientWifi(client.id,radio.id,{ssid:"PRO",security:"open",password:""}));
 ok(addSwitchVlan(f.reg,sw.id,10,"V10"));ok(setSwitchTrunkPort(f.reg,sw.id,slot.id,[10]));
 ok(setSwitchAccessPort(f.reg,sw.id,sw.ports[1].id,10));
 const uplink=f.wire(ap.ports[0],slot);
 f.wire(printer.ports[0],sw.ports[1]);
 const scenario=f.scenario(),h=createAssembly({scenario});
 const cmd=(id,type,targetId,params)=>{
  const response=h.dispatch({commandVersion:1,id,type,targetId,params});
  assert.equal(response.status,"applied",JSON.stringify(response));return response.result;
 };
 cmd("associate","network.wifi.connect",client.id,{portId:radio.id,apId:ap.id,ssidId:"pro"});
 const print=id=>cmd(id,"print.submit",printer.id,{sourceAssetId:client.id,sourcePortId:radio.id,targetPortId:printer.ports[0].id,document:"rapport.pdf",pages:1});
 ok(print("first"));
 const jobs=()=>h.query({type:"print.jobs",targetId:printer.id}).jobs;
 const initial=jobs();
 cmd("cut","cable.detach",uplink.id,{end:1});
 assert.equal(h.query({type:"network.wifi.association",targetId:client.id,portId:radio.id}).success,true);
 assert.equal(print("offline").success,false);assert.deepEqual(jobs(),initial);
 cmd("restore","cable.attach",uplink.id,{end:1,portId:slot.id});
 ok(print("again"));assert.equal(jobs().length,2);
});

test("Brassage passif cuivre de bout en bout vers un terminal LC via commutation active",()=>{
 const f=fixture(),a=f.asset("A",[C]),b=f.asset("B",[F]),sw=f.asset("SW",[C,F],["ethernet-switching"]);
 const outlet=f.reg.createWallOutlet({name:"Prise cuivre",location:"Atelier"});ok(outlet);
 const {front,back}=outlet.outlet.ports[0];
 f.ip(a,0,10);f.ip(b,0,20);
 f.wire(a.ports[0],{...front,type:C});
 const patch=f.wire({...back,type:C},sw.ports[0]);
 f.wire(sw.ports[1],b.ports[0]);
 const h=createAssembly({scenario:f.scenario()});
 assert.equal(f.ping(h,a,b).success,true);
 assert.equal(h.dispatch({commandVersion:1,id:"cut-patch",type:"cable.detach",targetId:patch.id,params:{end:1}}).status,"applied");
 assert.equal(f.ping(h,a,b).success,false);
 assert.equal(h.dispatch({commandVersion:1,id:"restore-patch",type:"cable.attach",targetId:patch.id,params:{end:1,portId:sw.ports[0].id}}).status,"applied");
 assert.equal(f.ping(h,a,b).success,true);
});
