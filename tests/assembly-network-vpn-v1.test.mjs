import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {createAssemblyAdminRegistry} from "../src/assembly-network-admin-v1.js";
import {createRouter,configureRouterPort} from "../src/router-interfaces-v1.js";
import {configureRemoteVpn,setRemoteVpnEnabled} from "../src/router-vpn-remote-v1.js";
import {configureSiteVpn} from "../src/router-vpn-site-v01.js";
function fixture(){
 const r=createAssetRegistry(),p=r.createProfile("Ordinateur").profile;
 assert.ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}).success);
 const router=(name,wan,lan)=>{
  const a=createRouter(r,{name}).asset;
  for(const [i,role,address] of [[0,"wan",wan],[1,"lan",lan]])assert.ok(configureRouterPort(r,a.id,a.ports[i].id,{role,mode:"static",address,prefix:24}).success);
  return a;
 };
 const host=(name,address,gateway,dns=[])=>{
  const a=r.createAsset(p.id,{name}).asset;
  assert.ok(r.setAssetInterfaceIpv4(a.id,a.ports[0].id,{mode:"static",status:"connected",address,prefix:24,gateway,dns}).success);
  return a;
 };
 const wire=(a,i,b,j)=>{
  const c=r.createCable().cable;
  assert.ok(r.connectCableEnd(c.id,0,a.ports[i].id).success);
  assert.ok(r.connectCableEnd(c.id,1,b.ports[j].id).success);
  return c;
 };
 const dnsHost=(name,address,gateway)=>{const a=r.createProfile("DNS").profile;assert.ok(r.addPortGroup(a.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}).success);assert.ok(r.setProfileNetworkCapability(a.id,"dns-server",true).success);const b=r.createAsset(a.id,{name}).asset;assert.ok(r.setAssetInterfaceIpv4(b.id,b.ports[0].id,{mode:"static",status:"connected",address,prefix:24,gateway,dns:[]}).success);assert.ok(r.setAssetDnsServerConfig(b.id,{assetId:b.id,enabled:true,zones:[{domain:"atelier.test",records:[{name:"srv.atelier.test",type:"A",value:address}]}]}).success);return b;};
 const scenario=()=>({format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a253-vpn",scenarioVersion:"1",registry:r.exportState()});
 return {r,router,host,dnsHost,wire,scenario};
}
function commands(h){
 let n=0;
 const id=()=>"vpn-"+(++n);
 const cmd=(type,targetId,params)=>h.dispatch({commandVersion:1,id:id(),type,targetId,params});
 return {cmd,facade:createAssemblyAdminRegistry({assembly:h,commandId:id})};
}
test("A2.5.3 nomade : configuration, authentification, session volatile et révocation",()=>{
 const f=fixture(),a=f.router("RTR","203.0.113.1","192.168.10.1"),client=f.host("EXT","203.0.113.2","203.0.113.1"),server=f.host("SRV","192.168.10.2","192.168.10.1");
 f.wire(client,0,a,0);f.wire(server,0,a,1);
 const scenario=f.scenario(),h=createAssembly({scenario}),{cmd,facade}=commands(h);
 const cfg={wanPortId:a.ports[0].id,lanPortId:a.ports[1].id,vpnNetwork:"10.10.10.0",vpnPrefix:24,username:"julie",password:"test",enabled:true};
 assert.ok(configureRemoteVpn(facade,a.id,cfg).success);
 const connect=password=>cmd("network.vpn.remote.connect",client.id,{routerId:a.id,clientPortId:client.ports[0].id,serverAddress:"203.0.113.1",username:"julie",password});
 const ping=()=>h.query({type:"network.vpn.remote.ping",clientId:client.id,targetId:server.id,targetPortId:server.ports[0].id});
 assert.equal(ping().success,false);assert.equal(connect("wrong").status,"rejected");
 const app=()=>h.query({type:"network.applicationReachability",sourceId:client.id,sourcePortId:client.ports[0].id,targetId:server.id,targetPortId:server.ports[0].id,service:"https"});
 assert.equal(cmd("network.setApplicationService",server.id,{portId:server.ports[0].id,service:"https",enabled:true}).status,"applied");
 assert.notEqual(app().status,"reachable");
 assert.equal(connect("test").status,"applied");assert.equal(ping().success,true,JSON.stringify(ping()));
 assert.equal(app().status,"reachable");
 assert.equal(cmd("network.setApplicationService",server.id,{portId:server.ports[0].id,service:"https",enabled:false}).status,"applied");
 assert.equal(app().status,"unreachable");
 assert.equal(cmd("network.setApplicationService",server.id,{portId:server.ports[0].id,service:"https",enabled:true}).status,"applied");
 const saved=h.exportState();assert.equal(createAssembly({scenario,savedState:saved}).query({type:"network.vpn.remote.status",clientId:client.id}).connected,false);
 assert.ok(setRemoteVpnEnabled(facade,a.id,false).success);assert.equal(ping().success,false);assert.notEqual(app().status,"reachable");
 assert.ok(setRemoteVpnEnabled(facade,a.id,true).success);assert.equal(ping().success,false);
 assert.equal(connect("test").status,"applied");assert.equal(ping().success,true);
 assert.equal(cmd("network.vpn.remote.disconnect",client.id,{}).status,"applied");assert.equal(ping().success,false);
});
test("A2.5.3 site à site : coupure WAN, reprise automatique et restauration",()=>{
 const f=fixture(),a=f.router("RTR-A","203.0.113.1","192.168.10.1"),b=f.router("RTR-B","203.0.113.2","192.168.20.1");
 const x=f.host("PC-A","192.168.10.2","192.168.10.1"),y=f.host("PC-B","192.168.20.2","192.168.20.1");
 f.wire(x,0,a,1);const wan=f.wire(a,0,b,0);f.wire(y,0,b,1);
 const scenario=f.scenario(),h=createAssembly({scenario}),{cmd,facade}=commands(h);
 const q={type:"network.vpn.site.ping",routerAId:a.id,routerBId:b.id,sourceId:x.id,sourcePortId:x.ports[0].id,targetId:y.id,targetPortId:y.ports[0].id};
 assert.equal(h.query(q).success,false);
 for(const [r,peer,remoteNetwork] of [[a,"203.0.113.2","192.168.20.0"],[b,"203.0.113.1","192.168.10.0"]])assert.ok(configureSiteVpn(facade,r.id,{wanPortId:r.ports[0].id,lanPortId:r.ports[1].id,peerAddress:peer,remoteNetwork,remotePrefix:24,enabled:true}).success);
 const common={type:"network.ping",sourceId:x.id,sourcePortId:x.ports[0].id,targetId:y.id,targetPortId:y.ports[0].id};
 const app={...common,type:"network.applicationReachability",service:"http"};
 assert.equal(cmd("network.setApplicationService",y.id,{portId:y.ports[0].id,service:"http",enabled:true}).status,"applied");
 assert.equal(h.query(q).success,true,JSON.stringify(h.query(q)));
 assert.equal(h.query(common).success,true);assert.equal(h.query(app).status,"reachable");
 assert.equal(cmd("cable.detach",wan.id,{end:1}).status,"applied");assert.equal(h.query(q).success,false);assert.equal(h.query(common).success,false);assert.notEqual(h.query(app).status,"reachable");
 assert.equal(cmd("cable.attach",wan.id,{end:1,portId:b.ports[0].id}).status,"applied");assert.equal(h.query(q).success,true);
 const saved=h.exportState();assert.equal(createAssembly({scenario,savedState:saved}).query(q).success,true);assert.deepEqual(h.exportState(),saved);
});

test("A2.5.3b DNS nomade : DNS poussé, résolution réelle et déconnexion",()=>{
 const f=fixture(),a=f.router("RTR","203.0.113.1","192.168.10.1"),client=f.host("EXT","203.0.113.2","203.0.113.1"),dns=f.dnsHost("DNS","192.168.10.2","192.168.10.1");
 f.wire(client,0,a,0);f.wire(dns,0,a,1);
 const scenario=f.scenario(),h=createAssembly({scenario}),{cmd,facade}=commands(h);
 const cfg={wanPortId:a.ports[0].id,lanPortId:a.ports[1].id,vpnNetwork:"10.10.10.0",vpnPrefix:24,username:"julie",password:"test",enabled:true,dnsServers:["192.168.10.2"]};
 assert.ok(configureRemoteVpn(facade,a.id,cfg).success);
 const lookup=()=>h.query({type:"network.dns.resolve",targetId:client.id,portId:client.ports[0].id,name:"srv.atelier.test"});
 assert.equal(lookup().status,"unavailable");
 assert.equal(cmd("network.vpn.remote.connect",client.id,{routerId:a.id,clientPortId:client.ports[0].id,serverAddress:"203.0.113.1",username:"julie",password:"test"}).status,"applied");
 assert.equal(lookup().address,"192.168.10.2",JSON.stringify(lookup()));
 assert.equal(cmd("network.vpn.remote.disconnect",client.id,{}).status,"applied");
 assert.equal(lookup().status,"unavailable");
});
test("A2.5.3b DNS site à site : coupure WAN et rétablissement automatique",()=>{
 const f=fixture(),a=f.router("RTR-A","203.0.113.1","192.168.10.1"),b=f.router("RTR-B","203.0.113.2","192.168.20.1");
 const x=f.host("PC-A","192.168.10.2","192.168.10.1",["192.168.20.2"]),y=f.dnsHost("DNS-B","192.168.20.2","192.168.20.1");
 f.wire(x,0,a,1);const wan=f.wire(a,0,b,0);f.wire(y,0,b,1);
 const scenario=f.scenario(),h=createAssembly({scenario}),{cmd,facade}=commands(h);
 const lookup=()=>h.query({type:"network.dns.resolve",targetId:x.id,portId:x.ports[0].id,name:"srv.atelier.test"});
 assert.equal(lookup().status,"unavailable");
 for(const [r,peer,remoteNetwork] of [[a,"203.0.113.2","192.168.20.0"],[b,"203.0.113.1","192.168.10.0"]])assert.ok(configureSiteVpn(facade,r.id,{wanPortId:r.ports[0].id,lanPortId:r.ports[1].id,peerAddress:peer,remoteNetwork,remotePrefix:24,enabled:true}).success);
 assert.equal(lookup().address,"192.168.20.2",JSON.stringify(lookup()));
 assert.equal(cmd("cable.detach",wan.id,{end:1}).status,"applied");assert.equal(lookup().status,"unavailable");
 assert.equal(cmd("cable.attach",wan.id,{end:1,portId:b.ports[0].id}).status,"applied");assert.equal(lookup().address,"192.168.20.2",JSON.stringify(lookup()));
});
