import test from "node:test";
import assert from "node:assert/strict";
import {createPedagogicalTrace,traceOperationId,extractPedagogicalEvidence,traceWindowsCommand} from "../src/pedagogical-trace-v29.js";

const scope={studentId:"eleve-test",tpId:"tp-test",copyId:"copie-1",generation:1};
const scenario={scenarioId:"parc-test",scenarioVersion:"1"};
const fixture=(saved,extra={})=>{
 let revision=0,actor="N1",ticket="T1";
 const config={scope,scenario,clock:()=>"2026-12-14T20:00:00Z",getContext:()=>({actorId:actor,provenance:"student",step:"M1"}),getRevision:()=>revision,getTicket:()=>ticket?{id:ticket}:null,saved,...extra};
 return {trace:createPedagogicalTrace(config),config,advance:()=>++revision,actor:id=>actor=id,ticket:id=>ticket=id};
};
const command=(id,type="network.ipv4.set")=>({source:"assembly",action:type,targetId:"PC01",operationId:id,request:{params:{portId:"eth0",configuration:{mode:"static",address:"192.168.10.11",prefix:24}}}});
test("TR-01/03/07/09 : identité technique, ordre avant exécution, ticket explicite ou actif, step",()=>{
 const f=fixture(),t=f.trace;
 t.run(command("ip-1"),()=>({status:"applied",changed:true,revision:f.advance()}));
 t.run({...command("ip-2"),ticketId:null},()=>({status:"rejected",code:"forbidden"}));
 f.actor("N2");
 t.run({...command("ip-3"),ticketId:"T1",diagnostic:{scenarioId:"diag",scenarioVersion:"1",ticketId:"T1"}},()=>({status:"applied",result:{success:false,code:"unreachable"}}));
 const s=t.exportState();
 assert.equal(s.workspaceId,"copie-1");assert.equal(s.generation,1);
 assert.deepEqual(s.entries.map(x=>x.sequence),[1,2,3]);
 assert.deepEqual(s.entries.map(x=>[x.context.actorId,x.context.ticketId,x.context.ticketBinding,x.context.step,x.outcome.status]),[
  ["N1","T1","active","M1","reussie"],["N1",null,"explicit","M1","refusee"],["N2","T1","explicit","M1","echouee"]]);
 assert.equal(s.entries[0].request.params.configuration.address,"192.168.10.11");
 assert.equal(s.entries[0].revisionBefore,0);assert.equal(s.entries[0].revisionAfter,1);
});
test("TR-12 : une intention, effet ARP unique, double demande et répétition volontaire distinctes",()=>{
 const f=fixture(),t=f.trace;let calls=0;
 const arp=command("arp-1","network.arpLearn");
 const spec={source:"windows.command",action:"windows.command",targetId:"PC01",operationId:"ping-1",request:{command:"ping 192.168.10.22",portId:"eth0"}};
 const result=t.run(spec,()=>{
  const inner=t.run(arp,()=>t.run(arp,()=>{calls++;return {status:"applied",changed:true,revision:f.advance()};}));
  assert.equal(traceOperationId(inner),"arp-1");
  return {success:true,output:"Réponse de 192.168.10.22."};
 });
 assert.equal(traceOperationId(result),"ping-1");
 assert.equal(t.run(spec,()=>{calls++;}).code,"duplicate_command");
 assert.equal(t.run(arp,()=>{calls++;}).code,"duplicate_command");
 t.run({...spec,operationId:"ping-2"},()=>({success:false,output:"Délai dépassé."}));
 const saved=t.exportState();
 assert.equal(calls,1);assert.equal(saved.entries.length,2);
 assert.equal(saved.entries[0].effects.length,1);assert.equal(saved.entries[0].effects[0].provenance,"system");
 assert.equal(saved.entries[1].outcome.status,"echouee");
 const f2=fixture(saved);assert.deepEqual(f2.trace.exportState(),saved);
 assert.equal(f2.trace.run(spec,()=>{throw Error("rejeu interdit");}).code,"duplicate_command");
});
test("TR-05/06 : scan partiel, sauvegarde bloquée pendant l'action, contexte capturé",()=>{
 const f=fixture(),t=f.trace;
 const op=t.begin({source:"scanner.ip",action:"scanner.ip.scan",targetId:"PC01",request:{range:"192.168.10.1-254",portId:"eth0"},guardActor:true});
 assert.throws(()=>t.exportState(),/en cours/);
 op.within(()=>t.run(command("arp-scan","network.arpLearn"),()=>({status:"applied",revision:f.advance()})));
 f.actor("N2");assert.equal(op.valid(),false);
 op.finish({success:false,code:"scan_cancelled",processed:1,rows:[{ip:"192.168.10.22",name:"SRV"}]},{status:"annulee"});
 op.finish({success:true});
 const s=t.exportState();assert.equal(s.entries.length,1);assert.equal(s.entries[0].context.actorId,"N1");
 assert.equal(s.entries[0].outcome.status,"annulee");assert.equal(s.entries[0].outcome.result.rows[0].ip,"192.168.10.22");
 const stale=t.begin({source:"scanner.ip",action:"scanner.ip.scan",guardActor:true});
 f.ticket("T2");assert.equal(stale.valid(),false);
 stale.finish({success:false},{status:"annulee"});
});
test("Filtrage des secrets et commande inconnue ; aucun second résultat d'authentification",()=>{
 const {trace:t}=fixture();
 t.run({...command("identity","identity.command"),request:{params:{request:{type:"session.open",params:{accountId:"A",password:"SECRET-1",credentialRevision:123,value:"SECRET-2"}}}}},()=>({status:"applied",result:{success:false,data:{password:"SECRET-3",value:"SECRET-4"},code:"credential_rejected"}}));
 t.run({source:"remote",action:"remote.teamviewer.prepare",targetId:"PC01"},()=>({status:"ok",partnerId:"SECRET-5",password:"SECRET-6"}));
 t.run({source:"windows.command",action:"windows.command",request:{command:"echo SECRET-7"}},()=>({success:false,output:"echo SECRET-7 inconnu"}));
 t.run({...command("field","asset.field"),request:{params:{key:"password",value:"SECRET-8"}}},()=>({status:"rejected"}));
 const s=t.exportState();assert.equal(JSON.stringify(s).includes("SECRET-"),false);
 assert.equal(s.entries[0].request.params.request.params.accountId,"A");
 assert.equal(s.entries[0].outcome.result.result.code,"credential_rejected");
 assert.equal(s.entries[2].request.command,"commande_non_reconnue");
 assert.equal(traceWindowsCommand(" NSLOOKUP -TYPE=MX example.test "),"nslookup -type=mx example.test");
});
test("TR-07/10 : extraction des références métier, contrôles et historique antérieur sans ordre inventé",()=>{
 const {trace:t}=fixture();
 t.run({source:"d3",action:"d3.start",ticketId:"T1"},()=>({id:"T1"}),{ref:()=>({source:"d3",revision:2,ticketId:"T1"})});
 t.run({source:"chat",action:"chat.send",ticketId:"T1"},()=>true,{ref:()=>({source:"chat",scenarioId:"diag",scenarioVersion:"1",ticketId:"T1",historyIndex:1})});
 t.run({...command("obs"),ticketId:"T1"},()=>({status:"applied"}));
 const raw={format:"r2d3-functional-state",scope:{studentId:scope.studentId,tpId:scope.tpId},assembly:scenario,pedagogicalTrace:t.exportState(),
 d3:{events:[{revision:1,action:"create",ticketId:"T1"},{revision:2,action:"start",ticketId:"T1"}],tickets:[{id:"T1",notes:[]}]},
 diagnostic:{sessions:[{scenarioId:"diag",scenarioVersion:"1",ticketId:"T1",turns:[{historyIndex:1}],chat:{history:[{role:"client",text:"Bonjour"},{role:"me",text:"Test"},{role:"client",text:"Oui"}]},decisions:[],observations:[{operationId:"obs",result:{executed:true}}]}]}};
 const snapshot=JSON.stringify(raw),out=extractPedagogicalEvidence(raw);
 assert.equal(JSON.stringify(raw),snapshot);assert.equal(out.identityAuthority,"not-authenticated-by-json");
 assert.equal(out.timeline[0].reference.event.action,"start");assert.equal(out.timeline[1].reference.messages[1].role,"client");
 assert.equal(out.controls[0].sequence,3);assert.deepEqual(out.unsequenced,[{source:"d3",revision:1}]);
 const bad=JSON.parse(snapshot);bad.pedagogicalTrace.entries[1].sequence=1;assert.throws(()=>extractPedagogicalEvidence(bad),/invalide/);
 const legacy=JSON.parse(snapshot);delete legacy.pedagogicalTrace;assert.equal(extractPedagogicalEvidence(legacy).coverage,"legacy");
});
test("Restauration : scope/génération, doublon d'effet, ancienne sauvegarde et absence de rejeu",()=>{
 const f=fixture();f.trace.run(command("c1"),()=>({status:"applied"}));const s=f.trace.exportState();
 assert.throws(()=>fixture(s,{scope:{...scope,studentId:"autre"}}),/incompatible/);
 assert.throws(()=>fixture(s,{scope:{...scope,generation:2}}),/incompatible/);
 const bad=JSON.parse(JSON.stringify(s));bad.entries[0].effects.push({source:"assembly",action:"network.arpLearn",provenance:"system",operationId:"c1",outcome:{status:"reussie",result:{}}});
 assert.throws(()=>fixture(bad),/dupliqué/);
 const old=fixture(undefined,{legacy:true});assert.equal(old.trace.hasEntries(),false);
 old.trace.run(command("new"),()=>({status:"applied"}));assert.equal(old.trace.exportState().coverage,"since-import");
 f.trace.dispose();assert.equal(f.trace.run(command("c2"),()=>{throw Error("ne doit pas être exécutée");}).code,"trace_context_obsolete");
});
