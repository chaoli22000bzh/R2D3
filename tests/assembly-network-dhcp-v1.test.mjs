import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createRouter,configureRouterPort} from "../src/router-interfaces-v1.js";
import {setInterfaceIpHelper} from "../src/ip-helper-v1.js";
import {configureRouterDhcp} from "../src/router-dhcp-service-v1.js";
import {createAssembly} from "../src/assembly-v1.js";
import {createEngine} from "../src/r2d3-core.js";
import {requestDirectDhcpCandidate,observeDirectDhcp} from "../src/assembly-network-dhcp-v1.js";
import {projectAssemblyNetwork,interfaceObjectId} from "../src/assembly-network-projection-v1.js";
import {addSwitchVlan,setSwitchAccessPort} from "../src/vlan-v1.js";
import {setSwitchVlanInterface} from "../src/inter-vlan-routing-v1.js";
import {configureSwitchDhcp} from "../src/switch-dhcp-service-v1.js";
import {setSwitchTrunkPort} from "../src/vlan-v1.js";
import {setVlanIpHelper} from "../src/ip-helper-v1.js";
import {setSwitchInterVlanRouting} from "../src/inter-vlan-routing-v1.js";
const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
function fixture(){
 const reg=createAssetRegistry(),rt=createRouter(reg,{name:"Routeur DHCP",ports:4}).asset;
 const p=reg.createProfile("PC").profile;
 ok(reg.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:2}));
 ok(reg.addPortGroup(p.id,{type:"wifi",prefix:"WIFI",start:1,count:1}));
 const pc=reg.createAsset(p.id,{name:"PC01"}).asset;
 const [lan,lan2,wifi]=pc.ports;
 for(const x of pc.ports)ok(reg.setAssetInterfaceIpv4(pc.id,x.id,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
 ok(configureRouterPort(reg,rt.id,rt.ports[1].id,{role:"lan",mode:"static",address:"192.168.10.1",prefix:24}));
 const pool={id:"lan",portId:rt.ports[1].id,start:"192.168.10.100",end:"192.168.10.110",prefix:24,gateway:"192.168.10.1",dns:[],leaseSeconds:3600};
 ok(configureRouterDhcp(reg,rt.id,{enabled:true,pools:[pool]}));
 const cable=reg.createCable().cable;
 ok(reg.connectCableEnd(cable.id,0,lan.id));ok(reg.connectCableEnd(cable.id,1,rt.ports[1].id));
 return {reg,rt,pc,lan,lan2,wifi,cable,pool};
}
test("A2.3.1 : observer le serveur sur le port réellement raccordé",()=>{
 const f=fixture(),q=observeDirectDhcp(f.reg,f.pc.id,f.lan.id);
 assert.deepEqual(q,{status:"ok",kind:"direct_router",serverId:interfaceObjectId(f.rt.id,f.rt.ports[1].id),poolId:"lan",enabled:true});
 assert.equal(observeDirectDhcp(f.reg,f.pc.id,f.lan2.id).kind,"no_direct_peer");
 assert.equal(observeDirectDhcp(f.reg,f.pc.id,f.wifi.id).status,"unavailable");
 ok(configureRouterDhcp(f.reg,f.rt.id,{enabled:false,pools:[f.pool]}));
 assert.equal(observeDirectDhcp(f.reg,f.pc.id,f.lan.id).enabled,false);
});
test("A2.3.1 : coupure et infrastructure inconnue ne créent aucun bail",()=>{
 const f=fixture(),before=f.reg.exportState();
 observeDirectDhcp(f.reg,f.pc.id,f.lan.id);
 assert.deepEqual(f.reg.exportState(),before);
 ok(f.reg.disconnectCableEnd(f.cable.id,1));
 assert.equal(observeDirectDhcp(f.reg,f.pc.id,f.lan.id).kind,"no_direct_peer");
 ok(f.reg.connectCableEnd(f.cable.id,1,f.rt.ports[2].id));
 assert.equal(observeDirectDhcp(f.reg,f.pc.id,f.lan.id).status,"unavailable");
});

test("A2.3.1b : projection du DHCP par port sans pont entre interfaces",()=>{
 const f=fixture(),project=()=>projectAssemblyNetwork(f.reg,{scenarioId:"dhcp-direct",scenarioVersion:"1"});
 const routerPort=interfaceObjectId(f.rt.id,f.rt.ports[1].id);
 const p=project(),obj=p.scenario.objects.find(o=>o.id===routerPort);
 const {portId,...pool}=f.pool;
 assert.deepEqual(obj.config.dhcpPools,[pool]);
 assert.equal(obj.config.dhcpEnabled,true);
 assert.equal(p.scenario.objects.filter(o=>o.config.dhcpPools).length,1);
 assert.equal(p.scenario.links.length,1);
 assert.equal(p.coverage.ipReachability,false);
 ok(configureRouterDhcp(f.reg,f.rt.id,{enabled:false,pools:[f.pool]}));
 assert.equal(project().scenario.objects.find(o=>o.id===routerPort).config.dhcpEnabled,false);
});

test("A2.3.1c : candidat DHCP, conservation des baux et aucune mutation implicite",()=>{
 const f=fixture(),projection=projectAssemblyNetwork(f.reg,{scenarioId:"dhcp-direct",scenarioVersion:"1"});
 const state=createEngine(projection.scenario).exportState(),before=structuredClone(state),reg=f.reg.exportState();
 const request=(s,commandId)=>requestDirectDhcpCandidate({registry:f.reg,projection,state:s,assetId:f.pc.id,portId:f.lan.id,commandId});
 const first=request(state,"first");ok(first);
 assert.equal(first.configuration.address,"192.168.10.100");
 assert.equal(first.configuration.gateway,"192.168.10.1");
 assert.equal(first.lease.serverId,interfaceObjectId(f.rt.id,f.rt.ports[1].id));
 const again=request(first.state,"again");ok(again);
 assert.equal(again.configuration.address,first.configuration.address);
 assert.deepEqual(state,before);
 assert.deepEqual(f.reg.exportState(),reg);
 assert.equal(requestDirectDhcpCandidate({registry:f.reg,projection,state:first.state,assetId:f.pc.id,portId:f.wifi.id,commandId:"radio"}).success,false);
});

test("A2.3.1d : publication atomique, restauration et conservation après ajout d'actif",()=>{
 const f=fixture(),scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a231d",scenarioVersion:"1",registry:f.reg.exportState()};
 const h=createAssembly({scenario});
 const cmd=(i,type,targetId,params)=>h.dispatch({commandVersion:1,id:String(i),type,targetId,params});
 const acquired=cmd(1,"network.dhcp.request",f.pc.id,{portId:f.lan.id});
 assert.equal(acquired.status,"applied",JSON.stringify(acquired));
 const saved=h.exportState(),key=interfaceObjectId(f.pc.id,f.lan.id);
 const ip=saved.modules.network.objectsById[key].config.ipv4;
 assert.equal(ip.address,"192.168.10.100");
 assert.equal(h.query({type:"network.interfaces",targetId:f.pc.id}).interfaces.find(p=>p.id===f.lan.id).ipv4.address,ip.address);
 assert.deepEqual(createAssembly({scenario,savedState:saved}).exportState(),saved);
 assert.equal(cmd(2,"network.dhcp.request",f.pc.id,{portId:f.wifi.id}).status,"rejected");
 assert.deepEqual(h.exportState(),saved);
 assert.equal(cmd(3,"asset.create","registry",{profileId:f.pc.profileId,info:{name:"PC02"}}).status,"applied");
 assert.deepEqual(h.exportState().modules.network.objectsById[key].config.ipv4,ip);
 const bad=structuredClone(saved);bad.modules.network.objectsById[key].config.ipv4.address="192.168.10.101";
 assert.throws(()=>createAssembly({scenario,savedState:bad}));
});

test("A2.3.2a : APIPA du Core sur interface isolée, bail conservé après coupure",()=>{
 const f=fixture(),scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a232a",scenarioVersion:"1",registry:f.reg.exportState()};
 const h=createAssembly({scenario});
 const cmd=(i,type,targetId,params)=>h.dispatch({commandVersion:1,id:String(i),type,targetId,params});
 const req=(i,p)=>cmd(i,"network.dhcp.request",f.pc.id,{portId:p.id});
 const first=req(1,f.lan);assert.equal(first.status,"applied",JSON.stringify(first));
 const isolated=req(2,f.lan2);assert.equal(isolated.status,"applied",JSON.stringify(isolated));
 assert.equal(isolated.result.dhcpStatus,"apipa");
 assert.match(isolated.result.configuration.address,/^169\.254\./);
 assert.equal(isolated.result.configuration.prefix,16);
 assert.equal(isolated.result.configuration.gateway,null);
 assert.deepEqual(isolated.result.configuration.dns,[]);
 assert.equal(cmd(3,"cable.detach",f.cable.id,{end:1}).status,"applied");
 const retained=req(4,f.lan);assert.equal(retained.status,"applied",JSON.stringify(retained));
 assert.equal(retained.result.dhcpStatus,"lease-retained");
 assert.deepEqual(retained.result.lease,first.result.lease);
 assert.equal(retained.result.configuration.address,first.result.configuration.address);
 assert.equal(retained.result.configuration.status,"disconnected");
 const saved=h.exportState();assert.deepEqual(createAssembly({scenario,savedState:saved}).exportState(),saved);
 assert.equal(cmd(5,"cable.attach",f.cable.id,{end:1,portId:f.rt.ports[1].id}).status,"applied");
 assert.equal(req(6,f.lan).result.dhcpStatus,"lease");
});
test("A2.3.2a : serveur DHCP arrêté, APIPA sans bail fictif",()=>{
 const f=fixture();ok(configureRouterDhcp(f.reg,f.rt.id,{enabled:false,pools:[f.pool]}));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a232stop",scenarioVersion:"1",registry:f.reg.exportState()};
 const h=createAssembly({scenario});
 const res=h.dispatch({commandVersion:1,id:"1",type:"network.dhcp.request",targetId:f.pc.id,params:{portId:f.lan.id}});
 assert.equal(res.status,"applied",JSON.stringify(res));
 assert.equal(res.result.dhcpStatus,"apipa");assert.equal(res.result.lease,null);
 assert.match(res.result.configuration.address,/^169\.254\./);
 assert.deepEqual(createAssembly({scenario,savedState:h.exportState()}).exportState(),h.exportState());
});

test("A2.3.2b : horloge commune, renouvellement T1, échec T1/T2 puis expiration",()=>{
 const f=fixture(),scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a232b",scenarioVersion:"1",registry:f.reg.exportState()};
 const h=createAssembly({scenario});
 const cmd=(i,type,targetId,params)=>h.dispatch({commandVersion:1,id:String(i),type,targetId,params});
 const key=interfaceObjectId(f.pc.id,f.lan.id),read=()=>h.exportState().modules.network;
 const tick=(i,seconds)=>{const res=cmd(i,"simulation.advanceTime","simulation-clock",{seconds});assert.equal(res.status,"applied",JSON.stringify(res));};
 assert.equal(cmd(1,"network.dhcp.request",f.pc.id,{portId:f.lan.id}).status,"applied");
 tick(2,1800);
 assert.equal(read().simulationClock,1800);
 assert.equal(read().objectsById[key].config.ipv4.lease.start,1800);
 assert.equal(read().objectsById[key].config.ipv4.lease.expires,5400);
 assert.equal(read().runtime[key].dhcpLeasePhase,"renewed-t1");
 assert.equal(cmd(3,"cable.detach",f.cable.id,{end:1}).status,"applied");
 tick(4,1800);
 assert.equal(read().runtime[key].dhcpLeasePhase,"t1-failed");
 tick(5,1350);
 assert.equal(read().runtime[key].dhcpLeasePhase,"t2-failed");
 tick(6,450);
 assert.equal(read().simulationClock,5400);
 assert.equal(read().runtime[key].dhcpLeasePhase,"expired-apipa");
 assert.equal(read().objectsById[key].config.ipv4.lease,null);
 const ip=h.query({type:"network.interfaces",targetId:f.pc.id}).interfaces.find(p=>p.id===f.lan.id).ipv4;
 assert.match(ip.address,/^169\.254\./);assert.equal(ip.prefix,16);assert.equal(ip.gateway,null);assert.deepEqual(ip.dns,[]);
 const saved=h.exportState();assert.deepEqual(createAssembly({scenario,savedState:saved}).exportState(),saved);
 assert.equal(cmd(7,"simulation.advanceTime","simulation-clock",{seconds:0}).status,"rejected");
 assert.deepEqual(h.exportState(),saved);
});

test("A2.3.2c : reprise après restauration au T1, renouvellement T2 et interface statique indépendante",()=>{
 const f=fixture(),scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a232c",scenarioVersion:"1",registry:f.reg.exportState()};
 let h=createAssembly({scenario});
 const cmd=(i,type,targetId,params)=>{const res=h.dispatch({commandVersion:1,id:String(i),type,targetId,params});assert.equal(res.status,"applied",JSON.stringify(res));return res;};
 const key=interfaceObjectId(f.pc.id,f.lan.id),staticKey=interfaceObjectId(f.pc.id,f.lan2.id);
 const read=()=>h.exportState().modules.network;
 const tick=(i,seconds)=>cmd(i,"simulation.advanceTime","simulation-clock",{seconds});
 cmd(1,"network.ipv4.set",f.pc.id,{portId:f.lan2.id,configuration:{mode:"static",status:"disconnected",address:"192.168.30.10",prefix:24,gateway:null,dns:[]}});
 cmd(2,"network.dhcp.request",f.pc.id,{portId:f.lan.id});
 cmd(3,"cable.detach",f.cable.id,{end:1});
 tick(4,1800);
 assert.equal(read().runtime[key].dhcpLeasePhase,"t1-failed");
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});
 assert.deepEqual(h.exportState(),saved);
 cmd(5,"cable.attach",f.cable.id,{end:1,portId:f.rt.ports[1].id});
 tick(6,1350);
 assert.equal(read().runtime[key].dhcpLeasePhase,"renewed-t2");
 assert.equal(read().objectsById[key].config.ipv4.lease.start,3150);
 assert.equal(read().objectsById[key].config.ipv4.lease.expires,6750);
 assert.equal(read().objectsById[staticKey].config.ipv4.address,"192.168.30.10");
 assert.equal(read().objectsById[staticKey].config.ipv4.mode,"static");
 const checkpoint=h.exportState();
 assert.deepEqual(createAssembly({scenario,savedState:checkpoint}).exportState(),checkpoint);
 const bad=structuredClone(checkpoint);bad.modules.network.objectsById[key].config.ipv4.lease.expires=3150;
 assert.throws(()=>createAssembly({scenario,savedState:bad}));
});
test("A2.3.2c : horloge commune sans client DHCP et rejet atomique d'une commande répétée",()=>{
 const f=fixture(),scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a232clock",scenarioVersion:"1",registry:f.reg.exportState()};
 const h=createAssembly({scenario});
 const c={commandVersion:1,id:"clock",type:"simulation.advanceTime",targetId:"simulation-clock",params:{seconds:60}};
 const first=h.dispatch(c);assert.equal(first.status,"applied");assert.equal(first.changed,true);
 const saved=h.exportState();assert.equal(saved.modules.network.simulationClock,60);
 assert.deepEqual(createAssembly({scenario,savedState:saved}).exportState(),saved);
 assert.equal(h.dispatch(c).status,"rejected");assert.deepEqual(h.exportState(),saved);
});

