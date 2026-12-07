import {mediaCases,addTestSwitchPorts,usePrinterMedium,wireTestPorts} from "../tests/assembly-test-media.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {createAssetRegistry,restoreAssetRegistry,installColorMfcProfile} from "../src/asset-profiles.js";
import {createEngine,restoreEngine} from "../src/r2d3-core.js";
import {createR2D3IdentityIntegration} from "../src/identity-access-host.js";
import {createScanProgress} from "../src/scan-progress-ui-v1.js";
// Dépendance GitHub distincte et figée, jamais une copie du moteur d'identités.
const identityRoot=resolve(process.env.IDENTITY_ACCESS_SOURCE_ROOT||"../identity-source/identity-access-v1");
const identityModule=await import(pathToFileURL(resolve(identityRoot,"src/identity-access-core.js")).href);
const identityTemplate=JSON.parse(readFileSync(resolve(identityRoot,"scenarios/cybernet.json"),"utf8"));
const networkTemplate=JSON.parse(readFileSync(new URL("../scenarios/atelier-2pc-imprimante-exp.json",import.meta.url),"utf8"));
const names=["PC01","PC02","SRV-FICHIERS","DC01","DC02"];
const netIds=["pc-01","pc-02","srv-files","dc-01","dc-02"];
const templateIds=["asset-pc01","asset-pc02","asset-files","asset-dc01","asset-dc02"];
const ip=["192.168.10.20","192.168.10.30","192.168.10.40","192.168.10.41","192.168.10.42"];
function fixture({mfc=false}={}){
 const registry=createAssetRegistry(),pc=registry.createProfile("PC Windows"),server=registry.createProfile("Serveur Windows");
 assert.equal(pc.success,true);assert.equal(server.success,true);
 const assetIds=names.map((name,i)=>{
  const r=registry.createAsset(i<2?pc.profile.id:server.profile.id,{name});assert.equal(r.success,true);return r.asset.id;
 });
 const networkScenario=structuredClone(networkTemplate);
 const existing=networkScenario.objects.find(o=>o.id==="pc-01");
 networkScenario.objects=networkScenario.objects.filter(o=>o.id!=="printer-01");
 networkScenario.links=networkScenario.links.filter(l=>l.id!=="cable-printer");
 for(let i=0;i<netIds.length;i++){
  const obj=i<2?networkScenario.objects.find(o=>o.id===netIds[i]):{
   ...structuredClone(existing),id:netIds[i],kind:i===2?"file-server":"domain-controller",
   config:{ipv4:{interfaceId:"eth0",mode:"static",address:ip[i],prefix:24}}
  };
  obj.name=names[i];obj.assetId=assetIds[i];
  if(i>=2){obj.config.applicationServices=i===2?{smb:true}:{"ad-ds":true};networkScenario.objects.push(obj);}
 }
 const sw=networkScenario.objects.find(o=>o.id==="sw-01");
 sw.ports.push({id:"3",type:"rj45"},{id:"4",type:"rj45"});
 for(const [i,port]of [[2,"1"],[3,"3"],[4,"4"]])networkScenario.links.push({
  id:"cable-"+netIds[i],kind:"ethernet-cable",
  endpoints:[{objectId:netIds[i],portId:"eth0"},{objectId:"sw-01",portId:port}],connected:true
 });
 let mfcId;
 if(mfc){
  const profile=installColorMfcProfile(registry).profile;
  mfcId=registry.createAsset(profile.id,{name:"MFC01"}).asset.id;
  networkScenario.objects.push({...structuredClone(existing),id:"mfc-01",name:"MFC01",assetId:mfcId,config:{ipv4:{interfaceId:"eth0",mode:"static",address:"192.168.10.50",prefix:24}}});
  sw.ports.push({id:"5",type:"rj45"});
  networkScenario.links.push({id:"cable-mfc",kind:"ethernet-cable",endpoints:[{objectId:"mfc-01",portId:"eth0"},{objectId:"sw-01",portId:"5"}],connected:true});
 }
 const network=createEngine(networkScenario);
 const assetToNetworkId=Object.fromEntries(assetIds.map((id,i)=>[id,netIds[i]]));
 const assetKinds=Object.fromEntries(assetIds.map((id,i)=>[id,i<2?"computer":"server"]));
 if(mfc){assetToNetworkId[mfcId]="mfc-01";assetKinds[mfcId]="mfc";}
 let raw=JSON.stringify(identityTemplate);
 for(let i=0;i<assetIds.length;i++)raw=raw.replaceAll('"'+templateIds[i]+'"','"'+assetIds[i]+'"');
 const scenario=JSON.parse(raw);
 const settings={identityModule,scenario,assetRegistry:registry,networkEngine:network,assetToNetworkId,assetKinds};
 const integration=createR2D3IdentityIntegration(settings);
 return {registry,network,networkScenario,scenario,assetToNetworkId,assetKinds,assetIds,mfcId,...integration};
}
const modify=(network,id,targetId,type,params)=>{
 const result=network.dispatch({commandVersion:1,id,targetId,type,params,expectedRevision:network.getSnapshot().revision});
 assert.equal(result.status,"applied",JSON.stringify(result));
};
const smb={type:"access.evaluateSmb",sessionId:"session-1",credentialAccountId:"account-2",shareId:"share-1",operation:"write"};
test("R2/R3 : accès SMB natif sans aucune observation applicative injectée",()=>{
 const x=fixture();
 assert.equal(x.host.getMachine(x.assetIds[2]).status,"ok");
 assert.equal(x.host.getServiceStatus(x.assetIds[2],"smb").status,"available");
 assert.equal(x.host.getReachability(x.assetIds[0],x.assetIds[2],"smb").status,"reachable");
 const result=x.engine.query(smb);assert.equal(result.success,true,JSON.stringify(result));
 modify(x.network,"stop-smb","srv-files","network.setApplicationService",{service:"smb",enabled:false});
 assert.equal(x.engine.query(smb).code,"service_unavailable");
 modify(x.network,"start-smb","srv-files","network.setApplicationService",{service:"smb",enabled:true});
 assert.equal(x.engine.query(smb).success,true);
});
test("R2/R3 : coupure physique du serveur SMB et retour de l'accès",()=>{
 const x=fixture();const before=JSON.stringify(x.engine.exportState());
 assert.equal(x.engine.query(smb).success,true);
 modify(x.network,"cut-smb","cable-srv-files","network.setLinkConnected",{connected:false});
 assert.equal(x.host.getServiceStatus(x.assetIds[2],"smb").status,"available");
 assert.equal(x.engine.query(smb).code,"server_unreachable");
 assert.equal(JSON.stringify(x.engine.exportState()),before);
 modify(x.network,"repair-smb","cable-srv-files","network.setLinkConnected",{connected:true});
 assert.equal(x.engine.query(smb).success,true);
});
test("R2/R3 : indisponibilité des DC, bascule et coupure du second contrôleur",()=>{
 const x=fixture(),domain=()=>x.engine.query({type:"domain.status",sourceMachineId:x.assetIds[0]});
 assert.equal(domain().success,true);
 modify(x.network,"stop-dc1","dc-01","network.setApplicationService",{service:"ad-ds",enabled:false});
 assert.equal(domain().data.controllerAssetId,x.assetIds[4]);
 modify(x.network,"cut-dc2","cable-dc-02","network.setLinkConnected",{connected:false});
 const refused=x.engine.command({type:"session.open",params:{machineId:x.assetIds[1],accountId:"account-2"}});
 assert.equal(refused.code,"domain_controller_unavailable");
 modify(x.network,"repair-dc2","cable-dc-02","network.setLinkConnected",{connected:true});
 assert.equal(domain().data.controllerAssetId,x.assetIds[4]);
});
test("R2/R3 : restauration des trois états métier sans duplication des identités",()=>{
 const x=fixture();
 assert.equal(x.engine.query(smb).success,true);
 const savedAssets=structuredClone(x.registry.exportState());
 const savedNetwork=structuredClone(x.network.exportState());
 const savedIdentity=structuredClone(x.engine.exportState());
 const assetRegistry=restoreAssetRegistry(savedAssets);
 const networkEngine=restoreEngine(x.networkScenario,savedNetwork);
 const restored=createR2D3IdentityIntegration({identityModule,scenario:x.scenario,savedState:savedIdentity,
  assetRegistry,networkEngine,assetToNetworkId:x.assetToNetworkId,assetKinds:x.assetKinds});
 assert.deepEqual(assetRegistry.exportState(),savedAssets);
 assert.deepEqual(networkEngine.exportState(),savedNetwork);
 assert.deepEqual(restored.engine.exportState(),savedIdentity);
 assert.equal(restored.engine.query(smb).success,true);
});

 test("MFC : dépôt SMB natif sans session Windows, câble et service réels du moteur réseau",()=>{
 const x=fixture({mfc:true});const p={sourceMachineId:x.mfcId,credentialAccountId:"account-2",credentialRevision:0,shareId:"share-1",name:"scan001.pdf",content:"PDF fictif"};
 const check=()=>x.engine.query({type:"smb.clientEvaluateAccess",...p,operation:"write"});
 const deposit=()=>x.engine.command({type:"smb.clientFileCreate",params:p});
 const before=x.engine.exportState();assert.equal(x.host.getMachine(x.mfcId).machine.kind,"mfc");assert.equal(check().success,true,JSON.stringify(check()));
 modify(x.network,"cut-mfc","cable-mfc","network.setLinkConnected",{connected:false});assert.equal(deposit().code,"server_unreachable");
 modify(x.network,"repair-mfc","cable-mfc","network.setLinkConnected",{connected:true});
 modify(x.network,"stop-smb-mfc","srv-files","network.setApplicationService",{service:"smb",enabled:false});assert.equal(deposit().code,"service_unavailable");
 modify(x.network,"start-smb-mfc","srv-files","network.setApplicationService",{service:"smb",enabled:true});assert.deepEqual(x.engine.exportState(),before);
 const r=deposit();assert.equal(r.success,true,JSON.stringify(r));assert.equal(r.data.file.name,"scan001.pdf");assert.deepEqual(x.engine.exportState().sessions,before.sessions);assert.deepEqual(x.engine.exportState().profiles,before.profiles);
 });

