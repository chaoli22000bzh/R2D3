import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {observeAssemblyIp} from "../src/assembly-network-routing-v1.js";
import {createAssemblyAdminRegistry} from "../src/assembly-network-admin-v1.js";
import {createRouter,configureRouterPort} from "../src/router-interfaces-v1.js";
import {configureRemoteVpn,setRemoteVpnEnabled} from "../src/router-vpn-remote-v1.js";
import {configureSiteVpn} from "../src/router-vpn-site-v01.js";
import {setInterfaceIpHelper} from "../src/ip-helper-v1.js";
import {executeWindowsNetworkCommand} from "../src/assembly-windows-network-v1.js";
import {navigateAssemblyWeb} from "../src/assembly-web-browser-v27.js";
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
 for(const [r,peer,remoteNetwork] of [[a,"203.0.113.2","192.168.20.0"],[b,"203.0.113.1","192.168.10.0"]])assert.ok(configureSiteVpn(facade,r.id,{wanPortId:r.ports[0].id,lanPortId:r.ports[1].id,peerAddress:peer,remoteNetwork,remotePrefix:24,sharedKey:"exercice-site",enabled:true}).success);
 const common={type:"network.ping",sourceId:x.id,sourcePortId:x.ports[0].id,targetId:y.id,targetPortId:y.ports[0].id};
 const app={...common,type:"network.applicationReachability",service:"http"};
 assert.equal(cmd("network.setApplicationService",y.id,{portId:y.ports[0].id,service:"http",enabled:true}).status,"applied");
 assert.equal(h.query(q).success,true,JSON.stringify(h.query(q)));
 assert.equal(h.query(common).success,true);assert.equal(h.query(app).status,"reachable");
 let winSeq=0;
 const windows=command=>executeWindowsNetworkCommand({assembly:h,assetId:x.id,portId:x.ports[0].id,commandId:()=>"bk-site-"+(++winSeq),command});
 const p=windows("ping 192.168.20.2");assert.equal(p.success,true,p.output);assert.doesNotMatch(p.output,/Cache ARP non actualisé/i);
 const arp=windows("arp -a");assert.equal(arp.success,true,arp.output);assert.match(arp.output,/192\.168\.10\.1\b/);assert.doesNotMatch(arp.output,/192\.168\.20\.2\b/);
 const web=address=>navigateAssemblyWeb({assembly:h,assetId:x.id,portId:x.ports[0].id,address});
 assert.equal(web("http://192.168.20.2").success,true);
 assert.equal(web("https://192.168.20.2").success,false);
 assert.equal(web("http://192.168.20.2:8080").success,false);
 assert.equal(cmd("network.setApplicationService",y.id,{portId:y.ports[0].id,service:"http",enabled:false}).status,"applied");
 assert.equal(h.query(common).success,true);assert.equal(web("http://192.168.20.2").success,false);
 assert.equal(cmd("network.setApplicationService",y.id,{portId:y.ports[0].id,service:"http",enabled:true}).status,"applied");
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
 let winSeq=0;
 const windows=command=>executeWindowsNetworkCommand({assembly:h,assetId:client.id,portId:client.ports[0].id,commandId:()=>"bk-remote-"+(++winSeq),command});
 assert.match(windows("ipconfig /all").output,/Carte VPN nomade[\s\S]*DNS[^\n]*192\.168\.10\.2/);
 const ping=windows("ping 192.168.10.2");assert.equal(ping.success,true,ping.output);assert.doesNotMatch(ping.output,/Cache ARP non actualisé/i);
 assert.doesNotMatch(windows("arp -a").output,/192\.168\.10\.2\b/);
 assert.equal(cmd("network.setApplicationService",dns.id,{portId:dns.ports[0].id,service:"https",enabled:true}).status,"applied");
 const web=address=>navigateAssemblyWeb({assembly:h,assetId:client.id,portId:client.ports[0].id,address});
 assert.equal(web("https://srv.atelier.test").success,true);
 assert.equal(web("http://srv.atelier.test").success,false);
 assert.equal(cmd("network.vpn.remote.disconnect",client.id,{}).status,"applied");
 assert.doesNotMatch(windows("ipconfig /all").output,/Carte VPN nomade/);
 assert.equal(web("https://srv.atelier.test").success,false);
 assert.equal(lookup().status,"unavailable");
});
test("A2.5.3b DNS site à site : coupure WAN et rétablissement automatique",()=>{
 const f=fixture(),a=f.router("RTR-A","203.0.113.1","192.168.10.1"),b=f.router("RTR-B","203.0.113.2","192.168.20.1");
 const x=f.host("PC-A","192.168.10.2","192.168.10.1",["192.168.20.2"]),y=f.dnsHost("DNS-B","192.168.20.2","192.168.20.1");
 f.wire(x,0,a,1);const wan=f.wire(a,0,b,0);f.wire(y,0,b,1);
 const scenario=f.scenario(),h=createAssembly({scenario}),{cmd,facade}=commands(h);
 const lookup=()=>h.query({type:"network.dns.resolve",targetId:x.id,portId:x.ports[0].id,name:"srv.atelier.test"});
 assert.equal(lookup().status,"unavailable");
 for(const [r,peer,remoteNetwork] of [[a,"203.0.113.2","192.168.20.0"],[b,"203.0.113.1","192.168.10.0"]])assert.ok(configureSiteVpn(facade,r.id,{wanPortId:r.ports[0].id,lanPortId:r.ports[1].id,peerAddress:peer,remoteNetwork,remotePrefix:24,sharedKey:"exercice-site",enabled:true}).success);
 assert.equal(lookup().address,"192.168.20.2",JSON.stringify(lookup()));
 assert.equal(cmd("cable.detach",wan.id,{end:1}).status,"applied");assert.equal(lookup().status,"unavailable");
 assert.equal(cmd("cable.attach",wan.id,{end:1,portId:b.ports[0].id}).status,"applied");assert.equal(lookup().address,"192.168.20.2",JSON.stringify(lookup()));
});

