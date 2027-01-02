import {resetWindowContext} from "../src/assembly-identity-session-ui-v1.js";
import {floatingView} from "../src/detachable-v29.js";
import {createAgdlpSessions} from "../src/agdlp-session-v28.js?v=28.2";
import {nativeProfileName} from "../src/profile-kind-v28.js?v=28.1";
import {confirmC2} from "../src/c2-modal-v1.js?v=1.0.0";
import {preparePark,resolveSmbCredential,autonomousDefinition,exportAutonomousPark,withAutonomousParkDefinition} from "../src/general-park-v28.js?v=28.3";
import {emptyGeneralScenario} from "../src/general-profiles-v27.js";
import {createNetworkLibrary,createLibraryParc,captureNetworkProfile} from "../src/network-library-v1.js";
import {mountNetworkLibrary} from "../src/network-library-ui-v1.js";
import {mountAssemblyNetCam} from "../src/assembly-netcam-ui-v1.js";
import {mountAssemblyStorage} from "../src/assembly-storage-ui-v1.js";
import {mountStoragePanelV29} from "../src/storage-panel-v29.js";
import {mountAssemblyStandaloneServices} from "../src/assembly-standalone-services-ui-v1.js";
import {mountAssemblyServices} from "../src/assembly-services-ui-v1.js";
import {mountServiceAuthoring} from "../src/service-authoring-ui-v27.js";
import {mountApplicationServiceAdmin} from "../src/assembly-app-service-admin-v27.js";
import {mountAssemblyCloudView} from "../src/assembly-cloud-view-v1.js";
import {mountAssemblyMailInbox} from "../src/assembly-mail-inbox-ui-v1.js";
import {createConvergence} from "../src/functional-host-v26.js";
import {mountParcView} from "../src/parc-ui-v1.js";
import {mountUsers} from "../src/users-ui-v1.js";
import {mountD3Technicians} from "../src/annuaire-v2912.js";
import {mountD3} from "../src/d3-ui-v1.js";
import {mountC2Editor} from "../src/c2-editor-v1.js";
import {mountParkView} from "../src/assembly-park-ui-v1.js";
import {mountAssemblyCabling} from "../src/assembly-cabling-ui-v1.js";
import {mountArchirCore} from "../src/archir-ui-v1.js?v=1.0.15";
import {mountAssemblyAdmin} from "../src/assembly-network-admin-ui-v1.js";
import {mountAssemblyNetwork} from "../src/assembly-network-ui-v1.js";
import {mountComputerAdmin} from "../src/assembly-computer-admin-v27.js";
import {computerEnvironment} from "../src/parc-core-v1.js";
import {mountGeneralRemoteAccess} from "../src/general-remote-access-ui-v27.js";
import {createAssemblyRemoteAccess} from "../src/assembly-remote-access-v1.js";
import {mountDiagnosticWorkspace} from "../src/diagnostic-ui-v29.js";
import {mountDiagnosticTechnical} from "../src/diagnostic-technical-v29.js";
import {diagnosticAssembly} from "../src/diagnostic-adapter-v29.js";
import {mountAssemblyOutlook} from "../src/assembly-outlook-ui-v1.js";
import {mountAssemblyIdentityAdmin,protectedFor} from "../src/assembly-identity-admin-ui-v1.js";
import {mountIdentityLogin} from "../vendor/identity-access-v1/identity-login-ui-v1.js";
import * as identityModule from "../vendor/identity-access-v1/identity-access-core.js";
import {acceptPedagogicalLaunch} from "../src/pedagogical-bridge-v30-1.js";

const get = id => document.getElementById(id);
const element = (tag,text) => {
 const node = document.createElement(tag);
 if (text !== undefined) node.textContent = text;
 return node;
};
const button = (text, handler) => {
 const control = element("button",text);
 control.type = "button";
 control.onclick = handler;
 return control;
};
const demo=document.documentElement.hasAttribute("data-demo");
const role = get("demo-role");
const theme = get("demo-theme");
const media = matchMedia("(prefers-color-scheme: dark)");
const setTheme = () => { document.documentElement.dataset.ctpTheme = theme.value === "auto" ? media.matches ? "dark" : "pure" : theme.value; };
theme.onchange = setTheme;
media.addEventListener("change",setTheme);
setTheme();

function breadcrumb({section,page,asset}) {
 const labels = [section,...(page!==section?[page]:[]),...(asset?[asset]:[])];
 get("parc-breadcrumb").replaceChildren(...labels.map((text,index) => {
  const part = element("span",text);
  if (index===labels.length-1) part.setAttribute("aria-current","page");
  return part;
 }));
}

// L’administrateur du parc autonome ne fait pas partie des utilisateurs du TP.
function genericContext(d3,getTickets){
 const administratorId="system-admin";
 const canOperate=id=>id===administratorId||getTickets()?.listTechnicians().some(a=>a.id===id)===true;
 return {
  administratorId,
  actorIds:tickets=>[administratorId,...tickets.listTechnicians().map(a=>a.id)],
  // C04 : mêmes droits techniques pour les techniciens actifs N1 et N2.
  // C04-S : l'administration des services fait partie des interventions techniques.
  // Users, sauvegardes et accès AGDLP conservent leurs contrôles propres.
  canOperate,
  can:(action,target,context)=>context.actorId===administratorId||
   (canOperate(context.actorId)&&(!action.startsWith("users.")||action==="users.associate"&&!!target)&&!action.startsWith("save.")&&
    action!=="identity.agdlp"),
  d3:{...d3,systemActors:[{id:administratorId,label:"Administration"}]}
 };
}

