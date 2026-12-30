import {serviceTargets} from "./profile-kind-v28.js?v=28.1";
/* Configuration enseignant additive des autorités natives.
 * Le parc, les baux, les journaux, les fichiers et les profils existants ne sont
 * jamais reconstruits à partir d'une fixture. Le candidat est validé par
 * createAssembly avant toute substitution dans l'hôte fonctionnel.
 */
import {createMailEngine} from "./mail-core.js";
import {createCloudCore} from "./cloud-core-v1.js";
const copy=structuredClone;
const required=(v,m)=>{if(!v)throw Error(m);return v;};
const str=(v,m)=>required(typeof v==="string"&&v.trim()&&v===v.trim()&&v,m);
const emptyIdentity=()=>({format:"identity-access-state",schemaVersion:1,revision:0,
 nextIds:{domain:0,account:0,group:0,folder:0,file:0,share:0,session:0,profile:0,driveRule:0,ou:0},
 domain:null,machineMemberships:[],organizationalUnits:[],accounts:[],groups:[],groupMemberships:[],
 administratorAssignments:[],folders:[],files:[],shares:[],sessions:[],profiles:[],driveMappingRules:[]});
const nextId=(s,k)=>k+"-"+(s.nextIds[k]=(s.nextIds[k]??0)+1);
const smtpBlank=()=>({email:"",host:"",port:"587",security:"starttls",username:"",password:""});
export function serviceDefinitions(scenario){
 return Object.fromEntries(["identity","mail","cloud"].filter(k=>Object.hasOwn(scenario,k)).map(k=>[k,copy(scenario[k])]));
}
export function withServiceDefinitions(scenario,definitions){
 if(!definitions||typeof definitions!=="object"||Array.isArray(definitions)||Object.keys(definitions).some(k=>!["identity","mail","cloud"].includes(k)))throw Error("Définitions de services invalides.");
 const next=copy(scenario);
 for(const k of ["identity","mail","cloud"])delete next[k];
 return {...next,...copy(definitions)};
}
export function prepareServiceChange({scenario,state,assembly,operation}){
 const next=copy(scenario),saved=copy(state),modules=saved.modules;
 required(next.storage&&modules.storage,"Stockage commun requis.");
 required(operation&&typeof operation.type==="string","Opération de configuration invalide.");
 const {type,assetId,portId}=operation;
 const asset=required(assembly.query({type:"asset.get",targetId:assetId}).asset,"Matériel introuvable.");
 const profile=assembly.query({type:"profile.list"}).profiles.find(p=>p.id===asset.profileId);
 const mapping=assembly.query({type:"network.projection"}).mapping.find(m=>m.assetId===assetId&&m.portId===portId&&!m.configurationDeferred&&["ethernet-rj45","ethernet-fibre","wifi","cellular"].includes(m.medium));
 required(mapping,"Choisir une interface réseau cliente projetée.");
 const {server,computer,mfc}=serviceTargets(asset,profile);
 const endpoint={assetId,portId};
 const network=()=>assembly.query({type:"network.snapshot"}).state;
 function requireAddress(m){
  const entry=assembly.query({type:"network.projection"}).mapping.find(p=>p.assetId===m.assetId&&p.portId===m.portId&&!p.configurationDeferred);
  const ip=entry&&network().objectsById[entry.objectId]?.config.ipv4;
  required(entry&&entry.administrativeStatus==="En service"&&assembly.query({type:"asset.power",targetId:m.assetId}).available&&ip?.address,"Configurer une adresse IPv4 sur une interface en service avant cette opération.");
  return ip;
 }
 function requireDomainReachability(d,s){
  requireAddress(endpoint);
  required(s.domain.controllerAssetIds.some(id=>{
   const dc=d.machines.find(m=>m.assetId===id);
   return dc&&assembly.query({type:"network.applicationReachability",sourceId:assetId,sourcePortId:portId,targetId:id,targetPortId:dc.portId,service:"ad-ds"}).status==="reachable";
  }),"Aucun contrôleur de domaine AD DS joignable depuis cette interface.");
 }
 const activate=[],deactivate=[];
 function identity(){
  if(!next.identity){
   next.identity={scenario:{format:"identity-access-scenario",schemaVersion:1,state:emptyIdentity()},machines:[],servers:{},scanPaths:{}};
   modules.identity=emptyIdentity();modules.smb={};
  }
  return next.identity;
 }
 function mail(){
  // L’autorité Identity vide permet de configurer le serveur avant les postes.
  identity();
  if(!next.mail){next.mail={servers:[],sources:[],smtpConfig:{},receivers:[],outlook:true};modules.mail={};modules.smtp={};modules.outlook={};}
  if(next.mail.outlook!==true){next.mail.outlook=true;modules.outlook??={};}
  return next.mail;
 }
 function cloud(){
  if(!next.cloud){next.cloud={services:[],sources:[]};modules.cloud={};}
  return next.cloud;
 }
 switch(type){
  case "identity.machine.add":{
   required(server||computer||mfc,"Poste, serveur ou multifonction requis.");
   const d=identity(),s=modules.identity;
   required(!d.machines.some(m=>m.assetId===assetId),"Matériel déjà raccordé à Identity Access.");
   d.machines.push({...endpoint,kind:server?"server":mfc?"mfc":"computer"});
   if(mfc){d.scanPaths[assetId]=[];modules.smb[assetId]=[];}
   else{
    const login=str(operation.login,"Identifiant administrateur local obligatoire."),id=nextId(s,"account");
    s.accounts.push({id,kind:"local",ownerId:assetId,login,displayName:login,enabled:true,locked:false,credentialRevision:0,ouId:null});
    s.administratorAssignments.push({principalId:id,scope:"machine",machineId:assetId});
    if(server){required(!/[\\/\s]/.test(asset.name)&&!Object.keys(d.servers).some(n=>n.toLowerCase()===asset.name.toLowerCase()),"Nom de serveur SMB unique, sans espace.");d.servers[asset.name]=assetId;}
   }
   break;
  }
  case "identity.domain.create":{
   required(server,"Choisir un serveur pour le contrôleur de domaine.");
   const d=identity(),s=modules.identity;
   required(d.machines.some(m=>m.assetId===assetId&&m.kind==="server"&&m.portId===portId),"Raccorder d'abord ce serveur à Identity Access.");
   required(!s.domain,"Un domaine est déjà configuré.");
   requireAddress(endpoint);
   const shortName=str(operation.shortName,"Nom court obligatoire."),dnsName=str(operation.dnsName,"Nom DNS obligatoire."),login=str(operation.login,"Administrateur de domaine obligatoire.");
   required(/^[A-Za-z0-9-]+$/.test(shortName)&&/^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(dnsName),"Noms de domaine invalides.");
   const id=nextId(s,"domain"),accountId=nextId(s,"account");
   s.domain={id,shortName,dnsName,controllerAssetIds:[assetId]};
   const membership=s.machineMemberships.find(x=>x.machineId===assetId);
   if(membership)membership.joined=true;else s.machineMemberships.push({machineId:assetId,joined:true,ouId:null});
   s.accounts.push({id:accountId,kind:"domain",ownerId:id,login,displayName:login,enabled:true,locked:false,credentialRevision:0,ouId:null});
   s.administratorAssignments.push({principalId:accountId,scope:"domain"});activate.push("ad-ds");break;
  }
  case "identity.domain.join":
  case "identity.domain.controller.add":{
   const d=identity(),s=modules.identity;
   required(s.domain,"Créer d'abord le domaine.");
   required(d.machines.some(m=>m.assetId===assetId&&m.kind!=="mfc"&&m.portId===portId),"Machine Identity requise.");
   requireDomainReachability(d,s);
   if(type==="identity.domain.controller.add"){
    required(server&&!s.domain.controllerAssetIds.includes(assetId),"Nouveau serveur contrôleur requis.");
    s.domain.controllerAssetIds.push(assetId);activate.push("ad-ds");
   }
   const m=s.machineMemberships.find(x=>x.machineId===assetId);
   if(m)m.joined=true;else s.machineMemberships.push({machineId:assetId,joined:true,ouId:null});
   break;
  }
  case "http.service.set":{
   // Identifiant d'opération historique conservé pour les anciens appelants.
   const service=operation.service===undefined?"http":operation.service;
   required(server,"Choisir un serveur Web.");
   required(["http","https"].includes(service),"Protocole Web invalide.");
   required(typeof operation.enabled==="boolean","État de service invalide.");
   requireAddress(endpoint);
   (operation.enabled?activate:deactivate).push(service);break;
  }
  case "identity.smb.enable":{
   required(server&&next.identity?.machines.some(m=>m.assetId===assetId&&m.kind==="server"&&m.portId===portId),"Serveur Identity requis.");
   activate.push("smb");break;
  }
  case "mail.domain.add":{
   required(server,"Choisir un serveur de messagerie.");
   const d=mail(),domain=str(operation.domain,"Nom de domaine obligatoire.").toLowerCase();
   required(/^(?=.{4,253}$)[a-z0-9]+(?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9]+(?:[a-z0-9-]*[a-z0-9])?)+$/.test(domain),"Nom de domaine invalide.");
   required(!d.sources.some(m=>m.assetId===assetId)&&!d.receivers?.some(m=>m.assetId===assetId)&&!d.outlookClients?.some(m=>m.assetId===assetId),"Un client ne peut pas être ce serveur.");
   let entry=d.servers.find(s=>s.assetId===assetId);
   if(!entry){entry={...endpoint,hostNames:[],scenario:{accounts:[],messages:[]}};d.servers.push(entry);}
   required(entry.portId===portId,"Interface du serveur déjà définie.");
   const settings={domain,imap:{port:"993",security:"ssl"},pop3:{port:"995",security:"ssl"},smtp:{port:"587",security:"starttls"}};
   const existing=entry.scenario.mailServer;
   if(!existing)entry.scenario.mailServer=settings;
   const engine=createMailEngine(entry.scenario,modules.mail[assetId]);
   if(existing){const result=engine.createDomain(domain);required(result.success,result.message);}
   for(const name of ["imap."+domain,"pop."+domain,"smtp."+domain]){
    required(!d.servers.some(s=>s!==entry&&s.hostNames.some(n=>n.toLowerCase()===name)),"Alias de serveur déjà utilisé.");
    if(!entry.hostNames.some(n=>n.toLowerCase()===name))entry.hostNames.push(name);
   }
   modules.mail[assetId]=engine.exportState();activate.push("imap","pop3","smtp");break;
  }
  case "mail.mailbox.create":{
   required(server,"Choisir un serveur de messagerie.");
   const d=mail(),entry=required(d.servers.find(s=>s.assetId===assetId&&s.portId===portId&&s.scenario.mailServer),"Créer d'abord un domaine de messagerie.");
   const email=str(operation.email,"Adresse électronique obligatoire.").toLowerCase();
   required(!d.servers.some(s=>s!==entry&&[...s.scenario.accounts,...(modules.mail[s.assetId]?.mailboxes??[])].some(a=>a.email.toLowerCase()===email)),"Boîte déjà configurée sur un autre serveur.");
   const engine=createMailEngine(entry.scenario,modules.mail[assetId]);
   const result=engine.createMailbox({email,password:operation.password,type:operation.protocol});
   required(result.success,result.message);modules.mail[assetId]=engine.exportState();activate.push("smtp",operation.protocol);break;
  }
  case "mail.service.set":{
   const d=mail();required(d.servers.some(s=>s.assetId===assetId&&s.portId===portId),"Serveur de messagerie requis.");
   required(["smtp","imap","pop3","m365"].includes(operation.service)&&typeof operation.enabled==="boolean","Service invalide.");
   (operation.enabled?activate:deactivate).push(operation.service);break;
  }
  case "mail.account.add":{
   required(server,"Choisir un serveur de messagerie.");
   const d=mail(),email=str(operation.email,"Adresse électronique obligatoire."),password=str(operation.password,"Mot de passe fictif obligatoire.");
   const protocol=operation.protocol;required(["imap","pop3","m365"].includes(protocol),"Protocole invalide.");
   required(!d.servers.some(s=>[...s.scenario.accounts,...(modules.mail[s.assetId]?.mailboxes??[])].some(a=>a.email.toLowerCase()===email.toLowerCase())),"Compte déjà configuré.");
   const smtpHost=str(operation.smtpHost,"Nom SMTP obligatoire."),incomingHost=protocol==="m365"?null:str(operation.incomingHost,"Nom entrant obligatoire.");
   const account={email,type:protocol,settings:protocol==="m365"?{username:email,password}:{incomingHost,incomingPort:protocol==="imap"?"993":"995",incomingSecurity:"ssl",incomingUsername:email,incomingPassword:password,outgoingHost:smtpHost,outgoingPort:"587",outgoingSecurity:"starttls",outgoingUsername:email,outgoingPassword:password}};
   let entry=d.servers.find(s=>s.assetId===assetId);
   required(!d.sources.some(s=>s.assetId===assetId)&&!d.receivers?.some(s=>s.assetId===assetId)&&!d.outlookClients?.some(s=>s.assetId===assetId),"Un client ne peut pas être ce serveur.");
   if(entry){required(entry.portId===portId,"Interface du serveur déjà définie.");entry.scenario.accounts.push(account);if(!entry.hostNames.includes(smtpHost))entry.hostNames.push(smtpHost);}
   else{entry={...endpoint,hostNames:[smtpHost],scenario:{accounts:[account],messages:[]}};d.servers.push(entry);}
   const initial=createMailEngine(entry.scenario,modules.mail[assetId]).exportState();modules.mail[assetId]=initial;
   activate.push("smtp",protocol);break;
  }
  case "mail.outlook.add":{
   const d=mail();required(computer&&next.identity.machines.some(m=>m.assetId===assetId&&m.kind==="computer"),"Poste Identity Access requis.");
   required(!d.servers.some(s=>s.assetId===assetId)&&!d.sources.some(s=>s.assetId===assetId)&&!d.receivers?.some(s=>s.assetId===assetId)&&!d.outlookClients?.some(s=>s.assetId===assetId),"Équipement déjà raccordé à la messagerie.");
   (d.outlookClients??=[]).push(endpoint);break;
  }
  case "mail.client.add":{
   const d=mail();
   required(!d.servers.some(s=>s.assetId===assetId)&&!d.sources.some(s=>s.assetId===assetId)&&!d.receivers?.some(s=>s.assetId===assetId)&&!d.outlookClients?.some(s=>s.assetId===assetId),"Équipement déjà raccordé à la messagerie.");
   if(mfc){d.sources.push(endpoint);d.smtpConfig[assetId]=smtpBlank();modules.smtp[assetId]=smtpBlank();}
   else{
    required(computer&&next.identity.machines.some(m=>m.assetId===assetId&&m.kind==="computer"),"Poste Identity Access ou MFC requis.");
    const email=str(operation.email,"Compte de réception requis."),s=required(d.servers.find(s=>[...s.scenario.accounts,...(modules.mail[s.assetId]?.mailboxes??[])].some(a=>a.email.toLowerCase()===email.toLowerCase()&&["imap","pop3"].includes(a.type))),"Compte IMAP/POP inconnu.");
    (d.receivers??=[]).push({...endpoint,serverId:s.assetId,email});
   }
   break;
  }
  case "cloud.account.add":{
   required(server,"Choisir un serveur Cloud.");
   const d=cloud(),url=str(operation.url,"URL HTTPS obligatoire."),login=str(operation.login,"Identifiant obligatoire."),password=str(operation.password,"Mot de passe fictif obligatoire."),path=str(operation.path,"Dossier obligatoire.");
   required(!d.sources.some(s=>s.assetId===assetId),"Équipement déjà client Cloud.");
   let entry=d.services.find(s=>s.assetId===assetId);
   if(!entry){entry={...endpoint,service:{url,enabled:true},accounts:[]};d.services.push(entry);}
   required(entry.portId===portId&&entry.service.url===url,"URL ou interface du serveur déjà définie.");
   const account={id:"account-"+(entry.accounts.length+1),login,password,label:login,enabled:true,folders:[{id:"folder-1",path,files:[]}]};
   entry.accounts.push(account);
   const initial=modules.cloud[assetId]?{...modules.cloud[assetId],accounts:[...modules.cloud[assetId].accounts,account]}:undefined;
   modules.cloud[assetId]=createCloudCore({service:entry.service,accounts:entry.accounts,saved:initial,observe:()=>({status:"unknown"})}).exportState();
   if(entry.service.enabled)activate.push("https");break;
  }
  case "cloud.service.set":{
   const d=cloud(),entry=required(d.services.find(s=>s.assetId===assetId&&s.portId===portId),"Serveur Cloud requis.");
   required(typeof operation.enabled==="boolean","État de service invalide.");
   const engine=createCloudCore({saved:modules.cloud[assetId],observe:()=>({status:"unknown"})});
   required(engine.setServiceEnabled(operation.enabled).success,"État de service refusé.");
   entry.service.enabled=operation.enabled;modules.cloud[assetId]=engine.exportState();
   (operation.enabled?activate:deactivate).push("https");break;
  }
  case "cloud.folder.add":{
   const d=cloud(),entry=required(d.services.find(s=>s.assetId===assetId&&s.portId===portId),"Serveur Cloud requis.");
   const current=required(modules.cloud[assetId],"État Cloud indisponible.");
   const a=required(entry.accounts.find(a=>a.id===operation.accountId),"Compte Cloud introuvable.");
   const savedAccount=required(current.accounts.find(x=>x.id===a.id),"Compte Cloud incohérent.");
   const path=str(operation.path,"Dossier obligatoire.");
   let n=1;while(a.folders.some(f=>f.id==="folder-"+n))n++;
   const folder={id:"folder-"+n,path,files:[]};
   a.folders.push(folder);savedAccount.folders.push(copy(folder));
   modules.cloud[assetId]=createCloudCore({saved:current,observe:()=>({status:"unknown"})}).exportState();break;
  }
  case "cloud.account.setEnabled":{
   const d=cloud(),entry=required(d.services.find(s=>s.assetId===assetId&&s.portId===portId),"Serveur Cloud requis.");
   const current=required(modules.cloud[assetId],"État Cloud indisponible.");
   const a=required(entry.accounts.find(a=>a.id===operation.accountId),"Compte Cloud introuvable.");
   const savedAccount=required(current.accounts.find(x=>x.id===a.id),"Compte Cloud incohérent.");
   required(typeof operation.enabled==="boolean","État du compte invalide.");
   a.enabled=savedAccount.enabled=operation.enabled;
   modules.cloud[assetId]=createCloudCore({saved:current,observe:()=>({status:"unknown"})}).exportState();break;
  }
  case "cloud.client.add":{
   const d=cloud();required(computer||mfc,"Poste ou multifonction requis.");
   required(!d.services.some(s=>s.assetId===assetId)&&!d.sources.some(s=>s.assetId===assetId),"Équipement déjà raccordé au Cloud.");d.sources.push(endpoint);break;
  }
  default:throw Error("Opération de service inconnue.");
 }
 if(next.identity){
  // La définition contient les correspondances, pas une copie de l'annuaire actif.
  next.identity.scenario={format:"identity-access-scenario",schemaVersion:1,state:emptyIdentity()};
  modules.identity??=emptyIdentity();modules.smb??={};
 }
 saved.schemaVersion=next.mail?.outlook?9:next.cloud?8:next.mail?7:next.identity?6:saved.schemaVersion;
 // Le schéma 4 ne contient pas de bloc scan. Seuls les schémas 5 et suivants
 // l'autorisent ; conserver celui qui existe, notamment les journaux MFC.
 if(saved.schemaVersion>=5)modules.scan??={};
 modules.print??={};
 if(next.mail?.outlook)modules.outlook??={};
 if(activate.length||deactivate.length){
  // Le Core exige une véritable configuration IPv4, pas seulement un port projeté.
  required(network().objectsById[mapping.objectId]?.config.ipv4,"Configurer IPv4 sur cette interface avant d’activer ou d’arrêter un service.");
 }
 next.registry=copy(modules.registry);
 return {scenario:next,state:saved,activate:[...activate.map(service=>({type:"network.setApplicationService",targetId:assetId,params:{portId,service,enabled:true}})),...deactivate.map(service=>({type:"network.setApplicationService",targetId:assetId,params:{portId,service,enabled:false}}))]};
}
