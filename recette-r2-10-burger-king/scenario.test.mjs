import assert from "node:assert/strict";
import {makeScenario,sites} from "./scenario.js";
import {createAssembly} from "../recette-bibliotheque-profils-v27/v1.0.4/src/assembly-v1.js";
import {createAssetRegistry} from "../recette-bibliotheque-profils-v27/v1.0.4/src/asset-profiles.js";
import {createParc} from "../recette-bibliotheque-profils-v27/v1.0.4/src/parc-core-v1.js";
const scenario=makeScenario(),r=createAssetRegistry(scenario.registry);
assert.equal(r.listAssets().length,9);assert.equal(r.listPlaces().length,3);assert.equal(r.listCables().length,9);assert.equal(scenario.registry.internet.ports.length,3);assert.equal(r.getInternet().ports.filter(p=>r.listCables().some(c=>c.ends.some(e=>e?.portId===p.id))).length,3);
const cable=(p,q)=>r.listCables().some(c=>c.ends.some(e=>e?.portId===p)&&c.ends.some(e=>e?.portId===q));
for(const s of sites){
 const sw=r.listAssets().find(a=>a.name==="BK-SW-"+s.suffix),srv=r.listAssets().find(a=>a.name==="BK-SRV-"+s.suffix),box=r.listAssets().find(a=>a.name==="orange-Livebox-"+s.suffix);
 assert.equal(sw.ports.length,24);assert.equal(srv.values.type_ordinateur,"Serveur");assert.equal(srv.ports.length,1);assert.equal(box.manufacturer,"Orange");assert.equal(box.model,"Livebox");assert.equal(sw.placeId,srv.placeId);assert.equal(box.placeId,sw.placeId);
 assert.ok(cable(srv.ports[0].id,sw.ports.find(p=>p.name===s.serverPort).id));assert.ok(cable(box.ports.find(p=>p.name==="LAN1").id,sw.ports.find(p=>p.name===s.boxPort).id));
 assert.ok(r.getInternet().ports.some(p=>cable(p.id,box.ports.find(q=>q.name==="WAN1").id)));
}
const h=createAssembly({scenario}),parc=createParc({assembly:h,can:()=>true});
assert.equal(parc.rows().length,9);assert.equal(parc.rows("Ordinateurs").length,3);assert.equal(parc.rows("Matériels réseau").length,6);
assert.deepEqual(createAssembly({scenario,savedState:h.exportState()}).exportState(),h.exportState());
console.log("TP R2-10 : inventaire, 9 raccordements et restauration validés.");
