import test from "node:test";
import assert from "node:assert/strict";
import {openAgency,eth} from "./agency-v27.mjs";
import {defaultNetworkProfiles,networkFamily} from "../src/network-library-v1.js";
import {createAssemblyRemoteAccess} from "../src/assembly-remote-access-v1.js";

// Tests indépendants : aucun état modifié directement, aucun domaine AD DS.
const password="recette-locale";
const emails=["alice@local.test","bob@local.test"];
function fixture(clientFirst=false){
 const h=openAgency(),{bank,context,query,send}=h;
 context.actorId="user-7";
 const profile=query("profile.list").profiles.find(p=>p.name==="Ordinateur");
 function make(name,type){
  const r=bank.parc.create(profile.id,name);
  assert.equal(r.status,"applied",JSON.stringify(r));
  const a=r.result.asset;
  assert.equal(bank.parc.field(a.id,"type_ordinateur",type).status,"applied");
  return a;
 }
 let srv,pc1,pc2;
 const clients=()=>{pc1=make("PC-ALICE","PC fixe");pc2=make("PC-BOB","PC fixe");};
 if(clientFirst){clients();srv=make("SRV-MAIL","Serveur");}else{srv=make("SRV-MAIL","Serveur");clients();}
 const dns=make("SRV-DNS","Serveur");
 const sw=send("asset.library.create","registry",{profile:defaultNetworkProfiles().find(p=>networkFamily(p)==="switch-l2"),info:{name:"SW-LOCAL"}}).asset;
 const ports=sw.ports.filter(p=>p.type==="ethernet-rj45");
 const cables=new Map();
 for(const [i,a] of [dns,srv,pc1,pc2].entries()){
  const cable=send("cable.create","registry").cable;cables.set(a.id,cable);
  send("cable.attach",cable,{end:0,portId:eth(a)});
  send("cable.attach",cable,{end:1,portId:ports[i].id});
  send("network.ipv4.set",a,{portId:eth(a),configuration:{mode:"static",status:"disconnected",address:"192.168.10."+(10+i),prefix:24,gateway:null,dns:["192.168.10.10"]}});
 }
 send("network.hosted",dns,{service:"dns",action:"install"});
 send("network.dns.configure",dns,{configuration:{assetId:dns.id,enabled:true,zones:[{domain:"local.test",records:["imap","smtp"].map(label=>({name:label+".local.test",type:"A",value:"192.168.10.11",ttl:120}))}]}});
 const op=(type,a,extra={})=>bank.configureServices({type,assetId:a.id,portId:eth(a),...extra});
 const registerClients=()=>{for(const a of [pc1,pc2])op("identity.machine.add",a,{login:"Administrateur"});};
 if(clientFirst)registerClients();
 for(const email of emails)op("mail.account.add",srv,{email,password,protocol:"imap",smtpHost:"smtp.local.test",incomingHost:"imap.local.test"});
 if(!clientFirst)registerClients();
 for(const a of [pc1,pc2])op("mail.outlook.add",a);
 assert.equal(bank.exportState().assembly.modules.identity.domain,null);
 const open=(host,a)=>{
  const identity=host.bank.exportState().assembly.modules.identity;
  const account=identity.accounts.find(x=>x.ownerId===a.id&&x.kind==="local");
  assert.ok(account,"Compte local");
  return host.send("identity.command","identity",{request:{type:"session.open",params:{machineId:a.id,accountId:account.id,credentialRevision:0}}}).data.session.id;
 };
 const sessions=[open(h,pc1),open(h,pc2)];
 const accounts=emails.map((email,i)=>{
  const cfg=bank.serviceDefinitions().mail.servers[0].scenario.accounts.find(a=>a.email===email);
  return {id:"local-"+i,email,type:cfg.type,...cfg.settings};
 });
 const args=(i,operation,data={})=>({sessionId:sessions[i],account:accounts[i],operation,data});
 function validate(){for(const [i,a] of [pc1,pc2].entries())send("outlook.operation",a,args(i,"validate"));}
 const cut=a=>send("cable.detach",cables.get(a.id),{end:0});
 const reconnect=a=>send("cable.attach",cables.get(a.id),{end:0,portId:eth(a)});
 return {...h,pc1,pc2,srv,dns,op,open,sessions,accounts,args,validate,cut,reconnect};
}
for(const clientFirst of [false,true])test("V28-V01 Outlook hors domaine : "+(clientFirst?"postes avant serveur":"serveur avant postes"),()=>{
 const h=fixture(clientFirst);h.validate();
 h.send("outlook.operation",h.pc1,h.args(0,"send",{to:emails[1],subject:"Aller",body:"Message local"}));
 h.send("outlook.operation",h.pc2,h.args(1,"send",{to:emails[0],subject:"Retour",body:"Réponse locale"}));
 function check(host){
  for(const [i,a] of [h.pc1,h.pc2].entries()){
   const r=host.query("outlook.messages",a,{sessionId:h.sessions[i],email:emails[i]});
   assert.equal(r.success,true,JSON.stringify(r));
   assert.ok(r.messages.some(m=>m.from===emails[1-i]&&m.subject===(i===0?"Retour":"Aller")));
  }
  assert.equal(host.bank.exportState().assembly.modules.identity.domain,null);
 }
 check(h);const saved=h.bank.exportState(),restored=openAgency(saved);
 assert.deepEqual(restored.bank.exportState(),saved);check(restored);
});
test("V28-V02 : DNS correct, serveur coupé, diagnostic de transport distinct et reprise",()=>{
 const h=fixture();h.validate();h.cut(h.srv);
 const dns=h.query("network.dns.resolve",h.pc1,{portId:eth(h.pc1),name:"smtp.local.test"});
 assert.equal(dns.address,"192.168.10.11",JSON.stringify(dns));
 const r=h.dispatch("outlook.operation",h.pc1,h.args(0,"send",{to:emails[1],subject:"Refus",body:"Panne"}));
 assert.equal(r.status,"rejected",JSON.stringify(r));
 assert.equal(r.code,"mail_network_unreachable",JSON.stringify(r));
 h.reconnect(h.srv);
 h.send("outlook.operation",h.pc1,h.args(0,"send",{to:emails[1],subject:"Reprise",body:"OK"}));
});
test("V28-V03 : intervention locale hors domaine, session existante, réseau coupé et alimentation",()=>{
 const h=fixture();h.cut(h.pc1);let n=0;
 const remote=createAssemblyRemoteAccess({assembly:h.bank.assembly,commandId:()=>"v03-"+(++n),source:{assetId:h.pc2.id,portId:eth(h.pc2)},can:()=>true,targets:[{assetId:h.pc1.id,portId:eth(h.pc1),kind:"computer",modes:["local","teamviewer"],teamviewer:{partnerId:"123456789",password:"4321"},userSessionId:h.sessions[0]}]});
 try{
  const open=()=>remote.openLocal(h.pc1.id);
  const row=()=>remote.observe().find(r=>r.assetId===h.pc1.id);
  assert.equal(open().status,"ok");assert.equal(row().sessionId,h.sessions[0]);assert.equal(row().mode,"local");
  assert.equal(remote.close(h.pc1.id).status,"ok");
  h.send("asset.power.set",h.pc1,{poweredOn:false});
  assert.equal(open().status,"rejected");
  h.send("asset.power.set",h.pc1,{poweredOn:true});
  assert.equal(open().status,"ok");assert.equal(row().sessionId,h.sessions[0]);
 }finally{remote.destroy();}
});
test("V28-V05 : arrêt administratif SMTP lorsque le lien est coupé, reprise sans réactivation implicite",()=>{
 const h=fixture();h.validate();h.cut(h.srv);
 h.op("mail.service.set",h.srv,{service:"smtp",enabled:false});h.reconnect(h.srv);
 const r=h.dispatch("outlook.operation",h.pc1,h.args(0,"send",{to:emails[1],subject:"Arrêt",body:"Refus"}));
 assert.equal(r.status,"rejected",JSON.stringify(r));
 assert.equal(r.code,"mail_network_unreachable",JSON.stringify(r));
 h.op("mail.service.set",h.srv,{service:"smtp",enabled:true});
 h.send("outlook.operation",h.pc1,h.args(0,"send",{to:emails[1],subject:"Reprise SMTP",body:"OK"}));
});
