import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createRouter,configureRouterPort} from "../src/router-interfaces-v1.js";
import {setInterfaceIpHelper} from "../src/ip-helper-v1.js";
import {configureRouterDhcp} from "../src/router-dhcp-service-v1.js";
import {createAssembly} from "../src/assembly-v1.js";
import {createEngine} from "../src/r2d3-core.js";
import {requestDirectDhcpCandidate,observeDirectDhcp} from "../src/assembly-network-dhcp-v1.js";
import {projectAssemblyNetwork,interfaceObjectId,interfaceMacAddress} from "../src/assembly-network-projection-v1.js";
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
 const before=h.exportState();
 const bad=h.dispatch({commandVersion:1,id:"invalid",type:"network.dhcp.configure",targetId:f.rt.id,params:{configuration:{assetId:f.rt.id,enabled:true,pools:[]}}});
 assert.equal(bad.status,"rejected");assert.deepEqual(h.exportState(),before);
});

test("A2.3.5b : migration V1 et projection historique A2.2 V2 avec routeur DHCP",()=>{
 const f=fixture(),scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a235migration",scenarioVersion:"1",registry:f.reg.exportState()};
 const a=createAssembly({scenario});
 const cmd={commandVersion:1,id:"rename",type:"asset.update",targetId:f.pc.id,params:{info:{name:"PC-migre"}}};
 assert.equal(a.dispatch(cmd).status,"applied");
 const expected=a.exportState(),old=structuredClone(expected);
 const routerKey=interfaceObjectId(f.rt.id,f.rt.ports[1].id);
 delete old.modules.network.objectsById[routerKey].config.dhcpPools;
 delete old.modules.network.objectsById[routerKey].config.dhcpEnabled;
 for(const o of Object.values(old.modules.network.objectsById))delete o.config.macAddress;
 assert.deepEqual(createAssembly({scenario,savedState:old}).exportState(),expected);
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

test("A2.3.7b : MAC stable par interface, réservation, exclusion et migration V2",()=>{
 const f=fixture(),mac=interfaceMacAddress(f.lan.id),other=interfaceMacAddress(f.lan2.id);
 assert.notEqual(mac,other);assert.match(mac,/^02-00-01-(?:[0-9A-F]{2}-){2}[0-9A-F]{2}$/);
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
 h=createAssembly({scenario,savedState:old});assert.deepEqual(h.exportState(),saved);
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
