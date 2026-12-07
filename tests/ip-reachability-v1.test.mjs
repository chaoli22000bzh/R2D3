import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,restoreAssetRegistry} from "../src/asset-profiles.js";
import {createRouter,configureRouterPort} from "../src/router-interfaces-v1.js";
import {configureRemoteVpn,connectRemoteVpn,setRemoteVpnEnabled,validateRemoteVpnSession} from "../src/router-vpn-remote-v1.js";
import {createIpReachability} from "../src/ip-reachability-v1.js";
import {createEngine,restoreEngine} from "../src/r2d3-core.js";
function fixture(){
 const registry=createAssetRegistry(),router=createRouter(registry,{name:"RTR-01"}).asset;
 const profile=registry.createProfile("PC RJ45").profile;
 assert.ok(registry.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"NIC",start:1,count:1}).success);
 const nomad=registry.createAsset(profile.id,{name:"PC-NOMADE"}).asset;
 const server=registry.createAsset(profile.id,{name:"SRV-LOCAL"}).asset;
 const cable=(a,b)=>{
  const c=registry.createCable().cable;
  assert.ok(registry.connectCableEnd(c.id,0,a).success);
  assert.ok(registry.connectCableEnd(c.id,1,b).success);
  return c.id;
 };
 const wan=router.ports[0].id,lan=router.ports[1].id;
 const wanCable=cable(nomad.ports[0].id,wan),lanCable=cable(server.ports[0].id,lan);
 assert.ok(configureRouterPort(registry,router.id,wan,{role:"wan",mode:"static",address:"203.0.113.10",prefix:24}).success);
 assert.ok(configureRouterPort(registry,router.id,lan,{role:"lan",mode:"static",address:"192.168.10.1",prefix:24}).success);
 const addresses={
  [nomad.id]:{address:"203.0.113.20",prefix:24,gateway:"203.0.113.10"},
  [server.id]:{address:"192.168.10.10",prefix:24,gateway:"192.168.10.1"}
 };
 for(const a of [nomad,server])assert.ok(registry.setAssetInterfaceIpv4(a.id,a.ports[0].id,{mode:"static",status:"connected",...addresses[a.id],dns:[]}).success);
 const settings={wanPortId:wan,lanPortId:lan,vpnNetwork:"10.8.0.0",vpnPrefix:24,username:"eleve",password:"demo",enabled:true};
 const credentials={serverAddress:"203.0.113.10",username:"eleve",password:"demo"};
 const configure=()=>configureRemoteVpn(registry,router.id,settings);
 const connect=(options=credentials)=>connectRemoteVpn(registry,router.id,nomad.id,addresses,options);
 return {registry,router,nomad,server,wan,lan,wanCable,lanCable,addresses,settings,credentials,configure,connect};
}

function setup(){
 const f=fixture();assert.ok(f.configure().success);
 const host=createIpReachability({registry:f.registry});
 const connect=()=>host.connect({routerId:f.router.id,clientId:f.nomad.id,credentials:f.credentials});
 const ping=()=>host.observe({sourceId:f.nomad.id,targetId:f.server.id});
 return {...f,host,connect,ping};
}
test("IP-VPN: no WAN bypass, successful connection, cable recovery",()=>{
 const f=setup();assert.equal(f.ping().code,"vpn_required");assert.ok(f.connect().success);
 assert.equal(f.ping().success,true,JSON.stringify(f.ping()));
 f.registry.disconnectCableEnd(f.wanCable,1);assert.equal(f.ping().success,false);
 f.registry.connectCableEnd(f.wanCable,1,f.wan);assert.equal(f.ping().success,true);
});
for(const event of ["router","client","vpn","account"])test("IP-VPN: permanent invalidation "+event,()=>{
 const f=setup();assert.ok(f.connect().success);
 if(event==="router"||event==="client"){
  const id=event==="router"?f.router.id:f.nomad.id;
  assert.ok(f.registry.updateAsset(id,{status:"Hors service"}).success);
  assert.ok(f.registry.updateAsset(id,{status:"En service"}).success);
 }else if(event==="vpn"){
  assert.ok(setRemoteVpnEnabled(f.registry,f.router.id,false).success);
  assert.ok(setRemoteVpnEnabled(f.registry,f.router.id,true).success);
 }else{
  assert.ok(configureRemoteVpn(f.registry,f.router.id,{...f.settings,accounts:[{username:"eleve",password:"demo",enabled:false}]}).success);
  assert.ok(f.configure().success);
 }
 assert.equal(f.ping().success,false);assert.equal(f.host.getSession(f.nomad.id),null);
 assert.ok(f.connect().success);assert.equal(f.ping().success,true);
});
test("IP-VPN: restored registry does not accept old session",()=>{
 const f=fixture();assert.ok(f.configure().success);
 const old=f.connect();assert.ok(old.success);
 assert.equal(validateRemoteVpnSession(restoreAssetRegistry(f.registry.exportState()),old.session).success,false);
});
test("IP-VPN: injected Core checks service through host, no fallback",()=>{
 const f=setup();
 const objects=[f.nomad,f.server].map((a,i)=>({id:"n"+i,assetId:a.id,name:a.name,kind:"ethernet-endpoint",ports:[{id:"eth0",type:"rj45"}],config:{ipv4:{interfaceId:"eth0",mode:"static",address:f.addresses[a.id].address,prefix:24},...(i?{applicationServices:{smb:true}}:{})},runtime:{}}));
 const engine=createEngine({format:"r2d3-scenario",schemaVersion:1,scenarioId:"ip-vpn",scenarioVersion:"1.0.0",capabilities:{network:true},objects,links:[]},f.host.coreOptions({[f.nomad.id]:"n0",[f.server.id]:"n1"}));
 const probe=()=>engine.query({type:"network.applicationReachability",sourceId:"n0",targetId:"n1",service:"smb"});
 assert.equal(probe().status,"unreachable");assert.ok(f.connect().success);assert.equal(probe().status,"reachable");
 f.host.disconnect(f.nomad.id);assert.equal(probe().status,"unreachable");
});