let active, identityTemplate;
const commandId=()=>crypto.randomUUID();
const library=createNetworkLibrary({storage:localStorage,key:"r2d3-v27-teacher-library"});
async function start(mode,raw,stillAllowed=()=>true,pedagogical=null){
 if(pedagogical&&(demo||mode!=="import"||raw?.format!=="r2d3-functional-state"||raw.version!==2||!raw.users||!raw.d3))
  throw Error("Parc pédagogique fonctionnel V2 requis.");
 const previousRoot=get("parc");
 const saved=raw?.format==="r2d3-functional-state"?raw.assembly:raw;
 const standalone=!demo&&mode==="import"?autonomousDefinition(raw):null;
 const reference=!standalone&&saved?.scenarioId==="v27-convergence-generale-reference";
 const convergence=!standalone&&saved?.scenarioId==="convergence-fonctionnelle-v26";
 const remote=!standalone&&saved?.scenarioId==="acces-distant-v27";
 const fixtures=demo||reference?await import("../recette-convergence-generale-v27/scenario.js"):null;
 if((reference||mode==="reference"||remote||convergence)&&!identityTemplate){
  const response=await fetch(new URL("../vendor/identity-access-v1/cybernet.json",import.meta.url));
  if(!response.ok)throw Error("Le scénario Identity Access est indisponible.");
  identityTemplate=await response.json();
 }
 const prepare=fixtures?.prepareGeneralPark??preparePark;
 let legacy;
 if(!demo&&mode==="empty"){
  const scenario=emptyGeneralScenario();
  scenario.scenarioId="parc-"+commandId();
  scenario.storage.spaces=[];
  legacy={scenario};
 }else if(standalone){
  legacy={scenario:standalone};
 }else if(convergence){
  const {makeConvergenceScenario,makeParcScenario}=await import("../recette-convergence-fonctionnelle-v26/scenario.js");
  legacy={scenario:saved.modules?.identity?makeConvergenceScenario(identityTemplate):makeParcScenario()};
 }else if(remote){
  const {makeRemoteScenario}=await import("../recette-acces-distant-v27/scenario.js");
  legacy={scenario:makeRemoteScenario(identityTemplate).scenario};
 }
 const optionsPark={mode,raw,identityTemplate,identityModule,commandId,storageV29:true};
 const {scenario,native,initialAssembly,sessions}=legacy?preparePark(optionsPark,legacy):prepare(optionsPark);
 const d3={prioritySort:true,allowImpossible:true};
 let bank,windows;
 const {administratorId,actorIds:historicalActorIds,canOperate:historicalCanOperate,...hostOptions}=demo
  ?fixtures.demoContext({native,initialAssembly,raw,d3})
  :genericContext(d3,()=>bank?.tickets);
 let actorId=pedagogical?.actorId??administratorId;
 const canOperate=id=>pedagogical?id===pedagogical.actorId&&
  bank?.tickets.getActor(id)?.active===true&&bank.tickets.getActor(id).supportLevel===pedagogical.supportLevel:historicalCanOperate(id);
 // Les utilisateurs ordinaires sont sélectionnables pour leurs usages USB,
 // sans leur attribuer les droits techniques ou d'administration.
 // Une rétrogradation retire le rôle technique. Le parcours ordinaire
 // n'existe que sur un PC rattaché ou une MFC partagée avec port USB.
 const usbTarget=(user,asset,type)=>asset?.ports.some(p=>p.type==="usb-a")&&
  (type==="Photocopieur multifonction laser couleur"||type==="Ordinateur"&&user.assetIds?.includes(asset.id));
 const actorIds=tickets=>{
  if(pedagogical)return canOperate(pedagogical.actorId)?[pedagogical.actorId]:[];
  const ids=historicalActorIds(tickets);
  const ordinary=bank.users.listUsers({status:"active"}).filter(u=>u.supportLevel===0);
  if(!ordinary.length)return ids;
  const {assets,profiles}=bank.assembly.getSnapshot().registry;
  const types=new Map(profiles.map(p=>[p.id,nativeProfileName(p)]));
  const eligible=ordinary.filter(u=>assets.some(a=>usbTarget(u,a,types.get(a.profileId))));
  return [...new Set([...ids,...eligible.map(u=>u.id)])];
 };
 const canUseUsb=(action,target,ctx,native)=>{
  if(pedagogical&&!canOperate(ctx.actorId))return false;
  if(!native||!["storage.usb.mount","storage.usb.remove"].includes(action))return false;
  let user;try{user=bank?.users.getUser(ctx.actorId);}catch{return false;}
  if(!user?.active)return false;
  const asset=native.query({type:"asset.get",targetId:target}).asset;
  const profile=native.query({type:"profile.list"}).profiles?.find(p=>p.id===asset?.profileId);
  return !!usbTarget(user,asset,nativeProfileName(profile));
 };
 bank = createConvergence({
  scenario,identityModule,resolveSmbCredential,initialAssembly,authoring:true,storageV29:true,canUseUsb,
  // L'ouverture autonome crée une instance distincte. La restauration interne
  // conserve les contrôles de portée du moteur et de D3.
  scope:!demo?(raw?.format==="r2d3-functional-state"?raw.scope:{studentId:"autonome",tpId:scenario.scenarioId})
   :{studentId:"eleve-recette",tpId:convergence
    ?(raw?.scope?.tpId==="convergence-fonctionnelle-v26"?"convergence-fonctionnelle-v26":"techniciens-v27-1.0.2")
    :"convergence-generale-v27"},
  clock:()=>new Date().toISOString(),
  getContext:()=>({actorId,provenance:"student",identitySessionId:windows?.id??null}),
  ...hostOptions,
  ...(pedagogical?{
   pedagogicalLaunch:{state:raw,actorId:pedagogical.actorId,supportLevel:pedagogical.supportLevel},
   pedagogicalDeposit:({state,actorId})=>pedagogical.deposit({state:withAutonomousParkDefinition(state,scenario),actorId})
  }:{}),
  can:(action,target,ctx)=>{
   if(action==="pedagogical.submit")return !!pedagogical&&canOperate(ctx.actorId);
   if(pedagogical)return ctx.actorId===pedagogical.actorId&&(!bank||canOperate(ctx.actorId))&&
    !action.startsWith("save.")&&(!action.startsWith("users.")||["users.addUser","users.updateUser","users.setActive"].includes(action)||action==="users.associate"&&!!target)&&action!=="identity.agdlp"&&action!=="radio.plan.set";
   // Le plan relève de la préparation du parc. Les autres actions
   // héritent des permissions existantes, sans ouvrir de nouveau rôle.
   if(action==="radio.plan.set")return ctx.actorId===administratorId&&hostOptions.can("place.create","registry",ctx);
   if(action==="radio.position.set"||action==="radio.position.remove")return hostOptions.can("asset.move",target,ctx);
   if(action==="radio.client.connect")return hostOptions.can("network.wifi.connect",target,ctx);
   return hostOptions.can(action,target,ctx);
  }
 });
 try{
 if(!pedagogical&&raw?.format==="r2d3-functional-state")bank.restore(raw);
 // Les sessions VPN sont volatiles ; rétablir uniquement celles du parc de référence BK.
 for(const session of sessions){const r=bank.assembly.traceOperation({source:"system",action:"network.vpn.reference.restore",provenance:"system",ticketId:null},()=>bank.assembly.dispatch({commandVersion:1,id:commandId(),type:"network.vpn.remote.connect",...session}));if(r.status!=="applied")throw Error(r.message??r.code);}
 const {assembly,users,tickets,adapters,permits,radio,diagnostic} = bank;
 const exportPark=()=>demo?bank.exportState():exportAutonomousPark(bank,scenario);
 const initialPark=demo||pedagogical?null:exportPark();
 const parc=createLibraryParc({parc:bank.parc,assembly,library,commandId,enforceModelPolicy:true,singleLibrary:true});
 const options=root=>({root,assembly,commandId});
 const canLibrary=()=>permits("asset.library.create","registry");
 const applicationsFor=id=>{const definitions=bank.serviceDefinitions(),identity=definitions.identity?.machines.some(m=>m.assetId===id&&["computer","server"].includes(m.kind));return [
  ...(identity?[{id:"identity-admin",label:"Administration des identités",icon:"settings",mount:args=>mountAssemblyIdentityAdmin({...args,protectedLocalObjects:protectedFor(definitions.identity)})}]:[]),
  ...(identity&&definitions.mail?.outlook&&[...(definitions.mail.receivers??[]),...(definitions.mail.outlookClients??[])].some(m=>m.assetId===id)?[{id:"outlook",label:"Outlook",icon:"outlook",mount:mountAssemblyOutlook}]:[]),
  ...(definitions.cloud?.sources.some(m=>m.assetId===id)?[{id:"cloud",label:"Cloud",icon:"network",mount:args=>mountAssemblyCloudView({...args,mountIdentityLogin,fixedAssetId:id})}]:[])
 ];};
 const remoteCan=({action,assetId,type,command})=>canOperate(actorId)&&permits("remote."+action,assetId)&&(!type||permits(type,command?.targetId??assetId));
 let view, userToOpen, activeUser, ticketNavigation,diagnosticKey,diagnosticAccess;
 windows=createAgdlpSessions(assembly,permits);
 const root=previousRoot.cloneNode(false);
 const userCrumb = name => breadcrumb({section:"Administration",page:"Utilisateurs",asset:name});
 let pendingCable = null;
 const available = name => {
  if(name==="Diagnostic")return diagnostic.list().length>0||!!diagnosticKey&&diagnostic.can(diagnosticKey);
  if (["Lieux","Bibliothèque de profils","Types de garantie","Câblage","Services réseau","Stockage","Messagerie","Cloud"].includes(name)) return canOperate(actorId);
  if(name==="Accès aux équipements")return !!bank.serviceDefinitions().identity&&canOperate(actorId);
  if(name==="Configuration des services")return permits("services.configure",null)&&!!scenario.storage;
  if (name==="Sauvegardes") return ["save.export","save.restore","save.reset"].some(action=>permits(action,null));
  return true;
 };
 function mountSaving({root}) {
  const section = element("section");
  section.className = "parc-block banc-save";
  section.append(element("h2","Sauvegardes"));
  const actions = element("div"), notice = element("p");
  notice.setAttribute("role","status");
  actions.className = "parc-toolbar";
  function report(action, success) {
   try { action();notice.textContent=success; }
   catch (error) { notice.textContent=error.message; }
  }
  if (permits("save.export",null)) actions.append(button("Exporter la sauvegarde",()=>report(()=>{
   const blob = new Blob([JSON.stringify(exportPark(),null,2)],{type:"application/json"});
   const url = URL.createObjectURL(blob), download = element("a");
   download.href=url;
   download.download="r2d3-convergence-generale.json";
   download.click();
   setTimeout(()=>URL.revokeObjectURL(url),1000);
  },"Sauvegarde exportée.")));
  if (permits("save.restore",null)) {
   const label = element("label","Restaurer un JSON "), file = element("input");
   file.type="file";
   file.accept=".json,application/json";
   file.onchange = async () => {
    const selected = file.files[0];
    file.value="";
    if (!selected) return;
    notice.textContent="";
    try {
     const raw = JSON.parse(await selected.text());
     const allowed=()=>section.isConnected&&permits("save.restore",null);
     if(allowed()&&await confirmC2("Remplacer le parc actuel et ses données fonctionnelles ?",root.ownerDocument,"Restaurer")&&allowed())
      await start("import",raw,allowed);
    } catch (error) { notice.textContent="Import JSON impossible. "+error.message; }
   };
   label.append(file);
   actions.append(label);
  }
  if (permits("save.reset",null)) actions.append(button("Réinitialiser",async()=>{
   if(!await confirmC2("Revenir à l’état initial du parc ?",root.ownerDocument,"Réinitialiser")||!permits("save.reset",null))return;
   try{
    if(demo){bank.reset();mount("Parc");}
    else await start("import",initialPark);
   }catch(error){notice.textContent=error.message;}
  }));
  if(permits("save.restore",null))for(const [mode,label] of demo?[["empty","Nouveau parc vide"],["reference","Parc de référence"],["burger-king","Parc Burger King"]]:[["empty","Nouveau parc vide"]]){
   actions.append(button(label,async()=>{
    if(!await confirmC2("Remplacer le parc actuel ? La bibliothèque de modèles est conservée.",root.ownerDocument,"Charger")||!permits("save.restore",null))return;
    try{await start(mode);}catch(e){notice.textContent=e.message;}
   }));
  }
  section.append(actions,notice);
  root.append(section);
  return {destroy:()=>section.remove()};
 }
 // Le diagnostic est un espace hôte optionnel. Le parc vide ne reçoit ni
 // scénario ni ticket, et aucune navigation de diagnostic n'est imposée.
 const identityFor=id=>!!bank.serviceDefinitions().identity?.machines.some(m=>m.assetId===id&&["computer","server"].includes(m.kind));
 const diagnosticApplicationsFor=id=>{
  const apps=applicationsFor(id),asset=assembly.query({type:"asset.get",targetId:id}).asset;
  if(asset?.dhcpServerConfig||asset?.dnsServerConfig)apps.push({id:"services",label:"Services",icon:"settings",mount:mountAssemblyStandaloneServices});
  return apps;
 };
 const sameDiagnostic=(a,b)=>a?.scenarioId===b?.scenarioId&&a?.scenarioVersion===b?.scenarioVersion&&a?.ticketId===b?.ticketId;
 function disposeDiagnosticAccess(){
  const previous=diagnosticAccess;if(!previous)return;
  diagnosticAccess=null;
  try{previous.session.unbindRemote(previous.controller);}finally{previous.controller.destroy();}
 }
 function controllerFor(key,session,descriptor){
  if(diagnosticAccess&&(!sameDiagnostic(diagnosticAccess.key,key)||diagnosticAccess.actorId!==actorId||diagnosticAccess.session!==session))disposeDiagnosticAccess();
  if(!descriptor?.access||!diagnostic.can(key,"access")){disposeDiagnosticAccess();return null;}
  if(diagnosticAccess)return diagnosticAccess.controller;
  const {source,targets}=descriptor.access,activeActor=actorId;
  // Conserver les références historiques d'équipements retirés dans le TP,
  // sans fabriquer de cible ni faire échouer le reste du dialogue.
  const availableTargets=targets.filter(t=>assembly.query({type:"asset.get",targetId:t.assetId}).asset&&identityFor(t.assetId)&&diagnostic.can(key,"access",t.assetId));
  if(!availableTargets.length)return null;
  // Les commandes d'alimentation/redémarrage sont émises par le contrôleur
  // lui-même, hors du bureau. Observer cette frontière native également.
  // Les commandes des applications restent observées dans leur bureau.
  const accessAssembly=diagnosticAssembly({assembly,session,getContext:bank.context,assetId:command=>
   command?.type==="asset.power.set"&&availableTargets.some(t=>t.assetId===command.targetId)?command.targetId:null});
  const controller=createAssemblyRemoteAccess({assembly:accessAssembly,commandId,source,targets:availableTargets,can:request=>{
   const t=availableTargets.find(x=>x.assetId===request.assetId);
   if(!t||actorId!==activeActor||!diagnostic.can(key,"access",request.assetId)||!remoteCan(request))return false;
   if(request.type&&Array.isArray(t.allowedCommands)&&!t.allowedCommands.includes(request.type))return false;
   if(request.action==="physical"&&t.allowPhysical===false||request.action==="restart"&&t.allowRestart===false||request.action==="userIntervention"&&t.allowUserIntervention===false)return false;
   return true;
  }});
  diagnosticAccess={key,session,controller,actorId:activeActor};
  return controller;
 }
 let floating,accessAtOpen,floatingTicket;
 function accessSignature(key,descriptor){
  const ids=[...(descriptor.access?.targets??[]),...(descriptor.technicalTargets??[])].map(t=>t.assetId);
  return JSON.stringify([actorId,tickets.getActor(actorId)?.supportLevel,canOperate(actorId),
   diagnostic.can(key,"access"),ids.map(id=>[id,diagnostic.can(key,"access",id),diagnostic.can(key,"observation",id)])]);
 }
 async function openTicketDiagnostic(ticketId){
  if(!diagnostic.list({ticketId}).length)return false;
  if(floating&&floatingTicket===ticketId){floating.focus();return true;}
  floating?.destroy();
  floatingTicket=ticketId;
  floating=floatingView("Diagnostic",root=>mountDiagnosticPage({root,ticketId}),()=>{
   floating=null;floatingTicket=null;accessAtOpen=null;
   disposeDiagnosticAccess();
  });
  return true;
 }
 function mountDiagnosticPage({root,ticketId=null}){
  if(ticketId===null)floating?.destroy();
  const choices=diagnostic.list({ticketId});
  const header=element("div"),surface=element("div"),notice=element("p");
  notice.setAttribute("role","status");header.className="parc-toolbar";
  if(ticketId!==null){
   const ticket=tickets.observe().tickets.find(t=>t.id===ticketId);
   header.append(element("strong",ticket?"#"+ticket.number+" · "+ticket.title:ticketId),
    button("Retour au ticket",async()=>{
     floating?.destroy();
     if(!document.querySelector(".d3-ticket-heading h2")?.textContent.startsWith("#"+ticket?.number+" ")){
      ticketNavigation={initialTicketId:ticketId};
      if(!await view.select("Tickets"))ticketNavigation=null;
     }
    }));
  }
  root.append(header,surface,notice);let handle,disposed=false;
  function show(key){
   if(disposed)return;handle?.destroy();handle=null;notice.textContent="";
   try{
    if(!diagnostic.can(key))throw Error("Diagnostic non autorisé.");
    const session=diagnostic.open(key),descriptor=diagnostic.describe(key)??{};
    diagnosticKey=key;
    if(ticketId!==null)accessAtOpen=accessSignature(key,descriptor);
    let controller=null;
    try{controller=controllerFor(key,session,descriptor);}
    catch(e){disposeDiagnosticAccess();notice.textContent=e.message;}
    if(descriptor.access&&!controller&&diagnostic.can(key,"access"))notice.textContent=notice.textContent||"Équipement distant indisponible.";
    const targets=descriptor.technicalTargets??[];
    handle=mountDiagnosticWorkspace({root:surface,session,controller,commandId,applicationsFor:diagnosticApplicationsFor,getContext:bank.context,
     manualAuthorization:descriptor.access?.manualAuthorization??[],queryControls:descriptor.queryControls??[],
     labelForAsset:id=>assembly.query({type:"asset.get",targetId:id}).asset?.name??id,labelForActor:id=>tickets.getActor(id)?.label??id,
     canObserve:id=>diagnostic.can(key,"observation",id),
     onError:e=>{notice.textContent=e.message??String(e);},
     mountTechnical:targets.length?args=>mountDiagnosticTechnical({...args,assembly,targets,commandId,getContext:bank.context,applicationsFor:diagnosticApplicationsFor,identityFor,detailFor:id=>parc.detail(id),mountIdentityLogin,
      can:(id,command)=>{
       const t=targets.find(x=>x.assetId===id);
       return !!t&&diagnostic.can(key,"access",id)&&canOperate(actorId)&&(!command||permits(command.type,command.targetId)&&(!Array.isArray(t.allowedCommands)||t.allowedCommands.includes(command.type)));
      },onError:e=>{notice.textContent=e.message??String(e);}}):null,
     mountLocalTechnical:({root,assembly:scoped,assetId})=>{
      const t=descriptor.access?.targets.find(x=>x.assetId===assetId);
      if(!t||t.allowPhysical===false||!remoteCan({action:"physical",assetId}))return null;
      const details=element("details"),panel=element("div");details.append(element("summary","Câblage"),panel);root.append(details);
      let cabling;details.ontoggle=()=>{if(details.open&&!cabling)cabling=mountAssemblyCabling({root:panel,assembly:scoped,commandId,canInfrastructure:()=>false});};
      return {destroy(){cabling?.destroy();details.remove();}};
     }
    });
    if(ticketId===null)breadcrumb({section:"Assistance",page:"Diagnostic",asset:ticketId!==null?"Ticket "+ticketId:key.label});
   }catch(e){notice.textContent=e.message;surface.replaceChildren();}
  }
  if(!choices.length){surface.append(element("p","Aucun diagnostic prévu dans ce contexte."));}
  else if(choices.length===1)show(choices[0]);
  else{
   const chooser=element("select");chooser.setAttribute("aria-label","Choisir un diagnostic");
   chooser.add(new Option("Choisir un diagnostic",""));choices.forEach((k,i)=>chooser.add(new Option(k.label,String(i))));
   chooser.onchange=()=>{if(chooser.value!=="")show(choices[Number(chooser.value)]);};header.append(chooser);
  }
  return {destroy(){disposed=true;handle?.destroy();diagnosticKey=null;root.replaceChildren();}};
 }
 // Les consultations explicites n'exécutent aucune commande métier.
 // Ne stocker ni la recherche libre ni le contenu des colonnes.
 const observe=(action,request,targetId=null)=>{
  if(!pedagogical||!assembly.traceOperation)return;
  assembly.traceOperation({source:"assembly",action,request,targetId},()=>({success:true,changed:false}));
 };
 const views = {
  "Diagnostic":mountDiagnosticPage,
  "Techniciens":({root})=>mountD3Technicians(root,{core:tickets,users,
   onUser:async id=>{userToOpen=id;if(!await view.select("Utilisateurs"))userToOpen=null;},
   onAssigned:async id=>{ticketNavigation={initialAssigneeId:id};if(!await view.select("Tickets"))ticketNavigation=null;},
   onCurrent:async id=>{ticketNavigation={initialTicketId:id};if(!await view.select("Tickets"))ticketNavigation=null;}
  }),
  "Tickets":({root})=>{
   const navigation=ticketNavigation??{};ticketNavigation=null;
   return mountD3(root,{observe,core:tickets,adapters,...d3,...navigation,getContext:bank.context,mountEditor:mountC2Editor,
    canAct:(action,payload)=>permits("d3."+action,payload),
    canOpenDiagnostic:id=>diagnostic.list({ticketId:id}).length>0,onOpenDiagnostic:openTicketDiagnostic,
    onNavigate:name=>breadcrumb({section:"Assistance",page:"Tickets",asset:name})});
  },
  "Utilisateurs":({root})=>{
   const userId=userToOpen;
   userToOpen=null;
   let identityView,userView,unwatch;
   const chooser=element("select"),sessions=windows.choices();
   if(sessions.length>1&&permits("identity.agdlp",null)){
    chooser.setAttribute("aria-label","Session Windows pour AGDLP");
    chooser.add(new Option("Choisir une session Windows pour AGDLP",""));
    for(const s of sessions)chooser.add(new Option(s.label,s.id));
    root.append(chooser);
   }
   const usersView={...users,openAgdlp(reference){
    if(!permits("identity.agdlp",reference))throw Error("Accès AGDLP non autorisé.");
    windows.select(reference,chooser.value);
    return users.openAgdlp(reference);
   }};
   const content=element("section");
   root.append(content);
   function mountUser(id) {
    userView=mountUsers({
     root:content,engine:usersView,can:permits,initialUserId:id,openAsset:id=>view.open(id),
     onNavigate:name=>{activeUser=name;userCrumb(name);},
     openAgdlp:({session,reference})=>{
      const previous=activeUser;
      const back=button("Retour aux utilisateurs",()=>view.select("Utilisateurs"));
      userView.destroy();
      root.prepend(back);
      userCrumb(previous+" · AGDLP");
      chooser.remove();
      const valid=()=>windows.valid(reference,session.id);
      const guarded={...assembly,dispatch:command=>valid()?assembly.dispatch(command):
       {status:"rejected",code:"forbidden",message:"Session Windows non autorisée."}};
      identityView=mountAssemblyIdentityAdmin({...options(content),assembly:guarded,session,assetId:session.machineId,accountId:reference.id,protectedLocalObjects:protectedFor(bank.serviceDefinitions().identity)});
      unwatch=assembly.subscribe(()=>{
       if(valid())return;
       unwatch();
       identityView.destroy();
       content.textContent="Session Windows fermée ou droits insuffisants.";
      });
     }
    });
   }
   mountUser(userId);
   return {
    canLeave:()=>identityView||userView.canLeave(),
    destroy(){unwatch?.();identityView?.destroy();userView.destroy();root.replaceChildren();}
   };
  },
  "Lieux":({root})=>mountParkView({...options(root),mode:"places"}),
  "Bibliothèque de profils":({root,onOpen})=>mountNetworkLibrary({root,library,parc,onOpen,canEdit:canLibrary,mountLocalProfiles:(root,initialProfileId)=>mountParkView({...options(root),mode:"profiles",initialProfileId,embedded:true,allowProfileEditing:true,allowNetworkProfileEditing:true,onSaveNetworkProfile:p=>{
   if(!canLibrary())throw Error("Action non autorisée.");
   const captured=captureNetworkProfile(p),existing=library.listProfiles().find(e=>!e.builtin&&e.profile.name===captured.name);
   library.putProfile(captured,existing?.id);
  }})}),
  "Types de garantie":({root})=>mountParkView({...options(root),mode:"warranties"}),
  "Services réseau":({root})=>mountAssemblyServices(options(root)),
  "Accès aux équipements":({root})=>{floating?.destroy();disposeDiagnosticAccess();return mountGeneralRemoteAccess({...options(root),bank,applicationsFor,can:remoteCan});},
  "Configuration des services":({root})=>mountServiceAuthoring({...options(root),bank,canConfigure:()=>permits("services.configure",null),onConfigured:()=>queueMicrotask(()=>mount("Configuration des services"))}),
  "Stockage":({root})=>mountAssemblyStorage(options(root)),
  "Messagerie":({root})=>mountAssemblyMailInbox(options(root)),
  "Cloud":({root})=>mountAssemblyCloudView({...options(root),mountIdentityLogin}),
  "Sauvegardes":mountSaving,
  "Câblage":({root})=>{
   const cabling=mountAssemblyCabling({...options(root),canInfrastructure:canLibrary});
   if(pendingCable){cabling.selectCable(pendingCable);pendingCable=null;}
   return cabling;
  },
  "Architecture":({root,onOpen})=>mountArchirCore({root,assembly,radio,onOpenAsset:onOpen,onOpenCable:async id=>{
   pendingCable=id;
   if(!await view.select("Câblage"))pendingCable=null;
  }})
 };
 function refreshActor(){
  const actor=tickets.getActor(actorId);
  get("actor-name").textContent=actor?.label??actorId;
  get("actor-role").textContent=actorId===administratorId?"Administrateur":actor?.supportLevel?"Technicien support · N"+actor.supportLevel:"Utilisateur";
  get("actor-avatar").textContent=(actor?.label??actorId).split(" ").map(w=>w[0]).join("");
  role.replaceChildren(...actorIds(tickets).filter(id=>tickets.getActor(id)?.active).map(id=>{
   const a=tickets.getActor(id),option=element("option",a.label+(id===administratorId?" (Administrateur)":""));option.value=id;return option;
  }));
  role.value=actorId;
  role.disabled=!!pedagogical;
  if(pedagogical&&!canOperate(actorId))get("actor-role").textContent="Technicien indisponible";
 }
 function refreshDiagnosticContext(){
  diagnostic.refreshContext();
  if(floating&&(!diagnostic.list({ticketId:floatingTicket}).length||diagnosticKey&&(!diagnostic.can(diagnosticKey)||
     accessAtOpen!==accessSignature(diagnosticKey,diagnostic.describe(diagnosticKey)??{})))){
   floating.destroy();
   return;
  }
  if(diagnosticAccess&&(diagnosticAccess.actorId!==actorId||!diagnostic.can(diagnosticAccess.key,"access")))disposeDiagnosticAccess();
  if(diagnosticKey&&!diagnostic.can(diagnosticKey)){
   const id=diagnosticKey.ticketId;
   queueMicrotask(()=>{if(diagnosticKey&&!diagnostic.can(diagnosticKey)){ticketNavigation=id==null?null:{initialTicketId:id};view?.select(id==null?"Parc":"Tickets");}});
  }
 }
 const unsubscribeActor=tickets.subscribe(()=>{
  if(!actorIds(tickets).includes(actorId)||!tickets.getActor(actorId)?.active){floating?.destroy();disposeDiagnosticAccess();windows.clear();if(!pedagogical)actorId=administratorId;queueMicrotask(()=>mount("Parc"));}
  refreshDiagnosticContext();refreshActor();
 });
 const unsubscribeDiagnosticRestore=assembly.subscribe(e=>{
  if(e.type==="convergence.restore"){resetWindowContext(assembly);floating?.destroy();disposeDiagnosticAccess();}
  if(e.type==="asset.remove"&&floating)floating.destroy();
  if(["asset.create","asset.library.create","asset.remove"].includes(e.type))refreshActor();
 });
 function mount(initial="Parc") {
  view?.destroy();
  refreshActor();
  view=mountParcView({
   root,parc,observe,views,initial,available,onNavigate:breadcrumb,extraAssistance:diagnostic.list().length?["Diagnostic"]:[],extraAdministration:["Types de garantie","Services réseau",...(scenario.storage?["Stockage","Configuration des services"]:[]),...(bank.serviceDefinitions().identity?["Accès aux équipements"]:[]),...(bank.serviceDefinitions().mail?["Messagerie"]:[]),...(bank.serviceDefinitions().cloud?["Cloud"]:[]),"Sauvegardes"],
   users:{
    locked:!!pedagogical,list:()=>users.listUsers(),services:()=>users.listServices(),
    label:u=>[u.firstName,u.lastName,u.email||u.id].join(" · "),
    open:async id=>{userToOpen=id;if(!await view.select("Utilisateurs"))userToOpen=null;}
   },
   administration:{
    key:detail=>computerEnvironment(detail.asset,detail.profile),
    available:detail=>{const a=detail.asset,environment=computerEnvironment(a,detail.profile);return !!(environment&&(canOperate(actorId)||environment==="windows-server"&&scenario.storage&&permits("services.configure",a.id))||a.boxConfig||a.routerConfig||a.wifiConfig||a.vlanConfig||a.printerConsumables||a.netCamera||a.dnsServerConfig||a.dhcpServerConfig);},
    mount:({root,id,detail})=>{
     const environment=computerEnvironment(detail.asset,detail.profile),canDesktop=canOperate(actorId);
     if(environment&&(canDesktop||environment==="windows-server"&&scenario.storage&&permits("services.configure",id))){
      const identityEnabled=!!bank.serviceDefinitions().identity?.machines.some(m=>m.assetId===id&&["computer","server"].includes(m.kind));
      const mountRoles=environment!=="windows-server"?null:scenario.storage&&permits("services.configure",id)?
       surface=>mountApplicationServiceAdmin({...options(surface),assembly:windows.local,bank,assetId:id,canConfigure:()=>permits("services.configure",id)}):
       detail.asset.dnsServerConfig||detail.asset.dhcpServerConfig?surface=>mountAssemblyStandaloneServices({...options(surface),assetId:id}):null;
      return mountComputerAdmin({...options(root),assembly:windows.local,assetId:id,detail,canDesktop,identityEnabled,applications:applicationsFor(id),mountRoles});
     }
     if(detail.asset.netCamera)return mountAssemblyNetCam({...options(root),assetId:id});
     if(!detail.asset.routerConfig&&!detail.asset.vlanConfig&&(detail.asset.dnsServerConfig||detail.asset.dhcpServerConfig))return mountAssemblyStandaloneServices({...options(root),assetId:id});
     const handle=mountAssemblyAdmin({...options(root),permits,mountIdentityLogin,fixedAssetId:id});handle.selectAsset(id);return handle;
    }
   },
   technical:{key:detail=>computerEnvironment(detail.asset,detail.profile),mount:({root,id,detail})=>{
    const details=element("details"), panel=element("div");
    details.append(element("summary","Interfaces réseau"),panel);
    const isComputer=!!computerEnvironment(detail.asset,detail.profile);
    if(!isComputer)root.append(details);
    root.append(button("Câblage",()=>view.select("Câblage")));
    let handle,components,storage,volumes,disposed=false;
    const network=()=>handle??(handle=mountAssemblyNetwork({...options(panel),fixedAssetId:id}));
    details.ontoggle=()=>{if(!disposed&&details.open)network();};
    if(nativeProfileName(detail.profile)==="Ordinateur"||detail.profile?.netcamProfile||detail.asset.netCamera||nativeProfileName(detail.profile)==="Photocopieur multifonction laser couleur"||detail.asset.scanner){
     const section=element("details"),surface=element("div");
     section.append(element("summary","Composants"),surface);root.append(section);
     section.ontoggle=()=>{if(!disposed&&section.open&&!components)components=mountParkView({...options(surface),mode:"components",fixedAssetId:id,embedded:true,canComponent:permits});};
    }
    if(scenario.storage&&nativeProfileName(detail.profile)==="Ordinateur"&&permits("component.add",id)){
     const section=element("details"),surface=element("div");section.append(element("summary","Stockage"),surface);root.append(section);
     section.ontoggle=()=>{if(!disposed&&section.open&&!volumes)volumes=mountStoragePanelV29({...options(surface),assetId:id});};
    }
    if(scenario.storage&&detail.asset.ports.some(p=>p.type==="usb-a")&&permits("storage.usb.mount",id)&&!(nativeProfileName(detail.profile)==="Ordinateur"&&permits("component.add",id))){
     const section=element("details"),surface=element("div");
     section.append(element("summary","Stockage USB"),surface);root.append(section);
     section.ontoggle=()=>{if(!disposed&&section.open&&!storage){storage=mountAssemblyStorage({...options(surface),fixedAssetId:id,usbOnly:!permits("storage.file.write",id)});}};
    }
    return {selectPort(portId){if(!details.isConnected)return false;details.open=true;return network().selectPort(portId);},destroy(){disposed=true;handle?.destroy();components?.destroy();storage?.destroy();volumes?.destroy();root.replaceChildren();}};
   }}
  });
 }
 // Construire la première vue avant de retirer le parc courant.
 if(previousRoot!==get("parc")||!stillAllowed()){windows.destroy();unsubscribeActor();unsubscribeDiagnosticRestore();disposeDiagnosticAccess();resetWindowContext(assembly);bank.destroy();return;}
 try{mount();}catch(error){windows.destroy();unsubscribeActor();unsubscribeDiagnosticRestore();disposeDiagnosticAccess();resetWindowContext(assembly);bank.destroy();active?.refreshActor();throw error;}
 active?.destroy();
 previousRoot.replaceWith(root);
 active={refreshActor,...(pedagogical?{submit:()=>bank.submitPedagogicalWork()}:{}),destroy(){floating?.destroy();windows.destroy();unsubscribeActor();unsubscribeDiagnosticRestore();view?.destroy();disposeDiagnosticAccess();resetWindowContext(assembly);bank.destroy();}};
 get("parc-home").onclick=event=>{event.preventDefault();view.select("Parc");};
 role.onchange=async()=>{
  if(pedagogical){role.value=actorId;return;}
  const next=role.value;
  if(!actorIds(tickets).includes(next)||!tickets.getActor(next)?.active){role.value=actorId;return;}
  const initial=diagnosticKey?.ticketId!=null?"Tickets":root.querySelector("[aria-current=page]")?.textContent.trim() || "Parc";
  if (!await view.select(initial)) {role.value=actorId;return;}
  if(actorId!==next){floating?.destroy();windows.clear();disposeDiagnosticAccess();}
  actorId=next;
  refreshDiagnosticContext();
  mount(available(initial)?initial:"Parc");
 };
 get("startup-status").hidden=true;
 return active;
 }catch(error){bank.destroy();throw error;}
}

