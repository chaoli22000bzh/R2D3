import {confirmC2} from "../src/c2-modal-v1.js?v=1.0.0";
import {createAssetRegistry,installMonochromePrinterProfile,installColorPrinterProfile,installColorMfcProfile} from "../src/asset-profiles.js";
import {restoreLibraryPark} from "./park-restore.js";
import {createParc} from "../src/parc-core-v1.js";
import {mountParcView} from "../src/parc-ui-v1.js";
import {createNetworkLibrary,createLibraryParc,captureNetworkProfile} from "../src/network-library-v1.js";
import {mountNetworkLibrary} from "../src/network-library-ui-v1.js";
import {mountParkView} from "../src/assembly-park-ui-v1.js";
import {mountAssemblyAdmin} from "../src/assembly-network-admin-ui-v1.js";
import {mountAssemblyNetwork} from "../src/assembly-network-ui-v1.js";
import {mountAssemblyCabling} from "../src/assembly-cabling-ui-v1.js";
import {mountArchirCore} from "../src/archir-ui-v1.js?v=1.0.15";
import {mountAssemblyDesktop} from "../src/assembly-desktop-ui-v1.js";
const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
const btn=(text,action)=>{const b=el("button",text);b.type="button";b.onclick=action;return b;};
const get=id=>document.getElementById(id);
const theme=get("theme"),media=matchMedia("(prefers-color-scheme: dark)");
function setTheme(){document.documentElement.dataset.ctpTheme=theme.value==="auto"?(media.matches?"dark":"pure"):theme.value;}
theme.onchange=setTheme;media.addEventListener("change",setTheme);setTheme();
const root=get("parc"),status=get("status"),role=get("role");
const commandId=()=>crypto.randomUUID();
const emptyRegistry=createAssetRegistry(undefined,{explicitInternet:true});
for(const install of [installMonochromePrinterProfile,installColorPrinterProfile,installColorMfcProfile]){const result=install(emptyRegistry);if(!result.success)throw Error(result.message);}
const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"v27-network-library",scenarioVersion:"1.0.0",registry:emptyRegistry.exportState(),storage:{spaces:[]}};
let native,view,library,actor="teacher",pendingCable=null;
const can=()=>actor==="teacher";
const assembly={query:q=>native.query(q),getSnapshot:()=>native.getSnapshot(),subscribe:fn=>native.subscribe(fn),dispatch:c=>can()?native.dispatch(c):{status:"rejected",code:"forbidden",message:"Action non autorisée."}};
function start(saved,reference,initialize){
 // Construct before replacing the current park, so invalid imports are non-destructive.
 const candidate=restoreLibraryPark(reference?{...scenario,registry:reference.scenario.registry,...(reference.scenario.storage?{storage:reference.scenario.storage}:{})}:scenario,saved);
 if(initialize)initialize(candidate,reference,commandId);
 else for(const session of reference?.sessions??[]){
  const result=candidate.dispatch({commandVersion:1,id:commandId(),type:"network.vpn.remote.connect",...session});
  if(result.status!=="applied")throw Error(result.message??"Session VPN de recette refusée.");
 }
 view?.destroy();native=candidate;mount();
}
function mount(){
 view?.destroy();
 const parc=createLibraryParc({parc:createParc({assembly,can,commandId}),assembly,library,commandId,enforceModelPolicy:true,singleLibrary:true});
 const opts=root=>({root,assembly,commandId});
 function savings({root}){
  const block=el("section");block.className="parc-block";
  block.append(el("h3","Sauvegarde du parc"),el("p","La bibliothèque reste inchangée lors du changement de parc."));
  block.append(btn("Exporter le parc",()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(native.exportState(),null,2)],{type:"application/json"})),a=el("a");a.href=url;a.download=native.query({type:"asset.list"}).assets.some(a=>a.name==="BK-RTR-Republique")?"R2-10-Corrige.json":"parc-v27.json";a.click();URL.revokeObjectURL(url);}));
  const file=el("input");file.type="file";file.accept=".json,application/json";file.setAttribute("aria-label","Restaurer le parc");
  const feedback=el("p");feedback.className="r2-park-feedback";feedback.setAttribute("role","status");
  file.onchange=async()=>{const selected=file.files[0];if(!can()||!selected)return;file.disabled=true;feedback.textContent="";
   try{if(await confirmC2("Remplacer le parc actuel ?",root.ownerDocument,"Remplacer")&&can()){
    const raw=JSON.parse(await selected.text());if(!can())return;start(raw);status.textContent="Parc restauré : "+selected.name;
   }}catch(e){feedback.dataset.error="true";feedback.textContent="Import impossible : "+e.message+" Le parc actuel est conservé.";}
   finally{file.value="";file.disabled=false;}
  };
  block.append(file,feedback,btn("Nouveau parc vide",async()=>{if(can()&&await confirmC2("Créer un parc vide ? La bibliothèque est conservée.",root.ownerDocument,"Créer"))start();}));root.append(block);return {destroy(){root.replaceChildren();}};
 }
 const views={
  "Bibliothèque de profils":({root,onOpen})=>mountNetworkLibrary({root,library,parc,onOpen,canEdit:can,mountLocalProfiles:(root,initialProfileId)=>mountParkView({...opts(root),mode:"profiles",initialProfileId,embedded:true,allowProfileEditing:true,allowNetworkProfileEditing:true,onSaveNetworkProfile:p=>{if(!parc.can("asset.library.create","registry"))throw Error("Action non autorisée.");const captured=captureNetworkProfile(p),existing=library.listProfiles().find(e=>!e.builtin&&e.profile.name===captured.name);library.putProfile(captured,existing?.id);}})}),
  "Lieux":({root})=>mountParkView({...opts(root),mode:"places"}),
  "Câblage":({root})=>{const h=mountAssemblyCabling({...opts(root),canInfrastructure:can});if(pendingCable){h.selectCable(pendingCable);pendingCable=null;}return h;},
  "Architecture":({root,onOpen})=>mountArchirCore({root,assembly,onOpenAsset:onOpen,onOpenCable:async id=>{pendingCable=id;if(!await view.select("Câblage"))pendingCable=null;}}),
  "Types de garantie":({root})=>mountParkView({...opts(root),mode:"warranties"}),
  "Sauvegardes":savings
 };
 const available=name=>!["Smartphones","Caméras IP","Tickets","Utilisateurs"].includes(name)&&(!["Bibliothèque de profils","Sauvegardes","Lieux","Câblage","Types de garantie"].includes(name)||can());
 view=mountParcView({root,parc,views,initial:"Parc",available,extraAdministration:["Types de garantie","Sauvegardes"],
 administration:{available:({asset:a,profile:p})=>!!(a.vlanConfig||a.routerConfig||a.boxConfig||a.wifiConfig||a.printerConsumables||p?.name==="Ordinateur"),mount:({root,id,detail})=>{
  if(detail.profile?.name==="Ordinateur"||detail.asset.printerConsumables){
   const network=el("div"),section=el("details"),surface=el("div");
   section.append(el("summary",detail.asset.printerConsumables?"Impression et numérisation":"Bureau Windows"),surface);
   root.append(section,network);
   const h=mountAssemblyNetwork({...opts(network),fixedAssetId:id});let other;
   section.ontoggle=()=>{if(section.open&&!other){if(detail.asset.printerConsumables){other=mountAssemblyAdmin({...opts(surface),permits:can,fixedAssetId:id});other.selectAsset(id);}else other=mountAssemblyDesktop({...opts(surface),assetId:id});}else if(!section.open&&other){other.destroy();other=null;}};
   return {async canLeave(){return !other?.canLeave||await other.canLeave();},destroy(){section.ontoggle=null;other?.destroy();h.destroy();root.replaceChildren();}};
  }
  const h=mountAssemblyAdmin({...opts(root),permits:can,fixedAssetId:id});h.selectAsset(id);return h;
 }},
 technical:{mount:({root,id})=>{let h;return {selectPort(portId){if(!h)h=mountAssemblyNetwork({...opts(root),fixedAssetId:id,selectedOnly:true});return h.selectPort(portId);},destroy(){h?.destroy();root.replaceChildren();}};}}});
 status.textContent="";
}
get("home").onclick=e=>{e.preventDefault();view?.select("Parc");};
role.onchange=async()=>{const next=role.value;if(view&&!await view.select("Parc")){role.value=actor;return;}actor=next;mount();};
try{
 library=createNetworkLibrary({storage:localStorage,key:"r2d3-v27-teacher-library"});
 if(new URLSearchParams(location.search).get("recette")==="vpn"){
  const {referenceScenario}=await import("../assembly-park-demo/archir-international-fixture.js");
  start(undefined,referenceScenario());
  await view.select("Architecture");
  status.textContent="Parc de recette multi-VPN";
 }else if(new URLSearchParams(location.search).get("recette")==="burger-king"){
  const {burgerKingScenario,initializeBurgerKing}=await import("./bk-fixture.js");
  start(undefined,burgerKingScenario(),initializeBurgerKing);
  status.textContent="Parc Burger King après migration";
 }else start();
}catch(e){status.textContent="Démarrage impossible : "+e.message;}