import {installMonochromePrinterProfile} from "../src/asset-profiles.js";
import {configureSiteVpn} from "../src/router-vpn-site-v01.js";
import {createPrintServiceV1} from "../src/print-service-v1.js";
function siteFixture(printer=false,scanner=false){
 const registry=createAssetRegistry();
 const a=createRouter(registry,{name:"SITE-A"}).asset;
 const b=createRouter(registry,{name:"SITE-B"}).asset;
 const profile=registry.createProfile("PC VPN RJ45").profile;
 assert.ok(registry.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"NIC",start:1,count:1}).success);
 const pcA=registry.createAsset(scanner?installColorMfcProfile(registry).profile.id:profile.id,{name:scanner?"MFC-A":"PC-A"}).asset;
 const pcB=registry.createAsset(printer?installMonochromePrinterProfile(registry).profile.id:profile.id,{name:"PC-B"}).asset;
 const ports={aw:a.ports[0].id,al:a.ports[1].id,bw:b.ports[0].id,bl:b.ports[1].id};
 const cable=(x,y)=>{
  const c=registry.createCable().cable;
  assert.ok(registry.connectCableEnd(c.id,0,x).success);
  assert.ok(registry.connectCableEnd(c.id,1,y).success);
  return c.id;
 };
 const cableA=cable(pcA.ports[0].id,ports.al);
 const cableWAN=cable(ports.aw,ports.bw);
 const cableB=cable(pcB.ports[0].id,ports.bl);
 for(const [r,id,role,address] of [
  [a,ports.aw,"wan","203.0.113.1"],[a,ports.al,"lan","192.168.10.1"],
  [b,ports.bw,"wan","203.0.113.2"],[b,ports.bl,"lan","192.168.20.1"]
 ])assert.ok(configureRouterPort(registry,r.id,id,{role,mode:"static",address,prefix:24}).success);
 const ca={wanPortId:ports.aw,lanPortId:ports.al,peerAddress:"203.0.113.2",remoteNetwork:"192.168.20.0",remotePrefix:24,sharedKey:"exercice-site",enabled:true};
 const cb={wanPortId:ports.bw,lanPortId:ports.bl,peerAddress:"203.0.113.1",remoteNetwork:"192.168.10.0",remotePrefix:24,sharedKey:"exercice-site",enabled:true};
 const configure=()=>{assert.ok(configureSiteVpn(registry,a.id,ca).success);assert.ok(configureSiteVpn(registry,b.id,cb).success)};
 const addresses={[pcA.id]:{address:"192.168.10.10",prefix:24,gateway:"192.168.10.1"},
  [pcB.id]:{address:"192.168.20.10",prefix:24,gateway:"192.168.20.1"}};
 for(const a of [pcA,pcB])assert.ok(registry.setAssetInterfaceIpv4(a.id,a.ports[0].id,{mode:"static",status:"connected",...addresses[a.id],dns:a.id===pcA.id?["192.168.20.10"]:[]}).success);
 const ping=()=>observeSiteVpnPing(registry,a.id,b.id,pcA.id,pcB.id,addresses);
 return {registry,a,b,pcA,pcB,ports,cableA,cableB,cableWAN,ca,cb,configure,addresses,ping};
}

