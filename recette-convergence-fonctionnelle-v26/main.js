import {confirmC2} from "../src/c2-modal-v1.js?v=1.0.0";
import {makeConvergenceScenario} from "./scenario.js";
import {createConvergence} from "../src/functional-host-v26.js";
import {mountParcView} from "../src/parc-ui-v1.js";
import {createNetworkLibrary,createLibraryParc,captureNetworkProfile} from "../src/network-library-v1.js";
import {mountNetworkLibrary} from "../src/network-library-ui-v1.js";
import {mountUsers} from "../src/users-ui-v1.js";
import {mountD3} from "../src/d3-ui-v1.js";
import {mountC2Editor} from "../src/c2-editor-v1.js";
import {mountParkView} from "../src/assembly-park-ui-v1.js";
import {mountAssemblyCabling} from "../src/assembly-cabling-ui-v1.js";
import {mountArchirCore} from "../src/archir-ui-v1.js";
import {mountAssemblyAdmin} from "../src/assembly-network-admin-ui-v1.js";
import {mountAssemblyNetwork} from "../src/assembly-network-ui-v1.js";
import {mountAssemblyDesktop} from "../src/assembly-desktop-ui-v1.js";
import {mountAssemblyOutlook} from "../src/assembly-outlook-ui-v1.js";
import {mountAssemblyIdentityAdmin} from "../src/assembly-identity-admin-ui-v1.js";
import {mountIdentityLogin} from "../vendor/identity-access-v1/identity-login-ui-v1.js";
import * as identityModule from "../vendor/identity-access-v1/identity-access-core.js";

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
const actors = [
 {id:"n1", role:"N1", label:"Camille Martin"},
 {id:"n2", role:"N2", label:"Noa Leroy"}
];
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

