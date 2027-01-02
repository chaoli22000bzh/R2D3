import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {open,cloudLogin} from "./canon-fixture.mjs";
import {lab} from "./canon-lab.mjs";
import {withOriginals} from "./originals-delivery.mjs";
import {defaults} from "../src/canon-scan.js";
import {readOriginalsEvidence} from "../src/originals-evidence.js";
import {createPedagogicalTrace} from "../src/pedagogical-trace-v29.js";

const load=name=>JSON.parse(readFileSync(new URL("./fixtures/canon-r6-smtp/"+name+".json",import.meta.url)));
const rules={actorId:"user-4",scanner:"asset-5",pc:"asset-3",expectedPages:[1,2],requireIncident:false};
const verdict=(trace,opts={})=>readOriginalsEvidence(trace,{...rules,...opts});
const packet=(t,n)=>t.entries[n-1].r2;
const detail=(t,n)=>packet(t,n).detail033;
const resume=raw=>open({raw,mfc:{id:rules.scanner},pc:{id:rules.pc}}).bank.destroy();
const bytes=o=>Buffer.byteLength(JSON.stringify(o));

test("R6 • états exportés et trace SMTP, vérification globale des pages",()=>{
 const initial=load("initial"),final=load("final"),t=load("trace");
 resume(initial);resume(final);
 assert.deepEqual(t,final.pedagogicalTrace);
 assert.deepEqual(initial.pedagogicalTrace.entries,t.entries.slice(0,81));
 for(const n of [87,88]){
  assert.deepEqual(detail(t,n).acquisitions,[2,5]);
  assert.equal(detail(t,n).acquisition,5);
 }
 for(const n of [89,90,91]){
  const d=detail(t,n);
  assert.ok(!("acquisitions" in d));
  assert.deepEqual([d.id,d.scanId,d.acquisition,d.pageCount],[1,"scan-1",5,2]);
 }
 const result=verdict(t);
 assert.deepEqual([result.technical,result.documentary,result.verified,result.procedure],[true,true,true,true]);
 assert.equal(verdict(t,{through:90}).verified,false);
 assert.equal(verdict(t,{expectedPages:[2,1]}).documentary,false);
 assert.equal(verdict(t,{from:84}).documentary,null);
 assert.equal(verdict(t,{from:84}).technical,true);
});

test("R6 • discordances entre les deux événements et le fichier",()=>{
 const final=load("final");
 const host=open({raw:final});
 try{
  const reject=change=>{
   const raw=structuredClone(final);
   change(raw.pedagogicalTrace,raw.assembly.modules.canonScan[0].jobs[0]);
   assert.throws(()=>host.bank.restore(raw));
  };
  for(const n of [87,88]){
   for(const ids of [[5,2],[5,5],[2],[4,5],[2,4,5],[],null]){
    reject(t=>detail(t,n).acquisitions=ids);
    const t=load("trace");detail(t,n).acquisitions=ids;
    assert.equal(verdict(t).documentary,null);
   }
   reject(t=>delete detail(t,n).acquisitions);
   reject(t=>detail(t,n).pageCount=1);
   reject(t=>detail(t,n).settings.dpi=600);
  }
  reject(t=>detail(t,89).acquisitions=[2,5]);
  reject(t=>detail(t,91).page=3);
  reject(t=>detail(t,88).acquisition=2);
  reject((t,j)=>j.prior[0].input=[-3]);
  reject((t,j)=>j.prior[0].revision=4);
  reject(t=>{for(const n of [87,88])detail(t,n).acquisitions=[4,5]});
  reject(t=>detail(t,83).actorId="user-7");
  reject(t=>detail(t,83).scanner="asset-3");
  reject(t=>detail(t,83).settings.source="adf");
 }finally{host.bank.destroy()}
});

test("R6 • ancienne série ou lecture limitée, aucun rapprochement depuis la seule dernière page",()=>{
 const raw=load("final"),t=raw.pedagogicalTrace;
 for(const n of [87,88])delete detail(t,n).acquisitions;
 resume(raw);
 assert.equal(verdict(t).documentary,null);
 for(const n of [83,86,87]){
  const partial=load("final"),trace=partial.pedagogicalTrace;
  trace.entries[n-1].r2={v:1,limite:true};
  resume(partial);
  const p=verdict(trace);
  assert.deepEqual([p.technical,p.documentary,p.coverage],[true,null,"partial"]);
 }
 for(const change of [
  t=>detail(t,83).actorId="user-7",t=>detail(t,83).scanner="asset-6",
  t=>detail(t,83).settings.source="adf",t=>detail(t,86).settings.dpi=600,
  t=>detail(t,87).pageCount=1,t=>detail(t,86).pages=[3],
  t=>t.entries[83].action="winprint.acquire"
 ]){
  const t=load("trace");change(t);
  const p=verdict(t);
  assert.deepEqual([p.technical,p.documentary],[true,null]);
 }
});

