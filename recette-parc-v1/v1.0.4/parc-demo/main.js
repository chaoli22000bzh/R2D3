import {makeParcScenario,makeParcAssembly} from "./fixture.js";
import {createParc} from "../src/parc-core-v1.js";
import {mountParcView} from "../src/parc-ui-v1.js";
import {mountParkView} from "../src/assembly-park-ui-v1.js";
import {mountAssemblyCabling} from "../src/assembly-cabling-ui-v1.js";
import {mountArchirCore} from "../src/archir-ui-v1.js";
import {mountAssemblyAdmin} from "../src/assembly-network-admin-ui-v1.js";
import {mountAssemblyNetwork} from "../src/assembly-network-ui-v1.js";
import {mountIdentityLogin} from "../vendor/identity-access-v1/identity-login-ui-v1.js";
const scenario=makeParcScenario(),root=document.querySelector("#parc"),status=document.querySelector("#status");
let assembly=makeParcAssembly(scenario),view,seq=0;
const tools=document.querySelector("#parc-tools");
const breadcrumb=document.querySelector("#parc-breadcrumb");
function navigate({section,page,asset}){const labels=[section,...(page!==section?[page]:[]),...(asset?[asset]:[])];breadcrumb.replaceChildren(...labels.map((text,i)=>{const span=document.createElement("span");span.textContent=text;if(i===labels.length-1)span.setAttribute("aria-current","page");return span;}));}
const actor={name:"Enseignant",role:"Administrateur du banc",initials:"E"};
function showActor(value){document.querySelector("#actor-name").textContent=value.name;document.querySelector("#actor-role").textContent=value.role;document.querySelector("#actor-avatar").textContent=value.initials;}
showActor(actor);
const commandId=()=> "parc-demo-"+(++seq)+"-"+crypto.randomUUID();
function mount(){
 if(tools.isConnected)document.body.append(tools);tools.hidden=true;view?.destroy();
 const parc=createParc({assembly,commandId,can:()=>true});
 const options=root=>({root,assembly,commandId});
 let pendingCable=null;
 const views={
 "Sauvegardes":({root})=>{tools.hidden=false;root.append(tools);return {destroy(){tools.hidden=true;document.body.append(tools);}};},
 "Lieux":({root})=>mountParkView({...options(root),mode:"places"}),
 "Bibliothèque de profils":({root})=>mountParkView({...options(root),mode:"inventory",allowProfileEditing:true}),
 "Équipements passifs":({root})=>mountAssemblyCabling(options(root)),
 "Câbles":({root})=>{const h=mountAssemblyCabling(options(root));if(pendingCable){h.selectCable(pendingCable);pendingCable=null;}return h;},
 "Architecture":({root,onOpen})=>mountArchirCore({root,assembly,onOpenAsset:onOpen,onOpenCable:id=>{pendingCable=id;view.select("Câbles");}})
 };
 view=mountParcView({root,parc,views,onNavigate:navigate,extraAdministration:["Sauvegardes"],administration:{
 available:({asset:a})=>!!(a.boxConfig||a.routerConfig||a.wifiConfig||a.vlanConfig||a.printerConsumables||a.netCamera),
 mount:({root,id})=>{const h=mountAssemblyAdmin({...options(root),mountIdentityLogin});h.selectAsset(id);return h;}
 },technical:{mount:({root,id})=>{
 const network=document.createElement("details"),summary=document.createElement("summary"),panel=document.createElement("div");summary.textContent="Interfaces réseau";network.append(summary,panel);root.append(network);
 let h;network.addEventListener("toggle",()=>{if(network.open&&!h){h=mountAssemblyNetwork(options(panel));h.selectAsset?.(id);}});
 const b=document.createElement("button");b.type="button";b.textContent="Câblage";b.onclick=()=>view.select("Câbles");root.append(b);
 return {destroy(){h?.destroy();network.remove();b.remove();}};
 }}});
}
mount();
document.querySelector("#parc-home").onclick=e=>{e.preventDefault();view.select("Parc");};
document.querySelector("#save").onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(assembly.exportState(),null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="parc-v1.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status.textContent="Export préparé.";};
document.querySelector("#restore").onchange=async e=>{const f=e.target.files[0];e.target.value="";if(!f)return;try{const next=makeParcAssembly(scenario,JSON.parse(await f.text()));assembly=next;mount();view.select("Sauvegardes");status.textContent="Parc restauré.";}catch(err){status.textContent="Restauration refusée : "+err.message;}};
document.querySelector("#reset").onclick=()=>{if(confirm("Réinitialiser le banc ?")){assembly=makeParcAssembly(scenario);mount();view.select("Sauvegardes");status.textContent="Banc réinitialisé.";}};