test("A2.6.3 : IP Helper site à site, acquisition sans IPv4, interruption et renouvellement",()=>{
 const f=fixture(),a=f.router("RTR-A","203.0.113.1","192.168.10.1"),b=f.router("RTR-B","203.0.113.2","192.168.20.1");
 const x=f.host("PC-A","192.168.10.2","192.168.10.1");
 const p=f.r.createProfile("Serveur DHCP").profile;
 const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
 ok(f.r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));ok(f.r.setProfileNetworkCapability(p.id,"dhcp-server",true));
 const y=f.r.createAsset(p.id,{name:"DHCP-B"}).asset;
 const ip=(address,gateway)=>({mode:"static",status:"connected",address,prefix:24,gateway,dns:[]});
 ok(f.r.setAssetInterfaceIpv4(y.id,y.ports[0].id,ip("192.168.20.2","192.168.20.1")));
 ok(f.r.setAssetInterfaceIpv4(x.id,x.ports[0].id,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
 ok(f.r.setAssetDhcpServerConfig(y.id,{assetId:y.id,enabled:true,pools:[{id:"remote",start:"192.168.10.100",end:"192.168.10.110",prefix:24,gateway:"192.168.10.1",dns:[],leaseSeconds:3600}]}));
 ok(setInterfaceIpHelper(f.r,a.id,a.ports[1].id,"192.168.20.2",false));
 f.wire(x,0,a,1);const wan=f.wire(a,0,b,0);const serverCable=f.wire(y,0,b,1);
 const scenario=f.scenario();let h=createAssembly({scenario});
 let seq=0;const id=()=>"a263-"+(++seq);
 const cmd=(type,targetId,params)=>{const res=h.dispatch({commandVersion:1,id:id(),type,targetId,params});assert.equal(res.status,"applied",JSON.stringify(res));return res.result;};
 const facade=()=>createAssemblyAdminRegistry({assembly:h,commandId:id});
 const vpn=(r,peer,remoteNetwork,enabled=true)=>ok(configureSiteVpn(facade(),r.id,{wanPortId:r.ports[0].id,lanPortId:r.ports[1].id,peerAddress:peer,remoteNetwork,remotePrefix:24,sharedKey:"exercice-site",enabled}));
 const helper=enabled=>ok(setInterfaceIpHelper(facade(),a.id,a.ports[1].id,"192.168.20.2",enabled));
 const request=()=>cmd("network.dhcp.request",x.id,{portId:x.ports[0].id});
 const key=x.id+"/interface/"+x.ports[0].id,read=()=>h.exportState().modules.network;
 const noLease=()=>{const r=request();assert.equal(r.dhcpStatus,"apipa");assert.equal(r.lease,null);};
 vpn(a,"203.0.113.2","192.168.20.0");vpn(b,"203.0.113.1","192.168.10.0");
 noLease();helper(true);
 vpn(b,"203.0.113.1","192.168.10.0",false);noLease();
 vpn(b,"203.0.113.1","192.168.30.0");noLease();
 vpn(b,"203.0.113.1","192.168.10.0");
 cmd("network.ipv4.set",y.id,{portId:y.ports[0].id,configuration:ip("192.168.20.2","192.168.20.254")});noLease();
 cmd("network.ipv4.set",y.id,{portId:y.ports[0].id,configuration:ip("192.168.20.2","192.168.20.1")});
 cmd("cable.detach",serverCable.id,{end:1});noLease();
 cmd("cable.attach",serverCable.id,{end:1,portId:b.ports[1].id});
 cmd("cable.detach",wan.id,{end:1});noLease();
 cmd("cable.attach",wan.id,{end:1,portId:b.ports[0].id});
 const first=request();assert.equal(first.configuration.address,"192.168.10.100");assert.equal(first.configuration.gateway,"192.168.10.1");assert.equal(first.lease.serverId,y.id+"/dhcp-service");assert.equal(first.lease.poolId,"remote");
 const lease=structuredClone(read().objectsById[key].config.ipv4.lease);
 cmd("cable.detach",wan.id,{end:1});cmd("simulation.advanceTime","simulation-clock",{seconds:1800});
 assert.equal(read().runtime[key].dhcpLeasePhase,"t1-failed");assert.deepEqual(read().objectsById[key].config.ipv4.lease,lease);
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);
 cmd("cable.attach",wan.id,{end:1,portId:b.ports[0].id});cmd("simulation.advanceTime","simulation-clock",{seconds:1350});
 assert.equal(read().runtime[key].dhcpLeasePhase,"renewed-t2");assert.equal(read().objectsById[key].config.ipv4.address,"192.168.10.100");
 assert.equal(read().objectsById[key].config.ipv4.lease.start,3150);
 const ping={type:"network.ping",sourceId:x.id,sourcePortId:x.ports[0].id,targetId:y.id,targetPortId:y.ports[0].id};
 assert.equal(h.query(ping).success,true);
 const restored=h.exportState();assert.deepEqual(createAssembly({scenario,savedState:restored}).exportState(),restored);
});