import {createSmbScanClient} from "../src/smb-scan-client-v1.js";
import {createScanServiceV1} from "../src/scan-service-v1.js";
test("TRANS-05 : MFC réel, identité domaine, SMB, journal et restauration coordonnée",()=>{
 const x=fixture({mfc:true});
 const share=x.engine.exportState().shares.find(s=>s.id==="share-1"),unc=String.fromCharCode(92,92)+"SRV-FICHIERS"+String.fromCharCode(92)+share.name;
 const bind=(registry,engine,saved)=>{const client=createSmbScanClient({engine,sourceMachineId:x.mfcId,resolveServer:n=>n==="SRV-FICHIERS"?x.assetIds[2]:null,resolveCredential:({login,password})=>login==="julie"&&password==="demo"?{accountId:"account-2",credentialRevision:0}:null});return {client,scan:createScanServiceV1({registry,mfcAssetId:x.mfcId,smbClient:client,saved})};};
 const y=bind(x.registry,x.engine);
 const cfg={path:unc,login:"julie",password:"demo"};
 assert.ok(y.client.test(cfg).success);
 const submit=(scan,document)=>scan.submit({destination:"smb",document,config:cfg});
 assert.ok(submit(y.scan,"transversal1.pdf").success);
 modify(x.network,"stop-dc1-trans","dc-01","network.setApplicationService",{service:"ad-ds",enabled:false});
 modify(x.network,"stop-dc2-trans","dc-02","network.setApplicationService",{service:"ad-ds",enabled:false});
 assert.equal(submit(y.scan,"transversal2.pdf").code,"smb_domain_controller_unavailable");
 assert.equal(x.engine.exportState().files.filter(f=>f.name==="transversal2.pdf").length,0);
 const registry=restoreAssetRegistry(x.registry.exportState()),network=restoreEngine(x.networkScenario,x.network.exportState());
 const restored=createR2D3IdentityIntegration({identityModule,scenario:x.scenario,savedState:x.engine.exportState(),assetRegistry:registry,networkEngine:network,assetToNetworkId:x.assetToNetworkId,assetKinds:x.assetKinds});
 const z=bind(registry,restored.engine,y.scan.exportState());
 assert.deepEqual(z.scan.exportState(),y.scan.exportState());
 modify(network,"start-dc2-trans","dc-02","network.setApplicationService",{service:"ad-ds",enabled:true});
 assert.ok(submit(z.scan,"transversal2.pdf").success);
 assert.equal(restored.engine.exportState().files.filter(f=>f.name==="transversal1.pdf").length,1);
 assert.equal(restored.engine.exportState().files.filter(f=>f.name==="transversal2.pdf").length,1);
});

