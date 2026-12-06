import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {projectActivePark} from "../src/archir-core-v1.js";
import {allocateInternetDomain} from "../src/internet-addressing-v1.js";
import {numberToIPv4} from "../vendor/ipcalc/ipv4.js";

const copper="ethernet-rj45", fibre="ethernet-fibre";
const plugs={[copper]:"rj45-male",[fibre]:"lc-plug"};
const fresh=()=>createAssetRegistry(undefined,{explicitInternet:true});
const yes=r=>{assert.equal(r.success,true,JSON.stringify(r));return r;};
const reserve=(points,type)=>points.filter(p=>p.internetId&&p.portType===type&&!p.occupied);
const build=registry=>({format:"r2d3-assembly-scenario",schemaVersion:1,
 scenarioId:"recette-int-c13",scenarioVersion:"1.0.0",registry:registry.exportState()});

test("INT-C13 · réserves indépendantes et occupation dès la première extrémité",()=>{
 const registry=fresh(),points=()=>registry.listCablePoints();
 for(const [type,other,label] of [[copper,fibre,"RJ45"],[fibre,copper,"LC"]]){
  const otherIds=reserve(points(),other).map(p=>p.portId);
  for(let i=0;i<3;i++){
   const [target]=reserve(points(),type);
   assert.equal(target.displayLabel,"Internet / "+label+" (Libre)");
   const {cable}=yes(registry.createCable({connectors:[plugs[type],plugs[type]]}));
   const before=registry.exportState();
   assert.equal(registry.connectCableEnd(cable.id,1,otherIds[0]).code,"incompatible_connector");
   assert.deepEqual(registry.exportState(),before);
   yes(registry.connectCableEnd(cable.id,1,target.portId));
   assert.match(points().find(p=>p.portId===target.portId).displayLabel,/\(Câble raccordé à une seule extrémité\)$/);
   assert.equal(reserve(points(),type).length,1);
   assert.deepEqual(reserve(points(),other).map(p=>p.portId),otherIds);
   const replenished=registry.exportState();
   assert.equal(registry.connectCableEnd(cable.id,1,target.portId).code,"already_connected");
   assert.deepEqual(registry.exportState(),replenished);
   if(i===2){
    yes(registry.disconnectCableEnd(cable.id,1));
    assert.equal(reserve(points(),type).length,2);
    yes(registry.connectCableEnd(cable.id,1,target.portId));
    yes(registry.deleteCable(cable.id));
    assert.equal(reserve(points(),type).length,2);
    assert.deepEqual(registry.exportState().internet,replenished.internet);
   }
  }
 }
 const before=registry.exportState();
 for(let i=0;i<4;i++){registry.getInternet();points();}
 assert.deepEqual(registry.exportState(),before);
 const legacy=createAssetRegistry();
 assert.deepEqual(legacy.getInternet().ports,[]);
 assert.equal(legacy.usesExplicitInternet(),false);
});

