import {test} from "node:test";
import assert from "node:assert/strict";
import {lab} from "./canon-lab.mjs";
import {open} from "./canon-fixture.mjs";
import {withOriginals} from "./originals-delivery.mjs";
function device(t){
 const h=lab("smtp",{},withOriginals);
 t.after(()=>h.bank.destroy());
 const port=a=>a.ports.find(p=>p.type==="ethernet-rj45").id;
 const submit=(document,opts={})=>h.send("print.submit",{sourceAssetId:h.pc.id,sourcePortId:port(h.pc),targetPortId:port(h.mfc),document,pages:1,...opts}).job.id;
 return {h,submit,again(){const next=open({...h,raw:JSON.parse(JSON.stringify(h.save()))});t.after(()=>next.bank.destroy());return next;}};
}
test("Canon • priorité, interruption et reprise de la vraie file",t=>{
 const {h,submit,again}=device(t);
 const a=submit("Premier"),b=submit("Deuxième"),c=submit("Troisième"),d=submit("Dernier");
 assert.equal(h.send("print.advance").job.id,a);
 assert.equal(h.send("print.priority",{jobId:c}).after.running,a);
 assert.equal(h.send("print.interrupt",{jobId:d}).before.running,a);
 assert.throws(()=>h.send("print.interrupt",{jobId:b}),/cannot_interrupt/);
 const saved=h.save();
 const proof=saved.pedagogicalTrace.entries.find(e=>e.action==="print.interrupt");
 assert.equal(proof.r2.detail295.after.running,d);
 const next=again();
 for(const id of [d,a,c,b]){
  let result=next.send("print.advance");
  if(result.code==="job_processing")result=next.send("print.advance");
  assert.equal(result.job.id,id);assert.equal(result.code,"job_printed");
 }
});
test("Canon • annulation persistante, protection PIN, refus après impression",t=>{
 const {h,submit,again}=device(t);
 const a=submit("Original"),b=submit("Protégé",{secure:true,pin:"3751"}),c=submit("Dernier");
 for(const op of ["interrupt","priority","cancel"])assert.throws(()=>h.send("print."+op,{jobId:b}),/not_ready/);
 assert.equal(h.send("print.advance").job.id,a);
 assert.equal(h.send("print.cancel",{jobId:a}).job.status,"annule");
 const next=again();
 assert.equal(next.send("print.advance").job.id,c);
 assert.equal(next.send("print.advance").code,"job_printed");
 assert.throws(()=>next.send("print.cancel",{jobId:c}),/not_ready/);
 assert.equal(next.send("print.advance").code,"pin_required");
});
import {maskPrefix} from "../src/canon-ui.js";
test("R9 • préfixes IPv4 contigus et entrées mal formées",()=>{
 for(let n=0;n<=32;n++){
  const mask=("1".repeat(n)+"0".repeat(32-n)).match(/.{8}/g).map(x=>parseInt(x,2)).join(".");
  assert.equal(maskPrefix(mask),n);
 }
 for(const v of ["255.0.255.0","255.255.0.64","254.128.0.0","255.255.254.1","255.255.255","255..0.0","256.0.0.0","255.00.0.0","255.255.0.0.0","0xFF.0.0.0"])assert.equal(maskPrefix(v),null);
});
test("Canon • carnet distant, identité de l’équipement et persistance",t=>{
 const {h,again}=device(t);
 const address="accueil@example.org";
 assert.equal(h.send("scan.contact.add",{address}).success,true);
 assert.throws(()=>h.send("scan.contact.add",{address:address.toUpperCase()}),/duplicate_address/);
 const q=again().bank.assembly.query({type:"winprint.canonState",targetId:h.mfc.id});
 assert.deepEqual(q.contacts.filter(x=>x===address),[address]);
});
