import test from "node:test";
import assert from "node:assert/strict";
import {emptyGeneralScenario,installHistoricalProfiles} from "../src/general-profiles-v27.js";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {createParc} from "../src/parc-core-v1.js";
import {createAssemblyNetCamRegistry} from "../src/assembly-netcam-ui-v1.js";
test("C02 profils historiques locaux disponibles sans créer d'actif",()=>{
 const scenario=emptyGeneralScenario(),r=createAssetRegistry(scenario.registry);
 assert.equal(r.listAssets().length,0);
 const before=r.exportState();
 installHistoricalProfiles(r);
 assert.deepEqual(r.exportState(),before);
 const names=r.listProfiles().map(p=>p.name);
 for(const name of ["Ordinateur","Écran","NetCam","Imprimante laser monochrome","Imprimante laser couleur","Photocopieur multifonction laser couleur"])assert.ok(names.includes(name),name);
 for(const name of ["Serveur DHCP","Serveur DNS"])assert.ok(!names.includes(name));
});
test("C02 création, classement, composants et restauration natives",()=>{
 const scenario=emptyGeneralScenario(),a=createAssembly({scenario});
 let seq=0;const commandId=()=>String(++seq),p=createParc({assembly:a,commandId,can:()=>true});
 const make=name=>{const r=p.create(p.profiles().find(p=>p.name===name).id,name+"-test");assert.equal(r.status,"applied",r.message);return r.result.asset;};
 const screen=make("Écran"),pc=make("Ordinateur"),camera=make("NetCam");
 const mono=make("Imprimante laser monochrome"),color=make("Imprimante laser couleur"),mfc=make("Photocopieur multifonction laser couleur");
 const dhcp=make("Ordinateur"),dns=make("Ordinateur");
 for(const [x,service] of [[dhcp,"dhcp"],[dns,"dns"]]){
  assert.equal(p.field(x.id,"type_ordinateur","Serveur").status,"applied");
  assert.equal(a.dispatch({commandVersion:1,id:commandId(),type:"network.hosted",targetId:x.id,params:{service,action:"install"}}).status,"applied");
 }
 assert.ok(p.rows("Écrans").some(x=>x.id===screen.id));
 assert.ok(p.rows("Caméras IP").some(x=>x.id===camera.id));
 assert.ok(p.rows("Ordinateurs").some(x=>x.id===dhcp.id));
 assert.ok(p.rows("Ordinateurs").some(x=>x.id===dns.id));
 assert.equal(p.rows("Imprimantes").length,3);
 assert.ok(camera.netCamera);assert.ok(mfc.scanner);
 assert.ok(mono.printerConsumables);assert.ok(color.printerConsumables);
 const r=a.dispatch({commandVersion:1,id:commandId(),type:"component.add",targetId:pc.id,params:{kind:"ram",info:{quantite:1,capaciteGo:8}}});
 assert.equal(r.status,"applied",r.message);
 const state=a.exportState();
 assert.deepEqual(createAssembly({scenario,savedState:state}).exportState(),state);
});
test("C02 NetCam admin utilise le Core du même assemblage",()=>{
 const scenario=emptyGeneralScenario(),a=createAssembly({scenario});
 let seq=0;const commandId=()=>String(++seq),p=createParc({assembly:a,commandId,can:()=>true});
 const c=p.create(p.profiles().find(p=>p.name==="NetCam").id,"CAM01").result.asset;
 const port=c.ports.find(p=>p.type==="ethernet-rj45");
 const {registry,requestDhcp}=createAssemblyNetCamRegistry({assembly:a,commandId});
 assert.equal(registry.setAssetInterfaceIpv4(c.id,port.id,{mode:"dhcp"}).success,true);
 const r=requestDhcp({assetId:c.id,portId:port.id});
 assert.equal(r.success,true,r.message);assert.equal(r.code,"apipa");assert.match(r.address,/^169\.254\./);
 assert.equal(a.query({type:"network.interfaces",targetId:c.id}).interfaces.find(p=>p.id===port.id).ipv4.address,r.address);
});