test("A2.3.3c2a : un serveur autonome multicarte possède une seule autorité DHCP",()=>{
 const f=fixture(),p=f.reg.createProfile("Serveur DHCP").profile;
 ok(f.reg.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:2}));
 ok(f.reg.setProfileNetworkCapability(p.id,"dhcp-server",true));
 const srv=f.reg.createAsset(p.id,{name:"SRV-DHCP"}).asset;
 for(const [i,port] of srv.ports.entries())ok(f.reg.setAssetInterfaceIpv4(srv.id,port.id,{mode:"static",status:"disconnected",address:"192.168."+(20+i)+".2",prefix:24,gateway:null,dns:[]}));
 const {portId,...pool}=f.pool;
 ok(f.reg.setAssetDhcpServerConfig(srv.id,{assetId:srv.id,enabled:true,pools:[pool]}));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a233c2a",scenarioVersion:"1",registry:f.reg.exportState()};
 const h=createAssembly({scenario});
 const projected=h.query({type:"network.projection"}).scenario;
 const objects=projected.objects.filter(o=>o.assetId===srv.id);
 assert.equal(objects.length,3);
 const services=objects.filter(o=>o.config.dhcpPools);
 assert.equal(services.length,1);
 assert.equal(services[0].id,srv.id+"/dhcp-service");
 assert.deepEqual(services[0].config.dhcpPools,[pool]);
 assert.deepEqual(services[0].ports,[]);
 assert.equal(projected.links.some(l=>l.endpoints.some(e=>e.objectId===services[0].id)),false);
 const saved=h.exportState();assert.deepEqual(createAssembly({scenario,savedState:saved}).exportState(),saved);
});

test("A2.3.3c2b : relais direct DMZ vers serveur LAN, renouvellement et coupure",()=>{
 const f=fixture();
 ok(configureRouterDhcp(f.reg,f.rt.id,{enabled:false,pools:[]}));
 ok(configureRouterPort(f.reg,f.rt.id,f.rt.ports[1].id,{role:"dmz",mode:"static",address:"192.168.10.1",prefix:24}));
 ok(configureRouterPort(f.reg,f.rt.id,f.rt.ports[2].id,{role:"lan",mode:"static",address:"192.168.20.1",prefix:24}));
 const p=f.reg.createProfile("Serveur DHCP").profile;
 ok(f.reg.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:2}));
 ok(f.reg.setProfileNetworkCapability(p.id,"dhcp-server",true));
 const srv=f.reg.createAsset(p.id,{name:"SRV-DHCP"}).asset;
 ok(f.reg.setAssetInterfaceIpv4(srv.id,srv.ports[0].id,{mode:"static",status:"connected",address:"192.168.20.2",prefix:24,gateway:"192.168.20.1",dns:[]}));
 const {portId,...pool}=f.pool;
 ok(f.reg.setAssetDhcpServerConfig(srv.id,{assetId:srv.id,enabled:true,pools:[pool]}));
 ok(setInterfaceIpHelper(f.reg,f.rt.id,f.rt.ports[1].id,"192.168.20.2",true));
 const cable=f.reg.createCable().cable;
 ok(f.reg.connectCableEnd(cable.id,0,srv.ports[0].id));ok(f.reg.connectCableEnd(cable.id,1,f.rt.ports[2].id));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a233relay",scenarioVersion:"1",registry:f.reg.exportState()};
 let h=createAssembly({scenario});
 const cmd=(i,type,targetId,params)=>{const res=h.dispatch({commandVersion:1,id:String(i),type,targetId,params});assert.equal(res.status,"applied",JSON.stringify(res));return res;};
 const first=cmd(1,"network.dhcp.request",f.pc.id,{portId:f.lan.id});
 assert.equal(first.result.configuration.address,"192.168.10.100");
 assert.equal(first.result.lease.serverId,srv.id+"/dhcp-service");
 const key=interfaceObjectId(f.pc.id,f.lan.id),read=()=>h.exportState().modules.network;
 assert.equal(Object.keys(read().linksById).length,2);
 cmd(2,"simulation.advanceTime","simulation-clock",{seconds:1800});
 assert.equal(read().runtime[key].dhcpLeasePhase,"renewed-t1");
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});
 cmd(3,"cable.detach",cable.id,{end:1});
 cmd(4,"simulation.advanceTime","simulation-clock",{seconds:1800});
 assert.equal(read().runtime[key].dhcpLeasePhase,"t1-failed");
 cmd(5,"cable.attach",cable.id,{end:1,portId:f.rt.ports[2].id});
 cmd(6,"simulation.advanceTime","simulation-clock",{seconds:1350});
 assert.equal(read().runtime[key].dhcpLeasePhase,"renewed-t2");
});

test("A2.3.3d : absence de réponse prouvée, APIPA et bail conservé",()=>{
 const f=fixture();
 ok(configureRouterDhcp(f.reg,f.rt.id,{enabled:false,pools:[]}));
 ok(configureRouterPort(f.reg,f.rt.id,f.rt.ports[1].id,{role:"dmz",mode:"static",address:"192.168.10.1",prefix:24}));
 ok(configureRouterPort(f.reg,f.rt.id,f.rt.ports[2].id,{role:"lan",mode:"static",address:"192.168.20.1",prefix:24}));
 const p=f.reg.createProfile("Serveur DHCP").profile;
 ok(f.reg.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:2}));
 ok(f.reg.setProfileNetworkCapability(p.id,"dhcp-server",true));
 const srv=f.reg.createAsset(p.id,{name:"SRV-DHCP"}).asset;
 ok(f.reg.setAssetInterfaceIpv4(srv.id,srv.ports[0].id,{mode:"static",status:"connected",address:"192.168.20.2",prefix:24,gateway:"192.168.20.1",dns:[]}));
 const {portId,...pool}=f.pool;
 ok(f.reg.setAssetDhcpServerConfig(srv.id,{assetId:srv.id,enabled:true,pools:[pool]}));
 ok(setInterfaceIpHelper(f.reg,f.rt.id,f.rt.ports[1].id,"192.168.20.2",true));
 const cable=f.reg.createCable().cable;
 ok(f.reg.connectCableEnd(cable.id,0,srv.ports[0].id));ok(f.reg.connectCableEnd(cable.id,1,f.rt.ports[2].id));

 const scenario=()=>({format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a233failure",scenarioVersion:"1",registry:f.reg.exportState()});
 const req=h=>h.dispatch({commandVersion:1,id:"request",type:"network.dhcp.request",targetId:f.pc.id,params:{portId:f.lan.id}});
 const checkApipa=()=>{const r=req(createAssembly({scenario:scenario()}));assert.equal(r.status,"applied",JSON.stringify(r));assert.equal(r.result.dhcpStatus,"apipa");assert.equal(r.result.lease,null);};
 ok(f.reg.setAssetDhcpServerConfig(srv.id,{assetId:srv.id,enabled:false,pools:[pool]}));checkApipa();
 ok(f.reg.setAssetDhcpServerConfig(srv.id,{assetId:srv.id,enabled:true,pools:[{...pool,start:"192.168.30.100",end:"192.168.30.110",gateway:"192.168.30.1"}]}));checkApipa();
 ok(f.reg.setAssetDhcpServerConfig(srv.id,{assetId:srv.id,enabled:true,pools:[pool]}));
 ok(setInterfaceIpHelper(f.reg,f.rt.id,f.rt.ports[1].id,"192.168.20.2",false));checkApipa();
 ok(setInterfaceIpHelper(f.reg,f.rt.id,f.rt.ports[1].id,"192.168.20.2",true));
 const h=createAssembly({scenario:scenario()}),first=req(h);assert.equal(first.status,"applied",JSON.stringify(first));
 assert.equal(h.dispatch({commandVersion:1,id:"stop",type:"asset.update",targetId:srv.id,params:{info:{status:"Hors service"}}}).status,"applied");
 const again=h.dispatch({commandVersion:1,id:"retry",type:"network.dhcp.request",targetId:f.pc.id,params:{portId:f.lan.id}});
 assert.equal(again.status,"applied",JSON.stringify(again));assert.equal(again.result.dhcpStatus,"lease-retained");assert.deepEqual(again.result.lease,first.result.lease);
});