import {createAssembly} from "../src/assembly-v1.js";
import {createAssemblyIdentityIntegration,createAssemblyIdentityHost} from "../src/assembly-identity-host-v1.js";
test("A3.4a : vrai Identity Access sur parc assemblé, interfaces explicites, services et incidents",()=>{
 const registry=createAssetRegistry(),ok=r=>assert.equal(r.success,true,JSON.stringify(r));
 const p=registry.createProfile("Ordinateur").profile;
 ok(registry.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:2}));
 const swp=registry.createProfile("Switch simple").profile;
 ok(registry.addPortGroup(swp.id,{type:"ethernet-rj45",prefix:"P",start:1,count:8}));
 ok(registry.setProfileNetworkCapability(swp.id,"ethernet-switching",true));
 const sw=registry.createAsset(swp.id,{name:"SW"}).asset;
 const mp=installColorMfcProfile(registry).profile;
 const assets=[...names.map(name=>registry.createAsset(p.id,{name}).asset),registry.createAsset(mp.id,{name:"MFC01"}).asset];
 const ports=assets.map(a=>a.ports.find(p=>p.type==="ethernet-rj45"));
 const cables=assets.map((a,i)=>{
  ok(registry.setAssetInterfaceIpv4(a.id,ports[i].id,{mode:"static",status:"connected",address:"192.168.10."+(20+i),prefix:24,gateway:null,dns:[]}));
  const c=registry.createCable().cable;ok(registry.connectCableEnd(c.id,0,ports[i].id));ok(registry.connectCableEnd(c.id,1,sw.ports[i].id));return c;
 });
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a34a",scenarioVersion:"1",registry:registry.exportState()};
 let h=createAssembly({scenario}),n=0;
 const cmd=(type,targetId,params)=>{const r=h.dispatch({commandVersion:1,id:"a34-"+(++n),type,targetId,params});assert.equal(r.status,"applied",JSON.stringify(r));return r;};
 const service=(i,service,enabled)=>cmd("network.setApplicationService",assets[i].id,{portId:ports[i].id,service,enabled});
 const machines=assets.map((a,i)=>({assetId:a.id,portId:ports[i].id,kind:i<2?"computer":i===5?"mfc":"server"}));
 let raw=JSON.stringify(identityTemplate);for(let i=0;i<templateIds.length;i++)raw=raw.replaceAll('"'+templateIds[i]+'"','"'+assets[i].id+'"');
 const identityScenario=JSON.parse(raw);
 const bind=savedState=>createAssemblyIdentityIntegration({assembly:h,machines,identityModule,scenario:identityScenario,savedState});
 let {host,engine}=bind();
 const request={type:"smb.clientEvaluateAccess",sourceMachineId:assets[5].id,credentialAccountId:"account-2",credentialRevision:0,shareId:"share-1",operation:"write"};
 assert.equal(h.query({type:"network.ping",sourceId:assets[5].id,sourcePortId:ports[5].id,targetId:assets[2].id,targetPortId:ports[2].id}).success,true);
 assert.equal(host.getServiceStatus(assets[2].id,"smb").status,"unknown");
 assert.equal(host.getReachability(assets[5].id,assets[2].id,"smb").status,"unknown");
 service(2,"smb",true);service(3,"ad-ds",true);service(4,"ad-ds",true);
 assert.equal(engine.query(request).success,true,JSON.stringify(engine.query(request)));
 const before=engine.exportState();
 cmd("cable.detach",cables[2].id,{end:1});assert.equal(host.getServiceStatus(assets[2].id,"smb").status,"available");assert.equal(engine.query(request).code,"server_unreachable");
 cmd("cable.attach",cables[2].id,{end:1,portId:sw.ports[2].id});assert.equal(engine.query(request).success,true);
 service(2,"smb",false);assert.equal(engine.query(request).code,"service_unavailable");service(2,"smb",true);
 service(3,"ad-ds",false);assert.equal(engine.query({type:"domain.status",sourceMachineId:assets[0].id}).data.controllerAssetId,assets[4].id);
 cmd("cable.detach",cables[4].id,{end:1});assert.equal(engine.query(request).code,"domain_controller_unavailable");
 cmd("cable.attach",cables[4].id,{end:1,portId:sw.ports[4].id});assert.equal(engine.query(request).success,true);
 assert.deepEqual(engine.exportState(),before);
 const wrong=machines.map((m,i)=>i===2?{...m,portId:assets[2].ports.filter(p=>p.type==="ethernet-rj45")[1].id}:m);
 const alternative=createAssemblyIdentityHost({assembly:h,machines:wrong});
 assert.equal(alternative.getServiceStatus(assets[2].id,"smb").status,"unknown");
 assert.notEqual(alternative.getReachability(assets[5].id,assets[2].id,"smb").status,"reachable");
 assert.throws(()=>createAssemblyIdentityHost({assembly:h,machines:[...machines,machines[0]]}));
 assert.throws(()=>createAssemblyIdentityHost({assembly:h,machines:[{...machines[0],portId:"absent"}]}));
 const saved=h.exportState();h=createAssembly({scenario,savedState:JSON.parse(JSON.stringify(saved))});
 ({host,engine}=bind(before));assert.deepEqual(h.exportState(),saved);assert.deepEqual(engine.exportState(),before);
 assert.equal(engine.query(request).success,true);
 assert.equal(host.getSimulationTime().value,h.query({type:"network.snapshot"}).state.simulationClock);
});

