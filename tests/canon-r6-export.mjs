// Parc fictif de recette, indépendant de tout parc utilisateur.
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {lab} from "./canon-lab.mjs";
import {open,targets,cloudLogin} from "./canon-fixture.mjs";
import {withOriginals} from "./originals-delivery.mjs";
import {defaults} from "../src/canon-scan.js";

const names=process.argv.slice(2);
for(const name of names.length?names:["smtp","usb","smb","cloud"]){
 assert.ok(["smtp","usb","smb","cloud"].includes(name));
 const destination=name==="usb"?"usb_key":name;
 const dir=new URL("./fixtures/canon-r6-"+name+"/",import.meta.url);
 const h=lab(destination,{},withOriginals);
 try{
  const initial=h.save();
  h.login();
  const revision=()=>h.bank.assembly.query({type:"winprint.originals",targetId:h.mfc.id}).revision;
  const move=(sheet,source,to)=>assert.ok(h.send("winprint.originals",{action:"move",sheet,source,to,revision:revision()}).success);
  const read=extra=>assert.ok(h.send("winprint.acquire",{revision:revision(),settings:{...defaults,source:"plate"},...extra}).success);
  move("s1","adf","plate");read();
  const appendTo=revision();
  move("s1","plate","desk");move("s2","adf","plate");read({appendTo});
  const acquisition=revision();
  const result=h.scan({acquisition,seriesEnd:acquisition});
  assert.ok(result.success);
  const {id}=result.detail033;
  if(destination==="usb_key"){
   assert.ok(h.send("winprint.canonEject",targets.usb_key).success);
   assert.ok(h.send("storage.usb.remove",targets.usb_key).success);
   assert.ok(h.plug(h.pc).success);
  }
  assert.deepEqual(h.files()[0].document.pages.map(p=>p.face),[1,2]);
  assert.ok(h.view(id).success);
  for(const page of [0,1])assert.ok(h.send("winprint.canonView",{id,scanner:h.mfc.id,page,event:"page",sessionId:h.sessionId},h.pc).success);
  const final=h.save(),trace=final.pedagogicalTrace;
  const details=trace.entries.map(e=>e.r2?.detail033).filter(d=>d?.version===2);
  assert.deepEqual(details.filter(d=>d.acquisitions).map(d=>[d.operation,d.acquisition,d.acquisitions]),[["canonStart",5,[2,5]],["canonSend",5,[2,5]]]);
  assert.deepEqual(details.filter(d=>d.operation==="canonView").map(d=>[d.event,d.page]),[["open",1],["page",1],["page",2]]);
  for(const raw of [initial,final]){
   const restored=open({...h.data,raw:JSON.parse(JSON.stringify(raw))});
   try{
    if(raw===final){
     if(destination==="cloud")assert.ok(restored.send("cloud.authenticate",cloudLogin,restored.pc).success);
     assert.deepEqual(restored.files()[0].document,h.files()[0].document);
    }
   }finally{restored.bank.destroy()}
  }
  mkdirSync(dir,{recursive:true});
  for(const [name,value] of Object.entries({initial,final,trace})){
   const content=JSON.stringify(value)+"\n";
   writeFileSync(new URL(name+".json",dir),content);
   console.log(name,Buffer.byteLength(content));
  }
  console.log(destination,trace.entries.length,trace.entries.slice(initial.pedagogicalTrace.entries.length).map(e=>[e.sequence,e.action]));
 }finally{h.bank.destroy()}
}