test("A2.3.5a : suppression du serveur, restauration du bail puis expiration",()=>{
 const f=fixture(),scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a235a",scenarioVersion:"1",registry:f.reg.exportState()};
 let h=createAssembly({scenario});
 const cmd=(i,type,targetId,params)=>{const res=h.dispatch({commandVersion:1,id:String(i),type,targetId,params});assert.equal(res.status,"applied",JSON.stringify(res));return res;};
 const key=interfaceObjectId(f.pc.id,f.lan.id),read=()=>h.exportState().modules.network;
 cmd(1,"network.dhcp.request",f.pc.id,{portId:f.lan.id});
 const original=structuredClone(read().objectsById[key].config);
 cmd(2,"cable.detach",f.cable.id,{end:1});
 cmd(3,"asset.remove",f.rt.id,{});
 assert.deepEqual(read().objectsById[key].config,original);
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});
 assert.deepEqual(h.exportState(),saved);
 cmd(4,"simulation.advanceTime","simulation-clock",{seconds:1800});
 assert.equal(read().runtime[key].dhcpLeasePhase,"t1-failed");
 assert.deepEqual(read().objectsById[key].config,original);
 cmd(5,"simulation.advanceTime","simulation-clock",{seconds:1350});
 assert.equal(read().runtime[key].dhcpLeasePhase,"t2-failed");
 assert.deepEqual(read().objectsById[key].config,original);
 cmd(6,"simulation.advanceTime","simulation-clock",{seconds:450});
 assert.equal(read().objectsById[key].config.ipv4.lease,null);
 assert.match(read().objectsById[key].config.ipv4.address,/^169\.254\./);
});

test("A2.3.5a : modification puis suppression de plage, bail client inchangé",()=>{
 const f=fixture(),scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a235pool",scenarioVersion:"1",registry:f.reg.exportState()};
 let h=createAssembly({scenario});
 const cmd=(i,type,targetId,params)=>{const res=h.dispatch({commandVersion:1,id:String(i),type,targetId,params});assert.equal(res.status,"applied",JSON.stringify(res));return res;};
 const key=interfaceObjectId(f.pc.id,f.lan.id),read=()=>h.exportState().modules.network;
 cmd(1,"network.dhcp.request",f.pc.id,{portId:f.lan.id});
 const initial=structuredClone(read().objectsById[key].config);
 const config={assetId:f.rt.id,enabled:true,pools:[{...f.pool,start:"192.168.10.105",leaseSeconds:7200}]};
 cmd(2,"network.dhcp.configure",f.rt.id,{configuration:config});
 assert.deepEqual(read().objectsById[key].config,initial);
 cmd(3,"simulation.advanceTime","simulation-clock",{seconds:1800});
 assert.equal(read().runtime[key].dhcpLeasePhase,"t1-failed");
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});
 assert.deepEqual(h.exportState(),saved);
 cmd(4,"network.dhcp.configure",f.rt.id,{configuration:{assetId:f.rt.id,enabled:false,pools:[]}});
 assert.deepEqual(read().objectsById[key].config,initial);
 assert.equal(cmd(5,"network.dhcp.request",f.pc.id,{portId:f.lan.id}).result.dhcpStatus,"lease-retained");
 assert.deepEqual(read().objectsById[key].config,initial);
 cmd(6,"simulation.advanceTime","simulation-clock",{seconds:1800});
 assert.equal(read().objectsById[key].config.ipv4.lease,null);
 assert.match(read().objectsById[key].config.ipv4.address,/^169\.254\./);
 // DHCP-02 : le contrat autorise désormais un serveur actif sans étendue.
 cmd(7,"network.dhcp.configure",f.rt.id,{configuration:{assetId:f.rt.id,enabled:true,pools:[]}});
 assert.equal(h.query({type:"asset.get",targetId:f.rt.id}).asset.dhcpServerConfig.enabled,true);
 assert.equal(cmd(8,"network.dhcp.request",f.pc.id,{portId:f.lan.id}).result.dhcpStatus,"apipa");
 cmd(9,"network.dhcp.configure",f.rt.id,{configuration:{assetId:f.rt.id,enabled:true,pools:[f.pool]}});
 assert.equal(cmd(10,"network.dhcp.request",f.pc.id,{portId:f.lan.id}).result.dhcpStatus,"lease");
 const restored=h.exportState();assert.deepEqual(createAssembly({scenario,savedState:restored}).exportState(),restored);
});

test("A2.3.5b : restauration V1 et refus de projection V2 incomplète avec routeur DHCP",()=>{
 const f=fixture(),scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a235migration",scenarioVersion:"1",registry:f.reg.exportState()};
 const a=createAssembly({scenario});
 const cmd={commandVersion:1,id:"rename",type:"asset.update",targetId:f.pc.id,params:{info:{name:"PC-migre"}}};
 assert.equal(a.dispatch(cmd).status,"applied");
 const expected=a.exportState(),old=structuredClone(expected);
 const routerKey=interfaceObjectId(f.rt.id,f.rt.ports[1].id);
 delete old.modules.network.objectsById[routerKey].config.dhcpPools;
 delete old.modules.network.objectsById[routerKey].config.dhcpEnabled;
 for(const o of Object.values(old.modules.network.objectsById))delete o.config.macAddress;
 assert.throws(()=>createAssembly({scenario,savedState:old}));
 assert.deepEqual(createAssembly({scenario,savedState:expected}).exportState(),expected);
 const v1=structuredClone(old);v1.schemaVersion=1;delete v1.modules.network;
 const migrated=createAssembly({scenario,savedState:v1});
 assert.deepEqual(migrated.getSnapshot(),a.getSnapshot());
 assert.deepEqual(migrated.exportState().modules.network.objectsById,expected.modules.network.objectsById);
 assert.equal(migrated.dispatch(cmd).code,"duplicate_command");
 for(const mutate of [
  s=>s.modules.network.simulationClock=1,
  s=>s.modules.network.objectsById[routerKey].name="Altéré",
  s=>delete s.modules.network.objectsById[interfaceObjectId(f.pc.id,f.lan.id)],
  s=>s.modules.network.scenario.scenarioVersion="incompatible",
  s=>s.modules.network.revision=-1
 ]){
  const bad=structuredClone(old);mutate(bad);
  assert.throws(()=>createAssembly({scenario,savedState:bad}));
 }
 assert.deepEqual(a.exportState(),expected);
});

test("A2.3.5c : DHCP et DNS simultanés, horloge commune et reprise sans perte",()=>{
 const f=fixture(),p=f.reg.createProfile("Serveur DNS").profile;
 ok(f.reg.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 ok(f.reg.setProfileNetworkCapability(p.id,"dns-server",true));
 const dns=f.reg.createAsset(p.id,{name:"DNS"}).asset;
 const zones=[{domain:"atelier.test",records:[{name:"host.atelier.test",type:"A",value:"192.168.20.10",ttl:120}]}];
 ok(f.reg.setAssetDnsServerConfig(dns.id,{assetId:dns.id,enabled:true,zones}));
 const config=(address,servers=[])=>({mode:"static",status:"connected",address,prefix:24,gateway:null,dns:servers});
 ok(f.reg.setAssetInterfaceIpv4(dns.id,dns.ports[0].id,config("192.168.20.2")));
 ok(f.reg.setAssetInterfaceIpv4(f.pc.id,f.lan2.id,config("192.168.20.3",["192.168.20.2"])));
 const cable=f.reg.createCable().cable;
 ok(f.reg.connectCableEnd(cable.id,0,dns.ports[0].id));ok(f.reg.connectCableEnd(cable.id,1,f.lan2.id));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a235cross",scenarioVersion:"1",registry:f.reg.exportState()};
 let h=createAssembly({scenario});
 const cmd=(i,type,targetId,params)=>{const res=h.dispatch({commandVersion:1,id:String(i),type,targetId,params});assert.equal(res.status,"applied",JSON.stringify(res));return res.result;};
 const key=interfaceObjectId(f.pc.id,f.lan.id),read=()=>h.exportState().modules.network;
 const resolve=i=>cmd(i,"network.dns.clientResolve",f.pc.id,{portId:f.lan2.id,name:"host.atelier.test"}).dnsResult;
 const cache=()=>h.query({type:"network.dns.cache",targetId:f.pc.id,portId:f.lan2.id}).entries;
 cmd(1,"network.dhcp.request",f.pc.id,{portId:f.lan.id});
 const lease=structuredClone(read().objectsById[key].config);
 assert.equal(resolve(2).address,"192.168.20.10");
 cmd(3,"simulation.advanceTime","simulation-clock",{seconds:60});
 cmd(4,"asset.create","registry",{profileId:f.pc.profileId,info:{name:"PC02"}});
 cmd(5,"cable.detach",cable.id,{end:0});
 cmd(6,"cable.detach",f.cable.id,{end:1});
 assert.deepEqual(read().objectsById[key].config,lease);
 assert.equal(resolve(7).fromCache,true);
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});
 assert.deepEqual(h.exportState(),saved);
 assert.equal(read().simulationClock,60);
 cmd(8,"simulation.advanceTime","simulation-clock",{seconds:59});
 assert.equal(cache().length,1);assert.deepEqual(read().objectsById[key].config,lease);
 cmd(9,"simulation.advanceTime","simulation-clock",{seconds:1});
 assert.equal(cache().length,0);assert.equal(resolve(10).status,"unavailable");
 assert.deepEqual(read().objectsById[key].config,lease);
 cmd(11,"simulation.advanceTime","simulation-clock",{seconds:1680});
 assert.equal(read().runtime[key].dhcpLeasePhase,"t1-failed");
 const saved2=h.exportState();h=createAssembly({scenario,savedState:saved2});
 assert.deepEqual(h.exportState(),saved2);
 cmd(12,"cable.attach",f.cable.id,{end:1,portId:f.rt.ports[1].id});
 cmd(13,"simulation.advanceTime","simulation-clock",{seconds:1350});
 assert.equal(read().runtime[key].dhcpLeasePhase,"renewed-t2");
 assert.equal(read().objectsById[key].config.ipv4.lease.start,3150);
 cmd(14,"cable.attach",cable.id,{end:0,portId:dns.ports[0].id});
 assert.equal(resolve(15).fromCache,false);
 const last=h.exportState();assert.deepEqual(createAssembly({scenario,savedState:last}).exportState(),last);
});

