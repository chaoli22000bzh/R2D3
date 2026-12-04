import {createAssemblyMail} from "../src/assembly-mail-v1.js";
import test from "node:test";
import {createMailNetworkClient} from "../src/mail-network-client-v1.js";
import assert from "node:assert/strict";
import {createMailEngine} from "../src/mail-core.js";
const email="julie@atelier.test";
const scenario={accounts:[{email,type:"m365",settings:{username:email,password:"demo"}}],messages:[]};
test("A4.4 archive : import atomique, doublons, purge et reprise",()=>{
 const e=createMailEngine(scenario);
 const message={folder:"inbox",accountEmail:email,from:"pierre@atelier.test",to:email,subject:"Document",body:"Fictif",date:"2026-12-04T10:00:00.000Z",read:false,attachments:[{name:"rapport.pdf"}]};
 const archive={sourceEmail:email,messages:[message]};
 assert.equal(e.importArchive(email,archive).restored,1);
 assert.equal(e.importArchive(email,archive).skipped,1);
 const before=e.exportState();
 assert.equal(e.importArchive(email,{sourceEmail:email,messages:[{...message,subject:"Nouveau"},{...message,date:"invalide"}]}).success,false);
 assert.deepEqual(e.exportState(),before);
 const id=before.messages[0].id;
 assert.equal(e.changeMessageFolder({id,accountEmail:email,action:"delete"}).success,true);
 assert.equal(e.emptyTrash({accountEmail:email,confirmed:true}).success,true);
 const saved=e.exportState();
 assert.deepEqual(createMailEngine(scenario,saved).exportState(),saved);
 assert.equal(saved.messages.length,0);
});

test("A4.4 : transport, pièces jointes, indisponibilités indépendantes et lecture locale",()=>{
 const accounts=["imap","pop3","m365"].map(type=>{const email=type+"@atelier.test";return {email,type,settings:type==="m365"?{username:email,password:"demo"}:{incomingHost:type+".atelier.test",incomingPort:type==="imap"?"993":"995",incomingSecurity:"ssl",incomingUsername:email,incomingPassword:"demo",outgoingHost:"smtp.atelier.test",outgoingPort:"587",outgoingSecurity:"starttls",outgoingUsername:email,outgoingPassword:"demo"}};});
 const engine=createMailEngine({accounts,messages:[]}),down=new Set();
 const client=createMailNetworkClient({getEngine:()=>engine,observe:({service})=>({status:"ok",success:!down.has(service)})});
 const configs=accounts.map(a=>({email:a.email,type:a.type,...a.settings}));
 for(const a of configs)assert.equal(client.validateAccount(a).success,true);
 const message={from:configs[0].email,to:configs[1].email,subject:"Rapport A4",body:"Document fictif",attachments:[{name:"rapport.pdf"}]};
 const sent=client.send(message);assert.equal(sent.success,true);
 assert.equal(engine.exportState().messages.length,2);
 const received=client.sync().find(m=>m.folder==="inbox");assert.deepEqual(received.attachments,message.attachments);
 down.add("pop3");const before=engine.exportState();assert.equal(client.markRead(received.id).code,"read_local");assert.equal(client.sync().find(m=>m.id===received.id).read,true);assert.deepEqual(engine.exportState(),before);
 assert.equal(client.validateAccount(configs[1]).success,false);assert.equal(client.validateAccount(configs[0]).success,true);
 down.delete("pop3");assert.equal(client.sync().find(m=>m.id===received.id).read,true);
 for(const [service,idx] of [["imap",0],["pop3",1],["m365",2],["smtp",0]]){
  down.add(service);const initial=engine.exportState();assert.equal(client.validateAccount(configs[idx]).success,false);assert.deepEqual(engine.exportState(),initial);down.delete(service);
 }
 down.add("smtp");const initial=engine.exportState();assert.equal(client.send(message).success,false);assert.deepEqual(engine.exportState(),initial);down.delete("smtp");
 assert.equal(client.send({...message,from:configs[2].email}).success,true);
 assert.equal(engine.exportState().messages.length,4);
});

test("A4.4 : validation des trois protocoles dans le coordinateur assemblé et restauration",()=>{
 const accounts=["imap","pop3","m365"].map(type=>{const email=type+"@atelier.test";return {email,type,settings:type==="m365"?{username:email,password:"demo"}:{incomingHost:type+".atelier.test",incomingPort:type==="imap"?"993":"995",incomingSecurity:"ssl",incomingUsername:email,incomingPassword:"demo",outgoingHost:"smtp.atelier.test",outgoingPort:"587",outgoingSecurity:"starttls",outgoingUsername:email,outgoingPassword:"demo"}};});
 const definition={outlook:true,servers:[{assetId:"server",portId:"eth",hostNames:["smtp.atelier.test"],scenario:{accounts,messages:[]}}],sources:[],smtpConfig:{},receivers:[{assetId:"pc",portId:"eth",serverId:"server",email:accounts[0].email}]};
 const mapping=["pc","server"].map(assetId=>({assetId,portId:"eth",medium:"ethernet-rj45",objectId:assetId,configurationDeferred:false}));
 const down=new Set(),assembly={query:q=>q.type==="network.projection"?{mapping}:q.type==="network.snapshot"?{state:{objectsById:{server:{config:{ipv4:{address:"192.168.10.30"}}}}}}:q.type==="network.dns.resolve"?{status:"ok",found:true,address:"192.168.10.30"}:q.type==="network.applicationReachability"?{status:down.has(q.service)?"unreachable":"reachable"}:{status:"ok",success:true}};
 const mail=createAssemblyMail({assembly,definition}),configs=accounts.map(a=>({email:a.email,type:a.type,...a.settings}));
 for(const a of configs){mail.begin();const r=mail.outlookOperation("pc",a,"validate");assert.equal(r.success,true,JSON.stringify(r));mail.commit();}
 const saved=mail.exportMail();assert.deepEqual(saved.server.events.map(e=>[e.type,e.protocol]),[["account.validated","imap"],["account.validated","pop3"],["account.validated","m365"]]);
 assert.deepEqual(createAssemblyMail({assembly,definition,savedMail:saved}).exportMail(),saved);
 down.add("smtp");mail.begin();assert.equal(mail.outlookOperation("pc",configs[0],"validate").success,false);mail.rollback();assert.deepEqual(mail.exportMail(),saved);
});
