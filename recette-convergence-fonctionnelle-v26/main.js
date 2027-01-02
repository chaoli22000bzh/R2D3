import {confirmC2} from "../src/c2-modal-v1.js?v=1.0.0";
import {makeConvergenceScenario} from "./scenario.js";
import {createConvergence} from "../src/functional-host-v26.js";
import {mountParcView} from "../src/parc-ui-v1.js";
import {mountUsers} from "../src/users-ui-v1.js";
import {mountD3,mountD3Technicians} from "../src/d3-ui-v1.js";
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

async function start() {
 const response = await fetch(new URL("../vendor/identity-access-v1/cybernet.json",import.meta.url));
 if (!response.ok) throw Error("Le scénario Identity Access est indisponible.");
 const scenario = makeConvergenceScenario(await response.json());
 const pc = scenario.registry.assets.find(a=>a.name==="PC01");
 const mobile = scenario.registry.assets.find(a=>a.name==="MOBILE01");
 let actorId = primaryActorId;
 const d3 = {prioritySort:true,allowImpossible:true};
 const bank = createConvergence({
  scenario,identityModule,resolveSmbCredential:()=>null,
  scope:{studentId:"eleve-recette",tpId:"techniciens-v27-1.0.2"},
  clock:()=>new Date().toISOString(),
  getContext:()=>({actorId,provenance:"student",identitySessionId:[primaryActorId,administratorId].includes(actorId)?"session-1":null}),
  // Les droits sont propres au scénario et non déduits de la compétence Users.
  can:(action,target,context)=> (context.actorId===administratorId && !(action==="users.setActive"&&target===administratorId)) ||
   (context.actorId===primaryActorId && !["users.addUser","users.updateUser","users.setActive"].includes(action)) ||
   (context.actorId===ordinaryN2Id && [
    "d3.create","d3.assign","d3.qualify","d3.start","d3.wait","d3.resume","d3.escalate","d3.return",
    "d3.note.add","d3.note.edit","d3.resolve","d3.impossible","d3.reject","d3.close"
   ].includes(action)) ||
   (context.actorId===secondaryActorId && ["d3.note.add","d3.note.edit","d3.wait","d3.resume","d3.return","d3.escalate"].includes(action)),
  initialUsers:{
   format:"r2d3-users",version:1,nextId:8,
   services:[{id:"service-1",name:"Support"}],
   users:[
    {id:"user-2",firstName:"Julie",lastName:"Bernard",email:"julie@example.test",active:true,serviceIds:["service-1"],assetIds:[pc.id],accountRefs:[{engine:"identity-access",context:"domain-1",id:"account-2"}]},
    {id:"user-3",firstName:"Julie",lastName:"Bernard",email:"julie.accueil@example.test",active:true,serviceIds:[],assetIds:[mobile.id],accountRefs:[]},
    {id:primaryActorId,firstName:"Camille",lastName:"Martin",active:true,supportLevel:1,serviceIds:["service-1"],assetIds:[],accountRefs:[]},
    {id:secondaryActorId,firstName:"Noa",lastName:"Leroy",active:true,supportLevel:2,serviceIds:["service-1"],assetIds:[],accountRefs:[]},
    {id:ordinaryN2Id,firstName:"Lina",lastName:"Petit",active:true,supportLevel:2,serviceIds:["service-1"],assetIds:[],accountRefs:[]},
    {id:administratorId,firstName:"Alex",lastName:"Durand",active:true,supportLevel:0,serviceIds:[],assetIds:[],accountRefs:[]}
   ]
  },
  d3:{...d3,initialTickets:[
   {payload:{title:"Accès au poste PC01",description:"La personne signale une difficulté d’accès au poste.",requester:"user-2",asset:pc.id,assignee:primaryActorId},context:{actorId:primaryActorId,provenance:"system"}}
  ]}
 });
 const {assembly,parc,users,tickets,adapters,permits} = bank;
 const options = root => ({root,assembly,commandId:()=>crypto.randomUUID()});
 let view, userToOpen, activeUser, ticketNavigation;
 const root = get("parc");
 const userCrumb = name => breadcrumb({section:"Administration",page:"Utilisateurs",asset:name});
 let pendingCable = null;
 const available = name => {
  if (name==="Lieux" || name==="Bibliothèque de profils") return [primaryActorId,administratorId].includes(actorId);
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
   download.download="techniciens-v27.json";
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
  "Bibliothèque de profils":({root})=>mountParkView({...options(root),mode:"inventory",allowProfileEditing:true}),
  "Sauvegardes":mountSaving,
  "Équipements passifs":({root})=>mountAssemblyCabling(options(root)),
  "Câbles":({root})=>{
   const cabling=mountAssemblyCabling(options(root));
   if(pendingCable){cabling.selectCable(pendingCable);pendingCable=null;}
   return cabling;
  },
  "Architecture":({root,onOpen})=>mountArchirCore({root,assembly,onOpenAsset:onOpen,onOpenCable:id=>{
   pendingCable=id;
   view.select("Câbles");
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
 tickets.subscribe(()=>{
  if(!tickets.getActor(actorId)?.active){actorId=administratorId;queueMicrotask(()=>mount("Parc"));}
  refreshActor();
 });
 function mount(initial="Parc") {
  view?.destroy();
  refreshActor();
  view=mountParcView({
   root,parc,views,initial,available,onNavigate:breadcrumb,extraAdministration:["Sauvegardes"],
   users:{
    list:()=>users.listUsers(),
    label:u=>[u.firstName,u.lastName,u.email||u.id].join(" · "),
    open:async id=>{userToOpen=id;if(!await view.select("Utilisateurs"))userToOpen=null;}
   },
   administration:{
    available:({asset:a})=>!!(a.boxConfig||a.routerConfig||a.wifiConfig||a.vlanConfig||a.printerConsumables||a.netCamera),
    mount:({root,id})=>{const handle=mountAssemblyAdmin({...options(root),permits,mountIdentityLogin});handle.selectAsset(id);return handle;}
   },
   technical:{mount:({root,id,detail})=>{
    const details=element("details"), panel=element("div");
    details.append(element("summary","Interfaces réseau"),panel);
    root.append(details,button("Câblage",()=>view.select("Câbles")));
    let handle,desktop,disposed=false;
    details.ontoggle=()=>{
     if(!disposed&&details.open&&!handle){handle=mountAssemblyNetwork(options(panel));handle.selectAsset?.(id);}
    };
    const computerTypes=["PC fixe","PC portable","Tout-en-un"];
    if([primaryActorId,administratorId].includes(actorId)&&computerTypes.includes(detail.asset.values?.type_ordinateur)){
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
    return {destroy(){disposed=true;desktop?.destroy();handle?.destroy();root.replaceChildren();}};
   }}
  });
 }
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
 get("startup-status").hidden=true;
}

start().catch(error=>{
 get("startup-status").textContent="Le banc n’a pas pu démarrer. "+error.message;
 console.error(error);
});