test("A2.3.7 : DHCP autonome direct, autorité commune, renouvellement, arrêt et restauration",()=>{
 const f=fixture(),p=f.reg.createProfile("Serveur autonome").profile;
 ok(f.reg.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:2}));
 ok(f.reg.setProfileNetworkCapability(p.id,"dhcp-server",true));
 const srv=f.reg.createAsset(p.id,{name:"SRV-AUTONOME"}).asset;
 const {portId,...pool}=f.pool;
 const conf={assetId:srv.id,enabled:true,pools:[pool]};
 for(const [i,port] of srv.ports.entries())ok(f.reg.setAssetInterfaceIpv4(srv.id,port.id,{mode:"static",status:"connected",address:"192.168.10."+(2+i),prefix:24,gateway:null,dns:[]}));
 ok(f.reg.setAssetDhcpServerConfig(srv.id,conf));
 ok(f.reg.disconnectCableEnd(f.cable.id,1));ok(f.reg.connectCableEnd(f.cable.id,1,srv.ports[0].id));
 const second=f.reg.createCable().cable;ok(f.reg.connectCableEnd(second.id,0,f.lan2.id));ok(f.reg.connectCableEnd(second.id,1,srv.ports[1].id));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a237direct",scenarioVersion:"1",registry:f.reg.exportState()};
 let a=createAssembly({scenario});
 const cmd=(i,type,targetId,params)=>{const res=a.dispatch({commandVersion:1,id:String(i),type,targetId,params});assert.equal(res.status,"applied",JSON.stringify(res));return res;};
 const req=(i,port)=>cmd(i,"network.dhcp.request",f.pc.id,{portId:port.id}).result;
 const one=req(1,f.lan),two=req(2,f.lan2);
 assert.equal(one.configuration.address,"192.168.10.100");assert.equal(two.configuration.address,"192.168.10.101");
 assert.equal(one.lease.serverId,srv.id+"/dhcp-service");assert.equal(two.lease.serverId,one.lease.serverId);
 const key=interfaceObjectId(f.pc.id,f.lan.id),read=()=>a.exportState().modules.network;
 cmd(3,"simulation.advanceTime","simulation-clock",{seconds:1800});
 assert.equal(read().runtime[key].dhcpLeasePhase,"renewed-t1");
 const saved=a.exportState();a=createAssembly({scenario,savedState:saved});assert.deepEqual(a.exportState(),saved);
 cmd(4,"network.dhcp.configure",srv.id,{configuration:{...conf,enabled:false}});
 assert.equal(req(5,f.lan).dhcpStatus,"lease-retained");
 cmd(6,"simulation.advanceTime","simulation-clock",{seconds:3600});
 assert.equal(read().runtime[key].dhcpLeasePhase,"expired-apipa");
 assert.match(req(7,f.lan).configuration.address,/^169\.254\./);
 cmd(8,"network.dhcp.configure",srv.id,{configuration:conf});
 assert.equal(req(9,f.lan).configuration.address,"192.168.10.100");
});

test("A2.3.7b : MAC stable par interface, réservation, exclusion et restauration V2",()=>{
 const f=fixture(),mac=f.reg.getAssetInterfaceMac(f.pc.id,f.lan.id),other=f.reg.getAssetInterfaceMac(f.pc.id,f.lan2.id);
 assert.notEqual(mac,other);assert.match(mac,/^02-00-03-(?:[0-9A-F]{2}-){2}[0-9A-F]{2}$/);
 const pool={...f.pool,exclusions:["192.168.10.100"],reservations:[{mac,address:"192.168.10.105"}]};
 ok(configureRouterDhcp(f.reg,f.rt.id,{enabled:true,pools:[pool]}));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a237mac",scenarioVersion:"1",registry:f.reg.exportState()};
 let h=createAssembly({scenario});
 const cmd=(i,type,targetId,params)=>{const res=h.dispatch({commandVersion:1,id:String(i),type,targetId,params});assert.equal(res.status,"applied",JSON.stringify(res));return res;};
 const key=interfaceObjectId(f.pc.id,f.lan.id),read=()=>h.exportState().modules.network;
 assert.equal(read().objectsById[key].config.macAddress,mac);
 assert.equal(cmd(1,"network.dhcp.request",f.pc.id,{portId:f.lan.id}).result.configuration.address,"192.168.10.105");
 cmd(2,"simulation.advanceTime","simulation-clock",{seconds:1800});
 assert.equal(read().runtime[key].dhcpLeasePhase,"renewed-t1");
 const saved=h.exportState(),old=structuredClone(saved);
 for(const o of Object.values(old.modules.network.objectsById))delete o.config.macAddress;
 assert.throws(()=>createAssembly({scenario,savedState:old}));
 h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);
 const bad=structuredClone(saved);bad.modules.network.objectsById[key].config.macAddress=other;
 assert.throws(()=>createAssembly({scenario,savedState:bad}));
 cmd(3,"cable.detach",f.cable.id,{end:0});
 cmd(4,"cable.attach",f.cable.id,{end:0,portId:f.lan2.id});
 assert.equal(cmd(5,"network.dhcp.request",f.pc.id,{portId:f.lan2.id}).result.configuration.address,"192.168.10.101");
});

