// Node 20+ : node recette.mjs dossier-de-sortie [parc-CyberNet-local.json]
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {readDomainMachineMemberships} from "./machine-memberships.mjs";

const dist = resolve(process.argv[2], "30.1.0");
const load = path => import(pathToFileURL(resolve(dist,path)).href);
const identityModule = await load("vendor/identity-access-v1/identity-access-core.js");
const scenario = JSON.parse(readFileSync(resolve(dist,"vendor/identity-access-v1/cybernet.json")));
const machines = scenario.state.machineMemberships.map(m=>({assetId:m.machineId}));
machines.push({assetId:"imprimante"}, {assetId:"sans-affectation"}, {...machines[0]});
let online = true;
const host = {
 getMachine:id=>({status:"ok",machine:{id,kind:id.includes("pc")?"computer":"server"}}),
 getServiceStatus:()=>({status:online?"available":"unavailable"}),
 getReachability:()=>({status:"reachable"}), getSimulationTime:()=>0
};
let engine = identityModule.createIdentityAccessEngine({scenario,host});
const source = "asset-files", target = "asset-pc02";
const command = (type,params,actorSessionId)=>{
 const result=engine.command({type,params,actorSessionId});
 assert.equal(result.success,true,type+" "+result.code);
 return result.data;
};
const open = accountId=>command("session.open",{machineId:source,accountId}).session.id;
const admin=open("account-1");
const request={type:"domain.machineMemberships",sourceMachineId:source,actorSessionId:admin};
// Le banc autonome simule le filtrage des machines et le rôle de l'assemblage.
// Le second parcours utilise l'assemblage réellement reconstruit.
function read(overrides={}){
 const before=engine.exportState();
 const result=readDomainMachineMemberships({...request,...overrides},{
  machines,exportIdentity:engine.exportState,
  profileFor:(m,id)=>engine.query({type:"session.list",machineId:m}).data.items.find(s=>s.id===id&&s.active),
  query:({request:q})=>{
   if(q.type==="identity.machine")return {success:q.machineId!=="imprimante"};
   if(q.type==="identity.administration")return {data:{allowed:q.accountId==="account-1"}};
   return engine.query(q);
  }
 });
 assert.deepEqual(engine.exportState(),before);
 return result;
}
const denied=(r,code)=>assert.deepEqual(r,{success:false,code});
const item=id=>read().data.items.find(x=>x.machineId===id);
const list=read().data.items;
assert.equal(list.length,6);
assert.ok(list.every(v=>Object.keys(v).sort().join()==="joined,machineId,ouId"));
assert.deepEqual(item("sans-affectation"),{machineId:"sans-affectation",joined:false,ouId:null});
assert.deepEqual(item("asset-dc01"),{machineId:"asset-dc01",joined:true,ouId:null});
assert.equal(item(target).ouId,"ou-1");
list.find(x=>x.machineId===target).ouId="fictif";
assert.equal(item(target).ouId,"ou-1");
denied(read({actorSessionId:null}),"invalid_query");
denied(read({sourceMachineId:target}),"session_invalid");
for(const account of ["account-2","account-5"])denied(read({actorSessionId:open(account)}),"administrator_required");
online=false;
denied(read(),"domain_controller_unavailable");
online=true;
const ou=command("ou.create",{name:"Atelier",parentId:"ou-1"},admin).ou;
command("ou.assignObject",{kind:"machine",objectId:target,ouId:ou.id},admin);
assert.equal(item(target).ouId,ou.id);
engine=identityModule.restoreIdentityAccessEngine({scenario,host,savedState:engine.exportState()});
assert.equal(item(target).ouId,ou.id);
command("domain.leaveMachine",{machineId:target},admin);
assert.deepEqual(item(target),{machineId:target,joined:false,ouId:null});
assert.equal(engine.exportState().machineMemberships.find(x=>x.machineId===target).ouId,ou.id);
const refusal=engine.command({type:"domain.joinMachine",params:{machineId:target},actorSessionId:admin});
assert.equal(refusal.code,"administrator_required");
assert.equal(item(target).joined,false);
command("session.close",{sessionId:admin},admin);
denied(read(),"session_invalid");
console.log("PASS moteur CyberNet, projection, filtrage, accès, reprise et sortie du domaine");

if(process.argv[3]){
 const {preparePark,autonomousDefinition,resolveSmbCredential}=await load("src/general-park-v28.js");
 const {createAssembly}=await load("src/assembly-v1.js");
 const raw=JSON.parse(readFileSync(process.argv[3]));
 const {native,scenario:park}=preparePark({mode:"import",raw,identityModule,storageV29:true},
                                          {scenario:autonomousDefinition(raw)});
 let serial=0;
 const send=(type,params,actorSessionId)=>{
  const result=native.dispatch({commandVersion:1,id:"test-261-"+(++serial),
   type:"identity.command",targetId:"identity",expectedRevision:native.getSnapshot().revision,
   params:{request:{type,params,actorSessionId}}});
  assert.equal(result.status,"applied",type+" "+result.code);
  return result.result.data;
 };
 const machineId="asset-10", pc="asset-7";
 const login=accountId=>send("session.open",{machineId,accountId,credentialRevision:0}).session.id;
 const sessionId=login("account-1");
 function inspect(actorSessionId=sessionId,assembly=native){
  const before=assembly.exportState();
  const result=assembly.query({type:"identity.query",request:{...request,sourceMachineId:machineId,actorSessionId}});
  assert.deepEqual(assembly.exportState(),before);
  return result;
 }
 const current=()=>inspect().data.items.find(x=>x.machineId===pc);
 assert.deepEqual(inspect().data.items.map(x=>x.machineId).sort(),["asset-1","asset-10","asset-11","asset-12","asset-7"]);
 assert.equal(current().ouId,"ou-1");
 for(const id of ["account-2","account-5"])denied(inspect(login(id)),"administrator_required");
 const unit=send("ou.create",{name:"Recette261",parentId:null},sessionId).ou;
 const move=ouId=>send("ou.assignObject",{kind:"machine",objectId:pc,ouId},sessionId);
 move(unit.id);
 assert.equal(current().ouId,unit.id);
 const restored=createAssembly({scenario:park,identityModule,resolveSmbCredential,storageV29:true,savedState:native.exportState()});
 assert.deepEqual(inspect(sessionId,restored),inspect());
 move(null);
 assert.deepEqual(current(),{machineId:pc,joined:true,ouId:null});
 move(unit.id);
 send("administrator.grant",{scope:"machine",machineId:pc,principalId:"account-1"},sessionId);
 send("domain.leaveMachine",{machineId:pc},sessionId);
 assert.deepEqual(current(),{machineId:pc,joined:false,ouId:null});
 send("domain.joinMachine",{machineId:pc},sessionId);
 assert.deepEqual(current(),{machineId:pc,joined:true,ouId:unit.id});
 send("session.close",{sessionId:sessionId},sessionId);
 denied(inspect(),"session_invalid");
 console.log("PASS assemblage du parc fourni, droits, inventaire, affectation, racine, reprise, sortie, retour autorisé, clôture");
}
