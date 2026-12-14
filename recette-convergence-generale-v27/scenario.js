/* Parc de référence : reprise du scénario A4 global historique, sans moteur local. */
import {createAssetRegistry,installDesktopProfile,installScreenProfile,installMonochromePrinterProfile,installColorMfcProfile} from "../src/asset-profiles.js";
import {installHistoricalProfiles} from "../src/general-profiles-v27.js";
import {createWifiAccessPoint} from "../src/wifi-ap-v1.js";
import {createRouter,configureRouterPort} from "../src/router-interfaces-v1.js";
import {configureRouterDhcp} from "../src/router-dhcp-service-v1.js";
import {burgerKingScenario,initializeBurgerKing} from "../recette-bibliotheque-profils-v27/bk-fixture.js";
import {preparePark} from "../src/general-park-v28.js";
export {resolveSmbCredential} from "../src/general-park-v28.js";
export function makeGeneralReference(identityTemplate){
const registry=createAssetRegistry(undefined,{explicitInternet:true});const desktop=installDesktopProfile(registry);installScreenProfile(registry);
const ethernet=registry.addPortGroup(desktop.profile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1,digits:1});
if(!ethernet.success)throw Error(ethernet.message);
const wifi=registry.addPortGroup(desktop.profile.id,{type:"wifi",prefix:"WIFI",start:1,count:1,digits:1});if(!wifi.success)throw Error(wifi.message);
const a4Mode=true,globalMode=true,smbMode=true,smtpMode=true,usbMode=true;
if(usbMode){const u=registry.addPortGroup(desktop.profile.id,{type:"usb-a",prefix:"USB",start:1,count:1});if(!u.success)throw Error(u.message);}
const office=registry.createPlace({name:"Bureau"}).place;registry.createPlace({name:"Réserve"});
const pc=registry.createAsset(registry.listProfiles().find(p=>p.name==="Ordinateur").id,{name:"PC01"}).asset;
registry.moveAssetToPlace(pc.id,office.id);
// Banc A2.3 : équipements préconfigurés, câblage laissé à l'utilisateur.
const must=r=>{if(!r.success)throw Error(JSON.stringify(r));return r;};
const router=must(createRouter(registry,{name:"RTR-DHCP",ports:4})).asset;
must(configureRouterPort(registry,router.id,router.ports[1].id,{role:"lan",mode:"static",address:"192.168.10.1",prefix:24}));
must(configureRouterDhcp(registry,router.id,{enabled:true,pools:[{id:"lan",portId:router.ports[1].id,start:"192.168.10.100",end:"192.168.10.110",prefix:24,gateway:"192.168.10.1",dns:[],leaseSeconds:600}]}));
const dp=must(registry.createProfile("Serveur DNS")).profile;
must(registry.addPortGroup(dp.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
must(registry.setProfileNetworkCapability(dp.id,"dns-server",true));
const dns=must(registry.createAsset(dp.id,{name:"SRV-DNS"})).asset;
must(registry.setAssetInterfaceIpv4(dns.id,dns.ports[0].id,{mode:"static",status:"disconnected",address:"192.168.20.2",prefix:24,gateway:null,dns:[]}));
must(registry.setAssetDnsServerConfig(dns.id,{assetId:dns.id,enabled:true,zones:[{domain:"atelier.test",records:[{name:"host.atelier.test",type:"A",value:"192.168.20.10",ttl:120}]}]}));
const swp=must(registry.createProfile("Switch L3")).profile;
must(registry.addPortGroup(swp.id,{type:"ethernet-rj45",prefix:"GE",start:1,count:8}));
for(const c of ["ethernet-switching","vlan","inter-vlan-routing","ip-helper","dhcp-server"])must(registry.setProfileNetworkCapability(swp.id,c,true));
const physicalSwitch=must(registry.createAsset(swp.id,{name:"SW-L3"})).asset;
const physicalAp=must(createWifiAccessPoint(registry,{name:"AP01"})).asset;
must(registry.createBoxComposite("BOX01"));
if(usbMode){
 must(registry.createAsset(pc.profileId,{name:"PC02"}));
 const m=must(installColorMfcProfile(registry)).profile;
 must(registry.addPortGroup(m.id,{type:"usb-a",prefix:"USB",start:1,count:1}));
 must(registry.createAsset(m.id,{name:"MFC01"}));must(registry.createAsset(m.id,{name:"MFC02"}));
 const disk=must(registry.addAssetComponent(pc.id,"disk",{type:"SSD NVMe",capaciteGo:1000})).component;
 const v=must(registry.applyStorageLayout(pc.id,"create",{supportId:disk.id,startMB:0,name:"Volume local",capacity:1,unit:"Go"})).volume;
 must(registry.setVolumeReader(pc.id,v.id,"D"));
}
let identity,globalSwitch;
if(smbMode){
 const pc2=registry.listAssets().find(a=>a.name==="PC02");
 const servers=["SRV-FICHIERS","DC01","DC02"].map(name=>must(registry.createAsset(pc.profileId,{name})).asset);
 const mfcs=["MFC01","MFC02"].map(name=>registry.listAssets().find(a=>a.name===name));
 const assets=[pc,pc2,...servers,...mfcs];
 const profile=must(registry.createProfile("Switch SMB")).profile;
 must(registry.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"P",start:1,count:globalMode?16:8}));
 must(registry.setProfileNetworkCapability(profile.id,"ethernet-switching",true));
 const sw=must(registry.createAsset(profile.id,{name:"SW-SMB"})).asset;
 if(globalMode)globalSwitch=sw;
 const ports=assets.map(a=>a.ports.find(p=>p.type==="ethernet-rj45"));
 assets.forEach((a,i)=>{
  must(registry.setAssetInterfaceIpv4(a.id,ports[i].id,{mode:"static",status:"connected",address:"192.168.10."+(20+i),prefix:24,gateway:null,dns:[]}));
  const wire=must(registry.createCable()).cable;must(registry.connectCableEnd(wire.id,0,ports[i].id));must(registry.connectCableEnd(wire.id,1,sw.ports[i].id));
 });
 let raw=JSON.stringify(identityTemplate);
 ["asset-pc01","asset-pc02","asset-files","asset-dc01","asset-dc02"].forEach((id,i)=>{raw=raw.replaceAll('"'+id+'"','"'+assets[i].id+'"');});
 const native=JSON.parse(raw);
 // Compte local du serveur explicitement autorisé dans le scénario de recette.
 native.state.shares.find(s=>s.id==="share-1").acl.push({principalId:"account-5",level:"write",inheritable:false});
 native.state.folders.find(f=>f.id==="folder-2").acl.push({principalId:"account-5",level:"write",inheritable:true});
 const groupId="group-"+(++native.state.nextIds.group);
 native.state.groups.push({id:groupId,kind:"machine-local",ownerId:servers[0].id,name:"Utilisateurs du Bureau à distance",ouId:null});
 native.state.groupMemberships.push({groupId,memberType:"account",memberId:"account-5"});
 const slash=String.fromCharCode(92),path=slash+slash+"SRV-FICHIERS"+slash+"Comptabilite";
 identity={scenario:native,machines:assets.map((a,i)=>({assetId:a.id,portId:ports[i].id,kind:i<2?"computer":i<5?"server":"mfc"})),servers:{"SRV-FICHIERS":servers[0].id},scanPaths:Object.fromEntries(mfcs.map(a=>[a.id,[path]]))};
}
let mail;
if(smtpMode){
 const mfcs=["MFC01","MFC02"].map(name=>registry.listAssets().find(a=>a.name===name));
 const pc2=registry.listAssets().find(a=>a.name==="PC02");
 const servers=["SRV-MAIL01","SRV-MAIL02"].map(name=>must(registry.createAsset(dp.id,{name})).asset);
 const profile=globalMode?null:must(registry.createProfile("Switch SMTP")).profile;
 if(!globalMode){must(registry.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"P",start:1,count:8}));must(registry.setProfileNetworkCapability(profile.id,"ethernet-switching",true));}
 const sw=globalMode?globalSwitch:must(registry.createAsset(profile.id,{name:"SW-SMTP"})).asset;
 const port=a=>a.ports.find(p=>p.type==="ethernet-rj45").id;
 const assets=[...mfcs,pc,pc2,...servers,dns];
 assets.forEach((a,i)=>{
  const address=globalMode? "192.168.10."+([25,26,20,21,30,31,53][i]):"192.168.30."+(20+i);
  must(registry.setAssetInterfaceIpv4(a.id,port(a),{mode:"static",status:"connected",address,prefix:24,gateway:null,dns:i<4?[globalMode?"192.168.10.53":"192.168.30.26"]:[]}));
  if(!globalMode||i>=4){const wire=must(registry.createCable()).cable;must(registry.connectCableEnd(wire.id,0,port(a)));must(registry.connectCableEnd(wire.id,1,sw.ports[globalMode?i+3:i].id));}
 });
 const domains=["atelier.test","bureau.test"],configs=domains.map((d,i)=>({email:"copieur"+(i+1)+"@"+d,host:"smtp."+d,port:"587",security:"starttls",username:"copieur"+(i+1)+"@"+d,password:"demo-smtp-"+(i+1)}));
 const recipients=domains.map(d=>"accueil@"+d);
 must(registry.setAssetDnsServerConfig(dns.id,{assetId:dns.id,enabled:true,zones:domains.map((domain,i)=>({domain,records:(a4Mode?["smtp","imap","pop"]:["smtp","imap"]).map(service=>({name:service+"."+domain,type:"A",value:globalMode?"192.168.10."+(30+i):"192.168.30."+(24+i)}))}))}));
 mail={servers:servers.map((a,i)=>({assetId:a.id,portId:port(a),hostNames:[configs[i].host],scenario:{accounts:[configs[i].email,recipients[i]].map(email=>({email,type:"imap",settings:{incomingHost:"imap."+domains[i],incomingPort:"993",incomingSecurity:"ssl",incomingUsername:email,incomingPassword:"demo-smtp-"+(i+1),outgoingHost:configs[i].host,outgoingPort:"587",outgoingSecurity:"starttls",outgoingUsername:email,outgoingPassword:"demo-smtp-"+(i+1)}})),messages:[]}})),sources:mfcs.map(a=>({assetId:a.id,portId:port(a)})),smtpConfig:Object.fromEntries(mfcs.map((a,i)=>[a.id,configs[i]])),receivers:[pc,pc2].map((a,i)=>({assetId:a.id,portId:port(a),serverId:servers[i].id,email:recipients[i]}))};
 if(a4Mode){mail.outlook=true;for(const [i,server] of mail.servers.entries()){const domain=domains[i],email="sav@"+domain,password="demo-pop-"+(i+1);server.scenario.accounts.push({email,type:"pop3",settings:{incomingHost:"pop."+domain,incomingPort:"995",incomingSecurity:"ssl",incomingUsername:email,incomingPassword:password,outgoingHost:configs[i].host,outgoingPort:"587",outgoingSecurity:"starttls",outgoingUsername:email,outgoingPassword:password}},{email:"bureau@"+domain,type:"m365",settings:{username:"bureau@"+domain,password:"demo-m365-"+(i+1)}});}}
}
let cloud;
if(globalMode){
 const port=a=>a.ports.find(p=>p.type==="ethernet-rj45").id;
 const target=must(registry.createAsset(dp.id,{name:"SRV-CLOUD"})).asset;
 must(registry.setAssetInterfaceIpv4(target.id,port(target),{mode:"static",status:"connected",address:"192.168.10.54",prefix:24,gateway:null,dns:[]}));
 const wire=must(registry.createCable()).cable;must(registry.connectCableEnd(wire.id,0,port(target)));must(registry.connectCableEnd(wire.id,1,globalSwitch.ports[10].id));
 must(registry.setAssetDnsServerConfig(dns.id,{assetId:dns.id,enabled:true,zones:[...["atelier.test","bureau.test"].map((domain,i)=>({domain,records:(a4Mode?["smtp","imap","pop"]:["smtp","imap"]).map(service=>({name:service+"."+domain,type:"A",value:"192.168.10."+(30+i)}))})),{domain:"cloud.test",records:[{name:"stockage.cloud.test",type:"A",value:"192.168.10.54"}]}]}));
 cloud={services:[{assetId:target.id,portId:port(target),service:{url:"https://stockage.cloud.test",enabled:true},accounts:["julie","pierre"].map(login=>({id:login,login:login+"@cloud.test",password:"demo-"+login,label:login==="julie"?"Julie":"Pierre",enabled:true,folders:[{id:"scan-"+login,path:"/Numerisations",files:[]}]}))}],sources:registry.listAssets().filter(a=>["PC01","PC02","MFC01","MFC02"].includes(a.name)).map(a=>({assetId:a.id,portId:port(a)}))};
}