test("A2.3.7c : serveur autonome, changement de préfixe et projection du bail renouvelé",()=>{
 const f=fixture(),p=f.reg.createProfile("Serveur autonome").profile;
 ok(f.reg.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 ok(f.reg.setProfileNetworkCapability(p.id,"dhcp-server",true));
 const srv=f.reg.createAsset(p.id,{name:"SRV-AUTONOME"}).asset,port=srv.ports[0];
 const {portId,...pool}=f.pool;
 const conf={assetId:srv.id,enabled:true,pools:[pool]};
 const ip=prefix=>({mode:"static",status:"connected",address:"192.168.10.2",prefix,gateway:null,dns:[]});
 ok(f.reg.setAssetInterfaceIpv4(srv.id,port.id,ip(24)));
 ok(f.reg.setAssetDhcpServerConfig(srv.id,conf));
 ok(f.reg.disconnectCableEnd(f.cable.id,1));ok(f.reg.connectCableEnd(f.cable.id,1,port.id));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a237prefix",scenarioVersion:"1",registry:f.reg.exportState()};
 let h=createAssembly({scenario});
 const cmd=(i,type,targetId,params)=>{const r=h.dispatch({commandVersion:1,id:String(i),type,targetId,params});assert.equal(r.status,"applied",JSON.stringify(r));return r;};
 const key=interfaceObjectId(f.pc.id,f.lan.id),read=()=>h.exportState().modules.network.objectsById[key].config;
 cmd(1,"network.dhcp.request",f.pc.id,{portId:f.lan.id});
 const initial=structuredClone(read());
 cmd(2,"network.dhcp.configure",srv.id,{configuration:{...conf,pools:[{...pool,prefix:25,gateway:"192.168.10.3",dns:["192.168.10.4"],leaseSeconds:7200}]}});
 assert.deepEqual(read(),initial);
 cmd(3,"network.ipv4.set",srv.id,{portId:port.id,configuration:ip(25)});
 assert.deepEqual(read(),initial);
 cmd(4,"simulation.advanceTime","simulation-clock",{seconds:1800});
 assert.equal(read().ipv4.prefix,25);
 assert.equal(read().ipv4.address,initial.ipv4.address);
 assert.equal(read().ipv4.lease.expires,9000);
 assert.deepEqual(read().networkOptions,{gateway:"192.168.10.3",dns:["192.168.10.4"]});
 const actual=h.query({type:"network.interfaces",targetId:f.pc.id}).interfaces.find(x=>x.id===f.lan.id).ipv4;
 assert.equal(actual.prefix,25);assert.equal(actual.gateway,"192.168.10.3");
 const saved=h.exportState();assert.deepEqual(createAssembly({scenario,savedState:saved}).exportState(),saved);
});

function relayAuditFixture(role="lan"){
 const f=fixture();
 ok(configureRouterDhcp(f.reg,f.rt.id,{enabled:false,pools:[]}));
 ok(configureRouterPort(f.reg,f.rt.id,f.rt.ports[1].id,{role,mode:"static",address:"192.168.10.1",prefix:24}));
 ok(configureRouterPort(f.reg,f.rt.id,f.rt.ports[2].id,{role:"lan",mode:"static",address:"192.168.20.1",prefix:24}));
 const p=f.reg.createProfile("Serveur DHCP audit").profile;
 ok(f.reg.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 ok(f.reg.setProfileNetworkCapability(p.id,"dhcp-server",true));
 const srv=f.reg.createAsset(p.id,{name:"SRV-DHCP"}).asset;
 ok(f.reg.setAssetInterfaceIpv4(srv.id,srv.ports[0].id,{mode:"static",status:"connected",address:"192.168.20.2",prefix:24,gateway:"192.168.20.1",dns:[]}));
 const {portId,...pool}=f.pool;
 const other={...pool,id:"serveur",start:"192.168.20.100",end:"192.168.20.110",gateway:"192.168.20.1"};
 const config={assetId:srv.id,enabled:true,pools:[other,pool]};
 ok(f.reg.setAssetDhcpServerConfig(srv.id,config));
 ok(setInterfaceIpHelper(f.reg,f.rt.id,f.rt.ports[1].id,"192.168.20.2",true));
 const cable=f.reg.createCable().cable;
 ok(f.reg.connectCableEnd(cable.id,0,srv.ports[0].id));ok(f.reg.connectCableEnd(cable.id,1,f.rt.ports[2].id));
 const scenario=()=>({format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a237relay-"+role,scenarioVersion:"1",registry:f.reg.exportState()});
 return {...f,srv,pool,other,config,scenario,serverCable:cable};
}
test("A2.3.7c : relais LAN et DMZ, choix par réseau client, préfixe incompatible puis reprise T2",()=>{
 for(const role of ["lan","dmz"]){
  const f=relayAuditFixture(role),scenario=f.scenario();
  let h=createAssembly({scenario});
  const cmd=(i,type,targetId,params)=>{const r=h.dispatch({commandVersion:1,id:String(i),type,targetId,params});assert.equal(r.status,"applied",JSON.stringify(r));return r.result;};
  const key=interfaceObjectId(f.pc.id,f.lan.id),read=()=>h.exportState().modules.network;
  const initial=cmd(1,"network.dhcp.request",f.pc.id,{portId:f.lan.id});
  assert.equal(initial.configuration.address,"192.168.10.100");
  assert.equal(initial.lease.poolId,f.pool.id);
  assert.equal(initial.lease.serverId,f.srv.id+"/dhcp-service");
  const old=structuredClone(read().objectsById[key].config);
  cmd(2,"network.dhcp.configure",f.srv.id,{configuration:{...f.config,pools:[f.other,{...f.pool,prefix:25}]}});
  assert.deepEqual(read().objectsById[key].config,old);
  cmd(3,"simulation.advanceTime","simulation-clock",{seconds:1800});
  assert.equal(read().runtime[key].dhcpLeasePhase,"t1-failed");
  assert.deepEqual(read().objectsById[key].config,old);
  const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);
  cmd(4,"network.dhcp.configure",f.srv.id,{configuration:{...f.config,pools:[f.other,{...f.pool,leaseSeconds:7200,dns:["192.168.20.2"]}]}});
  cmd(5,"simulation.advanceTime","simulation-clock",{seconds:1350});
  assert.equal(read().runtime[key].dhcpLeasePhase,"renewed-t2");
  const renewed=read().objectsById[key].config;
  assert.equal(renewed.ipv4.address,old.ipv4.address);
  assert.equal(renewed.ipv4.prefix,24);
  assert.equal(renewed.ipv4.lease.start,3150);
  assert.equal(renewed.ipv4.lease.expires,10350);
  assert.deepEqual(renewed.networkOptions.dns,["192.168.20.2"]);
  const last=h.exportState();assert.deepEqual(createAssembly({scenario,savedState:last}).exportState(),last);
 }
});
test("A2.3.7c : IP Helper incorrect ou plages candidates ambiguës, aucun bail inventé",()=>{
 for(const issue of ["helper","pools"]){
  const f=relayAuditFixture();
  if(issue==="helper")ok(setInterfaceIpHelper(f.reg,f.rt.id,f.rt.ports[1].id,"192.168.20.99",true));
  else ok(f.reg.setAssetDhcpServerConfig(f.srv.id,{...f.config,pools:[...f.config.pools,{...f.pool,id:"second",start:"192.168.10.120",end:"192.168.10.125"}]}));
  const h=createAssembly({scenario:f.scenario()}),before=h.exportState();
  const o=observeDirectDhcp(f.reg,f.pc.id,f.lan.id);
  assert.equal(o.status,"unavailable");
  assert.equal(o.reason,issue==="helper"?"relay_server_not_determined":"relay_pool_not_determined");
  const r=h.dispatch({commandVersion:1,id:"request",type:"network.dhcp.request",targetId:f.pc.id,params:{portId:f.lan.id}});
  assert.equal(r.status,"rejected");
  assert.deepEqual(h.exportState(),before);
 }
});

test("A2.3.8a : libération DHCP locale, refus statique, sauvegarde et nouvelle acquisition",()=>{
 const f=fixture(),scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a238release",scenarioVersion:"1",registry:f.reg.exportState()};
 let h=createAssembly({scenario});
 const cmd=(i,type,targetId,params)=>{const r=h.dispatch({commandVersion:1,id:String(i),type,targetId,params});assert.equal(r.status,"applied",JSON.stringify(r));return r.result;};
 const key=interfaceObjectId(f.pc.id,f.lan.id),read=()=>h.exportState().modules.network;
 const config=()=>read().objectsById[key].config;
 cmd(1,"network.ipv4.set",f.pc.id,{portId:f.lan2.id,configuration:{mode:"static",status:"disconnected",address:"192.168.30.10",prefix:24,gateway:null,dns:[]}});
 cmd(2,"network.dhcp.request",f.pc.id,{portId:f.lan.id});
 const other=structuredClone(read().objectsById[interfaceObjectId(f.pc.id,f.lan2.id)]);
 cmd(3,"cable.detach",f.cable.id,{end:1});
 const r=cmd(4,"network.dhcp.release",f.pc.id,{portId:f.lan.id});
 assert.equal(r.dhcpStatus,"released");assert.equal(r.lease,null);
 assert.equal(config().ipv4.mode,"dhcp");assert.equal(config().ipv4.address,null);assert.equal(config().ipv4.prefix,null);assert.equal(config().ipv4.lease,null);
 assert.deepEqual(config().networkOptions,{gateway:null,dns:[]});
 assert.deepEqual(read().objectsById[interfaceObjectId(f.pc.id,f.lan2.id)],other);
 const v=h.query({type:"network.interfaces",targetId:f.pc.id}).interfaces.find(x=>x.id===f.lan.id).ipv4;
 assert.equal(v.mode,"dhcp");assert.equal(v.address,null);assert.equal(v.prefix,null);assert.equal(v.gateway,null);assert.deepEqual(v.dns,[]);
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);
 for(const portId of [f.lan2.id,"missing"]){
  const before=h.exportState(),bad=h.dispatch({commandVersion:1,id:"bad-"+portId,type:"network.dhcp.release",targetId:f.pc.id,params:{portId}});
  assert.equal(bad.status,"rejected");assert.deepEqual(h.exportState(),before);
 }
 cmd(5,"simulation.advanceTime","simulation-clock",{seconds:7200});assert.equal(config().ipv4.address,null);
 assert.equal(read().runtime[key].dhcpStatus,"released");
 cmd(6,"cable.attach",f.cable.id,{end:1,portId:f.rt.ports[1].id});
 assert.equal(cmd(7,"network.dhcp.request",f.pc.id,{portId:f.lan.id}).configuration.address,"192.168.10.100");
});
test("A2.3.8b : deux ordinateurs distincts, autorité persistante, libération et réattribution",()=>{
 const f=fixture(),pc2=f.reg.createAsset(f.pc.profileId,{name:"PC02"}).asset;
 const lanB=pc2.ports[0];
 ok(f.reg.setAssetInterfaceIpv4(pc2.id,lanB.id,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
 const p=f.reg.createProfile("Serveur DHCP commun").profile;
 ok(f.reg.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:2}));
 ok(f.reg.setProfileNetworkCapability(p.id,"dhcp-server",true));
 const srv=f.reg.createAsset(p.id,{name:"SRV-DHCP"}).asset;
 for(const [i,port] of srv.ports.entries())ok(f.reg.setAssetInterfaceIpv4(srv.id,port.id,{mode:"static",status:"connected",address:"192.168.10."+(2+i),prefix:24,gateway:null,dns:[]}));
 const {portId,...pool}=f.pool;
 ok(f.reg.setAssetDhcpServerConfig(srv.id,{assetId:srv.id,enabled:true,pools:[pool]}));
 ok(f.reg.disconnectCableEnd(f.cable.id,1));ok(f.reg.connectCableEnd(f.cable.id,1,srv.ports[0].id));
 const cable=f.reg.createCable().cable;ok(f.reg.connectCableEnd(cable.id,0,lanB.id));ok(f.reg.connectCableEnd(cable.id,1,srv.ports[1].id));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a238two",scenarioVersion:"1",registry:f.reg.exportState()};
 let h=createAssembly({scenario});
 const cmd=(i,type,targetId,params)=>{const r=h.dispatch({commandVersion:1,id:String(i),type,targetId,params});assert.equal(r.status,"applied",JSON.stringify(r));return r.result;};
 const req=(i,pc,port)=>cmd(i,"network.dhcp.request",pc.id,{portId:port.id});
 const a=req(1,f.pc,f.lan),b=req(2,pc2,lanB);
 assert.equal(a.configuration.address,"192.168.10.100");assert.equal(b.configuration.address,"192.168.10.101");
 assert.equal(a.lease.serverId,srv.id+"/dhcp-service");assert.equal(b.lease.serverId,a.lease.serverId);
 const keyA=interfaceObjectId(f.pc.id,f.lan.id),keyB=interfaceObjectId(pc2.id,lanB.id);
 const read=()=>h.exportState().modules.network;
 const originalB=structuredClone(read().objectsById[keyB].config);
 cmd(3,"network.dhcp.release",f.pc.id,{portId:f.lan.id});
 assert.equal(read().objectsById[keyA].config.ipv4.lease,null);assert.deepEqual(read().objectsById[keyB].config,originalB);
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);
 const again=req(4,f.pc,f.lan);assert.equal(again.configuration.address,"192.168.10.100");
 assert.deepEqual(read().objectsById[keyB].config,originalB);
 cmd(5,"simulation.advanceTime","simulation-clock",{seconds:1800});
 for(const key of [keyA,keyB])assert.equal(read().runtime[key].dhcpLeasePhase,"renewed-t1");
 assert.notEqual(read().objectsById[keyA].config.ipv4.address,read().objectsById[keyB].config.ipv4.address);
 const last=h.exportState();assert.deepEqual(createAssembly({scenario,savedState:last}).exportState(),last);
});

test("A2.4.4b : DHCP routeur via switch, deux clients, coupure T1 et reprise T2",()=>{
 const f=fixture(),r=f.reg;
 const sp=r.createProfile("Switch simple").profile;ok(r.addPortGroup(sp.id,{type:"ethernet-rj45",prefix:"P",start:1,count:4}));ok(r.setProfileNetworkCapability(sp.id,"ethernet-switching",true));
 const sw=r.createAsset(sp.id,{name:"SW"}).asset,pc2=r.createAsset(f.pc.profileId,{name:"PC02"}).asset;
 ok(r.setAssetInterfaceIpv4(pc2.id,pc2.ports[0].id,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
 ok(r.disconnectCableEnd(f.cable.id,1));ok(r.connectCableEnd(f.cable.id,1,sw.ports[0].id));
 const wire=(a,b)=>{const c=r.createCable().cable;ok(r.connectCableEnd(c.id,0,a.id));ok(r.connectCableEnd(c.id,1,b.id));return c;};
 const uplink=wire(sw.ports[1],f.rt.ports[1]);wire(pc2.ports[0],sw.ports[2]);
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a244b-router",scenarioVersion:"1",registry:r.exportState()};
 let h=createAssembly({scenario});
 const cmd=(id,type,targetId,params)=>{const q=h.dispatch({commandVersion:1,id,type,targetId,params});assert.equal(q.status,"applied",JSON.stringify(q));return q.result;};
 const req=(id,pc)=>cmd(id,"network.dhcp.request",pc.id,{portId:pc.ports[0].id});
 assert.equal(req("a",f.pc).configuration.address,"192.168.10.100");assert.equal(req("b",pc2).configuration.address,"192.168.10.101");
 cmd("cut","cable.detach",uplink.id,{end:1});cmd("t1","simulation.advanceTime","simulation-clock",{seconds:1800});
 const key=interfaceObjectId(f.pc.id,f.lan.id),read=()=>h.exportState().modules.network;
 assert.equal(read().runtime[key].dhcpLeasePhase,"t1-failed");assert.equal(req("retain",f.pc).dhcpStatus,"lease-retained");
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});
 cmd("restore","cable.attach",uplink.id,{end:1,portId:f.rt.ports[1].id});cmd("t2","simulation.advanceTime","simulation-clock",{seconds:1350});
 assert.equal(read().runtime[key].dhcpLeasePhase,"renewed-t2");
});
test("A2.4.4b : DHCP autonome via VLAN, isolation et absence de serveur concurrent",()=>{
 const f=fixture(),r=f.reg;
 const p=r.createProfile("Serveur DHCP").profile;ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));ok(r.setProfileNetworkCapability(p.id,"dhcp-server",true));
 const sp=r.createProfile("Switch VLAN").profile;ok(r.addPortGroup(sp.id,{type:"ethernet-rj45",prefix:"P",start:1,count:4}));for(const cap of ["ethernet-switching","vlan"])ok(r.setProfileNetworkCapability(sp.id,cap,true));
 const sw=r.createAsset(sp.id,{name:"SW"}).asset;
 const srv=r.createAsset(p.id,{name:"DHCP"}).asset;
 const {portId,...pool}=f.pool;
 ok(r.setAssetInterfaceIpv4(srv.id,srv.ports[0].id,{mode:"static",status:"connected",address:"192.168.10.2",prefix:24,gateway:null,dns:[]}));
 ok(r.setAssetDhcpServerConfig(srv.id,{assetId:srv.id,enabled:true,pools:[pool]}));
 ok(r.disconnectCableEnd(f.cable.id,1));ok(r.connectCableEnd(f.cable.id,1,sw.ports[0].id));
 const wire=(a,b)=>{const c=r.createCable().cable;ok(r.connectCableEnd(c.id,0,a.id));ok(r.connectCableEnd(c.id,1,b.id));};
 wire(srv.ports[0],sw.ports[1]);wire(f.rt.ports[1],sw.ports[2]);
 ok(addSwitchVlan(r,sw.id,10,"VLAN10"));ok(addSwitchVlan(r,sw.id,20,"VLAN20"));
 ok(setSwitchAccessPort(r,sw.id,sw.ports[0].id,10));ok(setSwitchAccessPort(r,sw.id,sw.ports[1].id,10));ok(setSwitchAccessPort(r,sw.id,sw.ports[2].id,20));
 const scenario=()=>({format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a244b-vlan",scenarioVersion:"1",registry:r.exportState()});
 const req=h=>h.dispatch({commandVersion:1,id:"request",type:"network.dhcp.request",targetId:f.pc.id,params:{portId:f.lan.id}});
 let h=createAssembly({scenario:scenario()});assert.equal(req(h).result.lease.serverId,srv.id+"/dhcp-service");
 ok(setSwitchAccessPort(r,sw.id,sw.ports[1].id,20));h=createAssembly({scenario:scenario()});assert.equal(req(h).result.dhcpStatus,"apipa");
 ok(setSwitchAccessPort(r,sw.id,sw.ports[1].id,10));ok(setSwitchAccessPort(r,sw.id,sw.ports[2].id,10));h=createAssembly({scenario:scenario()});const before=h.exportState();assert.equal(req(h).status,"rejected");assert.deepEqual(h.exportState(),before);
});

test("A2.4.4c : DHCP L3 via Trunk, deux VLAN et autorité persistante unique",()=>{
 const f=fixture(),r=f.reg;
 const p=r.createProfile("L3").profile;ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"P",start:1,count:4}));
 for(const cap of ["ethernet-switching","vlan","inter-vlan-routing","dhcp-server"])ok(r.setProfileNetworkCapability(p.id,cap,true));
 const l3=r.createAsset(p.id,{name:"SW-L3"}).asset;
 const q=r.createProfile("L2").profile;ok(r.addPortGroup(q.id,{type:"ethernet-rj45",prefix:"P",start:1,count:4}));
 for(const cap of ["ethernet-switching","vlan"])ok(r.setProfileNetworkCapability(q.id,cap,true));
 const l2=r.createAsset(q.id,{name:"SW-L2"}).asset;
 for(const a of [l2,l3]){for(const n of [10,20])ok(addSwitchVlan(r,a.id,n,"VLAN"+n));ok(setSwitchTrunkPort(r,a.id,a.ports[2].id,[10,20]));}
 ok(setSwitchAccessPort(r,l2.id,l2.ports[0].id,10));ok(setSwitchAccessPort(r,l2.id,l2.ports[1].id,20));
 ok(r.disconnectCableEnd(f.cable.id,1));ok(r.connectCableEnd(f.cable.id,1,l2.ports[0].id));
 const wire=(a,b)=>{const c=r.createCable().cable;ok(r.connectCableEnd(c.id,0,a.id));ok(r.connectCableEnd(c.id,1,b.id));return c;};
 wire(f.lan2,l2.ports[1]);const trunk=wire(l2.ports[2],l3.ports[2]);
 ok(setSwitchVlanInterface(r,l3.id,10,"192.168.10.1",24));ok(setSwitchVlanInterface(r,l3.id,20,"192.168.20.1",24));
 const {portId,...pool}=f.pool;
 const pools=[{...pool,vlanNumber:10},{...pool,id:"v20",vlanNumber:20,start:"192.168.20.100",end:"192.168.20.110",gateway:"192.168.20.1"}];
 ok(configureSwitchDhcp(r,l3.id,{enabled:true,pools}));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a244c",scenarioVersion:"1",registry:r.exportState()};
 let h=createAssembly({scenario});
 const cmd=(id,type,targetId,params)=>{const a=h.dispatch({commandVersion:1,id,type,targetId,params});assert.equal(a.status,"applied",JSON.stringify(a));return a.result;};
 const req=(id,port)=>cmd(id,"network.dhcp.request",f.pc.id,{portId:port.id});
 const a=req("a",f.lan),b=req("b",f.lan2);
 assert.equal(a.configuration.address,"192.168.10.100");assert.equal(b.configuration.address,"192.168.20.100");
 assert.equal(a.lease.serverId,l3.id+"/dhcp-service");assert.equal(b.lease.serverId,a.lease.serverId);assert.notEqual(a.lease.poolId,b.lease.poolId);
 const read=()=>h.exportState().modules.network,key=interfaceObjectId(f.pc.id,f.lan.id);
 const services=Object.values(read().objectsById).filter(o=>o.assetId===l3.id&&o.config.dhcpPools);
 assert.equal(services.length,1);assert.equal(services[0].config.dhcpPools.length,2);
 cmd("t1","simulation.advanceTime","simulation-clock",{seconds:1800});assert.equal(read().runtime[key].dhcpLeasePhase,"renewed-t1");
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);
 cmd("cut","cable.detach",trunk.id,{end:1});assert.equal(req("retain",f.lan).dhcpStatus,"lease-retained");
 cmd("expire","simulation.advanceTime","simulation-clock",{seconds:3600});assert.equal(read().runtime[key].dhcpLeasePhase,"expired-apipa");
 cmd("restore","cable.attach",trunk.id,{end:1,portId:l3.ports[2].id});assert.equal(req("new",f.lan).configuration.address,"192.168.10.100");
});

