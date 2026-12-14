import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import {createDiagnosticFixture,key,scope} from "./fixtures/diagnostic-native-v29.mjs";
import {createDiagnosticHost} from "../src/diagnostic-host-v29.js";
import {diagnosticAssembly,executeDiagnosticWindowsCommand} from "../src/diagnostic-adapter-v29.js";
const template=JSON.parse(readFileSync(new URL("../vendor/identity-access-v1/cybernet.json",import.meta.url),"utf8"));
function engines(){const context={console};context.window=context;context.globalThis=context;vm.createContext(context);for(const p of ["chatcore.js","diagcore.js"])vm.runInContext(readFileSync(new URL("../vendor/diagnostic-v29/"+p,import.meta.url),"utf8"),context);return context;}
const make=opts=>createDiagnosticFixture({template,engines:engines(),...opts});
const ok=r=>assert.equal(r.status,"ok",JSON.stringify(r));
const applied=r=>assert.equal(r.status,"applied",JSON.stringify(r));
const command=(x,assembly,value)=>executeDiagnosticWindowsCommand({assembly,assetId:x.pc.assetId,portId:x.pc.portId,commandId:x.commandId,command:value,session:x.session,getContext:x.getContext});
function bind(x){x.session.bindRemote(x.controller);}
function row(x,id=x.pc.assetId){return x.controller.observe().find(r=>r.assetId===id);}
test("ChatCore et DiagCore indépendants ; aucune session distante nécessaire",()=>{
 const a=make({definitionTransform:d=>({...d,diagnostic:null})});
 const b=make({definitionTransform:d=>({...d,chat:null,chatAuthorization:null,projectFacts:null})});
 try{assert.equal(a.session.observe().diagnostic,null);assert.equal(a.session.source.send("check"),true);assert.equal(b.session.source,null);assert.equal(b.session.observe().diagnostic.phase,"checks");assert.equal(a.host.exportState().format,"r2d3-diagnostic-state");}finally{a.destroy();b.destroy();}
});
test("TeamViewer réel réservé au poste, RDS indépendant, dialogue et provenance conservés",()=>{
 const x=make();try{
  bind(x);assert.equal(x.controller.beginTeamViewer(x.pc.assetId).code,"authorization_required");
  assert.equal(x.session.source.send("access"),true);
  assert.equal(row(x).authorized,true);assert.equal(row(x,x.srv.assetId).authorized,false);
  const a=x.controller.beginTeamViewer(x.pc.assetId);ok(a);
  assert.equal(x.controller.connectTeamViewer(a.attempt,"000",a.password).code,"credential_rejected");
  ok(x.controller.connectTeamViewer(a.attempt,a.partnerId,a.password));ok(x.controller.openRds(x.srv.assetId,x.technician,1));
  assert.equal(row(x).state,"connected");assert.equal(row(x,x.srv.assetId).state,"connected");
  assert.equal(x.session.observe().turns[0].actorId,"technicien-n1");
  x.setActor("technicien-n2");assert.equal(row(x).state,"closed");assert.equal(row(x,x.srv.assetId).state,"closed");assert.equal(row(x).authorized,false);
  assert.equal(x.session.source.send("access"),false);assert.equal(x.session.source.getState().history.length,3);
  assert.equal(x.host.open(key),x.session);
 }finally{x.destroy();}
});
test("Commande native exécutée une seule fois ; contrôle avant hypothèse, pas de résultat dans ChatCore",async()=>{
 const x=make();try{
  bind(x);ok(x.controller.openLocal(x.pc.assetId));const native=x.controller.scopedAssembly(x.pc.assetId);
  let queries=0;const observed={...native,query(q){if(q.type==="network.pingAddress")queries++;return native.query(q);}};
  const {result,recorded}=command(x,observed,"ping "+x.ip);
  assert.equal(result.success,true);assert.equal(await recorded,true);assert.equal(queries,1);
  assert.equal(x.session.observe().observations.length,1);assert.equal(x.session.observe().diagnostic.completed.includes("ping"),true);
  assert.equal(x.session.observe().observations[0].result.observation.text,result.output);assert.equal(x.session.source.getState().history.length,1);
  assert.equal(await x.session.recordNative({operationId:x.session.observe().observations[0].operationId,assetId:x.pc.assetId,kind:"windows.command",request:{command:"ping "+x.ip},result}),false);
  assert.equal(x.session.observe().observations.length,1);
 }finally{x.destroy();}
});
test("Panne native, hypothèse, réparation réelle, contrôle récent et clôture distincte",async()=>{
 const x=make();try{
  bind(x);ok(x.controller.openLocal(x.pc.assetId));const native=x.controller.scopedAssembly(x.pc.assetId);
  const c=x.cable(),end=c.ends.findIndex(e=>e?.portId===x.pc.portId);assert.ok(end>=0);
  applied(native.dispatch({commandVersion:1,id:x.commandId(),type:"cable.detach",targetId:c.id,params:{end}}));assert.equal(x.reachable(),false);
  const initial=command(x,native,"ping "+x.ip);assert.equal(initial.result.success,false);assert.equal(await initial.recorded,true);
  await x.session.choose("hypotheses");await x.session.choose("hypothesis:1");assert.equal(x.session.observe().diagnostic.phase,"checks");
  await x.session.choose("hypotheses");await x.session.choose("hypothesis:0");assert.equal(x.session.observe().diagnostic.phase,"work");
  await x.session.choose("close");assert.equal(x.session.observe().diagnostic.phase,"work");assert.equal(x.session.source.send("check"),true);assert.match(x.session.source.getState().history.at(-1).text,/ne peux pas/);
  const proxy=diagnosticAssembly({assembly:native,session:x.session,assetId:x.pc.assetId,getContext:x.getContext});
  applied(proxy.dispatch({commandVersion:1,id:x.commandId(),type:"cable.attach",targetId:c.id,params:{end,portId:x.pc.portId}}));await x.session.whenIdle();assert.equal(x.reachable(),true);
  assert.equal(x.session.observe().diagnostic.interventions.length,1);await x.session.choose("close");assert.equal(x.session.observe().diagnostic.phase,"work");
  assert.equal(x.session.source.send("check"),true);assert.match(x.session.source.getState().history.at(-1).text,/ne peux pas/);
  const verified=command(x,native,"ping "+x.ip);assert.equal(verified.result.success,true);assert.equal(await verified.recorded,true);
  assert.equal(x.session.source.send("check"),true);assert.match(x.session.source.getState().history.at(-1).text,/à nouveau/);await x.session.choose("close");assert.equal(x.session.observe().diagnostic.phase,"finished");
 }finally{x.destroy();}
});
test("Sauvegarde native et bloc unique, restauration sans rejeu ni autorisation distante",async()=>{
 const x=make();let restored;try{
  bind(x);x.session.source.send("access");const a=x.controller.beginTeamViewer(x.pc.assetId);ok(a);ok(x.controller.connectTeamViewer(a.attempt,a.partnerId,a.password));
  const result=command(x,x.controller.scopedAssembly(x.pc.assetId),"ipconfig /all");assert.equal(await result.recorded,true);
  await x.session.choose("hypotheses");await x.session.choose("hypothesis:0");
  const savedAssembly=x.assembly.exportState(),savedDiagnostic=x.host.exportState();
  restored=make({savedAssembly,savedDiagnostic});bind(restored);
  assert.equal(restored.session.observe().diagnostic.phase,"work");assert.deepEqual(restored.host.exportState(),savedDiagnostic);assert.equal(row(restored).state,"closed");assert.equal(row(restored).authorized,false);
  assert.equal(restored.controller.beginTeamViewer(restored.pc.assetId).code,"authorization_required");
  assert.equal(restored.session.source.send("access"),true);assert.equal(row(restored).authorized,true);
  assert.throws(()=>createDiagnosticHost({assembly:restored.assembly,scope:{...scope,studentId:"autre"},resolveDefinition:()=>null,getContext:restored.getContext,engines:engines(),saved:savedDiagnostic}),/incompatible/);
  assert.throws(()=>restored.host.open({...key,ticketId:"inconnu"}),/introuvable/);
 }finally{restored?.destroy();x.destroy();}
});
