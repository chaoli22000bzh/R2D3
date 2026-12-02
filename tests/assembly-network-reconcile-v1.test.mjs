import test from "node:test";
import assert from "node:assert/strict";
import {createEngine,restoreEngine} from "../src/r2d3-core.js";
import {reconcileAssemblyNetwork} from "../src/assembly-network-reconcile-v1.js";
const pc=(id,mode="dhcp",address=null)=>({id,assetId:id,kind:"network-interface",name:id,ports:[{id:"lan",type:"rj45"}],config:{macAddress:id==="client"?"02-00-00-00-00-01":"02-00-00-00-00-02",ipv4:mode==="dhcp"?{mode,address:null,prefix:null,lease:null,interfaceId:"lan"}:{mode,address,prefix:24,interfaceId:"lan"},networkOptions:{gateway:null,dns:[]}}});
const server=pc("server","static","192.168.10.1");
server.config.dhcpEnabled=true;
server.config.dhcpPool={start:"192.168.10.100",end:"192.168.10.110",prefix:24,gateway:null,dns:["192.168.10.1"],leaseSeconds:600};
server.config.dnsEnabled=true;
server.config.dnsZone={domain:"example.test",records:[{name:"host.example.test",type:"A",value:"192.168.10.1"}]};
const scenario={format:"r2d3-scenario",schemaVersion:1,scenarioId:"a22-reconcile",scenarioVersion:"1.0.0",capabilities:{network:true},objects:[pc("client"),server],links:[{id:"cable-1",connected:true,endpoints:[{objectId:"client",portId:"lan"},{objectId:"server",portId:"lan"}]}]};
const run=(engine,i,type,targetId,params)=>assert.equal(engine.dispatch({commandVersion:1,id:String(i),type,targetId,params}).status,"applied");
function fixture(){
 const engine=createEngine(scenario);
 run(engine,1,"dhcp.request","client",{serverId:"server"});
 run(engine,2,"dns.clientResolve","client",{name:"host.example.test"});
 run(engine,3,"network.arpLearn","client",{peerId:"server"});
 run(engine,4,"simulation.advanceTime","simulation-clock",{seconds:10});
 return engine.exportState();
}
test("A2.2.3 - ajout indépendant conserve bail, DNS, ARP, horloge et historique",()=>{
 const before=fixture(),nextScenario={...scenario,objects:[...scenario.objects,pc("new")]};
 assert.equal(before.objectsById.client.config.ipv4.address,"192.168.10.100");
 assert.ok(Object.keys(before.domainState.dnsCaches.client).length);
 assert.ok(before.domainState.arpCaches.client.length);
 const next=reconcileAssemblyNetwork({previousScenario:scenario,previousState:before,nextScenario});
 assert.deepEqual(next.objectsById.client,before.objectsById.client);
 assert.deepEqual(next.runtime,before.runtime);
 assert.deepEqual(next.domainState,before.domainState);
 assert.equal(next.simulationClock,before.simulationClock);
 assert.deepEqual(next.technicalEvidence,before.technicalEvidence);
 assert.equal(next.revision,before.revision+1);
 assert.ok(next.objectsById.new);
 assert.deepEqual(restoreEngine(nextScenario,next).exportState(),next);
});
test("A2.2.3 - coupure conserve bail, suppression serveur retire le bail sans APIPA inventée",()=>{
 const before=fixture(),cut={...scenario,links:[]};
 const disconnected=reconcileAssemblyNetwork({previousScenario:scenario,previousState:before,nextScenario:cut});
 assert.deepEqual(disconnected.objectsById.client.config.ipv4,before.objectsById.client.config.ipv4);
 const removed={...cut,objects:[scenario.objects[0]]};
 const next=reconcileAssemblyNetwork({previousScenario:cut,previousState:disconnected,nextScenario:removed});
 assert.equal(next.objectsById.client.config.ipv4.lease,null);
 assert.equal(next.objectsById.client.config.ipv4.address,null);
 assert.equal(next.objectsById.server,undefined);
 assert.equal(next.runtime.client,undefined);
});
test("A2.2.3 - modification ciblée et refus atomique",()=>{
 const before=fixture(),saved=JSON.stringify(before);
 const nextScenario={...scenario,objects:[pc("client","static","192.168.10.42"),server]};
 const next=reconcileAssemblyNetwork({previousScenario:scenario,previousState:before,nextScenario});
 assert.equal(next.objectsById.client.config.ipv4.address,"192.168.10.42");
 assert.equal(next.runtime.client,undefined);
 assert.deepEqual(next.objectsById.server,before.objectsById.server);
 assert.throws(()=>reconcileAssemblyNetwork({previousScenario:scenario,previousState:before,nextScenario:{...scenario,links:[...scenario.links,...scenario.links]}}));
 assert.equal(JSON.stringify(before),saved);
});
