import test from "node:test";
import assert from "node:assert/strict";
import {createProductFixture} from "./fixtures/diagnostic-product-v29.mjs";
import {createFunctionalHost} from "../src/functional-host-v26.js";
import {withAutonomousParkDefinition} from "../src/general-park-v28.js";
const fixture=createProductFixture();
fixture.start();fixture.setActor("system-admin");
const initial=fixture.exportPark(),config=fixture.config,scenario=fixture.scenario;
fixture.bank.destroy();
function launch(actorId,supportLevel,overrides={}){
 const context={actorId,provenance:"student"};
 const bank=createFunctionalHost({...config,getContext:()=>context,can:()=>true,
  pedagogicalLaunch:{state:initial,actorId,supportLevel},...overrides});
 return {bank,context};
}
for(const [id,level] of [["user-1",1],["user-2",2]]){
 test("P01/P02/P03 : lancement "+id+" et dépôt natif sans élévation",async()=>{
  let received, calls=0;
  const {bank,context}=launch(id,level,{pedagogicalDeposit:async({state,actorId})=>{
   assert.equal(actorId,id);received=withAutonomousParkDefinition(state,scenario);calls++;
   return {ok:true,depositId:"fixture",revision:2};
  }});
  try{
   assert.equal(bank.context().actorId,id);
   assert.equal(bank.tickets.getActor(id).supportLevel,level);
   assert.deepEqual(bank.tickets.observe().tickets,initial.d3.tickets);
   assert.equal(bank.permits("save.export",null),false);
   assert.throws(()=>bank.exportState(),/Export non autorisé/);
   assert.throws(()=>bank.restore(initial),/Restauration non autorisée/);
   assert.throws(()=>bank.reset(),/Réinitialisation non autorisée/);
   assert.equal(bank.permits("users.update",null),false);
   assert.equal((await bank.submitPedagogicalWork()).ok,true);
   assert.equal(calls,1);assert.equal(bank.context().actorId,id);
   assert.deepEqual(received.assembly,initial.assembly);
   assert.deepEqual(received.users,initial.users);
   assert.deepEqual(received.d3,initial.d3);
   assert.deepEqual(received.pedagogicalTrace,initial.pedagogicalTrace);
   context.actorId="system-admin";
   assert.equal(bank.permits("asset.move",null),false);
   assert.equal(bank.permits("save.export",null),false);
   assert.equal((await bank.submitPedagogicalWork()).code,"UNAUTHORIZED");
   assert.equal(calls,1);
  }finally{bank.destroy();}
 });
}
test("P02 : administrateur, acteur absent et niveau incompatible refusés",()=>{
 for(const [id,level] of [["system-admin",1],["introuvable",1],["user-1",2],["user-2",0]])
  assert.throws(()=>launch(id,level),/pédagogique|Technicien/);
});
test("P01 : parc incomplet ou portée incompatible refusés",()=>{
 for(const state of [{...initial,users:null},{...initial,scope:{studentId:"autre",tpId:initial.scope.tpId}}])
  assert.throws(()=>launch("user-1",1,{pedagogicalLaunch:{state,actorId:"user-1",supportLevel:1}}),/pédagogique|incompatible/);
});
test("P02 : technicien désactivé refusé au démarrage",()=>{
 const state=structuredClone(initial);
 state.users.users.find(u=>u.id==="user-1").active=false;
 assert.throws(()=>launch("user-1",1,{pedagogicalLaunch:{state,actorId:"user-1",supportLevel:1}}));
});
