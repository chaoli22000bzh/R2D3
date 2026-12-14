import {confirmC2} from "../../recette-convergence-generale-v27/v0.1.0/src/c2-modal-v1.js?v=1.0.0";
import {prepareBurgerKing,finishBurgerKing,resolveSmbCredential} from "./scenario.js";
import {createNetworkLibrary,createLibraryParc,captureNetworkProfile} from "../../recette-convergence-generale-v27/v0.1.0/src/network-library-v1.js";
import {mountNetworkLibrary} from "../../recette-convergence-generale-v27/v0.1.0/src/network-library-ui-v1.js";
import {mountAssemblyNetCam} from "../../recette-convergence-generale-v27/v0.1.0/src/assembly-netcam-ui-v1.js";
import {mountAssemblyStorage} from "../../recette-convergence-generale-v27/v0.1.0/src/assembly-storage-ui-v1.js";
import {mountAssemblyVolumes} from "../../recette-convergence-generale-v27/v0.1.0/src/assembly-volumes-ui-v1.js";
import {mountAssemblyStandaloneServices} from "../../recette-convergence-generale-v27/v0.1.0/src/assembly-standalone-services-ui-v1.js";
import {mountAssemblyServices} from "../../recette-convergence-generale-v27/v0.1.0/src/assembly-services-ui-v1.js";
import {mountServiceAuthoring} from "../../recette-convergence-generale-v27/v0.1.0/src/service-authoring-ui-v27.js";
import {mountApplicationServiceAdmin} from "../../recette-convergence-generale-v27/v0.1.0/src/assembly-app-service-admin-v27.js";
import {mountAssemblyCloudView} from "../../recette-convergence-generale-v27/v0.1.0/src/assembly-cloud-view-v1.js";
import {mountAssemblyMailInbox} from "../../recette-convergence-generale-v27/v0.1.0/src/assembly-mail-inbox-ui-v1.js";
import {createConvergence} from "../../recette-convergence-generale-v27/v0.1.0/src/functional-host-v26.js";
import {mountParcView} from "../../recette-convergence-generale-v27/v0.1.0/src/parc-ui-v1.js";
import {mountUsers} from "../../recette-convergence-generale-v27/v0.1.0/src/users-ui-v1.js";
import {mountD3,mountD3Technicians} from "../../recette-convergence-generale-v27/v0.1.0/src/d3-ui-v1.js";
import {mountC2Editor} from "../../recette-convergence-generale-v27/v0.1.0/src/c2-editor-v1.js";
import {mountParkView} from "../../recette-convergence-generale-v27/v0.1.0/src/assembly-park-ui-v1.js";
import {mountAssemblyCabling} from "../../recette-convergence-generale-v27/v0.1.0/src/assembly-cabling-ui-v1.js";
import {mountArchirCore} from "../../recette-convergence-generale-v27/v0.1.0/src/archir-ui-v1.js?v=1.0.15";
import {mountAssemblyAdmin} from "../../recette-convergence-generale-v27/v0.1.0/src/assembly-network-admin-ui-v1.js";
import {mountAssemblyNetwork} from "../../recette-convergence-generale-v27/v0.1.0/src/assembly-network-ui-v1.js";
import {mountAssemblyDesktop} from "../../recette-convergence-generale-v27/v0.1.0/src/assembly-desktop-ui-v1.js";
import {mountGeneralRemoteAccess} from "../../recette-convergence-generale-v27/v0.1.0/src/general-remote-access-ui-v27.js";
import {mountAssemblyOutlook} from "../../recette-convergence-generale-v27/v0.1.0/src/assembly-outlook-ui-v1.js";
import {mountAssemblyIdentityAdmin} from "../../recette-convergence-generale-v27/v0.1.0/src/assembly-identity-admin-ui-v1.js";
import {mountIdentityLogin} from "../../recette-convergence-generale-v27/v0.1.0/vendor/identity-access-v1/identity-login-ui-v1.js";
import * as identityModule from "../../recette-convergence-generale-v27/v0.1.0/vendor/identity-access-v1/identity-access-core.js";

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
const primaryActorId="user-4", secondaryActorId="user-5", ordinaryN2Id="user-6", administratorId="user-7";
const actorIds=[primaryActorId,secondaryActorId,ordinaryN2Id,administratorId];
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