function setup(t){
 const h=lab("smtp",{},withOriginals);t.after(()=>h.bank.destroy());
 const rev=()=>h.bank.assembly.query({type:"winprint.originals",targetId:h.mfc.id}).revision;
 const read=(append=false,source="plate")=>{
  const before=rev();
  assert.ok(h.send("winprint.acquire",{revision:before,settings:{...defaults,source},...(append?{appendTo:before}:{})}).success);
 };
 const send=(extra={})=>h.scan({acquisition:rev(),seriesEnd:rev(),...extra});
 const place=()=>h.send("winprint.originals",{revision:rev(),action:"move",sheet:"s1",source:"adf",to:"plate"});
 return {...h,rev,read,sendSeries:send,place};
}
test("R6 • deux lectures de la même feuille, deux références et deux consultations",t=>{
 const h=setup(t);h.place();h.read();h.read(true);
 const sent=h.sendSeries();assert.deepEqual(sent.detail033.acquisitions,[2,3]);
 assert.ok(h.view(1).success);
 assert.ok(h.send("winprint.canonView",{scanner:h.mfc.id,id:1,page:1,event:"page",sessionId:h.sessionId},h.pc).success);
 const raw=h.save();resume(raw);
 const p=verdict(raw.pedagogicalTrace,{expectedPages:[1,1]});
 assert.deepEqual([p.documentary,p.procedure,p.verified],[true,true,true]);
});
test("R6 • aucune liste sur un original unique ou le chargeur",t=>{
 const h=setup(t);h.read();h.sendSeries();h.read(false,"adf");h.scan({acquisition:h.rev()});
 const events=h.save().pedagogicalTrace.entries.map(e=>e.r2?.detail033).filter(d=>["canonStart","canonSend"].includes(d?.operation));
 assert.equal(events.length,4);assert.ok(events.every(d=>!Object.hasOwn(d,"acquisitions")));
});
test("R6 • confidentialité stricte indépendante de la couverture documentaire",t=>{
 const h=setup(t);h.place();h.read();h.read(true);
 assert.ok(h.sendSeries({to:"scan@agence.test"}).success);
 h.read();h.read(true);assert.ok(h.sendSeries().success);
 const trace=h.save().pedagogicalTrace;
 for(const e of trace.entries)if(e.action==="winprint.acquire")e.r2={v:1,limite:true};
 const p=verdict(trace,{expectedPages:[1,1]});
 assert.deepEqual([p.technical,p.documentary,p.procedure,p.confidentialityError,p.disclosures.length],[true,null,false,true,1]);
 assert.equal(verdict(trace,{confidentiality:"report"}).procedure,null);
});

test("R6 • plafonds en octets, paquet entier ou marqueur limite, jamais de liste tronquée",()=>{
 const make=()=>createPedagogicalTrace({scope:{studentId:"test",tpId:"test"},scenario:{scenarioId:"test",scenarioVersion:"1"},
  clock:()=>new Date().toISOString(),getRevision:()=>0,getContext:()=>({actorId:rules.actorId,provenance:"student"}),workspaceId:"recette"});
 const base=detail(load("trace"),88);
 const send=(trace,d)=>{
  trace.run({source:"assembly",action:"scan.submit",targetId:rules.scanner,request:{params:{}}},
   ()=>({status:"applied",result:{success:true,detail033:d}}),{status:"reussie"});
  return trace.exportState().entries.at(-1).r2;
 };
 const packet={v:1,detail033:{...base}};
 const d=packet.detail033;
 while(bytes(packet)<8192){
  d.acquisitions.push(++d.acquisition);d.pageCount++;d.quality.push("readable");
 }
 const limited={v:1,limite:true};
 if(bytes(packet)>8192)assert.deepEqual(send(make(),d),limited);
 d.acquisition=d.acquisitions.at(-2);d.acquisitions.pop();d.pageCount--;d.quality.pop();
 d.scanId+="x".repeat(8192-bytes(packet));
 assert.equal(bytes(packet),8192);
 const trace=make();
 for(let i=0;i<6;i++)assert.deepEqual(send(trace,d),packet);
 assert.deepEqual(send(trace,base),limited);
 assert.deepEqual(send(make(),{...d,scanId:d.scanId+"x"}),limited);
});
test("R6 • reprise pendant l’aperçu, ancien et nouveau format",t=>{
 const h=setup(t);h.place();h.read();h.read(true);
 const r=h.start({acquisition:h.rev(),seriesEnd:h.rev()});
 assert.ok(r.success);
 for(const legacy of [false,true]){
  const raw=h.save();
  if(legacy){
   delete raw.assembly.modules.canonScan[0].jobs[0].seriesListed;
   delete raw.pedagogicalTrace.entries.at(-1).r2.detail033.acquisitions;
  }
  const re=open({...h.data,raw});
  try{
   const sent=re.send("scan.submit",{canonId:r.detail033.id});
   assert.ok(sent.success);
   assert.deepEqual(sent.detail033.acquisitions,legacy?undefined:[2,3]);
   resume(re.save());
  }finally{re.bank.destroy()}
 }
});
test("R6 • série réelle au-delà du budget cumulé, intégrité du fichier après reprise",t=>{
 const h=setup(t);h.place();h.read();
 for(let i=1;i<125;i++)h.read(true);
 const receipt=h.sendSeries();
 assert.equal(receipt.detail033.acquisitions.length,125);
 assert.equal(receipt.detail033.received,true);
 const raw=h.save(),trace=raw.pedagogicalTrace;
 assert.equal(trace.entries.at(-1).r2.limite,true);
 assert.equal(raw.assembly.modules.canonScan[0].jobs[0].prior.length,124);
 assert.equal(verdict(trace).documentary,null);
 resume(raw);
});

