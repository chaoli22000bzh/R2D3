import test from "node:test";
import assert from "node:assert/strict";
import {createPedagogicalTrace} from "../src/pedagogical-trace-v29.js";

function trace(read295,saved){
 return createPedagogicalTrace({scope:{studentId:"test",tpId:"tp",copyId:"c",generation:1},
  scenario:{scenarioId:"parc",scenarioVersion:"1"},clock:()=>"2026-12-29T09:00:00Z",
  getContext:()=>({actorId:"user-11",provenance:"student",step:"M1"}),getRevision:()=>1,read295,saved});
}
test("P17 : seuls les noms de champs modifiés sont mesurés",()=>{
 let user={id:"user-42",active:true,lastName:"Original"};
 const t=trace(()=>({...user}));
 t.run({source:"users",action:"users.updateUser",targetId:user.id,request:{lastName:"Modifié"}},()=>{
  user.lastName="Modifié";
  return {...user};
 });
 const state=t.exportState();
 assert.deepEqual(state.entries[0].r2.detail298,{userId:user.id,fields:["lastName"],before:true,after:true});
 assert.doesNotMatch(JSON.stringify(state),/Original|Modifié/);
});
test("I23 : aller-retour et refus, sans duplication à la reprise",()=>{
 let enabled=false;
 const t=trace(()=>enabled);
 const params={principalId:"account-2",scope:"machine",machineId:"asset-1"};
 const spec=type=>({source:"assembly",action:"identity.command",targetId:"identity",request:{params:{request:{type,params}}}});
 for(const type of ["administrator.grant","administrator.revoke"]){
  t.run(spec(type),()=>{enabled=!enabled;return {status:"applied",changed:true,result:{success:true}}});
 }
 t.run(spec("administrator.grant"),()=>({status:"rejected",code:"forbidden"}));
 const state=t.exportState();
 assert.deepEqual(state.entries.map(e=>e.r2?.detail298),[{...params,before:false,after:true},{...params,before:true,after:false},undefined]);
 assert.deepEqual(trace(()=>enabled,state).exportState().entries,state.entries);
});
