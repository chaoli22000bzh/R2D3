import test from "node:test";
import assert from "node:assert/strict";
import {createMailEngine,restoreMailEngine} from "../src/mail-core.js";
const account=(type,email,extra={})=>({
 email,type,settings:type==="m365"?{username:email,password:"demo-365"}:{
 incomingHost:type==="imap"?"imap.example.test":"pop.example.test",
 incomingPort:type==="imap"?"993":"995",incomingSecurity:"ssl",
 incomingUsername:email,incomingPassword:"incoming-secret",
 outgoingHost:"smtp.example.test",outgoingPort:"587",outgoingSecurity:"starttls",
 outgoingUsername:"smtp-agent",outgoingPassword:"smtp-secret"
 },...extra
});
const scenario={accounts:[account("imap","agent@example.test"),account("pop3","sav@example.test"),
  account("m365","bureau@example.test")],
 messages:[{from:"client@example.test",to:"agent@example.test",subject:"Incident",body:"Bonjour"}]};
const form=email=>{
 const ref=scenario.accounts.find(a=>a.email===email);
 return ref.type==="m365"?{email,type:"m365",...ref.settings}:
  {email,type:ref.type,...ref.settings,smtpAuthMode:"separate"};
};
test("POP3, IMAP et Microsoft 365 : configurations valides",()=>{
 const engine=createMailEngine(scenario);
 for(const a of scenario.accounts)assert.equal(engine.validateAccount(form(a.email)).success,true);
 assert.equal(engine.getSnapshot().configured.length,3);
});
test("SMTP partagé utilise les identifiants entrants et peut échouer",()=>{
 const engine=createMailEngine(scenario);
 const a=form("agent@example.test");a.smtpAuthMode="same";
 assert.equal(engine.validateAccount(a).code,"outgoingUsername");
 a.smtpAuthMode="separate";a.outgoingPort="465";
 assert.equal(engine.validateAccount(a).code,"outgoingPort");
 a.outgoingPort="587";
 assert.equal(engine.validateAccount(a).success,true);
});
test("pannes entrantes, SMTP et Microsoft 365 sont contrôlables",()=>{
 const e=createMailEngine(scenario);
 e.setFailure("incomingDown",true);assert.equal(e.validateAccount(form("agent@example.test")).code,"incoming_unavailable");
 e.setFailure("incomingDown",false);e.setFailure("smtpDown",true);
 assert.equal(e.validateAccount(form("agent@example.test")).code,"smtp_unavailable");
 e.setFailure("m365Down",true);assert.equal(e.validateAccount(form("bureau@example.test")).code,"m365_unavailable");
});
test("envoi, réception locale et lecture restent séparés",()=>{
 const e=createMailEngine(scenario);
 assert.equal(e.send({from:"agent@example.test",to:"agent@example.test",subject:"Test",body:"Bonjour"}).code,"account_not_configured");
 e.validateAccount(form("agent@example.test"));
 const result=e.send({from:"agent@example.test",to:"agent@example.test",subject:"Test",body:"Bonjour"});
 assert.equal(result.success,true);assert.equal(result.receivedIds.length,1);assert.equal(result.delivered,undefined);
 const sent=e.getSnapshot().messages.find(m=>m.id===result.messageId);
 assert.equal(sent.folder,"sent");
 assert.equal(sent.read,false);
 assert.equal(e.markRead(sent.id).success,true);
 assert.equal(e.getSnapshot().messages.find(m=>m.id===sent.id).read,true);
 assert.equal(e.markRead(sent.id).success,true);
 assert.equal(e.getSnapshot().events.filter(x=>x.type==="mail.read"&&x.messageId===sent.id).length,1);
 const unread=e.getSnapshot().messages.find(m=>m.id===result.receivedIds[0]);assert.equal(unread.read,false);
 assert.equal(e.markRead(unread.id).success,true);
 assert.equal(e.getSnapshot().messages.find(m=>m.id===unread.id).read,true);
 assert.equal(e.getSnapshot().events.filter(x=>x.type==="mail.read"&&x.messageId===unread.id).length,1);
 e.markRead(unread.id);assert.equal(e.getSnapshot().events.filter(x=>x.type==="mail.read"&&x.messageId===unread.id).length,1);
});
test("messages initiaux et restauration cohérente",()=>{
 const e=createMailEngine(scenario);
 assert.equal(e.getSnapshot().messages.filter(m=>m.folder==="inbox").length,1);
 const saved=e.exportState();const restored=restoreMailEngine(scenario,saved);
 assert.deepEqual(restored.getSnapshot(),saved);
 assert.equal(restored.receive({from:"client@example.test",to:"inconnu@example.test",subject:"X",body:"Y"}).success,false);
});
test("aucun secret de référence dans l'état sauvegardé",()=>{
 const e=createMailEngine(scenario);e.validateAccount(form("agent@example.test"));
 assert.equal(JSON.stringify(e.exportState()).includes("smtp-secret"),false);
 assert.equal(JSON.stringify(e.exportState()).includes("incoming-secret"),false);
});