const query=new URLSearchParams(location.search);
const launch=query.get("mode")==="pedagogical"
 ?acceptPedagogicalLaunch(async({park,actorId,supportLevel,deposit})=>{
   const launched=await start("import",park,()=>true,{actorId,supportLevel,deposit});
   if(!launched?.submit)throw Error("Le parc pédagogique n'a pas démarré.");
   return launched.submit;
  })
 :start(demo?(query.get("parc")??"reference"):"empty");
launch.catch(error=>{
 get("startup-status").textContent="Le parc n’a pas pu démarrer. "+error.message;
 console.error(error);
});

/* EVO-016. Firefox ne maintient pas toujours :active avec la touche Espace.
   Laisser le navigateur produire le clic natif, sans rejouer la commande. */
;(() => {
  let pressed;
  function release() {
    pressed?.removeAttribute('data-ctp-press');
    pressed = null;
  }
  document.addEventListener('keydown', event => {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
        !['Enter',' '].includes(event.key)) return;
    const target = event.target;
    if (!(target instanceof HTMLElement) ||
        !target.matches('button:enabled,input[type=submit]:enabled,a[href]') ||
        (target.matches('a') && event.key === ' ') ||
        getComputedStyle(target).getPropertyValue('--ctp-action').trim() !== '1') return;
    release();
    pressed = target;
    pressed.setAttribute('data-ctp-press','');
  });
  document.addEventListener('keyup', e => {
    if (e.key === 'Enter' || e.key === ' ') release();
  }, true);
  document.addEventListener('focusout', release, true);
  window.addEventListener('blur', release);
})();
