import {createAssetRegistry,installDesktopProfile,installScreenProfile} from "../src/asset-profiles.js?v=1.2.3";
import {createAssembly} from "../src/assembly-v1.js?v=1.2.3";
import {mountAssemblyCabling} from "../src/assembly-cabling-ui-v1.js?v=1.2.3";
import {mountParkView} from "../src/assembly-park-ui-v1.js?v=1.2.3";
import {mountAssemblyNetwork} from "../src/assembly-network-ui-v1.js?v=1.2.3";
const registry=createAssetRegistry();const desktop=installDesktopProfile(registry);installScreenProfile(registry);
const ethernet=registry.addPortGroup(desktop.profile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1,digits:1});
if(!ethernet.success)throw Error(ethernet.message);
const wifi=registry.addPortGroup(desktop.profile.id,{type:"wifi",prefix:"WIFI",start:1,count:1,digits:1});if(!wifi.success)throw Error(wifi.message);
const office=registry.createPlace({name:"Bureau"}).place;registry.createPlace({name:"Réserve"});
const pc=registry.createAsset(registry.listProfiles().find(p=>p.name==="Ordinateur").id,{name:"PC01"}).asset;
registry.moveAssetToPlace(pc.id,office.id);
const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a1-park",scenarioVersion:"1.0.0",registry:registry.exportState()};
let assembly=createAssembly({scenario}),views=[],seq=0;
const commandId=()=> "park-"+(++seq);
function mount(){
 for(const v of views)v.destroy();
 views=[["inventory","inventory"],["places","places"]].map(([id,mode])=>mountParkView({root:document.getElementById(id),assembly,mode,commandId}));
 views.push(mountAssemblyNetwork({root:document.getElementById("network"),assembly,commandId}));
 views.push(mountAssemblyCabling({root:document.getElementById("cabling"),assembly,commandId}));
}
mount();
const status=document.getElementById("save-status"),file=document.getElementById("restore-file");
function message(text,success){status.textContent=text;status.dataset.success=String(success);}
document.getElementById("save").onclick=()=>{
 const state=assembly.exportState(),blob=new Blob([JSON.stringify(state,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob);
 const a=document.createElement("a");a.href=url;a.download="parc-a2.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 message("Export JSON préparé.",true);
};
file.onchange=async()=>{
 const selected=file.files[0];file.value="";if(!selected)return;
 const previous=assembly;
 try{
  const candidate=createAssembly({scenario,savedState:JSON.parse(await selected.text())});
  if(assembly!==previous)throw Error("Le parc a changé pendant la lecture.");
  if(!window.confirm("Remplacer le parc courant par cette sauvegarde ?")){message("Restauration annulée.",false);return;}
  // Reprendre le compteur sans réutiliser les identifiants présents dans la sauvegarde.
  seq=Math.max(seq,...candidate.exportState().appliedCommandIds.filter(id=>/^park-[0-9]+$/.test(id)).map(id=>Number(id.slice(5))).filter(Number.isSafeInteger));
  assembly=candidate;mount();message("Restauration réussie.",true);
 }catch(e){message("Restauration refusée : "+e.message,false);}
};
