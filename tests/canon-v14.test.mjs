import {test} from "node:test";
import assert from "node:assert/strict";
import {lab} from "./canon-lab.mjs";
import {open} from "./canon-fixture.mjs";
import {withOriginals} from "./originals-delivery.mjs";
import {defaults} from "../src/canon-scan.js";

function device(t){
 const h=lab("smtp",{},withOriginals);
 t.after(()=>h.bank.destroy());
 function resume(raw){
  const next=open({...h,raw});
  t.after(()=>next.bank.destroy());
  return next;
 }
 const read=(host=h)=>host.bank.assembly.query({type:"winprint.originals",targetId:h.mfc.id});
 const capture=(options={})=>h.send("winprint.acquire",{revision:read().revision,settings:{...defaults,source:"plate"},...options});
 return {...h,read,resume,capture};
}
test("Canon • charnière et tiroirs indépendants, double réimport autonome",t=>{
 const h=device(t),before=h.read();
 for(const part of ["one","lid","two"])assert.ok(h.send("winprint.canonHardware",{part,open:true}).success);
 assert.throws(()=>h.capture(),/cover_open/);
 assert.deepEqual(h.read(),before);
 const after=h.resume(h.resume(h.save()).save());
 const state=()=>after.bank.assembly.query({type:"winprint.canonState",targetId:h.mfc.id});
 assert.deepEqual(state().hardware,{lid:true,one:true,two:true});
 assert.ok(after.send("winprint.canonHardware",{part:"lid",open:false}).success);
 assert.deepEqual(state().hardware,{lid:false,one:true,two:true});
 assert.deepEqual(h.read(after),before);
 const raw=after.save();
 raw.assembly.modules.canonScan[0].hardware.one=1;
 assert.throws(()=>h.resume(raw));
});
test("Canon • série vitre, auteur, ordre, réimport et continuité",t=>{
 const h=device(t);
 assert.ok(h.capture().success);
 const appendTo=h.read().revision;
 h.context.actorId="user-2";
 assert.throws(()=>h.capture({appendTo}),/series_invalid|forbidden/);
 h.context.actorId="user-4";
 assert.throws(()=>h.capture({appendTo:0}),/series_invalid/);
 assert.ok(h.send("winprint.originals",{revision:appendTo,action:"move",source:"adf",sheet:"s1",to:"plate"}).success);
 assert.ok(h.capture({appendTo}).success);
 const acquisition=h.read().revision;
 assert.ok(h.scan({acquisition,seriesEnd:acquisition}).success);
 const raw=h.save();
 const re=h.resume(raw);
 const job=re.bank.assembly.query({type:"winprint.canonState",targetId:h.mfc.id}).jobs.at(-1);
 assert.equal(job.document.pages.length,2);
 assert.equal(job.document.pages[1].quality,"readable");
 raw.assembly.modules.canonScan[0].jobs.at(-1).prior[0].revision=acquisition;
 assert.throws(()=>h.resume(raw));
});
