import test from "node:test";
import assert from "node:assert/strict";
import {lab} from "./canon-lab.mjs";
import {withOriginals} from "./originals-delivery.mjs";
import {defaults} from "../src/canon-scan.js";
import {targets,open,cloudLogin} from "./canon-fixture.mjs";
import {readOriginalsEvidence} from "../src/originals-evidence.js";

function setup(t,k="smtp",extra={}){
 const h=lab(k,extra,withOriginals);t.after(()=>h.bank.destroy());h.login();
 const rev=()=>h.bank.assembly.query({type:"winprint.originals",targetId:h.mfc.id}).revision;
 const act=(action,source,sheet=null,to)=>{const r=h.send("winprint.originals",{action,source,sheet,...(to?{to}:{}),revision:rev()});assert.ok(r.success,JSON.stringify(r));return r;};
 const scan=(source="adf",route={})=>{
  assert.ok(h.send("winprint.acquire",{revision:rev(),settings:{...defaults,source}}).success);
  const r=h.scan({acquisition:rev(),...route});assert.ok(r.success,JSON.stringify(r));return r.detail033.id;
 };
 const mount=()=>{if(k==="usb_key"){h.send("storage.usb.remove",targets.usb_key,h.pc);h.plug(h.mfc);}};
 const view=(id,pages=1)=>{
  if(k==="usb_key"){
   assert.ok(h.send("winprint.canonEject",targets.usb_key).success);
   assert.ok(h.send("storage.usb.remove",targets.usb_key).success);assert.ok(h.plug(h.pc).success);
  }
  assert.ok(h.view(id).success);
  for(let page=1;page<pages;page++)assert.ok(h.send("winprint.canonView",{id,scanner:h.mfc.id,page,event:"page",sessionId:h.sessionId},h.pc).success);
  mount();
 };
 const rules={scanner:h.mfc.id,pc:h.pc.id,actorId:"user-4",expectedPages:[1,2,3],...extra};
 const proof=(opts={},trace=h.save().pedagogicalTrace)=>readOriginalsEvidence(trace,{...rules,...opts});
 function incident(consult=true){const id=scan();if(consult)view(id);return id;}
 function comparison({first=true,second=false}={}){
  act("move","output","s1","plate");const a=scan("plate");if(first)view(a);
  if(second){const b=scan("plate");view(b);}
  act("move","plate","s1","desk");act("move","output",null,"desk");
 }
 function correct({individual=false,pages=3,flipActor,viewActor}={}){
  const actor=h.context.actorId;if(flipActor)h.context.actorId=flipActor;
  if(individual)for(const id of ["s1","s2","s3"])act("flip","desk",id);
  else{act("flip","desk");act("reverse","desk");}
  h.context.actorId=actor;act("move","desk",null,"adf");const id=scan();
  if(viewActor)h.context.actorId=viewActor;view(id,pages);h.context.actorId=actor;return id;
 }
 return {...h,rev,act,scan,view,proof,incident,comparison,correct,rules};
}
const verdict=p=>[p.technical,p.documentary,p.procedure];
for(const k of Object.keys(targets))test("O4 • les trois verdicts et reprise réelle "+k,t=>{
 const h=setup(t,k);assert.deepEqual(verdict(h.proof()),[null,null,null]);
 h.incident();assert.deepEqual(verdict(h.proof()),[true,false,false]);
 h.comparison();h.correct();const p=h.proof();assert.deepEqual(verdict(p),[true,true,true]);
 assert.ok(p.sequence.incident<p.sequence.incidentViewed&&p.sequence.incidentViewed<p.sequence.comparison&&p.sequence.comparison<p.sequence.comparisonViewed&&p.sequence.comparisonViewed<p.sequence.final&&p.sequence.final<p.sequence.verified);
 const raw=h.save();h.bank.restore(raw);assert.deepEqual(h.proof(),p);
 const copy=open({...h.data,raw});t.after(()=>copy.bank.destroy());assert.deepEqual(readOriginalsEvidence(copy.save().pedagogicalTrace,h.rules),p);
});
test("O7 • réception initiale non ouverte",t=>{const h=setup(t);h.incident(false);h.comparison();h.correct();assert.deepEqual(verdict(h.proof()),[true,true,false]);});
test("O8 • seul le deuxième essai comparatif est ouvert",t=>{const h=setup(t);h.incident();h.comparison({first:false,second:true});h.correct({individual:true});assert.deepEqual(verdict(h.proof()),[true,true,true]);});
test("O4 • une nouvelle page blanche invalide le document, pas la séquence historique",t=>{const h=setup(t);h.incident();h.comparison();h.correct();const sequence=h.proof().sequence;h.scan("plate");assert.deepEqual(verdict(h.proof()),[true,false,true]);assert.deepEqual(h.proof().sequence,sequence);});
test("O4 • dernière page non consultée et ouverture d'un ancien fichier",t=>{const h=setup(t);const bad=h.incident();h.comparison();h.correct({pages:2});h.view(bad,3);assert.deepEqual(verdict(h.proof()),[true,true,false]);assert.equal(h.proof().verified,false);});
test("O4 • gestes réalisés par un tiers",t=>{const h=setup(t);h.incident();h.comparison();h.correct({flipActor:"user-5"});assert.deepEqual(verdict(h.proof()),[true,true,false]);});
test("O4 • consultation finale réalisée par un tiers",t=>{const h=setup(t);h.incident();h.comparison();h.correct({viewActor:"user-5"});assert.deepEqual(verdict(h.proof()),[true,true,false]);});
test("O4 • gestes automatiques sans crédit élève",t=>{const h=setup(t);h.incident();h.comparison();h.context.provenance="system";h.act("flip","desk");h.act("reverse","desk");h.context.provenance="student";h.act("move","desk",null,"adf");h.view(h.scan(),3);assert.deepEqual(verdict(h.proof()),[true,true,false]);});
test("O4 • une ouverture initiale tardive ne remplace pas l'ouverture préalable",t=>{const h=setup(t);const bad=h.incident(false);h.comparison();h.view(bad);h.correct();assert.deepEqual(verdict(h.proof()),[true,true,false]);});
test("O4 • ancien JSON et périmètre de remise",t=>{const h=setup(t);h.incident();h.comparison();h.correct();const p=h.proof();assert.deepEqual(verdict(h.proof({from:p.sequence.final})),[true,null,null]);assert.deepEqual(verdict(h.proof({through:p.sequence.incident})),[true,false,false]);assert.deepEqual(verdict(readOriginalsEvidence(null,h.rules)),[null,null,null]);});
test("O4 • confidentialité persistante, bloquante ou informative",t=>{const h=setup(t);h.scan("adf",{to:"scan@agence.test"});h.act("move","output",null,"adf");h.incident();h.comparison();h.correct();assert.deepEqual(verdict(h.proof()),[true,true,false]);assert.deepEqual(verdict(h.proof({confidentiality:"report"})),[true,true,true]);assert.equal(h.proof().disclosures.length,1);});
test("O4 • limite native de preuves, aucune résolution inventée",t=>{const h=setup(t);h.incident();h.comparison();h.correct();for(let i=0;i<140;i++)h.act("flip","output");h.scan("plate");const p=h.proof();assert.equal(p.coverage,"partial");assert.equal(p.documentary,null);assert.equal(p.technical,null);});
test("O4 • retournement personnel annulé puis correction par un tiers",t=>{
 const h=setup(t);h.incident();h.comparison();h.act("flip","desk");h.context.actorId="user-5";
 h.act("flip","desk");h.act("flip","desk");h.act("reverse","desk");h.context.actorId="user-4";
 h.act("move","desk",null,"adf");h.view(h.scan(),3);assert.deepEqual(verdict(h.proof()),[true,true,false]);
});
test("O4 • une ouverture sans la bonne identité de travail ne vaut pas consultation",t=>{
 const h=setup(t);h.incident();h.comparison();h.correct({pages:1});
 const trace=h.save().pedagogicalTrace;assert.deepEqual(verdict(h.proof({},trace)),[true,true,false]);
 // Les preuves de navigation existantes appartiennent à leurs propres acquisitions.
 assert.equal(h.proof({actorId:"user-7"}).coverage,"missing");
});
test("O4 • scénario simple configurable sans diagnostic initial",t=>{
 const h=setup(t);h.act("flip","adf");h.act("reverse","adf");h.view(h.scan(),3);
 assert.deepEqual(verdict(h.proof()),[true,true,false]);
 assert.deepEqual(verdict(h.proof({requireIncident:false})),[true,true,true]);
});
test("O4 • ordre des pages exigé ou non selon la consigne",t=>{
 const h=setup(t);h.act("flip","adf");h.view(h.scan(),3);
 assert.deepEqual(verdict(h.proof({requireIncident:false})),[true,false,false]);
 assert.deepEqual(verdict(h.proof({requireIncident:false,ordered:false})),[true,true,true]);
});
test("O4 • envoi technique réussi au mauvais destinataire",t=>{
 const h=setup(t);h.scan("adf",{to:"scan@agence.test"});assert.deepEqual(verdict(h.proof()),[true,false,false]);
});
test("O4 • une correction avant reproduction ne devient pas une démarche préalable",t=>{
 const h=setup(t);h.act("flip","adf");h.act("reverse","adf");h.view(h.scan(),3);
 h.act("flip","output");h.act("reverse","output");h.act("move","output",null,"adf");
 h.incident();h.comparison();h.correct();assert.deepEqual(verdict(h.proof()),[true,true,false]);
});
test("O4 • détail de réception absent malgré le reçu générique à la reprise",t=>{
 const h=setup(t);h.incident();h.comparison();h.correct();h.scan("plate");
 const raw=h.save(),entry=raw.pedagogicalTrace.entries.findLast(e=>e.action==="scan.submit"&&e.targetId===h.mfc.id);
 delete entry.r2.detail033;
 h.bank.restore(raw);
 const p=h.proof();assert.equal(p.coverage,"partial");assert.equal(p.documentary,null);assert.equal(p.technical,null);assert.equal(p.procedure,null);
});
test("O15 • bonne réception sans acquisition dans le périmètre après une fuite",t=>{
 const h=setup(t);h.act("flip","adf");h.act("reverse","adf");
 h.scan("adf",{to:"scan@agence.test"});
 const acquisition=h.rev();
 const started=h.start({acquisition});
 assert.ok(started.success,JSON.stringify(started));
 const sent=h.send("scan.submit",{canonId:started.detail033.id});
 assert.ok(sent.success,JSON.stringify(sent));
 h.view(started.detail033.id,3);
 const raw=h.save(),trace=raw.pedagogicalTrace;
 const sends=trace.entries.filter(e=>e.action==="scan.submit"&&e.targetId===h.mfc.id);
 assert.equal(sends.length,2);
 const [wrong,right]=sends;
 assert.equal(wrong.r2.detail033.right,false);
 assert.equal(right.r2.detail033.right,true);
 assert.equal(wrong.r2.detail033.acquisition,right.r2.detail033.acquisition);
 const opts={from:wrong.sequence,requireIncident:false};
 assert.deepEqual(verdict(h.proof({...opts,through:wrong.sequence})),[true,false,false]);
 const p=h.proof(opts);
 assert.deepEqual(verdict(p),[true,null,false]);
 assert.equal(p.coverage,"partial");
 assert.equal(p.documentSequence,right.sequence);
 assert.equal(p.disclosures.length,1);
 assert.equal(p.confidentialityError,true);
 assert.deepEqual(verdict(h.proof({...opts,confidentiality:"report"})),[true,null,null]);
 assert.deepEqual(verdict(h.proof({requireIncident:false})),[true,true,false]);
 assert.deepEqual(verdict(h.proof({requireIncident:false,confidentiality:"report"})),[true,true,true]);
 h.bank.restore(raw);
 assert.deepEqual(h.proof(opts),p);
});
