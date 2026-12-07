import {internationalScenario,referenceScenario} from "./archir-international-fixture.js?v=1.0.10";
import {professionalParks, professionalScenario} from "./archir-professional-fixture.js?v=1.0.8";
import {byAssetName} from "../src/asset-name-order.js";
import {configureSiteVpn} from "../src/router-vpn-site-v01.js?v=1.4.14";
import {configureRemoteVpn} from "../src/router-vpn-remote-v1.js?v=1.4.14";
import {addRouterPatRule} from "../src/router-pat-v1.js?v=1.4.14";
import {addBoxPatRule} from "../src/box-pat-v1.js?v=1.4.14";
import {prepareArchirFixture} from "./archir-fixture.js?v=1.4.14&archir=1.0.6";
import * as identityModule from "../vendor/identity-access-v1/identity-access-core.js?v=1.4.14";
import {mountIdentityLogin} from "../vendor/identity-access-v1/identity-login-ui-v1.js?v=1.4.14";
import {mountAssemblyStorage} from "../src/assembly-storage-ui-v1.js?v=1.4.14";
import {createAssetRegistry,installDesktopProfile,installScreenProfile,installMonochromePrinterProfile,installColorMfcProfile} from "../src/asset-profiles.js?v=1.4.14&ports=13";
import {createAssembly} from "../src/assembly-v1.js?v=1.4.14&ports=13&archir=1.0.10";
import {mountAssemblyCabling} from "../src/assembly-cabling-ui-v1.js?v=1.4.14&ports=13";
import {mountArchirCore} from "../src/archir-ui-v1.js";
import {mountParkView} from "../src/assembly-park-ui-v1.js?v=1.4.14";
import {mountAssemblyNetwork} from "../src/assembly-network-ui-v1.js?v=1.4.14&archir=1.0.10";
import {mountAssemblyAdmin} from "../src/assembly-network-admin-ui-v1.js?v=1.4.14&archir=1.0.10";
import {createWifiAccessPoint} from "../src/wifi-ap-v1.js?v=1.4.14";
import {mountAssemblyServices} from "../src/assembly-services-ui-v1.js?v=1.4.14";
import {createRouter,configureRouterPort} from "../src/router-interfaces-v1.js?v=1.4.14";
import {configureRouterDhcp} from "../src/router-dhcp-service-v1.js?v=1.4.14";
import {mountAssemblyCloudView} from "../src/assembly-cloud-view-v1.js?v=1.4.14";
import {mountAssemblyMailInbox} from "../src/assembly-mail-inbox-ui-v1.js?v=1.4.14";
import {mountAssemblyIpScanner} from "../src/assembly-ip-scanner-ui-v1.js";
import {mountAssemblyDesktop} from "../src/assembly-desktop-ui-v1.js?v=1.4.14";
import {mountAssemblyOutlook} from "../src/assembly-outlook-ui-v1.js?v=1.4.14";
import {mountAssemblyIdentityAdmin} from "../src/assembly-identity-admin-ui-v1.js?v=1.4.14";
const registry=createAssetRegistry(undefined,{explicitInternet:true,seedInternet:true});const desktop=installDesktopProfile(registry);installScreenProfile(registry);
const ethernet=registry.addPortGroup(desktop.profile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1,digits:1});
if(!ethernet.success)throw Error(ethernet.message);
const wifi=registry.addPortGroup(desktop.profile.id,{type:"wifi",prefix:"WIFI",start:1,count:1,digits:1});if(!wifi.success)throw Error(wifi.message);
const a4Mode=new URLSearchParams(location.search).get("a4")==="1";
const globalMode=a4Mode||new URLSearchParams(location.search).get("global")==="1";
const smbMode=globalMode||new URLSearchParams(location.search).get("smb")==="1";
const smtpMode=globalMode||!smbMode&&new URLSearchParams(location.search).get("smtp")==="1";
const usbMode=smtpMode||smbMode||new URLSearchParams(location.search).get("usb")==="1";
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
const internetFixture=new URLSearchParams(location.search).get("internet")==="1";
const park=new URLSearchParams(location.search).get("parc")||"A";
const webHosts=[];
const box=internetFixture||new URLSearchParams(location.search).get("box")==="1"?must(registry.createBoxComposite("BOX01")).asset:null;
if(internetFixture){
 const port=a=>a.ports[0].id;
 const wire=(x,y,type="ethernet-rj45")=>must(registry.connectNewCable(x,y,Array(2).fill(type==="ethernet-fibre"?"lc-plug":"rj45-male")));
 const attach=(a,p=port(a),type="ethernet-rj45")=>wire(p,must(registry.addInternetPort(type)).port.id,type);
 if(park!=="B")attach(box,box.boxConfig.ports.wanPortId);
 const ip=(a,address,prefix,gateway,p=port(a))=>must(registry.setAssetInterfaceIpv4(a.id,p,address?{mode:"static",status:"connected",address,prefix,gateway,dns:["80.10.246.2","80.10.246.129"]}:{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
 const host=(name,type="ethernet-rj45")=>{const p=must(registry.createProfile("Recette "+name)).profile;must(registry.addPortGroup(p.id,{type,prefix:type==="cellular"?"SIM":type==="ethernet-fibre"?"LC":"LAN",start:1,count:1}));return must(registry.createAsset(p.id,{name})).asset;};
 const rtr=(name,type="ethernet-rj45")=>{const p=must(registry.createProfile("Routeur "+name)).profile;must(registry.addPortGroup(p.id,{type,prefix:"WAN",start:1,count:1}));must(registry.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));must(registry.setProfileNetworkCapability(p.id,"ipv4-router",true));return must(registry.createAsset(p.id,{name})).asset;};
 const ri=(a,index,role,address,prefix,gateway)=>must(configureRouterPort(registry,a.id,a.ports[index].id,{role,mode:address?"static":"dhcp",address,prefix,gateway}));
 const web=(a)=>webHosts.push({assetId:a.id,portId:port(a)});
 if(park==="A"){
  ri(router,0,"wan");attach(router);
  wire(port(pc),box.boxConfig.ports.lanPortIds[0]);ip(pc);
  const local=host("PC-ROUTEUR");wire(port(local),router.ports[1].id);ip(local,"192.168.10.10",24,"192.168.10.1");
  const copper=host("PC-CUIVRE"),fiber=host("SRV-FIBRE","ethernet-fibre");
  attach(copper);ip(copper);attach(fiber,port(fiber),"ethernet-fibre");ip(fiber,"94.81.10.20",24,"94.81.10.1");web(fiber);
  const bridge=must(registry.createBoxComposite("BOX-BRIDGE")).asset;must(registry.setBoxMode(bridge.id,"bridge"));attach(bridge,bridge.boxConfig.ports.wanPortId);
  const client=host("PC-BRIDGE");wire(port(client),bridge.boxConfig.ports.lanPortIds[0]);ip(client);
  host("SMARTPHONE","cellular");
 }else if(park==="B"){
  ri(router,0,"wan","93.15.10.44",24,"93.15.10.1");attach(router);
  const b=rtr("RTR-B","ethernet-fibre");ri(b,0,"wan","94.81.10.20",24,"94.81.10.1");attach(b,port(b),"ethernet-fibre");ri(b,1,"lan","192.168.20.1",24);
  ip(pc,"192.168.10.10",24,"192.168.10.1");wire(port(pc),router.ports[1].id);
  const srv=host("SRV-WEB");ip(srv,"192.168.20.10",24,"192.168.20.1");wire(port(srv),b.ports[1].id);web(srv);
  const ext=host("PC-EXTERNE");attach(ext);ip(ext,"85.20.30.100",24,"85.20.30.1");
  must(addRouterPatRule(registry,b.id,{wanPortId:port(b),protocol:"tcp",externalPort:6500,internalAddress:"192.168.20.10",internalPort:80}));
  for(const [a,peer,remote] of [[router,"94.81.10.20","192.168.20.0"],[b,"93.15.10.44","192.168.10.0"]])must(configureSiteVpn(registry,a.id,{wanPortId:port(a),lanPortId:a.ports[1].id,peerAddress:peer,remoteNetwork:remote,remotePrefix:24,sharedKey:"exercice",enabled:true}));
 }else if(park==="C"){
  const pub=rtr("VPN-PUBLIC");ri(pub,0,"wan","94.81.10.20",24,"94.81.10.1");attach(pub);ri(pub,1,"lan","192.168.40.1",24);
  const srv=host("SRV-VPN-PUBLIC");ip(srv,"192.168.40.10",24,"192.168.40.1");wire(port(srv),pub.ports[1].id);
  const vpn=rtr("VPN-INTERNE");ri(vpn,0,"wan","192.168.1.80",24,"192.168.1.1");ri(vpn,1,"lan","192.168.50.1",24);wire(port(vpn),box.boxConfig.ports.lanPortIds[0]);
  const internal=host("SRV-VPN-INTERNE");ip(internal,"192.168.50.10",24,"192.168.50.1");wire(port(internal),vpn.ports[1].id);
  for(const [a,network,p] of [[pub,"10.52.0.0",33188],[vpn,"10.66.0.0",37114]])must(configureRemoteVpn(registry,a.id,{wanPortId:port(a),lanPortId:a.ports[1].id,vpnNetwork:network,vpnPrefix:24,transport:{protocol:"udp",port:p},accounts:[{username:"user",password:"fictif",enabled:true}],enabled:true}));
  must(addBoxPatRule(registry,box.id,{protocol:"udp",externalPort:37115,internalAddress:"192.168.1.80",internalPort:37114}));
  const mobile=host("SMARTPHONE","cellular");
  if(new URLSearchParams(location.search).get("enrichi")==="1"){
   for(const [a,b] of [
    [port(dns),box.boxConfig.ports.lanPortIds[1]],
    [port(physicalSwitch),box.boxConfig.ports.lanPortIds[2]],
    [physicalSwitch.ports[1].id,port(pc)],
    [physicalSwitch.ports[2].id,port(physicalAp)],
    [physicalSwitch.ports[3].id,router.ports[1].id],
   ])wire(a,b);
   ri(router,0,"wan");attach(router);
   must(registry.setAssetCellular(mobile.id,port(mobile),{sim:"5G",active:true}));
  }
 }
 document.querySelector("h1").textContent="Recette Internet V1 • Parc "+park;
}
const physicalParams=new URLSearchParams(location.search);
const physicalFixture=physicalParams.get("multicable")==="1"&&!a4Mode&&!globalMode&&!smbMode&&!smtpMode&&!usbMode;
if(physicalFixture)prepareArchirFixture(registry,{pc,router,switchAsset:physicalSwitch,ap:physicalAp,office,dense:physicalParams.get("dense")==="1"});
if(!globalMode&&new URLSearchParams(location.search).get("print")==="1"){
 const pc2=must(registry.createAsset(pc.profileId,{name:"PC02"})).asset;
 const imp=must(registry.createAsset(installMonochromePrinterProfile(registry).profile.id,{name:"IMP01"})).asset;
 const mfc=must(registry.createAsset(installColorMfcProfile(registry).profile.id,{name:"MFC01"})).asset;
 const simple=must(registry.createProfile("Switch simple")).profile;
 must(registry.addPortGroup(simple.id,{type:"ethernet-rj45",prefix:"P",start:1,count:4}));
 must(registry.setProfileNetworkCapability(simple.id,"ethernet-switching",true));
 const sw=must(registry.createAsset(simple.id,{name:"SW-PRINT"})).asset;
 [pc,pc2,imp,mfc].forEach((a,i)=>{
  const port=a.ports.find(p=>p.type==="ethernet-rj45");
  must(registry.setAssetInterfaceIpv4(a.id,port.id,{mode:"static",status:"connected",address:"192.168.10."+(10+i),prefix:24,gateway:null,dns:[]}));
  const wire=must(registry.createCable()).cable;must(registry.connectCableEnd(wire.id,0,port.id));must(registry.connectCableEnd(wire.id,1,sw.ports[i].id));
 });
}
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
 const response=await fetch("../vendor/identity-access-v1/cybernet.json?v=1.4.14");if(!response.ok)throw Error("Scénario Identity indisponible");
 let raw=JSON.stringify(await response.json());
 ["asset-pc01","asset-pc02","asset-files","asset-dc01","asset-dc02"].forEach((id,i)=>{raw=raw.replaceAll('"'+id+'"','"'+assets[i].id+'"');});
 const native=JSON.parse(raw);
 // Compte local du serveur explicitement autorisé dans le scénario de recette.
 native.state.shares.find(s=>s.id==="share-1").acl.push({principalId:"account-5",level:"write",inheritable:false});
 native.state.folders.find(f=>f.id==="folder-2").acl.push({principalId:"account-5",level:"write",inheritable:true});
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
const resolveSmbCredential=({login,password})=>{
 const slash=String.fromCharCode(92);
 if(login==="CYBERNET"+slash+"julie"&&password==="demo-julie")return {accountId:"account-2",credentialRevision:0};
 if(login==="SRV-FICHIERS"+slash+"Administrateur"&&password==="demo-local")return {accountId:"account-5",credentialRevision:0};
 return null;
};
const professionalKey=new URLSearchParams(location.search).get("archir");
const reference=professionalKey==="v26"?referenceScenario():null;
const professional=reference?.scenario??(professionalKey==="international"?internationalScenario():professionalScenario(professionalKey));
if(professional)document.querySelector("h1").textContent=reference?"Parc de recette ArchirCore 1.0.10":professionalParks[professionalKey]?.label??"Entreprise internationale";
const scenario=professional??{format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:a4Mode?"a4-postes":globalMode?"a3-global":smtpMode?"a3-smtp":smbMode?"a3-smb":usbMode?"a3-usb":physicalFixture?(physicalParams.get("dense")==="1"?"archir-dense":"archir-multicable"):"a1-park",scenarioVersion:"1.0.0",registry:registry.exportState(),...(identity?{identity}:{}),...(mail?{mail}:{}),...(cloud?{cloud}:{}),...(usbMode?{storage:{spaces:[{id:"usb-1",name:"Clé USB",type:"usb",files:["rapport.pdf"]}]}}:{})};
let assembly=createAssembly({scenario,identityModule,resolveSmbCredential}),views=[],seq=0;
const commandId=()=> "park-"+(++seq);
for(const session of reference?.sessions??[]){
 const result=assembly.dispatch({commandVersion:1,id:commandId(),type:"network.vpn.remote.connect",...session});
 if(result.status!=="applied")throw Error(result.message);
}
for(const target of webHosts){const r=assembly.dispatch({commandVersion:1,id:commandId(),type:"network.setApplicationService",targetId:target.assetId,params:{portId:target.portId,service:"http",enabled:true}});if(r.status!=="applied")throw Error(JSON.stringify(r));}
if(smbMode)for(const m of identity.machines.filter(m=>m.kind==="server")){const service=m.assetId===identity.servers["SRV-FICHIERS"]?"smb":"ad-ds";const r=assembly.dispatch({commandVersion:1,id:commandId(),type:"network.setApplicationService",targetId:m.assetId,params:{portId:m.portId,service,enabled:true}});if(r.status!=="applied")throw Error(r.message);}
if(mail)for(const server of mail.servers)for(const service of (a4Mode?["smtp","imap","pop3","m365"]:["smtp"])){const r=assembly.dispatch({commandVersion:1,id:commandId(),type:"network.setApplicationService",targetId:server.assetId,params:{portId:server.portId,service,enabled:true}});if(r.status!=="applied")throw Error(r.message);}
if(cloud)for(const server of cloud.services){const r=assembly.dispatch({commandVersion:1,id:commandId(),type:"network.setApplicationService",targetId:server.assetId,params:{portId:server.portId,service:"https",enabled:true}});if(r.status!=="applied")throw Error(r.message);}
function mountInternetDiagnostic(){
 let root=document.getElementById("internet-diagnostic");
 if(!root){root=document.createElement("article");root.id="internet-diagnostic";root.style.gridColumn="1/-1";document.querySelector("main").prepend(root);}
 root.replaceChildren();
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const label=(title,node)=>{const l=el("label",title+" ");l.append(node);return l;};
 const sel=()=>el("select"),input=(value)=>{const n=el("input");n.value=value;return n;};
 const button=(title,fn)=>{const b=el("button",title);b.type="button";b.onclick=fn;return b;};
 const src=sel(),dst=sel(),address=input("80.10.246.50"),servicePort=input("80"),out=el("pre");
 out.style.whiteSpace="pre-wrap";out.style.overflowWrap="anywhere";out.setAttribute("role","status");
 const fill=()=>{for(const n of [src,dst]){
  const old=n.value;n.replaceChildren(new Option("Choisir une interface",""));
  for(const a of [...assembly.query({type:"asset.list"}).assets].sort(byAssetName))for(const p of a.ports.filter(p=>["ethernet-rj45","ethernet-fibre","cellular","wifi"].includes(p.type)))n.add(new Option(a.name+" / "+p.name,JSON.stringify([a.id,p.id])));
  n.value=old;
 }};
 const endpoint=(n)=>n.value?JSON.parse(n.value):null;
 const show=r=>{out.textContent=(r.success===true?"SUCCÈS":r.success===false?"ÉCHEC":"Résultat")+" — "+(r.reason??r.message??r.status??"")+"\\n"+JSON.stringify(r,null,2);};
 const source=()=>{const p=endpoint(src);if(!p){out.textContent="Sélectionner la source.";return null;}return {sourceId:p[0],sourcePortId:p[1]};};
 const row=el("div");row.className="park-fields";
 row.append(label("Source",src),label("Destination dans le parc",dst),button("Ping entre interfaces",()=>{const q=source(),t=endpoint(dst);if(q&&t)show(assembly.query({type:"network.ping",...q,targetId:t[0],targetPortId:t[1]}));else if(q)out.textContent="Sélectionner la destination.";}),
 label("IPv4 Internet",address),label("Port TCP",servicePort),button("Tester HTTP",()=>{const q=source();if(q)show(assembly.query({type:"network.internet",...q,targetAddress:address.value.trim(),service:"http",port:Number(servicePort.value),protocol:"tcp"}));}),
 button("Activer HTTP sur destination",()=>{const t=endpoint(dst);if(t)show(assembly.dispatch({commandVersion:1,id:commandId(),type:"network.setApplicationService",targetId:t[0],params:{portId:t[1],service:"http",enabled:true}}));}),
 button("Arrêter HTTP sur destination",()=>{const t=endpoint(dst);if(t)show(assembly.dispatch({commandVersion:1,id:commandId(),type:"network.setApplicationService",targetId:t[0],params:{portId:t[1],service:"http",enabled:false}}));}));
 root.append(el("h2","Diagnostic Internet • banc de recette"),row,out);fill();
 const unsubscribe=assembly.subscribe(fill);
 return {destroy(){unsubscribe();root.replaceChildren();}};
}
function mount(){
 for(const v of views)v.destroy();
 const targets=new Map();
 const register=(key,view)=>{targets.set(key,view);views.push(view);};
 const open=(key,id)=>{if(targets.get(key)?.selectAsset?.(id))document.getElementById(key).scrollIntoView({block:"start"});};
 const actions=[{label:"Câblage de l’équipement",available:a=>a.ports.length>0,open:id=>open("cabling",id)},{label:"Interfaces réseau",available:a=>a.ports.some(p=>["ethernet-rj45","ethernet-fibre","wifi"].includes(p.type)),open:id=>open("network",id)},{label:"Administrer",available:a=>!!(a.boxConfig||a.routerConfig||a.wifiConfig||a.vlanConfig||a.printerConsumables),open:id=>open("admin",id)}];
 if(a4Mode)actions.push({label:"Ouvrir le bureau",available:a=>identity.machines.some(m=>m.assetId===a.id&&m.kind==="computer"),open:id=>Array.from(document.querySelectorAll("[data-desktop-asset]")).find(p=>p.dataset.desktopAsset===id)?.scrollIntoView({block:"start"})});
 views=[["inventory","inventory"],["places","places"]].map(([id,mode])=>mountParkView({root:document.getElementById(id),assembly,mode,commandId,allowProfileEditing:mode==="inventory",assetActions:actions}));
 views.push(mountArchirCore({root:document.getElementById("archir"),assembly,onOpenCable:id=>targets.get("cabling")?.selectCable(id),onOpenAsset:id=>{if(views[0].selectAsset(id))document.getElementById("inventory").scrollIntoView({block:"start"});}}));
 register("admin",mountAssemblyAdmin({root:document.getElementById("admin"),assembly,commandId,mountIdentityLogin}));
 register("network",mountAssemblyNetwork({root:document.getElementById("network"),assembly,commandId}));
 register("services",mountAssemblyServices({root:document.getElementById("services"),assembly,commandId}));
 const storageRoot=document.getElementById("storage");storageRoot.hidden=!usbMode;
 if(usbMode)register("storage",mountAssemblyStorage({root:storageRoot,assembly,commandId}));
 const mailRoot=document.getElementById("mail-inbox");mailRoot.hidden=!smtpMode;
 if(smtpMode)views.push(mountAssemblyMailInbox({root:mailRoot,assembly,commandId}));
 const cloudRoot=document.getElementById("cloud-view");cloudRoot.hidden=!globalMode;
 if(globalMode)views.push(mountAssemblyCloudView({root:cloudRoot,assembly,commandId,mountIdentityLogin}));
 const desktopRoot=document.getElementById("desktops");desktopRoot.hidden=!a4Mode;
 if(a4Mode){
  desktopRoot.replaceChildren();const title=document.createElement("h2");title.textContent="Prise en main à distance";desktopRoot.append(title);const hint=document.createElement("p");hint.textContent="Deux postes distincts peuvent être consultés et utilisés simultanément. Chaque bureau conserve sa propre session Windows.";desktopRoot.append(hint);
  const grid=document.createElement("div");grid.className="desktop-grid";desktopRoot.append(grid);
  for(const a of identity.machines.filter(m=>m.kind==="computer")){const panel=document.createElement("div");panel.dataset.desktopAsset=a.assetId;grid.append(panel);views.push(mountAssemblyDesktop({root:panel,assembly,assetId:a.assetId,commandId,identityEnabled:true,remote:true,applications:[{id:"ip-scanner",label:"Scanner IP",icon:"network",mount:mountAssemblyIpScanner},{id:"identity-admin",label:"Administration des identités",icon:"settings",mount:mountAssemblyIdentityAdmin},{id:"outlook",label:"Outlook",icon:"outlook",mount:mountAssemblyOutlook}]}));}
 }
 register("cabling",mountAssemblyCabling({root:document.getElementById("cabling"),assembly,commandId}));
 if(internetFixture)views.push(mountInternetDiagnostic());
}
mount();
const status=document.getElementById("save-status"),file=document.getElementById("restore-file");
function message(text,success){status.textContent=text;status.dataset.success=String(success);}
document.getElementById("save").onclick=()=>{
 const state=assembly.exportState(),blob=new Blob([JSON.stringify(state,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob);
 const a=document.createElement("a");a.href=url;a.download="parc-a2.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 message("Export JSON préparé.",true);
};
file.onchange=async()=>{
 const selected=file.files[0];file.value="";if(!selected)return;
 const previous=assembly;
 try{
  const candidate=createAssembly({scenario,identityModule,resolveSmbCredential,savedState:JSON.parse(await selected.text())});
  if(assembly!==previous)throw Error("Le parc a changé pendant la lecture.");
  if(!window.confirm("Remplacer le parc courant par cette sauvegarde ?")){message("Restauration annulée.",false);return;}
  // Reprendre le compteur sans réutiliser les identifiants présents dans la sauvegarde.
  seq=Math.max(seq,...candidate.exportState().appliedCommandIds.filter(id=>/^park-[0-9]+$/.test(id)).map(id=>Number(id.slice(5))).filter(Number.isSafeInteger));
  assembly=candidate;mount();message("Restauration réussie.",true);
 }catch(e){message("Restauration refusée : "+e.message,false);}
};