test("IP-SITE : deux directions, coupure, rétablissement, configuration miroir",()=>{
 const f=siteFixture();f.configure();const h=createIpReachability({registry:f.registry});
 const p=(a=f.pcA,b=f.pcB)=>h.observe({sourceId:a.id,targetId:b.id});
 assert.equal(p().success,true);assert.equal(p(f.pcB,f.pcA).success,true);
 assert.ok(configureSiteVpn(f.registry,f.b.id,{...f.cb,enabled:false}).success);
 assert.equal(p().code,"tunnel_off");
 assert.ok(configureSiteVpn(f.registry,f.b.id,f.cb).success);
 assert.ok(f.registry.disconnectCableEnd(f.cableWAN,1).success);assert.equal(p().code,"link_down");
 assert.ok(f.registry.connectCableEnd(f.cableWAN,1,f.ports.bw).success);assert.equal(p().success,true);
 assert.ok(configureSiteVpn(f.registry,f.a.id,{...f.ca,peerAddress:"203.0.113.99"}).success);assert.equal(p().code,"mirror_mismatch");
});
test("IP-SITE : impression PIN reçue avant coupure, refus nouveau travail",()=>{
 const f=siteFixture(true);f.configure();const h=createIpReachability({registry:f.registry});
 const spool=createPrintServiceV1({registry:f.registry,printerAssetId:f.pcB.id,observeIpReachability:h.observe});
 const submit=()=>spool.submit({sourceAssetId:f.pcA.id,document:"document.pdf",pages:1,secure:true,pin:"1234"});
 const j=submit();assert.equal(j.success,true,JSON.stringify(j));
 assert.ok(f.registry.disconnectCableEnd(f.cableWAN,1).success);
 assert.equal(submit().success,false);assert.equal(spool.getJobs().length,1);
 assert.ok(spool.release(j.job.id,"1234").success);assert.ok(spool.advance().success);assert.equal(spool.advance().code,"job_printed");
 assert.ok(f.registry.connectCableEnd(f.cableWAN,1,f.ports.bw).success);assert.ok(submit().success);
});
test("IP-SITE : DNS réel du client, cache conservé lors de la coupure",()=>{
 const f=siteFixture();f.configure();const h=createIpReachability({registry:f.registry});
 const objects=[f.pcA,f.pcB].map((a,i)=>({id:"n"+i,assetId:a.id,name:a.name,kind:"ethernet-endpoint",ports:[{id:"eth0",type:"rj45"}],config:{ipv4:{interfaceId:"eth0",mode:"static",address:f.addresses[a.id].address,prefix:24},networkOptions:{gateway:f.addresses[a.id].gateway,dns:i?[]:["192.168.20.10"]},...(i?{dnsEnabled:true,dnsZone:{domain:"entreprise.test",negativeTtl:60,records:[{name:"srv.entreprise.test",type:"A",value:"192.168.20.10",ttl:300}]},applicationServices:{https:true}}:{})},runtime:{}}));
 const engine=createEngine({format:"r2d3-scenario",schemaVersion:1,scenarioId:"ip-site-dns",scenarioVersion:"1.0.0",capabilities:{network:true},objects,links:[]},h.coreOptions({[f.pcA.id]:"n0",[f.pcB.id]:"n1"}));
 const resolve=()=>engine.query({type:"dns.resolve",sourceId:"n0",name:"srv.entreprise.test"});
 const cached=id=>engine.dispatch({commandVersion:1,id,type:"dns.clientResolve",targetId:"n0",params:{name:"srv.entreprise.test",recordType:"A"}});
 assert.equal(resolve().address,"192.168.20.10");assert.equal(cached("one").dnsResult.found,true);
 assert.ok(f.registry.disconnectCableEnd(f.cableWAN,1).success);
 assert.equal(resolve().status,"unavailable");assert.equal(cached("two").dnsResult.fromCache,true);
 assert.equal(engine.query({type:"network.applicationReachability",sourceId:"n0",targetId:"n1",service:"https"}).status,"unreachable");
 assert.ok(f.registry.connectCableEnd(f.cableWAN,1,f.ports.bw).success);assert.equal(resolve().found,true);
});

