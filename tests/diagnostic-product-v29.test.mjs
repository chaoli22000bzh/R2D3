import test from "node:test";
import assert from "node:assert/strict";
import {createProductFixture,key,independent,scope,engines} from "./fixtures/diagnostic-product-v29.mjs";
import {createFunctionalHost} from "../src/functional-host-v26.js";
import {createAssemblyRemoteAccess} from "../src/assembly-remote-access-v1.js";
import {createDiagnosticCatalog,normalizeDiagnosticDefinitions} from "../src/diagnostic-definitions-v29.js";
import {executeDiagnosticWindowsCommand} from "../src/diagnostic-adapter-v29.js";
import {autonomousDefinition,exportAutonomousPark,preparePark} from "../src/general-park-v28.js";
import {emptyGeneralScenario} from "../src/general-profiles-v27.js";
const json=v=>JSON.parse(JSON.stringify(v));
const ok=r=>assert.equal(r.status,"ok",JSON.stringify(r));
const openController=(x,session)=>{
 const controller=createAssemblyRemoteAccess({assembly:x.bank.assembly,commandId:()=>crypto.randomUUID(),source:x.source,targets:x.targets,
  can:({assetId})=>x.bank.diagnostic.can(key,"access",assetId)});
 session.bindRemote(controller);return controller;
};
test("Parc vide V28 : aucune configuration ou état Diagnostic implicite",()=>{
 const bank=createFunctionalHost({scenario:emptyGeneralScenario(),scope,authoring:true,clock:()=>new Date().toISOString(),can:()=>true,
  getContext:()=>({actorId:"system-admin",provenance:"student"}),d3:{systemActors:[{id:"system-admin"}]}});
 try{assert.deepEqual(bank.diagnostic.list(),[]);assert.equal(Object.hasOwn(bank.exportState(),"diagnostic"),false);assert.throws(()=>bank.diagnostic.open(independent),/non autorisée/);}
 finally{bank.diagnostic.destroy();}
});
test("Catalogue déclaratif : validation des identités, consultations natives et absence de code JSON",()=>{
 const x=createProductFixture();try{
  const catalog=createDiagnosticCatalog(x.scenario.diagnosticDefinitions);
  assert.equal(catalog.list().length,2);assert.equal(catalog.describe(key).queryControls.length,1);
  assert.equal(catalog.resolveDefinition(independent).diagnostic,null);
  const duplicate=json(x.scenario.diagnosticDefinitions);duplicate.push(duplicate[0]);assert.throws(()=>normalizeDiagnosticDefinitions(duplicate),/dupliquée/);
  const unsafe=json(x.scenario.diagnosticDefinitions);unsafe[1].facts[0].query.type="identity.query";assert.throws(()=>normalizeDiagnosticDefinitions(unsafe),/non autorisée/);
  const wrongOrigin=json(x.scenario.diagnosticDefinitions);wrongOrigin[1].evidence[2].match.sourceId="autre";assert.throws(()=>normalizeDiagnosticDefinitions(wrongOrigin),/origine/);
  const code=json(x.scenario.diagnosticDefinitions);code[0].chat.messages[0].resolve=()=>"";assert.throws(()=>normalizeDiagnosticDefinitions(code),/non JSON/);
 }finally{x.destroy();}
});
test("D3 réel : prise en charge, transfert N1/N2, droits et continuité de la séance",async()=>{
 const x=createProductFixture();let controller;try{
  const {bank}=x;assert.equal(bank.diagnostic.list({ticketId:key.ticketId}).length,0);
  assert.equal(bank.diagnostic.open(independent).source.send("hello"),true);
  assert.equal(bank.tickets.observe().tickets[0].status,"Nouveau");
  x.start();assert.equal(bank.diagnostic.list({ticketId:key.ticketId}).length,1);
  const s=bank.diagnostic.open(key);controller=openController(x,s);
  assert.equal(s.source.send("access"),true);assert.equal(controller.observe().find(r=>r.assetId===x.pc.assetId).authorized,true);
  ok(controller.openLocal(x.pc.assetId));
  const result=executeDiagnosticWindowsCommand({assembly:controller.scopedAssembly(x.pc.assetId),assetId:x.pc.assetId,portId:x.pc.portId,commandId:()=>crypto.randomUUID(),command:"ipconfig /all",session:s,getContext:bank.context});
  assert.equal(result.result.success,true);assert.equal(await result.recorded,true);assert.ok(s.observe().diagnostic.completed.includes("ip"));
  await s.choose("hypotheses");await s.choose("hypothesis:0");assert.equal(s.observe().diagnostic.phase,"work");
  assert.equal(bank.tickets.observe().tickets[0].status,"En cours");
  assert.equal(s.observe().turns[0].actorId,"user-1");assert.equal(s.observe().observations[0].step,"diagnostic");assert.equal(s.observe().decisions[0].actorId,"user-1");
  bank.tickets.command("escalate",{ticketId:key.ticketId,n2:"user-2"});
  assert.equal(bank.diagnostic.list({ticketId:key.ticketId}).length,0);
  assert.equal(controller.observe().find(r=>r.assetId===x.pc.assetId).state,"closed");
  assert.equal(controller.observe().find(r=>r.assetId===x.pc.assetId).authorized,false);
  assert.equal(s.source.send("check"),false);
  x.setActor("user-2");
  assert.equal(bank.diagnostic.open(key),s);assert.equal(s.source.getState().history.length,3);assert.equal(s.source.available().length,0);
  assert.equal(s.source.send("check"),false);
  bank.tickets.command("note.add",{ticketId:key.ticketId,text:"Contrôle N2"});
  bank.tickets.command("return",{ticketId:key.ticketId});
  x.setActor("user-1");assert.equal(bank.diagnostic.open(key),s);assert.equal(s.observe().diagnostic.phase,"work");
  assert.equal(bank.tickets.observe().tickets[0].notes[0].author,"user-2");
  assert.equal(bank.tickets.observe().tickets[0].status,"En cours");assert.equal(s.source.send("check"),true);
 }finally{controller?.destroy();x.destroy();}
});
test("Enveloppe unique, restauration candidate atomique, V28 sans bloc et isolation C2",async()=>{
 const x=createProductFixture();let controller,restored;try{
  x.start();const {bank}=x,s=bank.diagnostic.open(key);controller=openController(x,s);assert.equal(s.source.send("access"),true);
  const a=controller.beginTeamViewer(x.pc.assetId);ok(a);ok(controller.connectTeamViewer(a.attempt,a.partnerId,a.password));
  const result=executeDiagnosticWindowsCommand({assembly:controller.scopedAssembly(x.pc.assetId),assetId:x.pc.assetId,portId:x.pc.portId,commandId:()=>crypto.randomUUID(),command:"ipconfig /all",session:s,getContext:bank.context});
  assert.equal(await result.recorded,true);await s.choose("hypotheses");await s.choose("hypothesis:0");
  const saved=json(x.exportPark());
  assert.equal(saved.format,"r2d3-functional-state");assert.equal(saved.version,2);assert.equal(saved.diagnostic.sessions.length,1);
  assert.equal(Object.hasOwn(saved.diagnostic.sessions[0],"remote"),false);assert.equal(saved.autonomous.definition.diagnosticDefinitions.length,2);
  const invalid=json(saved);invalid.diagnostic.sessions[0].scope.tpId="autre";
  invalid.users.users[0].firstName="Modification candidate";
  assert.throws(()=>bank.restore(invalid),/incompatible/);assert.deepEqual(x.exportPark(),saved);
  assert.equal(controller.observe().find(r=>r.assetId===x.pc.assetId).state,"connected");
  bank.restore(saved);assert.equal(controller.observe().find(r=>r.assetId===x.pc.assetId).state,"closed");
  const s2=bank.diagnostic.open(key);assert.notEqual(s2,s);assert.equal(s2.observe().diagnostic.phase,"work");assert.deepEqual(x.exportPark(),saved);
  const def=autonomousDefinition(saved),prepared=preparePark({mode:"import",raw:saved,identityModule:x.config.identityModule},{scenario:def});
  restored=createFunctionalHost({...x.config,scenario:prepared.scenario,initialAssembly:prepared.initialAssembly});restored.restore(saved);
  assert.deepEqual(exportAutonomousPark(restored,prepared.scenario),saved);
  const legacy=json(saved);delete legacy.diagnostic;bank.restore(legacy);assert.equal(Object.hasOwn(bank.exportState(),"diagnostic"),false);
  const other=createFunctionalHost({...x.config,scope:{...scope,studentId:"autre"}});
  try{const before=other.exportState();assert.throws(()=>other.restore(saved),/incompatible/);assert.deepEqual(other.exportState(),before);}finally{other.diagnostic.destroy();}
 }finally{controller?.destroy();restored?.diagnostic.destroy();x.destroy();}
});
test("Hôte C2 non authoring : résolveur de confiance et composition indépendante",()=>{
 const scenario=emptyGeneralScenario();
 const bank=createFunctionalHost({scenario,scope,clock:()=>"2026-12-14T18:00:00Z",can:()=>true,
  getContext:()=>({actorId:"system-admin",provenance:"student"}),d3:{systemActors:[{id:"system-admin"}]},
  diagnosticOptions:{engines:engines(),listDefinitions:()=>[independent],resolveDefinition:k=>({id:k.scenarioId,version:k.scenarioVersion,ticketId:k.ticketId,chat:{clientName:"Client",messages:[{id:"question",text:"Bonjour ?",answer:"Bonjour."}]}})}});
 try{assert.equal(bank.diagnostic.open(independent).source.send("question"),true);const raw=json(bank.exportState());assert.equal(raw.version,1);assert.equal(raw.diagnostic.sessions.length,1);bank.restore(raw);assert.equal(bank.diagnostic.open(independent).source.getState().history.length,2);assert.deepEqual(bank.exportState(),raw);}finally{bank.diagnostic.destroy();}
});

