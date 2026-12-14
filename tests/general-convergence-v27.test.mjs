import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {prepareGeneralPark,resolveSmbCredential} from "../recette-convergence-generale-v27/scenario.js";
import {createFunctionalHost} from "../src/functional-host-v26.js";
import * as identityModule from "../vendor/identity-access-v1/identity-access-core.js";
// L'état métier doit rester strictement identique après un refus ; le seul
// changement désormais exigé est l'enregistrement de la tentative refusée.
function unchangedAfterRefusal(after,before,count=1){
 const {pedagogicalTrace:trace,...business}=after,{pedagogicalTrace:previous,...priorBusiness}=before;
 assert.deepEqual(business,priorBusiness);
 const old=previous?.entries??[];
 assert.deepEqual(trace.entries.slice(0,old.length),old);
 assert.equal(trace.entries.length,old.length+count);
 assert.ok(trace.entries.slice(old.length).every(e=>e.outcome.status==="refusee"));
}
const identityTemplate=JSON.parse(readFileSync(new URL("../vendor/identity-access-v1/cybernet.json",import.meta.url)));
const scope={studentId:"eleve-recette",tpId:"convergence-generale-v27"};
const initialUsers={format:"r2d3-users",version:1,nextId:3,services:[],users:[
 {id:"user-1",firstName:"Camille",lastName:"Martin",active:true,supportLevel:1,serviceIds:[],assetIds:[],accountRefs:[]},
 {id:"user-2",firstName:"Noa",lastName:"Leroy",active:true,supportLevel:2,serviceIds:[],assetIds:[],accountRefs:[]}
]};
let seq=0;const commandId=()=>"general-test-"+(++seq);
const prepare=(mode,raw)=>prepareGeneralPark({mode,raw,identityTemplate,identityModule,commandId});
const host=({scenario,initialAssembly})=>createFunctionalHost({scenario,initialAssembly,identityModule,resolveSmbCredential,scope,initialUsers,commandId,clock:()=>"2026-12-13T14:00:00Z",getContext:()=>({actorId:"user-1",provenance:"student"}),can:()=>true});
const send=(a,type,targetId,params)=>{const r=a.dispatch({commandVersion:1,id:commandId(),type,targetId,params});assert.equal(r.status,"applied",JSON.stringify(r));assert.equal(r.result?.success,true,JSON.stringify(r));return r.result;};
const assets=a=>a.query({type:"asset.list"}).assets;
const byName=(a,name)=>{const value=assets(a).find(x=>x.name===name);assert.ok(value,name);return value;};
test("Parc général : matériel, infrastructure et moteurs historiques dans un seul état",()=>{
 const p=prepare("reference"),bank=host(p),a=bank.assembly;
 for(const name of ["PC01","PC02","DC01","DC02","SRV-FICHIERS","PORTABLE01","MOBILE01","TABLETTE01","TOUT-EN-UN01","ECRAN01","CAM01","IMP-MONO01","IMP-COULEUR01","MFC01","SRV-DHCP","SRV-DNS","SRV-MAIL01","SRV-CLOUD","SW-SMB","SW-L2","SW-L3","AP01","BOX01","RTR-DHCP"])byName(a,name);
 assert.ok(a.query({type:"infrastructure.list"}).panels.length);
 assert.ok(a.query({type:"infrastructure.list"}).outlets.length);
 assert.equal(a.query({type:"print.status",targetId:byName(a,"IMP-MONO01").id}).status,"ok");
 const pc=byName(a,"PC01");
 assert.ok(pc.processors.length);assert.equal(pc.ramModules.length,1);assert.equal(pc.ramModules[0].quantite,2);assert.equal(pc.ramModules[0].capaciteGo,8);
 assert.ok(a.query({type:"storage.layout",targetId:pc.id}).supports.length);
 const target=byName(a,"IMP-COULEUR01");
 const sourcePortId=pc.ports.find(x=>x.type==="ethernet-rj45").id,targetPortId=target.ports.find(x=>x.type==="ethernet-rj45").id;
 assert.equal(a.query({type:"network.ping",sourceId:pc.id,sourcePortId,targetId:target.id,targetPortId}).success,true);
 send(a,"print.submit",target.id,{sourceAssetId:pc.id,sourcePortId,targetPortId,document:"test.pdf",pages:1});
 const user=bank.users.addUser({firstName:"Julie",lastName:"Test",assetIds:[pc.id]});
 const ticket=bank.tickets.command("create",{title:"Incident de recette",requester:user,asset:pc.id});
 const state=bank.exportState();
 assert.equal(state.format,"r2d3-functional-state");
 assert.ok(state.assembly.modules.identity);assert.ok(state.assembly.modules.storage);
 const restored=host(prepare("import",state));restored.restore(state);
 assert.deepEqual(restored.exportState(),state);
 assert.equal(restored.users.getUser(user).assetIds[0],pc.id);
 assert.ok(restored.tickets.list().some(t=>t.id===ticket.id));
 assert.throws(()=>restored.restore({...state,scope:{...scope,tpId:"autre"}}),/incompatible/i);
 assert.deepEqual(restored.exportState(),state);
});
test("Parc vide : création, disque et volume, services et restauration commune",()=>{
 const bank=host(prepare("empty")),a=bank.assembly;
 assert.equal(assets(a).length,0);
 const profile=name=>a.query({type:"profile.list"}).profiles.find(p=>p.name===name).id;
 const make=name=>{const r=bank.parc.create(profile(name),name+"-recette");assert.equal(r.status,"applied",JSON.stringify(r));return r.result.asset;};
 const pc=make("Ordinateur"),dhcp=make("Ordinateur"),dns=dhcp;
 assert.equal(bank.parc.field(dhcp.id,"type_ordinateur","Serveur").status,"applied");
 for(const service of ["dns","dhcp"])send(a,"network.hosted",dhcp.id,{service,action:"install"});
 const disk=send(a,"component.add",pc.id,{kind:"disk",info:{type:"SSD NVMe",capaciteGo:100}}).component;
 const v=send(a,"storage.volume.layout",pc.id,{action:"create",info:{supportId:disk.id,startMB:0,name:"Données",capacity:20,unit:"Go"}}).volume;
 send(a,"storage.volume.setReader",pc.id,{volumeId:v.id,letter:"D"});
 send(a,"storage.file.write",pc.id,{letter:"D:",file:"rapport.txt"});
 assert.deepEqual(a.query({type:"storage.files",targetId:pc.id,letter:"D:"}).files,["rapport.txt"]);
 send(a,"network.dhcp.configure",dhcp.id,{configuration:{assetId:dhcp.id,enabled:true,pools:[{id:"lan",start:"192.168.10.100",end:"192.168.10.120",prefix:24,gateway:"192.168.10.1",dns:["192.168.10.2"],leaseSeconds:600}]}});
 send(a,"network.dns.configure",dns.id,{configuration:{assetId:dns.id,enabled:true,zones:[{domain:"atelier.test",records:[{name:"pc.atelier.test",type:"A",value:"192.168.10.10",ttl:120}]}]}});
 const state=bank.exportState(),restored=host(prepare("import",state));restored.restore(state);
 assert.deepEqual(restored.exportState(),state);
 assert.equal(restored.assembly.query({type:"storage.layout",targetId:pc.id}).supports[0].volumes[0].lengthMB,20000);
});
test("Burger King : import natif puis sauvegarde fonctionnelle commune",()=>{
 const p=prepare("burger-king"),native=prepare("import",p.initialAssembly),bank=host(native);
 assert.equal(assets(bank.assembly).length,18);
 const state=bank.exportState(),restored=host(prepare("import",state));restored.restore(state);
 assert.deepEqual(restored.exportState(),state);
 assert.throws(()=>prepare("import",{...p.initialAssembly,scenarioId:"inconnu"}),/inconnu/i);
});

