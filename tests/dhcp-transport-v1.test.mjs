import test from "node:test";
import assert from "node:assert/strict";
import {createEngine,restoreEngine} from "../src/r2d3-core.js";
test("Transport DHCP dédié : bail et T1 sans créer de continuité Ethernet",()=>{
 const scenario={format:"r2d3-scenario",schemaVersion:1,scenarioId:"dhcp-transport",scenarioVersion:"1",capabilities:{network:true},
  objects:[
   {id:"pc",name:"PC",kind:"pc",ports:[{id:"p",type:"rj45"}],config:{ipv4:{mode:"dhcp",interfaceId:"p",address:null,prefix:null,lease:null},networkOptions:{gateway:null,dns:[]}}},
   {id:"srv",name:"Serveur",kind:"dhcp-server",ports:[{id:"s",type:"rj45"}],config:{ipv4:{mode:"static",interfaceId:"s",address:"192.168.20.2",prefix:24},dhcpEnabled:true,dhcpPools:[{id:"remote",start:"192.168.10.100",end:"192.168.10.110",prefix:24,gateway:"192.168.10.1",dns:[],leaseSeconds:3600}]}}
  ],links:[]};
 let reachable=true;
 const options={observeDhcpReachability:({clientId,serverId,poolId})=>reachable&&clientId==="pc"&&serverId==="srv"&&poolId==="remote"};
 const request={commandVersion:1,id:"1",type:"dhcp.request",targetId:"pc",params:{serverId:"srv",poolId:"remote"}};
 const legacy=createEngine(scenario);assert.equal(legacy.dispatch(request).status,"applied");assert.equal(legacy.getSnapshot().runtime.pc.dhcpStatus,"apipa");
 let e=createEngine(scenario,options);assert.equal(e.dispatch(request).status,"applied");
 assert.equal(e.getSnapshot().objectsById.pc.config.ipv4.address,"192.168.10.100");
 assert.equal(Object.keys(e.getSnapshot().linksById).length,0);
 e=restoreEngine(scenario,e.exportState(),options);
 const tick=(id,seconds)=>assert.equal(e.dispatch({commandVersion:1,id,type:"simulation.advanceTime",targetId:"simulation-clock",params:{seconds}}).status,"applied");
 tick("2",1800);assert.equal(e.getSnapshot().runtime.pc.dhcpLeasePhase,"renewed-t1");
 reachable=false;tick("3",1800);assert.equal(e.getSnapshot().runtime.pc.dhcpLeasePhase,"t1-failed");
 tick("4",1800);assert.equal(e.getSnapshot().runtime.pc.dhcpLeasePhase,"expired-apipa");
});