import {createMailEngine} from "../src/mail-core.js";
import {createMailNetworkClient} from "../src/mail-network-client-v1.js";
for(const type of ["imap","pop3","m365"])test("IP-SITE : Outlook "+type+" hors ligne et reprise sans doublon",()=>{
 const f=siteFixture();f.configure();const h=createIpReachability({registry:f.registry});
 const email="julie@entreprise.test",settings=type==="m365"?{username:email,password:"demo"}:{incomingHost:"mail.entreprise.test",incomingPort:"993",incomingSecurity:"ssl",outgoingHost:"mail.entreprise.test",outgoingPort:"587",outgoingSecurity:"starttls",incomingUsername:email,incomingPassword:"demo",outgoingUsername:email,outgoingPassword:"demo"};
 const account={email,type,...settings};
 const engine=createMailEngine({accounts:[{email,type,settings}],messages:[{from:"pierre@entreprise.test",to:email,subject:"Initial",body:"Bonjour"}]});
 const client=createMailNetworkClient({getEngine:()=>engine,observe:()=>h.observe({sourceId:f.pcA.id,targetId:f.pcB.id})});
 assert.ok(client.validateAccount(account).success);
 assert.equal(client.sync().length,1);
 assert.ok(f.registry.disconnectCableEnd(f.cableWAN,1).success);
 assert.ok(engine.receive({from:"pierre@entreprise.test",to:email,subject:"Nouveau",body:"Bonjour"}).success);
 assert.equal(client.sync().length,1);
 const mail={from:email,to:"pierre@entreprise.test",subject:"Réponse",body:"Bonjour"};
 assert.equal(client.send(mail).success,false);
 assert.equal(engine.getSnapshot().messages.length,2);
 assert.ok(client.markRead(client.sync()[0].id).success);
 assert.ok(f.registry.connectCableEnd(f.cableWAN,1,f.ports.bw).success);
 assert.equal(client.sync().length,2);assert.equal(client.sync().length,2);
 assert.equal(client.sync().find(m=>m.subject==="Initial").read,true);
 assert.ok(client.send(mail).success);assert.equal(client.sync().length,3);
});