test("D3 : confirmation et validation DiagCore uniquement sur prescription explicite du TP",async()=>{
 const x=createProductFixture({scenarioTransform:scenario=>({...scenario,diagnosticDefinitions:scenario.diagnosticDefinitions.map(d=>d.ticketId===key.ticketId?{...d,ticketClosure:{requireDiagnostic:true,confirmation:{messageId:"check",reply:"Oui, il fonctionne à nouveau.",fact:"confirmed",equals:true}}}:d)})});let controller;
 try{
  x.start();const {bank}=x,s=bank.diagnostic.open(key);
  bank.tickets.command("resolve",{ticketId:key.ticketId});assert.throws(()=>bank.tickets.command("close",{ticketId:key.ticketId}),/Clôture non autorisée/);
  assert.equal(bank.tickets.observe().tickets[0].status,"Résolu");
  bank.tickets.command("reject",{ticketId:key.ticketId});assert.equal(bank.tickets.observe().tickets[0].status,"En cours");
  controller=openController(x,s);ok(controller.openLocal(x.pc.assetId));
  const command=value=>executeDiagnosticWindowsCommand({assembly:controller.scopedAssembly(x.pc.assetId),assetId:x.pc.assetId,portId:x.pc.portId,commandId:()=>crypto.randomUUID(),command:value,session:s,getContext:bank.context});
  assert.equal(await command("ipconfig /all").recorded,true);
  await s.choose("hypotheses");await s.choose("hypothesis:0");
  assert.equal(await command("ping 192.168.10.22").recorded,true);
  await s.choose("close");assert.equal(s.observe().diagnostic.phase,"finished");
  assert.equal(bank.tickets.observe().tickets[0].status,"En cours","DiagCore ne résout pas D3 automatiquement.");
  bank.tickets.command("resolve",{ticketId:key.ticketId});assert.throws(()=>bank.tickets.command("close",{ticketId:key.ticketId}),/Clôture non autorisée/);
  assert.equal(s.source.send("check"),true);assert.match(s.source.getState().history.at(-1).text,/à nouveau/);
  bank.tickets.command("close",{ticketId:key.ticketId});assert.equal(bank.tickets.observe().tickets[0].status,"Clôturé");
  assert.equal(bank.diagnostic.list({ticketId:key.ticketId}).length,0);
 }finally{controller?.destroy();x.destroy();}
});
