import {restoreOriginals,describeOriginals,handleOriginals,acquireOriginals,jobDocument,validateAcquisition,validateSeries,checkGlassIndex,acquisitionRefs} from "./scan-originals.js";
import * as canon from "./canon-scan.js";
import {centerConfig,restoreCenter,local,originals,operateCenter,connection,assessment} from "./controlcenter4-v1.js";
import {brotherModel,restoreWeb,parsePrinterIPv4} from "./printer-web-v1.js";
import {fresh,operate,resolvedMode,validDocumentRef,queueHead,restoreSpool} from "./windows-spool-v1.js";
import {empty,editPrinters,restorePrinters,validPort} from "./windows-printers-v1.js";
import {nativeProfileName} from "./profile-kind-v28.js?v=28.1";
import {legacyServer} from "./asset-profiles.js";
import {projectActivePark} from "./archir-core-v1.js";
import {observeArchirIpv4} from "./archir-ipv4-v1.js";
import {observeArchirEthernet} from "./archir-ethernet-v1.js";
/* A1 : composition du parc, sans réimplémenter le registre métier. */
import {restoreAssetRegistry} from "./asset-profiles.js?v=1.3.0";
import {instantiateLibraryAsset,updateModelHardware} from "./network-library-v1.js";
import {projectAssemblyNetwork,interfaceObjectId} from "./assembly-network-projection-v1.js?v=1.3.0";
import {reconcileAssemblyNetwork} from "./assembly-network-reconcile-v1.js?v=1.3.0";
import {createEngine,restoreEngine,ipv4ToInt} from "./r2d3-core.js?v=1.3.0";
import {requestDirectDhcpCandidate,observeDirectDhcp,assemblyDhcpTransport,assemblyLinkLocalDomain} from "./assembly-network-dhcp-v1.js?v=1.3.0";

import {observeWifiAttachment,observeWifiAssociation,connectAssemblyWifi,disconnectAssemblyWifi} from "./assembly-network-wifi-v1.js?v=1.3.0";
import {observeAssemblyLayer2} from "./assembly-network-ethernet-v1.js?v=1.3.0";
import {observeAssemblyConflicts,observeWindowsConflictNotice} from "./assembly-network-conflicts-v1.js?v=1.3.0";
import {adminConfigMethods} from "./assembly-network-admin-v1.js?v=1.3.0";
import {assemblyArpNextHop} from "./assembly-network-arp-v1.js?v=1.0.0";
import {observeAssemblyIp} from "./assembly-network-routing-v1.js?v=1.3.0";
import {observeCellularInternet,assemblyInterfaceIp} from "./assembly-internet-transport-v1.js";
import {publicIpv4} from "./internet-addressing-v1.js";
import {observeAssemblyInternet} from "./assembly-network-internet-v1.js?v=1.3.0";
import {observeAssemblyPat} from "./assembly-network-pat-v1.js?v=1.3.0";
import {createAssemblyVpn} from "./assembly-network-vpn-v1.js?v=1.3.0";

import {createPrintServiceV1} from "./print-service-v1.js";
import {createAssemblyMail,validAssemblySmtpConfig} from "./assembly-mail-v1.js?v=1.4.12&v28=1";
import {createAssemblySmb,validateSmbPaths} from "./assembly-smb-v1.js";
import {createAssemblyCloud} from "./assembly-cloud-v1.js";
import {createScanServiceV1} from "./scan-service-v1.js";
import {createStorageCore} from "./storage-core-v1.js";
import {ensureUsbReserve,renewUsbReserveAfterMount} from "./storage-usb-reserve-v29.js";
import {queryStorageV29,prepareStorageCommandV29} from "./storage-assembly-adapter-v29.js";
import {createVolumeExplorerStorage} from "./storage-explorer-adapter-v2.js";
const copy=v=>JSON.parse(JSON.stringify(v));
const printerTypes=new Set(["Imprimante laser monochrome","Imprimante laser couleur","Photocopieur multifonction laser couleur"]);
const printerIds=(reg,{legacy=false}={})=>reg.listAssets().filter(a=>printerTypes.has(nativeProfileName(reg.getProfile(a.profileId)))&&a.ports.some(p=>["ethernet-rj45","ethernet-fibre",...(legacy?[]:["wifi"])].includes(p.type))).map(a=>a.id);
function printStateFor(reg,previous={}){
 return Object.fromEntries(printerIds(reg).map(id=>[id,createPrintServiceV1({registry:reg,printerAssetId:id,saved:previous[id]}).exportState()]));
}
function publicPrintResult(result){
 const r=copy(result);
 if(r.job?.security)r.job.security={protected:true,released:r.job.security.released};
 return r;
}
const obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const id=v=>typeof v==="string"&&v.trim()===v&&v.length>0;
const rev=v=>Number.isSafeInteger(v)&&v>=0;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
// A3.2 : les volumes locaux restent dans le registre, les supports dans StorageCore.
function storageFor(reg,definition,saved,storageV29=false){
 const config=definition.storage;
 if(!obj(config)||!Array.isArray(config.spaces)||config.spaces.some(s=>s?.type!=="usb")||
    (config.mounts!==undefined&&!Array.isArray(config.mounts)))throw Error("Scénario USB invalide");
 const checkPort=(assetId,portId)=>{
  const a=reg.getAsset(assetId),name=nativeProfileName(reg.getProfile(a?.profileId));
  return ["Ordinateur","Photocopieur multifonction laser couleur"].includes(name)&&
   !!a.ports.find(p=>p.id===portId&&p.type==="usb-a"&&!p.connectedCableIds?.length);
 };
 let native=createStorageCore({spaces:config.spaces,mounts:config.mounts??[],saved,checkPort});
 let state=native.exportState();
 const inventory=spaces=>spaces.map(({id,name,type})=>({id,name,type})).sort((a,b)=>a.id.localeCompare(b.id));
 const initial=inventory(config.spaces),actual=inventory(state.spaces);
 const modern=storageV29&&own(state,"usbReserveId");
 if(modern){
  if(initial.some(s=>!actual.some(a=>a.id===s.id&&a.name===s.name&&a.type===s.type))||
     actual.some(a=>a.type!=="usb"||!initial.some(s=>s.id===a.id)&&(!/^usb-v29-[1-9]\d*$/.test(a.id)||a.name!=="Clé USB "+a.id.slice(8))))throw Error("Inventaire USB incohérent");
 }else if(JSON.stringify(actual)!==JSON.stringify(initial))throw Error("Inventaire USB incohérent");
 if(storageV29){
  state=ensureUsbReserve(state);
  native=createStorageCore({saved:state,checkPort});
 }
 if(state.mounts.some(m=>!checkPort(m.assetId,m.portId)||!/^([D-Z]):$/.test(m.letter)||storageV29&&reg.listVolumeReaders(m.assetId).some(r=>r.letter+":"===m.letter)))throw Error("Montage USB incohérent");
 return createVolumeExplorerStorage({registry:reg,usbStorage:native});
}
const scanIds=reg=>reg.listAssets().filter(a=>nativeProfileName(reg.getProfile(a.profileId))==="Photocopieur multifonction laser couleur").map(a=>a.id);
function scanStateFor(reg,definition,storageState,previous={},storageV29=false){
 if(!own(definition,"storage"))return {};
 const sharedStorage=storageFor(reg,definition,storageState,storageV29);
 return Object.fromEntries(scanIds(reg).map(id=>[id,createScanServiceV1({registry:reg,mfcAssetId:id,sharedStorage,saved:previous[id]}).exportState()]));
}
function validateRegistry(raw){
 if(!obj(raw)||!rev(raw.revision))throw Error("État du registre invalide");
 const registry=restoreAssetRegistry(raw),s=registry.exportState();
 for(const [key,counter,prefix] of [["profiles","nextProfile","profile-"],["assets","nextAsset","asset-"],["places","nextPlace","place-"],["cables","nextCable","cable-"]]){
  const values=s[key];
  if(!Array.isArray(values)||!Number.isSafeInteger(s[counter])||s[counter]<1||
    values.some(v=>!obj(v)||!id(v.id))||new Set(values.map(v=>v.id)).size!==values.length)
   throw Error("Identifiants ou compteur invalides : "+key);
  for(const v of values){
   const n=v.id.startsWith(prefix)?Number(v.id.slice(prefix.length)):NaN;
   if(!Number.isSafeInteger(n)||n<1||n>=s[counter])throw Error("Compteur incohérent : "+key);
  }
 }
 const profiles=new Set(s.profiles.map(p=>p.id));
 if(s.assets.some(a=>!profiles.has(a.profileId)))throw Error("Profil d'actif inconnu");
 const operational=a=>a?.poweredOn===false?{...a,status:'Hors service'}:a;
 return {...registry,getAdministrativeAsset:registry.getAsset,listAdministrativeAssets:registry.listAssets,
  getAsset:id=>operational(registry.getAsset(id)),listAssets:()=>registry.listAssets().map(operational)};
}
// La restauration réseau conserve les identités MAC du registre et refuse
// toute divergence. Les projections préproduction sans MAC ne sont plus migrées.
function restoreAssemblyNetwork(projection,saved,registry,validate,newInternetObjects){
 const next=projection.scenario;
 const sameKeys=(map,list)=>obj(map)&&JSON.stringify(Object.keys(map).sort())===JSON.stringify(list.map(o=>o.id).sort());
 const fibreIds=new Set(projection.mapping.filter(m=>m.medium==="ethernet-fibre").map(m=>m.objectId));
 const priorInternet=newInternetObjects.size?{...next,objects:next.objects.filter(o=>!newInternetObjects.has(o.id))}:next;
 const withoutFibre={...priorInternet,objects:priorInternet.objects.filter(o=>!fibreIds.has(o.id)),
  links:next.links.filter(l=>!l.endpoints.some(e=>fibreIds.has(e.objectId)))};
 const preFibre=fibreIds.size&&sameKeys(saved.objectsById,withoutFibre.objects)&&sameKeys(saved.linksById,withoutFibre.links);
 const prior=preFibre?withoutFibre:priorInternet;
 const mapping=projection.mapping.filter(m=>!preFibre||!fibreIds.has(m.objectId));
 // Un ancien WAN routeur en mode DHCP était projeté comme port d'infrastructure,
 // sans configuration ni bail. La migration n'accepte que cette ancienne forme.
 const preWan=new Set(mapping.filter(m=>{
  const iface=registry.getAsset(m.assetId)?.routerConfig?.interfaces?.[m.portId];
  const old=saved.objectsById?.[m.objectId]?.config;
  return iface?.mode==="dhcp"&&old&&!own(old,"ipv4")&&!own(old,"networkOptions");
 }).map(m=>m.objectId));
 if(!preFibre&&!preWan.size&&!newInternetObjects.size)return restoreEngine(next,saved).exportState();
 const previous={...prior,objects:prior.objects.map(o=>{
  if(!preWan.has(o.id))return o;
  const {ipv4,networkOptions,...config}=o.config;
  return {...o,config};
 })};
 const old=restoreEngine(previous,saved).exportState();
 validate(registry,{...projection,scenario:previous,mapping:mapping.map(m=>preWan.has(m.objectId)?{...m,configurationDeferred:true}:m)},old);
 return reconcileAssemblyNetwork({previousScenario:previous,previousState:old,nextScenario:next});
}
// Adaptation C². La session et les droits sont relus à chaque appel.
// Les objets natifs et les anciennes affectations ne sortent pas de l'assemblage.
function readDomainMachineMemberships(request, {query, machines, profileFor, exportIdentity}) {
 const {sourceMachineId, actorSessionId} = request;
 const deny = code => ({success:false, code});
 if (![sourceMachineId, actorSessionId].every(v => typeof v === "string" && v && v.trim() === v))
  return deny("invalid_query");
 const session = profileFor(sourceMachineId, actorSessionId);
 if (!session?.active || session.machineId !== sourceMachineId || session.id !== actorSessionId)
  return deny("session_invalid");
 const ask = request => query({type:"identity.query", request});
 const state = exportIdentity();
 const actor = state.accounts.find(a => a.id === session.accountId);
 if (!state.domain) return deny("domain_not_configured");
 if (actor?.kind !== "domain" || actor.ownerId !== state.domain.id ||
     !ask({type:"identity.administration", machineId:sourceMachineId, accountId:actor.id,
           reference:{engine:"identity-access", id:actor.id, context:actor.ownerId}}).data?.allowed)
  return deny("administrator_required");
 const status = ask({type:"domain.status", sourceMachineId});
 if (!status.success || !status.data?.directoryAvailable)
  return deny(status.data?.code || status.code || "domain_controller_unavailable");

 const memberships = new Map(state.machineMemberships.map(m => [m.machineId, m]));
 const items = [];
 for (const machineId of new Set(machines.map(m => m.assetId))) {
  // Même périmètre que le sélecteur d'ordinateurs du lot AD.
  if (!ask({type:"identity.machine", machineId}).success) continue;
  const entry = memberships.get(machineId);
  const joined = entry?.joined === true;
  items.push({machineId, joined, ouId:joined ? (entry.ouId ?? null) : null});
 }
 return {success:true, code:"ok", data:{items}};
}