// A3.4b : composition effective, pas de moteur ni d'observateur factice.
test("A3.4b : deux MFC, sessions isolées, dépôt atomique, droits, incidents et V6",()=>{
 const registry=createAssetRegistry(),ok=r=>assert.equal(r.success,true,JSON.stringify(r));
 const p=registry.createProfile("Ordinateur").profile;
 ok(registry.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 const swp=registry.createProfile("Switch simple").profile;
 ok(registry.addPortGroup(swp.id,{type:"ethernet-rj45",prefix:"P",start:1,count:8}));
 ok(registry.setProfileNetworkCapability(swp.id,"ethernet-switching",true));
 const sw=registry.createAsset(swp.id,{name:"SW"}).asset,mp=installColorMfcProfile(registry).profile;
 const assets=[...names.map(name=>registry.createAsset(p.id,{name}).asset),...["MFC01","MFC02"].map(name=>registry.createAsset(mp.id,{name}).asset)];
 const ports=assets.map(a=>a.ports.find(p=>p.type==="ethernet-rj45"));
 const cables=assets.map((a,i)=>{
  ok(registry.setAssetInterfaceIpv4(a.id,ports[i].id,{mode:"static",status:"connected",address:"192.168.10."+(20+i),prefix:24,gateway:null,dns:[]}));
  const c=registry.createCable().cable;ok(registry.connectCableEnd(c.id,0,ports[i].id));ok(registry.connectCableEnd(c.id,1,sw.ports[i].id));return c;
 });
 let raw=JSON.stringify(identityTemplate);for(let i=0;i<templateIds.length;i++)raw=raw.replaceAll('"'+templateIds[i]+'"','"'+assets[i].id+'"');
 const native=JSON.parse(raw);
 // Session administrative native sur le serveur, nécessaire aux mutations NTFS locales.
 native.state.sessions.push({id:"session-2",machineId:assets[2].id,accountId:"account-1",kind:"domain",active:true,profileId:"profile-2",mappedDrives:[]});
 native.state.profiles.push({id:"profile-2",machineId:assets[2].id,accountId:"account-1"});
 native.state.nextIds.session=Math.max(native.state.nextIds.session??0,2);
 native.state.nextIds.profile=Math.max(native.state.nextIds.profile??0,2);
 // A3.4d.3 : sessions de recette natives explicites (pas d'ouverture de session Windows en A3).
 for(const [i,machineId,accountId,kind,active] of [[3,assets[2].id,"account-2","domain",true],[4,assets[2].id,"account-5","local",true],[5,assets[1].id,"account-2","domain",true],[6,assets[0].id,"account-3","local",true],[7,assets[2].id,"account-2","domain",false]]){
  const existing=native.state.profiles.find(p=>p.machineId===machineId&&p.accountId===accountId);
  const profileId=existing?.id??"profile-"+i;
  if(!existing)native.state.profiles.push({id:profileId,machineId,accountId});
  native.state.sessions.push({id:"session-"+i,machineId,accountId,kind,active,profileId,mappedDrives:[]});
 }
 native.state.nextIds.session=7;native.state.nextIds.profile=6;

 const sep=String.fromCharCode(92),path=sep+sep+"SRV-FICHIERS"+sep+"Comptabilite",login="CYBERNET"+sep+"julie";
 const m1=assets[5].id,m2=assets[6].id;
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a34b",scenarioVersion:"1",registry:registry.exportState(),storage:{spaces:[]},identity:{scenario:native,machines:assets.map((a,i)=>({assetId:a.id,portId:ports[i].id,kind:i<2?"computer":i<5?"server":"mfc"})),servers:{"SRV-FICHIERS":assets[2].id},scanPaths:{[m1]:[path],[m2]:[path]}}};
 const password="fictif-test-a34b";
 const resolveSmbCredential=p=>p.login===login&&p.password===password?{accountId:"account-2",credentialRevision:0}:null;
 const create=savedState=>createAssembly({scenario,savedState,identityModule,resolveSmbCredential});
 let h=create(),n=0;
 const cmd=(type,targetId,params)=>h.dispatch({commandVersion:1,id:"b-"+(++n),type,targetId,params});
 const apply=(type,targetId,params)=>{const r=cmd(type,targetId,params);assert.equal(r.status,"applied",JSON.stringify(r));return r.result;};
 const service=(i,service,enabled)=>ok(apply("network.setApplicationService",assets[i].id,{portId:ports[i].id,service,enabled}));
 const auth=(id,pw=password)=>apply("scan.smb.authenticate",id,{server:"SRV-FICHIERS",login,password:pw});
 const status=id=>h.query({type:"scan.smb.status",targetId:id});
 const scan=(id,document)=>apply("scan.submit",id,{destination:"smb",path,document});
 const files=()=>h.exportState().modules.identity.files;
 const count=name=>files().filter(f=>f.name===name).length;
 const journal=id=>h.query({type:"scan.attempts",targetId:id}).attempts;
 const pristine=h.exportState();assert.equal(pristine.schemaVersion,6);
 const old=structuredClone(pristine);old.schemaVersion=5;delete old.modules.identity;delete old.modules.smb;
 assert.deepEqual(create(old).exportState(),pristine);
 assert.equal(auth(m1,"incorrect").success,false);
 service(2,"smb",true);service(3,"ad-ds",true);service(4,"ad-ds",true);
 ok(auth(m1));assert.equal(status(m1).identity.accountId,"account-2");assert.deepEqual(status(m1).paths,[path]);assert.equal(status(m2).identity,null);assert.equal(status(m1).server,"SRV-FICHIERS");assert.equal(status(m2).server,null);
 assert.equal(scan(m2,"sans-session.pdf").success,false);assert.equal(count("sans-session.pdf"),0);
 let seen=false;const unsub=h.subscribe(e=>{if(e.type==="scan.submit"){seen=count("julie.pdf")===1&&journal(m1).some(a=>a.document==="julie.pdf"&&a.status==="termine");}});
 ok(scan(m1,"julie.pdf"));unsub();assert.equal(seen,true);assert.equal(count("julie.pdf"),1);
 assert.equal(journal(m1).at(-1).author.accountId,"account-2");assert.equal(scan(m1,"julie.pdf").success,false);assert.equal(count("julie.pdf"),1);
 ok(auth(m2));ok(scan(m2,"second.pdf"));assert.equal(count("second.pdf"),1);
 service(2,"smb",false);assert.deepEqual(status(m1).paths,[]);assert.equal(status(m1).identity.accountId,"account-2");
 assert.equal(scan(m1,"panne.pdf").code,"smb_service_unavailable");assert.equal(count("panne.pdf"),0);
 service(2,"smb",true);assert.deepEqual(status(m1).paths,[path]);
 ok(apply("cable.detach",cables[5].id,{end:1}));assert.equal(scan(m1,"coupure.pdf").code,"smb_server_unreachable");assert.equal(count("coupure.pdf"),0);
 ok(apply("cable.attach",cables[5].id,{end:1,portId:sw.ports[5].id}));ok(scan(m1,"coupure.pdf"));
 service(3,"ad-ds",false);service(4,"ad-ds",false);assert.equal(scan(m2,"dc.pdf").code,"smb_domain_controller_unavailable");assert.equal(count("dc.pdf"),0);
 service(4,"ad-ds",true);ok(scan(m2,"dc.pdf"));
 // A3.4d.2 : animation historique, horloge déterministe et coordinateur réel.
 service(3,"ad-ds",true);
 let clock=0,timers=[];
 const progress=createScanProgress({now:()=>clock,schedule:(fn,delay)=>{timers.push({fn,at:clock+delay});return timers.length;},cancel:()=>{}});
 const advance=to=>{while(timers.length&&timers[0].at<=to){const task=timers.shift();clock=task.at;task.fn();}clock=to;};
 const name="incident-animation.pdf",oldAttempts=journal(m1).length;
 assert.equal(progress.start(()=>scan(m1,name)),true);advance(400);
 assert.equal(progress.getState().phase,"running");assert.ok(progress.getState().percent>0);assert.equal(count(name),0);assert.equal(journal(m1).length,oldAttempts);
 ok(apply("cable.detach",cables[5].id,{end:0}));
 assert.equal(status(m1).identity.accountId,"account-2");assert.deepEqual(status(m1).paths,[]);assert.deepEqual(status(m2).paths,[path]);
 const nativeBeforeFailure=h.exportState().modules.identity;
 advance(3000);assert.equal(progress.getState().phase,"error");assert.equal(count(name),0);assert.deepEqual(h.exportState().modules.identity,nativeBeforeFailure);
 assert.equal(journal(m1).length,oldAttempts+1);assert.equal(journal(m1).at(-1).code,"smb_server_unreachable");assert.equal(journal(m1).at(-1).author.accountId,"account-2");
 ok(scan(m2,"autre-mfc-pendant-coupure.pdf"));assert.equal(count("autre-mfc-pendant-coupure.pdf"),1);
 ok(apply("cable.attach",cables[5].id,{end:0,portId:ports[5].id}));assert.deepEqual(status(m1).paths,[path]);assert.equal(status(m1).identity.accountId,"account-2");
 assert.equal(progress.start(()=>scan(m1,name)),true);advance(6000);assert.equal(progress.getState().phase,"success");assert.equal(count(name),1);
 assert.deepEqual(journal(m1).slice(oldAttempts).map(a=>[a.document,a.status,a.author.accountId]),[[name,"erreur","account-2"],[name,"termine","account-2"]]);
 const permission=level=>apply("identity.command","identity",{request:{type:"share.setPermission",actorSessionId:"session-1",params:{shareId:"share-1",principalId:"group-2",level}}});
 const ntfs=level=>apply("identity.command","identity",{request:{type:"ntfs.setPermission",actorSessionId:"session-2",params:{folderId:"folder-2",principalId:"group-2",level,inheritable:true}}});
 // A3.4d.3 : consultation effective du document déposé et droits réseau natifs.
 const deposited=files().find(f=>f.name==="julie.pdf");assert.ok(deposited);
 const identityQuery=request=>h.query({type:"identity.query",request});
 const read=sessionId=>identityQuery({type:"file.read",sessionId,fileId:deposited.id});
 const access=(sessionId,operation="read")=>identityQuery({type:"access.evaluateSmb",sessionId,shareId:"share-1",operation});
 const noLeak=(r,code)=>{assert.equal(r.success,false,JSON.stringify(r));assert.equal(r.code,code);const json=JSON.stringify(r);for(const value of [deposited.name,deposited.content])assert.equal(json.includes(value),false);assert.equal(r.data?.file,undefined);};
 const beforeRead=h.exportState();assert.deepEqual(read("session-3").data.file,deposited);assert.equal(read("session-3").success,true);
 noLeak(read("session-4"),"ntfs_insufficient_permission");
 noLeak(read("session-5"),"file_not_found");
 noLeak(read("session-7"),"actor_session_invalid");noLeak(read("missing"),"actor_session_invalid");
 assert.equal(identityQuery({type:"file.list"}).code,"unsupported_query");
 assert.equal(access("session-5").success,true);noLeak(access("session-6"),"identity_not_recognized");
 noLeak(access("missing"),"actor_session_invalid");assert.deepEqual(h.exportState(),beforeRead);
 ok(permission("read"));assert.equal(access("session-5").success,true);noLeak(access("session-5","write"),"share_insufficient_permission");ok(permission("write"));
 ok(ntfs("read"));assert.equal(read("session-3").success,true);assert.equal(access("session-5").success,true);noLeak(access("session-5","write"),"ntfs_insufficient_permission");ok(ntfs("write"));
 ok(apply("identity.command","identity",{request:{type:"share.removePermission",actorSessionId:"session-1",params:{shareId:"share-1",principalId:"group-2"}}}));
 noLeak(access("session-5"),"share_insufficient_permission");assert.equal(read("session-3").success,true);ok(permission("write"));
 // Retirer d'abord le droit explicite, puis le droit hérité de lecture : pas de refus fictif.
 const removeNtfs=folderId=>apply("identity.command","identity",{request:{type:"ntfs.removePermission",actorSessionId:"session-2",params:{folderId,principalId:"group-2",source:"explicit"}}});
 ok(removeNtfs("folder-2"));assert.equal(read("session-3").success,true);assert.equal(access("session-5").success,true);
 ok(removeNtfs("folder-1"));noLeak(read("session-3"),"ntfs_insufficient_permission");noLeak(access("session-5"),"ntfs_insufficient_permission");
 ok(apply("identity.command","identity",{request:{type:"ntfs.setPermission",actorSessionId:"session-2",params:{folderId:"folder-1",principalId:"group-2",level:"read",inheritable:true}}}));
 ok(ntfs("write"));assert.equal(read("session-3").success,true);assert.equal(access("session-5").success,true);

 service(2,"smb",false);noLeak(access("session-5"),"service_unavailable");assert.equal(read("session-3").success,true);service(2,"smb",true);
 ok(apply("cable.detach",cables[1].id,{end:0}));noLeak(access("session-5"),"server_unreachable");ok(apply("cable.attach",cables[1].id,{end:0,portId:ports[1].id}));assert.equal(access("session-5").success,true);

 const assertSessions=paths=>{for(const id of [m1,m2]){assert.equal(status(id).identity.accountId,"account-2");assert.deepEqual(status(id).paths,paths);}};
 const denied=(id,name,code)=>{
  const before=h.exportState().modules.identity,oldJournal=journal(id).length;
  const r=scan(id,name);assert.equal(r.success,false);assert.equal(r.code,code);assert.equal(count(name),0);
  assert.deepEqual(h.exportState().modules.identity,before);
  assert.equal(journal(id).length,oldJournal+1);assert.equal(journal(id).at(-1).author.accountId,"account-2");assert.equal(journal(id).at(-1).code,code);
 };
 // SMB lecture seule, NTFS écriture : le partage limite effectivement le dépôt.
 ok(permission("read"));assertSessions([]);
 denied(m1,"droits-smb.pdf","smb_share_insufficient_permission");
 denied(m2,"droits-smb-mfc2.pdf","smb_share_insufficient_permission");
 ok(permission("write"));assertSessions([path]);ok(scan(m1,"droits-smb.pdf"));assert.equal(count("droits-smb.pdf"),1);
 // SMB écriture, NTFS lecture seule : le droit local limite le dépôt.
 ok(ntfs("read"));assertSessions([]);
 denied(m1,"droits-ntfs.pdf","smb_ntfs_insufficient_permission");
 denied(m2,"droits-ntfs-mfc2.pdf","smb_ntfs_insufficient_permission");
 ok(ntfs("write"));assertSessions([path]);ok(scan(m2,"droits-ntfs.pdf"));assert.equal(count("droits-ntfs.pdf"),1);
 // Les deux couches sont indépendantes : restaurer seulement SMB ne suffit pas.
 ok(permission("read"));ok(ntfs("read"));ok(permission("write"));assertSessions([]);
 denied(m1,"droits-cumules.pdf","smb_ntfs_insufficient_permission");
 ok(ntfs("write"));assertSessions([path]);ok(scan(m1,"droits-cumules.pdf"));assert.equal(count("droits-cumules.pdf"),1);
 // Le moteur natif décide de l'autorité administrative ; pas de contournement.
 const rejected=cmd("identity.command","identity",{request:{type:"share.setPermission",actorSessionId:"missing",params:{shareId:"share-1",principalId:"group-2",level:"read"}}});assert.equal(rejected.status,"rejected");
 ok(apply("scan.smb.disconnect",m1,{}));assert.equal(status(m1).identity,null);assert.equal(status(m2).identity.accountId,"account-2");assert.equal(status(m1).server,null);assert.equal(status(m2).server,"SRV-FICHIERS");
 const saved=h.exportState();assert.equal(JSON.stringify(saved).includes(password),false);assert.deepEqual(saved.modules.storage,pristine.modules.storage);
 h=create(JSON.parse(JSON.stringify(saved)));assert.deepEqual(h.exportState(),saved);assert.equal(status(m1).identity,null);assert.equal(status(m2).identity,null);assert.equal(status(m1).server,null);assert.equal(status(m2).server,null);
 assert.deepEqual(read("session-3").data.file,deposited);noLeak(read("session-4"),"ntfs_insufficient_permission");assert.equal(access("session-5").success,true);
 assert.equal(count("julie.pdf"),1);assert.equal(count("second.pdf"),1);assert.equal(journal(m1).filter(a=>a.document==="julie.pdf").length,2);
 ok(auth(m1));ok(scan(m1,"reprise.pdf"));assert.equal(count("reprise.pdf"),1);
 for(const mutate of [s=>delete s.modules.identity,s=>delete s.modules.smb,s=>s.modules.smb[m1]=[path,path],s=>s.modules.smb.session={password},s=>s.modules.identity.secret=password]){
  const bad=structuredClone(saved);mutate(bad);assert.throws(()=>create(bad));
 }
 // A3.4d.4 : refus strict des champs imprévus, sans divulgation ni publication.
 const secret="secret-injecte-A34d4";
 const mutations=[
  s=>s.password=secret,s=>s.modules.password=secret,s=>s.modules.identity.password=secret,
  s=>s.modules.identity.nextIds.password=1,s=>s.modules.identity.domain.password=secret,
  s=>s.modules.identity.machineMemberships[0].password=secret,
  s=>s.modules.identity.organizationalUnits[0].password=secret,
  s=>s.modules.identity.accounts[0].password=secret,
  s=>s.modules.identity.accounts[0].displayName={password:secret},
  s=>s.modules.identity.groups[0].password=secret,
  s=>s.modules.identity.groupMemberships[0].password=secret,
  s=>s.modules.identity.administratorAssignments[0].password=secret,
  s=>s.modules.identity.folders[0].password=secret,
  s=>s.modules.identity.folders[0].acl[0].password=secret,
  s=>s.modules.identity.files[0].password=secret,
  s=>s.modules.identity.shares[0].password=secret,
  s=>s.modules.identity.shares[0].acl[0].password=secret,
  s=>s.modules.identity.sessions[0].password=secret,
  s=>s.modules.identity.sessions[0].mappedDrives=[{letter:"P",shareId:"share-1",password:secret}],
  s=>s.modules.identity.profiles[0].password=secret,
  s=>s.modules.identity.driveMappingRules[0].password=secret,
  s=>s.modules.smb[m1]=[{path,password:secret}],
  s=>s.modules.smb.session={password:secret},
  s=>s.modules.scan[m1].password=secret,
  s=>s.modules.scan[m1].attempts[0].password=secret,
  s=>s.modules.scan[m1].attempts[0].author.password=secret,
  s=>s.modules.scan[m1].attempts[0].timestamp={password:secret},
  s=>s.modules.identity.files[0].folderId="missing-folder",
  s=>s.modules.identity.sessions[0].profileId="missing-profile",
  s=>s.modules.scan[m1].mfcAssetId=m2
 ];
 const activeBefore=h.exportState(),sessionBefore=status(m1);
 for(const [index,mutate] of mutations.entries()){
  const bad=structuredClone(activeBefore);mutate(bad);
  assert.throws(()=>create(bad),e=>!String(e.message).includes(secret),"mutation "+index);
  assert.deepEqual(h.exportState(),activeBefore);assert.deepEqual(status(m1),sessionBefore);
 }
 // Une valeur textuelle légitime n'est pas assimilée à une propriété secrète.
 const legitimate=structuredClone(activeBefore);
 legitimate.modules.identity.files[0].content="Exemple pédagogique : password, secret, token.";
 assert.deepEqual(create(legitimate).exportState(),legitimate);
 assert.deepEqual(create(activeBefore).exportState(),activeBefore);
 const before=h.exportState();assert.equal(cmd("scan.submit",m1,{destination:"smb",document:"invalid",path}).status,"rejected");assert.deepEqual(h.exportState(),before);
});

test("A4.2 : sessions et administration via le coordinateur assemblé",()=>{
 const registry=createAssetRegistry(),ok=r=>assert.equal(r.success,true,JSON.stringify(r));
 const p=registry.createProfile("Ordinateur").profile;
 ok(registry.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 const swp=registry.createProfile("Switch simple").profile;
 ok(registry.addPortGroup(swp.id,{type:"ethernet-rj45",prefix:"P",start:1,count:8}));
 ok(registry.setProfileNetworkCapability(swp.id,"ethernet-switching",true));
 const sw=registry.createAsset(swp.id,{name:"SW"}).asset,mp=installColorMfcProfile(registry).profile;
 const assets=[...names.map(name=>registry.createAsset(p.id,{name}).asset),...["MFC01","MFC02"].map(name=>registry.createAsset(mp.id,{name}).asset)];
 const ports=assets.map(a=>a.ports.find(p=>p.type==="ethernet-rj45"));
 const cables=assets.map((a,i)=>{
  ok(registry.setAssetInterfaceIpv4(a.id,ports[i].id,{mode:"static",status:"connected",address:"192.168.10."+(20+i),prefix:24,gateway:null,dns:[]}));
  const c=registry.createCable().cable;ok(registry.connectCableEnd(c.id,0,ports[i].id));ok(registry.connectCableEnd(c.id,1,sw.ports[i].id));return c;
 });
 let raw=JSON.stringify(identityTemplate);for(let i=0;i<templateIds.length;i++)raw=raw.replaceAll('"'+templateIds[i]+'"','"'+assets[i].id+'"');
 const native=JSON.parse(raw);

 const machines=assets.map((a,i)=>({assetId:a.id,portId:ports[i].id,kind:i<2?"computer":i<5?"server":"mfc"}));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a42",scenarioVersion:"1",registry:registry.exportState(),storage:{spaces:[]},identity:{scenario:native,machines,servers:{"SRV-FICHIERS":assets[2].id},scanPaths:Object.fromEntries(assets.slice(5).map(a=>[a.id,[]]))}};
 const settings={scenario,identityModule,resolveSmbCredential:()=>null};
 let h=createAssembly(settings),n=0;
 const dispatch=(type,targetId,params)=>h.dispatch({commandVersion:1,id:"a42-"+(++n),type,targetId,params});
 const command=(type,params,actorSessionId)=>dispatch("identity.command","identity",{request:{type,params,...(actorSessionId?{actorSessionId}:{})}});
 const accepted=(type,params,actor)=>{const r=command(type,params,actor);assert.equal(r.status,"applied",JSON.stringify(r));assert.equal(r.result.success,true);return r.result.data;};
 const denied=(type,params,actor,code)=>{const before=h.exportState();const r=command(type,params,actor);assert.notEqual(r.status,"applied",JSON.stringify(r));assert.equal(r.code,code);assert.deepEqual(h.exportState(),before);};
 const q=request=>h.query({type:"identity.query",request});
 const open=(i,accountId,credentialRevision=0)=>accepted("session.open",{machineId:assets[i].id,accountId,credentialRevision}).session;
 const service=(i,enabled)=>assert.equal(dispatch("network.setApplicationService",assets[i].id,{portId:ports[i].id,service:"ad-ds",enabled}).status,"applied");
 service(3,true);service(4,true);
 const j1=open(0,"account-2"),j2=open(1,"account-2");
 assert.notEqual(j1.profileId,j2.profileId);assert.deepEqual(j1.mappedDrives,[{letter:"S",shareId:"share-1"}]);
 assert.equal(q({type:"session.profile",sessionId:j2.id}).data.profile.machineId,assets[1].id);
 assert.equal(q({type:"session.list",machineId:assets[1].id}).data.items.every(s=>s.machineId===assets[1].id),true);
 denied("session.open",{machineId:assets[1].id,accountId:"account-3",credentialRevision:0},null,"identity_not_recognized");
 const l1=open(0,"account-3"),l2=open(1,"account-4");assert.notEqual(l1.accountId,l2.accountId);
 denied("account.create",{kind:"domain",ownerId:"domain-1",login:"sophie"},j1.id,"administrator_required");
 const created=accepted("account.create",{kind:"domain",ownerId:"domain-1",login:"sophie"},"session-1").account;
 const group=accepted("group.create",{kind:"domain-global",ownerId:"domain-1",name:"GG_TestA4"},"session-1").group;
 accepted("group.addMember",{groupId:group.id,memberType:"account",memberId:created.id},"session-1");
 assert.ok(q({type:"group.members",groupId:group.id}).data.members.some(m=>m.memberId===created.id));
 const ou=accepted("ou.create",{name:"TestA4"},"session-1").ou;
 accepted("ou.assignObject",{kind:"account",objectId:created.id,ouId:ou.id},"session-1");
 assert.equal(q({type:"account.list"}).data.items.find(a=>a.id===created.id).ouId,ou.id);
 accepted("account.resetCredential",{accountId:created.id},"session-1");
 denied("session.open",{machineId:assets[0].id,accountId:created.id,credentialRevision:0},null,"credential_rejected");
 const sophie=open(0,created.id,1);
 accepted("session.close",{sessionId:sophie.id},sophie.id);
 service(3,false);assert.equal(q({type:"domain.status",sourceMachineId:assets[0].id}).data.controllerAssetId,assets[4].id);
 service(4,false);
 denied("session.open",{machineId:assets[1].id,accountId:"account-2"},null,"domain_controller_unavailable");
 assert.ok(q({type:"session.list",machineId:assets[1].id}).data.items.find(s=>s.id===j2.id).active);
 service(4,true);const reopened=open(1,"account-2");assert.equal(reopened.profileId,j2.profileId);
 const saved=h.exportState();h=createAssembly({...settings,savedState:saved});assert.deepEqual(h.exportState(),saved);
 assert.equal(q({type:"session.profile",sessionId:reopened.id}).data.profile.id,j2.profileId);
});

for(const [medium,pcMedium,mfcMedium] of mediaCases)test("A4.3 : dossiers et fichiers SMB natifs, droits, panne et reprise — "+medium,()=>{
 const registry=createAssetRegistry(),ok=r=>assert.equal(r.success,true,JSON.stringify(r));
 const p=registry.createProfile("Ordinateur").profile;
 ok(registry.addPortGroup(p.id,{type:pcMedium,prefix:"LAN",start:1,count:1}));
 const swp=registry.createProfile("Switch simple").profile;
 addTestSwitchPorts(registry,swp,[...names.map(()=>pcMedium),mfcMedium,mfcMedium]);
 ok(registry.setProfileNetworkCapability(swp.id,"ethernet-switching",true));
 const sw=registry.createAsset(swp.id,{name:"SW"}).asset,mp=usePrinterMedium(registry,installColorMfcProfile(registry).profile,mfcMedium);
 const assets=[...names.map(name=>registry.createAsset(p.id,{name}).asset),...["MFC01","MFC02"].map(name=>registry.createAsset(mp.id,{name}).asset)];
 const ports=assets.map(a=>a.ports[0]);
 const cables=assets.map((a,i)=>{
  ok(registry.setAssetInterfaceIpv4(a.id,ports[i].id,{mode:"static",status:"connected",address:"192.168.10."+(20+i),prefix:24,gateway:null,dns:[]}));
  return wireTestPorts(registry,ports[i],sw.ports[i]);
 });
 let raw=JSON.stringify(identityTemplate);for(let i=0;i<templateIds.length;i++)raw=raw.replaceAll('"'+templateIds[i]+'"','"'+assets[i].id+'"');
 const native=JSON.parse(raw);

 const machines=assets.map((a,i)=>({assetId:a.id,portId:ports[i].id,kind:i<2?"computer":i<5?"server":"mfc"}));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a42",scenarioVersion:"1",registry:registry.exportState(),storage:{spaces:[]},identity:{scenario:native,machines,servers:{"SRV-FICHIERS":assets[2].id},scanPaths:Object.fromEntries(assets.slice(5).map(a=>[a.id,[]]))}};
 const settings={scenario,identityModule,resolveSmbCredential:()=>null};
 let h=createAssembly(settings),n=0;
 const dispatch=(type,targetId,params)=>h.dispatch({commandVersion:1,id:"a42-"+(++n),type,targetId,params});
 const command=(type,params,actorSessionId)=>dispatch("identity.command","identity",{request:{type,params,...(actorSessionId?{actorSessionId}:{})}});
 const accepted=(type,params,actor)=>{const r=command(type,params,actor);assert.equal(r.status,"applied",JSON.stringify(r));assert.equal(r.result.success,true);return r.result.data;};
 const denied=(type,params,actor,code)=>{const before=h.exportState();const r=command(type,params,actor);assert.notEqual(r.status,"applied",JSON.stringify(r));assert.equal(r.code,code);assert.deepEqual(h.exportState(),before);};
 const q=request=>h.query({type:"identity.query",request});
 const open=(i,accountId,credentialRevision=0)=>accepted("session.open",{machineId:assets[i].id,accountId,credentialRevision}).session;
 const service=(i,enabled)=>assert.equal(dispatch("network.setApplicationService",assets[i].id,{portId:ports[i].id,service:"ad-ds",enabled}).status,"applied");

 service(3,true);service(4,true);
 assert.equal(dispatch("network.setApplicationService",assets[2].id,{portId:ports[2].id,service:"smb",enabled:true}).status,"applied");
 const julie=open(0,"account-2");
 const serverAdmin=open(2,"account-1");
 const common={shareId:"share-1"};
 const browse=folderId=>q({type:"smb.folderBrowse",sessionId:julie.id,...common,folderId});
 const read=fileId=>q({type:"smb.fileRead",sessionId:julie.id,...common,fileId});
 const initial=h.exportState();assert.ok(browse("folder-2").success);assert.deepEqual(h.exportState(),initial);
 const child=accepted("smb.folderCreate",{...common,folderId:"folder-2",name:"A4"},julie.id).folder;
 const file=accepted("smb.fileCreate",{...common,folderId:child.id,name:"a4.txt",content:"Document fictif"},julie.id).file;
 assert.equal(read(file.id).data.file.content,"Document fictif");
 accepted("smb.fileRename",{...common,fileId:file.id,name:"a4-renomme.txt"},julie.id);
 accepted("smb.fileUpdate",{...common,fileId:file.id,content:"Modifie"},julie.id);
 assert.equal(read(file.id).data.file.content,"Modifie");
 assert.equal(read(file.id).data.file.name,"a4-renomme.txt");
 accepted("smb.folderRename",{...common,folderId:child.id,name:"A4-renomme"},julie.id);
 assert.ok(browse("folder-2").data.folders.some(f=>f.id===child.id&&f.name==="A4-renomme"));
 assert.equal(browse("folder-1").code,"folder_outside_share");
 accepted("ntfs.setPermission",{folderId:child.id,principalId:"account-1",level:"admin",inheritable:true},serverAdmin.id);
 accepted("ntfs.disableInheritance",{folderId:child.id,mode:"removeInherited"},serverAdmin.id);
 assert.equal(read(file.id).code,"ntfs_insufficient_permission");
 assert.equal(browse("folder-2").data.folders.some(f=>f.id===child.id),false);
 denied("smb.fileUpdate",{...common,fileId:file.id,content:"Refuse"},julie.id,"ntfs_insufficient_permission");
 accepted("ntfs.enableInheritance",{folderId:child.id},serverAdmin.id);
 assert.equal(read(file.id).data.file.content,"Modifie");
 assert.equal(dispatch("network.setApplicationService",assets[2].id,{portId:ports[2].id,service:"smb",enabled:false}).status,"applied");
 assert.equal(read(file.id).code,"service_unavailable");
 assert.equal(dispatch("network.setApplicationService",assets[2].id,{portId:ports[2].id,service:"smb",enabled:true}).status,"applied");
 assert.equal(read(file.id).data.file.content,"Modifie");
 const saved=h.exportState();h=createAssembly({...settings,savedState:saved});assert.deepEqual(h.exportState(),saved);assert.equal(read(file.id).data.file.content,"Modifie");
 accepted("smb.fileDelete",{...common,fileId:file.id},julie.id);
 accepted("smb.folderDelete",{...common,folderId:child.id},julie.id);
 assert.equal(read(file.id).code,"file_not_found");
});

import {configureRouterPort} from "../src/router-interfaces-v1.js";
import {configureSiteVpn,upsertSiteVpn} from "../src/router-vpn-site-v01.js";
import {configureRemoteVpn} from "../src/router-vpn-remote-v1.js";

for(const mode of ["historique","transit","nomades"])test("AUD-023 / R-VPN-09 : SMB, AD et Outlook natifs · "+mode,()=>{
 const transit=mode!=="historique",nomade=mode==="nomades",pool={network:"10.78.0.0",prefix:29};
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
 const sa=switchOf("SW-A",3),sb=switchOf("SW-B",6);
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
 const email="julie@atelier.test",host="mail.atelier.test";
 const account={id:"audit-mail",email,type:"imap",incomingHost:host,incomingPort:"993",incomingSecurity:"ssl",incomingUsername:email,incomingPassword:"demo-mail",outgoingHost:host,outgoingPort:"587",outgoingSecurity:"starttls",outgoingUsername:email,outgoingPassword:"demo-mail"};
 const pop={...account,id:"audit-pop",email:"pop@atelier.test",type:"pop3",incomingPort:"995",incomingUsername:"pop@atelier.test",outgoingUsername:"pop@atelier.test"};
 const m365={id:"audit-m365",email:"m365@atelier.test",type:"m365",username:"m365@atelier.test",password:"demo-365"};
 const mailAccounts=[account,pop,m365].map(({id,email,type,...settings})=>({email,type,settings}));
 ok(registry.setAssetDnsServerConfig(dns.id,{assetId:dns.id,enabled:true,zones:[{domain:"atelier.test",records:[{name:host,type:"A",value:"192.168.20.50",ttl:120}]}]}));
 let raw=JSON.stringify(identityTemplate);
 for(let i=0;i<templateIds.length;i++)raw=raw.replaceAll('"'+templateIds[i]+'"','"'+assets[i].id+'"');
 const native=JSON.parse(raw);
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"audit-app-vpn",scenarioVersion:"1",registry:registry.exportState(),storage:{spaces:[]},
  identity:{scenario:native,machines:assets.map((x,i)=>({assetId:x.id,portId:port(x).id,kind:i<2?"computer":"server"})),servers:{"SRV-FICHIERS":assets[2].id},scanPaths:{}},
  mail:{outlook:true,servers:[{assetId:mail.id,portId:port(mail).id,hostNames:[host],scenario:{accounts:mailAccounts,messages:[]}}],sources:[],smtpConfig:{},receivers:[{assetId:assets[0].id,portId:port(assets[0]).id,serverId:mail.id,email}]}};
 const build=savedState=>createAssembly({scenario,identityModule,resolveSmbCredential:()=>null,savedState});
 let h=build(),seq=0;
 const dispatch=(type,targetId,params)=>h.dispatch({commandVersion:1,id:"audit-vpn-"+(++seq),type,targetId,params});
 const apply=(...args)=>{const r=dispatch(...args);assert.equal(r.status,"applied",JSON.stringify(r));return ok(r.result);};
 const identity=(type,params,actorSessionId)=>dispatch("identity.command","identity",{request:{type,params,...(actorSessionId?{actorSessionId}:{})}});
 const accepted=(...args)=>{const r=identity(...args);assert.equal(r.status,"applied",JSON.stringify(r));return ok(r.result).data;};
 const q=request=>h.query({type:"identity.query",request});
 const service=(x,service,enabled)=>apply("network.setApplicationService",x.id,{portId:port(x).id,service,enabled});
 const ping=x=>h.query({type:"network.ping",sourceId:assets[0].id,sourcePortId:port(assets[0]).id,targetId:x.id,targetPortId:port(x).id});
 const vpnStatus=x=>h.query({type:"network.vpn.remote.status",clientId:x.id});
 const join=()=>{
  if(!nomade)return;
  for(const [i,username] of ["alice","bob"].entries())apply("network.vpn.remote.connect",assets[i].id,{
   clientPortId:port(assets[i]).id,routerId:a.id,serverAddress:"93.15.10.44",protocol:"udp",port:37114,username,password:"demo"
  });
  assert.notEqual(vpnStatus(assets[0]).session.vpnAddress,vpnStatus(assets[1]).session.vpnAddress);
 };
 join();
 assert.equal(h.query({type:"network.layer2",sourceId:a.id,sourcePortId:port(a).id,targetId:b.id,targetPortId:port(b).id}).success,false);
 service(assets[2],"smb",true);service(assets[3],"ad-ds",true);service(assets[4],"ad-ds",true);
 service(mail,"smtp",true);service(mail,"imap",true);service(mail,"pop3",true);service(mail,"m365",true);
 const domain=()=>q({type:"domain.status",sourceMachineId:assets[0].id});
 assert.equal(ok(domain()).data.directoryAvailable,true);ok(ping(assets[2]));ok(ping(mail));
 const session=accepted("session.open",{machineId:assets[0].id,accountId:"account-2",credentialRevision:0}).session;
 const common={shareId:"share-1"};
 const folder=accepted("smb.folderCreate",{...common,folderId:"folder-2",name:"VPN-AUD"},session.id).folder;
 const file=accepted("smb.fileCreate",{...common,folderId:folder.id,name:"vpn.txt",content:"preuve"},session.id).file;
 const read=()=>q({type:"smb.fileRead",sessionId:session.id,...common,fileId:file.id});
 const outlook=(operation,data={},cfg=account)=>dispatch("outlook.operation",assets[0].id,{sessionId:session.id,account:cfg,operation,data});
 const mailOk=(...args)=>{const r=outlook(...args);assert.equal(r.status,"applied",JSON.stringify(r));return ok(r.result);};
 const messages=()=>h.query({type:"outlook.messages",targetId:assets[0].id,sessionId:session.id,email});
 const savedMail=()=>h.exportState().modules.mail[mail.id];
 assert.equal(read().data.file.content,"preuve");
 assert.notEqual(outlook("validate",{}, {...account,incomingPassword:"incorrect"}).status,"applied");
 mailOk("validate");mailOk("send",{to:email,subject:"Initial",body:"VPN"});
 assert.equal(ok(messages()).messages.length,2);
 const localProfile=()=>ok(h.query({type:"outlook.profile",targetId:assets[0].id,sessionId:session.id})).projection;
 const cache=ok(messages()).messages;
 apply("outlook.profile.save",assets[0].id,{sessionId:session.id,projection:{...localProfile(),cache}});
 assert.deepEqual(localProfile().cache,cache);
 const initialMail=structuredClone(savedMail());
 service(assets[2],"smb",false);ok(ping(assets[2]));assert.equal(read().code,"service_unavailable");service(assets[2],"smb",true);
 service(assets[3],"ad-ds",false);assert.equal(domain().data.controllerAssetId,assets[4].id);
 service(assets[4],"ad-ds",false);assert.notEqual(identity("session.open",{machineId:assets[1].id,accountId:"account-2"}).status,"applied");
 service(assets[4],"ad-ds",true);service(assets[3],"ad-ds",true);
 service(mail,"smtp",false);ok(ping(mail));assert.notEqual(outlook("send",{to:email,subject:"Refus SMTP",body:"VPN"}).status,"applied");ok(messages());service(mail,"smtp",true);
 service(mail,"imap",false);ok(ping(mail));assert.equal(messages().success,false);service(mail,"imap",true);
 assert.deepEqual(savedMail(),initialMail);
 if(nomade){
  const check=ping(assets[2]);assert.equal(check.source.sessionId,vpnStatus(assets[0]).session.sessionId);
  const inverse=h.query({type:"network.pingAddress",sourceId:assets[2].id,sourcePortId:port(assets[2]).id,address:vpnStatus(assets[0]).session.vpnAddress});
  assert.equal(inverse.success,true);assert.equal(inverse.target.assetId,assets[0].id);
 }
 const good=registry.getAsset(b.id).routerConfig;
 const configure=config=>apply("network.admin.configure",b.id,{operation:"setAssetRouterConfig",args:[config]});
 const refuse=()=>{
  const before=h.exportState();
  assert.equal(ping(mail).success,false);
  const unavailable=domain();
  assert.equal(unavailable.success,true); // La consultation du statut réussit, pas l'accès à l'annuaire.
  assert.equal(unavailable.data.directoryAvailable,false);
  assert.equal(unavailable.data.controllerAssetId,null);
  assert.equal(read().success,false);assert.equal(messages().success,false);
  assert.deepEqual(localProfile().cache,cache);
  assert.notEqual(identity("smb.fileUpdate",{...common,fileId:file.id,content:"Refus"},session.id).status,"applied");
  assert.notEqual(outlook("send",{to:email,subject:"Refus VPN",body:"VPN"}).status,"applied");
  assert.deepEqual(h.exportState(),before);
 };
 const tunnelChange=patch=>transit?{...good,siteVpns:good.siteVpns.map(t=>({...t,...patch}))}:{...good,siteVpn:{...good.siteVpn,...patch}};
 configure(tunnelChange({enabled:false}));refuse();
 configure(tunnelChange({sharedKey:"incorrecte"}));refuse();
 configure(good);apply("cable.detach",cutCable.id,{end:1});refuse();
 const saved=h.exportState();h=build(saved);assert.deepEqual(h.exportState(),saved);refuse();
 apply("cable.attach",cutCable.id,{end:1,portId:wb.id});join();
 assert.equal(ok(domain()).data.directoryAvailable,true);assert.equal(read().data.file.content,"preuve");assert.equal(ok(messages()).messages.length,2);
 accepted("smb.fileUpdate",{...common,fileId:file.id,content:"Reprise"},session.id);
 mailOk("send",{to:email,subject:"Reprise",body:"VPN"});
 assert.equal(ok(messages()).messages.length,4);assert.equal(read().data.file.content,"Reprise");
 const final=h.exportState();h=build(final);assert.deepEqual(h.exportState(),final);join();assert.equal(read().data.file.content,"Reprise");assert.equal(ok(messages()).messages.length,4);
 for(const cfg of [pop,m365]){
  mailOk("validate",{},cfg);mailOk("send",{to:cfg.email,subject:cfg.type,body:"VPN"},cfg);
  const list=()=>h.query({type:"outlook.messages",targetId:assets[0].id,sessionId:session.id,email:cfg.email});
  assert.equal(ok(list()).messages.length,2);
  service(mail,cfg.type,false);assert.equal(list().success,false);service(mail,cfg.type,true);
  const before=structuredClone(savedMail());configure(tunnelChange({enabled:false}));
  assert.equal(list().success,false);assert.notEqual(outlook("send",{to:cfg.email,subject:"Refus",body:"VPN"},cfg).status,"applied");
  assert.deepEqual(savedMail(),before);configure(good);assert.equal(ok(list()).messages.length,2);
 }
});
