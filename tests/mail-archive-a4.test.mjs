import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {mediaCases,addTestSwitchPorts,wireTestPorts} from "./assembly-test-media.mjs";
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

for(const [medium,clientMedium,serverMedium] of mediaCases)test("Outlook natif : envoi et réception sur réseau assemblé — "+medium,()=>{
 const registry=createAssetRegistry(),ok=r=>assert.equal(r.success,true,JSON.stringify(r));
 const create=(name,type,dnsServer=false)=>{
  const profile=registry.createProfile(name).profile;
  ok(registry.addPortGroup(profile.id,{type,prefix:"LAN",start:1,count:1}));
  if(dnsServer)ok(registry.setProfileNetworkCapability(profile.id,"dns-server",true));
  return registry.createAsset(profile.id,{name}).asset;
 };
 const client=create("PC",clientMedium),server=create("Messagerie",serverMedium,true);
 const sp=registry.createProfile("Switch").profile;
 addTestSwitchPorts(registry,sp,[clientMedium,serverMedium]);
 ok(registry.setProfileNetworkCapability(sp.id,"ethernet-switching",true));
 const sw=registry.createAsset(sp.id,{name:"SW"}).asset;
 const clientPort=client.ports[0].id,serverPort=server.ports[0].id,address="192.168.10.53";
 const cable=wireTestPorts(registry,client.ports[0],sw.ports[0]);
 wireTestPorts(registry,server.ports[0],sw.ports[1]);
 ok(registry.setAssetInterfaceIpv4(client.id,clientPort,{mode:"static",status:"connected",address:"192.168.10.10",prefix:24,gateway:null,dns:[address]}));
 ok(registry.setAssetInterfaceIpv4(server.id,serverPort,{mode:"static",status:"connected",address,prefix:24,gateway:null,dns:[]}));
 ok(registry.setAssetDnsServerConfig(server.id,{assetId:server.id,enabled:true,zones:[{domain:"atelier.test",records:[
  {name:"imap.atelier.test",type:"A",value:address},{name:"smtp.atelier.test",type:"A",value:address},
 ]}]}));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"outlook-media",scenarioVersion:"1",registry:registry.exportState()};
 const h=createAssembly({scenario});
 const accounts=[email,"pierre@atelier.test"].map(e=>({email:e,type:"imap",settings:{
  incomingHost:"imap.atelier.test",incomingPort:"993",incomingSecurity:"ssl",incomingUsername:e,incomingPassword:"demo",
  outgoingHost:"smtp.atelier.test",outgoingPort:"587",outgoingSecurity:"starttls",outgoingUsername:e,outgoingPassword:"demo",
 }}));
 const definition={outlook:true,servers:[{assetId:server.id,portId:serverPort,hostNames:["smtp.atelier.test"],scenario:{accounts,messages:[]}}],
  sources:[],smtpConfig:{},receivers:[{assetId:client.id,portId:clientPort,serverId:server.id,email}]};
 const assembly={query:q=>h.query(q)},mail=createAssemblyMail({assembly,definition});
 const [sender,recipient]=accounts.map(a=>({email:a.email,type:a.type,...a.settings}));
 const change=(id,type,targetId,params)=>assert.equal(h.dispatch({commandVersion:1,id,type,targetId,params}).status,"applied");
 const service=(id,service,enabled)=>change(id,"network.setApplicationService",server.id,{portId:serverPort,service,enabled});
 const operate=(account,action,data)=>{
  mail.begin();const result=mail.outlookOperation(client.id,account,action,data);
  if(result.success)mail.commit();else mail.rollback();
  return result;
 };
 const message={to:recipient.email,subject:"Rapport",body:"Données fictives"};
 service("imap","imap",true);service("smtp","smtp",true);
 assert.equal(operate({...sender,incomingPassword:"erroné"},"validate").success,false);
 ok(operate(sender,"validate"));ok(operate(recipient,"validate"));ok(operate(sender,"send",message));
 assert.equal(mail.outlookMessages(client.id,recipient).messages.length,1);
 const first=mail.exportMail();
 service("disable","smtp",false);
 assert.equal(h.query({type:"network.pingAddress",sourceId:client.id,sourcePortId:clientPort,address}).success,true);
 assert.equal(operate(sender,"send",message).code,"mail_network_unreachable");
 service("enable","smtp",true);
 change("cut","cable.detach",cable.id,{end:0});
 assert.equal(operate(sender,"send",message).code,"mail_dns_failed");
 assert.deepEqual(mail.exportMail(),first);
 change("reconnect","cable.attach",cable.id,{end:0,portId:clientPort});
 ok(operate(sender,"send",{...message,subject:"Reprise"}));
 const saved=mail.exportMail();
 const restored=createAssemblyMail({assembly,definition,savedMail:saved});
 assert.deepEqual(restored.exportMail(),saved);
 assert.deepEqual(restored.outlookMessages(client.id,recipient).messages.map(m=>m.subject),["Rapport","Reprise"]);
});
