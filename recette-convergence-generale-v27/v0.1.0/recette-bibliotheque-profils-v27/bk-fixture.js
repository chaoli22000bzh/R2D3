/* R2-10 : parc de recette après migration. Sources : relevé historique, arbitrages enseignant 13/12/2026.
 * Tous les états et baux passent par les API natives, aucune donnée réseau forgée.
 */
import {createAssetRegistry,installMonochromePrinterProfile,installColorPrinterProfile,installColorMfcProfile} from "../src/asset-profiles.js";
import {createRouter,configureRouterPort} from "../src/router-interfaces-v1.js";
import {configureRouterDhcp} from "../src/router-dhcp-service-v1.js";
import {configureSwitchManagementStatic} from "../src/switch-management-ip-v01.js";
import {upsertSiteVpn} from "../src/router-vpn-site-v01.js";
import {configureRemoteVpn} from "../src/router-vpn-remote-v1.js";
import {setInterfaceIpHelper} from "../src/ip-helper-v1.js";
import {buildInitialRegistry,sites} from "./bk-original.js";
import {bkStorage} from "./park-restore.js";
const ok=r=>{if(!r?.success)throw Error(r?.message??JSON.stringify(r));return r};
export const bkSites=sites.map((site,i)=>({...site,n:[10,20,30][i],wan:"94.81."+(20+i)+".5",wanGateway:"94.81."+(20+i)+".1"}));
export function burgerKingScenario(initial=buildInitialRegistry()){
 // Déclaration du service DNS pour le seul serveur historique du siège dans la copie
 // du scénario, validée par le registre avant toute configuration native.
 const copy=JSON.parse(JSON.stringify(initial));
 const dnsAsset=copy.assets.find(a=>a.name==="BK-SRV-Republique");
 dnsAsset.networkCapabilities=[...new Set([...dnsAsset.networkCapabilities,"dns-server"])];
 dnsAsset.dnsServerConfig={assetId:dnsAsset.id,enabled:false,zones:[]};
 const r=createAssetRegistry(copy),routers=[],clients=[],servers=[],switches=[],printers=[];
 const printProfiles=[installMonochromePrinterProfile,installColorPrinterProfile,installColorMfcProfile].map(install=>ok(install(r)).profile);
 const identify=(a,manufacturer,model,serialNumber)=>ok(r.updateAsset(a.id,{manufacturer,model,serialNumber:"BK-FICT-"+serialNumber}));
 const find=name=>{const a=r.listAssets().find(a=>a.name===name);if(!a)throw Error("Absent : "+name);return a};
 const port=(a,name)=>{const p=a.ports.find(p=>p.name===name);if(!p)throw Error(a.name+" : "+name+" absent");return p.id};
 const wire=(a,b)=>ok(r.connectNewCable(a,b,["rj45-male","rj45-male"]));
 const move=(a,id)=>ok(r.moveAssetToPlace(a.id,id));
 const p=ok(r.createProfile("Switch L2 administrable")).profile;
 ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:24,digits:2}));
 for(const cap of ["ethernet-switching","vlan"])ok(r.setProfileNetworkCapability(p.id,cap,true));
 const computer=r.listProfiles().find(p=>p.name==="Ordinateur");
 const makePC=(name,type,placeId)=>{const a=ok(r.createAsset(computer.id,{name,status:"En service"})).asset;ok(r.setAssetField(a.id,"type_ordinateur",type));if(placeId)move(a,placeId);return a};
 const ip=(a,address,prefix,gateway)=>ok(r.setAssetInterfaceIpv4(a.id,a.ports[0].id,{mode:"static",status:"connected",address,prefix,gateway,dns:[]}));
 const replacePort=(oldId,newId)=>{const matches=r.listCables().filter(c=>!c.internalBoxId&&c.ends.some(e=>e?.portId===oldId));for(const c of matches){const end=c.ends.findIndex(e=>e?.portId===oldId);ok(r.disconnectCableEnd(c.id,end));ok(r.connectCableEnd(c.id,end,newId));}};
 for(const [i,site] of bkSites.entries()){
  const old=find("BK-SW-"+site.suffix),srv=find("BK-SRV-"+site.suffix),box=find("orange-Livebox-"+site.suffix);
  const sw=ok(r.createAsset(p.id,{name:"Nouveau SW "+site.suffix,model:"Switch administrable 24 ports",status:"En service"})).asset;
  const rt=ok(createRouter(r,{name:"BK-RTR-"+site.suffix})).asset;
  for(const a of [sw,rt])move(a,old.placeId);
  ok(configureRouterPort(r,rt.id,rt.ports[0].id,{role:"wan",mode:"static",address:site.wan,prefix:29,gateway:site.wanGateway}));
  ok(configureRouterPort(r,rt.id,rt.ports[1].id,{role:"lan",mode:"static",address:"192.168."+site.n+".1",prefix:24}));
  ok(configureSwitchManagementStatic(r,sw.id,"192.168."+site.n+".2",24,"192.168."+site.n+".1",[]));
  ip(srv,"192.168."+site.n+".10",24,"192.168."+site.n+".1");
  // Preserve all three original external cable IDs and the two switch port numbers.
  replacePort(port(old,site.serverPort),port(sw,site.serverPort));
  replacePort(port(old,site.boxPort),port(sw,site.boxPort));
  replacePort(port(box,"LAN1"),rt.ports[1].id);
  replacePort(port(box,"WAN1"),rt.ports[0].id);
  ok(r.removeAsset(old.id));ok(r.removeAsset(box.id));ok(r.updateAsset(sw.id,{name:"BK-SW-"+site.suffix}));
  const pc=makePC("BK-PC-"+site.suffix,"PC fixe",srv.placeId);
  wire(pc.ports[0].id,port(sw,"LAN01"));
  ok(r.setAssetInterfaceIpv4(pc.id,pc.ports[0].id,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
  const printer=ok(r.createAsset(printProfiles[i].id,{name:(i===2?"BK-MFC-":"BK-IMP-")+site.suffix,status:"En service"})).asset;
  move(printer,srv.placeId);wire(printer.ports[0].id,port(sw,"LAN02"));
  if(i===2)ok(r.addExtension(printer.id,{type:"usb-a",prefix:"USB",start:1,count:1}));
  ip(printer,"192.168."+site.n+".20",24,"192.168."+site.n+".1");
  identify(rt,"Teltonika","RUTX08","RTR-"+site.n);
  identify(sw,"TP-Link","TL-SG1024DE","SW-"+site.n);
  identify(srv,"Dell","PowerEdge T150","SRV-"+site.n);
  identify(pc,"Dell","OptiPlex 7010","PC-"+site.n);
  identify(printer,"Brother",["HL-L2370DN","HL-L8260CDW","MFC-L8690CDW"][i],"IMP-"+site.n);
  routers.push(rt);switches.push(sw);servers.push(srv);clients.push(pc);printers.push(printer);
 }
 const net=i=>({network:"192.168."+bkSites[i].n+".0",prefix:24});
 const nomadNet={network:"192.168.50.0",prefix:24};
 const networks=i=>i===2?[net(i),nomadNet]:[net(i)];
 for(let i=0;i<3;i++)for(let j=0;j<3;j++)if(i!==j){
  const a=routers[i];ok(upsertSiteVpn(r,a.id,{wanPortId:a.ports[0].id,lanPortIds:[a.ports[1].id],peerAddress:bkSites[j].wan,localNetworks:networks(i),remoteNetworks:networks(j),sharedKey:"BK-recette-"+Math.min(i,j)+Math.max(i,j),enabled:true}));
 }
 const central=routers[2];
 ok(configureRouterDhcp(r,central.id,{enabled:true,pools:bkSites.map((s,i)=>({id:"bk-"+s.n,...(i===2?{portId:central.ports[1].id}:{scope:"remote"}),start:"192.168."+s.n+".100",end:"192.168."+s.n+".199",prefix:24,gateway:"192.168."+s.n+".1",dns:["192.168.30.10"],leaseSeconds:86400}))}));
 for(const rt of routers.slice(0,2))ok(setInterfaceIpHelper(r,rt.id,rt.ports[1].id,"192.168.30.1",true));
 ok(configureRemoteVpn(r,central.id,{wanPortId:central.ports[0].id,lanPortId:central.ports[1].id,vpnNetwork:nomadNet.network,vpnPrefix:24,transport:{protocol:"udp",port:1194},username:"dirigeant",password:"BK-recette",dnsServers:["192.168.30.10"],enabled:true}));
 const externalPlace=ok(r.createPlace({name:"Internet - hors restaurants"})).place.id;
 const external=(name,type,subnet)=>{const a=makePC(name,type,externalPlace);wire(a.ports[0].id,ok(r.addInternetPort("ethernet-rj45")).port.id);ip(a,"94.81."+subnet+".5",29,"94.81."+subnet+".1");return a};
 const nomad=external("BK-PC-Dirigeant","PC portable",23),web=external("SRV-WEB-PUBLIC","Serveur",24),mail=external("SRV-MESSAGERIE-PUBLIC","Serveur",25);
 identify(nomad,"Dell","Latitude 5440","NOMADE");identify(web,"Dell","PowerEdge R350","WEB");identify(mail,"Dell","PowerEdge R350","MAIL");
 ok(r.setAssetDnsServerConfig(dnsAsset.id,{assetId:dnsAsset.id,enabled:true,zones:[{domain:"bk.test",records:[
  ...bkSites.map(site=>({name:"srv-"+site.suffix.toLowerCase()+".bk.test",type:"A",value:"192.168."+site.n+".10"})),
  {name:"www.bk.test",type:"A",value:"94.81.24.5"},{name:"mail.bk.test",type:"A",value:"94.81.25.5"}]}]}));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"v27-network-library",scenarioVersion:"1.0.0",registry:r.exportState(),storage:bkStorage};
 const services=[{targetId:web.id,params:{portId:web.ports[0].id,service:"https",enabled:true}},...["smtp","imap"].map(service=>({targetId:mail.id,params:{portId:mail.ports[0].id,service,enabled:true}}))];
 const requests=clients.map(a=>({targetId:a.id,params:{portId:a.ports[0].id}}));
 const session={targetId:nomad.id,params:{routerId:central.id,clientPortId:nomad.ports[0].id,serverAddress:bkSites[2].wan,protocol:"udp",port:1194,username:"dirigeant",password:"BK-recette"}};
 return {scenario,routers,clients,servers,switches,printers,nomad,web,mail,services,requests,sessions:[session],usbPort:r.getAsset(printers[2].id).ports.find(p=>p.type==="usb-a").id};
}
export function initializeBurgerKing(assembly,fixture,commandId){
 const dispatch=(type,request)=>{const result=assembly.dispatch({commandVersion:1,id:commandId(),type,...request});if(result.status!=="applied")throw Error(type+" : "+JSON.stringify(result));return result.result};
 for(const service of fixture.services)dispatch("network.setApplicationService",service);
 for(const [i,request] of fixture.requests.entries()){const result=dispatch("network.dhcp.request",request);if(result.dhcpStatus!=="lease"||result.configuration.address!=="192.168."+bkSites[i].n+".100")throw Error("DHCP BK : "+JSON.stringify(result));}
 for(const session of fixture.sessions)dispatch("network.vpn.remote.connect",session);
 const mounted=dispatch("storage.usb.mount",{targetId:fixture.printers[2].id,params:{spaceId:"usb-bk",portId:fixture.usbPort}});
 if(!mounted.success)throw Error("Montage clé BK refusé.");
 return assembly;
}