import {createR2D3IdentityHost} from "../src/identity-access-host.js";
import {createSmtpScanClient} from "../src/smtp-scan-client-v1.js";
import {createCloudCore} from "../src/cloud-core-v1.js";
import {createCloudNetworkObserver,createCloudScanClient} from "../src/cloud-scan-client-v1.js";
function applicationFixture(f,source,target,host,dns=[]){
 const map={[source.id]:"client",[target.id]:"server"};
 const objects=[source,target].map((a,i)=>({id:i?"server":"client",assetId:a.id,name:a.name,kind:"ethernet-endpoint",ports:[{id:"eth0",type:"rj45"}],config:{ipv4:{interfaceId:"eth0",mode:"static",address:f.addresses[a.id].address,prefix:24},networkOptions:{gateway:f.addresses[a.id].gateway,dns:i?[]:dns},...(i?{applicationServices:{"ad-ds":true,smb:true,http:true,https:true,smtp:true},dnsEnabled:true,dnsZone:{domain:"entreprise.test",records:[{name:"srv.entreprise.test",type:"A",value:f.addresses[target.id].address,ttl:300},{name:"smtp.entreprise.test",type:"A",value:f.addresses[target.id].address,ttl:300}]}}:{})},runtime:{}}));
 const network=createEngine({format:"r2d3-scenario",schemaVersion:1,scenarioId:"vpn-app-complement",scenarioVersion:"1.0.0",capabilities:{network:true},objects,links:[]},host.coreOptions(map));
 return {network,map,scenario:{format:"r2d3-scenario",schemaVersion:1,scenarioId:"vpn-app-complement",scenarioVersion:"1.0.0",capabilities:{network:true},objects,links:[]}};
}
test("VPN nomade : DNS poussé, AD DS hôte et HTTP, sans modifier DNS physique",()=>{
 const f=setup();assert.ok(configureRemoteVpn(f.registry,f.router.id,{...f.settings,dnsServers:["192.168.10.10"]}).success);
 const {network,map}=applicationFixture(f,f.nomad,f.server,f.host);
 const identity=createR2D3IdentityHost({assetRegistry:f.registry,networkEngine:network,assetToNetworkId:map,assetKinds:{[f.nomad.id]:"computer",[f.server.id]:"server"}});
 const dns=()=>network.query({type:"dns.resolve",sourceId:"client",name:"srv.entreprise.test"});
 const ad=()=>identity.getReachability(f.nomad.id,f.server.id,"domain").status;
 const web=()=>network.query({type:"network.applicationReachability",sourceId:"client",targetId:"server",service:"http"}).status;
 assert.equal(dns().status,"unavailable");assert.equal(ad(),"unreachable");assert.equal(web(),"unreachable");
 assert.ok(f.connect().success);assert.equal(dns().address,"192.168.10.10");assert.equal(ad(),"reachable");assert.equal(web(),"reachable");
 assert.deepEqual(network.getSnapshot().objectsById.client.config.networkOptions.dns,[]);
 assert.ok(f.registry.disconnectCableEnd(f.wanCable,1).success);assert.equal(dns().status,"unavailable");assert.equal(ad(),"unreachable");
 assert.ok(f.registry.connectCableEnd(f.wanCable,1,f.wan).success);assert.equal(dns().found,true);assert.equal(ad(),"reachable");
 f.host.disconnect(f.nomad.id);assert.equal(dns().status,"unavailable");assert.equal(ad(),"unreachable");
});
test("VPN site à site : vrai client SMTP, coupure, authentification, reprise sans doublon",()=>{
 const f=siteFixture();f.configure();const h=createIpReachability({registry:f.registry});
 const {network}=applicationFixture(f,f.pcA,f.pcB,h,["192.168.20.10"]);
 const mailEngine=createMailEngine({accounts:[],mailServer:{domain:"entreprise.test",imap:{port:"993",security:"ssl"},pop3:{port:"995",security:"ssl"},smtp:{port:"587",security:"starttls"}}});
 for(const email of ["scan@entreprise.test","julie@entreprise.test"])assert.ok(mailEngine.createMailbox({email,password:"demo"}).success);
 const c={email:"scan@entreprise.test",host:"smtp.entreprise.test",port:"587",security:"starttls",username:"scan@entreprise.test",password:"demo"};
 const client=createSmtpScanClient({mailEngine,networkEngine:network,sourceId:"client",targetId:"server",hostNames:[c.host],requireDns:true});
 const first=client.send(c,"julie@entreprise.test","one.pdf");assert.equal(first.success,true,JSON.stringify(first));
 assert.ok(f.registry.disconnectCableEnd(f.cableWAN,1).success);assert.equal(client.send(c,"julie@entreprise.test","two.pdf").code,"smtp_unreachable");
 assert.equal(mailEngine.getSnapshot().messages.length,1);
 assert.ok(f.registry.connectCableEnd(f.cableWAN,1,f.ports.bw).success);
 assert.equal(network.dispatch({commandVersion:1,id:"smtp-dns-off",type:"dns.setServerEnabled",targetId:"server",params:{enabled:false}}).status,"applied");
 assert.equal(client.send(c,"julie@entreprise.test","two.pdf").code,"smtp_dns_failed");
 assert.equal(mailEngine.getSnapshot().messages.length,1);
 assert.equal(network.dispatch({commandVersion:1,id:"smtp-dns-on",type:"dns.setServerEnabled",targetId:"server",params:{enabled:true}}).status,"applied");
 assert.equal(client.send({...c,password:"bad"},"julie@entreprise.test","two.pdf").code,"smtp_auth_failed");
 assert.ok(client.send(c,"julie@entreprise.test","two.pdf").success);assert.equal(mailEngine.getSnapshot().messages.length,2);
});
test("VPN site à site : Cloud réel simulé, dépôt interrompu et reprise",()=>{
 const f=siteFixture();f.configure();const h=createIpReachability({registry:f.registry});
 const {network}=applicationFixture(f,f.pcA,f.pcB,h,["192.168.20.10"]);
 const url="https://srv.entreprise.test";
 const cloud=createCloudCore({service:{url,enabled:true},accounts:[{id:"julie",login:"julie",password:"demo",label:"Julie",enabled:true,folders:[{id:"folder",path:"/Numerisations",files:[]}]}],observe:createCloudNetworkObserver({networkEngine:network,targetId:"server"})});
 const client=createCloudScanClient({cloudEngine:cloud,sourceId:"client"});
 assert.ok(client.authenticate({url,login:"julie",password:"demo"}).success);
 assert.ok(client.deposit({folderId:"folder"},"one.pdf").success);
 assert.ok(f.registry.disconnectCableEnd(f.cableWAN,1).success);assert.equal(client.deposit({folderId:"folder"},"two.pdf").code,"network_unreachable");
 assert.ok(f.registry.connectCableEnd(f.cableWAN,1,f.ports.bw).success);
 assert.deepEqual(client.listFiles("folder").files,["one.pdf"]);assert.ok(client.deposit({folderId:"folder"},"two.pdf").success);
 assert.equal(client.deposit({folderId:"folder"},"two.pdf").code,"file_exists");
});