test("messages envoyés et reçus horodatés au moment de leur création",()=>{
 const e=createMailEngine(scenario);
 e.validateAccount(form("agent@example.test"));
 const start=Date.now();
 const sent=e.send({from:"agent@example.test",to:"agent@example.test",subject:"Horloge",body:"Bonjour"});
 const end=Date.now();
 assert.equal(sent.success,true);
 const mails=e.getSnapshot().messages.filter(x=>x.subject==="Horloge");
 assert.equal(mails.length,2);
 for(const m of mails){
   assert.match(m.date,/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
   assert.ok(Date.parse(m.date)>=start && Date.parse(m.date)<=end);
 }
 assert.equal(e.markRead(sent.receivedIds[0]).success,true);
 assert.deepEqual(e.getSnapshot().messages.filter(x=>x.subject==="Horloge").map(x=>x.date),mails.map(x=>x.date));
});
test("dates relatives des messages initiaux et sauvegarde sans recalcul",()=>{
 const initial={...scenario,messages:[
  {from:"client@example.test",to:"agent@example.test",subject:"Hier",body:"Ancien",minutesAgo:1440},
  {from:"client@example.test",to:"agent@example.test",subject:"Daté",body:"Fixe",date:"2025-02-01T10:20:30.000Z"}]};
 const start=Date.now(),e=createMailEngine(initial),end=Date.now();
 const messages=e.getSnapshot().messages;
 assert.ok(Date.parse(messages[0].date)>=start-86400000 && Date.parse(messages[0].date)<=end-86400000);
 assert.equal(messages[1].date,"2025-02-01T10:20:30.000Z");
 const saved=e.exportState(),restored=restoreMailEngine(initial,saved);
 assert.deepEqual(restored.getSnapshot().messages,messages);
 assert.equal(restored.getSnapshot().messages[0].date,messages[0].date);
});
test("dates invalides dans les scénarios refusées",()=>{
 for(const date of ["demain","2025-13-40T00:00:00.000Z"]){
  assert.throws(()=>createMailEngine({...scenario,messages:[{...scenario.messages[0],date}]}));
 }
 assert.throws(()=>createMailEngine({...scenario,messages:[{...scenario.messages[0],minutesAgo:-2}]}));
});

test("pièces jointes : copies indépendantes, réception unique et restauration",()=>{
 const e=createMailEngine(scenario);
 e.validateAccount(form("agent@example.test"));
 const attachments=[{name:"scan001.pdf",type:"application/pdf",size:1024},{name:"rapport.txt"}];
 const result=e.send({from:"agent@example.test",to:"sav@example.test;sav@example.test",subject:"Documents",body:"Bonjour",attachments});
 assert.equal(result.success,true);assert.equal(result.receivedIds.length,1);
 const expected=JSON.parse(JSON.stringify(attachments));attachments[0].name="modifié.pdf";
 const saved=e.exportState();
 for(const id of [result.messageId,...result.receivedIds])assert.deepEqual(saved.messages.find(m=>m.id===id).attachments,expected);
 assert.deepEqual(restoreMailEngine(scenario,saved).exportState(),saved);
 assert.equal(saved.messages[0].attachments,undefined);
});
test("pièces jointes invalides refusées sans mutation",()=>{
 const e=createMailEngine(scenario);e.validateAccount(form("agent@example.test"));
 const before=e.exportState();
 for(const attachments of [null,[{name:"../secret"}],[{name:"x",size:-1}],[{name:"x",path:"C:/secret"}]]){
  assert.equal(e.send({from:"agent@example.test",to:"sav@example.test",subject:"X",body:"Y",attachments}).success,false);
  assert.equal(e.receive({from:"sav@example.test",to:"agent@example.test",subject:"X",body:"Y",attachments}).success,false);
  assert.deepEqual(e.exportState(),before);
 }
});

test("corbeille : compte propriétaire, conservation, restauration et état sauvegardé",()=>{
 const e=createMailEngine(scenario),a="agent@example.test";
 e.validateAccount(form(a));
 const s=e.send({from:a,to:a,subject:"Corbeille",body:"Test",attachments:[{name:"rapport.pdf"}]});
 const id=s.messageId, original=e.getSnapshot().messages.find(m=>m.id===id);
 assert.equal(e.changeMessageFolder({id,accountEmail:"sav@example.test",action:"delete"}).success,false);
 assert.equal(e.changeMessageFolder({id,accountEmail:a,action:"delete"}).success,true);
 const deleted=e.getSnapshot().messages.find(m=>m.id===id);
 assert.deepEqual(deleted,{...original,folder:"deleted",originalFolder:"sent"});
 const r=restoreMailEngine(scenario,e.exportState());
 assert.equal(r.changeMessageFolder({id,accountEmail:a,action:"restore"}).success,true);
 assert.deepEqual(r.getSnapshot().messages.find(m=>m.id===id),original);
 assert.equal(r.changeMessageFolder({id,accountEmail:a,action:"purge",confirmed:true}).success,false);
 const broken=e.exportState();delete broken.messages.find(m=>m.id===id).originalFolder;
 assert.throws(()=>restoreMailEngine(scenario,broken));
});
test("suppression définitive et vidage : confirmation et isolation",()=>{
 const e=createMailEngine(scenario),a="agent@example.test",b="sav@example.test";
 const one=e.receive({from:b,to:a,subject:"1",body:""}).message.id;
 const two=e.receive({from:b,to:a,subject:"2",body:""}).message.id;
 const other=e.receive({from:a,to:b,subject:"3",body:""}).message.id;
 for(const [id,accountEmail] of [[one,a],[two,a],[other,b]])assert.equal(e.changeMessageFolder({id,accountEmail,action:"delete"}).success,true);
 assert.equal(e.changeMessageFolder({id:one,accountEmail:a,action:"purge"}).success,false);
 assert.equal(e.changeMessageFolder({id:one,accountEmail:a,action:"purge",confirmed:true}).success,true);
 assert.equal(e.emptyTrash({accountEmail:a}).success,false);
 assert.equal(e.emptyTrash({accountEmail:a,confirmed:true}).count,1);
 assert.ok(e.getSnapshot().messages.some(m=>m.id===other&&m.folder==="deleted"));
 assert.ok(e.getSnapshot().messages.some(m=>m.folder==="inbox"));
});

const smtpConfig={email:"agent@example.test",host:"smtp.example.test",port:"587",security:"starttls",username:"smtp-agent",password:"smtp-secret"};
const smtpMail={from:"agent@example.test",to:"sav@example.test",subject:"Scan",body:"Document joint",attachments:[{name:"scan.pdf",type:"application/pdf"}]};
test("SMTP autonome : sans compte Outlook ni service entrant, livraison unique et sauvegarde",()=>{
 const e=createMailEngine(scenario);e.setFailure("incomingDown",true);
 const before=e.getSnapshot().messages.length;
 assert.equal(e.validateSmtp(smtpConfig).success,true);
 const r=e.sendSmtp(smtpConfig,{...smtpMail,to:"sav@example.test; SAV@example.test"});
 assert.equal(r.success,true);assert.equal(r.receivedIds.length,1);
 const snapshot=e.getSnapshot();assert.deepEqual(snapshot.configured,[]);
 assert.equal(snapshot.messages.length,before+1);
 const m=snapshot.messages.find(x=>x.id===r.receivedIds[0]);
 assert.equal(m.folder,"inbox");assert.equal(m.from,smtpMail.from);assert.deepEqual(m.attachments,smtpMail.attachments);
 assert.equal(snapshot.messages.filter(m=>m.folder==="sent").length,0);
 assert.deepEqual(restoreMailEngine(scenario,e.exportState()).getSnapshot(),snapshot);
 assert.ok(!JSON.stringify(snapshot.events).includes("smtp-secret"));
});
test("SMTP autonome : erreurs de configuration et incidents sans création de courriel",()=>{
 const e=createMailEngine(scenario);
 for(const [key,value,code] of [["host","wrong.example.test","outgoingHost"],["port","25","outgoingPort"],["security","none","outgoingSecurity"],["username","bad","outgoingUsername"],["password","bad","outgoingPassword"],["email","unknown@example.test","unknown_account"]]){
  const before=e.getSnapshot();
  assert.equal(e.sendSmtp({...smtpConfig,[key]:value},smtpMail).code,code);
  assert.deepEqual(e.getSnapshot(),before);
 }
 for(const [patch,code] of [[{from:"sav@example.test"},"invalid_message"],[{to:"bad"},"invalid_recipient"],[{attachments:[{name:"../bad.pdf"}]},"invalid_message"]]){
  const before=e.getSnapshot();assert.equal(e.sendSmtp(smtpConfig,{...smtpMail,...patch}).code,code);assert.deepEqual(e.getSnapshot(),before);
 }
 e.setFailure("smtpDown",true);const before=e.getSnapshot();
 assert.equal(e.sendSmtp(smtpConfig,smtpMail).code,"smtp_unavailable");assert.deepEqual(e.getSnapshot(),before);
 e.setFailure("smtpDown",false);assert.equal(e.sendSmtp(smtpConfig,smtpMail).success,true);
});
