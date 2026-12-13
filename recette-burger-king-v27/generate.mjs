/* Export canonique des deux états, sans éditer le JSON ni simuler un résultat. */
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync,readFileSync} from "node:fs";
import {resolve} from "node:path";
import {randomUUID} from "node:crypto";
import * as identityModule from "../vendor/identity-access-v1/identity-access-core.js";
import {createFunctionalHost} from "../src/functional-host-v26.js";
import {prepareBurgerKing,finishBurgerKing,resolveSmbCredential,centralDns} from "./scenario.js";
const output=resolve(process.argv[2]??"recette-burger-king-v27/exports");
mkdirSync(output,{recursive:true});
const identityTemplate=JSON.parse(readFileSync(new URL("../vendor/identity-access-v1/cybernet.json",import.meta.url)));
const commandId=randomUUID,scope={studentId:"eleve-recette",tpId:"convergence-generale-v27"};
const make=(prepared)=>createFunctionalHost({scenario:prepared.scenario,initialAssembly:prepared.initialAssembly,identityModule,resolveSmbCredential,scope,initialUsers:prepared.fixture.people,authoring:true,commandId,clock:()=>new Date().toISOString(),getContext:()=>({actorId:"user-7",provenance:"student"}),can:()=>true});
const states={};
let failed=false;
for(const mode of ["before","after"]){
 try{
  const prepared=prepareBurgerKing({mode,identityTemplate,identityModule,commandId});
  const bank=make(prepared);
  const errors=[...prepared.errors,...finishBurgerKing(bank,prepared.fixture,commandId)];
  if(errors.length){failed=true;console.error(mode+" : échecs natifs conservés : "+errors.join(" | "));}
  const state=bank.exportState(),registry=state.assembly.modules.registry,assets=registry.assets;
  assert.equal(assets.length,mode==="before"?19:24);
  const boxes=assets.filter(a=>a.boxConfig);
  assert.equal(boxes.length,3);
  assert.ok(boxes.every(a=>a.boxConfig.mode===(mode==="before"?"router":"bridge")));
  const routers=assets.filter(a=>a.name.startsWith("BK-RTR-"));
  assert.equal(routers.length,mode==="before"?0:3);
  if(mode==="after"){
   const central=routers.find(a=>a.name==="BK-RTR-Republique");
   assert.equal(central.dhcpServerConfig.enabled,true);
   assert.equal(central.dhcpServerConfig.pools.length,3);
   assert.ok(central.dhcpServerConfig.pools.every(p=>p.dns.includes(centralDns)));
   assert.ok(routers.every(a=>a.routerConfig.siteVpns.length===2));
   assert.equal(central.routerConfig.remoteVpn.enabled,true);
   assert.equal(bank.assembly.query({type:"network.vpn.remote.status",clientId:prepared.fixture.nomad}).connected,false);
  }
  // Restaurer dans le même hôte public et vérifier que l'export est effectivement relisible.
  const restored=prepareBurgerKing({mode:"import",raw:state,identityTemplate,identityModule,commandId});
  const copy=createFunctionalHost({scenario:restored.scenario,initialAssembly:restored.initialAssembly,identityModule,resolveSmbCredential,scope,initialUsers:prepared.fixture.people,authoring:true,commandId,clock:()=>new Date().toISOString(),getContext:()=>({actorId:"user-7",provenance:"student"}),can:()=>true});
  copy.restore(state);
  assert.equal(copy.assembly.query({type:"asset.list"}).assets.length,assets.length);
  if(mode==="after")assert.equal(copy.assembly.query({type:"network.vpn.remote.status",clientId:prepared.fixture.nomad}).connected,false);
  states[mode]=state;
  const filename=mode==="before"?"R2-10-BurgerKing-Avant.json":errors.length?"R2-10-BurgerKing-Apres-RECETTE.json":"R2-10-BurgerKing-Apres.json";
  writeFileSync(resolve(output,filename),JSON.stringify(state,null,2)+"\n");
  console.log(mode+": "+assets.length+" matériels ; export natif et restauration OK. Erreurs : "+errors.length);
  if(mode==="after")console.log("VPN SITE : "+JSON.stringify(copy.assembly.query({type:"network.vpn.tunnels"})));
 }catch(e){failed=true;console.error(mode+": "+e.stack);}
}
if(states.before&&states.after){
 const before=states.before.assembly.modules.registry,after=states.after.assembly.modules.registry;
 for(const asset of before.assets){
  const next=after.assets.find(a=>a.id===asset.id);
  assert.ok(next,asset.name+" disparu");
  assert.equal(next.serialNumber,asset.serialNumber);
 }
 for(const cable of before.cables){
  const next=after.cables.find(c=>c.id===cable.id);
  assert.ok(next,"Câble disparu : "+cable.id);
  const boxUplink=cable.ends.some(e=>before.assets.some(a=>a.boxConfig&&a.ports.find(p=>p.name==="LAN1")?.id===e?.portId));
  if(!boxUplink)assert.deepEqual(next.ends,cable.ends,"Raccordement non concerné modifié : "+cable.id);
 }
 console.log("Identités et raccordements communs : OK.");
}
if(failed)process.exitCode=1;
