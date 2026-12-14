import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,restoreAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {createAssemblyAdminRegistry} from "../src/assembly-network-admin-v1.js";
import {createRouter,configureRouterPort} from "../src/router-interfaces-v1.js";
import {upsertSiteVpn} from "../src/router-vpn-site-v01.js";
import {setInterfaceIpHelper} from "../src/ip-helper-v1.js";
import {configureRouterDhcp} from "../src/router-dhcp-service-v1.js";
import {configureSwitchDhcp} from "../src/switch-dhcp-service-v1.js";
import {setSwitchVlanInterface,setSwitchInterVlanRouting} from "../src/inter-vlan-routing-v1.js";
const ok=r=>{assert.equal(r.success,true,JSON.stringify(r));return r};
const pool=(n,local)=>({id:"site-"+n,...local,start:"192.168."+n+".100",end:"192.168."+n+".199",prefix:24,gateway:"192.168."+n+".1",dns:[],leaseSeconds:3600});
function fixture(kind){
 const r=createAssetRegistry(),routers=[],clients=[],wanCables=[];
 const profile=(name,count,caps)=>{const p=ok(r.createProfile(name)).profile;ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count}));for(const c of caps)ok(r.setProfileNetworkCapability(p.id,c,true));return p};
 const swProfile=profile("WAN Ethernet de test",4,["ethernet-switching"]),wan=ok(r.createAsset(swProfile.id,{name:"WAN"})).asset,pcProfile=profile("PC DHCP",1,[]);
 const wire=(p,q)=>{const c=ok(r.createCable()).cable;ok(r.connectCableEnd(c.id,0,p.id));ok(r.connectCableEnd(c.id,1,q.id));return c};
 for(const [i,n] of [10,20,30].entries()){
  const rt=ok(createRouter(r,{name:"RTR-"+n})).asset;
  ok(configureRouterPort(r,rt.id,rt.ports[0].id,{role:"wan",mode:"static",address:"203.0.113."+(i+1),prefix:24}));
  ok(configureRouterPort(r,rt.id,rt.ports[1].id,{role:"lan",mode:"static",address:"192.168."+n+".1",prefix:24}));
  routers.push(rt);wanCables.push(wire(rt.ports[0],wan.ports[i]));
  const pc=ok(r.createAsset(pcProfile.id,{name:"PC-"+n})).asset;
  ok(r.setAssetInterfaceIpv4(pc.id,pc.ports[0].id,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
  clients.push(pc);
  if(i<2||kind==="router")wire(pc.ports[0],rt.ports[1]);
 }
 const network=i=>({network:"192.168."+[10,20,30][i]+".0",prefix:24});
 for(let i=0;i<3;i++)for(let j=0;j<3;j++)if(i!==j){
  const rt=routers[i];ok(upsertSiteVpn(r,rt.id,{wanPortId:rt.ports[0].id,lanPortIds:[rt.ports[1].id],peerAddress:"203.0.113."+(j+1),localNetworks:[network(i)],remoteNetworks:[network(j)],sharedKey:"mesh-"+Math.min(i,j)+Math.max(i,j),enabled:true}));
 }
 const central=routers[2];let server=central,address="192.168.30.1";
 if(kind==="router"){
  ok(configureRouterDhcp(r,central.id,{enabled:true,pools:[pool(30,{portId:central.ports[1].id}),pool(10,{scope:"remote"}),pool(20,{scope:"remote"})]}));
 }else{
  const p=profile("Switch L3",4,["ethernet-switching","vlan","inter-vlan-routing","dhcp-server","ip-helper"]);
  server=ok(r.createAsset(p.id,{name:"SW-DHCP"})).asset;
  ok(setSwitchVlanInterface(r,server.id,1,"192.168.30.2",24));ok(setSwitchInterVlanRouting(r,server.id,true));
  const routing=r.getAsset(server.id).routingConfig;
  ok(r.setAssetRoutingConfig(server.id,{...routing,vpnUplink:{vlan:1,nextHop:"192.168.30.1",networks:[network(0),network(1)]}}));
  wire(central.ports[1],server.ports[0]);wire(clients[2].ports[0],server.ports[1]);
  ok(configureSwitchDhcp(r,server.id,{enabled:true,pools:[{...pool(30,{vlanNumber:1}),gateway:"192.168.30.2"},pool(10,{scope:"remote"}),pool(20,{scope:"remote"})]}));
  address="192.168.30.2";
 }
 for(const rt of routers.slice(0,2))ok(setInterfaceIpHelper(r,rt.id,rt.ports[1].id,address,true));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"dhc-r2-"+kind,scenarioVersion:"1",registry:r.exportState()};
 return {r,routers,clients,server,wanCables,scenario,address};
}
for(const kind of ["router","switch"])test("DHC-R2-01 : DHCP "+kind+" local et deux réseaux distants via VPN maillé",()=>{
 const f=fixture(kind);assert.deepEqual(restoreAssetRegistry(f.r.exportState()).exportState(),f.r.exportState());
 let h=createAssembly({scenario:f.scenario}),seq=0;
 const cmd=(type,targetId,params)=>{const res=h.dispatch({commandVersion:1,id:"dhc-r2-"+(++seq),type,targetId,params});assert.equal(res.status,"applied",JSON.stringify(res));return res.result;};
 const facade=()=>createAssemblyAdminRegistry({assembly:h,commandId:()=>"dhc-admin-"+(++seq)});
 const request=i=>cmd("network.dhcp.request",f.clients[i].id,{portId:f.clients[i].ports[0].id});
 for(const [i,n] of [10,20,30].entries()){
  const result=request(i);
  assert.equal(result.dhcpStatus,"lease",JSON.stringify(result));
  assert.equal(result.configuration.address,"192.168."+n+".100");
  assert.equal(result.configuration.gateway,"192.168."+n+"."+(i===2&&kind==="switch"?2:1));
  assert.equal(result.lease.serverId,i===2&&kind==="router"?f.server.id+"/interface/"+f.server.ports[1].id:f.server.id+"/dhcp-service");
  assert.equal(result.lease.poolId,"site-"+n);
 }
 const cfg=h.query({type:"asset.get",targetId:f.server.id}).asset.dhcpServerConfig;
 const configure=kind==="router"?configureRouterDhcp:configureSwitchDhcp;
 // Stop service, without resetting already valid leases.
 ok(configure(facade(),f.server.id,{...cfg,enabled:false}));assert.equal(request(0).dhcpStatus,"lease-retained");
 ok(configure(facade(),f.server.id,{...cfg,enabled:true}));assert.equal(request(0).dhcpStatus,"lease");
 cmd("cable.detach",f.wanCables[0].id,{end:0});assert.equal(request(0).dhcpStatus,"lease-retained");assert.equal(request(1).dhcpStatus,"lease");
 cmd("network.dhcp.release",f.clients[0].id,{portId:f.clients[0].ports[0].id});
 assert.equal(request(0).dhcpStatus,"apipa");
 const saved=h.exportState();h=createAssembly({scenario:f.scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);
 cmd("cable.attach",f.wanCables[0].id,{end:0,portId:f.routers[0].ports[0].id});assert.equal(request(0).configuration.address,"192.168.10.100");
 cmd("simulation.advanceTime","simulation-clock",{seconds:1800});
 assert.equal(h.exportState().modules.network.runtime[f.clients[0].id+"/interface/"+f.clients[0].ports[0].id].dhcpLeasePhase,"renewed-t1");
 const final=h.exportState();assert.deepEqual(createAssembly({scenario:f.scenario,savedState:final}).exportState(),final);
});
test("DHC-R2-01 : refus atomique d'une étendue distante liée à un port ou VLAN",()=>{
 for(const kind of ["router","switch"]){const f=fixture(kind),cfg=f.r.getAsset(f.server.id).dhcpServerConfig,before=f.r.exportState();
  const configure=kind==="router"?configureRouterDhcp:configureSwitchDhcp;
  const remote=cfg.pools.find(p=>p.scope==="remote");
  assert.equal(configure(f.r,f.server.id,{enabled:true,pools:[{...remote,...(kind==="router"?{portId:f.server.ports[1].id}:{vlanNumber:1})}]}).success,false);
  assert.deepEqual(f.r.exportState(),before);
 }
});
