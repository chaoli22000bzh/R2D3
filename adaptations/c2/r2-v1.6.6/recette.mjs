import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
const dist=resolve(process.argv[2],"30.1.0");
const load=path=>import(pathToFileURL(resolve(dist,path)).href);
const {createIdentityAccessEngine}=await load("vendor/identity-access-v1/identity-access-core.js");
const {createPedagogicalTrace}=await load("src/pedagogical-trace-v29.js");
const scenario=JSON.parse(readFileSync(resolve(dist,"vendor/identity-access-v1/cybernet.json")));
const host={
 getMachine:id=>({status:"ok",machine:{id,kind:id.includes("pc")?"computer":"server"}}),
 getServiceStatus:()=>({status:"available"}),getReachability:()=>({status:"reachable"}),getSimulationTime:()=>0
};
const engine=createIdentityAccessEngine({scenario,host});
let serial=0;
const config={scope:{studentId:"test",tpId:"R2",copyId:"recette"},scenario,clock:()=>"test",
 getRevision:()=>serial,getContext:()=>({actorId:"test",provenance:"student"}),
 readR2:()=>({identity:engine.exportState()})};
let trace=createPedagogicalTrace(config);
const machineId="asset-files",ownerId="domain-1";
const actorSessionId=engine.command({type:"session.open",params:{machineId,accountId:"account-1"}}).data.session.id;
const last=()=>trace.exportState().entries.at(-1);
const state=engine.exportState(),share=state.shares[0],member=share.acl[0];
function set(level,after){
 const params={shareId:share.id,principalId:member.principalId,level};
 const request={type:"share.setPermission",actorSessionId,params};
 return trace.run({source:"assembly",action:"identity.command",request:{params:{request}}},()=>{
  const result=engine.command(request);
  assert.equal(result.success,true,result.code);
  serial++;
  after?.();
  return result;
 });
}
set("admin");
set("none",()=>set("read",()=>set("write")));
const changes=last().r2.rows;
assert.deepEqual(changes.map(r=>[r.effectIndex,r.avant.level,r.apres.level]),
 [[undefined,"admin","none"],[0,"none","read"],[1,"read","write"]]);
assert.equal(last().effects.length,2);
for(const operation of ["read","write"]){
 const request={type:"access.evaluateSmb",actorSessionId,params:{operation,shareId:share.id}};
 trace.run({source:"assembly",action:"identity.query",request:{params:{request}}},
  ()=>({success:false,code:"share_insufficient_permission"}));
 assert.equal(last().r2.access.simulation,operation);
 assert.equal(last().r2.access.accountId,"account-1");
 assert.notEqual(last().outcome.status,"reussie");
}
const saved=trace.exportState();
assert.deepEqual(createPedagogicalTrace({...config,saved}).exportState(),saved);
console.log("PASS même droit SMB, deux effets imbriqués, tests refusés et reprise");
