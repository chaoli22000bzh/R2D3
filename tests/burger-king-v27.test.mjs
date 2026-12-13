import test from "node:test";
import assert from "node:assert/strict";
import {createAssembly} from "../src/assembly-v1.js";
import {buildInitialRegistry} from "../recette-bibliotheque-profils-v27/bk-original.js";
import {bkSites,burgerKingScenario,initializeBurgerKing} from "../recette-bibliotheque-profils-v27/bk-fixture.js";
import {observeVpnTopology} from "../src/assembly-network-vpn-routes-v1.js";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {restoreLibraryPark} from "../recette-bibliotheque-profils-v27/park-restore.js";
test("R2-10 : parc historique, migration, DHCP réel, VPN maillé et nomade, restauration",()=>{
 const initial=buildInitialRegistry(),before=JSON.stringify(initial),f=burgerKingScenario(initial);
 assert.equal(JSON.stringify(initial),before);
 const r=createAssetRegistry(f.scenario.registry);
 assert.equal(r.listAssets().length,15);assert.equal(r.listAssets().filter(a=>a.boxConfig).length,0);
 assert.equal(r.listPlaces().length,4);
 for(const c of initial.cables.filter(c=>!c.internalBoxId))assert.ok(r.listCables().some(x=>x.id===c.id));
 for(const [i,s] of bkSites.entries()){
  const srv=f.servers[i],sw=r.getAsset(f.switches[i].id);
  assert.equal(srv.id,initial.assets.find(a=>a.name===srv.name).id);
  assert.equal(sw.managementConfig.address,"192.168."+s.n+".2");
  assert.ok(sw.networkCapabilities.includes("vlan"));
  assert.ok(r.listCables().some(c=>c.ends.some(e=>e?.portId===srv.ports[0].id)&&c.ends.some(e=>e?.portId===sw.ports.find(p=>p.name===s.serverPort).id)));
 }
 assert.equal(observeVpnTopology(r).observations.filter(o=>o.active).length,6);
 let n=0;const id=()=>"bk-"+(++n);
 const h=initializeBurgerKing(createAssembly({scenario:f.scenario}),f,id);
 const ping=(a,b)=>h.query({type:"network.ping",sourceId:a.id,sourcePortId:a.ports[0].id,targetId:b.id,targetPortId:b.ports[0].id});
 for(const a of f.clients)for(const b of f.servers)assert.equal(ping(a,b).success,true,JSON.stringify(ping(a,b)));
 for(const a of f.clients){
  const q={type:"network.applicationReachability",sourceId:a.id,sourcePortId:a.ports[0].id,targetId:f.web.id,targetPortId:f.web.ports[0].id,service:"https"};
  assert.equal(h.query(q).status,"reachable",JSON.stringify(h.query(q)));
 }
 assert.equal(h.query({type:"network.vpn.remote.status",clientId:f.nomad.id}).connected,true);
 for(const b of f.servers){const q={type:"network.vpn.remote.ping",clientId:f.nomad.id,targetId:b.id,targetPortId:b.ports[0].id};assert.equal(h.query(q).success,true,JSON.stringify(h.query(q)));}
 const saved=h.exportState();assert.deepEqual(restoreLibraryPark(f.scenario,saved).exportState(),saved);
});