test("A2.4.4d : relais routeur via switchs, réseau client et conservation T1/T2",()=>{
 const f=relayAuditFixture(),r=f.reg;
 const p=r.createProfile("Switch simple").profile;ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"P",start:1,count:4}));ok(r.setProfileNetworkCapability(p.id,"ethernet-switching",true));
 const a=r.createAsset(p.id,{name:"SW-CLIENT"}).asset,b=r.createAsset(p.id,{name:"SW-SRV"}).asset;
 const wire=(x,y)=>{const c=r.createCable().cable;ok(r.connectCableEnd(c.id,0,x.id));ok(r.connectCableEnd(c.id,1,y.id));return c;};
 ok(r.disconnectCableEnd(f.cable.id,1));ok(r.connectCableEnd(f.cable.id,1,a.ports[0].id));wire(a.ports[1],f.rt.ports[1]);
 ok(r.disconnectCableEnd(f.serverCable.id,1));ok(r.connectCableEnd(f.serverCable.id,1,b.ports[0].id));const up=wire(b.ports[1],f.rt.ports[2]);
 const scenario=f.scenario();let h=createAssembly({scenario});
 const cmd=(id,type,targetId,params)=>{const x=h.dispatch({commandVersion:1,id,type,targetId,params});assert.equal(x.status,"applied",JSON.stringify(x));return x.result;};
 const req=id=>cmd(id,"network.dhcp.request",f.pc.id,{portId:f.lan.id});
 const initial=req("first");assert.equal(initial.configuration.address,"192.168.10.100");assert.equal(initial.lease.serverId,f.srv.id+"/dhcp-service");assert.equal(initial.lease.poolId,f.pool.id);
 cmd("cut","cable.detach",up.id,{end:1});cmd("t1","simulation.advanceTime","simulation-clock",{seconds:1800});
 const key=interfaceObjectId(f.pc.id,f.lan.id),read=()=>h.exportState().modules.network;
 assert.equal(read().runtime[key].dhcpLeasePhase,"t1-failed");assert.equal(req("retain").dhcpStatus,"lease-retained");
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});
 cmd("restore","cable.attach",up.id,{end:1,portId:f.rt.ports[2].id});cmd("t2","simulation.advanceTime","simulation-clock",{seconds:1350});
 assert.equal(read().runtime[key].dhcpLeasePhase,"renewed-t2");
});
test("A2.4.4d : IP Helper VLAN via Trunk, plage client et routage désactivé",()=>{
 const f=relayAuditFixture(),r=f.reg;
 const p=r.createProfile("L3").profile;ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"P",start:1,count:4}));
 for(const cap of ["ethernet-switching","vlan","inter-vlan-routing","ip-helper"])ok(r.setProfileNetworkCapability(p.id,cap,true));
 const l3=r.createAsset(p.id,{name:"L3"}).asset;
 const q=r.createProfile("L2").profile;ok(r.addPortGroup(q.id,{type:"ethernet-rj45",prefix:"P",start:1,count:4}));for(const cap of ["ethernet-switching","vlan"])ok(r.setProfileNetworkCapability(q.id,cap,true));
 const l2=r.createAsset(q.id,{name:"L2"}).asset;
 for(const x of [l2,l3]){for(const n of [10,20])ok(addSwitchVlan(r,x.id,n,"VLAN"+n));ok(setSwitchTrunkPort(r,x.id,x.ports[2].id,[10,20]));}
 ok(setSwitchAccessPort(r,l2.id,l2.ports[0].id,10));ok(setSwitchAccessPort(r,l3.id,l3.ports[0].id,20));
 ok(r.disconnectCableEnd(f.cable.id,1));ok(r.connectCableEnd(f.cable.id,1,l2.ports[0].id));
 ok(r.disconnectCableEnd(f.serverCable.id,1));ok(r.connectCableEnd(f.serverCable.id,1,l3.ports[0].id));
 const trunk=r.createCable().cable;ok(r.connectCableEnd(trunk.id,0,l2.ports[2].id));ok(r.connectCableEnd(trunk.id,1,l3.ports[2].id));
 ok(setSwitchVlanInterface(r,l3.id,10,"192.168.10.1",24));ok(setSwitchVlanInterface(r,l3.id,20,"192.168.20.1",24));ok(setSwitchInterVlanRouting(r,l3.id,true));
 ok(setVlanIpHelper(r,l3.id,10,"192.168.20.2",true));
 const req=h=>h.dispatch({commandVersion:1,id:"request",type:"network.dhcp.request",targetId:f.pc.id,params:{portId:f.lan.id}});
 let h=createAssembly({scenario:f.scenario()}),a=req(h);
 assert.equal(a.status,"applied",JSON.stringify(a));assert.equal(a.result.configuration.address,"192.168.10.100");assert.equal(a.result.lease.poolId,f.pool.id);
 ok(setSwitchInterVlanRouting(r,l3.id,false));h=createAssembly({scenario:f.scenario()});assert.equal(req(h).result.dhcpStatus,"apipa");
 ok(setSwitchInterVlanRouting(r,l3.id,true));ok(setVlanIpHelper(r,l3.id,10,"192.168.20.2",false));h=createAssembly({scenario:f.scenario()});assert.equal(req(h).result.dhcpStatus,"apipa");
});