import {addRouterPatRule,observeInboundPat} from "../src/router-pat-v1.js";
test("VPN : PAT explicite autorisé sans ouvrir le réseau privé",()=>{
 const f=setup();const {network}=applicationFixture(f,f.nomad,f.server,f.host);
 const direct=()=>f.host.observe({sourceId:f.nomad.id,targetId:f.server.id});
 const rule={wanPortId:f.wan,protocol:"tcp",externalPort:8080,internalAddress:"192.168.10.10",internalPort:80,enabled:true};
 // PAT uses the service object's registry ID, as in its existing contract.
 const serviceEngine=createEngine({format:"r2d3-scenario",schemaVersion:1,scenarioId:"pat-vpn",scenarioVersion:"1.0.0",capabilities:{network:true},objects:[{id:f.server.id,assetId:f.server.id,kind:"ethernet-endpoint",name:f.server.name,ports:[{id:"eth0",type:"rj45"}],config:{ipv4:{interfaceId:"eth0",mode:"static",address:"192.168.10.10",prefix:24},applicationServices:{http:true}},runtime:{}}],links:[]},f.host.coreOptions({[f.server.id]:f.server.id}));
 const probe=()=>observeInboundPat(f.registry,f.router.id,f.nomad.id,f.server.id,f.addresses,{wanAddress:"203.0.113.10",protocol:"tcp",port:8080,service:"http"},serviceEngine);
 assert.equal(direct().success,false);assert.equal(probe().success,false);
 assert.ok(addRouterPatRule(f.registry,f.router.id,rule).success);assert.equal(probe().success,true);assert.equal(direct().success,false);
 assert.equal(network.query({type:"network.applicationReachability",sourceId:"client",targetId:"server",service:"http"}).status,"unreachable");
 assert.ok(f.connect().success);assert.equal(direct().success,true);
});

test("Outlook : chemins entrant et sortant distincts, aucune livraison automatique après reprise",()=>{
 const f=siteFixture();f.configure();const h=createIpReachability({registry:f.registry});
 const email="julie@entreprise.test",settings={incomingHost:"imap.entreprise.test",incomingPort:"993",incomingSecurity:"ssl",outgoingHost:"smtp.entreprise.test",outgoingPort:"587",outgoingSecurity:"starttls",incomingUsername:email,incomingPassword:"demo",outgoingUsername:email,outgoingPassword:"demo"};
 const account={email,type:"imap",...settings};
 const engine=createMailEngine({accounts:[{email,type:"imap",settings}],messages:[{from:"pierre@entreprise.test",to:email,subject:"Initial",body:"Bonjour"}]});
 const seen=[];
 // Verify direction/service/host passed to the observer; both services share one remote server.
 const client=createMailNetworkClient({getEngine:()=>engine,observe:q=>{
  seen.push([q.direction,q.service,q.host]);
  return h.observe({sourceId:f.pcA.id,targetId:f.pcB.id});
 }});
 assert.ok(client.validateAccount(account).success);
 assert.deepEqual(seen.slice(0,2),[["incoming","imap",settings.incomingHost],["outgoing","smtp",settings.outgoingHost]]);
 assert.ok(f.registry.disconnectCableEnd(f.cableWAN,1).success);
 const mail={from:email,to:"pierre@entreprise.test",subject:"Réponse",body:"Bonjour"};
 assert.equal(client.send(mail).success,false);
 assert.equal(seen.at(-1)[0],"outgoing");
 assert.ok(f.registry.connectCableEnd(f.cableWAN,1,f.ports.bw).success);
 assert.equal(client.sync().length,1);assert.equal(seen.at(-1)[0],"incoming");
 assert.equal(engine.getSnapshot().messages.length,1);
 assert.ok(client.send(mail).success);
 assert.equal(engine.getSnapshot().messages.length,2);
});
test("Cloud : accès direct Ethernet avec observateur injecté, sans tunnel",()=>{
 const registry=createAssetRegistry(),profile=registry.createProfile("Poste RJ45").profile;
 assert.ok(registry.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"NIC",start:1,count:1}).success);
 const pcA=registry.createAsset(profile.id,{name:"CLIENT"}).asset,pcB=registry.createAsset(profile.id,{name:"CLOUD"}).asset;
 const c=registry.createCable().cable;
 assert.ok(registry.connectCableEnd(c.id,0,pcA.ports[0].id).success);
 assert.ok(registry.connectCableEnd(c.id,1,pcB.ports[0].id).success);
 const addresses={[pcA.id]:{address:"203.0.113.20",prefix:24,gateway:null},[pcB.id]:{address:"203.0.113.60",prefix:24,gateway:null}};
 for(const a of [pcA,pcB])assert.ok(registry.setAssetInterfaceIpv4(a.id,a.ports[0].id,{mode:"static",status:"connected",...addresses[a.id],dns:a.id===pcA.id?["203.0.113.60"]:[]}).success);
 const h=createIpReachability({registry});
 const {network}=applicationFixture({addresses},pcA,pcB,h,["203.0.113.60"]);
 const observe=createCloudNetworkObserver({networkEngine:network,targetId:"server"});
 assert.equal(observe({sourceId:"client",url:"https://srv.entreprise.test"}).status,"reachable");
 assert.ok(registry.disconnectCableEnd(c.id,1).success);
 assert.equal(observe({sourceId:"client",url:"https://srv.entreprise.test"}).status,"unreachable");
 assert.ok(registry.connectCableEnd(c.id,1,pcB.ports[0].id).success);
 assert.equal(observe({sourceId:"client",url:"https://srv.entreprise.test"}).status,"reachable");
});

