import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {eth,openAgency} from "./agency-v27.mjs";
import {categoryOf,computerEnvironment} from "../src/parc-core-v1.js";

test("C02 : le renommage conserve les rôles historiques et la copie ne réactive pas leur création",()=>{
 const saved=JSON.parse(readFileSync(new URL("fixtures/hosted-v27.json",import.meta.url)));
 const {bank,context,send,dispatch,query}=openAgency(saved);
 context.actorId="user-7";
 for(const asset of saved.modules.registry.assets){
  const original=asset.dnsServerConfig?"dns":"dhcp";
  const service=original==="dns"?"dhcp":"dns";
  send("profile.rename",asset.profileId,{name:"Infrastructure "+original});
  const copy=send("profile.duplicate",asset.profileId,{name:"Copie "+original}).profile;
  for(const profileId of [copy.id,asset.profileId]){
   assert.equal(dispatch("asset.create","registry",{profileId,info:{name:"Test"}}).code,"legacy_profile");
  }
  send("network.hosted",asset,{service,action:"install"});
  send("network.hosted",asset,{service:original,action:"uninstall",confirmed:true});
  const profile=query("profile.list").profiles.find(p=>p.id===asset.profileId);
  assert.equal(computerEnvironment(asset,profile),"windows-server");
 }
 const exported=bank.exportState();
 assert.deepEqual(openAgency(exported).bank.exportState(),exported);
});

test("C03 : ordinateur dupliqué et multifonction renommé conservent leurs services",()=>{
 const {bank,context,query,send}=openAgency();
 context.actorId="user-7";
 const profile=name=>query("profile.list").profiles.find(p=>p.name===name);
 const computer=send("profile.duplicate",profile("Ordinateur"),{name:"Bureautique"}).profile;
 const mfcProfile=profile("Photocopieur multifonction laser couleur");
 const create=(model,name)=>send("asset.create","registry",{profileId:model.id,info:{name}}).asset;
 const pc=create(computer,"POSTE"),mfc=create(mfcProfile,"COPIEUR");
 send("profile.rename",mfcProfile,{name:"Reprographie"});
 const copy=send("profile.duplicate",mfcProfile,{name:"Atelier"}).profile;
 const second=create(copy,"COPIEUR-2");
 assert.ok(second.scanner&&second.printerConsumables);
 assert.equal(categoryOf(second,copy),"Imprimantes");
 assert.equal(categoryOf(pc,computer),"Ordinateurs");
 const connect=(type,a)=>bank.configureServices({type,assetId:a.id,portId:eth(a),login:"Administrateur"});
 connect("identity.machine.add",pc);
 connect("identity.machine.add",mfc);
 connect("mail.outlook.add",pc);
 connect("mail.client.add",mfc);
 const exported=bank.exportState();
 assert.deepEqual(openAgency(exported).bank.exportState(),exported);
});
