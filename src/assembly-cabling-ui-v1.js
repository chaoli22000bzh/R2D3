import {confirmC2} from "./c2-modal-v1.js?v=1.0.0";
import {buildCablingViewModel,renderCablingVisual} from "../assembly-park-demo/shared/cabling-visual.js?v=1.3.0&ports=13";
import {mountCablingFrontpanel} from "../assembly-park-demo/shared/cabling-frontpanel.js?v=1.3.0&ports=13";
export function createCablingAdapter(assembly,commandId){
 const query=(type,params={})=>assembly.query({type,...params});
 const act=(type,targetId,params)=>{
  const r=assembly.dispatch({commandVersion:1,id:commandId(),type,targetId,params,expectedRevision:assembly.getSnapshot().revision});
  return r.status==="applied"?r.result:{success:false,code:r.code,message:r.message};
 };
 return {
  getInternet:()=>query("internet.object").internet,
  listPlaces:()=>query("place.list").places,listAssets:()=>query("asset.list").assets,
  listPanels:()=>query("infrastructure.list").panels,listWallOutlets:()=>query("infrastructure.list").outlets,
  listCables:()=>query("cable.list").cables,listCablePoints:()=>query("cable.points").points,
  cableConnectors:()=>query("cable.connectors").connectors,
  explorePhysicalPath:(fromPortId,toPortId)=>query("cable.path",{fromPortId,toPortId}),
  connectNewCable:(fromPortId,toPortId)=>act("cable.connect","registry",{fromPortId,toPortId}),
  removeInternetPort:portId=>act("cable.internet.remove","registry",{portId}),
  createCable:p=>act("cable.create","registry",p),
  connectCableEnd:(id,end,portId)=>act("cable.attach",id,{end,portId}),
  disconnectCableEnd:(id,end)=>act("cable.detach",id,{end}),
  deleteCable:id=>act("cable.remove",id,{})
 };
}
export function mountAssemblyCabling({root,assembly,commandId}){
 const registry=createCablingAdapter(assembly,commandId);
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const button=(text,action)=>{const b=el("button",text);b.type="button";b.onclick=action;return b;};
 const title=el("h2","Câblage"),controls=el("div"),status=el("p"),availability=el("p"),visual=el("div"),front=el("div");
 controls.className="park-fields";status.setAttribute("role","status");
 const connectors=[el("select"),el("select")];
 for(let i=0;i<2;i++){
  const s=connectors[i];s.setAttribute("aria-label","Connecteur "+(i?"B":"A"));
  for(const name of registry.cableConnectors()){const o=el("option",name);o.value=name;s.append(o);}s.value="rj45-male";
  controls.append(s);
 }
 let selectedPort=null,selectedCable=null,pending=null,disposed=false;
 function say(r){status.textContent=r.message;status.dataset.success=String(r.success);}
 function refresh(){
  if(disposed)return;
  const points=registry.listCablePoints(),cables=registry.listCables();
  availability.textContent=(registry.getInternet().unavailable??[]).map(item=>item.message).join(" ");
  availability.hidden=!availability.textContent;
  if(!points.some(p=>p.portId===selectedPort))selectedPort=null;
  if(!cables.some(c=>c.id===selectedCable))selectedCable=null;
  if(pending&&!cables.some(c=>c.id===pending.id&&!c.ends[pending.end]))pending=null;
  renderCablingVisual(visual,buildCablingViewModel(registry),{
   selectedPortId:selectedPort,selectedCableId:selectedCable,
   onPortClick(id){
    if(pending){const p=pending;const r=registry.connectCableEnd(p.id,p.end,id);if(r.success){pending=null;selectedCable=p.id;}say(r);refresh();return;}
    if(selectedPort===id){selectedPort=null;refresh();return;}
    if(!selectedPort){selectedPort=id;refresh();return;}
    const r=registry.connectNewCable(selectedPort,id);selectedPort=null;if(r.success)selectedCable=r.cableId;say(r);refresh();
   },
   onPortDrop(from,to){const r=registry.connectNewCable(from,to);selectedPort=null;if(r.success)selectedCable=r.cableId;say(r);refresh();},
   onCableSelect(id){selectedCable=id;pending=null;selectedPort=null;refresh();},
   onDisconnect(id,end){say(registry.disconnectCableEnd(id,end));refresh();},
   onAttach(id,end){pending={id,end};selectedPort=null;say({success:true,message:"Choisis un port pour raccorder cette extrémité."});refresh();},
   async onDelete(id){if(await confirmC2("Supprimer ce câble ?",root.ownerDocument,"Supprimer")){say(registry.deleteCable(id));refresh();}}
  });
 }
 controls.append(button("Créer un câble libre",()=>{const r=registry.createCable({connectors:connectors.map(s=>s.value)});if(r.success)selectedCable=r.cable.id;say(r);refresh();}),
 button("Retirer le point Internet sélectionné",()=>{if(selectedPort){say(registry.removeInternetPort(selectedPort));refresh();}}),
 button("Annuler la sélection",()=>{pending=null;selectedPort=null;selectedCable=null;refresh();}));
 visual.id="cabling-visual";front.id="cabling-frontpanel";
 root.replaceChildren(title,controls,status,availability,visual,el("h3","Façade de brassage"),front);
 const panel=mountCablingFrontpanel({root:front,registry,showCableList:true});
 // Notifications synchrones : le composant ayant lancé l'action termine d'abord son traitement.
 const unsub=assembly.subscribe(()=>queueMicrotask(()=>{if(!disposed){refresh();panel.refresh();}}));
 refresh();
 return {selectCable(id){if(!registry.listCables().some(c=>c.id===id))return false;selectedCable=id;selectedPort=null;pending=null;refresh();const row=visual.querySelector(".cv-connection-selected");row?.scrollIntoView({block:"center"});return !!row;},selectAsset(id){const a=registry.listAssets().find(a=>a.id===id);if(!a)return false;selectedPort=null;selectedCable=null;pending=null;refresh();const ports=registry.listCablePoints().filter(p=>a.ports.some(q=>q.id===p.portId));say({success:true,message:"Équipement : "+a.name+" ("+ports.length+" points de câblage)."});return true;},destroy(){disposed=true;unsub();panel.destroy();root.replaceChildren();}};
}