test("INT-C13 · assemblage réel, continuité, bail, IPv4 statique et migration idempotente",()=>{
 const registry=fresh(),host={};
 for(const [type,mode] of [[copper,"dhcp"],[fibre,"static"]]){
  const {profile}=yes(registry.createProfile("Hôte "+type));
  yes(registry.addPortGroup(profile.id,{type,prefix:"LAN",start:1,count:1}));
  host[type]=yes(registry.createAsset(profile.id,{name:"Client "+type})).asset;
  const p=host[type].ports[0].id;
  yes(registry.setAssetInterfaceIpv4(host[type].id,p,mode==="dhcp"?
   {mode,status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}:
   {mode,status:"disconnected",address:"94.81.10.20",prefix:24,gateway:"94.81.10.1",dns:[]}));
 }
 const scenario=build(registry),assembly=createAssembly({scenario});
 const query=type=>assembly.query({type});
 let number=0;
 const command=(type,targetId,params)=>assembly.dispatch({commandVersion:1,id:"reserve-"+(++number),
  expectedRevision:assembly.getSnapshot().revision,type,targetId,params});
 const wired=new Map(),initial=registry.getInternet().ports;
 for(const type of [copper,fibre]){
  const [target]=reserve(query("cable.points").points,type);
  const own=host[type].ports[0].id;
  const outcome=command("cable.connect","registry",{fromPortId:target.portId,toPortId:own});
  assert.equal(outcome.status,"applied",JSON.stringify(outcome));
  wired.set(type,{cable:outcome.result.cableId,port:target.portId,own});
  assert.equal(reserve(query("cable.points").points,type).length,1);
  assert.match(query("cable.points").points.find(p=>p.portId===target.portId).displayLabel,/Client ethernet-.+ \/ LAN01/);
 }
 assert.deepEqual(query("internet.object").internet.ports.slice(0,2),initial);
 const graph=projectActivePark(assembly),free=query("cable.points").points.filter(p=>p.internetId&&!p.occupied);
 assert.equal(graph.edges.length,2);
 assert.ok(graph.edges.every(e=>e.ends.every(p=>!free.some(port=>port.portId===p.port))));
 const continuity=(fromPortId,toPortId)=>assembly.query({type:"cable.path",fromPortId,toPortId});
 assert.equal(continuity(wired.get(copper).port,wired.get(copper).own).connected,true);
 assert.equal(continuity(wired.get(copper).port,wired.get(fibre).port).connected,false);

 const partial=command("cable.detach",wired.get(fibre).cable,{end:1});
 assert.equal(partial.status,"applied");
 assert.match(query("cable.points").points.find(p=>p.portId===wired.get(fibre).port).displayLabel,/une seule extrémité/);
 assert.equal(projectActivePark(assembly).edges.length,1);
 const saved=assembly.exportState();
 const dhcpId=host[copper].id+"/interface/"+wired.get(copper).own;
 const staticId=host[fibre].id+"/interface/"+wired.get(fibre).own;
 assert.ok(saved.modules.network.objectsById[dhcpId].config.ipv4.lease);
 assert.equal(saved.modules.network.objectsById[staticId].config.ipv4.address,"94.81.10.20");
 assert.deepEqual(createAssembly({scenario,savedState:saved}).exportState(),saved);
 const legacy=structuredClone(saved),freeIds=new Set(free.map(p=>p.portId));
 legacy.modules.registry.internet.ports=legacy.modules.registry.internet.ports.filter(p=>!freeIds.has(p.id));
 for(const id of freeIds)delete legacy.modules.network.objectsById[id+"/internet-dhcp"];
 const restored=createAssembly({scenario,savedState:legacy}),migrated=restored.exportState();
 assert.deepEqual(migrated.modules.registry.cables,saved.modules.registry.cables);
 assert.deepEqual(migrated.modules.registry.assets,saved.modules.registry.assets);
 for(const [id,object] of Object.entries(legacy.modules.network.objectsById))
  assert.deepEqual(migrated.modules.network.objectsById[id],object);
 for(const type of [copper,fibre])assert.equal(reserve(restored.query({type:"cable.points"}).points,type).length,1);
 assert.deepEqual(createAssembly({scenario,savedState:legacy}).exportState(),migrated);
 assert.deepEqual(createAssembly({scenario,savedState:migrated}).exportState(),migrated);
 for(let i=0;i<4;i++){query("internet.object");query("cable.points");projectActivePark(assembly);}
 assert.deepEqual(assembly.exportState(),saved);
});

test("INT-C13 · exhaustion explicite sans port fictif",()=>{
 const registry=fresh(),saved=registry.exportState();
 saved.internet.nextPort=Number.MAX_SAFE_INTEGER;
 const exhausted=createAssetRegistry(saved);
 const [point]=reserve(exhausted.listCablePoints(),copper);
 const {cable}=yes(exhausted.createCable({connectors:[plugs[copper],plugs[copper]]}));
 const attached=yes(exhausted.connectCableEnd(cable.id,0,point.portId));
 assert.deepEqual(attached.warnings.map(x=>x.code),["id_exhausted"]);
 assert.equal(exhausted.getInternet().ports.length,2);
 assert.deepEqual(exhausted.getInternet().unavailable,attached.warnings);
 yes(exhausted.deleteCable(cable.id));
 assert.deepEqual(exhausted.getInternet().unavailable,[]);
 // Exercise the real allocator with each slot in its public /12 already used.
 const base=92*2**24+64*2**16;
 const domains=Array.from({length:2**16},(_,i)=>({network:numberToIPv4(base+16*i),prefix:28}));
 assert.equal(allocateInternetDomain(1,domains,[]),null);
});