test("Construction libre à partir de zéro, services ajoutés sans perte et restauration V2",()=>{
 let permitted=true;
 const create=p=>createFunctionalHost({scenario:p.scenario,initialAssembly:p.initialAssembly,identityModule,resolveSmbCredential,scope,initialUsers,authoring:true,commandId,clock:()=>"2026-12-13T14:00:00Z",getContext:()=>({actorId:"user-1",provenance:"student"}),can:action=>action!=="services.configure"||permitted});
 const bank=create(prepare("empty")),a=bank.assembly;
 const make=(name,type="Ordinateur")=>{const p=a.query({type:"profile.list"}).profiles.find(p=>p.name===type);assert.ok(p,type);const r=bank.parc.create(p.id,name);assert.equal(r.status,"applied",JSON.stringify(r));return r.result.asset;};
 const pc=make("POSTE-LIBRE"),srv=make("SRV-LIBRE"),mfc=make("MFC-LIBRE","Photocopieur multifonction laser couleur");
 assert.equal(bank.parc.field(srv.id,"type_ordinateur","Serveur").status,"applied");
 assert.equal(bank.parc.field(pc.id,"type_ordinateur","PC fixe").status,"applied");
 const eth=a=>a.ports.find(p=>p.type==="ethernet-rj45").id;
 const op=(type,target,more={})=>bank.configureServices({type,assetId:target.id,portId:eth(target),...more});
 const user=bank.users.addUser({firstName:"Test",lastName:"Libre",assetIds:[pc.id]});
 const ticket=bank.tickets.command("create",{title:"Incident libre",requester:user,asset:pc.id});
 const initial=bank.exportState();
 permitted=false;assert.throws(()=>op("identity.machine.add",srv,{login:"Administrateur"}),/autoris/i);unchangedAfterRefusal(bank.exportState(),initial);permitted=true;
 assert.throws(()=>bank.configureServices({type:"identity.machine.add",assetId:srv.id,portId:"invalide",login:"Administrateur"}),/interface/i);unchangedAfterRefusal(bank.exportState(),initial,2);
 op("identity.machine.add",srv,{login:"Administrateur"});
 op("identity.machine.add",pc,{login:"Administrateur"});
 op("identity.machine.add",mfc);
 const unconfigured=bank.exportState();
 assert.throws(()=>op("identity.domain.create",srv,{shortName:"ATELIER",dnsName:"atelier.test",login:"admin"}),/IPv4/i);
 unchangedAfterRefusal(bank.exportState(),unconfigured);
 // Préparer le réseau par les commandes normales du parc. Pas de service simulé hors réseau.
 const staticIp=(target,address)=>send(a,"network.ipv4.set",target.id,{portId:eth(target),configuration:{mode:"static",address,prefix:24,gateway:null,dns:[],status:"disconnected"}});
 staticIp(srv,"192.168.10.2");
 staticIp(pc,"192.168.10.3");
 staticIp(mfc,"192.168.10.4");
 op("identity.domain.create",srv,{shortName:"ATELIER",dnsName:"atelier.test",login:"admin"});
 const isolated=bank.exportState();
 assert.throws(()=>op("identity.domain.join",pc),/joignable/i);
 unchangedAfterRefusal(bank.exportState(),isolated);
 send(a,"cable.connect","registry",{fromPortId:eth(pc),toPortId:eth(srv)});
 assert.equal(a.query({type:"network.applicationReachability",sourceId:pc.id,sourcePortId:eth(pc),targetId:srv.id,targetPortId:eth(srv),service:"ad-ds"}).status,"reachable");
 const preparedRegistry=bank.exportState().assembly.modules.registry;
 op("identity.domain.join",pc);
 op("identity.smb.enable",srv);
 op("mail.account.add",srv,{email:"test@atelier.test",password:"fictif",protocol:"imap",smtpHost:"smtp.atelier.test",incomingHost:"imap.atelier.test"});
 op("mail.client.add",pc,{email:"test@atelier.test"});
 op("mail.client.add",mfc);
 op("cloud.account.add",srv,{url:"https://cloud.atelier.test",login:"test",password:"fictif",path:"/Documents"});
 op("cloud.client.add",pc);
 op("cloud.client.add",mfc);
 const state=bank.exportState();
 assert.equal(state.version,2);assert.equal(state.assembly.schemaVersion,9);
 assert.equal(state.assembly.modules.identity.domain.shortName,"ATELIER");
 assert.equal(state.assembly.modules.identity.machineMemberships.find(x=>x.machineId===pc.id).joined,true);
 assert.equal(state.serviceDefinitions.mail.receivers[0].assetId,pc.id);
 assert.equal(state.serviceDefinitions.cloud.sources.length,2);
 assert.equal(state.assembly.modules.cloud[srv.id].accounts[0].login,"test");
 assert.deepEqual(state.assembly.modules.registry,preparedRegistry);
 assert.equal(bank.users.getUser(user).assetIds[0],pc.id);
 assert.ok(bank.tickets.list().some(t=>t.id===ticket.id));
 const restored=create(prepare("import",state));restored.restore(state);
 assert.deepEqual(restored.exportState(),state);
 assert.throws(()=>op("identity.machine.add",pc,{login:"Autre"}),/déjà/i);
 unchangedAfterRefusal(bank.exportState(),state);
});
