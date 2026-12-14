/* Réutilisation des vues techniques existantes dans le contexte de TP.
 * Les mutations passent par la façade hôte, bornées à la cible déclarée.
 * Aucune création de registre, session ou état technique supplémentaire. */
import {mountAssemblyAdmin} from "./assembly-network-admin-ui-v1.js";
import {mountAssemblyNetwork} from "./assembly-network-ui-v1.js";
import {mountAssemblyStandaloneServices} from "./assembly-standalone-services-ui-v1.js";
import {mountAssemblyCabling} from "./assembly-cabling-ui-v1.js";
import {mountComputerAdmin} from "./assembly-computer-admin-v27.js";
import {mountAssemblyWindowsNetwork} from "./assembly-windows-network-v1.js";
import {diagnosticAssembly,recordWindowsResult} from "./diagnostic-adapter-v29.js";
const denied=()=>({status:"rejected",code:"diagnostic_scope",message:"Intervention non autorisée dans ce contexte."});
export function cableWithinTarget(assembly,assetId,command){
 const ports=new Set(assembly.query({type:"asset.get",targetId:assetId}).asset?.ports.map(p=>p.id)??[]);
 const p=command.params??{};
 if(command.type==="cable.connect")return ports.has(p.fromPortId)||ports.has(p.toPortId);
 if(command.type==="cable.attach")return ports.has(p.portId);
 const c=assembly.query({type:"cable.list"}).cables?.find(c=>c.id===command.targetId);
 if(command.type==="cable.detach")return !!c&&ports.has(c.ends[p.end]?.portId);
 return !!c&&c.ends.some(e=>ports.has(e?.portId));
}
export function localDiagnosticFacade({assembly,session,assetId,getContext,can,onError}){
 const scoped=Object.freeze({...assembly,dispatch(command){
  if(!command||!can(assetId,command))return denied();
  if(command.type.startsWith("cable.")){if(!cableWithinTarget(assembly,assetId,command))return denied();}
  else if(command.type==="identity.command"){
   const req=command.params?.request;
   if(req?.type==="session.open"){if(req.params?.machineId!==assetId)return denied();}
   else {
    const active=assembly.query({type:"identity.query",request:{type:"session.list",machineId:assetId}}).data?.items??[];
    if(!active.some(s=>s.id===req?.actorSessionId&&s.active))return denied();
   }
  }else if(command.targetId!==assetId)return denied();
  return assembly.dispatch(command);
 }});
 return diagnosticAssembly({assembly:scoped,session,assetId,getContext,onError});
}
export function mountDiagnosticTechnical({root,assembly,session,targets,commandId,can,getContext,applicationsFor,identityFor,detailFor,mountIdentityLogin,mountControls,onError=()=>{}}){
 const doc=root.ownerDocument,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 if(!targets?.length)return {destroy(){}};
 const tabs=el("div"),surface=el("div");tabs.className="diagnostic-targets";tabs.setAttribute("role","group");tabs.setAttribute("aria-label","Autres équipements");root.replaceChildren(tabs,surface);
 let handle,selected,disposed=false;
 function select(target){
  if(disposed)return;handle?.destroy?.();handle=null;surface.replaceChildren();selected=target.assetId;
  for(const b of tabs.children)b.setAttribute("aria-pressed",String(b.dataset.assetId===selected));
  const asset=assembly.query({type:"asset.get",targetId:selected}).asset;
  if(!asset||!can(selected)){surface.textContent="Équipement indisponible.";return;}
  const guarded=localDiagnosticFacade({assembly,session,assetId:selected,getContext,can,onError});
  const content=el("div");surface.append(content);const common={root:content,assembly:guarded,commandId,assetId:selected};
  try{
   if(target.view==="network")handle=mountAssemblyNetwork({...common,fixedAssetId:selected});
   else if(target.view==="admin")handle=mountAssemblyAdmin({...common,fixedAssetId:selected,mountIdentityLogin});
   else if(target.view==="services")handle=mountAssemblyStandaloneServices(common);
   else if(target.view==="cabling")handle=mountAssemblyCabling({...common,canInfrastructure:()=>false});
   else if(target.view==="computer"){
    const detail=detailFor(selected);if(!detail)throw Error("Équipement indisponible.");
    const applications=applicationsFor(selected).filter(a=>a.id!=="network-command");
    applications.push({id:"network-command",label:"Invite de commandes",icon:"command",mount:args=>mountAssemblyWindowsNetwork({...args,onResult:event=>recordWindowsResult({session,assetId:target.assetId,...event,context:getContext(),onError})})});
    handle=mountComputerAdmin({...common,detail,canDesktop:true,identityEnabled:identityFor(selected),applications,
     mountRoles:asset.dnsServerConfig||asset.dhcpServerConfig?targetRoot=>mountAssemblyStandaloneServices({...common,root:targetRoot}):null});
   }
   mountControls?.(surface,selected,guarded);
  }catch(e){handle?.destroy?.();surface.textContent=e.message;onError(e);}
 }
 for(const target of targets){const asset=assembly.query({type:"asset.get",targetId:target.assetId}).asset,b=el("button",asset?.name??target.assetId);b.type="button";b.dataset.assetId=target.assetId;b.onclick=()=>select(target);tabs.append(b);}
 select(targets[0]);
 return {destroy(){disposed=true;handle?.destroy?.();root.replaceChildren();}};
}
