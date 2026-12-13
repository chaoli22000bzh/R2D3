/* R2-10, banc indépendant. Données fictives, opérations natives uniquement.
 * Base fonctionnelle : 4ad454fb256a5aeddbf0bc65217732f4ebdb4fa2.
 */
import {createAssetRegistry} from "../../recette-convergence-generale-v27/v0.1.0/src/asset-profiles.js";
import {installHistoricalProfiles} from "../../recette-convergence-generale-v27/v0.1.0/src/general-profiles-v27.js";
import {createAssembly} from "../../recette-convergence-generale-v27/v0.1.0/src/assembly-v1.js";
import {configureRouterPort} from "../../recette-convergence-generale-v27/v0.1.0/src/router-interfaces-v1.js";
import {configureRouterDhcp} from "../../recette-convergence-generale-v27/v0.1.0/src/router-dhcp-service-v1.js";
import {configureSwitchManagementStatic} from "../../recette-convergence-generale-v27/v0.1.0/src/switch-management-ip-v01.js";
import {setInterfaceIpHelper} from "../../recette-convergence-generale-v27/v0.1.0/src/ip-helper-v1.js";
import {upsertSiteVpn} from "../../recette-convergence-generale-v27/v0.1.0/src/router-vpn-site-v01.js";
import {configureRemoteVpn} from "../../recette-convergence-generale-v27/v0.1.0/src/router-vpn-remote-v1.js";
import {staticInternetPlan,internetDns} from "../../recette-convergence-generale-v27/v0.1.0/src/internet-addressing-v1.js";
import {prepareGeneralPark,resolveSmbCredential} from "../../recette-convergence-generale-v27/v0.1.0/recette-convergence-generale-v27/scenario.js";
export {resolveSmbCredential};

