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
  createWallOutlet:p=>act("outlet.create","registry",p),createPanel:p=>act("panel.create","registry",p),
  movePanelToPlace:(id,placeId)=>act("panel.move",id,{placeId}),removePanel:id=>act("panel.remove",id,{}),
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
export function mountAssemblyCabling({root,assembly,commandId,canInfrastructure=()=>true}){
 const registry=createCablingAdapter(assembly,commandId);
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const button=(text,action)=>{const b=el("button",text);b.type="button";b.onclick=action;return b;};
 const title=el("h2","Câblage"),controls=el("div"),status=el("p"),availability=el("p"),visual=el("div"),front=el("div");
 controls.className="park-fields";status.setAttribute("role","status");
 // Reprise des formulaires du laboratoire historique asset-profiles.html :
 // prises (nom/lieu texte), panneaux (lieu hiérarchique, numérotation), déplacement/retrait.
 const infra=el("details");infra.className="parc-block";
 infra.append(el("summary","Prises murales et panneaux de brassage"));
 const label=(title,c)=>{const l=el("label",title);c.setAttribute("aria-label",title);l.append(c);return l;};
 const input=(name,value="",type="text")=>{const c=el("input");c.name=name;c.value=value;c.type=type;return c;};
 const select=(name)=>{const c=el("select");c.name=name;return c;};
 const submit=(title)=>{const b=el("button",title);b.type="submit";return b;};
 const form=()=>{const f=el("form");f.className="park-fields";return f;};
 const outlet=form(),outletName=input("name"),outletLocation=input("location");outletName.required=outletLocation.required=true;
 outlet.append(label("Nom de la prise",outletName),label("Lieu de la prise",outletLocation),submit("Créer la prise"));
 outlet.onsubmit=e=>{e.preventDefault();const r=registry.createWallOutlet({name:outletName.value,location:outletLocation.value});say(r);if(r.success)outletName.value="";refresh();};
 const create=form(),panelName=input("name"),place=select("placeId"),start=input("start","1","number"),count=input("count","12","number"),prefix=input("prefix");
 panelName.required=place.required=start.required=count.required=true;
 start.min="0";start.max="9999";start.step="1";count.min="1";count.max="512";count.step="1";prefix.maxLength=20;
 create.append(label("Nom du panneau",panelName),label("Lieu du panneau",place),label("Premier numéro",start),label("Nombre de ports",count),label("Préfixe des ports",prefix),submit("Créer le panneau"));
 create.onsubmit=e=>{e.preventDefault();const r=registry.createPanel(Object.fromEntries(new FormData(create)));say(r);if(r.success)panelName.value="";refresh();if(r.success)panelChoice.value=r.panel.id;};
 const manage=form(),panelChoice=select("panelId"),destination=select("placeId");
 panelChoice.required=destination.required=true;
 manage.append(label("Panneau",panelChoice),label("Déplacer vers le lieu",destination),submit("Déplacer le panneau"),button("Supprimer le panneau",()=>{if(panelChoice.value&&window.confirm("Supprimer ce panneau ?")){say(registry.removePanel(panelChoice.value));refresh();}}));
 manage.onsubmit=e=>{e.preventDefault();say(registry.movePanelToPlace(panelChoice.value,destination.value));refresh();};
 const list=el("ul");
 infra.append(el("h3","Créer une prise murale"),outlet,el("h3","Créer un panneau de brassage"),create,el("h3","Gérer un panneau"),manage,list);
 const replaceOptions=(select,options)=>{const current=select.value;select.replaceChildren(...options.map(([value,name])=>{const o=el("option",name);o.value=value;return o;}));if(options.some(([id])=>id===current))select.value=current;};
 function refreshInfrastructure(){
  const places=registry.listPlaces(),panels=registry.listPanels(),outlets=registry.listWallOutlets();
  const path=id=>{const names=[],seen=new Set();while(id&&!seen.has(id)){seen.add(id);const p=places.find(x=>x.id===id);if(!p)break;names.unshift(p.name);id=p.parentId;}return names.join(" / ");};
  const options=places.map(p=>[p.id,path(p.id)]);
  replaceOptions(place,[["","Choisir un lieu"],...options]);replaceOptions(destination,[["","Choisir un lieu"],...options]);replaceOptions(panelChoice,[["","Choisir un panneau"],...panels.map(p=>[p.id,path(p.placeId)+" / "+p.name])]);
  list.replaceChildren(...outlets.map(p=>el("li",p.location+" / "+p.name+" (prise murale)")),...panels.map(p=>el("li",path(p.placeId)+" / "+p.name+" ("+p.ports.length+" ports)")));
  if(!outlets.length&&!panels.length)list.append(el("li","Aucune prise ni panneau"));
  for(const [f,action] of [[outlet,"outlet.create"],[create,"panel.create"],[manage,"panel.move"]])f.hidden=!canInfrastructure(action);
  for(const c of create.querySelectorAll("input,select,button"))c.disabled=!options.length;
 }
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
  refreshInfrastructure();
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
   onDelete(id){if(window.confirm("Supprimer ce câble ?")){say(registry.deleteCable(id));refresh();}}
  });
 }
 controls.append(button("Créer un câble libre",()=>{const r=registry.createCable({connectors:connectors.map(s=>s.value)});if(r.success)selectedCable=r.cable.id;say(r);refresh();}),
 button("Retirer le point Internet sélectionné",()=>{if(selectedPort){say(registry.removeInternetPort(selectedPort));refresh();}}),
 button("Annuler la sélection",()=>{pending=null;selectedPort=null;selectedCable=null;refresh();}));
 visual.id="cabling-visual";front.id="cabling-frontpanel";
 root.replaceChildren(title,infra,controls,status,availability,visual,el("h3","Façade de brassage"),front);
 const panel=mountCablingFrontpanel({root:front,registry,showCableList:true});
 // Notifications synchrones : le composant ayant lancé l'action termine d'abord son traitement.
 const unsub=assembly.subscribe(()=>queueMicrotask(()=>{if(!disposed){refresh();panel.refresh();}}));
 refresh();
 return {selectCable(id){if(!registry.listCables().some(c=>c.id===id))return false;selectedCable=id;selectedPort=null;pending=null;refresh();const row=visual.querySelector(".cv-connection-selected");row?.scrollIntoView({block:"center"});return !!row;},selectAsset(id){const a=registry.listAssets().find(a=>a.id===id);if(!a)return false;selectedPort=null;selectedCable=null;pending=null;refresh();const ports=registry.listCablePoints().filter(p=>a.ports.some(q=>q.id===p.portId));say({success:true,message:"Équipement : "+a.name+" ("+ports.length+" points de câblage)."});return true;},destroy(){disposed=true;unsub();panel.destroy();root.replaceChildren();}};
}
