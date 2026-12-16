import test from "node:test";
import assert from "node:assert/strict";
import {agency,directory,eth,email,openAgency} from "../agency-v27.mjs";

// LAB-13 / TRANS-06 : dépôt USB réel puis envoi Outlook réel.
// Réutilisation du banc agence, des sessions Identity et des commandes publiques.
test("M04 : fichier USB joint, coupure sans envoi, reprise et restauration",()=>{
 const h=agency(),{bank,pc,mfc,srv,send,dispatch,query,cables}=h;
 let restored;
 try{
  const {sessionId}=directory(h);
  const disk=send("component.add",pc,{kind:"disk",info:{type:"SSD NVMe",interface:"NVMe",capaciteGo:1000}}).component.id;
  const volume=send("storage.volume.layout",pc,{action:"create",info:{supportId:disk,startMB:0,name:"Documents",capacity:100,unit:"Go"}}).volume;
  send("storage.volume.setReader",pc,{volumeId:volume.id,letter:"D"});
  send("storage.file.write",pc,{letter:"D:",file:"rapport.pdf"});
  const spaceId="usb-1";
  const mount=a=>send("storage.usb.mount",a,{spaceId,portId:a.ports.find(p=>p.type==="usb-a").id});
  mount(mfc);
  assert.equal(query("storage.readers",mfc).readers[0].displayLetter,false);
  send("scan.submit",mfc,{destination:"usb_key",document:"scan.pdf",spaceId});
  send("storage.usb.remove",mfc,{spaceId});mount(pc);
  assert.deepEqual(query("storage.files",pc,{letter:"D:"}).files,["rapport.pdf"]);
  assert.deepEqual(query("storage.files",pc,{letter:"E:"}).files,["scan.pdf"]);
  const cfg=bank.serviceDefinitions().mail.servers[0].scenario.accounts.find(a=>a.email===email);
  const account={id:"m04",email,type:cfg.type,...cfg.settings};
  send("outlook.operation",pc,{sessionId,account,operation:"validate",data:{}});
  const attachments=[{name:"scan.pdf",type:"application/pdf"}];
  const params={sessionId,account,operation:"send",data:{to:"scan@agence.test",subject:"M04 TRANS-06",body:"Document numérisé",attachments}};
  const mailState=()=>bank.exportState().assembly.modules.mail[srv.id];
  send("cable.detach",cables[4],{end:0});
  const before=structuredClone(mailState()),refusal=dispatch("outlook.operation",pc,params);
  assert.ok(refusal.status!=="applied"||refusal.result?.success===false,JSON.stringify(refusal));
  assert.deepEqual(mailState(),before);
  send("cable.attach",cables[4],{end:0,portId:eth(pc)});
  send("outlook.operation",pc,params);
  const checkMail=state=>{
   const received=state.assembly.modules.mail[srv.id].messages.filter(m=>m.from===email&&m.accountEmail==="scan@agence.test"&&m.subject==="M04 TRANS-06");
   assert.equal(received.length,1);assert.deepEqual(received[0].attachments,attachments);
  };
  checkMail(bank.exportState());
  send("storage.usb.remove",pc,{spaceId});
  assert.equal(query("storage.files",pc,{letter:"E:"}).success,false);
  assert.deepEqual(query("storage.files",pc,{letter:"D:"}).files,["rapport.pdf"]);
  const saved=JSON.parse(JSON.stringify(bank.exportState()));
  restored=openAgency(saved);assert.deepEqual(restored.bank.exportState(),saved);
  checkMail(restored.bank.exportState());
  assert.equal(restored.query("storage.files",pc,{letter:"E:"}).success,false);
  restored.send("storage.usb.mount",pc,{spaceId,portId:pc.ports.find(p=>p.type==="usb-a").id});
  assert.deepEqual(restored.query("storage.files",pc,{letter:"E:"}).files,["scan.pdf"]);
  const attempts=restored.bank.exportState().assembly.modules.scan[mfc.id].attempts;
  assert.equal(attempts.filter(x=>x.document==="scan.pdf"&&x.code==="scan_completed").length,1);
 }finally{restored?.bank.destroy();bank.destroy();}
});
