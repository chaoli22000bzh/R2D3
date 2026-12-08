import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createIdentityAccessEngine} from "../vendor/identity-access-v1/identity-access-core.js";
import {createUsersAdapters} from "../src/users-adapters-v1.js";
import {createUsers} from "../src/users-core-v1.js";
test("vrais moteurs : références et consultation sans mutations",()=>{
 const registry=createAssetRegistry(),profile=registry.createProfile("Ordinateur").profile;
 const scenario=JSON.parse(readFileSync(new URL("../vendor/identity-access-v1/cybernet.json",import.meta.url),"utf8"));
 const machines=new Map();
 for(const [old,name,kind] of [["asset-pc01","PC01","computer"],["asset-pc02","PC02","computer"],["asset-files","SRV","server"],["asset-dc01","DC01","server"],["asset-dc02","DC02","server"]]){
  const a=registry.createAsset(profile.id,{name}).asset;machines.set(a.id,{id:a.id,kind});scenario.state=JSON.parse(JSON.stringify(scenario.state).replaceAll(JSON.stringify(old),JSON.stringify(a.id)));
 }
 const identity=createIdentityAccessEngine({scenario,host:{getMachine:id=>machines.has(id)?{status:"ok",machine:machines.get(id)}:{status:"not_found"},getServiceStatus:()=>({status:"unknown"}),getReachability:()=>({status:"unknown"}),getSimulationTime:()=>({status:"ok",value:0})}});
 const before=identity.exportState(),park=registry.exportState();
 const adapters=createUsersAdapters({registry,identity,openAgdlp:r=>identity.query({type:"identity.groups",accountId:r.id,machineId:machines.keys().next().value})});
 const e=createUsers({adapters}),a=e.listAccounts().find(a=>a.login==="julie"),id=e.addUser({firstName:"Julie",lastName:"Martin",accountRefs:[a],assetIds:[e.listAssets()[0].id]});
 assert.equal(e.listAssets().length,5);assert.equal(e.listAccounts().filter(a=>a.login==="Administrateur").length,3);assert.ok(e.openAgdlp(a).data.groupIds.includes("group-1"));e.setActive(id,false);assert.deepEqual(identity.exportState(),before);assert.deepEqual(registry.exportState(),park);
});
test("adaptateur assemblage et sources externes filtrées",()=>{
 const assembly={query:q=>q.type==="asset.list"?{assets:[{id:"a",name:"PC"}]}:{data:{items:[{id:"x",ownerId:"d",kind:"domain",login:"sam",password:"secret"}]}}};
 const a=createUsersAdapters({assembly,accountSources:[()=>[{engine:"vpn",context:"r",id:"v",login:"sam",password:"secret"}]]});
 assert.deepEqual(a.listAssets(),[{id:"a",label:"PC"}]);assert.equal(a.listAccounts().length,2);assert.equal(JSON.stringify(a.listAccounts()).includes("secret"),false);
});
