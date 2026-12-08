import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createFunctionalHost} from "../src/functional-host-v26.js";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createWifiAccessPoint,configureWifiAp} from "../src/wifi-ap-v1.js";
import {makeParcScenario,makeConvergenceScenario} from "../recette-convergence-fonctionnelle-v26/scenario.js";
import * as identityModule from "../vendor/identity-access-v1/identity-access-core.js";

const scope={studentId:"eleve-1",tpId:"tp-1"};
const actors=[{id:"n1",role:"N1"},{id:"n2",role:"N2"}];
const identityTemplate=JSON.parse(readFileSync(new URL("../vendor/identity-access-v1/cybernet.json",import.meta.url)));
const host=(options={})=>createFunctionalHost({
 scenario:makeParcScenario(),scope,
 clock:()=> "2026-12-07T18:00:00Z",
 getContext:()=>({actorId:"n1",provenance:"student",step:"diagnostic"}),
 can:()=>true,d3:{actors,prioritySort:true},...options
});
const asset=(bank,name)=>bank.parc.rows().find(row=>row.name===name);
const send=(bank,id,type,targetId,params={})=>bank.assembly.dispatch({commandVersion:1,id,type,targetId,params});
const ok=result=>assert.equal(result.success,true,JSON.stringify(result));

test("registre unique, rattachement réciproque, demandeurs homonymes et recherche indépendante",()=>{
 const bank=host();
 const {users,parc,tickets,adapters}=bank;
 const pc=asset(bank,"PC01"),mobile=asset(bank,"MOBILE01");
 const first=users.addUser({firstName:"Élie",lastName:"Martin",email:"elie1@example.test",assetIds:[pc.id]});
 const second=users.addUser({firstName:"Élie",lastName:"Martin",email:"elie2@example.test"});
 assert.deepEqual(parc.detail(pc.id).users.map(u=>u.id),[first]);
 assert.equal(parc.setUsers(pc.id,[first,second]).status,"applied");
 assert.deepEqual(users.getUser(second).assetIds,[pc.id]);
 assert.equal(parc.setUsers(pc.id,[first,"absent"]).status,"rejected");
 assert.deepEqual(parc.detail(pc.id).users.map(u=>u.id),[first,second]);
 users.setActive(second,false);
 assert.equal(parc.detail(pc.id).users.length,2);
 const sameName=adapters.users.search("Elie Martin");
 assert.deepEqual(sameName.map(u=>u.label),["Élie Martin","Élie Martin"]);
 assert.notEqual(sameName[0].detail,sameName[1].detail);
 assert.deepEqual(adapters.assets.searchByUser(second,"pc").map(a=>a.id),[pc.id]);
 assert.equal(adapters.assets.searchByUser(second,"mobile").length,0);
 assert.equal(adapters.assets.search("mobile")[0].id,mobile.id);
 const incident=tickets.command("create",{title:"Incident indépendant",requester:second,asset:mobile.id});
 assert.equal(incident.requester,second);
 assert.equal(incident.asset,mobile.id);
 assert.equal(asset(bank,"MOBILE01").status,mobile.status);
 assert.throws(()=>tickets.command("qualify",{ticketId:incident.id,asset:"absent"}),/indisponible/);
});

test("retrait câblé sans mutation puis nettoyage Users avant notification et historique D3 conservé",()=>{
 const bank=host();
 const {users,parc,tickets,adapters,assembly}=bank;
 const pc=asset(bank,"PC01"), cable=parc.detail(pc.id).cables[0];
 const user=users.addUser({firstName:"Rita",lastName:"Noël",assetIds:[pc.id]});
 const ticket=tickets.command("create",{title:"Ancien poste",requester:user,asset:pc.id});
 const before=bank.exportState();
 let notification;
 assembly.subscribe(event=>{
  if(event.type==="asset.remove"){
   notification=[users.getUser(user).assetIds.length,adapters.assets.get(pc.id).available];
  }
 });
 assert.equal(parc.remove(pc.id).code,"asset_connected");
 assert.deepEqual(bank.exportState(),before);
 assert.equal(notification,undefined);
 const pcPorts=parc.detail(pc.id).asset.ports;
 const end=cable.ends.findIndex(e=>pcPorts.some(port=>port.id===e.portId));
 assert.equal(send(bank,"detach","cable.detach",cable.id,{end}).status,"applied");
 assert.equal(parc.remove(pc.id).status,"applied");
 assert.deepEqual(notification,[0,false]);
 assert.equal(parc.detail(pc.id),null);
 assert.equal(assembly.query({type:"cable.list"}).cables.some(c=>c.id===cable.id),true);
 assert.equal(tickets.observe().tickets[0].asset,ticket.asset);
 assert.equal(tickets.observe().tickets[0].requester,user);
 assert.equal(adapters.assets.get(pc.id).detail,"Référence indisponible");
});

