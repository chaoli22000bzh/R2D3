import test from "node:test";
import assert from "node:assert/strict";
import {createProductFixture,key,independent} from "./fixtures/diagnostic-product-v29.mjs";
import {createAssemblyRemoteAccess} from "../src/assembly-remote-access-v1.js";
import {diagnosticAssembly,executeDiagnosticWindowsCommand} from "../src/diagnostic-adapter-v29.js";
import {executeWindowsNetworkCommand} from "../src/assembly-windows-network-v1.js";
import {createIpScan} from "../src/ip-scanner-v1.js";
import {extractPedagogicalEvidence} from "../src/pedagogical-trace-v29.js";
import {teamviewer} from "../recette-acces-distant-v27/scenario.js";
const clockId=()=>{let n=0;return ()=>"trace-test-"+(++n);};
const json=x=>JSON.parse(JSON.stringify(x));
test("Trace produit D3 : commande non déclarée, deux façades, échanges, refus, export/restauration",async()=>{
 const x=createProductFixture(),{bank}=x,commandId=clockId();
 let remote;
 try{
  x.start();const session=bank.diagnostic.open(key);
  // L'usage indépendant reste indépendant même avec T1 en cours.
  assert.equal(bank.diagnostic.open(independent).source.send("hello"),true);
  const a=diagnosticAssembly({assembly:bank.assembly,session,assetId:x.pc.assetId,getContext:bank.context});
  remote=createAssemblyRemoteAccess({assembly:a,commandId,source:x.source,targets:x.targets,can:()=>true});session.bindRemote(remote);
  assert.equal(remote.beginTeamViewer(x.pc.assetId).code,"authorization_required");
  assert.equal(session.source.send("access"),true);
  const grant=remote.beginTeamViewer(x.pc.assetId);
  assert.equal(grant.status,"ok");
  assert.equal(remote.connectTeamViewer(grant.attempt,"000","SENTINEL-FAUX-MDP").code,"credential_rejected");
  assert.equal(remote.connectTeamViewer(grant.attempt,teamviewer.partnerId,teamviewer.password).status,"ok");
  const scoped=remote.scopedAssembly(x.pc.assetId);
  const declared=executeDiagnosticWindowsCommand({assembly:scoped,assetId:x.pc.assetId,portId:x.pc.portId,commandId,command:"ipconfig /all",session,getContext:bank.context});
  assert.equal(declared.result.success,true);assert.equal(await declared.recorded,true);
  const unmatched=executeDiagnosticWindowsCommand({assembly:scoped,assetId:x.pc.assetId,portId:x.pc.portId,commandId,command:"arp -a",session,getContext:bank.context});
  assert.equal(unmatched.result.success,true);assert.equal(await unmatched.recorded,false);
  // Une autre surface métier, avec ticket actif, ne doit pas créer un second journal.
  const second=executeWindowsNetworkCommand({assembly:bank.assembly,assetId:x.pc.assetId,portId:x.pc.portId,commandId,command:"ping 192.168.10.22"});
  assert.equal(second.success,true);
  bank.tickets.command("note.add",{ticketId:key.ticketId,text:"Contrôle effectué."});
  await session.choose("hypotheses");await session.choose("hypothesis:0");
  const saved=json(x.exportPark()),proof=extractPedagogicalEvidence(saved),entries=proof.timeline;
  assert.equal(entries.filter(e=>e.source==="windows.command").length,3);
  assert.equal(entries.find(e=>e.request.command==="arp -a").context.ticketId,key.ticketId);
  assert.equal(entries.find(e=>e.request.command==="ping 192.168.10.22").context.ticketBinding,"active");
  assert.equal(entries.find(e=>e.source==="chat"&&e.request.id==="hello").context.ticketId,null);
  assert.ok(entries.some(e=>e.action==="remote.teamviewer.connect"&&e.outcome.status==="refusee"));
  assert.equal(JSON.stringify(saved.pedagogicalTrace).includes("SENTINEL-FAUX-MDP"),false);
  assert.ok(entries.some(e=>e.action==="d3.note.add"&&e.reference?.event.ticketId===key.ticketId));
  assert.equal(proof.controls.filter(c=>c.id==="ip").length,1);assert.ok(proof.controls.find(c=>c.id==="ip").sequence);
  const ping=entries.find(e=>e.request.command==="ping 192.168.10.22");assert.ok(ping.effects.every(e=>e.provenance==="system"));
  assert.equal(new Set(entries.map(e=>e.operationId)).size,entries.length);
  const bad=json(saved);bad.pedagogicalTrace.entries[1].sequence=1;
  assert.throws(()=>bank.restore(bad),/invalide/);assert.deepEqual(x.exportPark(),saved);
  bank.restore(saved);assert.equal(remote.observe().find(r=>r.assetId===x.pc.assetId).state,"closed");
  assert.deepEqual(x.exportPark(),saved);
  assert.equal(bank.diagnostic.open(key).observe().observations.length,1);
  assert.equal(scoped.dispatch({commandVersion:1,id:commandId(),type:"asset.power.set",targetId:x.pc.assetId,params:{poweredOn:false}}).status,"rejected");
  assert.deepEqual(x.exportPark(),saved);
  const legacy=json(saved);delete legacy.pedagogicalTrace;bank.restore(legacy);
  assert.equal(Object.hasOwn(x.exportPark(),"pedagogicalTrace"),false);
 }finally{remote?.destroy();bank.destroy();}
});
test("Scanner IP natif : résultat global, annulation et refus ; ARP corrélé au scan",()=>{
 const x=createProductFixture(),{bank}=x,commandId=clockId();
 try{
  x.start();const a=bank.assembly,opts={assembly:a,assetId:x.pc.assetId,portId:x.pc.portId,range:"192.168.10.0/24",commandId};
  const scan=createIpScan(opts);assert.equal(scan.success,true);assert.throws(()=>bank.exportState(),/en cours/);
  while(!scan.step().done){}
  const partial=createIpScan(opts);assert.equal(partial.success,true);partial.step();partial.cancel();
  const invalid=createIpScan({...opts,range:"invalide"});assert.equal(invalid.success,false);
  const rows=x.exportPark().pedagogicalTrace.entries.filter(e=>e.source==="scanner.ip");
  assert.deepEqual(rows.map(e=>e.outcome.status),["reussie","annulee","refusee"]);
  assert.ok(rows[0].outcome.result.rows.length>0);assert.ok(rows[1].outcome.result.processed>0);
  assert.ok(rows[0].effects.every(e=>e.provenance==="system"));
  assert.equal(rows[0].context.ticketId,key.ticketId);
 }finally{bank.destroy();}
});
test("R2 sans ticket : mutations et refus tracés sans changement métier sur refus",()=>{
 const x=createProductFixture(),{bank}=x,commandId=clockId();
 try{
  const a=bank.assembly,cmd={commandVersion:1,id:commandId(),type:"network.ipv4.set",targetId:x.pc.assetId,params:{portId:"absent",configuration:{mode:"static",address:"192.168.1.1",prefix:24,gateway:null,dns:[]}}};
  const before=bank.exportState();
  assert.equal(a.dispatch(cmd).status,"rejected");
  const after=bank.exportState();assert.deepEqual(after.assembly,before.assembly);
  assert.equal(after.pedagogicalTrace.entries.at(-1).context.ticketId,null);
  assert.equal(after.pedagogicalTrace.entries.at(-1).outcome.status,"refusee");
  assert.equal(a.dispatch(cmd).code,"duplicate_command");assert.deepEqual(bank.exportState(),after);
 }finally{bank.destroy();}
});
test("Scanner et commande simultanés : ordre de début, ordre de fin et reprise après restauration",()=>{
 const x=createProductFixture(),{bank}=x,commandId=clockId();
 try{
  x.start();
  const opts={assembly:bank.assembly,assetId:x.pc.assetId,portId:x.pc.portId,commandId};
  const scan=createIpScan({...opts,range:"192.168.10.0/24"});
  assert.equal(scan.step().done,false);
  const command=()=>executeWindowsNetworkCommand({...opts,command:"arp -a"});
  assert.equal(command().success,true);
  scan.cancel();
  const saved=json(x.exportPark()),entries=saved.pedagogicalTrace.entries;
  const [first,second]=entries.slice(-2);
  assert.equal(first.source,"scanner.ip");assert.equal(first.outcome.status,"annulee");
  assert.equal(second.request.command,"arp -a");
  assert.equal(first.sequence+1,second.sequence);
  assert.equal(second.completionSequence+1,first.completionSequence);
  bank.restore(saved);
  assert.equal(command().success,true);
  const next=x.exportPark().pedagogicalTrace.entries;
  assert.deepEqual(next.slice(0,-1),entries);
  assert.equal(next.at(-1).sequence,second.sequence+1);
  assert.equal(next.at(-1).completionSequence,first.completionSequence+1);
  assert.equal(new Set(next.map(e=>e.operationId)).size,next.length);
 }finally{bank.destroy();}
});