let active, identityTemplate;
const commandId=()=>crypto.randomUUID();
const library=createNetworkLibrary({storage:localStorage,key:"r2d3-v27-teacher-library"});
async function start(mode="before",raw){
 if(!identityTemplate){
  const response=await fetch(new URL("../../recette-convergence-generale-v27/v0.1.0/vendor/identity-access-v1/cybernet.json",import.meta.url));
  if(!response.ok)throw Error("Le scénario Identity Access est indisponible.");
  identityTemplate=await response.json();
 }
 const {scenario,native,initialAssembly,sessions,fixture,errors=[]}=prepareBurgerKing({mode,raw,identityTemplate,identityModule,commandId});
 const assets=native.query({type:"asset.list"}).assets;
 const pc=assets.find(a=>a.name==="PC01"),mobile=assets.find(a=>a.name==="MOBILE01");
 let actorId=administratorId;
 const d3 = {prioritySort:true,allowImpossible:true};
 const bank = createConvergence({
  scenario,identityModule,resolveSmbCredential,initialAssembly,authoring:true,
  scope:{studentId:"eleve-recette",tpId:"convergence-generale-v27"},
  clock:()=>new Date().toISOString(),
  getContext:()=>({actorId,provenance:"student",identitySessionId:scenario.scenarioId==="v27-convergence-generale-reference"&&[primaryActorId,administratorId].includes(actorId)&&initialAssembly.modules.identity?.sessions.some(s=>s.id==="session-1"&&s.accountId==="account-1")?"session-1":null}),
  // Les droits sont propres au scénario et non déduits de la compétence Users.
  can:(action,target,context)=> (context.actorId===administratorId && !(action==="users.setActive"&&target===administratorId)) ||
   (context.actorId===primaryActorId && !["users.addUser","users.updateUser","users.setActive","services.configure"].includes(action)) ||
   (context.actorId===ordinaryN2Id && [
    "d3.create","d3.assign","d3.qualify","d3.start","d3.wait","d3.resume","d3.escalate","d3.return",
    "d3.note.add","d3.note.edit","d3.resolve","d3.impossible","d3.reject","d3.close"
   ].includes(action)) ||
   (context.actorId===secondaryActorId && ["d3.note.add","d3.note.edit","d3.wait","d3.resume","d3.return","d3.escalate"].includes(action)),
  initialUsers:fixture?.people??{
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
 });
 if(raw?.format==="r2d3-functional-state")bank.restore(raw);
 const fixtureErrors=[...errors,...finishBurgerKing(bank,fixture,commandId)];
 // Les sessions VPN sont volatiles ; rétablir uniquement celles du parc de référence BK.
 for(const session of sessions){const r=bank.assembly.dispatch({commandVersion:1,id:commandId(),type:"network.vpn.remote.connect",...session});if(r.status!=="applied")throw Error(r.message??r.code);}
 const {assembly,users,tickets,adapters,permits} = bank;
 const parc=createLibraryParc({parc:bank.parc,assembly,library,commandId,enforceModelPolicy:true,singleLibrary:true});
 const options=root=>({root,assembly,commandId});
 const canLibrary=()=>permits("asset.library.create","registry");
 const applicationsFor=id=>{const definitions=bank.serviceDefinitions(),identity=definitions.identity?.machines.some(m=>m.assetId===id&&["computer","server"].includes(m.kind));return [
  ...(identity?[{id:"identity-admin",label:"Administration des identités",icon:"settings",mount:mountAssemblyIdentityAdmin}]:[]),
  ...(identity&&definitions.mail?.outlook&&[...(definitions.mail.receivers??[]),...(definitions.mail.outlookClients??[])].some(m=>m.assetId===id)?[{id:"outlook",label:"Outlook",icon:"outlook",mount:mountAssemblyOutlook}]:[]),
  ...(definitions.cloud?.sources.some(m=>m.assetId===id)?[{id:"cloud",label:"Cloud",icon:"network",mount:args=>mountAssemblyCloudView({...args,mountIdentityLogin,fixedAssetId:id})}]:[])
 ];};
 const remoteCan=({action,assetId,type,command})=>[primaryActorId,administratorId].includes(actorId)&&permits("remote."+action,assetId)&&(!type||permits(type,command?.targetId??assetId));
 let view, userToOpen, activeUser, ticketNavigation;
 const root = get("parc");
 const userCrumb = name => breadcrumb({section:"Administration",page:"Utilisateurs",asset:name});
 let pendingCable = null;
 const available = name => {
  if (["Lieux","Bibliothèque de profils","Types de garantie","Câblage","Services réseau","Stockage","Messagerie","Cloud"].includes(name)) return [primaryActorId,administratorId].includes(actorId);
  if(name==="Accès aux équipements")return !!bank.serviceDefinitions().identity&&[primaryActorId,administratorId].includes(actorId);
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
   const blob = new Blob([JSON.stringify(bank.exportState(),null,2)],{type:"application/json"});
   const url = URL.createObjectURL(blob), download = element("a");
   download.href=url;
   const migrated=bank.assembly.query({type:"asset.list"}).assets.some(a=>a.name==="BK-RTR-Republique");
   download.download=migrated?"R2-10-BurgerKing-Apres.json":"R2-10-BurgerKing-Avant.json";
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
    try {
     const raw = JSON.parse(await selected.text());
     if(await confirmC2("Remplacer le parc actuel et ses données fonctionnelles ?",root.ownerDocument,"Restaurer")&&permits("save.restore",null))await start("import",raw);
    } catch (error) { notice.textContent=error.message; }
   };
   label.append(file);
   actions.append(label);
  }
  if (permits("save.reset",null)) actions.append(button("Réinitialiser",async()=>{
   if (await confirmC2("Réinitialiser le parc dans son état chargé ?",root.ownerDocument,"Réinitialiser")) {try{await start(mode,raw);}catch(e){notice.textContent=e.message;}}
  }));
  if(permits("save.restore",null))for(const [mode,label] of [["before","Burger King avant migration"],["after","Burger King après migration"],["empty","Nouveau parc vide"]]){
   actions.append(button(label,async()=>{
    if(!await confirmC2("Remplacer le parc actuel ? La bibliothèque de modèles est conservée.",root.ownerDocument,"Charger")||!permits("save.restore",null))return;
    try{await start(mode);}catch(e){notice.textContent=e.message;}
   }));
  }
  section.append(actions,notice);
  root.append(section);
  return {destroy:()=>section.remove()};
 }
 const views = {
  "Techniciens":({root})=>mountD3Technicians(root,{core:tickets,
   onAssigned:async id=>{ticketNavigation={initialAssigneeId:id};if(!await view.select("Tickets"))ticketNavigation=null;},
   onCurrent:async id=>{ticketNavigation={initialTicketId:id};if(!await view.select("Tickets"))ticketNavigation=null;}
  }),
  "Tickets":({root})=>{
   const navigation=ticketNavigation??{};ticketNavigation=null;
   return mountD3(root,{core:tickets,adapters,...d3,...navigation,getContext:bank.context,mountEditor:mountC2Editor,
    canAct:(action,payload)=>permits("d3."+action,payload),
    onNavigate:name=>breadcrumb({section:"Assistance",page:"Tickets",asset:name})});
  },
  "Utilisateurs":({root})=>{
   const userId=userToOpen;
   userToOpen=null;
   let identityView, userView;
   const content=element("section");
   root.append(content);
   function mountUser(id) {
    userView=mountUsers({
     root:content,engine:users,can:permits,initialUserId:id,openAsset:id=>view.open(id),
     onNavigate:name=>{activeUser=name;userCrumb(name);},
     openAgdlp:({session,reference})=>{
      const previous=activeUser;
      const back=button("Retour aux utilisateurs",()=>view.select("Utilisateurs"));
      userView.destroy();
      root.prepend(back);
      userCrumb(previous+" · AGDLP");
      identityView=mountAssemblyIdentityAdmin({...options(content),session,assetId:session.machineId,accountId:reference.id});
     }
    });
   }
   mountUser(userId);
   return {
    canLeave:()=>identityView||userView.canLeave(),
    destroy(){identityView?.destroy();userView.destroy();root.replaceChildren();}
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
  "Accès aux équipements":({root})=>mountGeneralRemoteAccess({...options(root),bank,applicationsFor,can:remoteCan}),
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
  "Architecture":({root,onOpen})=>mountArchirCore({root,assembly,onOpenAsset:onOpen,onOpenCable:async id=>{
   pendingCable=id;
   if(!await view.select("Câblage"))pendingCable=null;
  }})
 };
 function refreshActor(){
  const actor=tickets.getActor(actorId);
  get("actor-name").textContent=actor?.label??actorId;
  get("actor-role").textContent=actorId===administratorId?"Administrateur":actor?.supportLevel?"Technicien support · N"+actor.supportLevel:"Utilisateur";
  get("actor-avatar").textContent=(actor?.label??actorId).split(" ").map(w=>w[0]).join("");
  role.replaceChildren(...actorIds.filter(id=>tickets.getActor(id)?.active).map(id=>{
   const a=tickets.getActor(id),option=element("option",a.label+(id===administratorId?" (Administrateur)":""));option.value=id;return option;
  }));
  role.value=actorId;
 }
 const unsubscribeActor=tickets.subscribe(()=>{
  if(!tickets.getActor(actorId)?.active){actorId=administratorId;queueMicrotask(()=>mount("Parc"));}
  refreshActor();
 });
 function mount(initial="Parc") {
  view?.destroy();
  refreshActor();
  view=mountParcView({
   root,parc,views,initial,available,onNavigate:breadcrumb,extraAdministration:["Types de garantie","Services réseau",...(scenario.storage?["Stockage","Configuration des services"]:[]),...(bank.serviceDefinitions().identity?["Accès aux équipements"]:[]),...(bank.serviceDefinitions().mail?["Messagerie"]:[]),...(bank.serviceDefinitions().cloud?["Cloud"]:[]),"Sauvegardes"],
   users:{
    list:()=>users.listUsers(),
    label:u=>[u.firstName,u.lastName,u.email||u.id].join(" · "),
    open:async id=>{userToOpen=id;if(!await view.select("Utilisateurs"))userToOpen=null;}
   },
   administration:{
    available:({asset:a})=>!!(scenario.storage&&permits("services.configure",a.id)&&a.values?.type_ordinateur==="Serveur"||a.boxConfig||a.routerConfig||a.wifiConfig||a.vlanConfig||a.printerConsumables||a.netCamera||a.dnsServerConfig||a.dhcpServerConfig),
    mount:({root,id,detail})=>{
     if(scenario.storage&&permits("services.configure",id)&&detail.asset.values?.type_ordinateur==="Serveur"){
      const serviceRoot=element("div"),nativeRoot=element("div");root.append(nativeRoot,serviceRoot);
      const native=detail.asset.dnsServerConfig||detail.asset.dhcpServerConfig?mountAssemblyStandaloneServices({...options(nativeRoot),assetId:id}):null;
      const services=mountApplicationServiceAdmin({...options(serviceRoot),bank,assetId:id,canConfigure:()=>permits("services.configure",id)});
      return {destroy(){native?.destroy();services.destroy();root.replaceChildren();}};
     }
     if(detail.asset.netCamera)return mountAssemblyNetCam({...options(root),assetId:id});
     if(!detail.asset.routerConfig&&!detail.asset.vlanConfig&&(detail.asset.dnsServerConfig||detail.asset.dhcpServerConfig))return mountAssemblyStandaloneServices({...options(root),assetId:id});
     const handle=mountAssemblyAdmin({...options(root),mountIdentityLogin,fixedAssetId:id});handle.selectAsset(id);return handle;
    }
   },
   technical:{mount:({root,id,detail})=>{
    const details=element("details"), panel=element("div");
    details.append(element("summary","Interfaces réseau"),panel);
    root.append(details,button("Câblage",()=>view.select("Câblage")));
    let handle,desktop,components,storage,volumes,disposed=false;
    const network=()=>handle??(handle=mountAssemblyNetwork({...options(panel),fixedAssetId:id}));
    details.ontoggle=()=>{if(!disposed&&details.open)network();};
    if(detail.profile?.name==="Ordinateur"||detail.profile?.netcamProfile||detail.asset.netCamera||detail.profile?.name==="Photocopieur multifonction laser couleur"||detail.asset.scanner){
     const section=element("details"),surface=element("div");
     section.append(element("summary","Composants"),surface);root.append(section);
     section.ontoggle=()=>{if(!disposed&&section.open&&!components)components=mountParkView({...options(surface),mode:"components",fixedAssetId:id,embedded:true,canComponent:permits});};
    }
    if(scenario.storage&&detail.profile?.name==="Ordinateur"){
     const section=element("details"),surface=element("div");section.append(element("summary","Volumes et lecteurs"),surface);root.append(section);
     section.ontoggle=()=>{if(!disposed&&section.open&&!volumes)volumes=mountAssemblyVolumes({...options(surface),assetId:id});};
    }
    if(scenario.storage&&detail.asset.ports.some(p=>p.type==="usb-a")){
     const section=element("details"),surface=element("div");
     section.append(element("summary","Stockage USB"),surface);root.append(section);
     section.ontoggle=()=>{if(!disposed&&section.open&&!storage){storage=mountAssemblyStorage({...options(surface),fixedAssetId:id});}};
    }
    const computerTypes=["PC fixe","PC portable","Tout-en-un","Serveur"];
    if([primaryActorId,administratorId].includes(actorId)&&computerTypes.includes(detail.asset.values?.type_ordinateur)){
     const section=element("details"),surface=element("div");
     section.append(element("summary","Bureau Windows"),surface);
     root.append(section);
     section.ontoggle=()=>{
      if(disposed)return;
      if(section.open&&!desktop){
       const definitions=bank.serviceDefinitions();
       const identityEnabled=!!definitions.identity?.machines.some(m=>m.assetId===id&&["computer","server"].includes(m.kind));
       const applications=applicationsFor(id);
       desktop=mountAssemblyDesktop({...options(surface),assetId:id,identityEnabled,remote:false,applications});
      }else if(!section.open&&desktop){desktop.destroy();desktop=null;}
     };
    }
    return {selectPort(portId){details.open=true;return network().selectPort(portId);},destroy(){disposed=true;desktop?.destroy();handle?.destroy();components?.destroy();storage?.destroy();volumes?.destroy();root.replaceChildren();}};
   }}
  });
 }
 active?.destroy();
 active={destroy(){unsubscribeActor();view?.destroy();}};
 get("parc-home").onclick=event=>{event.preventDefault();view.select("Parc");};
 role.onchange=async()=>{
  const next=role.value;
  if(!actorIds.includes(next)||!tickets.getActor(next)?.active){role.value=actorId;return;}
  const initial=root.querySelector("[aria-current=page]")?.textContent.trim() || "Parc";
  if (!await view.select(initial)) {role.value=actorId;return;}
  actorId=next;
  mount(available(initial)?initial:"Parc");
 };
 mount();
 const status=get("startup-status");
 if(fixtureErrors.length){status.hidden=false;status.textContent="Recette incomplète : "+fixtureErrors.join(" | ");status.setAttribute("role","alert");}
 else {status.hidden=true;}
 get("bk-state").textContent=mode==="before"?"Avant migration":mode==="after"?"Après migration":mode==="import"?"Sauvegarde importée":"Parc vide";
}

start(new URLSearchParams(location.search).get("parc")??"before").catch(error=>{
 get("startup-status").textContent="Le banc n’a pas pu démarrer. "+error.message;
 console.error(error);
});
