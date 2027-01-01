import {preparePark} from "../src/general-park-v28.js";
import * as identityModule from "../vendor/identity-access-v1/identity-access-core.js";
import test from "node:test";
import assert from "node:assert/strict";
import {lab} from "./canon-lab.mjs";
import {open,targets,cloudLogin} from "./canon-fixture.mjs";
import {withOriginals} from "./originals-delivery.mjs";
import {defaults} from "../src/canon-scan.js";

function setup(t,k){
 const h=lab(k,{},withOriginals);
 t.after(()=>h.bank.destroy());
 h.login();
 const read=()=>h.bank.assembly.query({type:"winprint.originals",targetId:h.mfc.id});
 const acquire=(source="adf",settings={})=>h.send("winprint.acquire",{revision:read().revision,settings:{...defaults,source,...settings}});
 const page=(id,n)=>h.send("winprint.canonView",{id,scanner:h.mfc.id,page:n,event:"page",sessionId:h.sessionId},h.pc);
 return {...h,read,acquire,page};
}
for(const k of Object.keys(targets))test("O3 • lecture, remise et consultation multipage "+k,t=>{
 const h=setup(t,k);
 assert.ok(h.acquire().success);
 const doc=h.read().document;
 const sent=h.scan({acquisition:doc.revision});
 assert.ok(sent.success,JSON.stringify(sent));
 assert.equal(sent.detail033.received,true);
 assert.deepEqual(sent.detail033.quality,["showThrough","showThrough","showThrough"]);
 assert.ok(h.acquire("plate").success);
 if(k==="usb_key"){
  assert.equal(h.view(1).success,false);
  h.send("winprint.canonEject",targets.usb_key);
  h.send("storage.usb.remove",targets.usb_key);
  h.plug(h.pc);
 }
 assert.deepEqual(h.files()[0].document,doc);
 assert.ok(h.view(1).success);
 assert.equal(h.page(1,2).detail033.page,3);
 assert.equal(h.page(1,3).success,false);
 const raw=h.save(), trace=raw.pedagogicalTrace.entries.map(e=>e.r2?.detail033).filter(d=>d?.version===2);
 assert.deepEqual(trace.filter(d=>d.operation==="canonView"&&d.success).map(d=>d.page),[1,3]);
 assert.ok(trace.some(d=>d.operation==="canonSend"&&d.received));
 const restored=open({...h.data,raw});t.after(()=>restored.bank.destroy());
 if(k==="cloud"){assert.equal(restored.files().length,0);restored.send("cloud.authenticate",cloudLogin,restored.pc);}
 assert.deepEqual(restored.files()[0].document,doc);
 const altered=structuredClone(raw);
 altered.assembly.modules.canonScan[0].jobs[0].acquisition.input.reverse();
 assert.throws(()=>h.bank.restore(altered),/continuité/);
});
test("O3 • deux messages homonymes, deux lectures et deux acteurs distincts",t=>{
 const h=setup(t,"smtp");
 assert.equal(h.start().success,false);
 h.acquire("adf",{sides:"Recto verso"});
 assert.ok(h.scan({name:"Livraisons",acquisition:1},{sides:"Recto verso"}).success);
 h.acquire("plate");
 assert.equal(h.start({acquisition:1}).success,false);
 assert.equal(h.start({acquisition:2},{dpi:600}).success,false);
 assert.ok(h.scan({name:"Livraisons",acquisition:2}).success);
 const [first,second]=h.files();
 assert.equal(first.name,second.name);
 assert.notDeepEqual(first.delivery.messageIds,second.delivery.messageIds);
 assert.deepEqual(first.document.pages.map(p=>p.face),[-1,1,-2,2,-3,3]);
 assert.equal(second.document.pages[0].quality,"blank");
 h.context.actorId="user-5";
 const viewed=h.page(first.id,5);
 assert.equal(viewed.detail033.actorId,"user-5");
 assert.equal(viewed.detail033.page,6);
 assert.equal(viewed.detail033.acquisition,1);
 const raw=h.save();
 h.bank.restore(raw);
 for(const edit of [d=>d.page=7,d=>d.acquisition=2,d=>d.quality="blank"]){
  const copy=structuredClone(raw);
  edit(copy.pedagogicalTrace.entries.at(-1).r2.detail033);
  assert.throws(()=>h.bank.restore(copy),/continuité/);
 }
});
test("O3 • annulation et refus ne créent aucun fichier, nouvelle tentative sans nouvelle lecture",t=>{
 const h=setup(t,"smb");
 h.acquire();
 const body={acquisition:1};
 assert.ok(h.start(body).success);
 h.send("winprint.canonCancel",{id:1});
 assert.equal(h.start({...body,path:targets.smb.path+"suite"}).success,true);
 const refusal=h.send("scan.submit",{canonId:2});
 assert.equal(refusal.success,false);
 assert.equal(refusal.detail033.received,false);
 assert.equal(h.files().length,0);
 assert.ok(h.scan(body).success);
 assert.equal(h.read().revision,1);
 assert.equal(h.files().length,1);
 const raw=h.save();
 h.bank.restore(raw);
 assert.deepEqual(h.read().positions.output.map(f=>f.sheet),["s1","s2","s3"]);
});
test("O3 • JPEG multipage refusé, contrôle des droits à chaque page",t=>{
 const h=setup(t,"cloud");
 h.acquire("adf",{format:"JPEG"});
 assert.equal(h.start({acquisition:1},{format:"JPEG"}).success,false);
 assert.equal(h.files().length,0);
 h.send("winprint.originals",{action:"move",sheet:null,source:"output",to:"adf",revision:1});
 h.acquire("adf",{format:"TIFF"});
 assert.ok(h.scan({acquisition:3},{format:"TIFF"}).success);
 assert.equal(h.files()[0].document.pages.length,3);
 assert.ok(h.view(2).success);
 h.send("cloud.disconnect",{},h.pc);
 assert.equal(h.page(2,1).success,false);
 assert.equal(h.files().length,0);
 h.bank.restore(h.save());
});
test("O3 • aucun nouvel envoi implicite et aucune perte du premier destinataire",t=>{
 const h=setup(t,"smtp");
 h.acquire();
 assert.ok(h.scan({acquisition:1,to:"scan@agence.test"}).success);
 assert.equal(h.view(1).success,false);
 assert.ok(h.scan({acquisition:1}).success);
 assert.ok(h.view(2).success);
 assert.equal(h.proof().disclosures.length,1);
 const raw=h.save();
 h.bank.restore(raw);
 assert.equal(h.files().length,1);
 assert.equal(h.proof().disclosures.length,1);
});

