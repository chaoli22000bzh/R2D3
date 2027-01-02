// Parc de recette externe. Aucune réécriture du JSON ou donnée nominative dans les journaux.
import {open} from "./canon-fixture.mjs";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const raw=JSON.parse(readFileSync(process.argv[2],"utf8"));
const def=raw.autonomous.definition;
const d=def.scanOriginals.devices.find(v=>v.scanner===process.argv[3]);
const {goal}=def.canonScan.find(v=>v.scanner===d.scanner);
const mfc={id:d.scanner},pc={id:goal.pc};
const sessionId=raw.assembly.modules.identity.sessions.find(s=>s.machineId===pc.id&&s.active).id;
const params={mfc,pc,sessionId,actorId:raw.users.users[0].id,storageV29:true};
let h=open({...params,raw});
const read=()=>h.bank.assembly.query({type:"winprint.originals",targetId:mfc.id});
const gesture=(action,source,to,sheet=null)=>h.send("winprint.originals",{revision:read().revision,action,source,sheet,...(to?{to}:{})});
function check(id,count){
 const result=h.bank.assembly.query({type:"outlook.messages",targetId:pc.id,sessionId,email:goal.to});
 const job=h.files().find(j=>j.id===id&&j.scanner===mfc.id);
 assert.ok(job&&result.messages.some(m=>job.delivery.messageIds.includes(m.canonicalId)));
 assert.equal(job.document.pages.length,count);
 for(const page of [-1,...job.document.pages.keys()]){
  const r=h.send("winprint.canonView",{scanner:mfc.id,id,sessionId,...(page>=0?{event:"page",page}:{})},pc);
  assert.equal(r.detail033.pageCount,count);
 }
 console.log("Outlook",id,job.document.pages.map(p=>p.quality));
 return job;
}
function scan(source,count){
 const settings=goal.settings;
 const r=h.send("winprint.acquire",{revision:read().revision,settings:{...settings,source}});
 assert.ok(r.success);
 const start=h.send("winprint.canonStart",{destination:"smtp",to:goal.to,name:"Livraisons",settings,acquisition:read().revision});
 assert.ok(h.send("scan.submit",{canonId:start.detail033.id}).success);
 return check(start.detail033.id,count);
}
try{
 const original=d.initial.adf,order=a=>a.map(v=>v.sheet),count=original.length;
 assert.deepEqual(read().positions,d.initial);
 const initial=check(h.files().find(j=>j.scanner===mfc.id).id,count);
 const bad=scan("adf",count);
 gesture("move","output","plate",original[0].sheet);
 const compare=scan("plate",1);
 gesture("move","plate","desk");gesture("move","output","desk");
 assert.deepEqual(order(read().positions.desk),order(original));
 gesture("flip","desk");
 assert.deepEqual(order(read().positions.desk),order(original).reverse());
 const saved=JSON.parse(JSON.stringify(h.save())),before=read();
 h.bank.destroy();h=open({...params,raw:saved});
 assert.deepEqual(read(),before);
 gesture("reverse","desk");gesture("move","desk","adf");
 assert.deepEqual(order(read().positions.adf),order(original));
 const ok=scan("adf",count);
 assert.equal(new Set([initial,bad,compare,ok].map(j=>j.scanId)).size,4);
 assert.ok(ok.document.pages.every(p=>p.quality===compare.document.pages[0].quality));
 assert.ok(bad.document.pages.every(p=>p.quality!==compare.document.pages[0].quality));
 const final=JSON.parse(JSON.stringify(h.save()));
 h.bank.destroy();h=open({...params,raw:final});check(ok.id,count);
 console.log("PASS");
}finally{h.bank.destroy()}
