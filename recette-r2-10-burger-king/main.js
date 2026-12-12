import {confirmC2} from "../recette-bibliotheque-profils-v27/v1.0.4/src/c2-modal-v1.js?v=1.0.0";
import {makeScenario} from "./scenario.js";
import {createAssembly} from "../recette-bibliotheque-profils-v27/v1.0.4/src/assembly-v1.js";
import {createParc} from "../recette-bibliotheque-profils-v27/v1.0.4/src/parc-core-v1.js";
import {mountParcView} from "../recette-bibliotheque-profils-v27/v1.0.4/src/parc-ui-v1.js";
import {createNetworkLibrary,createLibraryParc,captureNetworkProfile} from "../recette-bibliotheque-profils-v27/v1.0.4/src/network-library-v1.js";
import {mountNetworkLibrary} from "../recette-bibliotheque-profils-v27/v1.0.4/src/network-library-ui-v1.js";
import {mountParkView} from "../recette-bibliotheque-profils-v27/v1.0.4/src/assembly-park-ui-v1.js";
import {mountAssemblyAdmin} from "../recette-bibliotheque-profils-v27/v1.0.4/src/assembly-network-admin-ui-v1.js";
import {mountAssemblyNetwork} from "../recette-bibliotheque-profils-v27/v1.0.4/src/assembly-network-ui-v1.js";
import {mountAssemblyCabling} from "../recette-bibliotheque-profils-v27/v1.0.4/src/assembly-cabling-ui-v1.js";
import {mountArchirCore} from "../recette-bibliotheque-profils-v27/v1.0.4/src/archir-ui-v1.js";
const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
const btn=(text,action)=>{const b=el("button",text);b.type="button";b.onclick=action;return b;};
const get=id=>document.getElementById(id);
const theme=get("theme"),media=matchMedia("(prefers-color-scheme: dark)");
function setTheme(){document.documentElement.dataset.ctpTheme=theme.value==="auto"?(media.matches?"dark":"pure"):theme.value;}
theme.onchange=setTheme;media.addEventListener("change",setTheme);setTheme();
const root=get("parc"),status=get("status"),role=get("role");
const commandId=()=>crypto.randomUUID();
let scenario=makeScenario();
let native,view,library,actor="teacher",pendingCable=null;
const can=()=>actor==="teacher";
const assembly={query:q=>native.query(q),getSnapshot:()=>native.getSnapshot(),subscribe:fn=>native.subscribe(fn),dispatch:c=>can()?native.dispatch(c):{status:"rejected",code:"forbidden",message:"Action non autorisée."}};
function start(saved,empty=false){
 // Construct before replacing the current park, so invalid imports are non-destructive.
 const next=makeScenario(empty);const candidate=createAssembly({scenario:next,savedState:saved});scenario=next;
 view?.destroy();native=candidate;mount();
}
function mount(){
 view?.destroy();
 const parc=createLibraryParc({parc:createParc({assembly,can,commandId}),assembly,library,commandId,enforceModelPolicy:true,singleLibrary:true});
 const opts=root=>({root,assembly,commandId});
 function savings({root}){
  const block=el("section");block.className="parc-block";
  block.append(el("h3","Sauvegarde du parc"),el("p","La bibliothèque reste inchangée lors du changement de parc."));
  block.append(btn("Exporter le parc",()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(native.exportState(),null,2)],{type:"application/json"})),a=el("a");a.href=url;a.download="parc-r2-10.json";a.click();URL.revokeObjectURL(url);}));
  const file=el("input");file.type="file";file.accept=".json,application/json";file.setAttribute("aria-label","Restaurer le parc");
  file.onchange=async()=>{try{if(can()&&file.files[0]&&await confirmC2("Remplacer le parc actuel ?",root.ownerDocument,"Remplacer")){const raw=JSON.parse(await file.files[0].text());if(can())start(raw);}}catch(e){status.textContent=e.message;}finally{file.value="";}};
  block.append(file,btn("Nouveau parc vide",async()=>{if(can()&&await confirmC2("Créer un parc vide ? La bibliothèque est conservée.",root.ownerDocument,"Créer"))start(undefined,true);}));block.append(btn("Revenir à l’état avant migration",async()=>{if(can()&&await confirmC2("Restaurer le parc initial du TP R2-10 ?",root.ownerDocument,"Restaurer"))start();}));root.append(block);return {destroy(){root.replaceChildren();}};
 }
 const views={
  "Bibliothèque de profils":({root,onOpen})=>mountNetworkLibrary({root,library,parc,onOpen,canEdit:can,mountLocalProfiles:(root,initialProfileId)=>mountParkView({...opts(root),mode:"profiles",initialProfileId,embedded:true,allowProfileEditing:true,allowNetworkProfileEditing:true,onSaveNetworkProfile:p=>{if(!parc.can("asset.library.create","registry"))throw Error("Action non autorisée.");const captured=captureNetworkProfile(p),existing=library.listProfiles().find(e=>!e.builtin&&e.profile.name===captured.name);library.putProfile(captured,existing?.id);}})}),
  "Lieux":({root})=>mountParkView({...opts(root),mode:"places"}),
  "Câblage":({root})=>{const h=mountAssemblyCabling({...opts(root),canInfrastructure:can});if(pendingCable){h.selectCable(pendingCable);pendingCable=null;}return h;},
  "Architecture":({root,onOpen})=>mountArchirCore({root,assembly,onOpenAsset:onOpen,onOpenCable:async id=>{pendingCable=id;if(!await view.select("Câblage"))pendingCable=null;}}),
  "Types de garantie":({root})=>mountParkView({...opts(root),mode:"warranties"}),
  "Sauvegardes":savings
 };
 const available=name=>!["Smartphones","Imprimantes","Caméras IP","Tickets","Utilisateurs"].includes(name)&&(!["Bibliothèque de profils","Sauvegardes","Lieux","Câblage","Types de garantie"].includes(name)||can());
 view=mountParcView({root,parc,views,initial:"Parc",available,extraAdministration:["Types de garantie","Sauvegardes"],
 administration:{available:({asset:a})=>!!(a.vlanConfig||a.routerConfig||a.boxConfig||a.wifiConfig),mount:({root,id})=>{const h=mountAssemblyAdmin({...opts(root),fixedAssetId:id});h.selectAsset(id);return h;}},
 technical:{mount:({root,id})=>{let h;return {selectPort(portId){if(!h)h=mountAssemblyNetwork({...opts(root),fixedAssetId:id,selectedOnly:true});return h.selectPort(portId);},destroy(){h?.destroy();root.replaceChildren();}};}}});
 status.textContent="";
}
get("home").onclick=e=>{e.preventDefault();view?.select("Parc");};
role.onchange=async()=>{const next=role.value;if(view&&!await view.select("Parc")){role.value=actor;return;}actor=next;mount();};
try{library=createNetworkLibrary({storage:localStorage,key:"r2d3-r2-10-teacher-library"});start();}catch(e){status.textContent="Démarrage impossible : "+e.message;}