test("A2.6.3 nomade : coupure physique temporaire et reprise de la même session",()=>{
 const f=fixture(),a=f.router("RTR","203.0.113.1","192.168.10.1"),client=f.host("EXT","203.0.113.2","203.0.113.1"),server=f.host("SRV","192.168.10.2","192.168.10.1");
 const wan=f.wire(client,0,a,0);f.wire(server,0,a,1);
 const scenario=f.scenario(),h=createAssembly({scenario}),{cmd,facade}=commands(h);
 const cfg={wanPortId:a.ports[0].id,lanPortId:a.ports[1].id,vpnNetwork:"10.10.10.0",vpnPrefix:24,username:"julie",password:"test",enabled:true};
 assert.ok(configureRemoteVpn(facade,a.id,cfg).success);
 const status=()=>h.query({type:"network.vpn.remote.status",clientId:client.id});
 const ping=()=>h.query({type:"network.vpn.remote.ping",clientId:client.id,targetId:server.id,targetPortId:server.ports[0].id});
 const common=()=>h.query({type:"network.ping",sourceId:client.id,sourcePortId:client.ports[0].id,targetId:server.id,targetPortId:server.ports[0].id});
 const app=()=>h.query({type:"network.applicationReachability",sourceId:client.id,sourcePortId:client.ports[0].id,targetId:server.id,targetPortId:server.ports[0].id,service:"https"});
 const applied=(type,targetId,params)=>{const r=cmd(type,targetId,params);assert.equal(r.status,"applied",JSON.stringify(r));return r;};
 applied("network.setApplicationService",server.id,{portId:server.ports[0].id,service:"https",enabled:true});
 assert.equal(status().connected,false);assert.equal(ping().success,false);assert.equal(common().success,false);assert.notEqual(app().status,"reachable");
 applied("network.vpn.remote.connect",client.id,{routerId:a.id,clientPortId:client.ports[0].id,serverAddress:"203.0.113.1",username:"julie",password:"test"});
 assert.equal(status().connected,true);
 const session=structuredClone(status().session);
 assert.equal(ping().success,true);assert.equal(common().success,true);assert.equal(app().status,"reachable");
 applied("cable.detach",wan.id,{end:1});
 const cut=h.exportState();
 assert.equal(status().connected,false);assert.equal(ping().success,false);assert.equal(common().success,false);assert.notEqual(app().status,"reachable");
 assert.deepEqual(h.exportState(),cut);
 applied("cable.attach",wan.id,{end:1,portId:a.ports[0].id});
 const recovered=h.exportState();
 assert.equal(status().connected,true);assert.deepEqual(status().session,session);
 assert.equal(ping().success,true);assert.equal(common().success,true);assert.equal(app().status,"reachable");assert.deepEqual(h.exportState(),recovered);
 // Une révocation pendant une coupure ne doit pas être annulée par le retour physique.
 applied("cable.detach",wan.id,{end:1});
 assert.ok(setRemoteVpnEnabled(facade,a.id,false).success);
 assert.ok(setRemoteVpnEnabled(facade,a.id,true).success);
 applied("cable.attach",wan.id,{end:1,portId:a.ports[0].id});
 assert.equal(status().connected,false);assert.equal(ping().success,false);assert.equal(common().success,false);assert.notEqual(app().status,"reachable");
});

