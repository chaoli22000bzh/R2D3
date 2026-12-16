/* M04 / LAB-16. Topologie et fixture Identity issues du témoin G1 AUD-023/R-VPN-09.
 * Deux variantes, site et nomade. Aucun changement de G1, aucun substitut réseau/ACL.
 * L'explorateur produit sélectionne un shareId (pas de saisie UNC libre) ;
 * l'UNC réelle du scanner passe par le client SMB canonique.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createAssetRegistry,installColorMfcProfile} from "../../src/asset-profiles.js";
import {createAssembly} from "../../src/assembly-v1.js";
import {configureRouterPort} from "../../src/router-interfaces-v1.js";
import {configureSiteVpn,upsertSiteVpn} from "../../src/router-vpn-site-v01.js";
import {configureRemoteVpn} from "../../src/router-vpn-remote-v1.js";
import {wireTestPorts} from "../assembly-test-media.mjs";
import * as identityModule from "../../identity-access-v1/src/identity-access-core.js";
import {resolveSmbCredential} from "../../src/general-park-v28.js";
const identityTemplate=JSON.parse(readFileSync(new URL("../../identity-access-v1/scenarios/cybernet.json",import.meta.url),"utf8"));
const names=["PC01","PC02","SRV-FICHIERS","DC01","DC02"];
const templateIds=["asset-pc01","asset-pc02","asset-files","asset-dc01","asset-dc02"];
for(const mode of ["site","remote"])test("LAB-16 : SMB et impression, coupure WAN et reprise · "+mode,()=>{
 const transit=mode==="remote",nomade=mode==="remote",pool={network:"10.78.0.0",prefix:29};
 const registry=createAssetRegistry(undefined,{explicitInternet:true});
 const ok=r=>{assert.equal(r.success,true,JSON.stringify(r));return r;};
 const profile=ok(registry.createProfile("Ordinateur")).profile;
 ok(registry.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 const assets=names.map(name=>ok(registry.createAsset(profile.id,{name})).asset);
 const mail=ok(registry.createAsset(profile.id,{name:"MAIL-B"})).asset;
 const dp=ok(registry.createProfile("DNS")).profile;
 ok(registry.addPortGroup(dp.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 ok(registry.setProfileNetworkCapability(dp.id,"dns-server",true));
 const dns=ok(registry.createAsset(dp.id,{name:"DNS-B"})).asset;
 const switchOf=(name,count)=>{
  const p=ok(registry.createProfile(name)).profile;
  ok(registry.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"P",start:1,count}));
  ok(registry.setProfileNetworkCapability(p.id,"ethernet-switching",true));
  return ok(registry.createAsset(p.id,{name})).asset;
 };
 const routerOf=(name,medium,address,gateway,lan)=>{
  const p=ok(registry.createProfile(name)).profile;
  ok(registry.addPortGroup(p.id,{type:medium,prefix:"W",start:1,count:1}));
  ok(registry.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"L",start:1,count:1}));
  ok(registry.setProfileNetworkCapability(p.id,"ipv4-router",true));
  const a=ok(registry.createAsset(p.id,{name})).asset;
  ok(configureRouterPort(registry,a.id,a.ports[0].id,{role:"wan",mode:"static",address,prefix:24,gateway}));
  ok(configureRouterPort(registry,a.id,a.ports[1].id,{role:"lan",mode:"static",address:lan,prefix:24}));
  return a;
 };
 const port=a=>a.ports[0],wire=(p,q)=>wireTestPorts(registry,p,q);
 const a=routerOf("RTR-A","ethernet-rj45","93.15.10.44","93.15.10.1","192.168.10.1");
 const b=routerOf("RTR-B","ethernet-fibre","94.81.10.20","94.81.10.1","192.168.20.1");
 const sa=switchOf("SW-A",4),sb=switchOf("SW-B",7);
 wire(a.ports[1],sa.ports[0]);wire(b.ports[1],sb.ports[0]);
 const remote=[...assets.slice(2),mail,dns];
 for(const [i,x] of assets.slice(0,2).entries()){
  if(nomade){
   wire(port(x),ok(registry.addInternetPort("ethernet-rj45")).port);
   ok(registry.setAssetInterfaceIpv4(x.id,port(x).id,{mode:"static",status:"connected",address:i?"96.81.10.20":"97.15.10.44",prefix:24,gateway:i?"96.81.10.1":"97.15.10.1",dns:[]}));
  }else{
   wire(port(x),sa.ports[i+1]);
   ok(registry.setAssetInterfaceIpv4(x.id,port(x).id,{mode:"static",status:"connected",address:"192.168.10."+(20+i),prefix:24,gateway:"192.168.10.1",dns:["192.168.20.53"]}));
  }
 }
 for(const [i,x] of remote.entries()){
  wire(port(x),sb.ports[i+1]);
  ok(registry.setAssetInterfaceIpv4(x.id,port(x).id,{mode:"static",status:"connected",address:"192.168.20."+[40,41,42,50,53][i],prefix:24,gateway:"192.168.20.1",dns:[]}));
 }
 const wa=ok(registry.addInternetPort("ethernet-rj45")).port,wb=ok(registry.addInternetPort("ethernet-fibre")).port;
 wire(port(a),wa);const cutCable=wire(port(b),wb);
 if(!transit){
  for(const [router,peerAddress,remoteNetwork] of [[a,"94.81.10.20","192.168.20.0"],[b,"93.15.10.44","192.168.10.0"]])
   ok(configureSiteVpn(registry,router.id,{wanPortId:port(router).id,lanPortId:router.ports[1].id,peerAddress,remoteNetwork,remotePrefix:24,sharedKey:"audit-vpn",enabled:true}));
 }else{
  const c=routerOf("RTR-TRANSIT","ethernet-rj45","95.15.10.44","95.15.10.1","192.168.30.1");
  wire(port(c),ok(registry.addInternetPort("ethernet-rj45")).port);
  const local=[{network:"192.168.10.0",prefix:24},...(nomade?[pool]:[])],remote=[{network:"192.168.20.0",prefix:24}];
  const put=(router,peerAddress,localNetworks,remoteNetworks)=>ok(upsertSiteVpn(registry,router.id,{
   wanPortId:port(router).id,lanPortIds:[router.ports[1].id],peerAddress,localNetworks,remoteNetworks,sharedKey:"audit-vpn-transit",enabled:true
  }));
  put(a,"95.15.10.44",local,remote);put(c,"93.15.10.44",remote,local);
  put(c,"94.81.10.20",local,remote);put(b,"95.15.10.44",remote,local);
  if(nomade)ok(configureRemoteVpn(registry,a.id,{wanPortId:port(a).id,lanPortId:a.ports[1].id,
   vpnNetwork:pool.network,vpnPrefix:pool.prefix,dnsServers:["192.168.20.53"],transport:{protocol:"udp",port:37114},
   accounts:["alice","bob"].map(username=>({username,password:"demo",enabled:true})),enabled:true}));
 }

 const profileMfc=ok(installColorMfcProfile(registry)).profile;
 const mfcA=ok(registry.createAsset(profileMfc.id,{name:"MFC-A"})).asset;
 const mfcB=ok(registry.createAsset(profileMfc.id,{name:"MFC-B"})).asset;
 wire(port(mfcA),sa.ports[3]);wire(port(mfcB),sb.ports[6]);
 for(const [x,address,gateway] of [[mfcA,"192.168.10.60","192.168.10.1"],[mfcB,"192.168.20.60","192.168.20.1"]])
  ok(registry.setAssetInterfaceIpv4(x.id,port(x).id,{mode:"static",status:"connected",address,prefix:24,gateway,dns:[]}));
 let raw=JSON.stringify(identityTemplate);
 for(let i=0;i<templateIds.length;i++)raw=raw.replaceAll('"'+templateIds[i]+'"','"'+assets[i].id+'"');
 const native=JSON.parse(raw),pc=assets[0],srv=assets[2],slash=String.fromCharCode(92),unc=slash+slash+"SRV-FICHIERS"+slash+"Comptabilite";
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"m04-vpn-services",scenarioVersion:"1",registry:registry.exportState(),storage:{spaces:[]},
  identity:{scenario:native,machines:[...assets.map((x,i)=>({assetId:x.id,portId:port(x).id,kind:i<2?"computer":"server"})),{assetId:mfcA.id,portId:port(mfcA).id,kind:"mfc"}],servers:{"SRV-FICHIERS":srv.id},scanPaths:{[mfcA.id]:[unc]}}};
 const build=savedState=>createAssembly({scenario,identityModule,resolveSmbCredential,savedState});
 let h=build(),seq=0;
 const dispatch=(type,targetId,params)=>h.dispatch({commandVersion:1,id:"m04-vpn-"+(++seq),type,targetId,params});
 const apply=(...args)=>{const r=dispatch(...args);assert.equal(r.status,"applied",JSON.stringify(r));return ok(r.result);};
 const result=r=>r.result??r;
 const q=request=>h.query({type:"identity.query",request});
 const service=(x,service)=>apply("network.setApplicationService",x.id,{portId:port(x).id,service,enabled:true});
 service(srv,"smb");service(assets[3],"ad-ds");service(assets[4],"ad-ds");
 const join=password=>dispatch("network.vpn.remote.connect",pc.id,{clientPortId:port(pc).id,routerId:a.id,serverAddress:"93.15.10.44",protocol:"udp",port:37114,username:"alice",password});
 const print=(doc)=>dispatch("print.submit",mfcB.id,{sourceAssetId:pc.id,sourcePortId:port(pc).id,targetPortId:port(mfcB).id,document:doc,pages:1});
 const jobs=target=>h.query({type:"print.jobs",targetId:target.id}).jobs;
 const cut=()=>apply("cable.detach",cutCable.id,{end:1});
 const repair=()=>apply("cable.attach",cutCable.id,{end:1,portId:wb.id});
 const vpnStatus=()=>h.query({type:"network.vpn.remote.status",clientId:pc.id});
 const smbService=()=>h.query({type:"network.applicationService",targetId:srv.id,portId:port(srv).id,service:"smb"});
 const smbNetwork=()=>h.query({type:"network.applicationReachability",sourceId:pc.id,sourcePortId:port(pc).id,targetId:srv.id,targetPortId:port(srv).id,service:"smb"});
 const noVpnAccess=request=>{
  const before=structuredClone(h.exportState());
  const vpn=vpnStatus();assert.equal(vpn.connected,false);assert.equal(vpn.code,"disconnected");
  assert.equal(smbService().status,"available");
  // Hors session nomade, le trajet WAN vers un LAN privé n’est pas démontré
  // par le routage direct (status unavailable -> application unknown).
  assert.equal(smbNetwork().status,"unknown");
  const refused=q(request);assert.equal(refused.success,false);assert.equal(refused.code,"network_status_unknown");
  assert.deepEqual(h.exportState(),before);
 };
 // Session de référence réelle préexistante ; accès avant le VPN refusé.
 if(nomade){
  noVpnAccess({type:"smb.folderBrowse",sessionId:"session-1",shareId:"share-1",folderId:"folder-2"});
  assert.equal(result(print("avant-vpn.pdf")).code,"ipv4_unreachable");assert.equal(jobs(mfcB).length,0);
  assert.equal(result(join("incorrect")).code,"wrong_credentials");
  noVpnAccess({type:"smb.folderBrowse",sessionId:"session-1",shareId:"share-1",folderId:"folder-2"});
  ok(result(join("demo")));assert.equal(vpnStatus().connected,true);assert.equal(smbNetwork().status,"reachable");
 }
 const session=apply("identity.command","identity",{request:{type:"session.open",params:{machineId:pc.id,accountId:"account-2",credentialRevision:0}}}).data.session;
 const access=()=>q({type:"access.evaluateSmb",sessionId:session.id,shareId:"share-1",operation:"write"});
 const browse=(shareId="share-1")=>q({type:"smb.folderBrowse",sessionId:session.id,shareId,folderId:"folder-2"});
 const read=()=>q({type:"smb.fileRead",sessionId:session.id,shareId:"share-1",fileId:"file-1"});
 const assertBudget=()=>{assert.equal(ok(access()).data.effectiveLevel,"write");assert.ok(ok(browse()).data.files.some(f=>f.name==="Budget.txt"));assert.equal(ok(read()).data.file.content,"Budget fictif CyberNet");};
 assert.equal(browse("partage-inexistant").code,"share_not_found");assertBudget();assert.deepEqual(ok(browse()).data.files.map(f=>f.name),["Budget.txt"]);
 ok(result(print("premier.pdf")));assert.equal(jobs(mfcB).length,1);const other=structuredClone(jobs(mfcA));
 const scannerStatus=()=>h.query({type:"scan.smb.status",targetId:mfcA.id});
 const scan=doc=>dispatch("scan.submit",mfcA.id,{destination:"smb",path:unc,document:doc});
 if(!nomade){
  const login=password=>dispatch("scan.smb.authenticate",mfcA.id,{server:"SRV-FICHIERS",login:"CYBERNET"+slash+"julie",password});
  assert.equal(result(login("incorrect")).code,"credential_rejected");ok(result(login("demo-julie")));
  assert.deepEqual(scannerStatus().paths,[unc]);ok(result(scan("scan001.pdf")));
  assert.deepEqual(ok(browse()).data.files.map(f=>f.name).sort(),["Budget.txt","scan001.pdf"]);
 }
 cut();
 assert.equal(smbService().status,"available");assert.equal(smbNetwork().status,"unreachable");
 // Le tunnel déclaré est en panne : conserver server_unreachable exact.
 assert.equal(access().code,"server_unreachable");assert.equal(browse().code,"server_unreachable");assert.equal(read().code,"server_unreachable");
 assert.equal(result(print("interdit.pdf")).code,"ipv4_unreachable");assert.equal(jobs(mfcB).length,1);
 assert.equal(apply("print.advance",mfcB.id,{}).code,"job_processing");
 assert.equal(apply("print.advance",mfcB.id,{}).code,"job_printed");
 assert.equal(jobs(mfcB)[0].status,"imprime");assert.deepEqual(jobs(mfcA),other);
 if(!nomade){
  const before=structuredClone(h.exportState().modules.identity.files);
  assert.equal(result(scan("scan002.pdf")).code,"smb_server_unreachable");assert.deepEqual(scannerStatus().paths,[]);assert.equal(scannerStatus().incident.code,"server_unreachable");
  assert.deepEqual(h.exportState().modules.identity.files,before);
 }
 repair();assert.equal(smbNetwork().status,"reachable");assertBudget();ok(result(print("second.pdf")));assert.equal(jobs(mfcB).length,2);assert.deepEqual(jobs(mfcA),other);
 if(!nomade){
  assert.deepEqual(scannerStatus().paths,[unc]);
  assert.deepEqual(ok(browse()).data.files.map(f=>f.name).sort(),["Budget.txt","scan001.pdf"]);
  ok(result(scan("scan002.pdf")));
  assert.deepEqual(ok(browse()).data.files.map(f=>f.name).sort(),["Budget.txt","scan001.pdf","scan002.pdf"]);
  assert.deepEqual(h.query({type:"scan.attempts",targetId:mfcA.id}).attempts.map(x=>[x.document,x.status]),[["scan001.pdf","termine"],["scan002.pdf","erreur"],["scan002.pdf","termine"]]);
 }
 if(nomade){apply("network.vpn.remote.disconnect",pc.id,{});noVpnAccess({type:"smb.fileRead",sessionId:session.id,shareId:"share-1",fileId:"file-1"});ok(result(join("demo")));assert.equal(vpnStatus().connected,true);assertBudget();}
 const saved=h.exportState();h=build(JSON.parse(JSON.stringify(saved)));assert.deepEqual(h.exportState(),saved);
 if(nomade)ok(result(join("demo")));
 assertBudget();assert.equal(jobs(mfcB).length,2);assert.deepEqual(jobs(mfcA),other);
 if(!nomade)assert.deepEqual(ok(browse()).data.files.map(f=>f.name).sort(),["Budget.txt","scan001.pdf","scan002.pdf"]);
});
