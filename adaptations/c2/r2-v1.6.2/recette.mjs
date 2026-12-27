import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
const dist=resolve(process.argv[2],"30.1.0");
const load=path=>import(pathToFileURL(resolve(dist,path)).href);
const {createIdentityAccessEngine}=await load("vendor/identity-access-v1/identity-access-core.js");
const {createPedagogicalTrace}=await load("src/pedagogical-trace-v29.js");
const scenario=JSON.parse(readFileSync(resolve(dist,"vendor/identity-access-v1/cybernet.json")));
const host={
 getMachine:id=>({status:"ok",machine:{id,kind:id.includes("pc")?"computer":"server"}}),
 getServiceStatus:()=>({status:"available"}),getReachability:()=>({status:"reachable"}),getSimulationTime:()=>0
};
const engine=createIdentityAccessEngine({scenario,host});
let serial=0;
const config={scope:{studentId:"test",tpId:"R2",copyId:"recette"},scenario,clock:()=>"test",
 getRevision:()=>serial,getContext:()=>({actorId:"test",provenance:"student"}),
 readR2:()=>({identity:engine.exportState()})};
let trace=createPedagogicalTrace(config);
const machineId="asset-files",ownerId="domain-1";
const actorSessionId=engine.command({type:"session.open",params:{machineId,accountId:"account-1"}}).data.session.id;
const last=()=>trace.exportState().entries.at(-1);
function send(type,params,deny){
 const request={type,params,actorSessionId};
 const result=trace.run({source:"assembly",action:"identity.command",request:{params:{request}}},
  ()=>{serial++;return engine.command(request)});
 if(deny){
  assert.equal(result.code,deny);
  assert.equal(result.success,false);
  assert.equal(last().r2,undefined);
  return;
 }
 assert.equal(result.success,true,type+" "+result.code);
 assert.equal(last().outcome.status,"reussie");
 return result.data;
}
function check(type,ref,avant,apres){
 assert.deepEqual(last().r2,{v:1,rows:[{type,ref,avant,apres}]});
}
const unit=send("ou.create",{name:"CIEL"}).ou.id;
check("ou",unit,null,{name:"CIEL",parentId:null});
const child=send("ou.create",{name:"Classe",parentId:unit}).ou.id;
check("ou",child,null,{name:"Classe",parentId:unit});
send("ou.move",{ouId:unit,parentId:child},"ou_cycle");
send("ou.rename",{ouId:child,name:"TP"});
check("ou",child,{name:"Classe",parentId:unit},{name:"TP",parentId:unit});
send("ou.move",{ouId:child,parentId:null});
check("ou",child,{name:"TP",parentId:unit},{name:"TP",parentId:null});
const account=send("account.create",{kind:"domain",ownerId,login:"HORS_TRACE",ouId:unit}).account.id;
check("compte",account,null,{kind:"domain",ownerId,enabled:true,ouId:unit});
send("account.setEnabled",{accountId:account,enabled:false});
check("compte",account,{kind:"domain",ownerId,enabled:true},{kind:"domain",ownerId,enabled:false});
function group(name,kind,ownerId,ouId){
 const id=send("group.create",{kind,name,ownerId,ouId}).group.id;
 check("groupe",id,null,{name,kind,ownerId,...(ouId?{ouId}:{})});
 return id;
}
const gg=group("GG","domain-global",ownerId,unit);
const dl=group("DL","domain-local",ownerId);
const local=group("Local","machine-local",machineId);
const edge={groupId:gg,memberId:account,memberType:"account"};
send("group.addMember",edge);
check("membre",gg+"/"+account,null,{groupId:gg,memberId:account,groupKind:"domain-global"});
for(const [groupId,memberId,groupKind,memberKind] of [
 [dl,gg,"domain-local","domain-global"],[local,dl,"machine-local","domain-local"],
 [local,gg,"machine-local","domain-global"]]){
 const params={groupId,memberId,memberType:"group"};
 const value={groupId,memberId,groupKind,memberKind};
 send("group.addMember",params);
 check("imbrication",groupId+"/"+memberId,null,value);
 send("group.addMember",params,"membership_exists");
 send("group.removeMember",params);
 check("imbrication",groupId+"/"+memberId,value,null);
}
send("group.addMember",{groupId:gg,memberId:dl,memberType:"group"},"membership_scope_invalid");
console.log("PASS groupes, trois imbrications, retraits, refus, compatibilité membre");
for(const [kind,objectId,initial] of [["account",account,unit],["group",gg,unit],["machine","asset-pc02","ou-1"]]){
 const assign=ouId=>send("ou.assignObject",{kind,objectId,ouId});
 assign(child);
 check("affectation_ou",objectId,{kind,ouId:initial},{kind,ouId:child});
 assign(child);
 assert.deepEqual(last().r2.rows,[]);
 assign(null);
 check("affectation_ou",objectId,{kind,ouId:child},{kind,ouId:null});
}
send("ou.assignObject",{kind:"group",objectId:local,ouId:unit},"invalid_ou_object");
send("ou.delete",{ouId:child});
check("ou",child,{name:"TP",parentId:null},null);
const saved=trace.exportState();
assert.ok(!JSON.stringify(saved).includes("HORS_TRACE"));
trace=createPedagogicalTrace({...config,saved});
assert.deepEqual(trace.exportState(),saved);
console.log("PASS unités, cycle refusé, affectations, racine, absence de changement, reprise, confidentialité");
const folderId=send("folder.create",{machineId,name:"Atelier"}).folder.id;
const acl={folderId,principalId:dl,level:"write",inheritable:true};
send("ntfs.setPermission",acl);
check("droit",folderId+"/"+dl,null,{...acl,groupKind:"domain-local"});
send("ntfs.removePermission",{folderId,principalId:dl});
check("droit",folderId+"/"+dl,{...acl,groupKind:"domain-local"},null);
const before={ownerId,name:"DL",kind:"domain-local"},after={...before,name:"DL2"};
send("group.rename",{groupId:dl,name:"DL2"});
check("groupe",dl,before,after);
send("group.delete",{groupId:dl});
check("groupe",dl,after,null);
console.log("PASS droits NTFS du groupe local de domaine, renommage et suppression");
for(let n=0;n<400&&!last().r2.limite;n++){
 send("ou.rename",{ouId:unit,name:"CIEL"+n});
}
assert.deepEqual(last().r2,{v:1,limite:true});
assert.ok(trace.exportState().entries.reduce((n,e)=>n+(e.r2?.rows?Buffer.byteLength(JSON.stringify(e.r2)):0),0)<=49152);
console.log("PASS plafond cumulé et signalement explicite");