export function createAssembly({scenario,savedState,identityModule,resolveSmbCredential,storageV29=false,getScanActor=()=>null}={}){
 if(!obj(scenario)||scenario.format!=="r2d3-assembly-scenario"||scenario.schemaVersion!==1||
    !id(scenario.scenarioId)||!id(scenario.scenarioVersion)||!obj(scenario.registry))
  throw Error("Scénario assemblé invalide");
 const definition=copy(scenario);
 if(storageV29&&!own(definition,"storage"))definition.storage={spaces:[]};
 let registry=validateRegistry(definition.registry),revision=0;
 const applied=new Set(),listeners=new Set();
 const newInternetObjects=new Set();
 let restoredNetwork,restoredPrint,restoredStorage,restoredScan,printVersion=false,scanVersion=false;
 const storageEnabled=own(definition,"storage"),identityEnabled=own(definition,"identity");
 let restoredIdentity,restoredSmb,restoredMail,restoredSmtp;
 const mailEnabled=own(definition,"mail"),cloudEnabled=own(definition,"cloud");
 let restoredCloud,restoredOutlook;
 const outlookEnabled=mailEnabled&&definition.mail.outlook===true;
 if(outlookEnabled&&!identityEnabled)throw Error("Identity Access requis pour Outlook");
 if(cloudEnabled&&!storageEnabled)throw Error("Stockage partagé requis pour A3.6");
 if(mailEnabled&&!storageEnabled)throw Error("Stockage partagé requis pour A3.5");
 if(identityEnabled&&!storageEnabled)throw Error("Stockage partagé requis pour A3.4");
 if(savedState!==undefined){
  const s=copy(savedState);
  if(!obj(s)||s.format!=="r2d3-assembly-state"||![1,2,3,4,5,6,7,8,9].includes(s.schemaVersion)||
     s.scenarioId!==definition.scenarioId||s.scenarioVersion!==definition.scenarioVersion||
     !rev(s.revision)||!obj(s.modules)||!Array.isArray(s.appliedCommandIds)||
     s.appliedCommandIds.some(x=>!id(x))||new Set(s.appliedCommandIds).size!==s.appliedCommandIds.length||
     s.revision>s.appliedCommandIds.length)
   throw Error("Sauvegarde assemblée incompatible");
  if(s.schemaVersion>=6){
   const exact=(value,keys)=>obj(value)&&Object.keys(value).length===keys.length&&keys.every(k=>own(value,k));
   if(!exact(s,["format","schemaVersion","scenarioId","scenarioVersion","revision","modules","appliedCommandIds"])||
      !exact(s.modules,[...(own(s.modules,"scanOriginals")?["scanOriginals"]:[]),...(own(s.modules,"canonScan")?["canonScan"]:[]),...(own(s.modules,"controlCenter4")?["controlCenter4"]:[]),...(own(s.modules,"printerNoApipa")?["printerNoApipa"]:[]),...(own(s.modules,"windowsSpool")?["windowsSpool"]:[]),...(own(s.modules,"windowsPrinters")?["windowsPrinters"]:[]),"registry","network","print","storage","scan",...(s.schemaVersion===6||identityEnabled?["identity","smb"]:[]),...(s.schemaVersion===7||(s.schemaVersion>=8&&mailEnabled)?["mail","smtp"]:[]),...(s.schemaVersion>=8&&cloudEnabled?["cloud"]:[]),...(s.schemaVersion===9?["outlook"]:[])]))throw Error("Structure de sauvegarde V6 inattendue.");
   if(!obj(s.modules.scan)||Object.values(s.modules.scan).some(v=>!exact(v,["version","mfcAssetId","nextScanId","attempts"])||
      !Array.isArray(v.attempts)||v.attempts.some(a=>!obj(a)||Object.keys(a).some(k=>!["id","document","destination","status","code","message","timestamp","author"].includes(k))||
       (own(a,"timestamp")&&typeof a.timestamp!=="string")||
       (own(a,"author")&&(!exact(a.author,["accountId","label"])||typeof a.author.accountId!=="string"||typeof a.author.label!=="string")))))throw Error("Structure de journal de numérisation V6 inattendue.");
  }
  registry=validateRegistry(s.modules.registry);
  const savedPorts=new Set(s.modules.registry.internet?.ports.map(p=>p.id));
  for(const port of registry.getInternet().ports)
   if(!savedPorts.has(port.id))newInternetObjects.add(port.id+"/internet-dhcp");
  if(s.schemaVersion>=2){
   if(!obj(s.modules.network))throw Error("État réseau manquant");
   restoredNetwork=s.modules.network;
  }else if(own(s.modules,"network"))throw Error("Sauvegarde V1 avec état réseau inattendu");
  if(s.schemaVersion>=3){
   if(!obj(s.modules.print))throw Error("État impression manquant");
   restoredPrint=s.modules.print;printVersion=true;
   const expected=printerIds(registry).sort();
   const actual=JSON.stringify(Object.keys(restoredPrint).sort());
   // Les anciennes sauvegardes ne créaient aucune file pour les imprimantes Wi-Fi seules.
   const legacy=JSON.stringify(printerIds(registry,{legacy:true}).sort());
   if(actual!==JSON.stringify(expected)&&actual!==legacy)throw Error("Instances impression incohérentes");
  }else if(own(s.modules,"print"))throw Error("État impression inattendu");
  if(s.schemaVersion>=4){
   if(!storageEnabled||!obj(s.modules.storage))throw Error("État USB incompatible");
   restoredStorage=s.modules.storage;
  }else if(own(s.modules,"storage"))throw Error("État USB inattendu");
  if(s.schemaVersion===6||(s.schemaVersion>=7&&identityEnabled)){
   if(!identityEnabled||!obj(s.modules.identity)||!obj(s.modules.smb))throw Error("État Identity Access incompatible");
   restoredIdentity=s.modules.identity;restoredSmb=s.modules.smb;
  }else if(own(s.modules,"identity")||own(s.modules,"smb"))throw Error("État Identity Access inattendu");
  if(s.schemaVersion===7||(s.schemaVersion>=8&&mailEnabled)){
   if(!mailEnabled||!obj(s.modules.mail)||!obj(s.modules.smtp))throw Error("État messagerie incompatible");
   restoredMail=s.modules.mail;restoredSmtp=s.modules.smtp;
  }else if(own(s.modules,"mail")||own(s.modules,"smtp"))throw Error("État messagerie inattendu");
  if(s.schemaVersion>=8&&cloudEnabled){if(!cloudEnabled||!obj(s.modules.cloud))throw Error("État Cloud incompatible");restoredCloud=s.modules.cloud;}
  else if(own(s.modules,"cloud")||s.schemaVersion===8)throw Error("État Cloud inattendu");
  if(s.schemaVersion===9){if(!outlookEnabled||!obj(s.modules.outlook))throw Error("État Outlook incompatible");restoredOutlook=s.modules.outlook;}
  if(s.schemaVersion>=5){
   if(!storageEnabled||!obj(s.modules.scan)||JSON.stringify(Object.keys(s.modules.scan).sort())!==JSON.stringify(scanIds(registry).sort())||Object.values(s.modules.scan).some(v=>!obj(v)||v.version!==3||!Array.isArray(v.attempts)||v.attempts.some(a=>!((["usb_key",...(s.schemaVersion>=6&&identityEnabled?["smb"]:[]),...(s.schemaVersion>=7&&mailEnabled?["smtp"]:[]),...(s.schemaVersion>=8&&cloudEnabled?["cloud"]:[])]).includes(a?.destination)))))throw Error("État scan partagé incompatible");
   restoredScan=s.modules.scan;scanVersion=true;
  }else if(own(s.modules,"scan"))throw Error("État scan inattendu");
  revision=s.revision;
  for(const key of s.appliedCommandIds)applied.add(key);
 }
 let projection=projectAssemblyNetwork(registry,definition);
 let network=restoredNetwork===undefined?createEngine(projection.scenario).exportState():restoreAssemblyNetwork(projection,restoredNetwork,registry,validateDirectState,newInternetObjects);
 function mirrorDhcp(assetId,portId,configuration){
  return registry.getAsset(assetId)?.boxConfig?registry.syncBoxWanLease(assetId,portId,configuration):
   registry.setAssetInterfaceIpv4(assetId,portId,configuration);
 }
 function acquireInternet(state,project,commandId,eligible){
  let next=state;
  const fixed=registry.getInternet().ports.length>0;
  const implicit=new Set(registry.listAssets().filter(a=>a.boxConfig?.wanDomain).map(a=>a.boxConfig.ports.wanPortId));
  for(const m of project.mapping){
   if(!eligible(m)||next.objectsById[m.objectId]?.config.ipv4?.mode!=="dhcp"||m.administrativeStatus!=="En service")continue;
   if(!fixed&&m.medium!=="cellular"&&!implicit.has(m.portId))continue;
   const o=observeDirectDhcp(registry,m.assetId,m.portId);
   if(o.kind!=="internet_wan"||next.objectsById[m.objectId].config.ipv4.lease?.serverId===o.serverId)continue;
   const acquired=requestDirectDhcpCandidate({registry,projection:project,state:next,assetId:m.assetId,portId:m.portId,commandId:commandId+"/"+m.objectId});
   if(!acquired.success)throw Error(acquired.code);
   next=acquired.state;
   const mirror=mirrorDhcp(m.assetId,m.portId,acquired.configuration);
   if(!mirror.success)throw Error(mirror.message);
  }
  return next;
 }
 // Import atomique des baux historiques, avant publication du parc.
 // Le temps restant est transposé sur l'horloge commune sans renouvellement.
 let migratedLegacy=false;
 for(const box of registry.listAssets().filter(a=>a.boxConfig?.dhcpState?.clients?.length)){
  const legacy=box.boxConfig.dhcpState,serverId=box.id+"/box-lan-dhcp";
  for(const entry of legacy.clients){
   const remaining=entry.lease.expires-legacy.clock;
   const key=interfaceObjectId(entry.assetId,entry.portId),target=network.objectsById[key];
   const port=registry.listAssetNetworkInterfaces(entry.assetId).find(p=>p.id===entry.portId);
   if(remaining<=0){
    // Ne retirer que l'adresse correspondant au bail historique expiré,
    // jamais une configuration statique ou un nouveau bail du Core.
    if(target?.config.ipv4?.mode==="dhcp"&&!target.config.ipv4.lease&&
       port?.ipv4?.mode==="dhcp"&&port.ipv4.address===entry.address){
     const cleared=registry.setAssetInterfaceIpv4(entry.assetId,entry.portId,{
      mode:"dhcp",status:port.ipv4.status,address:null,prefix:null,gateway:null,dns:[]});
     if(!cleared.success)throw Error("Expiration DHCP historique non synchronisée : "+key);
    }
    continue;
   }
   if(!target?.config.ipv4||target.config.ipv4.mode!=="dhcp"||port?.ipv4?.mode!=="dhcp"||
      entry.lease.serverId!==box.id+"/router"||entry.lease.start>legacy.clock||
      (!network.objectsById[serverId]&&box.boxConfig.lan.pools.length>0)||port.ipv4.address!==entry.address||
      target.config.ipv4.lease)
    throw Error("Bail DHCP historique non migrable : "+key);
   if(Object.values(network.objectsById).some(o=>o.config.ipv4?.lease?.serverId===serverId&&o.config.ipv4.address===entry.address))
    throw Error("Bail DHCP historique en doublon : "+entry.address);
   // Une horloge commune suffisamment avancée permet de conserver aussi l'âge du bail.
   const age=legacy.clock-entry.lease.start;
   const shift=Math.max(0,age-network.simulationClock);
   if(shift){
    if(restoredNetwork!==undefined||Object.values(network.objectsById).some(o=>o.config.ipv4?.lease))
     throw Error("Horloges DHCP historiques incompatibles");
    network.simulationClock+=shift;
   }
   target.config.ipv4={...target.config.ipv4,address:entry.address,prefix:entry.prefix,
    lease:{...entry.lease,serverId,start:network.simulationClock-age,expires:network.simulationClock+remaining}};
   target.config.networkOptions={gateway:entry.gateway,dns:copy(entry.dns)};
   network.runtime[key]={dhcpStatus:"lease-retained"};
  }
  const cleared=registry.setBoxDhcpState(box.id,{clock:0,clients:[]});
  if(!cleared.success)throw Error("Migration DHCP historique refusée");
  migratedLegacy=true;
 }
 if(migratedLegacy)network=restoreEngine(projection.scenario,network).exportState();
 if(restoredNetwork===undefined)network=acquireInternet(network,projection,"internet-init",()=>true);
 // A2.3.1 : seules les mutations DHCP directes effectivement raccordées
 // peuvent différer de la projection initiale. Vérification avant publication.
 function validateDirectState(reg,proj,state){
  const expected=createEngine(proj.scenario).exportState();
  const fail=()=>{throw Error("État réseau incohérent avec le registre");};
  if(JSON.stringify(state.linksById)!==JSON.stringify(expected.linksById)||
     Object.keys(state.domainState).some(k=>!["dnsCaches","dnsLastResults","arpCaches"].includes(k))||!rev(state.simulationClock)||state.technicalEvidence.length)fail();
  const used=new Set();
  for(const [key,base] of Object.entries(expected.objectsById)){
   const actual=state.objectsById[key],ip=actual?.config.ipv4;
   if(!actual)fail();
   const normalized=copy(actual);
   if(base.config.ipv4?.mode==="dhcp"){
    const m=proj.mapping.find(x=>x.objectId===key);
    const v=m.medium==="management"?reg.getAsset(m.assetId)?.managementConfig:reg.listAssetNetworkInterfaces(m.assetId).find(x=>x.id===m.portId)?.ipv4;
    if(m.medium==="management"&&JSON.stringify(v?.lease??null)!==JSON.stringify(ip?.lease??null))fail();
    if(!ip||ip.mode!=="dhcp"||ip.interfaceId!==base.config.ipv4.interfaceId||
       v?.address!==ip.address||v?.prefix!==ip.prefix||
       v?.gateway!==actual.config.networkOptions?.gateway||
       JSON.stringify(v?.dns)!==JSON.stringify(actual.config.networkOptions?.dns))fail();
    if(ip.lease){
     // Le bail décrit l'attribution passée, pas la configuration actuelle du serveur.
     const l=ip.lease;
     if(!id(l.serverId)||!id(l.poolId)||!ip.address||!Number.isInteger(ip.prefix)||ip.prefix<1||ip.prefix>30||
       !rev(l.start)||!rev(l.expires)||l.start>state.simulationClock||l.expires<=state.simulationClock||
       l.expires-l.start<60||l.expires-l.start>2592000||
       !["lease","lease-retained"].includes(state.runtime[key]?.dhcpStatus))fail();
     const k=JSON.stringify([l.serverId,l.poolId,ip.address]);
     if(used.has(k))fail();used.add(k);
    }else if(state.runtime[key]?.dhcpStatus==="apipa"){
     if(!ip.address?.startsWith("169.254.")||ip.prefix!==16||actual.config.networkOptions.gateway!==null||actual.config.networkOptions.dns.length)fail();
    }else if(state.runtime[key]?.dhcpStatus==="apipa-exhausted"){
     if(ip.address!==null||ip.prefix!==null||actual.config.networkOptions.gateway!==null||actual.config.networkOptions.dns.length)fail();
    }else if(ip.address!==null||ip.prefix!==null||actual.config.networkOptions.gateway!==null||actual.config.networkOptions.dns.length||
       (state.runtime[key]!==undefined&&JSON.stringify(state.runtime[key])!==JSON.stringify({dhcpStatus:"released"})))fail();
    normalized.config.ipv4=base.config.ipv4;
    normalized.config.networkOptions=base.config.networkOptions;
   }else if(state.runtime[key]!==undefined)fail();
   // États applicatifs explicitement commandés dans le Core, sur une interface cliente.
   if(own(normalized.config,"applicationServices")){
    const m=proj.mapping.find(x=>x.objectId===key),services=normalized.config.applicationServices;
    if(!base.config.ipv4||!m||m.configurationDeferred||!obj(services)||
       Object.entries(services).some(([name,enabled])=>!["http","https","ad-ds","smb","smtp","pop3","imap","m365"].includes(name)||typeof enabled!=="boolean"))fail();
    delete normalized.config.applicationServices;
   }
   if(JSON.stringify(normalized)!==JSON.stringify(base))fail();
  }
  if(Object.keys(state.runtime).some(k=>!state.objectsById[k]))fail();
 }
 if(restoredNetwork!==undefined||migratedLegacy)validateDirectState(registry,projection,network);
 let storageState=storageEnabled?storageFor(registry,definition,restoredStorage,storageV29).exportState():undefined;
 let scanState=scanStateFor(registry,definition,storageState,restoredScan,storageV29);
 const smb=identityEnabled?createAssemblySmb({assembly:{query},definition:definition.identity,identityModule,resolveSmbCredential,savedIdentity:restoredIdentity,savedConfig:restoredSmb}):null;
 if(smb&&definition.identity.machines.some(m=>m.kind==="mfc"&&!own(scanState,m.assetId)))throw Error("Multifonction Identity incohérent");
 const mail=mailEnabled?createAssemblyMail({assembly:{query},definition:definition.mail,savedMail:restoredMail,savedSmtp:restoredSmtp}):null;
 if(mail&&mail.sourceIds().some(id=>!own(scanState,id)))throw Error("Multifonction SMTP incohérent");
 let outlookState=restoredOutlook??{};
 const profileFor=(assetId,sessionId)=>smb?.query({type:"session.list",machineId:assetId}).data?.items?.find(x=>x.id===sessionId&&x.active);
 const validProjection=v=>{
  const strings=(o,keys)=>obj(o)&&keys.every(k=>typeof o[k]==="string");
  const attachment=a=>strings(a,["name"])&&Object.keys(a).every(k=>["name","type","size"].includes(k))&&(a.type===undefined||typeof a.type==="string")&&(a.size===undefined||Number.isSafeInteger(a.size)&&a.size>=0);
  const fields=o=>strings(o,["to","subject","body"])&&(o.attachments===undefined||Array.isArray(o.attachments)&&o.attachments.every(attachment));
  return obj(v)&&Object.keys(v).sort().join(",")==="accounts,cache,calendar,compose,contacts,drafts"&&Array.isArray(v.accounts)&&Array.isArray(v.drafts)&&Array.isArray(v.contacts)&&Array.isArray(v.calendar)&&Array.isArray(v.cache)&&v.accounts.every(a=>strings(a,["email","type","id"])&&["pop3","imap","m365"].includes(a.type))&&new Set(v.accounts.map(a=>a.email.toLowerCase())).size===v.accounts.length&&new Set(v.accounts.map(a=>a.id)).size===v.accounts.length&&v.drafts.every(d=>fields(d)&&strings(d,["id","accountEmail"])&&d.folder==="drafts"&&d.localDraft===true&&v.accounts.some(a=>a.email===d.accountEmail))&&v.contacts.every(c=>strings(c,["email","name"]))&&v.calendar.every(c=>obj(c)&&typeof c.title==="string")&&v.cache.every(m=>strings(m,["id","canonicalId","serverId","accountEmail","folder","from","to","subject","body","date"])&&typeof m.read==="boolean"&&["inbox","sent","deleted"].includes(m.folder)&&v.accounts.some(a=>a.email.toLowerCase()===m.accountEmail.toLowerCase())&&(m.attachments===undefined||Array.isArray(m.attachments)&&m.attachments.every(attachment)))&&(v.compose===null||obj(v.compose)&&v.compose.open===true&&fields(v.compose.fields));
 };
 const blankOutlook=()=>({accounts:[],drafts:[],contacts:[],calendar:[],cache:[],compose:null});
 if(outlookEnabled){const profiles=smb.exportIdentity().profiles;for(const [key,value] of Object.entries(outlookState))if(!profiles.some(p=>p.id===key)||!validProjection(value))throw Error("Projection Outlook incompatible");}
 const cloud=cloudEnabled?createAssemblyCloud({assembly:{query},definition:definition.cloud,saved:restoredCloud}):null;
 if(Object.keys(scanState).length)scanVersion=true;
 const originalDef=scanner=>definition.scanOriginals?.devices.find(d=>d.scanner===scanner);
 let paperState=restoreOriginals(definition.scanOriginals,savedState?.modules?.scanOriginals,registry.listAdministrativeAssets());
 const currentPaper=scanner=>paperState?.devices.find(d=>d.scanner===scanner);
 const canonDefs=canon.canonConfig(definition.canonScan);
 const preset=id=>canonDefs.find(d=>d.scanner===id);
 const panel=id=>own(scanState,id)&&canon.isCanon(registry.getAdministrativeAsset(id),preset(id));
 let panels=canon.restoreCanon(savedState?.modules?.canonScan,scanState);
 const materialize=(scanner,j)=>j.acquisition?{...j,document:jobDocument(originalDef(scanner),j)}:j;
 for(const s of panels){
  checkGlassIndex(s,originalDef(s.scanner),currentPaper(s.scanner));
  if(s.hardware!==undefined)canon.validateHardware(s.hardware);
  if(s.series!==undefined){
   validateSeries(originalDef(s.scanner),s.series,registry.getAdministrativeAsset(s.scanner),currentPaper(s.scanner)?.revision);
   if(JSON.stringify(s.series.at(-1))!==JSON.stringify(currentPaper(s.scanner)?.last))throw Error("Lecture en cours incohérente.");
  }
 }
 for(const s of panels)for(const j of s.jobs){
  if(j.prior!==undefined){
   if(!Array.isArray(j.prior)||!j.prior.length)throw Error("Série vide.");
   validateSeries(originalDef(s.scanner),[...j.prior,j.acquisition],registry.getAdministrativeAsset(s.scanner),currentPaper(s.scanner)?.revision);
  }
  if(own(j,"document"))throw Error("Contenu de fichier inattendu.");
  if(j.acquisition===undefined)continue;
  validateAcquisition(originalDef(s.scanner),j.acquisition,registry.getAdministrativeAsset(s.scanner),currentPaper(s.scanner)?.revision);
  if(j.original!==materialize(s.scanner,j).document.pages.every(p=>p.quality==="readable")||
    !Object.keys(canon.options).every(k=>j.settings[k]===j.acquisition.settings[k]))throw Error("Réglages du fichier incohérents.");
 }
 const ccConfig=centerConfig(definition.controlCenter4);
 let center=restoreCenter(savedState?.modules?.controlCenter4,registry);
 function scannerModel(id){
  const a=registry.getAdministrativeAsset(id);
  const model=a&&own(printState,id)&&brotherModel(a);
  return model&&/^(MFC|DCP)-/i.test(model)?model:null;
 }
 function scannerOnline(pc,scanner){
  if(!windowsPC(pc)||!scannerModel(scanner)||registry.getAsset(scanner).status!=="En service")return false;
  return projection.mapping.some(dst=>{
   if(dst.assetId!==scanner||dst.configurationDeferred)return false;
   const address=assemblyInterfaceIp(registry,dst)?.address;
   return !!address&&projection.mapping.some(src=>src.assetId===pc&&!src.configurationDeferred&&addressedReach(src,dst,address,{icmp:false}).success);
  });
 }
 function scannerList(pc){
  return registry.listAdministrativeAssets().filter(a=>scannerModel(a.id)).map(a=>({
   scanner:a.id,name:a.name,model:scannerModel(a.id),online:scannerOnline(pc,a.id)
  }));
 }
 let windowsPrinters=restorePrinters(savedState?.modules?.windowsPrinters,registry);
 let printState=printStateFor(registry,restoredPrint);
 const webSessions=new Map(),noApipa=restoreWeb(savedState?.modules?.printerNoApipa,printState,registry);
 let spoolState=restoreSpool(savedState?.modules?.windowsSpool,windowsPrinters,registry,printState);
 function trays(id){
  return panel(id)?canon.trays(registry.getAsset(id),canon.current(panels,id,preset(id)),!spoolState.emptyTrays.includes(id)):null;
 }
 for(const s of panels)if(own(s,"paperStock")&&(!Array.isArray(s.paperStock)||!trays(s.scanner)))throw Error("Cassettes incompatibles.");
 function output(printerId){
  return Object.entries(spoolState.pcs).flatMap(([pc,s])=>s.jobs.filter(j=>j.status==="printed"&&j.receipt?.printerId===printerId).map(j=>({...j,pc})));
 }
 if(Object.keys(printState).length)printVersion=true;
 let busy=false;
 const reject=(code,message)=>({status:"rejected",code,message,revision});
 const getSnapshot=()=>({revision,registry:registry.exportState()});
 const exportState=()=>({format:"r2d3-assembly-state",schemaVersion:outlookEnabled?9:cloudEnabled?8:mailEnabled?7:identityEnabled?6:scanVersion?5:storageEnabled?4:printVersion?3:2,
  scenarioId:definition.scenarioId,scenarioVersion:definition.scenarioVersion,revision,
  modules:{...(paperState?{scanOriginals:copy(paperState)}:{}),...(panels.length?{canonScan:copy(panels)}:{}),...(center.sessions.length||center.devices.length?{controlCenter4:copy(center)}:{}),...(noApipa.size?{printerNoApipa:[...noApipa]}:{}),...(Object.keys(spoolState.pcs).length||spoolState.emptyTrays.length?{windowsSpool:copy(spoolState)}:{}),...(Object.keys(windowsPrinters).length?{windowsPrinters:copy(windowsPrinters)}:{}),registry:registry.exportState(),network:copy(network),...((printVersion||storageEnabled)?{print:copy(printState)}:{}),...(storageEnabled?{storage:copy(storageState)}:{}),...((scanVersion||identityEnabled||mailEnabled||cloudEnabled)?{scan:copy(scanState)}:{}),...(identityEnabled?{identity:smb.exportIdentity(),smb:smb.exportConfig()}:{}),...(mailEnabled?{mail:mail.exportMail(),smtp:mail.exportConfig()}:{}),...(cloudEnabled?{cloud:cloud.exportState()}:{}),...(outlookEnabled?{outlook:copy(outlookState)}:{})},appliedCommandIds:[...applied]});
 let vpnRegistry=registry,vpn=createAssemblyVpn(registry);
 function vpnEngine(){if(vpnRegistry!==registry){vpnRegistry=registry;vpn=createAssemblyVpn(registry);}return vpn;}
 function commonReach(source,target,options){
  if(options?.targetVpnAddress!==undefined&&source&&target){
   const tunnel=vpnEngine().reach(source,target,options);
   return {status:tunnel?.status??"ok",success:tunnel?.success===true,reason:tunnel?.reason??"Adresse VPN inaccessible",...(tunnel?.success&&(tunnel.virtualSource||tunnel.source?.sessionId||tunnel.target?.sessionId)?{virtualTransport:true}:{}),...(tunnel?.forward?{forward:tunnel.forward,reverse:tunnel.reverse,source:tunnel.source,target:tunnel.target}:{})};
  }
  const direct=observeAssemblyIp(registry,source,target,options);
  if(!source||!target)return direct;
  const domain=assemblyLinkLocalDomain(registry,projection);
  if(domain({sourceId:source.objectId,targetId:target.objectId})===true)return direct;
  const tunnel=vpnEngine().reach(source,target,options);
  return tunnel?{status:tunnel.status??"ok",success:tunnel.success,reason:tunnel.reason??tunnel.message,...(tunnel.success&&(tunnel.virtualSource||tunnel.source?.sessionId||tunnel.target?.sessionId)?{virtualTransport:true}:{}),...(tunnel.forward?{forward:tunnel.forward,reverse:tunnel.reverse,source:tunnel.source,target:tunnel.target}:{})}:direct;
 }
 function virtualEndpoint(source,address){
  const virtual=source?vpnEngine().resolveVirtualAddress(source,address):null;
  if(!virtual)return null;
  const local=assemblyLinkLocalDomain(registry,projection);
  const localPhysical=projection.mapping.some(m=>assemblyInterfaceIp(registry,m)?.address===address&&
   local({sourceId:source.objectId,targetId:m.objectId})===true);
  if(localPhysical)return {result:{status:"ok",success:false,reason:"Adresse IPv4 locale et VPN ambiguë"}};
  return virtual;
 }
 // Addressed requests must prove the real endpoint, not silently use its
 // physical address or a different session with the same virtual IPv4.
 function addressedReach(source,target,address,options={}){
  if(!source||!target)return {status:"unavailable",success:false,reason:"Interface introuvable"};
  const physical=assemblyInterfaceIp(registry,target)?.address;
  const virtual=virtualEndpoint(source,address);
  if(virtual){
   if(!virtual.target||virtual.target.assetId!==target.assetId||virtual.target.portId!==target.portId)
    return {status:"ok",success:false,reason:virtual.result?.reason??"Adresse VPN non attribuée à cette destination"};
   return commonReach(source,target,{...options,targetVpnAddress:address});
  }
  if(physical!==address)return {status:"ok",success:false,reason:"Adresse IPv4 non attribuée à cette destination"};
  const resolved=resolveAddressTarget(source,address);
  if(!resolved.target||resolved.target.assetId!==target.assetId||resolved.target.portId!==target.portId)
   return resolved.failure??{status:"ok",success:false,reason:"Identité IPv4 distante incorrecte"};
  return commonReach(source,target,options);
 }
 function serviceAddress(source,target){
  const session=vpnEngine().sessionInfo(target.assetId);
  if(!session)return undefined;
  const virtual=virtualEndpoint(source,session.vpnAddress);
  return virtual?.target?.assetId===target.assetId&&virtual.target.portId===target.portId?session.vpnAddress:undefined;
 }
 function dnsEngine(){
  return restoreEngine(projection.scenario,network,{resolveVpnEndpoint:({sourceId,address})=>{
    const source=projection.mapping.find(m=>m.objectId===sourceId),virtual=virtualEndpoint(source,address);
    if(!virtual){
     const targets=projection.mapping.filter(m=>assemblyInterfaceIp(registry,m)?.address===address);
     if(targets.length<2)return null;
     const resolved=resolveAddressTarget(source,address);
     return resolved.target?{targetId:resolved.target.objectId}:{failure:resolved.failure};
    }
    const target=virtual.target&&projection.mapping.find(m=>m.assetId===virtual.target.assetId&&m.portId===virtual.target.portId);
    return target?{targetId:target.objectId}:{failure:virtual.result};
   },observeIpReachability:({sourceId,targetId,targetAddress})=>{
     const x=projection.mapping.find(m=>m.objectId===sourceId),y=projection.mapping.find(m=>m.objectId===targetId);
     if(!x||!y||!["ethernet-rj45","ethernet-fibre","wifi","cellular"].includes(x.medium)||!["ethernet-rj45","ethernet-fibre","wifi","cellular"].includes(y.medium)||x.configurationDeferred||y.configurationDeferred)
      return {status:"unknown",success:false,reason:"Trajet non encore raccordé"};
     if(x.administrativeStatus!=="En service"||y.administrativeStatus!=="En service")
      return {status:"ok",success:false,reason:"Équipement hors service"};
     return targetAddress!==undefined?addressedReach(x,y,targetAddress,{icmp:false}):commonReach(x,y,{icmp:false});
    },effectiveDnsServers:({sourceId,configured})=>{
     const source=projection.mapping.find(m=>m.objectId===sourceId);
     return source?vpnEngine().effectiveDns(source,configured):configured;
    }});
 }
 function printEngine(target,saved,observeIpReachability){
  return createPrintServiceV1({registry,printerAssetId:target,saved,observeIpReachability});
 }
 function resolveAddressTarget(source,address){
  const failed=(status,reason,conflict=false)=>({failure:{status,success:false,...(conflict?{conflict:true}:{}),reason}});
  if(ipv4ToInt(address)===null)return failed("unavailable","Adresse IPv4 invalide");
  if(!source)return failed("unavailable","Interface source indisponible");
  const targets=projection.mapping.filter(m=>(assemblyInterfaceIp(registry,m)?.address??network.objectsById[m.objectId]?.config.ipv4?.address)===address);
  if(publicIpv4(address)&&targets.length>1)return failed("ok","Destination publique ambiguë",true);
  const local=assemblyLinkLocalDomain(registry,projection);
  const candidates=targets.filter(m=>local({sourceId:source.objectId,targetId:m.objectId})===true);
  if(candidates.length>1)return failed("ok","Conflit d'adresse IPv4 sur le réseau local",true);
  const declared=candidates.length===0&&targets.length>1?targets.filter(m=>vpnEngine().declaredDestination(source,m,address)):[];
  if(declared.length>1)return failed("ok","Plusieurs destinations VPN déclarées pour cette IPv4",true);
  const target=candidates.length===1?candidates[0]:targets.length===1?targets[0]:declared.length===1?declared[0]:null;
  return target?{target}:failed("unavailable","Destination IPv4 non déterminée");
 }
 function windowsPC(id){
  const a=registry.getAdministrativeAsset(id);
  return !!a&&["PC fixe","PC portable","Tout-en-un"].includes(a.values?.type_ordinateur)&&a.status==="En service"&&a.poweredOn!==false;
 }
 function webDevice(src,dst,address){
  if(!dst||!own(printState,dst.assetId)||!windowsPC(src.assetId)||dst.configurationDeferred||
    !["ethernet-rj45","ethernet-fibre"].includes(dst.medium))return null;
  const a=registry.getAsset(dst.assetId),model=brotherModel(a);
  if(!model||a.poweredOn===false||a.status!=="En service"||!addressedReach(src,dst,address,{icmp:false}).success)return null;
  const port=a.ports.find(t=>t.id===dst.portId),ip=assemblyInterfaceIp(registry,dst);
  if(!ip||ip.address!==address)return null;
  return {printerId:a.id,portId:port.id,model,mac:port.macAddress??"",enabled:printState[a.id].enabled,drum:a.printerConsumables?.drum??null,toner:a.printerConsumables?.toner??a.printerConsumables?.black??null,
   config:{address,mode:ip.mode,prefix:ip.prefix,gateway:ip.gateway??null,apipa:!noApipa.has(a.id)}};
 }
 function webOperation(pc,operation,p,command){
  const route=query({type:"network.applicationReachabilityAddress",sourceId:pc,sourcePortId:p.sourcePortId,
   service:p.service,address:p.address,port:p.port});
  const device=route.printer;
  const detail033={operation,pc,changed:false};
  const fail=(code,message)=>({success:false,code,message,detail033});
  if(!device||device.printerId!==p.printerId)return fail("printer_unreachable","L’imprimante ne répond plus à cette adresse.");
  const {printerId,portId,mac,config:before}=device;
  Object.assign(detail033,{printerId,portId,mac,address:p.address});
  const key=JSON.stringify([pc,p.sourcePortId,printerId,portId,p.address,p.service]);
  if(operation==="webLogin"){
   webSessions.delete(key);
   if(p.password!=="Atelier-C")return fail("login_failed","Mot de passe incorrect.");
   webSessions.set(key,{command,pc,printerId});
   return {success:true,code:"connected",detail033};
  }
  if(!p.session||webSessions.get(key)?.command!==p.session)return fail("login_required","Reconnectez-vous à l’imprimante.");
  if(operation==="webLogout"){
   webSessions.delete(key);
   return {success:true,code:"disconnected",detail033};
  }
  if(operation==="webView"){
   if(!["home","state","tcp","node","ether","services","protocol","smtp"].includes(p.page))return fail("invalid_view","Page indisponible.");
   detail033.page=p.page;
   if(p.page==="tcp")detail033.before=before;
   return {success:true,code:"printer_web_viewed",detail033,device};
  }
  detail033.before=before;
  if(JSON.stringify(p.expected)!==JSON.stringify(before))return fail("stale","La configuration a changé. Actualisez la page.");
  const old=registry.listAssetNetworkInterfaces(printerId).find(x=>x.id===portId).ipv4;
  const config=parsePrinterIPv4(p.configuration,old);
  if(!config)return fail("invalid_ipv4","Vérifiez l’adresse, le masque et la passerelle.");
  const modify=config.mode!==old.mode||config.mode==="static"&&["address","gateway","prefix"].some(k=>config[k]!==old[k]);
  if(modify&&config.mode==="static"){
   const domain=assemblyLinkLocalDomain(registry,projection),self=projection.mapping.find(m=>m.assetId===printerId&&m.portId===portId);
   if(projection.mapping.some(m=>m!==self&&assemblyInterfaceIp(registry,m)?.address===config.address&&
     domain({sourceId:self.objectId,targetId:m.objectId})===true))return fail("address_conflict","Cette adresse est déjà utilisée.");
  }
  if(modify){
   const r=registry.setAssetInterfaceIpv4(printerId,portId,config);
   if(!r.success)return fail(r.code,r.message);
  }
  detail033.changed=modify||p.configuration.apipa!==before.apipa;
  detail033.after={...before,apipa:p.configuration.apipa};
  return {success:true,code:detail033.changed?"printer_web_saved":"printer_unchanged",detail033,modify};
 }
 function identifyPrinter(pc,endpoint){
  const {ip,number}=endpoint;
  const miss=code=>({success:false,code,address:ip,port:number});
  if(number!==9100)return miss("tcp_port_unavailable");
  const matches=[];
  for(const src of projection.mapping.filter(m=>m.assetId===pc&&!m.configurationDeferred)){
   const resolved=resolveAddressTarget(src,ip);
   if(resolved.failure?.conflict)return miss("address_conflict");
   const dst=resolved.target;
   if(!dst||!own(printState,dst.assetId)||dst.configurationDeferred)continue;
   const path=query({type:"network.transportReachability",sourceId:pc,sourcePortId:src.portId,targetId:dst.assetId,targetPortId:dst.portId,targetAddress:ip});
   if(path.status!=="ok"||path.success!==true)continue;
   const a=registry.getAsset(dst.assetId);
   if(a.poweredOn===false||a.status!=="En service")continue;
   if(!printState[a.id].enabled)return miss("service_disabled");
   const model=[a.manufacturer,a.model].filter(Boolean).join(" ")||nativeProfileName(registry.getProfile(a.profileId));
   const a3=/C3826i/i.test(model);
   matches.push({success:true,code:"printer_identified",address:ip,port:number,sourcePortId:src.portId,targetPortId:dst.portId,
    device:{assetId:a.id,name:a.name,model,color:!!a.printerConsumables&&own(a.printerConsumables,"cyan"),a3,duplex:a3||/HL-L(5210DN|8260CDW)/i.test(model)}});
  }
  if(new Set(matches.map(m=>m.device.assetId)).size>1)return miss("address_conflict");
  return matches[0]??miss("printer_unreachable");
 }
 function query(q){
  if(!obj(q))return {status:"unavailable",code:"invalid_query"};
  if(storageV29){const storageResult=queryStorageV29(registry,q);if(storageResult)return storageResult;}
  switch(q.type){
   case "winprint.originals":{
    const d=originalDef(q.targetId);
    if(!d)return {status:"unavailable"};
    const result=describeOriginals(d,currentPaper(q.targetId),registry.getAdministrativeAsset(q.targetId));
    if(q.thumbnails===true&&d.documents)result.documents=copy(d.documents);
    return result;
   }
   case "winprint.canonState":{
    if(!panel(q.targetId))return {status:"unavailable"};
    const d=preset(q.targetId);
    return copy({status:"ok",contacts:[...(d?.contacts??[]),...(canon.current(panels,q.targetId,d).extraContacts??[])],cloud:d?.cloud,...canon.current(panels,q.targetId,d),...(currentPaper(q.targetId)?{jobs:canon.current(panels,q.targetId,d).jobs.map(j=>materialize(q.targetId,j)),plate:!!currentPaper(q.targetId).positions.plate}:{})});
   }
   case "winprint.canonFiles":{
    if(!windowsPC(q.targetId)||q.sessionId&&!profileFor(q.targetId,q.sessionId))return {status:"unavailable"};
    const files=[];
    for(const s of panels)for(const j of s.jobs){
     if(canon.available(j,q.targetId,q.sessionId,query))files.push({...materialize(s.scanner,j),scanner:s.scanner});
    }
    return {status:"ok",enabled:Object.keys(scanState).some(panel),files:copy(files)};
   }
   case "winprint.ccOriginals":
    if(currentPaper(q.targetId)){
     const pos=currentPaper(q.targetId).positions;
     return {status:"ok",originals:{plate:!!pos.plate,adf:!!pos.adf.length}};
    }
    return scannerModel(q.targetId)?{status:"ok",originals:copy(originals(center,q.targetId,ccConfig))}:{status:"unavailable"};
   case "winprint.ccState":{
    if(!windowsPC(q.targetId))return {status:"unavailable"};
    const items=scannerList(q.targetId),scanner=q.scanner??items[0]?.scanner;
    if(!items.some(x=>x.scanner===scanner))return {status:"unavailable",items};
    const s=local(center,q.targetId,scanner);
    const goal=ccConfig.stations?.find(x=>x.pc===q.targetId&&x.scanner===scanner)?.goal;
    return {status:"ok",items,session:copy(s),assessment:assessment(s,originals(center,scanner,ccConfig),goal,getScanActor())};
   }
   case "winprint.pending":{
    const items=[];
    for(const [pc,s] of Object.entries(spoolState.pcs))if(windowsPC(pc))
     for(const id of new Set(s.jobs.map(j=>j.id))){
      const job=queueHead(s,id);
      if(job)items.push({pc,id,jobId:job.jobId,status:job.status});
     }
    // Une tâche protégée déjà transmise ne dépend plus du PC.
    for(const [printer,engine] of Object.entries(printState)){
     if(!engine.enabled||spoolState.emptyTrays.includes(printer))continue;
     const asset=registry.getAsset(printer),levels=asset?.printerConsumables;
     if(!levels||asset.status!=="En service"||asset.poweredOn===false||!levels.toner||!levels.drum)continue;
     const canRun=j=>j.printMode!=="color"||[levels.cyan,levels.magenta,levels.yellow].every(n=>n>0);
     const job=engine.jobs.find(j=>j.status==="en_cours")??engine.jobs
      .filter(j=>j.status==="en_attente"&&j.security?.released!==false&&canRun(j))
      .sort((a,b)=>(a.readyOrder??engine.jobs.indexOf(a))-(b.readyOrder??engine.jobs.indexOf(b)))[0];
     if(job?.security?.released&&canRun(job)&&spoolState.pcs[job.sourceAssetId]?.jobs.some(j=>
      j.status==="transferred"&&j.receipt.printerId===printer&&j.receipt.nativeId===job.id))
      items.push({pc:printer,id:0,jobId:job.id,status:job.status,hardware:true});
    }
    return {status:"ok",items};
   }
   case "winprint.output":{
    if(!own(printState,q.targetId))return {status:"unavailable"};
    const bins=trays(q.targetId);
    return {status:"ok",...(bins?{trays:bins}:{}),paper:bins?bins.some(t=>t.count>0&&!t.open):!spoolState.emptyTrays.includes(q.targetId),jobs:copy(output(q.targetId))};
   }
   case "winprint.state":{
    if(!windowsPC(q.targetId))return {status:"unavailable",code:"pc_unavailable"};
    const state=copy(windowsPrinters[q.targetId]??empty());
    return {status:"ok",state,revision,spool:JSON.parse(JSON.stringify(spoolState.pcs[q.targetId]??fresh(),(key,value)=>key==="verifier"?undefined:value)),devices:state.devices.map(d=>identifyPrinter(q.targetId,state.ports.find(t=>t.name===d.port)).device??null)};
   }
   case "winprint.discovery":{
    if(!windowsPC(q.targetId))return {status:"unavailable",code:"pc_unavailable"};
    const addresses=new Set(projection.mapping.filter(m=>own(printState,m.assetId)).map(m=>assemblyInterfaceIp(registry,m)?.address).filter(Boolean));
    return {status:"ok",items:[...addresses].map(ip=>identifyPrinter(q.targetId,{ip,number:9100})).filter(x=>x.success)};
   }
   case "cloud.status":return cloud?.has(q.targetId)?{status:"ok",identity:cloud.identity(q.targetId)}:{status:"unavailable",code:"not_configured"};
   case "cloud.folders":return cloud?.has(q.targetId)?cloud.folders(q.targetId):{success:false,code:"not_configured"};
   case "cloud.files":return cloud?.has(q.targetId)?cloud.files(q.targetId,q.folderId):{success:false,code:"not_configured"};
   case "outlook.profile":{
    const session=outlookEnabled?profileFor(q.targetId,q.sessionId):null;
    if(!session)return {success:false,code:"session_invalid"};
    return {success:true,projection:copy(outlookState[session.profileId]??blankOutlook())};
   }
   case "outlook.messages":{
    const session=outlookEnabled?profileFor(q.targetId,q.sessionId):null;
    if(!session)return {success:false,code:"session_invalid"};
    const account=outlookState[session.profileId]?.accounts.find(a=>a.email.toLowerCase()===String(q.email).toLowerCase());
    return account?mail.outlookMessages(q.targetId,account):{success:false,code:"unknown_account"};
   }
   case "mail.inbox":{
    const inbox=mail?.inbox(q.targetId);return inbox?{status:"ok",...inbox}:{status:"unavailable",code:"not_configured"};
   }
   case "mail.receivers":return {status:"ok",assetIds:mail?.receiverIds()??[]};
   case "mail.server.overview":{const overview=mail?.serverOverview(q.targetId);return overview?{status:"ok",...overview}:{status:"unavailable",code:"not_configured"};}
   case "scan.smtp.config":{
    if(!mail?.has(q.targetId))return {status:"unavailable",code:"not_configured"};
    return {status:"ok",config:mail.config(q.targetId)};
   }
   case "scan.smb.config":
   case "scan.smb.status":{
    if(!smb?.has(q.targetId))return {status:"unavailable",code:"not_configured"};
    return q.type==="scan.smb.config"?{status:"ok",paths:smb.config(q.targetId)}:{status:"ok",...smb.status(q.targetId)};
   }
   case "identity.query":{
    if(smb&&q.request?.type==="domain.machineMemberships"){
     return readDomainMachineMemberships(q.request,{
      query, machines:definition.identity.machines, profileFor, exportIdentity:()=>smb.exportIdentity()
     });
    }
    if(smb&&q.request?.type==="identity.machine"){
     const m=definition.identity.machines.find(m=>m.assetId===q.request.machineId);
     const mapped=m&&["computer","server"].includes(m.kind)&&projection.mapping.some(p=>p.assetId===m.assetId&&p.portId===m.portId&&!p.configurationDeferred&&["ethernet-rj45","ethernet-fibre","wifi","cellular"].includes(p.medium));
     return mapped&&registry.getAsset(m.assetId)?{success:true,data:{machine:{id:m.assetId,kind:m.kind}}}:{success:false,code:"machine_unknown"};
    }
    if(smb&&q.request?.type==="identity.administration"){
     // Lecture seule des affectations natives et des groupes effectifs calculés
     // par Identity Access. Pas de modification de la distribution épinglée.
     // Même règle machine que adminFor du moteur Identity Access 1.0.0.
     const {accountId,machineId}=q.request,state=smb.exportIdentity();
     const account=state.accounts.find(a=>a.id===accountId),machine=query({type:"identity.query",request:{type:"identity.machine",machineId}});
     if(!machine.success||!account)return {success:false,code:"identity_unknown"};
     if(!account.enabled||account.locked||account.kind==="local"&&account.ownerId!==machineId)return {success:true,data:{allowed:false}};
     const groups=smb.query({type:"identity.groups",accountId,machineId});
     if(!groups.success)return {success:false,code:"identity_unknown"};
     const principals=new Set([accountId,...groups.data.groupIds]);
     const domainAdmin=account.kind==="domain"&&state.machineMemberships.some(m=>m.machineId===machineId&&m.joined)&&state.administratorAssignments.some(a=>a.scope==="domain"&&principals.has(a.principalId));
     const machineAdmin=state.administratorAssignments.some(a=>a.scope==="machine"&&a.machineId===machineId&&principals.has(a.principalId));
     if(q.request.reference!==undefined){
      const ref=q.request.reference;
      const target=ref?.engine==="identity-access"&&state.accounts.find(a=>a.id===ref.id&&a.ownerId===ref.context);
      const allowed=target?.kind==="domain"?domainAdmin:
       target?.kind==="local"&&target.ownerId===machineId&&(domainAdmin||machineAdmin);
      return {success:true,data:{allowed:!!allowed}};
     }
     return {success:true,data:{allowed:domainAdmin||machineAdmin}};
    }
    if(!smb||!obj(q.request)||!["file.read","access.evaluateLocal","access.evaluateSmb","domain.status","state.summary","account.list","group.list","group.members","ou.list","folder.list","file.list","share.list","session.list","session.profile","session.mappedDrives","driveRule.list","identity.groups","ntfs.effectivePermission","smb.folderBrowse","smb.fileRead"].includes(q.request.type))return {status:"unavailable",code:"unsupported_query"};
    if(q.request.type==="file.list"){
     if(!id(q.request.sessionId))return {status:"unavailable",code:"unsupported_query"};
     const session=smb.query({type:"session.profile",sessionId:q.request.sessionId});
     if(!session.success)return session;
     const files=smb.query({type:"file.list"});if(!files.success)return files;
     const items=files.data.items.filter(f=>smb.query({type:"file.read",sessionId:q.request.sessionId,fileId:f.id}).success);
     return {...files,data:{items}};
    }
    return smb.query(q.request);
   }
   case "scan.attempts":
   case "scan.usb":{
    if(!own(scanState,q.targetId))return {status:"unavailable",code:"not_found"};
    if(q.type==="scan.usb"&&!storageState.spaces.some(s=>s.id===q.spaceId))return {status:"unavailable",code:"not_found"};
    const scan=createScanServiceV1({registry,mfcAssetId:q.targetId,saved:scanState[q.targetId],sharedStorage:storageFor(registry,definition,storageState,storageV29),spaceId:q.spaceId});
    return q.type==="scan.attempts"?{status:"ok",attempts:scan.getAttempts()}:{status:"ok",usb:scan.getUsbKey()};
   }
   case "storage.layout":
    return registry.inspectStorageLayout(q.targetId);
   case "storage.usb.list":
    if(!storageEnabled)return {status:"unavailable",code:"not_configured"};
    return {status:"ok",spaces:storageState.spaces.map(({id,name,type})=>({id,name,type,mount:copy(storageState.mounts.find(m=>m.spaceId===id)??null),...(storageV29&&id===storageState.usbReserveId?{reserve:true}:{})}))};
   case "storage.readers":
   case "storage.files":{
    if(!storageEnabled||!registry.getAsset(q.targetId))return {status:"unavailable",code:"not_found"};
    const storage=storageFor(registry,definition,storageState,storageV29);
    const hideLetter=nativeProfileName(registry.getProfile(registry.getAsset(q.targetId).profileId))==="Photocopieur multifonction laser couleur";
    if(q.type==="storage.readers")return {status:"ok",readers:storage.listReaders(q.targetId).map(r=>hideLetter?{...r,displayLetter:false}:r)};
    const list=storage.listFiles({assetId:q.targetId,letter:q.letter});
    const reader=storage.listReaders(q.targetId).find(r=>r.letter===q.letter&&r.available);
    const sources=reader&&storageState.spaces.find(s=>s.id===reader.spaceId)?.printSources;
    if(list.success&&Array.isArray(sources))list.versions=sources.filter(f=>list.files.includes(f?.name)&&Number.isSafeInteger(f.version)).map(({name,version,documentRef})=>({name,version,...(validDocumentRef(documentRef)?{documentRef}:{})}));
    return list;
   }
   case "print.status":
   case "print.jobs":
   case "print.journal":{
    if(!own(printState,q.targetId))return {status:"unavailable",code:"not_found"};
    const spool=printEngine(q.targetId,printState[q.targetId]);
    return {status:"ok",...(q.type==="print.status"?{printer:spool.getStatus()}:q.type==="print.jobs"?{jobs:spool.getJobs()}:{entries:spool.getJournal()})};
   }
   case "registry.snapshot":return {status:"ok",...getSnapshot()};
   case "place.list":return {status:"ok",places:registry.listPlaces()};
   case "asset.list":return {status:"ok",assets:registry.listAdministrativeAssets()};
   case "warranty.list":return {status:"ok",types:registry.listWarrantyTypes()};
   case "profile.list":return {status:"ok",profiles:registry.listProfiles()};
   case "cable.list":return {status:"ok",cables:registry.listCables()};
   case "internet.object":return {status:"ok",internet:registry.getInternet()};
   case "cable.points":return {status:"ok",points:registry.listCablePoints()};
   case "cable.connectors":return {status:"ok",connectors:registry.cableConnectors()};
   case "cable.path":return registry.explorePhysicalPath(q.fromPortId,q.toPortId);
   case "infrastructure.list":return {status:"ok",outlets:registry.listWallOutlets(),panels:registry.listPanels()};
   case "archir.ethernet":{
    const {domains,links,wifi,ssids}=observeArchirEthernet(registry);
    return {status:"ok",domains,links,wifi,ssids};
   }
   case "archir.ipv4":return {status:"ok",...observeArchirIpv4(registry,vpnEngine().tunnels(),projectActivePark({query,getSnapshot}))};
   case "network.projection":return {status:"ok",...copy(projection)};
   case "network.snapshot":return {status:"ok",state:copy(network)};
   case "network.notifications":return observeWindowsConflictNotice(registry,q.targetId);
   case "network.ipv4Conflicts":return {status:"ok",conflicts:observeAssemblyConflicts(registry)};
   case "network.applicationService":{
    const m=projection.mapping.find(x=>x.assetId===q.targetId&&x.portId===q.portId);
    if(!m||m.configurationDeferred||!["http","https","ad-ds","smb","smtp","pop3","imap","m365"].includes(q.service))return {status:"unknown"};
    if(m.administrativeStatus!=="En service")return {status:"unavailable"};
    return dnsEngine().query({type:q.type,targetId:m.objectId,service:q.service});
   }
   case "network.vpn.links":return {status:"ok",links:vpnEngine().links()};
   case "network.vpn.tunnels":return {status:"ok",tunnels:vpnEngine().tunnels()};
   case "network.vpn.remote.status":return vpnEngine().status(q.clientId);
   case "network.vpn.remote.ping":return vpnEngine().remote(q);
   case "network.vpn.site.ping":return vpnEngine().site(q);
   case "network.transportReachability":{
    const source=projection.mapping.find(m=>m.assetId===q.sourceId&&m.portId===q.sourcePortId);
    const target=projection.mapping.find(m=>m.assetId===q.targetId&&m.portId===q.targetPortId);
    const valid=m=>m&&!m.configurationDeferred&&["ethernet-rj45","ethernet-fibre","wifi","cellular"].includes(m.medium);
    if(!valid(source)||!valid(target))return {status:"unknown",success:false,reason:"Interfaces de transport explicites requises"};
    if(source.administrativeStatus!=="En service"||target.administrativeStatus!=="En service")return {status:"ok",success:false,reason:"Équipement indisponible"};
    const address=q.targetVpnAddress??q.targetAddress??serviceAddress(source,target)??assemblyInterfaceIp(registry,target)?.address;
    if(!address)return {status:"ok",success:false,reason:"Destination IPv4 non attribuée"};
    return addressedReach(source,target,address,{icmp:false});
   }
   case "asset.power":{
    const a=registry.getAdministrativeAsset(q.targetId);
    return a?{status:"ok",poweredOn:a.poweredOn!==false,available:a.poweredOn!==false&&a.status==="En service"}:{status:"unavailable",code:"not_found"};
   }
   case "network.applicationReachabilityAddress":{
    // Résolution de destination existante, puis contrôle du service natif.
    // Ne jamais prendre une réponse ICMP pour une réponse HTTP(S).
    const {service,address}=q,port=q.port??(service==="https"?443:80);
    if(!["http","https"].includes(service)||ipv4ToInt(address)===null||!Number.isInteger(port)||port<1||port>65535)
     return {status:"unavailable",success:false,reason:"Destination ou service Web invalide"};
    const source=projection.mapping.find(m=>m.assetId===q.sourceId&&m.portId===q.sourcePortId);
    if(!source||source.configurationDeferred||source.administrativeStatus!=="En service")return {status:"unavailable",success:false,reason:"Interface cliente indisponible"};
    const virtual=virtualEndpoint(source,address);
    const resolved=virtual?{target:virtual.target}:resolveAddressTarget(source,address);
    const target=resolved.target;
    if(target&&port===(service==="https"?443:80)){
     // Le service embarqué est présent par défaut. Un arrêt HTTP ou HTTPS explicite reste prioritaire.
     const printer=network.objectsById[target.objectId]?.config.applicationServices?.[service]===false?null:
      webDevice(source,target,address);
     if(printer)return {status:"ok",success:true,service,targetAddress:address,targetId:target.assetId,printer};
     const direct=query({type:"network.applicationReachability",sourceId:source.assetId,sourcePortId:source.portId,
      targetId:target.assetId,targetPortId:target.portId,targetAddress:address,service});
     if(direct.status==="reachable")return {status:"ok",success:true,service,targetAddress:address,targetId:target.assetId};
    }
    // Une destination publique peut être publiée en PAT ou déclarée au catalogue Internet.
    if(!virtual&&publicIpv4(address))return query({type:"network.internet",sourceId:source.assetId,sourcePortId:source.portId,targetAddress:address,service,port,protocol:"tcp"});
    return {status:"ok",success:false,reason:virtual&&!target?virtual.result?.reason??"Session VPN indisponible":target?"Service Web absent, arrêté, port incorrect ou inaccessible":resolved.failure?.reason??"Destination introuvable"};
   }
   case "network.applicationReachability":{
    const source=projection.mapping.find(m=>m.assetId===q.sourceId&&m.portId===q.sourcePortId);
    const target=projection.mapping.find(m=>m.assetId===q.targetId&&m.portId===q.targetPortId);
    if(!source||!target||source.configurationDeferred||target.configurationDeferred||!["ethernet-rj45","ethernet-fibre","wifi","cellular"].includes(source.medium)||!["ethernet-rj45","ethernet-fibre","wifi","cellular"].includes(target.medium))return {status:"unknown"};
    if(source.administrativeStatus!=="En service"||target.administrativeStatus!=="En service")return {status:"unreachable"};
    let targetAddress=q.targetVpnAddress??q.targetAddress;
    if(targetAddress===undefined){
     const session=vpnEngine().sessionInfo(target.assetId);
     if(session){
      const virtual=virtualEndpoint(source,session.vpnAddress);
      if(virtual?.target?.assetId===target.assetId&&virtual.target.portId===target.portId)targetAddress=session.vpnAddress;
      else if(virtual&&!virtual.target)return {status:"unreachable"};
     }
    }
    return dnsEngine().query({type:q.type,sourceId:source.objectId,targetId:target.objectId,service:q.service,
     ...(targetAddress===undefined?{}:{targetAddress})});
   }
   case "network.pat.inbound":return observeAssemblyPat(registry,projection,q,dnsEngine());
   case "network.cellular.status":{
    const a=registry.getAsset(q.targetId),v=a?.cellularConfig?.[q.portId];
    if(!a?.ports.some(p=>p.id===q.portId&&p.type==="cellular"))return {status:"unavailable",connected:false};
    const configuration=registry.listAssetNetworkInterfaces(a.id).find(p=>p.id===q.portId)?.ipv4??null;
    return {status:"ok",sim:v?.sim??null,active:v?.active??false,
     connected:observeCellularInternet(registry,a.id,q.portId),configuration};
   }
   case "network.box.wan":return {configuration:registry.getBoxWanEffective(q.targetId)};
   case "network.internet":{
    const source=projection.mapping.find(m=>m.assetId===q.sourceId&&m.portId===q.sourcePortId);
    return observeAssemblyInternet(registry,source,q,definition.internetServices,(target,service)=>
     query({type:"network.applicationService",targetId:target.assetId,portId:target.portId,service}),
     (target,port,protocol)=>observeAssemblyPat(registry,projection,{...q,gatewayId:target.assetId,wanAddress:q.targetAddress,port,protocol},dnsEngine()));
   }
   case "network.layer2":{
    const source=projection.mapping.find(m=>m.assetId===q.sourceId&&m.portId===q.sourcePortId),target=projection.mapping.find(m=>m.assetId===q.targetId&&m.portId===q.targetPortId);
    if(!source||!target||!["ethernet-rj45","ethernet-fibre","wifi"].includes(source.medium)||!["ethernet-rj45","ethernet-fibre","wifi"].includes(target.medium))return {status:"unavailable",success:false};
    // Un client Wi-Fi entre dans le domaine L2 par le VLAN de son SSID associé.
    const paths=[source,target].map(m=>m.medium==="wifi"?observeWifiAttachment(registry,m.assetId,m.portId):{status:"ok",success:true,endpoint:m.portId});
    const broken=paths.find(p=>!p.success);
    if(broken)return broken;
    if(paths.every(p=>p.association)&&paths[0].association.apId===paths[1].association.apId&&paths[0].association.ssidId===paths[1].association.ssidId&&paths[0].association.clientIsolation)
     return {status:"ok",success:false,reason:"Isolation des clients Wi-Fi"};
    return observeAssemblyLayer2(registry,paths[0].endpoint,paths[1].endpoint);
   }
   case "network.arpTable":{
    const source=projection.mapping.find(m=>m.assetId===q.sourceId&&m.portId===q.sourcePortId);
    if(!source)return {status:"unavailable",entries:[]};
    return restoreEngine(projection.scenario,network).query({type:q.type,sourceId:source.objectId});
   }
   case "network.pingAddress":{
    const source=projection.mapping.find(m=>m.assetId===q.sourceId&&m.portId===q.sourcePortId);
    const virtual=virtualEndpoint(source,q.address);
    if(virtual)return {...virtual.result,...(virtual.result?.success?{virtualTransport:true}:{})};
    const resolved=resolveAddressTarget(source,q.address);
    if(!resolved.target)return resolved.failure;
    const target=resolved.target;
    if(target.objectId===source.objectId)return {status:"ok",success:source.administrativeStatus==="En service",reason:"Adresse IPv4 locale"};
    return query({type:"network.ping",sourceId:source.assetId,sourcePortId:source.portId,targetId:target.assetId,targetPortId:target.portId});
   }
   case "network.ping":{
    const source=projection.mapping.find(m=>m.assetId===q.sourceId&&m.portId===q.sourcePortId);
    const target=projection.mapping.find(m=>m.assetId===q.targetId&&m.portId===q.targetPortId);
    if(q.targetVpnAddress!==undefined)return commonReach(source,target,{targetVpnAddress:q.targetVpnAddress});
    if(q.targetAddress!==undefined)return addressedReach(source,target,q.targetAddress);
    return commonReach(source,target);
   }
   case "network.dns.cache":
   case "network.dns.lastResult":{
    const source=projection.mapping.find(m=>m.assetId===q.targetId&&m.portId===q.portId);
    if(!source)return {status:"unavailable",reason:"Interface client indisponible"};
    return dnsEngine().query({type:q.type.slice(8),sourceId:source.objectId});
   }
   case "network.dns.resolve":{
    const source=projection.mapping.find(m=>m.assetId===q.targetId&&m.portId===q.portId);
    if(!source||source.administrativeStatus!=="En service")return {status:"unavailable",reason:"Interface client indisponible"};
    const engine=dnsEngine();
    return engine.query({type:"dns.resolve",sourceId:source.objectId,name:q.name,recordType:q.recordType,serverAddress:q.serverAddress});
   }
   case "network.wifi.domain":{
    const path=observeWifiAttachment(registry,q.targetId,q.portId);
    if(!path.success)return path;
    const d=observeAssemblyLayer2(registry,path.endpoint,path.endpoint);
    return {...d,vlanNumber:path.vlanNumber,apId:path.association.apId,ssidId:path.association.ssidId};
   }
   case "network.wifi.association":return observeWifiAssociation(registry,q.targetId,q.portId);
   case "network.interfaces":{
    const asset=registry.getAsset(q.targetId);
    if(!asset)return {status:"unavailable",code:"not_found"};
    return {status:"ok",interfaces:registry.listAssetNetworkInterfaces(q.targetId)};
   }
   case "asset.get":{
    const asset=registry.getAdministrativeAsset(q.targetId);
    return asset?{status:"ok",asset}:{status:"unavailable",code:"not_found"};
   }
   default:return {status:"unavailable",code:"unsupported_query"};
  }
 }
 function dispatch(c,internalStorageTick=false){
  if(busy)return reject("command_busy","Une commande est déjà en cours.");
  if(!obj(c)||c.commandVersion!==1||!id(c.id)||!id(c.type)||!id(c.targetId)||!obj(c.params)||
    (c.expectedRevision!==undefined&&!rev(c.expectedRevision)))
   return reject("invalid_command","Commande invalide.");
  if(applied.has(c.id))return reject("duplicate_command","Commande déjà appliquée.");
  if(c.expectedRevision!==undefined&&c.expectedRevision!==revision)
   return reject("revision_conflict","Révision obsolète.");
  const p=copy(c.params),target=c.targetId;
  let run;
  if((c.type==="storage.raid.rebuild.tick"||c.id.startsWith("raid-tick/"))&&!internalStorageTick)return reject("forbidden","Progression RAID réservée à l’ordonnanceur.");
  let dhcpCandidate,clockCandidate,dnsCandidate,printCandidate,storageCandidate,scanCandidate,identityTransaction=false,mailTransaction=false,cloudTransaction=false,smtpConfigCandidate,sessionAction=false;
  let canonCandidate,canonJob,paperCandidate;
  // Le nouveau contrat est facultatif. Ne jamais fabriquer une lecture avec les anciens booléens.
  if(paperState){
   const device=originalDef(c.type==="winprint.ccStart"?p.scanner:target);
   if(device&&["winprint.canonOriginal","winprint.ccOriginal"].includes(c.type))
    return reject("original_selection_required","Sélectionnez les feuilles dans les manipulations physiques.");
   if(device&&(c.type==="winprint.ccStart"||c.type==="scan.submit"&&!own(p,"canonId")))
    return reject("original_acquisition_unavailable","Lecture indisponible sur cet appareil.");
   if(device&&c.type==="asset.remove")return reject("original_device","Cet appareil est associé à des originaux.");
  }
  function editPanel(scanner){
   canonCandidate=copy(panels);
   const s=canon.current(canonCandidate,scanner,preset(scanner));
   if(!canonCandidate.includes(s))canonCandidate.push(s);
   return s;
  }
  let centerCandidate,outlookCandidate,windowsCandidate,spoolCandidate;
  switch(c.type){
   case "winprint.acquire":
   case "winprint.originals":{
    const d=originalDef(target);
    if(!d)break;
    run=()=>{
     const state=copy(currentPaper(target));
     const reading=c.type==="winprint.acquire", isCanon=reading&&panel(target);
     const previous=isCanon?canon.current(panels,target,preset(target)):null;
     const {appendTo,...request}=p;
     if(isCanon&&previous.hardware?.lid)return {success:false,code:"cover_open",message:"Refermer le chargeur."};
     if(isCanon&&own(p,"appendTo")&&(!previous.series?.length||previous.series.at(-1).revision!==appendTo||
        previous.seriesActor!==(getScanActor()??null)||p.settings?.source!=="plate"||
        !Object.keys(canon.options).every(k=>previous.series[0].settings[k]===p.settings[k])))
      return {success:false,code:"series_invalid",message:"Lecture précédente indisponible."};
     const r=reading?acquireOriginals(d,state,registry.getAdministrativeAsset(target),isCanon?request:p,getScanActor()):
        handleOriginals(d,state,registry.getAdministrativeAsset(target),p,getScanActor());
     if(isCanon&&r.success){
      const s=editPanel(target);
      if(p.settings.source==="plate"){
       (s.glassIndex??=[]).push({revision:state.last.revision,face:state.last.input[0]??0,previous:appendTo??0});
       s.series=[...(own(p,"appendTo")?s.series:[]),copy(state.last)];
       s.seriesActor=getScanActor()??null;
      }else{delete s.series;delete s.seriesActor;}
     }
     if(r.success)paperCandidate=state;
     return r;
    };break;
   }
   case "scan.contact.add":{
    if(!panel(target)||Object.keys(p).length!==1||!canon.validContact(p.address))break;
    run=()=>{
     const state=canon.current(panels,target,preset(target));
     const contacts=[...(preset(target)?.contacts??[]),...(state.extraContacts??[])];
     if(contacts.some(x=>x.toLowerCase()===p.address.toLowerCase()))return {success:false,code:"duplicate_address",message:"Adresse déjà enregistrée."};
     (editPanel(target).extraContacts??=[]).push(p.address);
     return {success:true,code:"contact_added"};
    };break;
   }
   case "winprint.canonHardware":{
    if(!panel(target))break;
    run=()=>{
     const s=editPanel(target);
     const result=canon.moveHardware(s,p,getScanActor());
     if(!result.success)canonCandidate=undefined;
     return result;
    };break;
   }
   case "winprint.canonOriginal":
   case "winprint.canonEject":
   case "winprint.canonStart":
   case "winprint.canonCancel":
   case "winprint.canonOptions":
   case "winprint.canonView":{
    const operation=c.type.slice(9),view=operation==="canonView",scanner=view?p.scanner:target;
    if(!panel(scanner)||view&&(!windowsPC(target)||p.sessionId&&!profileFor(target,p.sessionId)))break;
    run=()=>{
     const d={operation,scanner,changed:false};
     const done=(success,code,message)=>({success,code,message,detail033:{...d,success}});
     const s=editPanel(scanner),last=s.jobs.at(-1);
     const fail=message=>{canonCandidate=undefined;return done(false,"canon_unavailable",message);};
     if(view){
      const j=s.jobs.find(j=>j.id===p.id);
      if(j?.acquisition)Object.assign(d,{version:2,actorId:getScanActor()??null,pc:target,
       acquisition:j.acquisition.revision,id:j.id,scanId:j.scanId,destination:j.destination,event:"attempt"});
      if(!j||!canon.available(j,target,p.sessionId,query))return fail("Document indisponible.");
      if(j.acquisition){
       const doc=materialize(scanner,j).document;
       const page=own(p,"page")?p.page:0;
       if(!Number.isSafeInteger(page)||page<0||page>=doc.pages.length)return fail("Page indisponible.");
       Object.assign(d,{page:page+1,pageCount:doc.pages.length,quality:doc.pages[page].quality,
        event:p.event==="page"?"page":"open"});
      }
      Object.assign(d,{pc:target,id:j.id,scanId:j.scanId,safe:!!(j.ejected&&j.removed&&!j.unsafe&&j.mountedAt===target)});
      canonCandidate=undefined;
      return done(true,"document_opened");
     }
     if(operation==="canonOptions"){
      canonCandidate=undefined;
      return done(true,"options_viewed");
     }
     if(operation==="canonCancel"){
      if(last?.status!=="pending"||last.id!==p.id)return fail("Aucune lecture en cours.");
      last.status="cancelled";d.id=p.id;
     }else if(last?.status==="pending")return fail("Lecture en cours.");
     else if(operation==="canonOriginal"){
      if(typeof p.loaded!=="boolean")return fail("Original non valide.");
      d.before=s.plate;s.plate=d.after=p.loaded;
      if(d.before===d.after){canonCandidate=undefined;return done(true,"unchanged");}
     }else if(operation==="canonEject"){
      if(!id(p.spaceId)||canon.mounted(query,scanner)?.id!==p.spaceId||s.ejected)return fail("Support indisponible.");
      s.ejected=d.spaceId=p.spaceId;
      for(const j of s.jobs)if(j.spaceId===p.spaceId&&j.status==="done"&&!j.removed)j.ejected=true;
     }else{
      const paper=currentPaper(scanner), acquisition=paper?.last;
      if(paper&&(!acquisition||p.acquisition!==acquisition.revision||
         !Object.keys(canon.options).every(k=>p.settings?.[k]===acquisition.settings[k])))
       return fail("Lecture indisponible. Vérifiez les paramètres de numérisation.");
      const j=canon.prepareJob(p,s,query,acquisition);
      if(!j)return fail("Réglages incorrects.");
      if(registry.getAsset(scanner).poweredOn===false||registry.getAsset(scanner).status!=="En service"){
       j.status="failed";j.error="Périphérique indisponible.";
      }
      if(acquisition){
       if(own(p,"seriesEnd")){
        if(!s.series?.length||s.seriesActor!==(getScanActor()??null)||p.seriesEnd!==acquisition.revision||
           s.series.at(-1).revision!==p.seriesEnd)return fail("Série de lectures indisponible.");
        if(s.series.length>1){
         j.prior=copy(s.series.slice(0,-1));
         // Une ancienne tâche en attente n'a pas annoncé la liste au démarrage.
         j.seriesListed=true;
        }
        delete s.series;delete s.seriesActor;
       }
       j.acquisition=copy(acquisition);
       const pages=materialize(scanner,j).document.pages;
       j.original=pages.every(page=>page.quality==="readable");
       Object.assign(d,{version:2,actorId:getScanActor()??null,...acquisitionRefs(j),pageCount:pages.length});
       if(pages.length>1&&j.settings.format==="JPEG"){
        j.error="Choisissez PDF ou TIFF pour plusieurs pages.";j.status="failed";
       }
      }
      j.startedBy=getScanActor();s.jobs.push(j);
      Object.assign(d,{changed:true,id:j.id,settings:j.settings,original:j.original,destination:j.destination});
      return done(!j.error,j.error?"scan_failed":"scan_ready",j.error);
     }
     d.changed=true;return done(true,"canon_updated");
    };break;
   }
   case "winprint.ccOriginal":
   case "winprint.ccOpen":
   case "winprint.ccDiscard":
   case "winprint.ccDefaults":
   case "winprint.ccStart":
   case "winprint.ccRead":
   case "winprint.ccCancel":
   case "winprint.ccSave":
   case "winprint.ccView":{
    const op=c.type.slice(11),pc=op==="Original"?null:target,scanner=pc?p.scanner:target;
    if(!id(scanner)||!scannerModel(scanner)||(pc&&!windowsPC(pc)))break;
    run=()=>{
     const state=copy(center);
     const r=operateCenter({state,config:ccConfig,pc,scanner,op,p,actorId:getScanActor(),operationId:c.id,online:pc&&scannerOnline(pc,scanner)});
     if(r.detail033.changed)centerCandidate=state;
     return r;
    };
    break;
   }
   case "winprint.webLogin":
   case "winprint.webLogout":
   case "winprint.webView":
   case "winprint.webSave":
    if(windowsPC(target))run=()=>webOperation(target,c.type.slice(9),p,c.id);
    break;
   case "winprint.network":
   case "winprint.preview":
   case "winprint.paper":{
    if(!own(printState,target))break;
    run=()=>{
     const operation=c.type.slice(9),a=registry.getAsset(target);
     if(a.poweredOn===false||a.status!=="En service")return {success:false,code:"printer_offline",message:"Imprimante indisponible."};
     if(operation==="network"){
      const addresses=projection.mapping.filter(m=>m.assetId===target).map(m=>assemblyInterfaceIp(registry,m)?.address).filter(Boolean);
      return {success:true,code:"network_viewed",detail033:{operation,printerId:target,addresses,changed:false}};
     }
     if(operation==="preview"){
      const j=output(target).find(x=>x.pc===p.pc&&x.jobId===p.jobId&&x.test);
      if(!j)return {success:false,code:"missing_page",message:"Page de test indisponible."};
      return {success:true,code:"page_viewed",detail033:{operation,printerId:target,pc:j.pc,id:j.id,jobId:j.jobId,nativeId:j.receipt.nativeId,changed:false}};
     }
     const bins=trays(target);
     if(bins){
      const specific=own(p,"tray");
      if(specific&&![1,2].includes(p.tray)||!specific&&typeof p.available!=="boolean")return {success:false,code:"invalid_paper"};
      const i=specific?p.tray-1:0, bin=bins[i];
      if(specific&&!bin.open)return {success:false,code:"tray_closed",message:"Cassette fermée."};
      const count=specific?p.count:p.available?bin.capacity:0;
      if(!Number.isSafeInteger(count)||count<0||count>bin.capacity)return {success:false,code:"invalid_paper",message:"Quantité incorrecte."};
      const counts=bins.map(t=>t.count);
      counts[i]=count;
      if(!specific&&!p.available)counts[1]=0;
      const changed=counts.some((v,n)=>v!==bins[n].count);
      if(changed)editPanel(target).paperStock=counts;
      const before=specific?bin.count>0:bins.some(t=>t.count>0);
      return {success:true,code:"paper_status",detail033:{operation,printerId:target,before,after:count>0,changed}};
     }
     if(own(p,"tray"))return {success:false,code:"invalid_paper"};
     const before=!spoolState.emptyTrays.includes(target);
     if(typeof p.available!=="boolean")return {success:false,code:"invalid_paper"};
     if(before!==p.available)spoolCandidate={...spoolState,emptyTrays:p.available?spoolState.emptyTrays.filter(x=>x!==target):[...spoolState.emptyTrays,target]};
     return {success:true,code:"paper_status",detail033:{operation,printerId:target,before,after:p.available,changed:before!==p.available}};
    };break;
   }
   case "winprint.service":
   case "winprint.inspect":
   case "winprint.test":
   case "winprint.document":
   case "winprint.job":
   case "winprint.all":
   case "winprint.pause":
   case "winprint.advance":{
    if(!windowsPC(target))break;
    run=()=>{
     const local=windowsPrinters[target]??empty(),op=c.type.slice(9);
     const state=spoolState.pcs[target]??fresh();
     // Transaction unique. Ne jamais avancer le travail d’un autre poste.
     function deliver(link,j,d){
      const printer=link.device.assetId;
      const bins=trays(printer);
      const sheets=!j.test&&(j.options?.duplex??d.prefs.duplex)?.startsWith("Recto verso")?Math.ceil(j.pages/2):j.pages;
      const remaining=bins&&canon.supply(bins,sheets);
      if(!j.options?.protected&&(bins?!remaining:spoolState.emptyTrays.includes(printer)))return {success:false,code:"paper_empty"};
      const engine=printEngine(printer,printState[printer],()=>({status:"ok",success:link.success}));
      if(!j.options?.protected&&engine.getJobs().some(x=>x.status==="en_cours"||x.status==="en_attente"&&x.security?.released!==false))
       return {success:false,code:"printer_busy"};
      const added=engine.submit({sourceAssetId:target,document:j.name,pages:j.pages,printMode:j.options?resolvedMode(j.options):(!j.test&&d.prefs.mode==="Couleur"?"color":"mono"),secure:!!j.options?.protected},j.verifier);
      if(!added.success)return added;
      if(j.options?.protected){
       printCandidate={...printState,[printer]:engine.exportState()};
       return added;
      }
      const start=engine.advance();
      if(!start.success)return start;
      const end=engine.advance();
      if(end.code!=="job_printed"||end.job?.id!==added.job.id)return {success:false,code:"not_printed"};
      if(remaining)editPanel(printer).paperStock=remaining;
      printCandidate={...printState,[printer]:engine.exportState()};
      return end;
     }
     // Le client ne fournit jamais le résultat de l'analyse. Un nom seul ne décrit aucun contenu.
     let contentMode=null,documentRef;
     if(op==="document"&&storageEnabled&&p.source){
      const {letter,spaceId,version}=p.source;
      const reader=query({type:"storage.readers",targetId:target}).readers?.find(r=>r.available&&r.letter===letter&&r.spaceId===spaceId);
      const space=reader&&storageState.spaces.find(s=>s.id===spaceId);
      const records=space&&Array.isArray(space.printSources)&&space.printSources.filter(f=>f?.name===p.name);
      const file=records?.length===1&&records[0];
      if(file&&space.files.includes(p.name)&&Number.isSafeInteger(version)&&version>0&&file.version===version&&
         p.source.documentRef===file.documentRef){
       // Une identité de version appartient au stockage. Ignorer les collisions, même entre supports.
       if(validDocumentRef(file.documentRef)&&storageState.spaces.reduce((n,s)=>n+
         (Array.isArray(s.printSources)?s.printSources.filter(f=>f?.documentRef===file.documentRef).length:0),0)===1)
        documentRef=file.documentRef;
       if(Array.isArray(file.inks)&&file.inks.length&&file.inks.every(v=>typeof v==="string"&&/^#[a-f0-9]{6}$/i.test(v)))
        contentMode=file.inks.some(v=>!/^#([a-f0-9]{2})\1\1$/i.test(v))?"color":"mono";
      }
     }
     const {state:next,...r}=operate({state,contentMode,documentRef,local,pc:target,op,p,identify:ep=>identifyPrinter(target,ep),deliver,
      computer:registry.getAsset(target).name,now:new Date().toISOString()});
     if(op==="advance"&&r.detail033?.device&&["printed","transferred"].includes(r.detail033.after?.status)){
      const proof=r.detail033,found=identifyPrinter(target,proof.endpoint);
      const assetId=proof.device.assetId,portId=found.targetPortId;
      const ip=assemblyInterfaceIp(registry,{assetId,portId});
      proof.physical={mode:ip.mode,address:ip.address,prefix:ip.prefix,gateway:ip.gateway??null,portId,
       mac:registry.getAsset(assetId).ports.find(x=>x.id===portId)?.macAddress??null};
     }
     if(r.detail033.changed){
      spoolCandidate={...spoolState,pcs:{...spoolState.pcs,[target]:next}};
      if(r.code==="windows_queued"){
       const defaultId=local.auto?p.id:local.defaultId;
       r.detail033.lastUse={before:{defaultId:local.defaultId,lastId:local.lastId},after:{defaultId,lastId:p.id}};
       windowsCandidate={...windowsPrinters,[target]:{...local,lastId:p.id,defaultId}};
      }
     }
     return r;
    };break;
   }
   case "winprint.view":
   case "winprint.probe":
   case "winprint.install":
   case "winprint.remove":
   case "winprint.properties":
   case "winprint.preferences":
   case "winprint.automatic":
   case "winprint.default":{
    if(!windowsPC(target))break;
    const state=windowsPrinters[target]??empty(),op=c.type.slice(9);
    const probe=endpoint=>identifyPrinter(target,endpoint);
    run=()=>{
     if(op==="view"){
      const d=state.devices.find(x=>x.id===p.id);
      if(!["list","general","ports","advanced","preferences","manage","discover","configure","forms","serverPorts","drivers"].includes(p.page)||
       (!d&&!["list","discover","forms","serverPorts","drivers"].includes(p.page)))return {success:false,code:"invalid_view"};
      const endpoint=d?state.ports.find(t=>t.name===d.port):null;
      return {success:true,code:"printer_viewed",detail033:{operation:op,page:p.page,installation:d??null,endpoint}};
     }
     if(op==="probe"){
      if(!validPort(p.endpoint))return {success:false,code:"invalid_endpoint"};
      const identification=probe(p.endpoint);
      return {...identification,detail033:{operation:op,endpoint:p.endpoint,identification}};
     }
     if(op==="remove"&&spoolState.pcs[target]?.jobs.some(j=>j.id===p.id&&!["printed","cancelled","transferred"].includes(j.status)))
      return {success:false,code:"queue_in_use",message:"Annulez les documents de la file avant de supprimer cette imprimante."};
     const {state:next,...r}=editPrinters(state,op,p,probe);
     if(op==="remove"&&r.success&&spoolState.pcs[target]?.paused.includes(p.id)){
      spoolCandidate=copy(spoolState);
      const pc=spoolCandidate.pcs[target];pc.paused=pc.paused.filter(i=>i!==p.id);
     }
     if(r.success&&r.changed)windowsCandidate={...windowsPrinters,[target]:next};
     return r;
    };break;
   }
   case "outlook.profile.save":
   case "outlook.operation":{
    const session=outlookEnabled?profileFor(target,p.sessionId):null;if(!session)break;
    const previous=outlookState[session.profileId]??blankOutlook();
    if(c.type==="outlook.profile.save"){
     if(!validProjection(p.projection)||p.projection.accounts.some(a=>!previous.accounts.some(b=>b.email.toLowerCase()===a.email.toLowerCase()&&JSON.stringify(Object.fromEntries(Object.entries({...a,id:b.id}).sort()))===JSON.stringify(Object.fromEntries(Object.entries(b).sort())))))break;
     run=()=>{outlookCandidate={...outlookState,[session.profileId]:copy(p.projection)};return {success:true};};break;
    }
    if(!["validate","send","read","folder","emptyTrash","archive"].includes(p.operation)||!obj(p.account))break;
    const account=p.operation==="validate"?{...p.account,id:p.account.id||"acct-"+p.account.email}:previous.accounts.find(a=>a.email.toLowerCase()===String(p.account.email).toLowerCase());if(!account)break;
    run=()=>{mail.begin();mailTransaction=true;const result=mail.outlookOperation(target,account,p.operation,p.data??{});if(result.success&&p.operation==="validate"){outlookCandidate={...outlookState,[session.profileId]:{...previous,accounts:[...previous.accounts.filter(a=>a.email.toLowerCase()!==account.email.toLowerCase()),copy(account)]}};}return result;};break;
   }
   case "cloud.authenticate":
   case "cloud.disconnect":{
    if(!cloud?.has(target))break;
    const keys=Object.keys(p).sort().join(",");
    if(c.type==="cloud.authenticate"&&(keys!=="login,password,url"||Object.values(p).some(v=>typeof v!=="string")))break;
    if(c.type==="cloud.disconnect"&&keys!=="")break;
    run=()=>{sessionAction=true;return c.type==="cloud.authenticate"?cloud.authenticate(target,p):cloud.disconnect(target);};break;
   }
   case "mail.markRead":{
    if(!mail?.receiverIds().includes(target)||!id(p.messageId)||Object.keys(p).length!==1)break;
    run=()=>{mail.begin();mailTransaction=true;return mail.markRead(target,p.messageId);};break;
   }
   case "scan.smtp.configure":{
    if(!mail?.has(target)||!validAssemblySmtpConfig(p))break;
    run=()=>{smtpConfigCandidate=p;return {success:true};};break;
   }
   case "scan.smb.authenticate":
   case "scan.smb.disconnect":
   case "scan.smb.configure":{
    if(!smb?.has(target))break;
    const keys=Object.keys(p).sort().join(",");
    if(c.type==="scan.smb.authenticate"&&(keys!=="login,password,server"||!id(p.server)||typeof p.login!=="string"||typeof p.password!=="string"))break;
    if(c.type==="scan.smb.disconnect"&&keys!=="")break;
    if(c.type==="scan.smb.configure"&&(keys!=="paths"||!validateSmbPaths(p.paths)))break;
    run=()=>{sessionAction=true;return c.type==="scan.smb.authenticate"?smb.authenticate(target,p):c.type==="scan.smb.disconnect"?smb.disconnect(target):smb.configure(target,p.paths);};break;
   }
   case "identity.command":{
    if(!smb||target!=="identity"||!obj(p.request)||!["share.setPermission","share.removePermission","folder.setPermission","folder.removePermission","ntfs.setPermission","ntfs.removePermission","ntfs.disableInheritance","ntfs.enableInheritance","session.open","session.close","account.create","account.rename","account.setEnabled","account.setLocked","account.resetCredential","account.delete","group.create","group.rename","group.delete","group.addMember","group.removeMember","ou.create","ou.rename","ou.move","ou.delete","ou.assignObject","domain.configure","domain.joinMachine","domain.leaveMachine","administrator.grant","administrator.revoke","driveRule.create","driveRule.update","driveRule.delete","folder.create","folder.rename","folder.delete","file.create","file.update","file.rename","file.delete","share.create","share.rename","share.delete","smb.fileCreate","smb.fileUpdate","smb.fileDelete","smb.fileRename","smb.folderCreate","smb.folderRename","smb.folderDelete"].includes(p.request.type))break;
    if(p.request.type==="session.open"&&registry.getAsset(p.request.params?.machineId)?.status!=="En service")break;
    run=()=>{smb.begin();identityTransaction=true;return smb.command(p.request);};break;
   }
   case "scan.submit":{
    if(own(p,"canonId")){
     if(!panel(target)||Object.keys(p).length!==1)break;
     canonJob=editPanel(target).jobs.at(-1);
     if(!canonJob||(currentPaper(target)&&!canonJob.acquisition)||canonJob.status!=="pending"||canonJob.id!==p.canonId||canonJob.startedBy!==getScanActor())break;
     delete p.canonId;Object.assign(p,canon.requestFor(canonJob));
     if(p.destination==="cloud"&&!cloud?.has(target)||p.destination==="smtp"&&!mail?.has(target)||
        p.destination==="smb"&&!smb?.has(target)||registry.getAsset(target).poweredOn===false){
      run=()=>({success:false,code:"not_configured",message:"Service indisponible."});break;
     }
    }
    if(p.destination==="cloud"){
     if(!own(scanState,target)||!cloud?.has(target)||!id(p.folderId)||Object.keys(p).some(k=>!["destination","folderId","document"].includes(k)))break;
     run=()=>{
      cloud.begin();cloudTransaction=true;
      const scan=createScanServiceV1({registry,mfcAssetId:target,saved:scanState[target],sharedStorage:storageFor(registry,definition,storageState,storageV29),cloudClient:cloud.scanClient(target)});
      const result=scan.submit({destination:"cloud",document:p.document,config:{folderId:p.folderId}});
      if(result.attempt)scanCandidate={...scanState,[target]:scan.exportState()};
      return result;
     };break;
    }
    if(p.destination==="smtp"){
     if(!own(scanState,target)||!mail?.has(target)||typeof p.to!=="string"||Object.keys(p).some(k=>!["destination","to","document"].includes(k)))break;
     run=()=>{
      mail.begin();mailTransaction=true;
      const scan=createScanServiceV1({registry,mfcAssetId:target,saved:scanState[target],sharedStorage:storageFor(registry,definition,storageState,storageV29),smtpClient:mail.scanClient(target)});
      const result=scan.submit({destination:"smtp",document:p.document,to:p.to,config:mail.config(target)});
      if(result.attempt)scanCandidate={...scanState,[target]:scan.exportState()};
      return result;
     };break;
    }
    if(p.destination==="smb"){
     if(!own(scanState,target)||!smb?.has(target)||!id(p.path)||Object.keys(p).some(k=>!["destination","path","document"].includes(k)))break;
     run=()=>{
      smb.begin();identityTransaction=true;
      const scan=createScanServiceV1({registry,mfcAssetId:target,saved:scanState[target],sharedStorage:storageFor(registry,definition,storageState,storageV29),smbClient:smb.scanClient(target)});
      const result=scan.submit({destination:"smb",document:p.document,config:{path:p.path}});
      if(result.attempt)scanCandidate={...scanState,[target]:scan.exportState()};
      return result;
     };break;
    }
    if(!own(scanState,target)||p.destination!=="usb_key"||!storageState.spaces.some(s=>s.id===p.spaceId)||Object.keys(p).some(k=>!["destination","spaceId","document"].includes(k)))break;
    run=()=>{
     const sharedStorage=storageFor(registry,definition,storageState,storageV29);
     const scan=createScanServiceV1({registry,mfcAssetId:target,saved:scanState[target],sharedStorage,spaceId:p.spaceId});
     const result=scan.submit({destination:p.destination,document:p.document});
     if(result.attempt){scanCandidate={...scanState,[target]:scan.exportState()};storageCandidate=sharedStorage.exportState();}
     return result;
    };break;
   }
   case "storage.disk.attach":
   case "storage.raid.create":
   case "storage.raid.remove":
   case "storage.raid.spare.add":
   case "storage.raid.rebuild.tick":
    if(!storageV29)return reject("unsupported_command","Commande non prise en charge.");
    run=prepareStorageCommandV29(registry,c.type,target,p);break;
   case "storage.volume.layout":
    if(!storageEnabled||!["create","modify","remove"].includes(p.action)||!obj(p.info))break;
    run=()=>registry.applyStorageLayout(target,p.action,p.info);break;
   case "storage.file.write":{
    if(!storageEnabled||!registry.getAsset(target)||typeof p.letter!=="string"||!/^[A-Z]:$/.test(p.letter)||typeof p.file!=="string")break;
    run=()=>{const storage=storageFor(registry,definition,storageState,storageV29),result=storage.writeFile({assetId:target,letter:p.letter,file:p.file});if(result.success)storageCandidate=storage.exportState();return result;};break;
   }
   case "storage.usb.mount":
   case "storage.usb.remove":
   case "storage.volume.setReader":{
    if(!storageEnabled||!registry.getAsset(target))break;
    if(c.type==="storage.usb.mount"&&(!id(p.spaceId)||!id(p.portId)))break;
    if(c.type==="storage.usb.remove"&&!id(p.spaceId))break;
    if(c.type==="storage.volume.setReader"&&(!id(p.volumeId)||!(p.letter===null||typeof p.letter==="string"&&/^[A-Z]$/.test(p.letter))))break;
    run=()=>{
     const storage=storageFor(registry,definition,storageState,storageV29);
     const result=c.type==="storage.usb.mount"?storage.mountFirstAvailableUsb({spaceId:p.spaceId,assetId:target,portId:p.portId}):
      c.type==="storage.usb.remove"?storage.removeUsb({spaceId:p.spaceId,assetId:target}):storage.setVolumeReader(target,p.volumeId,p.letter);
     if(result.success){storageCandidate=storage.exportState();if(storageV29&&c.type==="storage.usb.mount")storageCandidate=renewUsbReserveAfterMount(storageCandidate,p.spaceId);}
     return result;
    };break;
   }
   case "print.setConsumables":
    if(!own(printState,target)||!obj(p.levels))break;
    run=()=>registry.setAssetPrinterConsumables(target,p.levels);break;
   case "print.priority":
   case "print.interrupt":
   case "print.cancel":{
    if(!panel(target)||!own(printState,target)||!id(p.jobId)||Object.keys(p).length!==1)break;
    run=()=>{
     const spool=printEngine(target,printState[target]);
     const native=spool.schedule(p.jobId,c.type.slice(6));
     if(native.success)printCandidate={...printState,[target]:spool.exportState()};
     return publicPrintResult(native);
    };break;
   }
   case "print.submit":
   case "print.release":
   case "print.advance":
   case "print.retry":
   case "print.setEnabled":{
    if(!own(printState,target))break;
    if(c.type==="print.submit"){
     if(!id(p.sourceAssetId)||p.sourceAssetId===target||!id(p.sourcePortId)||!id(p.targetPortId)||
      !projection.mapping.some(m=>m.assetId===p.sourceAssetId&&m.portId===p.sourcePortId&&["ethernet-rj45","ethernet-fibre","wifi","cellular"].includes(m.medium)&&!m.configurationDeferred)||
      !projection.mapping.some(m=>m.assetId===target&&m.portId===p.targetPortId&&["ethernet-rj45","ethernet-fibre","wifi"].includes(m.medium)&&!m.configurationDeferred))break;
    }else if(c.type==="print.setEnabled"&&typeof p.enabled!=="boolean")break;
    else if(c.type==="print.release"&&(!id(p.jobId)||typeof p.pin!=="string"))break;
    else if(c.type==="print.retry"&&!id(p.jobId))break;
    else if(c.type==="print.advance"&&Object.keys(p).length)break;
    run=()=>{
     const spool=printEngine(target,printState[target],()=>{
      const source=projection.mapping.find(m=>m.assetId===p.sourceAssetId&&m.portId===p.sourcePortId);
      const dest=projection.mapping.find(m=>m.assetId===target&&m.portId===p.targetPortId);
      if(!source||!dest)return {status:"unavailable",success:false,reason:"Interface d'impression indisponible"};
      const address=p.targetVpnAddress??p.targetAddress??serviceAddress(source,dest);
      return address===undefined?commonReach(source,dest):addressedReach(source,dest,address);
     });
     if(c.type==="print.advance"&&spoolState.emptyTrays.includes(target))return {success:false,code:"paper_empty",message:"Papier insuffisant."};
     const native=c.type==="print.submit"?spool.submit(p):c.type==="print.release"?spool.release(p.jobId,p.pin):c.type==="print.retry"?spool.retry(p.jobId):c.type==="print.setEnabled"?spool.setEnabled(p.enabled):spool.advance();
     if(native.code==="job_printed"){
      const bins=trays(target);
      if(bins){
       const remaining=canon.supply(bins,native.job.pages);
       if(!remaining)return {success:false,code:"paper_empty",message:"Papier insuffisant."};
       editPanel(target).paperStock=remaining;
      }
     }
     // Dernière utilisation seulement si une installation locale unique
     // correspond à la destination. Ne vaut pas confirmation d'impression.
     const local=own(windowsPrinters,p.sourceAssetId)?windowsPrinters[p.sourceAssetId]:null;
     if(c.type==="print.submit"&&native.code==="job_queued"&&local){
      const address=assemblyInterfaceIp(registry,{assetId:target,portId:p.targetPortId})?.address;
      const matches=local.devices.filter(d=>local.ports.some(t=>t.name===d.port&&t.number===9100&&t.ip===address));
      if(matches.length===1){
       const lastId=matches[0].id,defaultId=local.auto?lastId:local.defaultId;
       windowsCandidate={...windowsPrinters,[p.sourceAssetId]:{...local,lastId,defaultId}};
       native.detail033={operation:"lastUse",auto:local.auto,before:{lastId:local.lastId,defaultId:local.defaultId},after:{lastId,defaultId}};
      }
     }
     printCandidate={...printState,[target]:spool.exportState()};
     return publicPrintResult(native);
    };break;
   }
   case "network.vpn.remote.connect":
    if(!id(p.routerId)||!id(p.clientPortId))break;
    run=()=>{const result=vpnEngine().connect({...p,clientId:target});sessionAction=result.success;return result;};break;
   case "network.vpn.remote.disconnect":
    if(Object.keys(p).length)break;
    run=()=>{const result=vpnEngine().disconnect(target);sessionAction=result.success;return result;};break;
   case "network.arpLearn":
   case "network.arpClear":{
    if(!id(p.portId))break;
    const source=projection.mapping.find(m=>m.assetId===target&&m.portId===p.portId);
    if(c.type==="network.arpLearn"&&own(p,"peerAddress")&&(own(p,"peerId")||own(p,"peerPortId")))break;
    const peer=c.type==="network.arpLearn"&&own(p,"peerAddress")?resolveAddressTarget(source,p.peerAddress).target:
     projection.mapping.find(m=>m.assetId===p.peerId&&m.portId===p.peerPortId);
    if(!source||source.configurationDeferred||source.administrativeStatus!=="En service"||(c.type==="network.arpLearn"&&!peer))break;
    run=()=>{
     const engine=restoreEngine(projection.scenario,network,{observeArpNextHop:assemblyArpNextHop(registry,projection,(source,target)=>{
      // Une carte VPN nomade n'est pas un domaine ARP : aucun apprentissage
      // Ethernet déduit d'un paquet interne à une session virtuelle.
      const proof=vpnEngine().reach(source,target);
      return proof?.success===true&&!proof.virtualSource&&!proof.source?.sessionId&&!proof.target?.sessionId;
     })});
     const response=engine.dispatch({commandVersion:1,id:c.id,type:c.type,targetId:source.objectId,params:peer?{peerId:peer.objectId}:{}});
     if(response.status!=="applied")return {success:false,code:response.code,message:response.message};
     dnsCandidate=engine.exportState();
     return {success:true};
    };break;
   }
   case "network.setApplicationService":{
    if(!id(p.portId)||!["http","https","ad-ds","smb","smtp","pop3","imap","m365"].includes(p.service)||typeof p.enabled!=="boolean")break;
    const m=projection.mapping.find(x=>x.assetId===target&&x.portId===p.portId);
    if(!m||m.configurationDeferred||m.administrativeStatus!=="En service")break;
    run=()=>{
     const engine=restoreEngine(projection.scenario,network);
     const response=engine.dispatch({commandVersion:1,id:c.id,type:c.type,targetId:m.objectId,params:{service:p.service,enabled:p.enabled}});
     if(response.status!=="applied")return {success:false,code:response.code,message:response.message};
     dnsCandidate=engine.exportState();
     return {success:true};
    };break;
   }
   case "network.admin.configure":{
    const operation=p.operation,args=p.args;
    if(!Array.isArray(args)||typeof operation!=="string")break;
    if(operation==="setBoxPatRules"&&args.length===1&&Array.isArray(args[0])){
     run=()=>registry.setBoxPatRules(target,args[0]);
    }else if(operation==="setBoxMode"&&args.length===1&&typeof args[0]==="string"){
     run=()=>registry.setBoxMode(target,args[0]);
    }else if(["setBoxLanConfig","setBoxWanConfig","setBoxWifiConfig"].includes(operation)&&args.length===1&&obj(args[0])){
     run=()=>registry[operation](target,args[0]);
    }else if(own(adminConfigMethods,operation)){
     if(args.length!==1||!obj(args[0])||args[0].assetId!==target)break;
     const config=args[0];
     if(operation==="setAssetManagementConfig"&&config.mode==="dhcp"&&(config.address!==null||config.lease!==null||config.prefix!==null||config.gateway!==null||config.dns?.length))return reject("invalid_management_dhcp","Le bail est attribué uniquement par le Core commun.");
     run=()=>registry[operation](target,config);
    }else if(operation==="updateAssetVlanDefinition"&&args.length===3&&id(args[0])&&Number.isInteger(args[1])&&typeof args[2]==="string"){
     run=()=>registry.updateAssetVlanDefinition(target,...args);
    }else if(operation==="removeAssetVlanDefinition"&&args.length===1&&id(args[0])){
     run=()=>registry.removeAssetVlanDefinition(target,...args);
    }else if(operation==="updateAsset"&&args.length===1&&obj(args[0])&&Object.keys(args[0]).every(k=>k==="name")&&typeof args[0].name==="string"){
     run=()=>registry.updateAsset(target,args[0]);
    }
    break;
   }
   case "network.hosted":
    run=()=>registry.hostedService(target,p);break;
   case "network.dns.configure":
    if(!obj(p.configuration)||p.configuration.assetId!==target)break;
    run=()=>registry.setAssetDnsServerConfig(target,p.configuration);break;
   case "network.dns.clientResolve":
   case "network.dns.flushCache":{
    if(!id(p.portId))break;
    const source=projection.mapping.find(m=>m.assetId===target&&m.portId===p.portId);
    if(!source||source.administrativeStatus!=="En service")break;
    run=()=>{
     const engine=dnsEngine();
     const response=engine.dispatch({commandVersion:1,id:c.id,type:c.type.slice(8),targetId:source.objectId,
      params:c.type==="network.dns.clientResolve"?{name:p.name,recordType:p.recordType}:{}});
     if(response.status!=="applied")return {success:false,code:response.code,message:response.message};
     dnsCandidate=engine.exportState();
     return {success:true,...(response.dnsResult?{dnsResult:response.dnsResult}:{})};
    };break;
   }
   case "simulation.advanceTime":
    if(target!=="simulation-clock"||!Number.isSafeInteger(p.seconds)||p.seconds<1||p.seconds>604800)break;
    run=()=>{
     const engine=restoreEngine(projection.scenario,network,assemblyDhcpTransport(registry,projection));
     const response=engine.dispatch(c);
     if(response.status!=="applied")return {success:false,code:response.code,message:response.message};
     clockCandidate=engine.exportState();
     return {success:true,simulationClock:clockCandidate.simulationClock};
    };break;
   case "network.cellular.configure":
    if(!id(p.portId)||!own(p,"sim")||typeof p.active!=="boolean")break;
    run=()=>registry.setAssetCellular(target,p.portId,{sim:p.sim,active:p.active});break;
   case "network.dhcp.configure":
    if(!obj(p.configuration)||p.configuration.assetId!==target)break;
    run=()=>registry.setAssetDhcpServerConfig(target,p.configuration);break;
   case "network.dhcp.release":
    if(!id(p.portId))break;
    run=()=>{
     const m=projection.mapping.find(x=>x.assetId===target&&x.portId===p.portId);
     const v=registry.listAssetNetworkInterfaces(target).find(x=>x.id===p.portId)?.ipv4;
     if(!m||m.configurationDeferred||v?.mode!=="dhcp")
      return {success:false,code:"not_dhcp_client",message:"Interface DHCP indisponible."};
     const engine=restoreEngine(projection.scenario,network);
     const response=engine.dispatch({commandVersion:1,id:c.id,type:"dhcp.release",targetId:m.objectId,params:{}});
     if(response.status!=="applied")return {success:false,code:response.code,message:response.message};
     const state=engine.exportState(),o=state.objectsById[m.objectId],ip=o.config.ipv4;
     dhcpCandidate={success:true,state,lease:ip.lease,dhcpStatus:state.runtime[m.objectId].dhcpStatus,
      configuration:{...v,address:ip.address,prefix:ip.prefix,gateway:o.config.networkOptions.gateway,dns:o.config.networkOptions.dns}};
     return mirrorDhcp(target,p.portId,dhcpCandidate.configuration);
    };break;
   case "network.management.dhcp.request":
    if(Object.keys(p).length)break;
    run=()=>{
     dhcpCandidate=requestDirectDhcpCandidate({registry,projection,state:network,assetId:target,portId:"management",commandId:c.id});
     if(!dhcpCandidate.success)return dhcpCandidate;
     const {status,...config}=dhcpCandidate.configuration;
     return registry.setAssetManagementConfig(target,{assetId:target,...config,lease:dhcpCandidate.lease});
    };break;
   case "network.dhcp.request":
    if(!id(p.portId))break;
    run=()=>{
     dhcpCandidate=requestDirectDhcpCandidate({registry,projection,state:network,assetId:target,portId:p.portId,commandId:c.id});
     if(!dhcpCandidate.success)return dhcpCandidate;
     return mirrorDhcp(target,p.portId,dhcpCandidate.configuration);
    };break;
   case "warranty.create":
    if(target!=="registry"||typeof p.name!=="string")break;
    run=()=>registry.createWarrantyType(p.name);break;
   case "warranty.rename":
    if(typeof p.name!=="string")break;
    run=()=>registry.renameWarrantyType(target,p.name);break;
   case "warranty.remove":
    run=()=>registry.removeWarrantyType(target);break;
   case "asset.warranty":
    if(!obj(p.info))break;
    run=()=>registry.setAssetWarranty(target,p.info);break;
   case "profile.create":
    if(target!=="registry"||typeof p.name!=="string")break;
    run=()=>registry.createProfile(p.name);break;
   case "profile.duplicate":
   case "profile.rename":
    if(typeof p.name!=="string"||!p.name.trim())break;
    run=()=>c.type==="profile.duplicate"?registry.duplicateProfile(target,p.name):registry.renameProfile(target,p.name);break;
   case "profile.field.add":
    if(!obj(p.field))break;
    run=()=>registry.addField(target,p.field);break;
   case "profile.field.edit":
    if(!id(p.key)||!obj(p.patch))break;
    run=()=>registry.editField(target,p.key,p.patch);break;
   case "profile.field.remove":
    if(!id(p.key))break;
    run=()=>registry.removeField(target,p.key);break;
   case "profile.field.move":
    if(!id(p.key)||!Number.isInteger(p.position))break;
    run=()=>registry.moveField(target,p.key,p.position);break;
   case "profile.hardware":
    if(!Array.isArray(p.groups))break;
    run=()=>updateModelHardware(registry,target,p);break;
   case "profile.port.add":
    if(!obj(p.group))break;
    run=()=>registry.addPortGroup(target,p.group);break;
   case "profile.port.remove":
    if(!id(p.groupId))break;
    run=()=>{
     // Check the native removal and restoration contract before touching the live registry.
     const preview=validateRegistry(registry.exportState()),r=preview.removePortGroup(target,p.groupId);
     if(!r.success)return r;
     try{validateRegistry(preview.exportState());}catch(e){return {success:false,code:"invalid_profile",message:e.message};}
     return registry.removePortGroup(target,p.groupId);
    };break;
   case "profile.capability":
    if(!id(p.capability)||typeof p.enabled!=="boolean")break;
    if(p.enabled&&(p.capability==="dns-server"||p.capability==="dhcp-server"&&
       !registry.getProfile(target)?.networkCapabilities.some(c=>["ipv4-router","inter-vlan-routing"].includes(c))))
     return reject("hosted_only","Installer le rôle sur le serveur.");
    run=()=>registry.setProfileNetworkCapability(target,p.capability,p.enabled);break;
   case "profile.poe":
    if(typeof p.enabled!=="boolean")break;
    run=()=>registry.setProfilePoe(target,p.enabled);break;
   case "asset.extension.add":
    if(!obj(p.group))break;
    run=()=>registry.addExtension(target,p.group);break;
   case "asset.extension.remove":
    if(!id(p.extensionId))break;
    run=()=>registry.removeExtension(target,p.extensionId);break;
   case "asset.library.create":
    if(target!=="registry"||!obj(p.profile)||!obj(p.info))break;
    run=()=>instantiateLibraryAsset(registry,p);break;
   case "place.create":
    if(target!=="registry"||typeof p.name!=="string"||(p.parentId!=null&&!id(p.parentId)))break;
    run=()=>registry.createPlace(p);break;
   case "asset.create":
    if(target!=="registry"||!id(p.profileId)||!obj(p.info)||typeof p.info.name!=="string")break;
    if(legacyServer(registry.getProfile(p.profileId)))return reject("legacy_profile","Créer un ordinateur de type Serveur.");
    run=()=>registry.createAsset(p.profileId,p.info);break;
   case "asset.power.set":
    if(typeof p.poweredOn!=="boolean"||Object.keys(p).length!==1)break;
    run=()=>registry.setAssetPower(target,p.poweredOn);break;
   case "asset.update":
    if(!obj(p.info))break;
    run=()=>registry.updateAsset(target,p.info);break;
   case "asset.move":
    if(!own(p,"placeId")||(p.placeId!==null&&!id(p.placeId)))break;
    run=()=>registry.moveAssetToPlace(target,p.placeId);break;
   case "network.ipv4.set":
    if(registry.getAsset(target)?.ports.some(port=>port.id===p.portId&&port.type==="cellular"))
     return reject("cellular_automatic","L’adressage mobile utilise le DHCP Internet.");
    if(!id(p.portId)||!own(p,"configuration")||!(p.configuration===null||obj(p.configuration)))break;
    // Cette commande configure le client ; une acquisition DHCP appartient au moteur.
    if(p.configuration?.mode==="dhcp"&&(p.configuration.address!==null||p.configuration.prefix!==null||p.configuration.gateway!==null||!Array.isArray(p.configuration.dns)||p.configuration.dns.length!==0))break;
    run=()=>registry.setAssetInterfaceIpv4(target,p.portId,p.configuration);break;
   case "network.wifi.connect":
    if(!id(p.portId)||!id(p.apId)||!id(p.ssidId))break;
    run=()=>connectAssemblyWifi(registry,target,p.portId,p.apId,p.ssidId);break;
   case "network.wifi.disconnect":
    if(!id(p.portId))break;
    run=()=>disconnectAssemblyWifi(registry,target,p.portId);break;
   case "network.wifi.set":
    if(!id(p.portId)||!own(p,"configuration")||!(p.configuration===null||obj(p.configuration)))break;
    run=()=>registry.setAssetClientWifi(target,p.portId,p.configuration===null?null:{ssid:p.configuration.ssid,security:p.configuration.security,password:p.configuration.password});break;
   case "asset.field":
    if(!id(p.key)||!own(p,"value"))break;
    run=()=>registry.setAssetField(target,p.key,p.value);break;
   case "component.add":
   case "component.update":
   case "component.remove":{
    if(!["cpu","ram","disk","screen","camera","scanner"].includes(p.kind)||
       (c.type!=="component.remove"&&!obj(p.info))||
       (c.type!=="component.add"&&!id(p.componentId)))break;
    if(p.kind==="cpu"){
     if(c.type==="component.add")run=()=>registry.addAssetProcessor(target,p.info);
     else if(c.type==="component.update")run=()=>registry.updateAssetProcessor(target,p.componentId,p.info);
     else run=()=>registry.removeAssetProcessor(target,p.componentId);
    }else{
     if(c.type==="component.add")run=()=>registry.addAssetComponent(target,p.kind,p.info);
     else if(c.type==="component.update")run=()=>registry.updateAssetComponent(target,p.kind,p.componentId,p.info);
     else run=()=>registry.removeAssetComponent(target,p.kind,p.componentId);
    }
    break;
   }
   case "cable.internet.add":
    if(target!=="registry"||!id(p.type))break;
    run=()=>registry.addInternetPort(p.type);break;
   case "cable.internet.remove":
    if(target!=="registry"||!id(p.portId))break;
    run=()=>registry.removeInternetPort(p.portId);break;
   case "cable.create":
    if(target!=="registry"||(p.connectors!==undefined&&!Array.isArray(p.connectors)))break;
    run=()=>registry.createCable(p);break;
   case "cable.connect":
    if(target!=="registry"||!id(p.fromPortId)||!id(p.toPortId))break;
    if(storageState?.mounts.some(m=>[p.fromPortId,p.toPortId].includes(m.portId)))return reject("port_unavailable","Port occupé par une clé USB.");
    run=()=>{
     const points=registry.listCablePoints(),a=points.find(x=>x.portId===p.fromPortId),b=points.find(x=>x.portId===p.toPortId);
     if(!a||!b)return {success:false,code:"not_found",message:"Port introuvable."};
     const opposite={female:"male",male:"female",socket:"plug",plug:"socket"};
     const connectors=[a,b].map(x=>x.socket?.replace(/-(female|male|socket|plug)$/,(_,v)=>"-"+opposite[v]));
     return registry.connectNewCable(p.fromPortId,p.toPortId,connectors);
    };break;
   case "cable.attach":
    if(![0,1].includes(p.end)||!id(p.portId))break;
    if(storageState?.mounts.some(m=>m.portId===p.portId))return reject("port_unavailable","Port occupé par une clé USB.");
    run=()=>registry.connectCableEnd(target,p.end,p.portId);break;
   case "cable.detach":
    if(![0,1].includes(p.end))break;
    run=()=>registry.disconnectCableEnd(target,p.end);break;
   case "cable.remove":
    if(Object.keys(p).length)break;
    run=()=>registry.deleteCable(target);break;
   case "cable.update":
    if(!Array.isArray(p.connectors))break;
    run=()=>registry.updateCableConnectors(target,p.connectors);break;
   case "outlet.create":
    if(target!=="registry"||typeof p.name!=="string"||(p.placeId!=null?!id(p.placeId):typeof p.location!=="string"))break;
    run=()=>registry.createWallOutlet(p);break;
   case "panel.create":
    if(target!=="registry"||typeof p.name!=="string"||!id(p.placeId))break;
    run=()=>registry.createPanel(p);break;
   case "panel.move":
    if(!id(p.placeId))break;
    run=()=>registry.movePanelToPlace(target,p.placeId);break;
   case "panel.remove":
    if(Object.keys(p).length)break;
    run=()=>registry.removePanel(target);break;
   case "asset.remove":
    if(Object.keys(p).length)break;
    if(storageState?.mounts.some(m=>m.assetId===target))return reject("usb_mounted","Retirer la clé USB avant de supprimer l'équipement.");
    run=()=>registry.removeAsset(target);break;
   default:return reject("unsupported_command","Commande non prise en charge.");
  }
  if(!run)return reject("invalid_command","Paramètres ou cible invalides.");
  busy=true;
  try{
   const before=registry.exportState(),previousNetwork=network,previousProjection=projection,previousPrint=printState,previousPrintVersion=printVersion,previousStorage=storageState,previousScan=scanState,previousScanVersion=scanVersion;
   const undoRemoval=c.type==="asset.remove"?registry.checkpointAssetRemoval(before):null;
   let result,changed;
   try{
    const monitor=ccConfig.stations.filter(x=>(x.goal?.failure==="offline"||x.goal?.requireConnection)&&
     /^(asset|cable|network|winprint[.]webSave)/.test(c.type)&&!scannerOnline(x.pc,x.scanner));
    result=run();
    if(result.success&&originalDef(target)&&(c.type==="asset.update"||c.type.startsWith("component."))){
     try{restoreOriginals(definition.scanOriginals,paperState,registry.listAdministrativeAssets());}
     catch{result={success:false,code:"original_device",message:"Caractéristiques incompatibles avec les originaux."};}
    }
    if(canonJob){
     const j=canonJob;
     j.status=result.success?"done":"failed";
     if(!result.success)j.error=result.message;
     j.scanId=result.attempt?.id??null;
     if(result.delivery)j.delivery=copy(result.delivery);
     if(result.attempt?.author)j.accountId=result.attempt.author.accountId;
     const assessment=canon.assess(j,preset(target)?.goal);
     result.detail033={operation:"canonSend",scanner:target,changed:true,id:j.id,scanId:j.scanId,
      success:result.success,destination:j.destination,settings:j.settings,original:j.original,
      code:result.code,...(j.spaceId?{spaceId:j.spaceId}:{}),...assessment};
     if(j.acquisition){
      const pages=materialize(target,j).document.pages;
      const refs=j.seriesListed?acquisitionRefs(j):{acquisition:j.acquisition.revision};
      delete j.seriesListed;
      Object.assign(result.detail033,{version:2,actorId:getScanActor()??null,...refs,
       pageCount:pages.length,quality:pages.map(p=>p.quality),received:result.success&&result.attempt?.status==="termine",
       ...(j.folderId?{folderId:j.folderId}:{})});
     }
    }
    // Le formulaire historique reste disponible. Un envoi réel depuis ce
    // formulaire ne doit pas faire disparaître une erreur de confidentialité.
    if(c.type==="scan.submit"&&!canonJob&&result.attempt&&preset(target)?.goal){
     const goal=preset(target).goal;
     const disclosed=p.destination==="smtp"&&result.success&&p.to.split(/[;,]/).some(to=>
      goal.destination!=="smtp"||to.trim().toLowerCase()!==goal.to.toLowerCase());
     result.detail033={operation:"canonLegacy",scanner:target,pc:goal.pc,scanId:result.attempt.id,
      destination:p.destination,success:result.success,changed:true,disclosed};
    }
    if(result.success&&panels.length&&["storage.usb.mount","storage.usb.remove"].includes(c.type)){
     canonCandidate=copy(panels);canon.transfer(canonCandidate,c.type,p.spaceId,target);
    }
    if(!result.success&&!result.detail033&&c.type!=="winprint.probe"&&printCandidate===undefined&&scanCandidate===undefined&&!sessionAction){
     if(identityTransaction)smb.rollback();
     if(mailTransaction)mail.rollback();
     if(cloudTransaction)cloud.rollback();
     if(registry.exportState().revision!==before.revision){if(undoRemoval)undoRemoval();else registry=validateRegistry(before);}
     return reject(result.code,result.message);
    }
    const web=result.success&&c.type==="winprint.webSave"&&result.detail033.changed?result.detail033:null;
    const registryChanged=registry.exportState().revision!==before.revision;
    if(storageEnabled&&(registryChanged||storageCandidate!==undefined))
     storageCandidate=storageFor(registry,definition,storageCandidate??storageState,storageV29).exportState();
    if(registryChanged&&storageEnabled)scanCandidate=scanStateFor(registry,definition,storageCandidate??storageState,scanCandidate??scanState,storageV29);
    if(registryChanged){
     const next=printStateFor(registry,printCandidate??printState);
     for(const a of before.assets){
      if(a.status==="En service"&&a.poweredOn!==false&&registry.getAsset(a.id)?.status!=="En service"&&own(next,a.id)){
       const spool=printEngine(a.id,next[a.id]);spool.syncPrinterState();next[a.id]=spool.exportState();
      }
     }
     printCandidate=next;
    }
    // Réconcilier la réception et la sortie par le couple imprimante / travail.
    if(printCandidate&&["print.advance","print.cancel"].includes(c.type)){
     for(const [pc,state] of Object.entries(spoolState.pcs)){
      for(const j of state.jobs){
       if(j.status!=="transferred"||j.receipt.printerId!==target)continue;
       const native=printCandidate[target]?.jobs.find(n=>n.id===j.receipt.nativeId);
       if(!["imprime","annule"].includes(native?.status))continue;
       spoolCandidate??=copy(spoolState);
       const local=spoolCandidate.pcs[pc].jobs.find(x=>x.jobId===j.jobId);
       local.status=native.status==="imprime"?"printed":"cancelled";
       if(local.status==="printed")local.receipt.completed=new Date().toISOString();
      }
     }
    }
    const printChanged=printCandidate!==undefined&&JSON.stringify(printCandidate)!==JSON.stringify(printState);
    const storageChanged=storageCandidate!==undefined&&JSON.stringify(storageCandidate)!==JSON.stringify(storageState);
    const scanChanged=scanCandidate!==undefined&&JSON.stringify(scanCandidate)!==JSON.stringify(scanState);
    changed=paperCandidate!==undefined||canonCandidate!==undefined||centerCandidate!==undefined||!!web||spoolCandidate!==undefined||windowsCandidate!==undefined||outlookCandidate!==undefined||sessionAction||identityTransaction||mailTransaction||cloudTransaction||smtpConfigCandidate!==undefined||registryChanged||clockCandidate!==undefined||dnsCandidate!==undefined||printChanged||storageChanged||scanChanged;
    if(changed){
     const candidate=projectAssemblyNetwork(registry,definition);
     if(dnsCandidate){
      network=dnsCandidate;
     }else if(clockCandidate){
      network=clockCandidate;
     }else if(dhcpCandidate?.success){
      network=dhcpCandidate.state;
      result={...result,lease:copy(dhcpCandidate.lease),dhcpStatus:dhcpCandidate.dhcpStatus,configuration:copy(dhcpCandidate.configuration)};
     }else if(JSON.stringify(candidate.scenario)!==JSON.stringify(projection.scenario)||web&&result.modify||c.type==="network.ipv4.set"||(c.type==="network.admin.configure"&&p.operation==="setAssetManagementConfig")){
      const reset=web?[interfaceObjectId(web.printerId,web.portId)]:c.type==="network.ipv4.set"?[interfaceObjectId(target,p.portId)]:c.type==="network.admin.configure"&&p.operation==="setAssetManagementConfig"?[interfaceObjectId(target,"management")]:[];
      network=reconcileAssemblyNetwork({previousScenario:projection.scenario,previousState:network,nextScenario:candidate.scenario,resetInterfaceIds:reset});
     }
     if(web&&result.modify&&p.configuration.mode==="dhcp"){
      const acquired=requestDirectDhcpCandidate({registry,projection:candidate,state:network,assetId:web.printerId,portId:web.portId,commandId:c.id});
      if(!acquired.success||(!web.after.apipa&&acquired.dhcpStatus.startsWith("apipa")))throw Error("Aucun bail DHCP disponible.");
      network=acquired.state;
     }
     if(c.type==="network.cellular.configure"&&p.active&&registry.getAsset(target)?.status==="En service"){
      const acquired=requestDirectDhcpCandidate({registry,projection:candidate,state:network,assetId:target,portId:p.portId,commandId:c.id});
      if(!acquired.success)throw Error(acquired.code);
      network=acquired.state;
      result={...result,configuration:acquired.configuration,dhcpStatus:acquired.dhcpStatus,lease:acquired.lease};
     }
     if(["asset.create","asset.library.create","asset.update","asset.power.set","cable.connect","cable.attach","network.admin.configure","network.ipv4.set"].includes(c.type)){
      const affected=c.type.startsWith("cable.")?()=>true:m=>m.assetId===target||c.type==="asset.create"||c.type==="asset.library.create";
      network=acquireInternet(network,candidate,c.id,affected);
     }
     // À la création, lancer une première demande réelle de gestion DHCP.
     // Ne jamais réacquérir les baux des actifs déjà présents ou restaurés.
     if(["asset.create","asset.library.create"].includes(c.type)&&result.asset?.status==="En service"){
      const created=registry.getAsset(result.asset.id);
      for(const m of candidate.mapping.filter(x=>x.assetId===created.id&&(x.medium==="management"||created.routerConfig?.interfaces?.[x.portId]?.mode==="dhcp"))){
       if(network.objectsById[m.objectId]?.config.ipv4?.mode!=="dhcp"||network.objectsById[m.objectId].config.ipv4.address)continue;
       const acquired=requestDirectDhcpCandidate({registry,projection:candidate,state:network,assetId:m.assetId,portId:m.portId,commandId:c.id+"/initial-dhcp/"+m.portId});
       if(acquired.success)network=acquired.state;
      }
     }
     // Répercuter seulement les états DHCP modifiés par la réconciliation.
     for(const m of candidate.mapping){
      const ip=network.objectsById[m.objectId]?.config.ipv4;
      if(ip?.mode!=="dhcp")continue;
      if(m.medium==="management"){
       const v=registry.getAsset(m.assetId).managementConfig,options=network.objectsById[m.objectId].config.networkOptions;
       const next={assetId:m.assetId,mode:"dhcp",address:ip.address,prefix:ip.prefix,gateway:options.gateway,dns:options.dns,lease:ip.lease??null};
       if(JSON.stringify(v)!==JSON.stringify(next)){const result=registry.setAssetManagementConfig(m.assetId,next);if(!result.success)throw Error(result.message);}
       continue;
      }
      const v=registry.listAssetNetworkInterfaces(m.assetId).find(x=>x.id===m.portId)?.ipv4;
      const options=network.objectsById[m.objectId].config.networkOptions;
      if(v&&(v.address!==ip.address||v.prefix!==ip.prefix||v.gateway!==options.gateway||
         JSON.stringify(v.dns)!==JSON.stringify(options.dns))){
       const saved=mirrorDhcp(m.assetId,m.portId,{...v,address:ip.address,prefix:ip.prefix,gateway:options.gateway,dns:options.dns});
       if(!saved.success)throw Error(saved.message);
      }
     }
     validateDirectState(registry,candidate,network);
     if(["asset.create","asset.library.create"].includes(c.type)&&result.asset)result={...result,asset:registry.getAsset(result.asset.id)};
     projection=candidate;
     if(smb&&(registryChanged||identityTransaction))smb.validate();
     if(cloud&&registryChanged)cloud.validate();
     if(mail&&registryChanged){mail.validate();if(mail.sourceIds().some(id=>!own(scanCandidate??scanState,id)))throw Error("Multifonction SMTP incohérent");}
    }
    for(const {pc,scanner} of monitor)if(changed&&scannerOnline(pc,scanner)){
     centerCandidate??=copy(center);
     const physical=c.type==="cable.attach"||c.type==="cable.connect";
     connection(centerCandidate,pc,scanner,physical?{operationId:c.id,actorId:getScanActor()}:null);
    }
    if(printCandidate!==undefined){printState=printCandidate;if(Object.keys(printState).length)printVersion=true;}
    if(storageCandidate!==undefined)storageState=storageCandidate;
    if(scanCandidate!==undefined){scanState=scanCandidate;if(Object.keys(scanState).length)scanVersion=true;}
    if(identityTransaction)smb.commit();
    if(mailTransaction)mail.commit();
    if(outlookCandidate!==undefined)outlookState=outlookCandidate;
    if(cloudTransaction)cloud.commit();
    if(smtpConfigCandidate!==undefined)mail.configure(target,smtpConfigCandidate);
    if(c.type==="asset.power.set"&&registryChanged&&spoolState.pcs[target]){
     spoolCandidate=copy(spoolState);
     const service=spoolCandidate.pcs[target];
     service.running=p.poweredOn&&["auto","delayed"].includes(service.startup);
     for(const j of service.jobs)if(j.status==="processing")j.status="queued";
    }
    if(web){
     const ip=assemblyInterfaceIp(registry,{assetId:web.printerId,portId:web.portId});
     Object.assign(web.after,{mode:ip.mode,address:ip.address,prefix:ip.prefix,gateway:ip.gateway??null});
     // Vérification automatique du port réellement utilisé sur le poste, sans soumettre de travail.
     const windows=windowsPrinters[target]??empty();
     const found=ip.address&&identifyPrinter(target,{ip:ip.address,number:9100});
     web.connectedIds=found?.device?.assetId===web.printerId?windows.devices.filter(d=>windows.ports.some(t=>
       t.name===d.port&&t.ip===ip.address&&t.number===9100)).map(d=>d.id):[];
     if(web.after.apipa)noApipa.delete(web.printerId);else noApipa.add(web.printerId);
     if(web.before.address!==web.after.address)
      for(const [key,s] of webSessions)if(s.printerId===web.printerId)webSessions.delete(key);
    }
    if(result.success&&["asset.remove","asset.power.set","network.ipv4.set","network.dhcp.release","network.dhcp.request"].includes(c.type))
     for(const [key,s] of webSessions)if(s.pc===target||s.printerId===target)webSessions.delete(key);
    if(c.type==="asset.remove"&&result.success)noApipa.delete(target);
    if(spoolCandidate)spoolState=spoolCandidate;
    if(c.type==="asset.remove"&&result.success){
     delete spoolState.pcs[target];spoolState.emptyTrays=spoolState.emptyTrays.filter(id=>id!==target);
    }
    if(paperCandidate)Object.assign(currentPaper(target),paperCandidate);
    if(canonCandidate)panels=canonCandidate;
    if(c.type==="asset.remove"&&result.success)panels=panels.filter(s=>s.scanner!==target);
    if(centerCandidate)center=centerCandidate;
    if(c.type==="asset.remove"&&result.success){
     center.sessions=center.sessions.filter(s=>s.pc!==target&&s.scanner!==target);
     center.devices=center.devices.filter(d=>d.scanner!==target);
    }
    if(windowsCandidate)windowsPrinters=windowsCandidate;
    if(c.type==="asset.remove"&&result.success)delete windowsPrinters[target];
   }catch(e){if(cloudTransaction)cloud.rollback();if(mailTransaction)mail.rollback();if(identityTransaction)smb.rollback();if(undoRemoval)undoRemoval();else registry=validateRegistry(before);network=previousNetwork;projection=previousProjection;printState=previousPrint;printVersion=previousPrintVersion;storageState=previousStorage;scanState=previousScan;scanVersion=previousScanVersion;return reject("network_projection_rejected",e.message);}
   if(c.type==="asset.remove"&&vpnRegistry===registry)vpn.invalidateRemoval(target,result.wifiDisconnected);
   applied.add(c.id);
   if(changed){
    if(c.type==="network.hosted"&&p.action==="restart")schedule(registry.getAsset(target),p.service);
    revision++;
    const event={revision,type:c.type,targetId:target,commandId:c.id};
    for(const listener of [...listeners])try{listener(copy(event));}catch{/* Un abonné ne compromet pas la mutation. */}
   }
   return {status:"applied",revision,changed,result:copy(result)};
  }finally{busy=false;}
 }
 function subscribe(listener){
  if(typeof listener!=="function")throw TypeError("Abonné invalide");
  listeners.add(listener);
  return ()=>listeners.delete(listener);
 }
 // Échéance persistée par rôle. Une restauration reprend le délai restant.
 function schedule(asset,service){
  const at=asset?.[service+"RestartAt"];
  if(!at)return;
  const timer=setTimeout(()=>{
   const current=registry.getAsset(asset.id);
   if(current?.[service+"RestartAt"]!==at)return;
   if(Date.now()<at)return schedule(current,service);
   dispatch({commandVersion:1,id:"resume-"+asset.id+"-"+service+"-"+at+"-"+revision,
    type:"network.hosted",targetId:asset.id,params:{service,action:"resume"}});
  },Math.min(3000,Math.max(0,at-Date.now())));
  timer.unref?.();
 }
 for(const asset of registry.listAssets())for(const service of ["dns","dhcp"])schedule(asset,service);
 return {dispatch:c=>dispatch(c),query,subscribe,getSnapshot,exportState,...(storageV29?{dispatchStorageTick:c=>c?.type==="storage.raid.rebuild.tick"?dispatch(c,true):reject("forbidden","Commande interne invalide.")}:{})};
}
