import {verifierPreuves} from "./preuves-recette-v29.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {wifiV29Fixture} from "../recette-wifi-v29/fixture.js";
import {autonomousDefinition,exportAutonomousPark} from "../src/general-park-v28.js";
import {createPedagogicalTrace,extractPedagogicalEvidence} from "../src/pedagogical-trace-v29.js";
import {createProductFixture,key,engines,scope} from "./fixtures/diagnostic-product-v29.mjs";
import {createDiagnosticCatalog} from "../src/diagnostic-definitions-v29.js";
import {createDiagnosticSession} from "../src/diagnostic-session-v29.js";
import {executeDiagnosticWindowsCommand} from "../src/diagnostic-adapter-v29.js";

test("CP01 : gestes R2, états et preuves après réimport sans ticket",()=>{
 const f=wifiV29Fixture({hostOptions:{storageV29:true}});
 let restored;
 try{
  const initial=f.save(),cable=initial.assembly.modules.registry.cables.at(-1);
  const apply=(id,type,params)=>assert.equal(f.command(id,type,params).status,"applied",type);
  f.setup();
  assert.equal(f.connect().status,"applied");
  assert.equal(f.request().status,"applied");
  assert.ok(f.ping().success);
  apply(cable.id,"cable.detach",{end:0});
  assert.equal(f.ping().success,false);
  apply(cable.id,"cable.attach",{end:0,portId:cable.ends[0].portId});
  assert.ok(f.ping().success);
  assert.ok(f.put(f.pc,f.bX).success);
  const spaceId=initial.assembly.modules.storage.usbReserveId;
  const portId=f.pc.ports.find(p=>p.type==="usb-a").id;
  assert.equal(f.command(f.pc.id,"storage.usb.mount",{spaceId,portId:"absent"}).status,"rejected");
  apply(f.pc.id,"storage.usb.mount",{spaceId,portId});
  const letter=f.save().assembly.modules.storage.mounts[0].letter;
  apply(f.pc.id,"storage.file.write",{letter,file:"preuve.txt"});
  const raw=f.save(),definition=autonomousDefinition(raw);
  restored=f.newHost(definition);restored.restore(raw);
  const saved=JSON.parse(JSON.stringify(exportAutonomousPark(restored,definition)));
  assert.deepEqual(saved,raw);
  assert.equal(restored.assembly.query({type:"radio.client.status",targetId:f.pc.id,portId:f.port.id}).apId,f.aps[1].id);
  assert.deepEqual(restored.assembly.query({type:"storage.files",targetId:f.pc.id,letter}).files,["preuve.txt"]);
  const proof=verifierPreuves(saved,"CP01"),rows=proof.timeline;
  assert.equal(proof.identityAuthority,"not-authenticated-by-json");
  assert.deepEqual(proof.controls,[]);
  assert.equal(JSON.stringify(saved.pedagogicalTrace).includes("secret123"),false);
  assert.ok(rows.every((e,i)=>e.context.ticketId===null&&e.sequence===i+1));
  assert.equal(new Set(rows.map(e=>e.operationId)).size,rows.length);
  assert.deepEqual(rows.map(e=>e.action),["radio.plan.set",...Array(3).fill("radio.position.set"),
   "network.wifi.connect","network.dhcp.request","cable.detach","cable.attach","radio.position.set",
   "storage.usb.mount","storage.usb.mount","storage.file.write"]);
  assert.deepEqual(rows.map(e=>e.outcome.status),rows.map((_,i)=>i===9?"refusee":"reussie"));
  assert.equal(rows.at(-1).request.params.file,"preuve.txt");
  assert.equal(rows.at(-2).request.params.spaceId,spaceId);
 }finally{restored?.destroy();f.bank.destroy();}
});

test("CP02 : exception du projecteur déclaré, résultat natif intact, aucun contrôle inventé",async()=>{
 const x=createProductFixture(),{bank,scenario}=x;
 let session;
 try{
  x.start();
  const definition=createDiagnosticCatalog(scenario.diagnosticDefinitions).resolveDefinition(key);
  const config={scope,scenario,clock:x.config.clock,getContext:bank.context,getRevision:()=>bank.assembly.getSnapshot().revision};
  const trace=createPedagogicalTrace(config),errors=[];
  session=createDiagnosticSession({...config,assembly:bank.assembly,engines:engines(),trace,canInteract:()=>true,
   definition:{...definition,projectEvidence(input){
    assert.equal(definition.projectEvidence(input).id,"ip");
    throw Error("projection indisponible");
   }}});
  const {result,recorded}=executeDiagnosticWindowsCommand({assembly:bank.assembly,session,assetId:x.pc.assetId,portId:x.pc.portId,
   command:"ipconfig /all",commandId:()=>"cp02-ip",getContext:bank.context,onError:e=>errors.push(e.message)});
  assert.equal(result.success,true);assert.equal(await recorded,false);
  assert.deepEqual(errors,["projection indisponible"]);
  assert.deepEqual(session.observe().observations,[]);
  const saved=trace.exportState();
  assert.deepEqual(createPedagogicalTrace({...config,saved}).exportState(),saved);
  assert.equal(saved.entries.length,1);
  const [e]=saved.entries;
  assert.equal(e.context.ticketId,key.ticketId);
  assert.equal(e.outcome.status,"reussie");
  assert.equal(e.request.command,"ipconfig /all");
  assert.match(JSON.stringify(e.outcome.result),/PC01/);
 }finally{session?.destroy?.();bank.destroy();}
});

for(const retour of [false,true])test("CP02 : changement d’acteur avant acquittement"+(retour?" avec retour immédiat":""),async()=>{
 const x=createProductFixture(),{bank}=x;
 try{
  x.start();
  const session=bank.diagnostic.open(key);
  const op=executeDiagnosticWindowsCommand({assembly:bank.assembly,session,assetId:x.pc.assetId,portId:x.pc.portId,
   command:"ping 192.168.10.22",commandId:()=>"cp02-transfert",getContext:bank.context});
  assert.equal(op.result.success,true);
  x.setActor("user-2");
  if(retour)x.setActor("user-1");
  assert.equal(await op.recorded,false);
  assert.equal(session.source.getState().facts.confirmed,false);
  assert.ok(!session.observe().diagnostic.completed.includes("ping"));
  x.setActor("user-1");
  const raw=x.exportPark(),proof=extractPedagogicalEvidence(raw);
  assert.equal(proof.timeline.filter(e=>e.request.command==="ping 192.168.10.22"&&e.context.actorId==="user-1").length,1);
  assert.deepEqual(proof.controls,[]);
  bank.restore(raw);
  assert.ok(!bank.diagnostic.open(key).observe().diagnostic.completed.includes("ping"));
 }finally{bank.destroy();}
});
