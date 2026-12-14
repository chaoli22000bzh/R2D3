/* Administration commune des ordinateurs : route selon le type natif, sans
 * création de profil ni duplication des états de réseau/Identity. */
import {computerEnvironment} from "./parc-core-v1.js";
import {mountAssemblyDesktop} from "./assembly-desktop-ui-v1.js";
import {mountAssemblyNetwork} from "./assembly-network-ui-v1.js";
import {mountAssemblyWebBrowser} from "./assembly-web-browser-v27.js?v=28.1";
import "./android-c2.js";
export function mountAssemblyMobileDesktop({root,assembly,assetId,commandId,environment}){
 let desktop=null,signature=null;
 const asset=()=>assembly.query({type:"asset.get",targetId:assetId}).asset;
 const status=()=>{
  const a=asset();if(!a||a.status!=="En service"||a.poweredOn===false)return "Hors service";
  const ports=assembly.query({type:"network.interfaces",targetId:assetId}).interfaces??[];
  const wifi=ports.filter(p=>p.type==="wifi").some(p=>assembly.query({type:"network.wifi.association",targetId:assetId,portId:p.id}).success);
  const mobile=ports.some(p=>p.type==="cellular"&&assembly.query({type:"network.cellular.status",targetId:assetId,portId:p.id}).connected);
  return [wifi?"Wi-Fi associé":null,mobile?"Mobile actif":null].filter(Boolean).join(" · ")||"Non connecté";
 };
 function refresh(){
  const a=asset(),next=JSON.stringify(a?[a.name,a.status,a.poweredOn!==false]:null);
  if(next===signature){desktop?.refreshHostStatus();return;}
  signature=next;desktop?.destroy();desktop=null;
  if(!a||a.status!=="En service"||a.poweredOn===false){root.textContent="Équipement indisponible.";return;}
  desktop=new window.C2Android(root,{host:{name:a.name,device:environment==="android-tablet"?"tablet":"smartphone",status,
   apps:[{id:"settings",label:"Paramètres",icon:"settings"},{id:"chrome",label:"Chrome",icon:"chrome"}],
   openApplication:(id,surface)=>id==="settings"?mountAssemblyNetwork({root:surface,assembly,commandId,fixedAssetId:assetId}):mountAssemblyWebBrowser({root:surface,assembly,assetId})}});
 }
 const unsubscribe=assembly.subscribe(refresh);refresh();
 return {destroy(){unsubscribe();desktop?.destroy();root.replaceChildren();}};
}
export function mountComputerAdmin({root,assembly,assetId,detail,commandId,identityEnabled=false,applications=[],canDesktop=false,mountRoles}){
 const environment=computerEnvironment(detail.asset,detail.profile),doc=root.ownerDocument,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 if(!environment)throw Error("Type d’ordinateur non renseigné.");
 const mobile=environment.startsWith("android"),nav=el("nav"),surface=el("div"),entries=[];
 nav.className="device-tabs";nav.style.cssText="flex-wrap:wrap;white-space:normal;overflow:visible";nav.setAttribute("aria-label","Administration de l’ordinateur");
 root.replaceChildren(nav,surface);
 const common={assembly,assetId,commandId};
 if(mountRoles)entries.push({id:"roles",label:"Rôles du serveur",mount:mountRoles});
 if(canDesktop)entries.push({id:"desktop",label:mobile?"Bureau Android":"Bureau Windows",mount:target=>mobile?mountAssemblyMobileDesktop({...common,root:target,environment}):mountAssemblyDesktop({...common,root:target,identityEnabled,applications,environment})});
 entries.push({id:"network",label:"Interfaces réseau",mount:target=>mountAssemblyNetwork({...common,root:target,fixedAssetId:assetId})});
 function select(id){
  const entry=entries.find(x=>x.id===id);if(!entry)return null;
  for(const item of entries){item.button.setAttribute("aria-pressed",String(item===entry));item.panel.hidden=item!==entry;}
  if(!entry.handle)entry.handle=entry.mount(entry.panel);
  return entry.handle;
 }
 for(const entry of entries){
  entry.button=el("button",entry.label);entry.button.type="button";entry.button.dataset.computerAdmin=entry.id;entry.button.onclick=()=>select(entry.id);
  entry.panel=el("div");entry.panel.dataset.computerAdminPanel=entry.id;entry.panel.hidden=true;nav.append(entry.button);surface.append(entry.panel);
 }
 select(entries[0].id);
 return {selectPort(id){return select("network")?.selectPort?.(id)??false;},destroy(){for(const item of entries)item.handle?.destroy?.();root.replaceChildren();}};
}
