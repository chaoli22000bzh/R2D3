import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {createParc} from "../src/parc-core-v1.js";
import {mountParcView} from "../src/parc-ui-v1.js";
import {createNetworkLibrary,createLibraryParc,captureNetworkProfile} from "../src/network-library-v1.js";
import {mountNetworkLibrary} from "../src/network-library-ui-v1.js";
import {mountParkView} from "../src/assembly-park-ui-v1.js";
import {mountAssemblyAdmin} from "../src/assembly-network-admin-ui-v1.js";
import {mountAssemblyNetwork} from "../src/assembly-network-ui-v1.js";
import {mountAssemblyCabling} from "../src/assembly-cabling-ui-v1.js";
import {mountArchirCore} from "../src/archir-ui-v1.js";
const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
const btn=(text,action)=>{const b=el("button",text);b.type="button";b.onclick=action;return b;};
const get=id=>document.getElementById(id);
const theme=get("theme"),media=matchMedia("(prefers-color-scheme: dark)");
function setTheme(){document.documentElement.dataset.ctpTheme=theme.value==="auto"?(media.matches?"dark":"pure"):theme.value;}
theme.onchange=setTheme;media.addEventListener("change",setTheme);setTheme();
const root=get("parc"),status=get("status"),role=get("role");
const commandId=()=>crypto.randomUUID();
const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"v27-network-library",scenarioVersion:"1.0.0",registry:createAssetRegistry(undefined,{explicitInternet:true}).exportState()};
let native,view,library,actor="teacher",pendingCable=null;
const can=()=>actor==="teacher";
const assembly={query:q=>native.query(q),getSnapshot:()=>native.getSnapshot(),subscribe:fn=>native.subscribe(fn),dispatch:c=>can()?native.dispatch(c):{status:"rejected",code:"forbidden",message:"Action non autorisée."}};
function start(saved){
 // Construct before replacing the current park, so invalid imports are non-destructive.
 const candidate=createAssembly({scenario,savedState:saved});
 view?.destroy();native=candidate;mount();
}
function mount(){
 view?.destroy();
 const parc=createLibraryParc({parc:createParc({assembly,can,commandId}),assembly,library,commandId,enforceModelPolicy:true,singleLibrary:true});
 const opts=root=>({root,assembly,commandId});
 function savings({root}){
  const block=el("section");block.className="parc-block";
  block.append(el("h3","Sauvegarde du parc"),el("p","La bibliothèque reste inchangée lors du changement de parc."));
  block.append(btn("Exporter le parc",()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(native.exportState(),null,2)],{type:"application/json"})),a=el("a");a.href=url;a.download="parc-v27.json";a.click();URL.revokeObjectURL(url);}));
  const file=el("input");file.type="file";file.accept=".json,application/json";file.setAttribute("aria-label","Restaurer le parc");
  file.onchange=async()=>{try{if(can()&&file.files[0]&&confirm("Remplacer le parc actuel ?")){const raw=JSON.parse(await file.files[0].text());if(can())start(raw);}}catch(e){status.textContent=e.message;}finally{file.value="";}};
  block.append(file,btn("Nouveau parc vide",()=>{if(can()&&confirm("Créer un parc vide ? La bibliothèque est conservée."))start();}));root.append(block);return {destroy(){root.replaceChildren();}};
 }
 const views={
  "Bibliothèque de profils":({root,onOpen})=>mountNetworkLibrary({root,library,parc,onOpen,canEdit:can,mountLocalProfiles:root=>mountParkView({...opts(root),mode:"profiles",allowProfileEditing:true,allowNetworkProfileEditing:true,onSaveNetworkProfile:p=>{if(!parc.can("asset.library.create","registry"))throw Error("Action non autorisée.");library.putProfile(captureNetworkProfile(p));}})}),
  "Lieux":({root})=>mountParkView({...opts(root),mode:"places"}),
  "Câblage":({root})=>{const h=mountAssemblyCabling({...opts(root),canInfrastructure:can});if(pendingCable){h.selectCable(pendingCable);pendingCable=null;}return h;},
  "Architecture":({root,onOpen})=>mountArchirCore({root,assembly,onOpenAsset:onOpen,onOpenCable:id=>{pendingCable=id;if(!view.select("Câblage"))pendingCable=null;}}),
  "Types de garantie":({root})=>mountParkView({...opts(root),mode:"warranties"}),
  "Sauvegardes":savings
 };
 const available=name=>!["Ordinateurs","Smartphones","Imprimantes","Caméras IP","Tickets","Utilisateurs"].includes(name)&&(!["Bibliothèque de profils","Sauvegardes","Lieux","Câblage","Types de garantie"].includes(name)||can());
 view=mountParcView({root,parc,views,initial:"Parc",available,extraAdministration:["Types de garantie","Sauvegardes"],
 administration:{available:({asset:a})=>!!(a.vlanConfig||a.routerConfig||a.boxConfig||a.wifiConfig),mount:({root,id})=>{const h=mountAssemblyAdmin(opts(root));h.selectAsset(id);return h;}},
 technical:{mount:({root,id})=>{const d=el("details"),panel=el("div");d.append(el("summary","Interfaces réseau"),panel);root.append(d);let h;d.ontoggle=()=>{if(d.open&&!h){h=mountAssemblyNetwork(opts(panel));h.selectAsset?.(id);}};return {destroy(){d.ontoggle=null;h?.destroy();root.replaceChildren();}};}}});
 status.textContent="";
}
get("home").onclick=e=>{e.preventDefault();view?.select("Parc");};
role.onchange=()=>{if(view&&!view.select("Parc")){role.value=actor;return;}actor=role.value;mount();};
try{library=createNetworkLibrary({storage:localStorage,key:"r2d3-v27-teacher-library"});start();}catch(e){status.textContent="Démarrage impossible : "+e.message;}
