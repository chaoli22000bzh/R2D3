// Exporte un seul parcours fictif. La trace d’assemblage reste intégrale.
import {mkdirSync,writeFileSync} from "node:fs";
import {randomInt} from "node:crypto";
import assert from "node:assert/strict";
import {open} from "./canon-fixture.mjs";
import {lab} from "./canon-lab.mjs";
import {withOriginals} from "./originals-delivery.mjs";
const dir=new URL("./fixtures/canon-r15/",import.meta.url);
const h=lab("smtp",{},withOriginals);
const port=a=>a.ports.find(p=>p.type==="ethernet-rj45").id;
const submit=(document,opts={})=>h.send("print.submit",{sourceAssetId:h.pc.id,sourcePortId:port(h.pc),targetPortId:port(h.mfc),document,pages:1,...opts}).job.id;
const pin=String(randomInt(1000,10000));
const clean=raw=>JSON.parse(JSON.stringify(raw,(key,value)=>{
 if(key==="pin")return "0000"; // substitut réservé à la copie de recette
 if(/password$/i.test(key))return "FICTIF";
 return value;
}));
let next;
try{
 const running=submit("X"),locked=submit("Confidentiel.pdf",{secure:true,pin});
 const first=submit("Facture.pdf"),middle=submit("A-2027.pdf"),last=submit("B-2027.pdf");
 assert.equal(h.send("print.advance").job.id,running);
 const initial=clean(h.save());
 h.send("print.priority",{jobId:first});
 h.send("print.priority",{jobId:last});
 assert.throws(()=>h.send("print.priority",{jobId:running}),/priority_unavailable/);
 assert.throws(()=>h.send("print.priority",{jobId:locked}),/not_ready/);
 next=open({...h.data,raw:JSON.parse(JSON.stringify(h.save()))});
 next.send("print.priority",{jobId:last});
 next.send("print.release",{jobId:locked,pin});
 next.send("print.priority",{jobId:locked});
 next.send("print.cancel",{jobId:middle});
 next.send("print.interrupt",{jobId:first});
 const native=next.save(),trace=native.pedagogicalTrace,final=clean(native);
 assert.deepEqual(final.pedagogicalTrace,trace);
 const actions=trace.entries.slice(initial.pedagogicalTrace.entries.length);
 for(const e of actions)console.log(e.sequence,e.action,e.outcome.status,e.r2?.detail295);
 const transitions=actions.filter(e=>e.action==="print.priority"&&e.r2?.detail295).map(e=>{
  const {jobId,before,after}=e.r2.detail295;
  assert.equal(before.running,running);assert.equal(after.running,running);
  return [jobId,before.position,after.position];
 });
 assert.deepEqual(transitions,[[first,1,1],[last,3,1],[last,1,1],[locked,4,1]]);
 assert.equal(actions.filter(e=>e.action==="print.priority"&&!e.r2?.detail295).length,2);
 for(const raw of [initial,final]){
  const check=open({...h.data,raw:structuredClone(raw)});
  check.bank.destroy();
 }
 mkdirSync(dir,{recursive:true});
 for(const [name,value] of Object.entries({initial,final,trace})){
  const content=JSON.stringify(value)+"\n";
  assert.ok(!content.includes('"'+pin+'"'));
  writeFileSync(new URL(name+".json",dir),content);
 }
}finally{next?.bank.destroy();h.bank.destroy()}
