// Exécution locale, le parc fourni en argument ne quitte pas le poste de recette.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {open} from "./canon-fixture.mjs";
const initial=JSON.parse(readFileSync(process.argv[2],"utf8"));
const definitions=initial.autonomous.definition.scanOriginals.devices;
let raw=initial;
for(const d of definitions){
 const mfc={id:d.scanner};
 const h=open({raw,mfc,actorId:initial.users.users[0].id,storageV29:true});
 const read=()=>h.bank.assembly.query({type:"winprint.originals",targetId:mfc.id});
 const query=()=>h.bank.assembly.query({type:"winprint.canonState",targetId:mfc.id});
 try{
  assert.deepEqual(read().positions,d.initial);
  assert.equal(query().status,"ok");
  const count=read().positions.adf.length;
  assert.ok(h.send("winprint.acquire",{revision:read().revision,settings:d.settings}).success);
  const pages=read().document.pages;
  assert.equal(pages.length,count*(d.settings.sides==="Recto"?1:2));
  assert.equal(read().positions.output.length,count);
  for(const action of ["flip","move"])assert.ok(h.send("winprint.originals",{action,source:"output",sheet:null,revision:read().revision,...(action==="move"?{to:"adf"}:{})}).success);
  assert.ok(h.send("winprint.acquire",{revision:read().revision,settings:d.settings}).success);
  assert.notDeepEqual(read().document.pages,pages);
  assert.ok(h.send("winprint.canonHardware",{part:"lid",open:true}).success);
  raw=JSON.parse(JSON.stringify(h.save()));
  const next=open({raw,mfc,actorId:initial.users.users[0].id,storageV29:true});
  try{
   assert.deepEqual(next.bank.assembly.query({type:"winprint.originals",targetId:mfc.id}),read());
   assert.deepEqual(next.bank.assembly.query({type:"winprint.canonState",targetId:mfc.id}),query());
  }finally{next.bank.destroy()}
  console.log(d.scanner,"PASS",count,"ADF",d.initial.desk.length,"table",pages.length,"pages",pages.map(p=>p.quality),read().document.pages.map(p=>p.quality));
 }finally{h.bank.destroy()}
}
