import test from "node:test";
import assert from "node:assert/strict";
import {createSmtpScanClient} from "../src/smtp-scan-client-v1.js";
import {createMailEngine} from "../src/mail-core.js";
test("SMTP client checks network, service and credentials before delivery",()=>{
 const mailEngine=createMailEngine({accounts:[],mailServer:{domain:"cybernet.fr",imap:{port:"993",security:"ssl"},pop3:{port:"995",security:"ssl"},smtp:{port:"587",security:"starttls"}}});
 for(const email of ["scan@cybernet.fr","technicien@cybernet.fr"])assert.equal(mailEngine.createMailbox({email,password:"demo2026"}).success,true);
 let reachable=false,available=true;
 const networkEngine={query:q=>({status:q.type==="network.applicationService"?(available?"available":"unavailable"):(reachable?"reachable":"unreachable")})};
 const client=createSmtpScanClient({mailEngine,networkEngine,sourceId:"mfc",targetId:"mail",hostNames:["smtp.cybernet.fr"]});
 const c={email:"scan@cybernet.fr",host:"smtp.cybernet.fr",port:"587",security:"starttls",username:"scan@cybernet.fr",password:"demo2026"};
 const to="technicien@cybernet.fr";
 assert.equal(client.send(c,to,"scan.pdf").code,"smtp_unreachable");
 reachable=true;available=false;assert.equal(client.send(c,to,"scan.pdf").code,"smtp_unavailable");
 available=true;assert.equal(client.send({...c,password:"bad"},to,"scan.pdf").code,"smtp_auth_failed");
 assert.equal(mailEngine.getSnapshot().messages.length,0);
 assert.equal(client.send(c,to,"scan.pdf").success,true);
 assert.equal(mailEngine.getSnapshot().messages.length,1);
 assert.equal(mailEngine.getSnapshot().messages[0].attachments[0].name,"scan.pdf");
});

import {createEngine} from "../src/r2d3-core.js";
test("SMTP service on actual network engine, link loss and recovery",()=>{
 const node=(id,kind,address,services)=>({id,kind,name:id,ports:[{id:"eth0",type:"rj45"}],config:{ipv4:{interfaceId:"eth0",mode:"static",address,prefix:24},...(services?{applicationServices:services}:{})},runtime:{}});
 const scenario={format:"r2d3-scenario",schemaVersion:1,scenarioId:"smtp-network-test",scenarioVersion:"1.0.0",capabilities:{network:true},objects:[node("mfc","network-printer","192.168.10.20"),node("mail","mail-server","192.168.10.50",{smtp:true})],links:[{id:"cable",kind:"ethernet-cable",endpoints:[{objectId:"mfc",portId:"eth0"},{objectId:"mail",portId:"eth0"}],connected:true}]};
 const e=createEngine(scenario);
 const reach=()=>e.query({type:"network.applicationReachability",sourceId:"mfc",targetId:"mail",service:"smtp"}).status;
 assert.equal(e.query({type:"network.applicationService",targetId:"mail",service:"smtp"}).status,"available");
 assert.equal(reach(),"reachable");
 assert.equal(e.dispatch({id:"off",commandVersion:1,type:"network.setLinkConnected",targetId:"cable",params:{connected:false}}).status,"applied");
 assert.equal(reach(),"unreachable");
 assert.equal(e.dispatch({id:"on",commandVersion:1,type:"network.setLinkConnected",targetId:"cable",params:{connected:true}}).status,"applied");
 assert.equal(reach(),"reachable");
});