test("retrait de la borne Wi-Fi : déconnexion des seuls clients associés et profil conservé",()=>{
 const scenario=makeParcScenario(),registry=createAssetRegistry(scenario.registry);
 const client=registry.listAssets().find(a=>a.name==="MOBILE01");
 const port=client.ports.find(p=>p.type==="wifi");
 const ap=createWifiAccessPoint(registry,{name:"Borne recette"}).asset;
 ok(configureWifiAp(registry,ap.id,{enabled:true,ssids:[
  {id:"pro",name:"PRO",enabled:true,security:"wpa2-personal",password:"recette123",clientIsolation:false,vlanNumber:null,bands:["5"]}
 ]}));
 ok(registry.setAssetClientWifi(client.id,port.id,{ssid:"PRO",security:"wpa2-personal",password:"recette123"}));
 const bank=host({scenario:{...scenario,registry:registry.exportState()}});
 const observe=()=>bank.assembly.query({type:"network.wifi.association",targetId:client.id,portId:port.id});
 assert.equal(send(bank,"join","network.wifi.connect",client.id,{portId:port.id,apId:ap.id,ssidId:"pro"}).status,"applied");
 assert.equal(observe().success,true);
 assert.equal(bank.parc.remove(ap.id).status,"applied");
 assert.equal(observe().code,"not_associated");
 const {clientWifi}=bank.assembly.query({type:"network.interfaces",targetId:client.id}).interfaces.find(p=>p.id===port.id);
 assert.equal(clientWifi.ssid,"PRO");
 assert.equal(clientWifi.association,undefined);
});

test("sauvegarde candidate atomique, anciens blocs, horloge sans rejeu et isolation des élèves/TP",()=>{
 let ticks=0;
 const options={clock:()=>{ticks++;return "2026-12-07T18:00:00Z";}};
 const bank=host(options);
 const user=bank.users.addUser({firstName:"Rita",lastName:"Noël"});
 const ticket=bank.tickets.command("create",{title:"Journal",requester:user,description:"Texte ancien"});
 const saved=JSON.parse(JSON.stringify(bank.exportState()));
 const invalid=structuredClone(saved);
 invalid.d3.tickets[0].description={ops:[{insert:{video:"https://example.test/video"}}]};
 invalid.users.users[0].firstName="Modification candidate";
 assert.throws(()=>bank.restore(invalid),/Image locale/);
 assert.deepEqual(bank.exportState(),saved);
 assert.equal(ticks,1);
 for(const otherScope of [{studentId:"eleve-2",tpId:"tp-1"},{studentId:"eleve-1",tpId:"tp-2"}]){
  const other=host({...options,scope:otherScope});
  assert.throws(()=>other.restore(saved),/contexte/);
  assert.deepEqual(other.tickets.observe().tickets,[]);
 }
 bank.reset();
 assert.deepEqual(bank.users.listUsers(),[]);
 bank.restore(saved);
 assert.equal(bank.tickets.observe().tickets[0].id,ticket.id);
 assert.equal(bank.tickets.observe().tickets[0].description,"Texte ancien");
 assert.equal(ticks,1);
 const missing=structuredClone(saved);
 missing.users.users[0].assetIds.push("ancien-identifiant");
 bank.restore(missing);
 assert.deepEqual(bank.users.getUser(user).assetIds,["ancien-identifiant"]);
 assert.equal(bank.adapters.assets.get("ancien-identifiant").available,false);
 delete missing.users;
 delete missing.d3;
 bank.restore(missing);
 assert.deepEqual(bank.users.listUsers(),[]);
 assert.deepEqual(bank.tickets.observe().tickets,[]);
 bank.restore(saved.assembly);
 assert.deepEqual(bank.users.listUsers(),[]);
 assert.equal(ticks,1);
 assert.throws(()=>host({scope:{studentId:"",tpId:"tp-1"}}),/obligatoire/);
});

