/* Recette indépendante. Aucune écriture dans src/. Les entrées sont les exports acceptés. */
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {resolve} from "node:path";
import {randomUUID as commandId} from "node:crypto";
import * as identityModule from "../vendor/identity-access-v1/identity-access-core.js";
import {createFunctionalHost} from "../src/functional-host-v26.js";
import {createAssemblyAdminRegistry} from "../src/assembly-network-admin-v1.js";
import {executeWindowsNetworkCommand} from "../src/assembly-windows-network-v1.js";
import {projectVpn} from "../src/archir-ipv4-v1.js";
import {prepareBurgerKing,finishBurgerKing,resolveSmbCredential,sites,centralDns} from "./scenario.js";
const dir=process.argv[2],out=process.argv[3]??dir;
mkdirSync(out,{recursive:true});
const read=n=>JSON.parse(readFileSync(resolve(dir,"R2-10-BurgerKing-"+n+".json"),"utf8"));
const before=read("Avant"),after=read("Apres");
const identityTemplate=JSON.parse(readFileSync(new URL("../vendor/identity-access-v1/cybernet.json",import.meta.url)));
const rows=[];
const record=async(id,fn)=>{try{const evidence=await fn();rows.push({id,status:"OK",evidence});console.log("OK "+id+" "+JSON.stringify(evidence??""));}catch(e){rows.push({id,status:"ECHEC",evidence:e.message});console.error("ECHEC "+id+" "+e.message);}};
function load(raw){
 const prepared=prepareBurgerKing({mode:"import",raw,identityTemplate,identityModule,commandId});
 const bank=createFunctionalHost({scenario:prepared.scenario,initialAssembly:prepared.initialAssembly,identityModule,resolveSmbCredential,scope:raw.scope,initialUsers:raw.users,authoring:true,commandId,clock:()=>new Date().toISOString(),getContext:()=>({actorId:"user-7",provenance:"student"}),can:()=>true});
 bank.restore(raw);return bank;
}
const eth=a=>a.ports.find(p=>p.type==="ethernet-rj45").id;
const port=(a,n)=>a.ports.find(p=>p.name===n).id;
const get=(b,name)=>{const a=b.assembly.query({type:"asset.list"}).assets.find(a=>a.name===name);assert.ok(a,name);return a;};
const ip=(b,a)=>b.assembly.query({type:"network.interfaces",targetId:a.id}).interfaces.find(p=>p.id===eth(a)).ipv4;
const raw=(b,type,targetId,params={})=>b.assembly.dispatch({commandVersion:1,id:commandId(),type,targetId,params});
const send=(b,type,targetId,params={})=>{const r=raw(b,type,targetId,params);assert.equal(r.status,"applied",JSON.stringify(r));assert.notEqual(r.result?.success,false,JSON.stringify(r));return r.result;};
const win=(b,a,command)=>executeWindowsNetworkCommand({assembly:b.assembly,assetId:a.id,portId:eth(a),commandId,command});
const ping=(b,a,addr,expected=true)=>{const r=win(b,a,"ping "+addr);assert.equal(r.success,expected,r.output);return r.output;};
const dns=(b,a,name,address)=>{const r=b.assembly.query({type:"network.dns.resolve",targetId:a.id,portId:eth(a),name,recordType:"A"});assert.equal(r.address,address,JSON.stringify(r));return r.address;};
const transport=(b,a,t,service)=>{const r=b.assembly.query({type:"network.applicationReachability",sourceId:a.id,sourcePortId:eth(a),targetId:t.id,targetPortId:eth(t),service});assert.equal(r.status,"reachable",JSON.stringify(r));return r.status;};
const print=(b,a,t,document)=>{
 const r=send(b,"print.submit",t.id,{sourceAssetId:a.id,sourcePortId:eth(a),targetPortId:eth(t),document,pages:1});
 assert.equal(r.job.status,"en_attente");
 const first=send(b,"print.advance",t.id);assert.equal(first.job.status,"en_cours");
 const second=send(b,"print.advance",t.id);assert.equal(second.job.status,"imprime");
 assert.equal(b.assembly.query({type:"print.jobs",targetId:t.id}).jobs.find(j=>j.id===r.job.id).status,"imprime");
 return {id:r.job.id,document,status:second.job.status};
};
const box=(b,s)=>get(b,"BK-LIVEBOX-"+s.suffix),pc=(b,s)=>get(b,"BK-PC-"+s.suffix),srv=(b,s)=>get(b,"BK-SRV-"+s.suffix),printer=(b,s)=>get(b,(s.n===30?"BK-MFC-":"BK-IMP-")+s.suffix);
const router=(b,s)=>get(b,"BK-RTR-"+s.suffix),nomad=b=>get(b,"BK-PC-Dirigeant");
const conn=(b,password="BK-recette")=>raw(b,"network.vpn.remote.connect",nomad(b).id,{routerId:router(b,sites[2]).id,clientPortId:eth(nomad(b)),serverAddress:"94.81.22.5",protocol:"udp",port:1194,username:"dirigeant",password});
const status=b=>b.assembly.query({type:"network.vpn.remote.status",clientId:nomad(b).id});
const route=(b)=>b.assembly.query({type:"network.vpn.tunnels"}).tunnels;
const admin=b=>createAssemblyAdminRegistry({assembly:b.assembly,commandId});
const ok=r=>{assert.equal(r.success,true,JSON.stringify(r));return r;};
const renew=(b,s,central)=>{const a=pc(b,s);send(b,"network.dhcp.release",a.id,{portId:eth(a)});const r=send(b,"network.dhcp.request",a.id,{portId:eth(a)});assert.equal(r.dhcpStatus,"lease",JSON.stringify(r));assert.equal(r.configuration.gateway,"192.168."+s.n+".1");assert.deepEqual(r.configuration.dns,central?[centralDns]:["80.10.246.2","80.10.246.129"]);assert.ok(Number(r.configuration.address.split(".").at(-1))>=100&&Number(r.configuration.address.split(".").at(-1))<=199);return r.configuration;};
const open=(b,a)=>{const account=b.exportState().assembly.modules.identity.accounts.find(x=>x.ownerId===a.id&&x.kind==="local"&&x.login==="Administrateur");assert.ok(account,"Compte local");return send(b,"identity.command","identity",{request:{type:"session.open",params:{machineId:a.id,accountId:account.id,credentialRevision:0}}}).data.session.id;};
const close=(b,sessionId)=>send(b,"identity.command","identity",{request:{type:"session.close",actorSessionId:sessionId,params:{sessionId}}});
const mailAccount=(email)=>({id:"recette-"+email,email,type:"imap",incomingHost:"imap.bk.test",incomingPort:"993",incomingSecurity:"ssl",incomingUsername:email,incomingPassword:"BK-mail-2026",outgoingHost:"smtp.bk.test",outgoingPort:"587",outgoingSecurity:"starttls",outgoingUsername:email,outgoingPassword:"BK-mail-2026"});
const configureMail=(b,a,sessionId,email)=>{const account=mailAccount(email);send(b,"outlook.operation",a.id,{sessionId,account,operation:"validate",data:{}});return account;};
const messages=(b,a,sessionId,email)=>b.assembly.query({type:"outlook.messages",targetId:a.id,sessionId,email}).messages;
await record("AV-00 restauration",()=>{const b=load(before);assert.equal(b.assembly.query({type:"asset.list"}).assets.length,19);assert.equal(route(b).length,0);assert.ok(sites.every(s=>box(b,s).boxConfig.mode==="router"));});
for(const s of sites){
 await record("AV-DHCP "+s.label,()=>renew(load(before),s,false));
 await record("AV-LAN "+s.label,()=>{const b=load(before);ping(b,pc(b,s),"192.168."+s.n+".10");ping(b,pc(b,s),"192.168."+s.n+".20");return "Serveur et imprimante joignables";});
 await record("AV-ISO "+s.label,()=>{const b=load(before);return ping(b,pc(b,s),"192.168."+sites.find(x=>x.n!==s.n).n+".10",false);});
 await record("AV-PRINT "+s.label,()=>print(load(before),pc(load(before),s),printer(load(before),s),"test-avant.pdf"));
}
await record("AP-00 restauration",()=>{const b=load(after);assert.equal(b.assembly.query({type:"asset.list"}).assets.length,24);assert.equal(status(b).connected,false);assert.equal(route(b).filter(x=>x.active).length,6);assert.ok(sites.every(s=>box(b,s).boxConfig.mode==="bridge"));});
for(const s of sites){
 await record("AP-DHCP "+s.label,()=>renew(load(after),s,true));
 await record("AP-LAN "+s.label,()=>{const b=load(after);return sites.map(t=>ping(b,pc(b,s),"192.168."+t.n+".10"));});
 await record("AP-DNS "+s.label,()=>{const b=load(after);return [...sites.map(t=>dns(b,pc(b,s),"srv-"+t.suffix.toLowerCase()+".bk.test","192.168."+t.n+".10")),dns(b,pc(b,s),"www.bk.test","94.81.24.5"),dns(b,pc(b,s),"imap.bk.test","94.81.25.5")];});
 await record("AP-WEB "+s.label,()=>{const b=load(after);return transport(b,pc(b,s),get(b,"SRV-WEB-PUBLIC"),"http");});
 await record("AP-PRINT "+s.label,()=>{const b=load(after);return print(b,pc(b,s),printer(b,sites.find(t=>t.n!==s.n)),"test-distant.pdf");});
}
await record("VN-01 refus mot de passe",()=>{const b=load(after);const r=conn(b,"incorrect");assert.ok(r.status!=="applied"||r.result?.success===false,JSON.stringify(r));assert.equal(status(b).connected,false);return r.code??r.result?.code;});
await record("VN-02 connexion et représentation",()=>{const b=load(after);const r=conn(b);assert.equal(r.status,"applied",JSON.stringify(r));assert.equal(r.result.success,true);const s=status(b);assert.equal(s.connected,true);assert.equal(s.session.vpnAddress,"192.168.50.10");assert.deepEqual(s.session.dnsServers,[centralDns]);const graph=projectVpn(b.assembly);assert.equal(graph.edges.length,4);assert.ok(graph.edges.some(e=>e.kind==="vpn"&&e.ends.some(p=>p.node===nomad(b).id)));return {session:s.session.vpnAddress,edges:graph.edges.length,diagnostic:win(b,nomad(b),"ipconfig /all").output};});
await record("VN-03 ping et DNS trois sites",()=>{const b=load(after);ping(b,nomad(b),"192.168.30.10",false);assert.equal(conn(b).status,"applied");return sites.map(s=>({ping:ping(b,nomad(b),"192.168."+s.n+".10"),dns:dns(b,nomad(b),"srv-"+s.suffix.toLowerCase()+".bk.test","192.168."+s.n+".10")}));});
await record("VN-04 impression distante",()=>{const b=load(after);assert.equal(conn(b).status,"applied");return print(b,nomad(b),printer(b,sites[2]),"dirigeant.pdf");});
await record("VN-05 déconnexion reconnexion restauration",()=>{const b=load(after);assert.equal(conn(b).status,"applied");const saved=b.exportState();send(b,"network.vpn.remote.disconnect",nomad(b).id);assert.equal(status(b).connected,false);ping(b,nomad(b),"192.168.30.10",false);assert.equal(conn(b).status,"applied");assert.equal(status(b).connected,true);const restored=load(saved);assert.equal(status(restored).connected,false);assert.equal(projectVpn(restored.assembly).edges.length,3);});
await record("MAIL-01 échange Outlook intersites",()=>{const b=load(after),a=pc(b,sites[0]),t=pc(b,sites[1]),s1=open(b,a),s2=open(b,t);const account=configureMail(b,a,s1,sites[0].mail);configureMail(b,t,s2,sites[1].mail);send(b,"outlook.operation",a.id,{sessionId:s1,account,operation:"send",data:{to:sites[1].mail,subject:"Recette BK",body:"Test intersites"}});assert.ok(messages(b,t,s2,sites[1].mail).some(m=>m.subject==="Recette BK"));close(b,s1);close(b,s2);return "Message reçu";});
await record("MAIL-02 Outlook nomade",()=>{const b=load(after),a=nomad(b);assert.equal(conn(b).status,"applied");const sid=open(b,a),account=configureMail(b,a,sid,"dirigeant@bk.test");send(b,"outlook.operation",a.id,{sessionId:sid,account,operation:"send",data:{to:sites[2].mail,subject:"VPN dirigeant",body:"Test"}});const t=pc(b,sites[2]),ts=open(b,t);assert.ok(messages(b,t,ts,sites[2].mail).some(m=>m.subject==="VPN dirigeant"));const reply=configureMail(b,t,ts,sites[2].mail);send(b,"outlook.operation",t.id,{sessionId:ts,account:reply,operation:"send",data:{to:"dirigeant@bk.test",subject:"Réponse VPN",body:"Reçu"}});assert.ok(messages(b,a,sid,"dirigeant@bk.test").some(m=>m.subject==="Réponse VPN"));return "Envoi et retour reçus";});
await record("SCAN-01 SMTP MFC",()=>{const b=load(after),a=printer(b,sites[2]),t=pc(b,sites[2]),sid=open(b,t);send(b,"scan.submit",a.id,{destination:"smtp",document:"recette.pdf",to:sites[2].mail});assert.ok(messages(b,t,sid,sites[2].mail).some(m=>m.attachments?.some(f=>f.name==="recette.pdf")));return "Pièce jointe reçue";});
await record("SCAN-02 USB MFC",()=>{const b=load(before),a=printer(b,sites[2]),t=pc(b,sites[2]);send(b,"storage.usb.mount",a.id,{spaceId:"usb-1",portId:a.ports.find(p=>p.type==="usb-a").id});send(b,"scan.submit",a.id,{destination:"usb_key",document:"recette.pdf",spaceId:"usb-1"});send(b,"storage.usb.remove",a.id,{spaceId:"usb-1"});send(b,"storage.usb.mount",t.id,{spaceId:"usb-1",portId:t.ports.find(p=>p.type==="usb-a").id});const r=b.exportState().assembly.modules.storage;assert.ok(r.spaces[0].files.includes("recette.pdf"),JSON.stringify(r));});
/* Migration depuis l'export accepté : aucune substitution de registry, réseau ou services.
   Les paramètres de référence sont réappliqués par les commandes du parc et l'adaptateur d'administration. */