import {installColorMfcProfile} from "../src/asset-profiles.js";
import {createScanServiceV1} from "../src/scan-service-v1.js";
test("TRANS-02 : MFC réel, SMTP et Cloud, incident commun et restauration sans rejeu",()=>{
 const f=siteFixture(false,true);f.configure();
 const h=createIpReachability({registry:f.registry});
 const {network,map,scenario}=applicationFixture(f,f.pcA,f.pcB,h,["192.168.20.10"]);
 const mailScenario={accounts:[],mailServer:{domain:"entreprise.test",imap:{port:"993",security:"ssl"},pop3:{port:"995",security:"ssl"},smtp:{port:"587",security:"starttls"}}};
 const mail=createMailEngine(mailScenario);
 for(const email of ["scan@entreprise.test","julie@entreprise.test"])assert.ok(mail.createMailbox({email,password:"demo"}).success);
 const config={email:"scan@entreprise.test",host:"smtp.entreprise.test",port:"587",security:"starttls",username:"scan@entreprise.test",password:"demo"};
 const url="https://srv.entreprise.test";
 const cloudOptions={service:{url,enabled:true},accounts:[{id:"julie",login:"julie",password:"demo",label:"Julie",enabled:true,folders:[{id:"folder",path:"/Numerisations",files:[]}]}]};
 function bind(registry,networkEngine,mailEngine,cloudSaved,scanSaved){
  const cloud=createCloudCore({...cloudOptions,saved:cloudSaved,observe:createCloudNetworkObserver({networkEngine,targetId:"server"})});
  const cloudClient=createCloudScanClient({cloudEngine:cloud,sourceId:"client"});
  const smtpClient=createSmtpScanClient({mailEngine,networkEngine,sourceId:"client",targetId:"server",hostNames:[config.host],requireDns:true});
  const scan=createScanServiceV1({registry,mfcAssetId:f.pcA.id,smtpClient,cloudClient,saved:scanSaved});
  return {cloud,cloudClient,scan};
 }
 const x=bind(f.registry,network,mail);
 const login=c=>c.authenticate({url,login:"julie",password:"demo"});
 const smtp=(scan,document)=>scan.submit({destination:"smtp",document,to:"julie@entreprise.test",config});
 const cloud=(scan,document)=>scan.submit({destination:"cloud",document,config:{folderId:"folder"}});
 assert.ok(login(x.cloudClient).success);
 assert.ok(smtp(x.scan,"mail1.pdf").success);assert.ok(cloud(x.scan,"cloud1.pdf").success);
 assert.ok(f.registry.disconnectCableEnd(f.cableWAN,1).success);
 assert.equal(smtp(x.scan,"mail2.pdf").code,"smtp_unreachable");assert.equal(cloud(x.scan,"cloud2.pdf").code,"cloud_network_unreachable");
 assert.equal(mail.getSnapshot().messages.length,1);
 assert.ok(f.registry.connectCableEnd(f.cableWAN,1,f.ports.bw).success);
 assert.deepEqual(x.cloudClient.listFiles("folder").files,["cloud1.pdf"]);
 assert.equal(network.dispatch({commandVersion:1,id:"dns-off-trans",type:"dns.setServerEnabled",targetId:"server",params:{enabled:false}}).status,"applied");
 const dnsFailure=smtp(x.scan,"dns.pdf");
 assert.equal(dnsFailure.code,"smtp_dns_failed");assert.equal(dnsFailure.attempt.message,"Résolution DNS impossible.");assert.equal(dnsFailure.attempt.status,"erreur");
 assert.equal(cloud(x.scan,"dns.pdf").code,"cloud_dns_failed");
 assert.equal(network.dispatch({commandVersion:1,id:"dns-on-trans",type:"dns.setServerEnabled",targetId:"server",params:{enabled:true}}).status,"applied");
 const registry=restoreAssetRegistry(f.registry.exportState()),restoredHost=createIpReachability({registry});
 const restoredNetwork=restoreEngine(scenario,network.exportState(),restoredHost.coreOptions(map));
 const restoredMail=createMailEngine(mailScenario,mail.exportState());
 const y=bind(registry,restoredNetwork,restoredMail,x.cloud.exportState(),x.scan.exportState());
 assert.deepEqual(y.scan.exportState(),x.scan.exportState());assert.equal(y.scan.getAttempts().find(a=>a.code==="smtp_dns_failed").message,"Résolution DNS impossible.");assert.equal(restoredMail.getSnapshot().messages.length,1);
 assert.equal(y.cloudClient.getIdentity(),null);assert.ok(login(y.cloudClient).success);
 assert.deepEqual(y.cloudClient.listFiles("folder").files,["cloud1.pdf"]);
 assert.ok(smtp(y.scan,"mail2.pdf").success);assert.ok(cloud(y.scan,"cloud2.pdf").success);
 assert.equal(restoredMail.getSnapshot().messages.length,2);
 assert.deepEqual(y.cloudClient.listFiles("folder").files,["cloud1.pdf","cloud2.pdf"]);
 assert.equal(y.scan.getAttempts().length,8);
});

