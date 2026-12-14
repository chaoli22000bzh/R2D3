import test from "node:test";
import assert from "node:assert/strict";
import {agency} from "./agency-v27.mjs";
import {createAgdlpSessions} from "../src/agdlp-session-v28.js";
import {autonomousDefinition,exportAutonomousPark,preparePark} from "../src/general-park-v28.js";
import {emptyGeneralScenario} from "../src/general-profiles-v27.js";
import {createFunctionalHost} from "../src/functional-host-v26.js";

test("V08 : sessions locales, homonymes, portée domaine et invalidation",()=>{
 const {bank,context,pc,srv}=agency();
 context.actorId="user-7";
 const {assembly}=bank;
 const windows=createAgdlpSessions(assembly,bank.permits);
 const accounts=bank.users.listAccounts();
 const local=a=>accounts.find(r=>r.context===a.id);
 const domain=accounts.find(r=>r.login==="gestion");
 const command=(target,request)=>{
  const result=target.dispatch({type:"identity.command",id:crypto.randomUUID(),commandVersion:1,targetId:"identity",params:{request}});
  assert.equal(result.status,"applied");
  return result.result.data;
 };
 const open=(machine,account,target=windows.local)=>command(target,{type:"session.open",
  params:{machineId:machine.id,accountId:account.id,credentialRevision:0}}).session.id;
 open(pc,domain,assembly);
 assert.deepEqual(windows.choices(),[]);
 const id=open(pc,local(pc));
 assert.throws(()=>windows.select(domain,id));
 assert.throws(()=>windows.select(local(srv),id));
 windows.select(local(pc),id);
 assert.ok(windows.valid(local(pc),id));
 const admin=open(pc,domain);
 assert.throws(()=>windows.select(local(pc)));
 windows.select(domain,admin);
 assert.ok(windows.valid(domain,admin));
 command(assembly,{type:"session.close",actorSessionId:admin,params:{sessionId:admin}});
 assert.equal(windows.valid(domain,admin),false);
 windows.clear();
 assert.throws(()=>windows.select(local(pc),id));
 windows.destroy();
});

test("V09 : fichier autoportant, supports USB, identité du TP et isolation de l’hôte",()=>{
 const scenario=emptyGeneralScenario();
 scenario.scenarioId="parc-independant";
 scenario.scenarioVersion="3.1";
 scenario.storage.spaces=[{id:"support-42",name:"Exercices",type:"usb",files:["guide.pdf"]}];
 scenario.internetServices=[];
 const host=(definition,scope)=>createFunctionalHost({
  scenario:definition,scope,authoring:true,can:()=>true,
  getContext:()=>({actorId:"system-admin",provenance:"student"}),
  d3:{systemActors:[{id:"system-admin"}]},clock:()=>new Date().toISOString()
 });
 const scope={studentId:"autonome",tpId:"TP externe"};
 const a=host(scenario,scope);
 const requester=a.users.addUser({firstName:"Jean",lastName:"Test"});
 a.tickets.command("create",{title:"Incident",requester});
 const raw=JSON.parse(JSON.stringify(exportAutonomousPark(a,scenario)));
 const {scenario:restored}=preparePark({mode:"import",raw},{scenario:autonomousDefinition(raw)});
 assert.deepEqual(restored.storage,scenario.storage);
 assert.deepEqual(restored.internetServices,scenario.internetServices);
 const b=host(restored,raw.scope);
 b.restore(raw);
 assert.deepEqual(exportAutonomousPark(b,restored),raw);
 const other=host(restored,{...scope,tpId:"Autre TP"});
 const before=other.exportState();
 assert.throws(()=>other.restore(raw),/incompatible/);
 assert.deepEqual(other.exportState(),before);
 const {autonomous,users,d3,serviceDefinitions,...legacy}=raw;
 assert.throws(()=>autonomousDefinition({...legacy,autonomous,serviceDefinitions}),/incompatible/);
 legacy.version=1;
 const historical=autonomousDefinition(legacy);
 const reader=host(historical,legacy.scope);
 reader.restore(legacy);
 assert.deepEqual(reader.exportState().assembly,legacy.assembly);
 assert.deepEqual(reader.users.listUsers(),[]);
 assert.deepEqual(reader.tickets.list(),[]);
 const invalid=structuredClone(raw);
 invalid.d3.scope.tpId="Autre TP";
 assert.throws(()=>b.restore(invalid),/incompatible/);
 assert.deepEqual(exportAutonomousPark(b,restored),raw);
 delete invalid.autonomous.definition.storage;
 assert.throws(()=>autonomousDefinition(invalid),/incompatible/);
});