await record("MIG-01 parcours natif avant -> après",()=>{
 const b=load(before),target=load(after),a=admin(b);
 const create=(profileId,ref)=>{const v=send(b,"asset.create","registry",{profileId,info:{name:ref.name,manufacturer:ref.manufacturer,model:ref.model,serialNumber:ref.serialNumber,status:"En service"}}).asset;send(b,"asset.move",v.id,{placeId:ref.placeId});return v;};
 const rp=send(b,"profile.create","registry",{name:"Routeur"}).profile;
 send(b,"profile.port.add",rp.id,{group:{type:"ethernet-rj45",prefix:"GE",start:1,count:4,digits:2}});
 for(const capability of ["ipv4-router","dhcp-server","ip-helper"])send(b,"profile.capability",rp.id,{capability,enabled:true});
 for(const s of sites){
  const old=box(b,s),sw=get(b,"BK-SW-"+s.suffix),reference=router(target,s),rt=create(rp.id,reference);
  const c=b.assembly.query({type:"cable.list"}).cables.find(c=>!c.internalBoxId&&c.ends.some(e=>e?.portId===port(old,"LAN1")));
  const end=c.ends.findIndex(e=>e?.portId===port(old,"LAN1"));
  send(b,"cable.detach",c.id,{end});
  ok(a.setBoxMode(old.id,"bridge"));
  send(b,"cable.connect","registry",{fromPortId:port(old,"LAN1"),toPortId:port(rt,"GE01")});
  send(b,"cable.attach",c.id,{end,portId:port(rt,"GE02")});
  // Les identifiants de ports sont adaptés par nom, pas importés en bloc.
  const current=a.getAsset(rt.id).routerConfig;
  for(const name of ["GE01","GE02"])current.interfaces[port(rt,name)]={...reference.routerConfig.interfaces[port(reference,name)]};
  ok(a.setAssetRouterConfig(rt.id,current));
  const mgmt=a.getAsset(sw.id).managementConfig;ok(a.setAssetManagementConfig(sw.id,{...mgmt,dns:[centralDns]}));
  for(const endpoint of [srv(b,s),printer(b,s)])send(b,"network.ipv4.set",endpoint.id,{portId:eth(endpoint),configuration:{...ip(b,endpoint),dns:[centralDns]}});
 }
 for(const s of sites){
  const r=router(b,s),ref=router(target,s);const mapping=Object.fromEntries(ref.ports.map(p=>[p.id,port(r,p.name)]));
  const remap=x=>JSON.parse(JSON.stringify(x,(k,v)=>typeof v==="string"&&mapping[v]?mapping[v]:v));
  const cfg=a.getAsset(r.id).routerConfig;cfg.siteVpns=remap(ref.routerConfig.siteVpns);if(ref.routerConfig.remoteVpn)cfg.remoteVpn=remap(ref.routerConfig.remoteVpn);
  ok(a.setAssetRouterConfig(r.id,cfg));
  const dhcp=remap(ref.dhcpServerConfig);dhcp.assetId=r.id;ok(a.setAssetDhcpServerConfig(r.id,dhcp));
  const helper=remap(ref.ipHelperConfig);helper.assetId=r.id;helper.helpers=Object.fromEntries(Object.entries(helper.helpers).map(([k,v])=>[mapping[k]??k,v]));ok(a.setAssetIpHelperConfig(r.id,helper));
 }
 assert.equal(route(b).filter(x=>x.active).length,6,JSON.stringify(route(b)));
 for(const s of sites)renew(b,s,true);
 // Public servers: create using actual profile, assign external point and configure IP.
 const cp=b.assembly.query({type:"profile.list"}).profiles.find(p=>p.name==="Ordinateur");
 for(const name of ["SRV-WEB-PUBLIC","SRV-MESSAGERIE-PUBLIC"]){
  const ref=get(target,name),v=create(cp.id,ref);
  for(const [key,value] of Object.entries(ref.values))if(value!==null)send(b,"asset.field",v.id,{key,value});
  for(const [kind,components] of [["cpu",ref.processors],["ram",ref.ramModules],["disk",ref.disks]])for(const info of components??[])send(b,"component.add",v.id,{kind,info});
  const inet=send(b,"cable.internet.add","registry",{type:"ethernet-rj45"}).port;
  send(b,"cable.connect","registry",{fromPortId:eth(v),toPortId:inet.id});
  send(b,"network.ipv4.set",v.id,{portId:eth(v),configuration:ip(target,ref)});
 }
 const dnsRef=srv(target,sites[2]);send(b,"network.dns.configure",srv(b,sites[2]).id,{configuration:dnsRef.dnsServerConfig});
 const fixture={after:true,web:get(b,"SRV-WEB-PUBLIC").id,mail:get(b,"SRV-MESSAGERIE-PUBLIC").id,nomad:nomad(b).id,records:sites.map(s=>({...s,pc:pc(b,s).id,printer:printer(b,s).id}))};
 const issues=finishBurgerKing(b,fixture,commandId);assert.deepEqual(issues,[]);
 assert.equal(b.assembly.query({type:"asset.list"}).assets.length,24);
 const result=b.exportState();
 for(const asset of before.assembly.modules.registry.assets){const next=result.assembly.modules.registry.assets.find(x=>x.id===asset.id);assert.equal(next.serialNumber,asset.serialNumber);}
 for(const s of sites){for(const t of sites)ping(b,pc(b,s),"192.168."+t.n+".10");dns(b,pc(b,s),"imap.bk.test","94.81.25.5");}
 assert.equal(status(b).connected,false);load(result);
 writeFileSync(resolve(out,"R2-10-Migration-Rejouee.json"),JSON.stringify(result,null,2));
 return "Migration rejouée via commandes, export et restauration";
});

