import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRemoteBank,teamviewer} from "../recette-acces-distant-v27/scenario.js";
import {createAssemblyRemoteAccess} from "../src/assembly-remote-access-v1.js";
const template=JSON.parse(readFileSync(new URL("../vendor/identity-access-v1/cybernet.json",import.meta.url),"utf8"));
const ok=r=>assert.equal(r.status,"ok",JSON.stringify(r));
const applied=r=>assert.equal(r.status,"applied",JSON.stringify(r));
const row=(x,id=x.pc.assetId)=>x.controller.observe().find(r=>r.assetId===id);
const command=(x,type,targetId,params)=>({commandVersion:1,id:x.commandId(),type,targetId,params});
const nativeIdentity=(x,request)=>x.dispatch("identity.command","identity",{request});
const attempt=x=>{const a=x.controller.beginTeamViewer(x.pc.assetId);ok(a);return a.attempt;};
function connect(x){ok(x.controller.setTeamViewerAuthorization(x.pc.assetId,true));ok(x.controller.connectTeamViewer(attempt(x),teamviewer.partnerId,teamviewer.password));}
function link(x,connected){
 const c=x.scenario.registry.cables.find(c=>c.ends.some(e=>e?.portId===x.pc.portId)),end=c.ends.findIndex(e=>e?.portId===x.pc.portId);
 return {type:connected?"cable.attach":"cable.detach",targetId:c.id,params:connected?{end,portId:x.pc.portId}:{end}};
}
function userLink(x,connected){const c=link(x,connected);return x.controller.userIntervention(x.pc.assetId,c.type,c.targetId,c.params);}
const transport=(x,t=x.pc)=>x.assembly.query({type:"network.transportReachability",sourceId:x.source.assetId,sourcePortId:x.source.portId,targetId:t.assetId,targetPortId:t.portId});
test("T01/T02 : TeamViewer, autorisation, deux saisies, tentative non transférable",()=>{
 const x=createRemoteBank(template);
 try{
  assert.equal(transport(x).success,true);assert.equal(x.controller.beginTeamViewer(x.pc.assetId).code,"authorization_required");
  assert.equal(x.controller.beginTeamViewer(x.srv.assetId).code,"mode_forbidden");
  ok(x.controller.setTeamViewerAuthorization(x.pc.assetId,true));
  const a=attempt(x);assert.equal(x.controller.connectTeamViewer(a,"000",teamviewer.password).code,"credential_rejected");
  assert.equal(x.controller.connectTeamViewer(a,teamviewer.partnerId,"000").code,"credential_rejected");
  const b=attempt(x);assert.equal(x.controller.connectTeamViewer(a,teamviewer.partnerId,teamviewer.password).code,"attempt_invalid");
  ok(x.controller.connectTeamViewer(b,"847 216 390",teamviewer.password));
  assert.equal(row(x).sessionId,x.userSessionId);assert.equal(row(x).state,"connected");
  assert.equal(x.controller.connectTeamViewer(b,teamviewer.partnerId,teamviewer.password).code,"attempt_invalid");
 }finally{x.destroy();}
});
test("T01/AD02 : RDS, habilitation de groupe réelle, compte professionnel non administrateur",()=>{
 const x=createRemoteBank(template);
 try{
  assert.equal(x.controller.openRds(x.srv.assetId,"account-2",0).code,"rds_permission_required");
  assert.equal(x.controller.openRds(x.srv.assetId,x.technician,0).status,"rejected");
  assert.equal(x.controller.openRds(x.pc.assetId,x.technician,1).code,"mode_forbidden");
  assert.equal(x.controller.rdsAccounts(x.srv.assetId).some(a=>a.id==="account-2"),false);
  assert.ok(x.controller.rdsAccounts(x.srv.assetId).every(a=>!("credentialRevision" in a)));
  ok(x.controller.openRds(x.srv.assetId,x.technician,1));
  const s=row(x,x.srv.assetId),session=x.assembly.query({type:"identity.query",request:{type:"session.list",machineId:x.srv.assetId}}).data.items.find(a=>a.id===s.sessionId);
  assert.equal(session.accountId,x.technician);
  assert.equal(x.assembly.query({type:"identity.query",request:{type:"identity.administration",machineId:x.srv.assetId,accountId:x.technician}}).data.allowed,false);
  const a=x.controller.scopedAssembly(x.srv.assetId);
  assert.equal(a.dispatch(command(x,"network.setApplicationService",x.srv.assetId,{portId:x.srv.portId,service:"smb",enabled:false})).code,"operation_forbidden");
  assert.equal(a.dispatch(command(x,"identity.command","identity",{request:{type:"account.resetCredential",actorSessionId:s.sessionId,params:{accountId:"account-5"}}})).status,"rejected");
  assert.equal(x.assembly.query({type:"network.applicationService",targetId:x.srv.assetId,portId:x.srv.portId,service:"smb"}).status,"available");
 }finally{x.destroy();}
});
test("T02/T04/T05 : câble coupé, suspension, reprise automatique, accès sur place hors réseau",()=>{
 const x=createRemoteBank(template);try{
  connect(x);const a=x.controller.scopedAssembly(x.pc.assetId),c=link(x,false);
  assert.equal(a.dispatch(command(x,c.type,c.targetId,c.params)).code,"physical_forbidden");
  applied(userLink(x,false));assert.equal(transport(x).success,false);
  assert.equal(row(x).state,"suspended");assert.equal(x.controller.scopedAssembly(x.pc.assetId),null);
  assert.equal(a.dispatch(command(x,"network.arpClear",x.pc.assetId,{portId:x.pc.portId})).code,"access_unavailable");
  applied(userLink(x,true));assert.equal(row(x).state,"connected");assert.equal(row(x).sessionId,x.userSessionId);
  ok(x.controller.close(x.pc.assetId));applied(userLink(x,false));assert.equal(x.controller.beginTeamViewer(x.pc.assetId).code,"network_unavailable");
  ok(x.controller.openLocal(x.pc.assetId));assert.equal(row(x).sessionId,x.userSessionId);
  const local=x.controller.scopedAssembly(x.pc.assetId),rejoin=link(x,true);
  applied(local.dispatch(command(x,rejoin.type,rejoin.targetId,rejoin.params)));
  assert.equal(row(x).mode,"local");assert.equal(transport(x).success,true);
  assert.equal(local.dispatch(command(x,"identity.command","identity",{request:{type:"session.open",params:{machineId:x.pc.assetId,accountId:"account-3",credentialRevision:0}}})).code,"session_context_forbidden");
 }finally{x.destroy();}
});
test("AD04 : alimentation indépendante du statut, services et réseau, redémarrage, sauvegarde",()=>{
 const x=createRemoteBank(template);try{
  connect(x);const events=[],un=x.controller.subscribe(rows=>events.push(rows.find(a=>a.assetId===x.pc.assetId).state));
  applied(x.controller.restart(x.pc.assetId));assert.ok(events.includes("suspended"));assert.equal(row(x).state,"connected");
  applied(x.controller.userIntervention(x.pc.assetId,"asset.power.set",x.pc.assetId,{poweredOn:false}));
  assert.equal(row(x).state,"suspended");assert.equal(x.assembly.query({type:"asset.get",targetId:x.pc.assetId}).asset.status,"En service");assert.equal(transport(x).success,false);
  applied(x.dispatch("asset.power.set",x.srv.assetId,{poweredOn:false}));
  assert.equal(x.assembly.query({type:"network.applicationService",targetId:x.srv.assetId,portId:x.srv.portId,service:"smb"}).status,"unavailable");
  assert.equal(x.controller.openRds(x.srv.assetId,x.technician,1).code,"network_unavailable");
  const saved=x.assembly.exportState();assert.equal(saved.format,"r2d3-assembly-state");
  const restored=createRemoteBank(template,saved);
  try{assert.equal(row(restored).poweredOn,false);assert.equal(row(restored).state,"closed");assert.equal(restored.controller.openLocal(restored.pc.assetId).status,"rejected");
   applied(restored.controller.setLocalPower(restored.pc.assetId,true));ok(restored.controller.openLocal(restored.pc.assetId));assert.equal(row(restored).sessionId,x.userSessionId);
  }finally{restored.destroy();}
  applied(x.dispatch("asset.power.set",x.srv.assetId,{poweredOn:true}));
  assert.equal(x.assembly.query({type:"network.applicationService",targetId:x.srv.assetId,portId:x.srv.portId,service:"smb"}).status,"available");
  applied(x.controller.userIntervention(x.pc.assetId,"asset.power.set",x.pc.assetId,{poweredOn:true}));assert.equal(row(x).state,"connected");un();
 }finally{x.destroy();}
});
test("T04/T06 : deux cibles, révocation, fermeture et RDS sans reconnexion automatique",()=>{
 const x=createRemoteBank(template);try{
  connect(x);ok(x.controller.openRds(x.srv.assetId,x.technician,1));
  const old=x.controller.scopedAssembly(x.pc.assetId);assert.equal(row(x).state,"connected");assert.equal(row(x,x.srv.assetId).state,"connected");
  ok(x.controller.setTeamViewerAuthorization(x.pc.assetId,false));assert.equal(row(x).state,"closed");assert.equal(row(x,x.srv.assetId).state,"connected");
  assert.equal(old.dispatch(command(x,"network.arpLearn",x.pc.assetId,{portId:x.pc.portId,peerAddress:"192.168.10.21"})).code,"access_unavailable");
  applied(x.dispatch("asset.power.set",x.srv.assetId,{poweredOn:false}));applied(x.dispatch("asset.power.set",x.srv.assetId,{poweredOn:true}));
  assert.equal(row(x,x.srv.assetId).state,"closed");ok(x.controller.openRds(x.srv.assetId,x.technician,1));
  ok(x.controller.setTeamViewerAuthorization(x.pc.assetId,true));const a=attempt(x);
  applied(userLink(x,false));applied(userLink(x,true));assert.equal(x.controller.connectTeamViewer(a,teamviewer.partnerId,teamviewer.password).code,"attempt_invalid");
  ok(x.controller.connectTeamViewer(attempt(x),teamviewer.partnerId,teamviewer.password));ok(x.controller.close(x.pc.assetId));applied(userLink(x,false));applied(userLink(x,true));assert.equal(row(x).state,"closed");
 }finally{x.destroy();}
});
test("T03 : modes, actions physiques et aide utilisateur gouvernés par l'auteur",()=>{
 const x=createRemoteBank(template,undefined,{can:({action,mode})=>action==="open"?mode==="teamviewer":action==="authorize"||action==="command"});try{
  assert.deepEqual(row(x).modes,["teamviewer"]);assert.equal(x.controller.openLocal(x.pc.assetId).code,"mode_forbidden");
  connect(x);assert.equal(userLink(x,false).code,"scenario_forbidden");assert.equal(x.controller.restart(x.pc.assetId).code,"restart_forbidden");
  assert.equal(transport(x).success,true);
 }finally{x.destroy();}
});
test("AD02 : retrait dynamique du groupe RDS par Identity Access",()=>{
 const x=createRemoteBank(template);try{
  ok(x.controller.openRds(x.srv.assetId,x.technician,1));
  const r=nativeIdentity(x,{type:"session.open",params:{machineId:x.source.assetId,accountId:"account-1",credentialRevision:0}});applied(r);
  applied(nativeIdentity(x,{type:"group.removeMember",actorSessionId:r.result.data.session.id,params:{groupId:x.rdsGroupId,memberType:"account",memberId:x.technician}}));
  assert.equal(row(x,x.srv.assetId).state,"closed");assert.equal(x.controller.openRds(x.srv.assetId,x.technician,1).code,"rds_permission_required");
 }finally{x.destroy();}
});
test("T04 : modification IPv4 logicielle effectivement appliquée puis session suspendue",()=>{
 const x=createRemoteBank(template);let c;
 try{
  const logon=nativeIdentity(x,{type:"session.open",params:{machineId:x.pc.assetId,accountId:"account-3",credentialRevision:0}});applied(logon);
  x.controller.destroy();
  c=createAssemblyRemoteAccess({assembly:x.assembly,commandId:x.commandId,source:x.source,targets:x.targets.map(t=>t.assetId===x.pc.assetId?{...t,userSessionId:logon.result.data.session.id}:t),can:()=>true});
  ok(c.setTeamViewerAuthorization(x.pc.assetId,true));const a=c.beginTeamViewer(x.pc.assetId);ok(a);ok(c.connectTeamViewer(a.attempt,teamviewer.partnerId,teamviewer.password));
  const scoped=c.scopedAssembly(x.pc.assetId),config={mode:"static",status:"connected",address:"192.168.99.20",prefix:24,gateway:null,dns:[]};
  applied(scoped.dispatch(command(x,"network.ipv4.set",x.pc.assetId,{portId:x.pc.portId,configuration:config})));
  assert.equal(c.observe().find(t=>t.assetId===x.pc.assetId).state,"suspended");
  assert.equal(x.assembly.query({type:"network.interfaces",targetId:x.pc.assetId}).interfaces.find(p=>p.id===x.pc.portId).ipv4.address,config.address);
  assert.equal(scoped.dispatch(command(x,"network.ipv4.set",x.pc.assetId,{portId:x.pc.portId,configuration:{...config,address:"192.168.10.20"}})).code,"access_unavailable");
  applied(c.userIntervention(x.pc.assetId,"network.ipv4.set",x.pc.assetId,{portId:x.pc.portId,configuration:{...config,address:"192.168.10.20"}}));
  assert.equal(c.observe().find(t=>t.assetId===x.pc.assetId).state,"connected");
 }finally{c?.destroy();x.destroy();}
});

test("AD01 : origine réelle, interface et destination IPv4 non substituables",()=>{
 const x=createRemoteBank(template);try{
  const args={type:"network.transportReachability",sourceId:x.source.assetId,sourcePortId:x.source.portId,targetId:x.pc.assetId,targetPortId:x.pc.portId};
  assert.equal(x.assembly.query({...args,sourcePortId:"port-inexistant"}).success,false);
  assert.equal(x.assembly.query({...args,targetAddress:"192.168.10.22"}).success,false);
  connect(x);applied(x.dispatch("asset.power.set",x.source.assetId,{poweredOn:false}));
  assert.equal(row(x).state,"suspended");assert.equal(x.assembly.query(args).success,false);
  applied(x.dispatch("asset.power.set",x.source.assetId,{poweredOn:true}));assert.equal(row(x).state,"connected");
 }finally{x.destroy();}
});