const profiles=installHistoricalProfiles(registry,true);
for(const [type,prefix] of [["hdmi","HDMI"],["displayport","DP"],["vga","VGA"],["dvi","DVI"],["usb-c","USBC"]]){
 if(!registry.getProfile(profiles.screen.id).portGroups.some(g=>g.type===type))must(registry.addPortGroup(profiles.screen.id,{type,prefix,start:1,count:1,digits:1}));
}
for(const a of registry.listAssets().filter(a=>a.profileId===pc.profileId))
 must(registry.setAssetField(a.id,"type_ordinateur",a.name.startsWith("SRV-")||a.name.startsWith("DC")?"Serveur":"PC fixe"));
for(const [name,type] of [["PORTABLE01","PC portable"],["MOBILE01","Smartphone"],["TABLETTE01","Tablette"],["TOUT-EN-UN01","Tout-en-un"]]){
 const a=must(registry.createAsset(pc.profileId,{name})).asset;
 must(registry.setAssetField(a.id,"type_ordinateur",type));
 if(type==="Smartphone"||type==="Tablette"){const port=must(registry.addExtension(a.id,{type:"cellular",prefix:"SIM",start:1,count:1,digits:1})).ports[0];must(registry.setAssetCellular(a.id,port.id,{sim:"5G",active:true}));}
}
const extras={};
for(const [profile,name] of [[profiles.screen,"ECRAN01"],[profiles.camera,"CAM01"],[profiles.mono,"IMP-MONO01"],[profiles.color,"IMP-COULEUR01"],[profiles.dhcp,"SRV-DHCP"]])
 extras[name]=must(registry.createAsset(profile.id,{name})).asset;