await record("VN-06 compte bloqué et réautorisé",()=>{
 const b=load(after),a=admin(b),rt=router(b,sites[2]);assert.equal(conn(b).status,"applied");assert.equal(status(b).connected,true);
 let cfg=a.getAsset(rt.id).routerConfig;cfg.remoteVpn.accounts[0].enabled=false;ok(a.setAssetRouterConfig(rt.id,cfg));
 assert.equal(status(b).connected,false);const blocked=conn(b);assert.ok(blocked.status!=="applied"||blocked.result?.success===false);
 cfg=a.getAsset(rt.id).routerConfig;cfg.remoteVpn.accounts[0].enabled=true;ok(a.setAssetRouterConfig(rt.id,cfg));
 assert.equal(conn(b).status,"applied");assert.equal(status(b).connected,true);
 return "Session invalidée et compte refusé, puis reconnexion";
});
await record("AP-ISO coupure WAN République",()=>{
 const b=load(after),a=router(b,sites[2]),wan=port(a,"GE01");
 const cable=b.assembly.query({type:"cable.list"}).cables.find(c=>c.ends.some(e=>e?.portId===wan));
 const end=cable.ends.findIndex(e=>e?.portId===wan);
 send(b,"cable.detach",cable.id,{end});
 assert.equal(route(b).filter(x=>x.active).length,2,"Seul SG-Cesson reste actif");
 ping(b,pc(b,sites[0]),"192.168.30.10",false);
 assert.notEqual(conn(b).status,"applied","VPN nomade interdit WAN coupé");
 send(b,"cable.attach",cable.id,{end,portId:wan});
 assert.equal(route(b).filter(x=>x.active).length,6);
 ping(b,pc(b,sites[0]),"192.168.30.10");return "Perte et reprise constatées";
});

writeFileSync(resolve(out,"recette-native.json"),JSON.stringify(rows,null,2));
console.log("BILAN "+JSON.stringify({ok:rows.filter(r=>r.status==="OK").length,failed:rows.filter(r=>r.status!=="OK").length}));
if(rows.some(r=>r.status!=="OK"))process.exitCode=1;