for(const destination of ["smtp","usb","smb","cloud"])test("R6 • double reprise, pages et bornes "+destination,()=>{
 const get=file=>JSON.parse(readFileSync(new URL("./fixtures/canon-r6-"+destination+"/"+file+".json",import.meta.url)));
 const initial=get("initial"),final=get("final"),trace=get("trace");
 assert.deepEqual(final.pedagogicalTrace,trace);
 assert.deepEqual(trace.entries.slice(0,initial.pedagogicalTrace.entries.length),initial.pedagogicalTrace.entries);
 resume(initial);
 const read=trace.entries.filter(e=>e.r2?.detail033?.operation==="acquire");
 assert.deepEqual(read.map(e=>e.r2.detail033.after.revision),[2,5]);
 const events=trace.entries.map(e=>e.r2?.detail033).filter(d=>d?.version===2);
 const transfer=events.filter(d=>["canonStart","canonSend"].includes(d.operation));
 assert.equal(transfer.length,2);
 for(const d of transfer){
  assert.equal(d.destination,destination==="usb"?"usb_key":destination);
  assert.deepEqual([d.acquisitions,d.acquisition,d.actorId,d.scanner,d.pageCount],[[2,5],5,rules.actorId,rules.scanner,2]);
 }
 const views=events.filter(d=>d.operation==="canonView");
 assert.deepEqual(views.map(d=>[d.event,d.page]),[["open",1],["page",1],["page",2]]);
 for(const d of views){
  assert.deepEqual([d.id,d.scanId,d.pc,d.actorId,d.acquisition,d.pageCount],[transfer[1].id,transfer[1].scanId,rules.pc,rules.actorId,5,2]);
  assert.ok(!Object.hasOwn(d,"acquisitions"));
  if(destination==="usb")assert.equal(d.safe,true);
 }
 const p=verdict(trace);
 assert.deepEqual([p.technical,p.documentary,p.verified,p.procedure],[true,true,true,true]);
 const partial=verdict(trace,{from:read[0].sequence+1});
 assert.deepEqual([partial.technical,partial.documentary],[true,null]);
 assert.equal(verdict(trace,{through:trace.entries.at(-1).sequence-1}).verified,false);
 const sizes=trace.entries.filter(e=>e.r2).map(e=>bytes(e.r2));
 assert.ok(Math.max(...sizes)<=8192&&sizes.reduce((a,b)=>a+b,0)<=49152);
 const modules=final.assembly.modules;
 const sessionId=modules.identity.sessions.find(s=>s.active&&s.machineId===rules.pc&&modules.outlook[s.profileId]?.accounts.length)?.id;
 assert.ok(sessionId);
 let raw=final;
 for(let i=0;i<2;i++){
  const h=open({raw,pc:{id:rules.pc},mfc:{id:rules.scanner},sessionId});
  try{
   if(destination==="cloud")assert.ok(h.send("cloud.authenticate",cloudLogin,h.pc).success);
   assert.deepEqual(h.files()[0].document.pages.map(p=>p.face),[1,2]);
   raw=JSON.parse(JSON.stringify(h.save()));
   assert.equal(verdict(raw.pedagogicalTrace).procedure,true);
  }finally{h.bank.destroy()}
 }
 const corrupt=get("final");
 corrupt.assembly.modules.canonScan[0].jobs[0].prior[0].input=[-3];
 assert.throws(()=>resume(corrupt));
});