const l2=must(registry.createProfile("Switch L2")).profile;
must(registry.addPortGroup(l2.id,{type:"ethernet-rj45",prefix:"GE",start:1,count:8}));
for(const c of ["ethernet-switching","vlan"])must(registry.setProfileNetworkCapability(l2.id,c,true));
const swL2=must(registry.createAsset(l2.id,{name:"SW-L2"})).asset;
const panel=must(registry.createPanel({name:"Panneau 01",placeId:office.id,start:1,count:12,prefix:"P"})).panel;
const outlet=must(registry.createWallOutlet({name:"Prise 01",placeId:office.id})).outlet;
const wire=(from,to)=>must(registry.connectNewCable(from,to,["rj45-male","rj45-male"]));
const eth=a=>a.ports.find(p=>p.type==="ethernet-rj45").id;
wire(router.ports[1].id,globalSwitch.ports[11].id);
wire(swL2.ports[0].id,globalSwitch.ports[12].id);
wire(physicalSwitch.ports[0].id,globalSwitch.ports[13].id);
wire(eth(physicalAp),globalSwitch.ports[14].id);
wire(panel.ports[0].front.id,globalSwitch.ports[15].id);
wire(panel.ports[0].back.id,outlet.ports[0].back.id);
wire(outlet.ports[0].front.id,eth(extras["CAM01"]));
for(const [index,name] of ["IMP-MONO01","IMP-COULEUR01","SRV-DHCP"].entries())wire(eth(extras[name]),swL2.ports[index+1].id);
for(const [index,name] of ["CAM01","IMP-MONO01","IMP-COULEUR01","SRV-DHCP"].entries()){
 const a=extras[name];must(registry.setAssetInterfaceIpv4(a.id,eth(a),{mode:"static",status:"connected",address:"192.168.10."+(60+index),prefix:24,gateway:"192.168.10.1",dns:["192.168.10.53"]}));
}
// Serveur DHCP autonome configuré, arrêté pour ne pas concurrencer le routeur.
const dhcp=extras["SRV-DHCP"];
must(registry.setAssetDhcpServerConfig(dhcp.id,{assetId:dhcp.id,enabled:false,pools:[{id:"atelier",start:"192.168.10.120",end:"192.168.10.139",prefix:24,gateway:"192.168.10.1",dns:["192.168.10.53"],leaseSeconds:600}]}));
must(registry.addAssetProcessor(pc.id,{quantite:1,marque:"Intel",modele:"Core i5"}));
must(registry.addAssetComponent(pc.id,"ram",{quantite:2,capaciteGo:8}));
return {format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"v27-convergence-generale-reference",scenarioVersion:"1.0.0",registry:registry.exportState(),identity,mail,cloud,storage:{spaces:[{id:"usb-1",name:"Clé USB",type:"usb",files:["rapport.pdf"]}]}};
}
export function initializeGeneralReference(assembly,scenario,commandId){
 const {identity,mail,cloud}=scenario;
 const enable=(targetId,portId,service)=>{const r=assembly.dispatch({commandVersion:1,id:commandId(),type:"network.setApplicationService",targetId,params:{portId,service,enabled:true}});if(r.status!=="applied")throw Error(r.message??r.code);};
 for(const m of identity.machines.filter(m=>m.kind==="server"))enable(m.assetId,m.portId,m.assetId===identity.servers["SRV-FICHIERS"]?"smb":"ad-ds");
 for(const server of mail.servers)for(const service of ["smtp","imap","pop3","m365"])enable(server.assetId,server.portId,service);
 for(const server of cloud.services)enable(server.assetId,server.portId,"https");
}