export const sites=[
 {suffix:"Saint-Gregoire",label:"Saint-Grégoire",n:10,serverPort:"LAN15",uplink:"LAN24",mail:"saint-gregoire@bk.test",first:"Eva",last:"Le Goff"},
 {suffix:"Cesson",label:"Cesson",n:20,serverPort:"LAN16",uplink:"LAN23",mail:"cesson@bk.test",first:"Nicolas",last:"Martin"},
 {suffix:"Republique",label:"République",n:30,serverPort:"LAN16",uplink:"LAN23",mail:"republique@bk.test",first:"Sarah",last:"Moreau"}
];
export const domain="bk.test",centralDns="192.168.30.10",nomadPool="192.168.50.0",mailPassword="BK-mail-2026",vpnUser="dirigeant",vpnPassword="BK-recette";
const ok=(r,operation="Opération native")=>{if(!r?.success)throw Error(operation+" : "+(r?.message??JSON.stringify(r)));return r;};
const port=(a,name)=>{const p=a.ports.find(p=>p.name===name);if(!p)throw Error(a.name+" : port "+name+" absent.");return p.id;};
const eth=a=>{const p=a.ports.find(p=>p.type==="ethernet-rj45");if(!p)throw Error("Ethernet absent : "+a.name);return p.id;};
const lan=(n,h)=>"192.168."+n+"."+h;
const copy=structuredClone;
function wire(r,a,b,type="rj45-male"){return ok(r.connectNewCable(a,b,[type,type]),"Raccordement "+a+" / "+b).cable;}
function stat(r,a,address,prefix,gateway,dns=[]){
 return ok(r.setAssetInterfaceIpv4(a.id,eth(a),{mode:"static",status:"connected",address,prefix,gateway,dns}),"IPv4 "+a.name);
}
function dynamic(r,a){return ok(r.setAssetInterfaceIpv4(a.id,eth(a),{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}),"DHCP "+a.name);}
function create(r,p,place,name,manufacturer,model,serialNumber,hardware){
 const a=ok(r.createAsset(p.id,{name,manufacturer,model,serialNumber:"BK-FICT-"+serialNumber,status:"En service"},hardware??null),"Création "+name).asset;
 ok(r.moveAssetToPlace(a.id,place),"Lieu "+name);return r.getAsset(a.id);
}
function components(r,a,server=false,portable=false){
 const cpu=server?"Xeon E-2334":portable?"Core i5-1345U":"Core i5-13500";
 ok(r.addAssetProcessor(a.id,{marque:"Intel",modele:cpu,quantite:1}),"CPU "+a.name);
 ok(r.addAssetComponent(a.id,"ram",{marque:"Kingston",type:portable?"DDR5":"DDR4",capaciteGo:server?16:8,quantite:2}),"RAM "+a.name);
 ok(r.addAssetComponent(a.id,"disk",{marque:"Samsung",type:"SSD",interface:server?"SATA":"NVMe",capaciteGo:server?960:512,numeroSerie:"BK-FICT-DISK-"+a.id}),"Disque "+a.name);
 ok(r.setAssetField(a.id,"systeme_exploitation",server?"Windows Server":"Windows"),"OS "+a.name);
 ok(r.setAssetField(a.id,"version_os",server?"2022":"11 Pro"),"Version OS "+a.name);
 if(portable)ok(r.addAssetComponent(a.id,"screen",{diagonale:14,resolution:"1920 x 1080",typeDalle:"IPS",tactile:false}),"Écran intégré "+a.name);
}
function computer(r,p,place,name,model,serial,type){
 const allowed=type==="PC portable"?["ethernet-rj45","usb-a","hdmi","wifi"]:["ethernet-rj45","usb-a","hdmi"];
 const hardware={portGroups:p.portGroups.filter(g=>allowed.includes(g.type)),poe:false};
 const a=create(r,p,place,name,"Dell",model,serial,hardware);
 ok(r.setAssetField(a.id,"type_ordinateur",type),"Type "+a.name);
 components(r,a,type==="Serveur",type==="PC portable");return r.getAsset(a.id);
}
function makeInternet(r,assetPort,subnet){
 const inet=ok(r.addInternetPort("ethernet-rj45"),"Point Internet").port;
 wire(r,assetPort,inet.id);
 // Les IPv4 statiques Internet sont hors du bloc réservé au DHCP natif.
 const address="94.81."+subnet+".5",plan=staticInternetPlan(address,29);
 if(!plan)throw Error("Plan WAN statique invalide : "+address);
 return {pointId:inet.id,address,prefix:plan.prefix,gateway:plan.gateway,dns:[...internetDns]};
}
function printerFields(r,a,i){
 for(const [k,v] of Object.entries({printer_bac1:250,printer_recto_verso:true,printer_vitesse:[34,31,31][i]}))
  ok(r.setAssetField(a.id,k,v),"Caractéristiques "+a.name);
}
function buildBefore(){
 const r=createAssetRegistry(undefined,{explicitInternet:true});
 const profiles=installHistoricalProfiles(r);
 const dnsProfile=ok(r.duplicateProfile(profiles.computer.id,"Ordinateur serveur DNS")).profile;
 ok(r.setProfileNetworkCapability(dnsProfile.id,"dns-server",true),"Capacité DNS");
 const pSwitch=ok(r.createProfile("Switch L2 administrable")).profile;
 ok(r.addPortGroup(pSwitch.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:24,digits:2}));
 for(const capability of ["ethernet-switching","vlan"])ok(r.setProfileNetworkCapability(pSwitch.id,capability,true));
 const records=[];
 for(const [i,s] of sites.entries()){
  const place=ok(r.createPlace({name:s.label})).place.id;
  const box=ok(r.createBoxComposite("BK-LIVEBOX-"+s.suffix,null,"Orange")).asset;
  ok(r.updateAsset(box.id,{model:"Livebox",serialNumber:"BK-FICT-BOX-"+s.n,status:"En service"}));
  ok(r.moveAssetToPlace(box.id,place));
  const sw=create(r,r.getProfile(pSwitch.id),place,"BK-SW-"+s.suffix,"TP-Link","TL-SG1024DE","SW-"+s.n);
  const srv=computer(r,i===2?r.getProfile(dnsProfile.id):profiles.computer,place,"BK-SRV-"+s.suffix,"PowerEdge T150","SRV-"+s.n,"Serveur");
  const pc=computer(r,profiles.computer,place,"BK-PC-"+s.suffix,"OptiPlex 7010","PC-"+s.n,"PC fixe");
  const screen=create(r,profiles.screen,place,"BK-ECRAN-"+s.suffix,"Dell","P2422H","ECR-"+s.n);
  for(const [k,v] of Object.entries({type_ecran:"Moniteur",diagonale:23.8,resolution:"1920 x 1080",format_image:"16:9",type_dalle:"IPS",forme:"Plat",tactile:false}))
   ok(r.setAssetField(screen.id,k,v),"Écran "+screen.name);
  const pr=create(r,[profiles.mono,profiles.color,profiles.mfc][i],place,(i===2?"BK-MFC-":"BK-IMP-")+s.suffix,"Brother",["HL-L2370DN","HL-L8260CDW","MFC-L8690CDW"][i],"IMP-"+s.n);
  printerFields(r,pr,i);
  const wan=makeInternet(r,port(box,"WAN1"),20+i);
  const c=r.getAsset(box.id).boxConfig;
  ok(r.setBoxWanConfig(box.id,{mode:"static",address:wan.address,prefix:wan.prefix,gateway:wan.gateway,dns:wan.dns}),"WAN Livebox");
  ok(r.setBoxLanConfig(box.id,{...c.lan,address:lan(s.n,1),prefix:24,dhcpEnabled:true,pools:[{...c.lan.pools[0],start:lan(s.n,100),end:lan(s.n,199),prefix:24,gateway:lan(s.n,1),dns:[...internetDns],leaseSeconds:86400}]}),"DHCP Livebox");
  wire(r,port(box,"LAN1"),port(sw,s.uplink));
  wire(r,eth(srv),port(sw,s.serverPort));
  wire(r,eth(pc),port(sw,"LAN01"));
  wire(r,eth(pr),port(sw,"LAN02"));
  wire(r,port(pc,"HDMI1"),port(screen,"HDMI1"),"hdmi-plug");
  ok(configureSwitchManagementStatic(r,sw.id,lan(s.n,2),24,lan(s.n,1),[...internetDns]));
  stat(r,srv,lan(s.n,10),24,lan(s.n,1),[...internetDns]);
  stat(r,pr,lan(s.n,20),24,lan(s.n,1),[...internetDns]);
  dynamic(r,pc);
  records.push({...s,place,box:box.id,sw:sw.id,srv:srv.id,pc:pc.id,screen:screen.id,printer:pr.id,wan});
 }
 const externalPlace=ok(r.createPlace({name:"Internet - hors restaurants"})).place.id;
 const nomad=computer(r,profiles.computer,externalPlace,"BK-PC-Dirigeant","Latitude 5440","NOMADE","PC portable");
 const wan=makeInternet(r,eth(nomad),23);stat(r,nomad,wan.address,wan.prefix,wan.gateway,wan.dns);
 return {registry:r.exportState(),records,externalPlace,nomad:nomad.id,nomadWan:wan,computerProfile:profiles.computer.id};
}
let seed;
function makeFixture(after){
 seed??=buildBefore();
 const {records,externalPlace,nomad,nomadWan,computerProfile}=copy(seed);
 const r=createAssetRegistry(copy(seed.registry));
 let web=null,mail=null,webWan=null,mailWan=null;
 if(after){
  // Un seul profil routeur réutilisé pour les trois actifs.
  const p=ok(r.createProfile("Routeur")).profile;
  ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"GE",start:1,count:4,digits:2}));
  for(const cap of ["ipv4-router","dhcp-server","ip-helper"])ok(r.setProfileNetworkCapability(p.id,cap,true));
  for(const s of records){
   const box=r.getAsset(s.box),sw=r.getAsset(s.sw),rt=create(r,r.getProfile(p.id),s.place,"BK-RTR-"+s.suffix,"Teltonika","RUTX08","RTR-"+s.n);
   const lan1=port(box,"LAN1"),c=r.listCables().find(c=>!c.internalBoxId&&c.ends.some(e=>e?.portId===lan1)&&c.ends.some(e=>e?.portId===port(sw,s.uplink)));
   if(!c)throw Error("Câble Livebox-switch absent : "+s.suffix);
   const end=c.ends.findIndex(e=>e?.portId===lan1);
   ok(r.disconnectCableEnd(c.id,end));ok(r.connectCableEnd(c.id,end,port(rt,"GE02")));
   ok(r.setBoxMode(box.id,"bridge"),"Mode bridge "+s.suffix);
   wire(r,lan1,port(rt,"GE01"));
   ok(configureRouterPort(r,rt.id,port(rt,"GE01"),{role:"wan",mode:"static",address:s.wan.address,prefix:s.wan.prefix,gateway:s.wan.gateway,dns:s.wan.dns}));
   ok(configureRouterPort(r,rt.id,port(rt,"GE02"),{role:"lan",mode:"static",address:lan(s.n,1),prefix:24}));
   ok(configureSwitchManagementStatic(r,sw.id,lan(s.n,2),24,lan(s.n,1),[centralDns]));
   stat(r,r.getAsset(s.srv),lan(s.n,10),24,lan(s.n,1),[centralDns]);
   stat(r,r.getAsset(s.printer),lan(s.n,20),24,lan(s.n,1),[centralDns]);
   s.router=rt.id;
  }
  const net=s=>({network:lan(s.n,0),prefix:24});
  const networks=s=>s.n===30?[net(s),{network:nomadPool,prefix:24}]:[net(s)];
  for(const [i,s] of records.entries())for(const [j,t] of records.entries())if(i!==j){
   const rt=r.getAsset(s.router);
   ok(upsertSiteVpn(r,rt.id,{wanPortId:port(rt,"GE01"),lanPortIds:[port(rt,"GE02")],peerAddress:t.wan.address,localNetworks:networks(s),remoteNetworks:networks(t),sharedKey:"BK-recette-"+Math.min(i,j)+Math.max(i,j),enabled:true}),"VPN "+s.suffix+" / "+t.suffix);
  }
  const central=r.getAsset(records[2].router);
  ok(configureRouterDhcp(r,central.id,{enabled:true,pools:records.map(s=>({id:"bk-"+s.n,...(s.n===30?{portId:port(central,"GE02")}:{scope:"remote"}),start:lan(s.n,100),end:lan(s.n,199),prefix:24,gateway:lan(s.n,1),dns:[centralDns],leaseSeconds:86400}))}),"DHCP central");
  for(const s of records.slice(0,2)){const rt=r.getAsset(s.router);ok(setInterfaceIpHelper(r,rt.id,port(rt,"GE02"),"192.168.30.1",true),"Relais "+s.suffix);}
  ok(configureRemoteVpn(r,central.id,{wanPortId:port(central,"GE01"),lanPortId:port(central,"GE02"),vpnNetwork:nomadPool,vpnPrefix:24,transport:{protocol:"udp",port:1194},accounts:[{username:vpnUser,password:vpnPassword,enabled:true}],dnsServers:[centralDns],enabled:true}),"Serveur VPN nomade");
  const wp=computer(r,r.getProfile(computerProfile),externalPlace,"SRV-WEB-PUBLIC","PowerEdge R350","WEB","Serveur");
  const mp=computer(r,r.getProfile(computerProfile),externalPlace,"SRV-MESSAGERIE-PUBLIC","PowerEdge R350","MAIL","Serveur");
  web=wp.id;mail=mp.id;webWan=makeInternet(r,eth(wp),24);mailWan=makeInternet(r,eth(mp),25);
  stat(r,wp,webWan.address,webWan.prefix,webWan.gateway,webWan.dns);
  stat(r,mp,mailWan.address,mailWan.prefix,mailWan.gateway,mailWan.dns);
  ok(r.setAssetDnsServerConfig(records[2].srv,{assetId:records[2].srv,enabled:true,zones:[{domain,records:[
   ...records.map(s=>({name:"srv-"+s.suffix.toLowerCase()+"."+domain,type:"A",value:lan(s.n,10)})),
   {name:"www."+domain,type:"A",value:webWan.address},
   ...["mail","smtp","imap","pop"].map(label=>({name:label+"."+domain,type:"A",value:mailWan.address}))
  ]}]}),"DNS central");
 }
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"v27-convergence-generale-vide",scenarioVersion:"1.0.0",registry:r.exportState(),storage:{spaces:[{id:"usb-1",name:"Clé USB",type:"usb",files:[]}]}};
 const services=[{id:"service-1",name:"Support CyberNet"},...records.map((s,i)=>({id:"service-"+(i+2),name:"Burger King "+s.label})),{id:"service-5",name:"Direction Burger King"}];
 const people={format:"r2d3-users",version:1,nextId:10,services,users:[
  ...records.map((s,i)=>({id:["user-2","user-3","user-8"][i],firstName:s.first,lastName:s.last,email:s.mail,active:true,serviceIds:["service-"+(i+2)],assetIds:[s.pc,s.screen],accountRefs:[]})),
  {id:"user-9",firstName:"Thomas",lastName:"Roux",email:"dirigeant@bk.test",active:true,serviceIds:["service-5"],assetIds:[nomad],accountRefs:[]},
  {id:"user-4",firstName:"Camille",lastName:"Koenig",active:true,supportLevel:1,serviceIds:["service-1"],assetIds:[],accountRefs:[]},
  {id:"user-5",firstName:"Noa",lastName:"Leroy",active:true,supportLevel:2,serviceIds:["service-1"],assetIds:[],accountRefs:[]},
  {id:"user-6",firstName:"Lina",lastName:"Petit",active:true,supportLevel:2,serviceIds:["service-1"],assetIds:[],accountRefs:[]},
  {id:"user-7",firstName:"Alex",lastName:"Riedones",active:true,supportLevel:0,serviceIds:["service-1"],assetIds:[],accountRefs:[]}
 ]};
 return {scenario,people,records,nomad,nomadWan,web,mail,webWan,mailWan,after};
}
function command(assembly,commandId,type,targetId,params){
 const result=assembly.dispatch({commandVersion:1,id:commandId(),type,targetId,params});
 if(result.status!=="applied"||result.result?.success===false)throw Error(type+" / "+targetId+" : "+JSON.stringify(result));
 return result.result;
}
export function prepareBurgerKing(args){
 if(!["before","after"].includes(args.mode))return prepareGeneralPark(args);
 const fixture=makeFixture(args.mode==="after");
 const {scenario}=fixture,native=createAssembly({scenario,identityModule:args.identityModule,resolveSmbCredential});
 const errors=[];
 for(const s of fixture.records){
  try{
   const pc=native.query({type:"asset.get",targetId:s.pc}).asset;
   const result=command(native,args.commandId,"network.dhcp.request",pc.id,{portId:eth(pc)});
   const expected=lan(s.n,100);
   if(result?.dhcpStatus!=="lease"||result.configuration?.address!==expected)throw Error("Attendu "+expected+" ; obtenu "+JSON.stringify(result));
  }catch(e){errors.push(s.label+" DHCP : "+e.message);}
 }
 return {scenario,native,initialAssembly:native.exportState(),sessions:[],fixture,errors};
}
export function finishBurgerKing(bank,fixture,commandId){
 if(!fixture?.after)return [];
 const errors=[],assembly=bank.assembly;
 const get=id=>assembly.query({type:"asset.get",targetId:id}).asset;
 const op=(type,id,more={})=>bank.configureServices({type,assetId:id,portId:eth(get(id)),...more});
 const attempt=(label,fn)=>{try{return fn();}catch(e){errors.push(label+" : "+e.message);return null;}};
 attempt("Web",()=>op("http.service.set",fixture.web,{enabled:true}));
 attempt("Messagerie publique",()=>{
  op("mail.domain.add",fixture.mail,{domain});
  for(const email of [...fixture.records.map(s=>s.mail),"dirigeant@bk.test","scan@bk.test"])
   op("mail.mailbox.create",fixture.mail,{email,password:mailPassword,protocol:"imap"});
 });
 for(const {pc,mail:email} of fixture.records){
  attempt("Outlook "+get(pc).name,()=>{
   op("identity.machine.add",pc,{login:"Administrateur"});
   op("mail.outlook.add",pc);
   const state=bank.exportState().assembly.modules.identity;
   const local=state.accounts.find(a=>a.ownerId===pc&&a.kind==="local"&&a.login==="Administrateur");
   if(!local)throw Error("Compte local absent");
   const session=command(assembly,commandId,"identity.command","identity",{request:{type:"session.open",params:{machineId:pc,accountId:local.id,credentialRevision:0}}}).data.session;
   try{
    const account={id:"bk-"+pc,email,type:"imap",incomingHost:"imap."+domain,incomingPort:"993",incomingSecurity:"ssl",incomingUsername:email,incomingPassword:mailPassword,outgoingHost:"smtp."+domain,outgoingPort:"587",outgoingSecurity:"starttls",outgoingUsername:email,outgoingPassword:mailPassword};
    command(assembly,commandId,"outlook.operation",pc,{sessionId:session.id,account,operation:"validate",data:{}});
   }finally{
    command(assembly,commandId,"identity.command","identity",{request:{type:"session.close",actorSessionId:session.id,params:{sessionId:session.id}}});
   }
  });
 }
 // Le portable est prêt pour Outlook, mais aucune connexion VPN ni validation
 // du compte depuis le LAN distant n'est simulée au chargement du banc.
 attempt("Portable du dirigeant",()=>{op("identity.machine.add",fixture.nomad,{login:"Administrateur"});op("mail.outlook.add",fixture.nomad);});
 attempt("Numérisation SMTP",()=>{
  const id=fixture.records[2].printer;
  op("mail.client.add",id);
  command(assembly,commandId,"scan.smtp.configure",id,{email:"scan@bk.test",host:"smtp."+domain,port:"587",security:"starttls",username:"scan@bk.test",password:mailPassword});
 });
 return errors;
}