test("TRANS-04 : Outlook, serveurs distincts, pièce jointe locale et reprise sans rejeu",()=>{
 const registry=createAssetRegistry(),p=registry.createProfile("Poste Ethernet").profile,s=registry.createProfile("Switch Ethernet").profile;
 assert.ok(registry.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"NIC",start:1,count:1}).success);
 assert.ok(registry.addPortGroup(s.id,{type:"ethernet-rj45",prefix:"P",start:1,count:4}).success);
 assert.ok(registry.setProfileNetworkCapability(s.id,"ethernet-switching",true).success);
 const sw=registry.createAsset(s.id,{name:"SW"}).asset;
 const pc=registry.createAsset(p.id,{name:"PC"}).asset, incoming=registry.createAsset(p.id,{name:"IMAP"}).asset,outgoing=registry.createAsset(p.id,{name:"SMTP"}).asset;
 const cables=[pc,incoming,outgoing].map((a,i)=>{const c=registry.createCable().cable;assert.ok(registry.connectCableEnd(c.id,0,a.ports[0].id).success);assert.ok(registry.connectCableEnd(c.id,1,sw.ports[i].id).success);assert.ok(registry.setAssetInterfaceIpv4(a.id,a.ports[0].id,{mode:"static",status:"connected",address:"192.168.10."+(10+i),prefix:24,gateway:null,dns:[]}).success);return c;});
 const h=createIpReachability({registry});
 const email="julie@entreprise.test",settings={incomingHost:"imap.entreprise.test",incomingPort:"993",incomingSecurity:"ssl",outgoingHost:"smtp.entreprise.test",outgoingPort:"587",outgoingSecurity:"starttls",incomingUsername:email,incomingPassword:"demo",outgoingUsername:email,outgoingPassword:"demo"};
 const engine=createMailEngine({accounts:[{email,type:"imap",settings}],messages:[{from:"pierre@entreprise.test",to:email,subject:"Initial",body:"Bonjour"}]});
 const client=createMailNetworkClient({getEngine:()=>engine,observe:q=>h.observe({sourceId:pc.id,targetId:q.host===settings.incomingHost?incoming.id:outgoing.id})});
 assert.ok(client.validateAccount({email,type:"imap",...settings}).success);
 const draft={from:email,to:"pierre@entreprise.test",subject:"Document",body:"Bonjour",attachments:[{name:"scan.pdf",type:"application/pdf"}]};
 assert.ok(registry.disconnectCableEnd(cables[2].id,1).success);
 assert.equal(client.send(draft).success,false);
 assert.ok(engine.receive({from:"pierre@entreprise.test",to:email,subject:"Reçu",body:"Bonjour"}).success);assert.equal(client.sync().length,2);
 assert.ok(registry.connectCableEnd(cables[2].id,1,sw.ports[2].id).success);
 assert.ok(registry.disconnectCableEnd(cables[1].id,1).success);
 assert.ok(engine.receive({from:"pierre@entreprise.test",to:email,subject:"En attente",body:"Bonjour"}).success);
 assert.equal(client.sync().length,2);assert.ok(client.markRead(client.sync()[0].id).success);
 assert.ok(client.send(draft).success);
 assert.deepEqual(client.sync().find(m=>m.subject==="Document").attachments,draft.attachments);
 assert.ok(registry.connectCableEnd(cables[1].id,1,sw.ports[1].id).success);
 assert.equal(client.sync().length,4);assert.equal(client.sync().filter(m=>m.subject==="Document").length,1);
 assert.equal(client.sync().find(m=>m.subject==="Initial").read,true);
});