async function start() {
 const response = await fetch(new URL("../vendor/identity-access-v1/cybernet.json",import.meta.url));
 if (!response.ok) throw Error("Le scénario Identity Access est indisponible.");
 const scenario = makeConvergenceScenario(await response.json());
 const pc = scenario.registry.assets.find(a=>a.name==="PC01");
 const mobile = scenario.registry.assets.find(a=>a.name==="MOBILE01");
 let actorId = actors[0].id;
 const d3 = {actors,prioritySort:true,allowImpossible:true};
 const bank = createConvergence({
  scenario,identityModule,resolveSmbCredential:()=>null,
  scope:{studentId:"eleve-recette",tpId:"convergence-fonctionnelle-v26"},
  clock:()=>new Date().toISOString(),
  getContext:()=>({actorId,provenance:"student",identitySessionId:actorId==="n1"?"session-1":null}),
  can:(action,_target,context)=>context.actorId==="n1" || [
   "d3.note.add","d3.note.edit","d3.wait","d3.resume","d3.return"
  ].includes(action),
  initialUsers:{
   format:"r2d3-users",version:1,nextId:4,
   services:[{id:"service-1",name:"Support"}],
   users:[
    {id:"user-2",firstName:"Julie",lastName:"Bernard",email:"julie@example.test",active:true,serviceIds:["service-1"],assetIds:[pc.id],accountRefs:[{engine:"identity-access",context:"domain-1",id:"account-2"}]},
    {id:"user-3",firstName:"Julie",lastName:"Bernard",email:"julie.accueil@example.test",active:true,serviceIds:[],assetIds:[mobile.id],accountRefs:[]}
   ]
  },
  d3:{...d3,initialTickets:[
   {payload:{title:"Accès au poste PC01",description:"La personne signale une difficulté d’accès au poste.",requester:"user-2",asset:pc.id,assignee:"n1"},context:{actorId:"n1",provenance:"system"}}
  ]}
 });
 const {assembly,users,tickets,adapters,permits} = bank;
 // Teacher-only library, separate from the bank export/reset and all student instances.
 const library=createNetworkLibrary({storage:localStorage,key:"r2d3-v27-teacher-library"});
 const parc=createLibraryParc({parc:bank.parc,assembly,library,enforceModelPolicy:true,singleLibrary:true});
 const options = root => ({root,assembly,commandId:()=>crypto.randomUUID()});
 let view, userToOpen, activeUser;
 const root = get("parc");
 const userCrumb = name => breadcrumb({section:"Administration",page:"Utilisateurs",asset:name});
 let pendingCable = null;
 const available = name => {
  if (["Lieux","Bibliothèque de profils","Types de garantie"].includes(name)) return actorId==="n1";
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
   download.download="convergence-v26.json";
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
     report(()=>bank.restore(raw),"Sauvegarde restaurée.");
    } catch (error) { notice.textContent=error.message; }
   };
   label.append(file);
   actions.append(label);
  }
  if (permits("save.reset",null)) actions.append(button("Réinitialiser",async()=>{
   if (await confirmC2("Réinitialiser les trois modules ?",root.ownerDocument,"Réinitialiser")) report(bank.reset,"Banc réinitialisé.");
  }));
  section.append(actions,notice);
  root.append(section);
  return {destroy:()=>section.remove()};
 }
 const views = {
  "Tickets":({root})=>mountD3(root,{
   core:tickets,adapters,...d3,getContext:bank.context,mountEditor:mountC2Editor,
   canAct:(action,payload)=>permits("d3."+action,payload),
   onNavigate:name=>breadcrumb({section:"Assistance",page:"Tickets",asset:name})
  }),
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
  "Bibliothèque de profils":({root,onOpen})=>mountNetworkLibrary({root,library,parc,onOpen,canEdit:()=>actorId==="n1",mountLocalProfiles:(root,initialProfileId)=>mountParkView({...options(root),mode:"profiles",initialProfileId,embedded:true,allowProfileEditing:true,allowNetworkProfileEditing:true,onSaveNetworkProfile:p=>{if(!parc.can("asset.library.create","registry"))throw Error("Action non autorisée.");const captured=captureNetworkProfile(p),existing=library.listProfiles().find(e=>!e.builtin&&e.profile.name===captured.name);library.putProfile(captured,existing?.id);}})}),
  "Sauvegardes":mountSaving,
  "Types de garantie":({root})=>mountParkView({...options(root),mode:"warranties"}),
  "Câblage":({root})=>{
   const cabling=mountAssemblyCabling({...options(root),canInfrastructure:action=>permits(action,"registry")});
   if(pendingCable){cabling.selectCable(pendingCable);pendingCable=null;}
   return cabling;
  },
  "Architecture":({root,onOpen})=>mountArchirCore({root,assembly,onOpenAsset:onOpen,onOpenCable:async id=>{
   pendingCable=id;
   if(!await view.select("Câblage"))pendingCable=null;
  }})
 };
 function mount(initial="Parc") {
  view?.destroy();
  const actor = actors.find(a=>a.id===actorId);
  get("actor-name").textContent=actor.label;
  get("actor-role").textContent="Technicien "+actor.role;
  get("actor-avatar").textContent=actor.label.split(" ").map(w=>w[0]).join("");
  view=mountParcView({
   root,parc,views,initial,available,onNavigate:breadcrumb,extraAdministration:["Types de garantie","Sauvegardes"],
   users:{
    list:()=>users.listUsers(),
    label:u=>[u.firstName,u.lastName,u.email||u.id].join(" · "),
    open:async id=>{userToOpen=id;if(!await view.select("Utilisateurs"))userToOpen=null;}
   },
   administration:{
    available:({asset:a})=>!!(a.boxConfig||a.routerConfig||a.wifiConfig||a.vlanConfig||a.printerConsumables||a.netCamera),
    mount:({root,id})=>{const handle=mountAssemblyAdmin({...options(root),mountIdentityLogin,fixedAssetId:id});handle.selectAsset(id);return handle;}
   },
   technical:{mount:({root,id,detail})=>{
    const panel=element("div");root.append(panel,button("Câblage",()=>view.select("Câblage")));
    let handle,desktop,disposed=false;
    const computerTypes=["PC fixe","PC portable","Tout-en-un"];
    if(actorId==="n1"&&computerTypes.includes(detail.asset.values?.type_ordinateur)){
     const section=element("details"),surface=element("div");
     section.append(element("summary","Bureau Windows"),surface);
     root.append(section);
     section.ontoggle=()=>{
      if(disposed)return;
      if(section.open&&!desktop){
       const identityEnabled=scenario.identity.machines.some(m=>m.assetId===id&&m.kind==="computer");
       const applications=identityEnabled?[
        {id:"identity-admin",label:"Administration des identités",icon:"settings",mount:mountAssemblyIdentityAdmin},
        {id:"outlook",label:"Outlook",icon:"outlook",mount:mountAssemblyOutlook}
       ]:[];
       desktop=mountAssemblyDesktop({...options(surface),assetId:id,identityEnabled,remote:true,applications});
      }else if(!section.open&&desktop){desktop.destroy();desktop=null;}
     };
    }
    return {selectPort(portId){if(disposed)return false;if(!handle)handle=mountAssemblyNetwork({...options(panel),fixedAssetId:id,selectedOnly:true});return handle.selectPort(portId);},destroy(){disposed=true;desktop?.destroy();handle?.destroy();root.replaceChildren();}};
   }}
  });
 }
 get("parc-home").onclick=event=>{event.preventDefault();view.select("Parc");};
 role.onchange=async()=>{
  const next=role.value;
  const initial=root.querySelector("[aria-current=page]")?.textContent.trim() || "Parc";
  if (!await view.select(initial)) {role.value=actorId;return;}
  actorId=next;
  mount(available(initial)?initial:"Parc");
 };
 mount();
 get("startup-status").hidden=true;
}

start().catch(error=>{
 get("startup-status").textContent="Le banc n’a pas pu démarrer. "+error.message;
 console.error(error);
});