test("compte qualifié, AGDLP sur session réelle et contrôle des habilitations",()=>{
 let session="session-1";
 const bank=host({
  scenario:makeConvergenceScenario(identityTemplate),identityModule,resolveSmbCredential:()=>null,
  getContext:()=>({actorId:"n1",provenance:"student",identitySessionId:session}),
  can:action=>action!=="asset.remove"&&action!=="save.reset"
 });
 const locals=bank.users.listAccounts().filter(a=>a.login==="Administrateur");
 assert.equal(locals.length,3);
 assert.equal(new Set(locals.map(a=>a.context)).size,locals.length);
 const julie=bank.users.listAccounts().find(a=>a.login==="julie");
 const uid=bank.users.addUser({firstName:"Julie",lastName:"Martin",accountRefs:[julie,locals[0]]});
 assert.equal(bank.users.listUsers({search:"julie"})[0].id,uid);
 const result=bank.users.openAgdlp(julie);
 assert.equal(result.reference.context,"domain-1");
 assert.equal(result.session.id,session);
 session="inconnue";
 assert.throws(()=>bank.users.openAgdlp(julie),/session/);
 assert.equal(bank.parc.remove(asset(bank,"MOBILE01").id).code,"forbidden");
 assert.throws(()=>bank.reset(),/autorisée/);
 const enabled=host({
  scenario:makeConvergenceScenario(identityTemplate),identityModule,resolveSmbCredential:()=>null
 });
 const pc=asset(enabled,"PC01");
 const cable=enabled.parc.detail(pc.id).cables[0];
 const port=enabled.parc.detail(pc.id).asset.ports[0];
 const end=cable.ends.findIndex(e=>e.portId===port.id);
 const person=enabled.users.addUser({firstName:"Julie",lastName:"Martin",assetIds:[pc.id]});
 assert.equal(send(enabled,"detach","cable.detach",cable.id,{end}).status,"applied");
 const before=enabled.exportState();
 assert.equal(enabled.parc.remove(pc.id).code,"network_projection_rejected");
 assert.deepEqual(enabled.exportState(),before);
 assert.deepEqual(enabled.users.getUser(person).assetIds,[pc.id]);
});

test("Delta Quill conservé et inclus dans le texte de recherche, droits et provenance des suivis",()=>{
 let person="n1";
 const bank=host({getContext:()=>({actorId:person,provenance:"student",step:"verification"})});
 const delta={ops:[{insert:"Résultat",attributes:{bold:true}},{insert:" voir la référence",attributes:{link:"https://example.test"}},{insert:"\n"}]};
 const ticket=bank.tickets.command("create",{title:"Poste",assignee:"n1",description:delta});
 bank.tickets.command("start",{ticketId:ticket.id});
 const note=bank.tickets.command("note.add",{ticketId:ticket.id,text:delta}).notes[0];
 bank.tickets.command("escalate",{ticketId:ticket.id,n2:"n2"});
 person="n2";
 assert.throws(()=>bank.tickets.command("note.edit",{ticketId:ticket.id,noteId:note.id,text:"Autre auteur"}),/non modifiable/);
 bank.tickets.command("return",{ticketId:ticket.id});
 person="n1";
 const unsafe={ops:[{insert:"lien",attributes:{link:"javascript:alert(1)"}}]};
 assert.throws(()=>bank.tickets.command("note.edit",{ticketId:ticket.id,noteId:note.id,text:unsafe}),/mise en forme/i);
 bank.restore(bank.exportState());
 const result=bank.tickets.observe().tickets[0];
 assert.equal(bank.tickets.list({query:"Résultat"}).length,1);
 assert.deepEqual(result.description,delta);
 assert.deepEqual(result.notes[0].text,delta);
 assert.equal(result.notes[0].author,"n1");
 assert.equal(result.notes[0].provenance,"student");
});