test("AUD-003/014 : VPN requis sans repli LAN, réseau homonyme isolé non concerné",()=>{
 const f=fixture(),a=f.router("RTR-A","203.0.113.1","192.168.10.1"),b=f.router("RTR-B","203.0.113.2","192.168.20.1"),
  c=f.router("RTR-ISOLE","203.0.113.3","192.168.10.1");
 const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
 for(const router of [a,c])ok(configureRouterPort(f.r,router.id,router.ports[2].id,{role:"lan",mode:"static",address:"192.168.20.1",prefix:24}));
 const x=f.host("PC-A","192.168.10.2","192.168.10.1",["192.168.20.2"]),y=f.dnsHost("DNS-B","192.168.20.2","192.168.20.1");
 const src=f.wire(x,0,a,1),dst=f.wire(y,0,a,2),wan=f.wire(a,0,b,0);
 const h=createAssembly({scenario:f.scenario()}),{cmd,facade}=commands(h);
 const applied=(type,targetId,params)=>{const r=cmd(type,targetId,params);assert.equal(r.status,"applied",JSON.stringify(r));};
 applied("network.setApplicationService",y.id,{portId:y.ports[0].id,service:"http",enabled:true});
 const endpoints={sourceId:x.id,sourcePortId:x.ports[0].id,targetId:y.id,targetPortId:y.ports[0].id};
 const ping=()=>h.query({type:"network.ping",...endpoints});
 const app=()=>h.query({type:"network.applicationReachability",...endpoints,service:"http"});
 const dns=()=>h.query({type:"network.dns.resolve",targetId:x.id,portId:x.ports[0].id,name:"srv.atelier.test"});
 const reachable=()=>{const p=ping(),d=dns(),s=app();assert.equal(p.success,true,JSON.stringify(p));assert.equal(d.address,"192.168.20.2",JSON.stringify(d));assert.equal(s.status,"reachable",JSON.stringify(s));};
 const blocked=()=>{const p=ping(),d=dns(),s=app();assert.equal(p.success,false,JSON.stringify(p));assert.equal(d.status,"unavailable",JSON.stringify(d));assert.notEqual(s.status,"reachable",JSON.stringify(s));};
 const direct=()=>{
  const mapping=h.query({type:"network.projection"}).mapping;
  const registry=createAssetRegistry(h.exportState().modules.registry);
  const source=mapping.find(m=>m.assetId===x.id&&m.portId===x.ports[0].id);
  const target=mapping.find(m=>m.assetId===y.id&&m.portId===y.ports[0].id);
  const result=observeAssemblyIp(registry,source,target);
  assert.equal(result.success,true,JSON.stringify(result));
 };
 const vpn=(router,peer,remote,enabled,key="audit-key")=>ok(configureSiteVpn(facade,router.id,{wanPortId:router.ports[0].id,lanPortId:router.ports[1].id,peerAddress:peer,remoteNetwork:remote,remotePrefix:24,enabled,sharedKey:key}));
 const configureA=(enabled,peer="203.0.113.2",key="audit-key")=>vpn(a,peer,"192.168.20.0",enabled,key);
 const configureB=(enabled,key="audit-key")=>vpn(b,"203.0.113.1","192.168.10.0",enabled,key);
 const move=(cable,portId)=>{applied("cable.detach",cable.id,{end:1});applied("cable.attach",cable.id,{end:1,portId});};
 // Route LAN réelle, démontrée avant de déclarer le préfixe distant protégé.
 direct();reachable();
 configureA(false);configureB(false);
 // Le routage élémentaire est toujours possible, mais le chemin commun ne doit pas y revenir.
 direct();blocked();
 configureA(true);configureB(true);direct();blocked();
 // Même serveur, même IPv4, cette fois raccordé au LAN distant effectif.
 move(dst,b.ports[1].id);reachable();
 configureA(false);blocked();configureA(true);reachable();
 configureB(true,"wrong-key");blocked();configureB(true);reachable();
 configureA(true,"203.0.113.99");blocked();configureA(true);reachable();
 applied("cable.detach",wan.id,{end:1});blocked();
 applied("cable.attach",wan.id,{end:1,portId:b.ports[0].id});reachable();
 // La route LAN concurrente redevient possible au niveau élémentaire.
 move(dst,a.ports[2].id);configureA(false);direct();blocked();
 // Un réseau isolé réutilisant ces préfixes et passerelles ne dépend pas du VPN de A.
 move(src,c.ports[1].id);move(dst,c.ports[2].id);direct();reachable();
});