export function prepareGeneralPark(options){
 const {mode,raw,identityTemplate,commandId}=options;
 const saved=raw?.format==="r2d3-functional-state"?raw.assembly:raw;
 if(mode==="reference"||saved?.scenarioId==="v27-convergence-generale-reference"){
  const scenario=makeGeneralReference(identityTemplate);
  return preparePark(options,{scenario,initialize:a=>initializeGeneralReference(a,scenario,commandId)});
 }
 if(mode==="burger-king"){
  const fixture=burgerKingScenario();
  return preparePark(options,{scenario:fixture.scenario,sessions:fixture.sessions,initialize:a=>initializeBurgerKing(a,fixture,commandId)});
 }
 return preparePark(options);
}

const primaryActorId="user-4", secondaryActorId="user-5", ordinaryN2Id="user-6", administratorId="user-7";
const actorIds=[primaryActorId,secondaryActorId,ordinaryN2Id,administratorId];
export function demoContext({native,initialAssembly,raw,d3}){
 const assets=native.query({type:"asset.list"}).assets;
 const pc=assets.find(a=>a.name==="PC01"),mobile=assets.find(a=>a.name==="MOBILE01");
 return {
  administratorId,actorIds:()=>actorIds,canOperate:id=>[primaryActorId,administratorId].includes(id),
  // Les droits sont propres au scénario et non déduits de la compétence Users.
  can:(action,target,context)=> (context.actorId===administratorId && !(action==="users.setActive"&&target===administratorId)) ||
   (context.actorId===primaryActorId && !["users.addUser","users.updateUser","users.setActive","services.configure"].includes(action)) ||
   (context.actorId===ordinaryN2Id && [
    "d3.create","d3.assign","d3.qualify","d3.start","d3.wait","d3.resume","d3.escalate","d3.return",
    "d3.note.add","d3.note.edit","d3.resolve","d3.impossible","d3.reject","d3.close"
   ].includes(action)) ||
   (context.actorId===secondaryActorId && ["d3.note.add","d3.note.edit","d3.wait","d3.resume","d3.return","d3.escalate"].includes(action)),
  initialUsers:{
   format:"r2d3-users",version:1,nextId:8,
   services:[{id:"service-1",name:"Support"}],
   users:[
    {id:"user-2",firstName:"Julie",lastName:"Bernard",email:"julie@example.test",active:true,serviceIds:["service-1"],assetIds:pc?[pc.id]:[],accountRefs:initialAssembly.modules.identity?.accounts.some(a=>a.id==="account-2"&&a.ownerId==="domain-1"&&a.login==="julie")?[{engine:"identity-access",context:"domain-1",id:"account-2"}]:[]},
    {id:"user-3",firstName:"Julie",lastName:"Bernard",email:"julie.accueil@example.test",active:true,serviceIds:[],assetIds:mobile?[mobile.id]:[],accountRefs:[]},
    {id:primaryActorId,firstName:"Camille",lastName:"Martin",active:true,supportLevel:1,serviceIds:["service-1"],assetIds:[],accountRefs:[]},
    {id:secondaryActorId,firstName:"Noa",lastName:"Leroy",active:true,supportLevel:2,serviceIds:["service-1"],assetIds:[],accountRefs:[]},
    {id:ordinaryN2Id,firstName:"Lina",lastName:"Petit",active:true,supportLevel:2,serviceIds:["service-1"],assetIds:[],accountRefs:[]},
    {id:administratorId,firstName:"Alex",lastName:"Durand",active:true,supportLevel:0,serviceIds:[],assetIds:[],accountRefs:[]}
   ]
  },
  d3:{...d3,initialTickets:pc&&!raw?[
   {payload:{title:"Accès au poste PC01",description:"La personne signale une difficulté d’accès au poste.",requester:"user-2",asset:pc.id,assignee:primaryActorId},context:{actorId:primaryActorId,provenance:"system"}}
  ]:[]}
 };
}
