import test from "node:test";
import assert from "node:assert/strict";
import {createProductFixture,key} from "./fixtures/diagnostic-product-v29.mjs";
import {withAutonomousParkDefinition} from "../src/general-park-v28.js";

const can=(action,target,ctx)=>ctx.actorId==="system-admin"||
 (["user-1","user-2"].includes(ctx.actorId)&&!action.startsWith("save."));
const ack={ok:true,depositId:"fixture-depot",revision:1};

for(const actor of ["user-1","user-2"]){
 test("Remise "+actor+" : état natif identique, aucune élévation de rôle",async()=>{
  let received,observedActor,x;
  x=createProductFixture({can,pedagogicalDeposit:async({state,actorId})=>{
   observedActor=x.bank.context().actorId;
   assert.equal(actorId,actor);
   received=withAutonomousParkDefinition(state,x.scenario);
   return ack;
  }});
  const {bank}=x;
  try{
   x.start();
   x.setActor(actor);
   assert.throws(()=>bank.exportState(),/Export non autorisé/);
   assert.throws(()=>bank.restore({}),/Restauration non autorisée/);
   assert.throws(()=>bank.reset(),/Réinitialisation non autorisée/);
   assert.deepEqual(await bank.submitPedagogicalWork(),ack);
   assert.equal(observedActor,actor);
   assert.equal(bank.context().actorId,actor);
   assert.equal(received.format,"r2d3-functional-state");
   assert.equal(received.version,2);
   assert.ok(received.pedagogicalTrace.entries.some(e=>e.context.ticketId===key.ticketId));
   // Comparaison et restauration dans le banc administrateur de test uniquement.
   x.setActor("system-admin");
   assert.deepEqual(received,x.exportPark());
   bank.restore(received);
   assert.deepEqual(x.exportPark(),received);
  }finally{bank.destroy();}
 });
}
test("Remise absente ou interdite : aucun transport",async()=>{
 let x=createProductFixture({can});
 try{x.start();assert.equal((await x.bank.submitPedagogicalWork()).code,"UNAVAILABLE");}
 finally{x.bank.destroy();}
 let calls=0;
 x=createProductFixture({can:(action,target,ctx)=>can(action,target,ctx)&&action!=="pedagogical.submit",pedagogicalDeposit:()=>{calls++;return ack;}});
 try{x.start();assert.equal((await x.bank.submitPedagogicalWork()).code,"UNAUTHORIZED");assert.equal(calls,0);}
 finally{x.bank.destroy();}
});
test("Action en cours : refus avant transport, puis remise sans perte de trace",async()=>{
 let calls=0;
 const x=createProductFixture({can,pedagogicalDeposit:()=>{calls++;return ack;}});
 try{
  x.start();
  const op=x.bank.assembly.beginTrace({source:"scanner.ip",action:"scanner.test",operationId:"fixture-pending"});
  assert.ok(op);
  assert.equal((await x.bank.submitPedagogicalWork()).ok,false);
  assert.equal(calls,0);
  op.finish({success:true});
  assert.deepEqual(await x.bank.submitPedagogicalWork(),ack);
  assert.equal(calls,1);
 }finally{x.bank.destroy();}
});
test("Double clic, acquittement invalide et erreur transport : aucun faux succès",async()=>{
 let resolve,calls=0;
 const x=createProductFixture({can,pedagogicalDeposit:()=>{
  calls++;
  if(calls===1)return new Promise(r=>{resolve=r;});
  if(calls===2)return {ok:true};
  if(calls===3)throw Error("transport indisponible");
  return ack;
 }});
 try{
  x.start();
  const first=x.bank.submitPedagogicalWork();
  assert.equal((await x.bank.submitPedagogicalWork()).code,"CONFLICT");
  assert.equal(calls,1);
  resolve(ack);
  assert.deepEqual(await first,ack);
  assert.equal((await x.bank.submitPedagogicalWork()).ok,false);
  assert.equal((await x.bank.submitPedagogicalWork()).ok,false);
  assert.deepEqual(await x.bank.submitPedagogicalWork(),ack);
  assert.equal(calls,4);
 }finally{x.bank.destroy();}
});