function rejectContradiction(h,raw,edit){
 const altered=structuredClone(raw);
 edit(altered.assembly.modules.canonScan[0].jobs,altered.pedagogicalTrace.entries);
 assert.throws(()=>preparePark({mode:"import",raw:altered,identityModule}),/continuité/);
 assert.throws(()=>h.bank.restore(altered),/continuité/);
 assert.deepEqual(h.save(),raw);
}

for(const destination of ["smtp","smb"])test("O13 • références de livraison inversées "+destination,t=>{
 const h=setup(t,destination);
 h.acquire();
 assert.ok(h.scan({acquisition:1,name:"Livraisons"}).success);
 h.acquire("plate");
 assert.ok(h.scan({acquisition:2,name:destination==="smtp"?"Livraisons":"Autre"}).success);
 const raw=h.save();
 h.bank.restore(raw);
 const [first,second]=raw.assembly.modules.canonScan[0].jobs;
 assert.notDeepEqual(first.delivery,second.delivery);
 rejectContradiction(h,raw,([a,b])=>{[a.delivery,b.delivery]=[b.delivery,a.delivery];});
 for(const field of Object.keys(first.delivery)){
  rejectContradiction(h,raw,([a])=>{
   if(field==="messageIds")a.delivery.messageIds.push("mail-999");
   else a.delivery[field]+="-999";
  });
 }
 rejectContradiction(h,raw,(_,entries)=>{
  const e=entries.find(x=>x.action==="scan.submit"&&x.targetId===h.mfc.id);
  e.outcome.result.result.delivery=structuredClone(second.delivery);
 });
});

test("O14 • l’auteur et le poste sont ceux de chaque événement",t=>{
 const h=setup(t,"smtp");
 h.acquire();
 h.scan({acquisition:1});
 h.context.actorId="user-5";
 assert.ok(h.view(1).success);
 assert.ok(h.page(1,1).success);
 const raw=h.save();
 h.bank.restore(raw);
 for(const [index,e] of raw.pedagogicalTrace.entries.entries()){
  const d=e.r2?.detail033;
  if(d?.version!==2)continue;
  rejectContradiction(h,raw,(_,entries)=>{entries[index].r2.detail033.actorId="user-6";});
  if(d.operation==="canonView"){
   rejectContradiction(h,raw,(_,entries)=>{entries[index].r2.detail033.pc=h.mfc.id;});
   rejectContradiction(h,raw,(_,entries)=>{entries[index].targetId=h.mfc.id;});
   rejectContradiction(h,raw,(_,entries)=>{entries[index].context.actorId="user-4";});
  }
 }
 rejectContradiction(h,raw,([job])=>{job.startedBy="user-5";});
});

test("O13 • le reçu générique survit au plafond réel de detail033",t=>{
 const h=setup(t,"smtp");
 for(let i=0;i<140;i++)h.send("winprint.originals",{action:"flip",source:"adf",sheet:null,revision:i});
 h.acquire();
 assert.ok(h.scan({acquisition:141}).success);
 const raw=h.save(),e=raw.pedagogicalTrace.entries.at(-1);
 assert.ok(e.r2.limite);
 assert.ok(e.outcome.result.result.delivery.messageIds.length);
 h.bank.restore(raw);
 rejectContradiction(h,raw,([job])=>{job.delivery.messageIds=["mail-999"];});
});
