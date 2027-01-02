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

test("R5 • deux originaux sur vitre, substitution de la première page et fausse révision",t=>{
 const h=device(t);
 const move=(sheet,source,to)=>assert.ok(h.send("winprint.originals",{action:"move",sheet,source,to,revision:h.read().revision}).success);
 move("s1","adf","plate");
 assert.ok(h.capture().success);
 const appendTo=h.read().revision;
 move("s1","plate","desk");
 move("s2","adf","plate");
 const gesture=h.read().revision;
 assert.ok(h.capture({appendTo}).success);
 const acquisition=h.read().revision;
 assert.ok(h.scan({acquisition,seriesEnd:acquisition}).success);
 const raw=JSON.parse(JSON.stringify(h.save()));
 h.resume(raw);
 const legacy=structuredClone(raw);
 delete legacy.assembly.modules.canonScan[0].glassIndex;
 h.resume(legacy);
 const limited=structuredClone(raw);
 delete limited.pedagogicalTrace;
 h.resume(limited);
 limited.assembly.modules.canonScan[0].jobs.at(-1).prior[0].input=[-3];
 assert.throws(()=>h.resume(limited));
 for(const revision of [appendTo,gesture]){
  const altered=structuredClone(raw);
  delete altered.assembly.modules.canonScan[0].glassIndex;
  const first=altered.assembly.modules.canonScan[0].jobs.at(-1).prior[0];
  first.input=[Math.sign(first.input[0])*3];
  first.revision=revision;
  assert.throws(()=>h.resume(altered),undefined,"substitution à la révision "+revision);
 }
});

test("R7 • cassettes indépendantes, consommation réelle et double reprise",t=>{
 const h=device(t);
 const bins=(host=h)=>host.bank.assembly.query({type:"winprint.output",targetId:h.mfc.id}).trays;
 const stock=(host=h)=>bins(host).map(t=>t.count);
 const move=(part,open)=>assert.ok(h.send("winprint.canonHardware",{part,open}).success);
 const load=(tray,count)=>h.send("winprint.paper",{tray,count});
 assert.deepEqual(stock(),[bins()[0].capacity,0]);
 assert.throws(()=>load(2,10),/tray_closed/);
 move("one",true);move("two",true);
 assert.throws(()=>load(2,551),/invalid_paper/);
 assert.ok(load(1,1).success);assert.ok(load(2,7).success);
 assert.deepEqual(stock(),[1,7]);
 const port=a=>a.ports.find(p=>p.type==="ethernet-rj45").id;
 const job=pages=>{
  assert.ok(h.send("print.submit",{sourceAssetId:h.pc.id,sourcePortId:port(h.pc),targetPortId:port(h.mfc),document:"Essai",pages}).success);
  assert.equal(h.send("print.advance").code,"job_processing");
 };
 job(3);
 assert.throws(()=>h.send("print.advance"),/paper_empty/);
 assert.deepEqual(stock(),[1,7]);
 move("two",false);
 assert.equal(h.send("print.advance").code,"job_printed");
 assert.deepEqual(stock(),[1,4]);
 move("one",false);
 job(3);
 assert.equal(h.send("print.advance").code,"job_printed");
 assert.deepEqual(stock(),[0,2]);
 const raw=h.save();
 assert.deepEqual(stock(h.resume(h.resume(raw).save())),[0,2]);
 raw.assembly.modules.canonScan[0].paperStock[1]=-1;
 assert.throws(()=>h.resume(raw));
});

test("Canon • preuve mécanique distincte des originaux, état inchangé et reprise",t=>{
 const h=device(t);
 for(const part of ["one","lid","two","lid"])
  h.send("winprint.canonHardware",{part,open:true});
 const next=h.resume(h.save());
 next.send("winprint.canonHardware",{part:"lid",open:false});
 const events=next.save().pedagogicalTrace.entries.filter(e=>e.action==="winprint.canonHardware");
 assert.equal(events.length,5);
 for(const [i,e] of events.entries()){
  assert.deepEqual(e.r2.detail033,{version:2,operation:"canonHardware",scanner:h.mfc.id,
   part:["one","lid","two","lid","lid"][i],before:i>=3,after:i!==4,changed:i!==3,
   success:true,actorId:e.context.actorId});
 }
});