test("A2.6.4 : ajout, raccordement, configuration et retrait d'un poste en exploitation",()=>{
 const f=fixture(),r=f.reg;
 const p=r.createProfile("Switch simple").profile;
 ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"P",start:1,count:6}));
 ok(r.setProfileNetworkCapability(p.id,"ethernet-switching",true));
 const sw=r.createAsset(p.id,{name:"SW"}).asset;
 const wire=(a,b)=>{const c=r.createCable().cable;ok(r.connectCableEnd(c.id,0,a.id));ok(r.connectCableEnd(c.id,1,b.id));return c;};
 ok(r.disconnectCableEnd(f.cable.id,1));ok(r.connectCableEnd(f.cable.id,1,sw.ports[0].id));
 wire(f.rt.ports[1],sw.ports[1]);
 const second=r.createAsset(f.pc.profileId,{name:"PC02"}).asset;
 const secondPort=second.ports[0];
 const dhcp={mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]};
 ok(r.setAssetInterfaceIpv4(second.id,secondPort.id,dhcp));wire(secondPort,sw.ports[2]);
 const dp=r.createProfile("DNS").profile;ok(r.addPortGroup(dp.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));ok(r.setProfileNetworkCapability(dp.id,"dns-server",true));
 const dns=r.createAsset(dp.id,{name:"DNS"}).asset;
 ok(r.setAssetInterfaceIpv4(dns.id,dns.ports[0].id,{mode:"static",status:"connected",address:"192.168.10.2",prefix:24,gateway:"192.168.10.1",dns:[]}));
 ok(r.setAssetDnsServerConfig(dns.id,{assetId:dns.id,enabled:true,zones:[{domain:"atelier.test",records:[{name:"host.atelier.test",type:"A",value:"192.168.10.2",ttl:120}]}]}));
 wire(dns.ports[0],sw.ports[3]);
 ok(configureRouterDhcp(r,f.rt.id,{enabled:true,pools:[{...f.pool,dns:["192.168.10.2"]}]}));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a264-live",scenarioVersion:"1",registry:r.exportState()};
 let h=createAssembly({scenario}),n=0;
 const raw=(type,targetId,params)=>h.dispatch({commandVersion:1,id:"a264-"+(++n),type,targetId,params});
 const cmd=(type,targetId,params)=>{const x=raw(type,targetId,params);assert.equal(x.status,"applied",JSON.stringify(x));return x.result;};
 const request=(a,p)=>cmd("network.dhcp.request",a.id,{portId:p.id});
 const read=()=>h.exportState().modules.network;
 const key=(a,p)=>interfaceObjectId(a.id,p.id);
 const first=request(f.pc,f.lan),other=request(second,secondPort);
 assert.equal(first.configuration.address,"192.168.10.100");assert.equal(other.configuration.address,"192.168.10.101");
 const resolve=(a,p)=>cmd("network.dns.clientResolve",a.id,{portId:p.id,name:"host.atelier.test"}).dnsResult;
 assert.equal(resolve(f.pc,f.lan).address,"192.168.10.2");assert.equal(resolve(second,secondPort).address,"192.168.10.2");
 cmd("simulation.advanceTime","simulation-clock",{seconds:30});
 const before=structuredClone(read());
 const ping=()=>h.query({type:"network.ping",sourceId:f.pc.id,sourcePortId:f.lan.id,targetId:second.id,targetPortId:secondPort.id});
 const stable=()=>{
  const state=read();
  for(const [a,p] of [[f.pc,f.lan],[second,secondPort]]){
   const k=key(a,p);
   assert.deepEqual(state.objectsById[k],before.objectsById[k]);assert.deepEqual(state.runtime[k],before.runtime[k]);
   assert.deepEqual(state.domainState.dnsCaches[k],before.domainState.dnsCaches[k]);
   assert.deepEqual(state.domainState.arpCaches?.[k],before.domainState.arpCaches?.[k]);
   assert.equal(h.query({type:"network.interfaces",targetId:a.id}).interfaces.find(x=>x.id===p.id).ipv4.address,state.objectsById[k].config.ipv4.address);
  }
  assert.equal(state.simulationClock,30);assert.equal(ping().success,true,JSON.stringify(ping()));
 };
 stable();
 const third=cmd("asset.create","registry",{profileId:f.pc.profileId,info:{name:"PC03"}}).asset;stable();
 const tp=third.ports[0];
 cmd("network.ipv4.set",third.id,{portId:tp.id,configuration:dhcp});stable();
 const cable=cmd("cable.connect","registry",{fromPortId:tp.id,toPortId:sw.ports[4].id}).cable;stable();
 assert.equal(request(third,tp).configuration.address,"192.168.10.102");stable();
 const saved=h.exportState();assert.equal(raw("asset.remove",third.id,{}).status,"rejected");assert.deepEqual(h.exportState(),saved);
 assert.equal(raw("cable.connect","registry",{fromPortId:tp.id,toPortId:sw.ports[5].id}).status,"rejected");assert.deepEqual(h.exportState(),saved);
 cmd("asset.update",third.id,{info:{name:"PC03-RENOMME"}});stable();
 cmd("cable.remove",cable.id,{});stable();
 cmd("asset.remove",third.id,{});stable();
 assert.equal(h.query({type:"asset.get",targetId:third.id}).status,"unavailable");assert.equal(read().objectsById[key(third,tp)],undefined);
 const final=h.exportState();h=createAssembly({scenario,savedState:final});assert.deepEqual(h.exportState(),final);stable();
});

test("A2.6.5 : sauvegarde JSON en incident, refus de rejeu et reprise du temps restant",()=>{
 const f=fixture(),r=f.reg;
 const p=r.createProfile("DNS").profile;ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));ok(r.setProfileNetworkCapability(p.id,"dns-server",true));
 const dns=r.createAsset(p.id,{name:"DNS"}).asset;
 const ip=(address,dns=[])=>({mode:"static",status:"connected",address,prefix:24,gateway:null,dns});
 ok(r.setAssetInterfaceIpv4(dns.id,dns.ports[0].id,ip("192.168.20.2")));
 ok(r.setAssetInterfaceIpv4(f.pc.id,f.lan2.id,ip("192.168.20.3",["192.168.20.2"])));
 ok(r.setAssetDnsServerConfig(dns.id,{assetId:dns.id,enabled:true,zones:[{domain:"atelier.test",records:[{name:"host.atelier.test",type:"A",value:"192.168.20.10",ttl:120}]}]}));
 const cable=r.createCable().cable;ok(r.connectCableEnd(cable.id,0,dns.ports[0].id));ok(r.connectCableEnd(cable.id,1,f.lan2.id));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a265-json",scenarioVersion:"1",registry:r.exportState()};
 let h=createAssembly({scenario});
 const command=(id,type,targetId,params)=>({commandVersion:1,id,type,targetId,params});
 const apply=c=>{const x=h.dispatch(c);assert.equal(x.status,"applied",JSON.stringify(x));return x.result;};
 const dhcp=command("lease","network.dhcp.request",f.pc.id,{portId:f.lan.id});
 const resolve=command("resolve","network.dns.clientResolve",f.pc.id,{portId:f.lan2.id,name:"host.atelier.test"});
 const advance=command("advance","simulation.advanceTime","simulation-clock",{seconds:60});
 const cut1=command("cut-dhcp","cable.detach",f.cable.id,{end:1}),cut2=command("cut-dns","cable.detach",cable.id,{end:0});
 assert.equal(apply(dhcp).configuration.address,"192.168.10.100");assert.equal(apply(resolve).dnsResult.address,"192.168.20.10");
 apply(advance);apply(cut1);apply(cut2);
 const key=interfaceObjectId(f.pc.id,f.lan.id),read=()=>h.exportState().modules.network;
 const lease=()=>read().objectsById[key].config.ipv4.lease;
 const cache=()=>h.query({type:"network.dns.cache",targetId:f.pc.id,portId:f.lan2.id}).entries;
 const ping=()=>h.query({type:"network.ping",sourceId:f.pc.id,sourcePortId:f.lan2.id,targetId:dns.id,targetPortId:dns.ports[0].id});
 assert.equal(lease().expires-read().simulationClock,3540);assert.equal(cache().length,1);assert.equal(ping().success,false);
 const saved=h.exportState(),json=JSON.stringify(saved),decoded=JSON.parse(json);
 assert.deepEqual(decoded,saved);
 for(const mutate of [s=>s.scenarioVersion="incompatible",s=>s.appliedCommandIds.push(s.appliedCommandIds[0]),s=>delete s.modules.network,s=>s.modules.network.objectsById[key].config.ipv4.address="192.168.10.199"]){
  const invalid=JSON.parse(json);mutate(invalid);assert.throws(()=>createAssembly({scenario,savedState:invalid}));assert.deepEqual(h.exportState(),saved);
 }
 h=createAssembly({scenario,savedState:decoded});assert.deepEqual(h.exportState(),saved);assert.equal(ping().success,false);
 for(const c of [dhcp,resolve,advance,cut1,cut2]){
  const rejected=h.dispatch(c);assert.equal(rejected.status,"rejected");assert.equal(rejected.code,"duplicate_command");assert.deepEqual(h.exportState(),saved);
 }
 assert.equal(lease().expires-read().simulationClock,3540);assert.equal(cache().length,1);
 apply(command("advance-new","simulation.advanceTime","simulation-clock",{seconds:60}));
 assert.equal(read().simulationClock,120);assert.equal(cache().length,0);assert.equal(lease().expires-read().simulationClock,3480);
 apply(command("restore-dns","cable.attach",cable.id,{end:0,portId:dns.ports[0].id}));
 assert.equal(ping().success,true);assert.equal(apply({...resolve,id:"resolve-new"}).dnsResult.fromCache,false);
 apply(command("restore-dhcp","cable.attach",f.cable.id,{end:1,portId:f.rt.ports[1].id}));
 apply(command("renew-time","simulation.advanceTime","simulation-clock",{seconds:1680}));
 assert.equal(read().simulationClock,1800);assert.equal(lease().start,1800);
 const final=h.exportState();assert.deepEqual(createAssembly({scenario,savedState:JSON.parse(JSON.stringify(final))}).exportState(),final);
});

test("ARP routé : la MAC apprise est celle de la passerelle locale",()=>{
 const f=fixture(),{reg,rt,pc,lan}=f;
 const p=reg.createProfile("Serveur distant").profile;ok(reg.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 const remote=reg.createAsset(p.id,{name:"DISTANT"}).asset;
 ok(configureRouterPort(reg,rt.id,rt.ports[2].id,{role:"lan",mode:"static",address:"192.168.20.1",prefix:24}));
 const cable=reg.createCable().cable;ok(reg.connectCableEnd(cable.id,0,remote.ports[0].id));ok(reg.connectCableEnd(cable.id,1,rt.ports[2].id));
 ok(reg.setAssetInterfaceIpv4(pc.id,lan.id,{mode:"static",status:"connected",address:"192.168.10.25",prefix:24,gateway:"192.168.10.1",dns:["192.0.2.53"]}));
 ok(reg.setAssetInterfaceIpv4(remote.id,remote.ports[0].id,{mode:"static",status:"connected",address:"192.168.20.25",prefix:24,gateway:"192.168.20.1",dns:[]}));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"arp-routed",scenarioVersion:"1",registry:reg.exportState()};
 const h=createAssembly({scenario});
 const ping=h.query({type:"network.pingAddress",sourceId:pc.id,sourcePortId:lan.id,address:"192.168.20.25"});assert.equal(ping.success,true,JSON.stringify(ping));
 const result=h.dispatch({commandVersion:1,id:"learn-hop",type:"network.arpLearn",targetId:pc.id,params:{portId:lan.id,peerId:remote.id,peerPortId:remote.ports[0].id}});
 assert.equal(result.status,"applied",JSON.stringify(result));
 const entries=h.query({type:"network.arpTable",sourceId:pc.id,sourcePortId:lan.id}).entries;
 assert.deepEqual(entries,[{address:"192.168.10.1",mac:reg.getAssetInterfaceMac(rt.id,rt.ports[1].id).toLowerCase(),type:"dynamique"}]);
 assert.notEqual(entries[0].mac,reg.getAssetInterfaceMac(remote.id,remote.ports[0].id).toLowerCase());
});

