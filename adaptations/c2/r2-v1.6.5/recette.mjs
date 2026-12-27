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
const rows=()=>last().r2.rows;
const root=send("folder.create",{machineId,name:"R265"}).folder.id;
assert.equal(rows()[1].apres.accountKind,"domain");
const child=send("folder.create",{machineId,name:"Enfant",parentId:root}).folder.id;
const principalId="group-2";
const set=(folderId,principalId,level)=>send("ntfs.setPermission",{folderId,principalId,level,inheritable:true});
set(root,principalId,"read");
set(child,principalId,"write");
set(child,"account-2","none");
assert.equal(rows()[0].apres.level,"none");
assert.equal(rows()[0].apres.accountKind,"domain");
set(child,"account-5","read");
assert.equal(rows()[0].apres.accountKind,"local");
const enable=()=>send("ntfs.enableInheritance",{folderId:child});
const disable=mode=>send("ntfs.disableInheritance",{folderId:child,mode});
for(const source of ["converted","explicit"]){
 disable("preserve");
 assert.equal(rows()[0].type,"heritage_ntfs");
 assert.equal(rows()[0].avant.inheritanceEnabled,true);
 assert.equal(rows()[0].apres.inheritanceEnabled,false);
 assert.equal(rows().find(r=>r.apres.principalId===principalId).apres.source,"converted");
 send("ntfs.removePermission",{folderId:child,principalId,source});
 assert.equal(rows().length,1);
 assert.equal(rows()[0].avant.level,source==="converted"?"read":"write");
 assert.equal(rows()[0].avant.source,source);
 assert.equal(rows()[0].apres,null);
 enable();
 assert.equal(rows()[0].apres.inheritanceEnabled,true);
}
disable("removeInherited");
assert.equal(rows().length,1);
assert.equal(rows()[0].apres.mode,"removeInherited");
send("ntfs.disableInheritance",{folderId:child,mode:"preserve"},"inheritance_already_disabled");
const saved=trace.exportState();
assert.deepEqual(createPedagogicalTrace({...config,saved}).exportState(),saved);
console.log("PASS comptes, Aucun, conversion, retraits distincts, modes d’héritage, refus et reprise");
