import test from "node:test";
import assert from "node:assert/strict";
import {agency,directory,eth,email,openAgency,password,url} from "../agency-v27.mjs";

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
  const before=structuredClone(mailState());assert.equal(before.messages.length,0);
  const refusal=dispatch("outlook.operation",pc,params);
  assert.ok(refusal.status!=="applied"||refusal.result?.success===false,JSON.stringify(refusal));
  assert.deepEqual(mailState(),before);
  send("cable.attach",cables[4],{end:0,portId:eth(pc)});
  send("outlook.operation",pc,params);
  const checkMail=state=>{
   const received=state.assembly.modules.mail[srv.id].messages.filter(m=>m.from===email&&m.accountEmail==="scan@agence.test"&&m.subject==="M04 TRANS-06");
   assert.equal(received.length,1);assert.deepEqual(received[0].attachments,attachments);
  };
  const checkOutlook=q=>{const r=q("outlook.messages",pc,{sessionId,email});assert.equal(r.success,true,JSON.stringify(r));const sent=r.messages.filter(x=>x.from===email&&x.subject==="M04 TRANS-06");assert.equal(sent.length,1);assert.deepEqual(sent[0].attachments,attachments);};
  checkMail(bank.exportState());checkOutlook(query);
  send("storage.usb.remove",pc,{spaceId});
  assert.equal(query("storage.files",pc,{letter:"E:"}).success,false);
  assert.deepEqual(query("storage.files",pc,{letter:"D:"}).files,["rapport.pdf"]);
  const saved=JSON.parse(JSON.stringify(bank.exportState()));
  restored=openAgency(saved);assert.deepEqual(restored.bank.exportState(),saved);
  checkMail(restored.bank.exportState());checkOutlook(restored.query);
  assert.equal(restored.query("storage.files",pc,{letter:"E:"}).success,false);
  restored.send("storage.usb.mount",pc,{spaceId,portId:pc.ports.find(p=>p.type==="usb-a").id});
  assert.deepEqual(restored.query("storage.files",pc,{letter:"E:"}).files,["scan.pdf"]);
  const attempts=restored.bank.exportState().assembly.modules.scan[mfc.id].attempts;
  assert.equal(attempts.length,1);assert.equal(attempts[0].document,"scan.pdf");assert.equal(attempts[0].code,"scan_completed");
 }finally{restored?.bank.destroy();bank.destroy();}
});

// LAB-12 : demande réellement soumise pendant la panne (l'UI la prévient).
test("M04 : Cloud, DNS réellement coupé, dépôt refusé et restauration sans session",()=>{
 const h=agency(),{bank,context,pc,mfc,srv,send,dispatch,query,cables}=h;
 let restored;
 try{
  context.actorId="user-7";
  bank.configureServices({type:"cloud.account.add",assetId:srv.id,portId:eth(srv),url,login:"pierre",password:"demo-pierre",path:"/Personnel"});
  context.actorId="user-4";
  const login={url,login:"lea",password},folderId="folder-1";
  for(const a of [pc,mfc])send("cloud.authenticate",a,login);
  const params=doc=>({destination:"cloud",document:doc,folderId});
  const files=(q)=>q("cloud.files",pc,{folderId});
  send("scan.submit",mfc,params("scan001.pdf"));assert.deepEqual(files(query).files,["scan001.pdf"]);
  const dns=query("asset.list").assets.find(a=>a.name==="DNS");
  const cable=bank.exportState().assembly.modules.registry.cables.find(c=>c.id===cables[0].id);
  assert.equal(cable.ends[0]?.portId,eth(dns));
  send("cable.detach",cable,{end:0});
  const before=structuredClone(bank.exportState().assembly.modules.cloud);
  const refused=dispatch("scan.submit",mfc,params("scan002.pdf"));
  assert.equal(refused.status,"applied");assert.equal(refused.result.success,false);assert.equal(refused.result.code,"cloud_dns_failed");
  assert.deepEqual(bank.exportState().assembly.modules.cloud,before);
  assert.equal(query("cloud.folders",mfc).networkCode,"dns_failed");
  send("cable.attach",cable,{end:0,portId:eth(dns)});
  assert.deepEqual(files(query).files,["scan001.pdf"]);
  send("scan.submit",mfc,params("scan002.pdf"));
  assert.deepEqual(files(query).files,["scan001.pdf","scan002.pdf"]);
  send("cloud.disconnect",pc,{});send("cloud.authenticate",pc,{url,login:"pierre",password:"demo-pierre"});
  assert.deepEqual(files(query).files,[]);
  const saved=JSON.parse(JSON.stringify(bank.exportState()));
  restored=openAgency(saved);assert.deepEqual(restored.bank.exportState(),saved);
  assert.equal(files(restored.query).code,"session_invalid");
  restored.send("cloud.authenticate",pc,login);
  assert.deepEqual(files(restored.query).files,["scan001.pdf","scan002.pdf"]);
  const attempts=restored.query("scan.attempts",mfc).attempts;
  assert.deepEqual(attempts.map(x=>[x.document,x.status,x.code]),[["scan001.pdf","termine","scan_completed"],["scan002.pdf","erreur","cloud_dns_failed"],["scan002.pdf","termine","scan_completed"]]);
  assert.ok(attempts.every(x=>x.author?.accountId==="account-1"));
 }finally{restored?.bank.destroy();bank.destroy();}
});