test("V26 : retrait du client VPN après refus câblé, sans révocation du second client",()=>{
 const f=fixture(),router=f.router("RTR","203.0.113.1","192.168.10.1");
 const client=f.host("EXT1","203.0.113.2","203.0.113.1");
 const other=f.host("EXT2","203.0.113.3","203.0.113.1");
 const profile=f.r.createProfile("Switch simple").profile;
 assert.ok(f.r.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:3}).success);
 assert.ok(f.r.setProfileNetworkCapability(profile.id,"ethernet-switching",true).success);
 const sw=f.r.createAsset(profile.id,{name:"SW"}).asset;
 f.wire(router,0,sw,0);
 const cable=f.wire(client,0,sw,1);
 f.wire(other,0,sw,2);
 const h=createAssembly({scenario:f.scenario()}),{cmd,facade}=commands(h);
 const cfg={wanPortId:router.ports[0].id,lanPortId:router.ports[1].id,vpnNetwork:"10.10.10.0",vpnPrefix:24,accounts:[{username:"julie",password:"test",enabled:true},{username:"noa",password:"test",enabled:true}],enabled:true};
 assert.ok(configureRemoteVpn(facade,router.id,cfg).success);
 for(const device of [client,other]){
  const result=cmd("network.vpn.remote.connect",device.id,{routerId:router.id,clientPortId:device.ports[0].id,serverAddress:"203.0.113.1",username:device===client?"julie":"noa",password:"test"});
  assert.equal(result.status,"applied",JSON.stringify(result));
 }
 const status=device=>h.query({type:"network.vpn.remote.status",clientId:device.id});
 assert.equal(cmd("asset.remove",client.id,{}).code,"asset_connected");
 assert.equal(status(client).connected,true);
 assert.equal(cmd("cable.detach",cable.id,{end:0}).status,"applied");
 assert.equal(cmd("asset.remove",client.id,{}).status,"applied");
 assert.equal(status(client).code,"disconnected");
 assert.equal(status(other).connected,true);
});