test("APIPA assemblée : échéance du bail, stabilité après ajout et retrait, puis retour DHCP",()=>{
 const f=fixture(),scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"apipa-dhcp-return",scenarioVersion:"1",registry:f.reg.exportState()};
 let h=createAssembly({scenario});
 const cmd=(id,type,targetId,params)=>{
  const response=h.dispatch({commandVersion:1,id,type,targetId,params});
  assert.equal(response.status,"applied",JSON.stringify(response));
  return response.result;
 };
 const request=id=>cmd(id,"network.dhcp.request",f.pc.id,{portId:f.lan.id});
 const read=()=>h.query({type:"network.interfaces",targetId:f.pc.id}).interfaces.find(p=>p.id===f.lan.id).ipv4;
 const original=request("first");
 assert.equal(original.dhcpStatus,"lease");
 cmd("stop","asset.update",f.rt.id,{info:{status:"Hors service"}});
 const retained=request("retain");
 assert.equal(retained.dhcpStatus,"lease-retained");assert.deepEqual(retained.lease,original.lease);
 cmd("expiry","simulation.advanceTime","simulation-clock",{seconds:f.pool.leaseSeconds});
 const apipa=read();
 const [first,second,third,fourth]=apipa.address.split(".").map(Number);
 assert.deepEqual([first,second],[169,254]);assert.ok(third>=1&&third<=254&&fourth>=0&&fourth<=255);
 assert.equal(apipa.prefix,16);assert.equal(apipa.gateway,null);assert.deepEqual(apipa.dns,[]);
 const added=cmd("add","asset.create","registry",{profileId:f.pc.profileId,info:{name:"PC temporaire"}}).asset;
 assert.deepEqual(read(),apipa);
 cmd("remove","asset.remove",added.id,{});
 assert.deepEqual(read(),apipa);
 assert.equal(request("renew-apipa").configuration.address,apipa.address);
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});
 assert.deepEqual(h.exportState(),saved);
 cmd("start","asset.update",f.rt.id,{info:{status:"En service"}});
 const returned=request("server-back");
 assert.equal(returned.dhcpStatus,"lease");
 assert.equal(returned.configuration.address,original.configuration.address);
 assert.equal(returned.lease.serverId,original.lease.serverId);
 assert.ok(returned.lease.expires>original.lease.expires);
});

for(const mixed of [false,true])test("ARP inter-VLAN : MAC canonique de la passerelle SVI - "+(mixed?"mixte":"cuivre"),()=>{
 const reg=createAssetRegistry(),swProfile=reg.createProfile("Switch L3").profile;
 const media=[mixed?"ethernet-fibre":"ethernet-rj45","ethernet-rj45"];
 for(const [i,type] of media.entries())ok(reg.addPortGroup(swProfile.id,{type,prefix:"P"+i,start:1,count:1}));
 for(const capability of ["ethernet-switching","vlan","inter-vlan-routing"]){
  ok(reg.setProfileNetworkCapability(swProfile.id,capability,true));
 }
 const {asset:sw}=reg.createAsset(swProfile.id,{name:"SW"});
 const hosts=[10,20].map((vlan,index)=>{
  ok(addSwitchVlan(reg,sw.id,vlan,"V"+vlan));
  ok(setSwitchAccessPort(reg,sw.id,sw.ports[index].id,vlan));
  const gateway="192.168."+vlan+".1";
  ok(setSwitchVlanInterface(reg,sw.id,vlan,gateway,24));
  const profile=reg.createProfile("Poste"+vlan).profile;
  ok(reg.addPortGroup(profile.id,{type:media[index],prefix:"LAN",start:1,count:1}));
  const {asset}=reg.createAsset(profile.id,{name:"PC"+vlan});
  const portId=asset.ports[0].id,address="192.168."+vlan+".25";
  ok(reg.setAssetInterfaceIpv4(asset.id,portId,{mode:"static",status:"connected",address,prefix:24,gateway,dns:[]}));
  const connector=media[index]==="ethernet-fibre"?"lc-plug":"rj45-male";
  const {cable}=reg.createCable({connectors:[connector,connector]});
  ok(reg.connectCableEnd(cable.id,0,portId));ok(reg.connectCableEnd(cable.id,1,sw.ports[index].id));
  return {assetId:asset.id,portId,address};
 });
 ok(setSwitchInterVlanRouting(reg,sw.id,true));
 const [source,target]=hosts;
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"arp-svi",scenarioVersion:"1",registry:reg.exportState()};
 const h=createAssembly({scenario});
 const ping=h.query({type:"network.pingAddress",sourceId:source.assetId,sourcePortId:source.portId,address:target.address});
 assert.equal(ping.success,true,JSON.stringify(ping));
 const vlanId=number=>reg.getAsset(sw.id).vlanConfig.vlans.find(v=>v.number===number).id;
 const base=reg.getAssetInterfaceMac(sw.id,"svi:"+vlanId(10));
 assert.match(base,/^(?:[0-9A-F]{2}-){5}[0-9A-F]{2}$/);
 assert.equal(reg.getAssetInterfaceMac(sw.id,"svi:"+vlanId(20)),base);
 assert.ok(!sw.ports.some(p=>p.macAddress===base));
 const table=host=>h.query({type:"network.arpTable",sourceId:host.assetId,sourcePortId:host.portId}).entries;
 assert.deepEqual(table(source),[]);assert.deepEqual(table(target),[]);
 for(const [client,peer,gateway] of [[source,target,"192.168.10.1"],[target,source,"192.168.20.1"]]){
  const result=h.dispatch({commandVersion:1,id:"learn-svi-"+client.assetId,type:"network.arpLearn",targetId:client.assetId,
   params:{portId:client.portId,peerId:peer.assetId,peerPortId:peer.portId}});
  assert.equal(result.status,"applied",JSON.stringify(result));
  assert.deepEqual(table(client),[{address:gateway,mac:base.toLowerCase(),type:"dynamique"}]);
  assert.notEqual(table(client)[0].mac,reg.getAssetInterfaceMac(peer.assetId,peer.portId).toLowerCase());
 }
 const saved=h.exportState();assert.deepEqual(createAssembly({scenario,savedState:saved}).exportState(),saved);
});

test("APIPA : 237 clients du parc assemblé, unicité et restauration",()=>{
 const reg=createAssetRegistry(),switchProfile=reg.createProfile("Commutateur de charge").profile;
 for(const prefix of ["A","B"]){
  ok(reg.addPortGroup(switchProfile.id,{type:"ethernet-rj45",prefix,start:1,count:119}));
 }
 ok(reg.setProfileNetworkCapability(switchProfile.id,"ethernet-switching",true));
 const sw=reg.createAsset(switchProfile.id,{name:"SW charge"}).asset;
 const profile=reg.createProfile("PC de charge").profile;
 ok(reg.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 const hosts=Array.from({length:237},(_,i)=>{
  const {asset}=reg.createAsset(profile.id,{name:"PC "+i});
  const portId=asset.ports[0].id;
  ok(reg.setAssetInterfaceIpv4(asset.id,portId,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
  const {cable}=reg.createCable();
  ok(reg.connectCableEnd(cable.id,0,portId));ok(reg.connectCableEnd(cable.id,1,sw.ports[i].id));
  return {assetId:asset.id,portId};
 });
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"apipa-charge",scenarioVersion:"1",registry:reg.exportState()};
 const h=createAssembly({scenario});
 const assigned=new Set();
 for(const [i,{assetId,portId}] of hosts.entries()){
  const response=h.dispatch({commandVersion:1,id:"request-"+i,type:"network.dhcp.request",targetId:assetId,params:{portId}});
  assert.equal(response.status,"applied",JSON.stringify(response));
  assert.equal(response.result.dhcpStatus,"apipa");assert.equal(response.result.lease,null);
  const {address,prefix,gateway,dns}=response.result.configuration;
  const octets=address.split(".").map(Number);
  assert.equal(octets.length,4);assert.deepEqual(octets.slice(0,2),[169,254]);
  assert.ok(octets[2]>=1&&octets[2]<=254&&octets[3]>=0&&octets[3]<=255);
  assert.equal(prefix,16);assert.equal(gateway,null);assert.deepEqual(dns,[]);
  assert.equal(assigned.has(address),false,address);assigned.add(address);
 }
 assert.equal(assigned.size,237);
 const saved=h.exportState();
 assert.deepEqual(createAssembly({scenario,savedState:saved}).exportState(),saved);
});

test("INT-C12 · PC neuf, DHCP explicite et Ethernet/Wi-Fi indépendants",()=>{
 const reg=createAssetRegistry(),profile=reg.createProfile("Ordinateur").profile;
 ok(reg.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1,digits:1}));
 ok(reg.addPortGroup(profile.id,{type:"wifi",prefix:"WIFI",start:1,count:1,digits:1}));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"pc-neuf-ipv4",scenarioVersion:"1",registry:reg.exportState()};
 const h=createAssembly({scenario});
 let serial=0;
 const exec=(type,targetId,params)=>h.dispatch({commandVersion:1,id:String(++serial),type,targetId,params});
 assert.equal(exec("asset.create","registry",{profileId:profile.id,info:{name:"PC01"}}).status,"applied");
 const pc=h.query({type:"asset.list"}).assets[0];
 const [lan,wifi]=pc.ports;
 const interfaces=()=>h.query({type:"network.interfaces",targetId:pc.id}).interfaces;
 const request=port=>exec("network.dhcp.request",pc.id,{portId:port.id});
 const configure=port=>exec("network.ipv4.set",pc.id,{portId:port.id,configuration:{
  mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[],
 }});
 const fresh=h.exportState();
 assert.deepEqual(interfaces().map(p=>p.ipv4),[null,null]);
 assert.equal(h.query({type:"network.wifi.association",targetId:pc.id,portId:wifi.id}).success,false);
 assert.equal(request(lan).status,"rejected");
 assert.deepEqual(h.exportState(),fresh);
 assert.equal(configure(lan).status,"applied");
 assert.equal(configure(wifi).status,"applied");
 assert.deepEqual(interfaces().map(p=>[p.ipv4.mode,p.ipv4.address]),[["dhcp",null],["dhcp",null]]);
 const acquisition=request(lan);
 assert.equal(acquisition.result.dhcpStatus,"apipa");
 assert.match(acquisition.result.configuration.address,/^169\.254\./);
 assert.equal(acquisition.result.lease,null);
 const after=h.exportState();
 assert.equal(request(wifi).status,"rejected");
 assert.deepEqual(h.exportState(),after);
 assert.deepEqual(createAssembly({scenario,savedState:after}).exportState(),after);
});
