import {feederChoices,feederChange} from "./scanner-feeders.js?v=1";
import {nativeProfileName} from "./profile-kind-v28.js?v=28.1";
import {legacyServer} from "./asset-profiles.js";
import {confirmC2} from "./c2-modal-v1.js?v=1.0.0";
/* Vues de parc A1 : état métier exclusivement dans la composition. */
import {warrantyEndDate} from "./asset-profiles.js";
import {renderProfileHardware,groupEditor} from "./network-library-ui-v1.js";
import {networkFamily,profileDisplayName} from "./network-library-v1.js";
export function mountParkView({root,assembly,mode="inventory",commandId,allowProfileEditing=false,allowNetworkProfileEditing=false,onSaveNetworkProfile,assetActions=[],initialProfileId=null,embedded=false,fixedAssetId=null,canComponent=()=>true}){
 if(!root||!assembly||typeof commandId!=="function"||!["inventory","places","profiles","warranties","components"].includes(mode))throw Error("Vue de parc invalide");
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const label=(title,control)=>{const l=el("label",title+" ");l.append(control);return l;};
 const input=(name,value="")=>{const n=el("input");n.name=name;n.value=value;return n;};
 const select=(name,options,value)=>{const n=el("select");n.name=name;for(const [v,t] of options){const o=el("option",t);o.value=v;n.append(o);}if(options.some(([v])=>v===value))n.value=value;return n;};
 const btn=(title,action)=>{const b=el("button",title);b.type="button";b.addEventListener("click",action);return b;};
 const title=el("h2",mode==="warranties"?"Types de garantie":mode==="profiles"?"Profils du parc":mode==="inventory"?"Inventaire":mode==="components"?"Composants":"Lieux"),body=el("div"),notice=el("p");notice.setAttribute("role","status");
 root.classList.add("r2-park-editor");root.replaceChildren(...(embedded?[]:[title]),notice,body);
 let selection="",placeFilter="",componentKind="ram",componentId="",profileSelection=initialProfileId??"",searchText="",sortKey="name",sortDirection=1,warrantyOpen=false,warrantyEdit=null,fieldEdit=null,profileAction=null;
 function act(type,targetId,params){
  const r=assembly.dispatch({commandVersion:1,id:commandId(),type,targetId,params,expectedRevision:assembly.getSnapshot().revision});
  notice.textContent=r.result?.message??r.message??r.code??"";
  notice.dataset.success=String(r.status==="applied");return r;
 }
 const specs={
  cpu:[["quantite","Quantité",true],["marque","Marque"],["modele","Modèle"],["frequenceMHz","Fréquence (MHz)",true],["coeurs","Cœurs",true],["threads","Threads",true]],
  ram:[["quantite","Quantité",true],["capaciteGo","Capacité (Go)",true],["marque","Marque"],["modele","Modèle"],["type","Type"],["frequenceMHz","Fréquence (MHz)",true]],
  disk:[["capaciteGo","Capacité (Go)",true],["type","Type",["HDD","SSD SATA","SSD NVMe"]],["interface","Interface",["SATA","NVMe","SAS"]],["marque","Marque"],["modele","Modèle"]],
  screen:[["diagonale","Diagonale (pouces)",true],["resolution","Résolution"],["tactile","Tactile",["Oui","Non"]],["typeDalle","Dalle",["IPS","TN","VA","OLED","Autre"]]],
  camera:[["resolution","Résolution",["720p","1080p","2K","4K","Autre"]],["microphone","Microphone",["Oui","Non"]]],
  scanner:[["type","Type"],["adfFeuilles","ADF (feuilles)",true],["rectoVerso","Recto verso",["Oui","Non"]],["resolution","Résolution"],["format","Format"]]
 };
 function renderValues(detail,a,p){
  const section=el("section");section.append(el("h3","Caractéristiques"));
  for(const f of p.fields){
   const value=a.values[f.key],display=value==null?"":String(value);
   let control;
   if(f.type==="boolean")control=select(f.key,[["","Non renseigné"],["true","Oui"],["false","Non"]],display);
   else if(f.type==="select")control=select(f.key,[["","Non renseigné"],...f.options.map(x=>[x,x])],display);
   else {control=input(f.key,display);if(f.type==="date")control.type="date";if(f.type==="number"){control.type="number";control.step="any";}}
   const row=el("div");row.className="park-fields";
   row.append(label(f.label+(f.unit?" ("+f.unit+")":""),control),btn("Enregistrer "+f.label,()=>{
    if(!control.checkValidity()){control.reportValidity();return;}
    const v=control.value===""?null:f.type==="boolean"?control.value==="true":f.type==="number"?Number(control.value):control.value;
    act("asset.field",a.id,{key:f.key,value:v});
   }));section.append(row);
  }
  detail.append(section);
 }
 function renderProfiles(profiles){
  const section=el("section");section.className="parc-block r2-profile-editor";
  const p=profiles.find(p=>p.id===profileSelection);
  if(!embedded){
   const choice=select("profile-edit",[["","Choisir un profil"],...profiles.map(p=>[p.id,profileDisplayName(p)])],profileSelection);
   choice.onchange=()=>{profileSelection=choice.value;fieldEdit=null;profileAction=null;render();};section.append(label("Profil à modifier",choice));
  }
  if(!p){
   const newName=input("profile-new-name"),row=el("div");row.className="r2-inline-fields";
   row.append(label("Nouveau profil",newName),btn("Créer le profil",()=>{
    const r=act("profile.create","registry",{name:newName.value});
    if(r.status==="applied"){profileSelection=r.result.profile.id;render();}
   }));section.append(row);body.append(section);return;
  }
  const header=el("div");header.className="r2-inline-actions";header.append(el("h3",profileDisplayName(p)),
   btn("Renommer",()=>{profileAction=profileAction==="rename"?null:"rename";render();}),
   btn("Dupliquer",()=>{profileAction=profileAction==="duplicate"?null:"duplicate";render();}));section.append(header);
  if(profileAction){
   const row=el("div"),name=input("profile-name",profileAction==="duplicate"?p.name+" (copie)":p.name);row.className="r2-inline-fields";
   row.append(label(profileAction==="duplicate"?"Nom de la copie":"Nom du profil",name),btn("Enregistrer",()=>{
    const r=act(profileAction==="duplicate"?"profile.duplicate":"profile.rename",p.id,{name:name.value});
    if(r.status==="applied"){if(profileAction==="duplicate")profileSelection=r.result.profile.id;profileAction=null;render();}
   }),btn("Annuler",()=>{profileAction=null;render();}));section.append(row);
  }
  if(allowNetworkProfileEditing&&networkFamily(p)&&networkFamily(p)!=="box")renderProfileHardware({root:section,profile:p,perform:(op,params)=>{act("profile."+op,p.id,params);render();}});
  else if(allowNetworkProfileEditing&&!networkFamily(p)){
   const ports=el("section");ports.append(el("h3","Connectique du profil"));
   for(const g of p.portGroups){const row=el("div");row.className="r2-inline-actions";row.append(el("span",g.type+" : "+g.prefix+" · "+g.count),btn("Retirer le groupe",async()=>{if(await confirmC2("Retirer ce groupe pour les futurs actifs ?",root.ownerDocument,"Retirer"))act("profile.port.remove",p.id,{groupId:g.id});}));ports.append(row);}
   ports.append(groupEditor(group=>act("profile.port.add",p.id,{group})));section.append(ports);
  }
  const bar=el("div");bar.className="r2-inline-actions";bar.append(el("h3","Caractéristiques descriptives"),btn("+ Ajouter un champ",()=>{fieldEdit="new";render();}));section.append(bar);
  const table=el("table"),head=el("thead"),tr=el("tr"),rows=el("tbody");table.className="r2-compact-table";
  const types=[["text","Texte"],["number","Nombre"],["boolean","Oui / Non"],["select","Liste"],["date","Date"]];
  for(const t of ["Libellé","Type","Unité","Actions"])tr.append(el("th",t));head.append(tr);table.append(head,rows);
  for(const [index,f] of p.fields.entries()){
   const row=el("tr"),actions=el("td"),up=btn("↑",()=>act("profile.field.move",p.id,{key:f.key,position:index-1})),down=btn("↓",()=>act("profile.field.move",p.id,{key:f.key,position:index+1}));
   up.title="Monter";down.title="Descendre";up.disabled=index===0;down.disabled=index===p.fields.length-1;
   actions.append(btn("Modifier",()=>{fieldEdit=f.key;render();}),up,down,btn("Supprimer",async()=>{if(await confirmC2("Supprimer ce champ ?",root.ownerDocument,"Supprimer")){fieldEdit=null;act("profile.field.remove",p.id,{key:f.key});}}));
   row.append(el("td",f.label),el("td",types.find(x=>x[0]===f.type)?.[1]??f.type),el("td",f.unit??""),actions);rows.append(row);
  }
  if(p.fields.length)section.append(table);else section.append(el("p","Aucun champ descriptif."));
  if(fieldEdit){
   const f=p.fields.find(x=>x.key===fieldEdit),row=el("div");row.className="r2-inline-fields";
   const title=input("field-label",f?.label??""),type=select("field-type",types,f?.type??"text"),unit=input("field-unit",f?.unit??""),options=input("field-options",f?.options?.join(", ")??"");
   const optionsLabel=label("Choix séparés par des virgules",options);optionsLabel.hidden=type.value!=="select";type.onchange=()=>{optionsLabel.hidden=type.value!=="select";};
   row.append(label("Libellé",title),label("Type",type),label("Unité",unit),optionsLabel,btn(f?"Modifier le champ":"Ajouter le champ",()=>{
    const patch={label:title.value,type:type.value,unit:unit.value,...(type.value==="select"?{options:options.value.split(",").map(x=>x.trim()).filter(Boolean)}:{})};
    const r=act(f?"profile.field.edit":"profile.field.add",p.id,f?{key:f.key,patch}:{field:patch});if(r.status==="applied"){fieldEdit=null;render();}
   }),btn("Annuler",()=>{fieldEdit=null;render();}));section.append(row);
  }
  if(onSaveNetworkProfile&&networkFamily(p)&&networkFamily(p)!=="box")section.append(btn("Exporter ce profil vers la bibliothèque",()=>{try{onSaveNetworkProfile(p);notice.textContent="Profil enregistré dans la bibliothèque.";notice.dataset.success="true";}catch(e){notice.textContent=e.message;notice.dataset.success="false";}}));
  body.append(section);
 }
 function placePath(places,id){
  const names=[],seen=new Set();let p=places.find(p=>p.id===id);
  while(p&&!seen.has(p.id)){seen.add(p.id);names.unshift(p.name);p=places.find(q=>q.id===p.parentId);}
  return names.join(" / ");
 }
 function descendants(places,id){
  const ids=new Set([id]);let changed=true;
  while(changed){changed=false;for(const p of places)if(ids.has(p.parentId)&&!ids.has(p.id)){ids.add(p.id);changed=true;}}
  return ids;
 }
 function renderPlaceTree(places,assets,panels){
  const nav=el("nav");nav.setAttribute("aria-label","Arborescence des lieux");
  const heading=el("h3","Arborescence");nav.append(heading);
  const addChoice=(container,id,name,count)=>{
   const b=btn(name+" ("+count+")",()=>{placeFilter=id;render();});b.setAttribute("aria-pressed",String(placeFilter===id));container.append(b);
  };
  addChoice(nav,"","Tous les lieux",assets.length);
  addChoice(nav,"unassigned","Sans lieu",assets.filter(a=>!a.placeId).length);
  function branch(parent,container){
   const children=places.filter(p=>(p.parentId??null)===parent);
   if(!children.length)return;
   const ul=el("ul");ul.style.paddingInlineStart="1.25rem";
   for(const p of children){
    const li=el("li"),ids=descendants(places,p.id);
    addChoice(li,p.id,p.name,assets.filter(a=>ids.has(a.placeId)).length);
    const count=panels.filter(x=>x.placeId===p.id).length;
    if(count)li.append(el("small"," "+count+" panneau(x)"));
    branch(p.id,li);ul.append(li);
   }container.append(ul);
  }
  branch(null,nav);body.append(nav);
 }
 function renderInventoryList(container,assets,profiles,places){
  const profileName=a=>profileDisplayName(profiles.find(p=>p.id===a.profileId));
  const location=a=>placePath(places,a.placeId)||"Sans lieu";
  const columns=[["name","Nom",a=>a.name],["profile","Profil",profileName],["manufacturer","Fabricant",a=>a.manufacturer??""],["model","Modèle",a=>a.model??""],["serialNumber","N° de série",a=>a.serialNumber??""],["status","Statut",a=>a.status],["place","Lieu",location]];
  const normalize=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("fr");
  const search=input("inventory-search",searchText);search.type="search";
  const count=el("p");count.setAttribute("aria-live","polite");
  const wrap=el("div");wrap.style.overflowX="auto";wrap.tabIndex=0;wrap.setAttribute("role","region");wrap.setAttribute("aria-label","Tableau des équipements");
  const table=el("table");table.className="park-table";table.style.width="100%";table.style.borderCollapse="collapse";
  const thead=el("thead"),tr=el("tr"),tbody=el("tbody");
  const headers=[];
  for(const [key,title] of columns){
   const th=el("th");th.scope="col";const button=btn(title,()=>{sortDirection=sortKey===key?-sortDirection:1;sortKey=key;draw();});
   th.append(button);tr.append(th);headers.push({key,th,button,title});
  }
  thead.append(tr);table.append(thead,tbody);wrap.append(table);
  function draw(){
   const query=normalize(searchText).trim(),col=columns.find(c=>c[0]===sortKey)??columns[0];
   const rows=assets.filter(a=>!query||columns.some(c=>normalize(c[2](a)).includes(query))).sort((a,b)=>sortDirection*String(col[2](a)).localeCompare(String(col[2](b)),"fr",{numeric:true,sensitivity:"base"})||a.id.localeCompare(b.id));
   for(const h of headers){h.th.setAttribute("aria-sort",h.key===sortKey?(sortDirection===1?"ascending":"descending"):"none");h.button.textContent=h.title+(h.key===sortKey?(sortDirection===1?" ↑":" ↓"):"");}
   count.textContent=rows.length+" / "+assets.length+" équipements";
   tbody.replaceChildren();
   for(const a of rows){
    const row=el("tr");row.dataset.assetId=a.id;
    for(const [key,,get] of columns){
     const cell=el("td");cell.style.padding="5px";cell.style.borderBottom="1px solid var(--line,currentColor)";
     if(key==="name"){
      const b=btn(a.name+" · "+a.status,()=>{selection=a.id;componentId="";render();});b.textContent=a.name;b.setAttribute("aria-label",a.name+" · "+a.status);b.setAttribute("aria-pressed",String(a.id===selection));cell.append(b);
     }else cell.textContent=get(a)||"";
     row.append(cell);
    }
    tbody.append(row);
   }
   if(!rows.length){const row=el("tr"),cell=el("td","Aucun équipement");cell.colSpan=columns.length;row.append(cell);tbody.append(row);}
  }
  search.addEventListener("input",()=>{searchText=search.value;draw();});
  container.append(label("Rechercher",search),count,wrap);draw();
 }
 function renderWarranty(detail,a,types){
  const section=el("section");section.append(el("h3","Garantie"));
  const date=input("purchaseDate",a.purchaseDate??"");date.type="date";
  const months=input("warrantyMonths",a.warrantyMonths??"");months.type="number";months.min="0";months.step="1";
  const type=select("warrantyTypeId",[["","Non renseigné"],...types.map(t=>[t.id,t.name])],a.warrantyTypeId??"");
  const end=el("output");end.setAttribute("aria-label","Fin de garantie");
  const refresh=()=>{const v=warrantyEndDate(date.value,months.value===""?null:Number(months.value));end.textContent=v?v.split("-").reverse().join("/"):"Non renseignée";};
  date.oninput=refresh;months.oninput=refresh;refresh();
  section.append(label("Date d'achat",date),label("Durée (mois)",months),label("Fin de garantie",end),label("Type de garantie",type),btn("Enregistrer la garantie",()=>{
   if(!date.reportValidity()||!months.reportValidity())return;
   act("asset.warranty",a.id,{info:{purchaseDate:date.value||null,warrantyMonths:months.value===""?null:Number(months.value),warrantyTypeId:type.value||null}});
  }));detail.append(section);
 }
 function renderWarrantyTypes(types){
  const section=el("section");section.className="parc-block r2-warranties";
  const bar=el("div");bar.className="r2-inline-actions";bar.append(btn("+ Nouveau type",()=>{warrantyEdit="new";render();}));section.append(bar);
  const table=el("table"),head=el("thead"),tr=el("tr"),rows=el("tbody");table.className="r2-compact-table";tr.append(el("th","Libellé"),el("th","Actions"));head.append(tr);table.append(head,rows);
  for(const t of types){
   const row=el("tr"),actions=el("td");actions.append(btn("Modifier",()=>{warrantyEdit=t.id;render();}),btn("Supprimer",async()=>{if(await confirmC2("Supprimer ce type de garantie ?",root.ownerDocument,"Supprimer")){warrantyEdit=null;act("warranty.remove",t.id,{});}}));row.append(el("td",t.name),actions);rows.append(row);
  }
  if(types.length)section.append(table);else section.append(el("p","Aucun type de garantie."));
  if(warrantyEdit){
   const t=types.find(x=>x.id===warrantyEdit),name=input("warranty-name",t?.name??""),row=el("div");row.className="r2-inline-fields";
   row.append(label(t?"Type de garantie":"Nouveau type",name),btn(t?"Renommer":"Ajouter un type",()=>{const r=act(t?"warranty.rename":"warranty.create",t?.id??"registry",{name:name.value});if(r.status==="applied"){warrantyEdit=null;render();}}),btn("Annuler",()=>{warrantyEdit=null;render();}));section.append(row);
  }
  body.append(section);
 }
 function renderComponents(detail,a,p){
   const mfc=nativeProfileName(p)==="Photocopieur multifonction laser couleur";
   if(p?.processorInventory||a.scanner||p?.netcamProfile||mfc){
    const kinds=p?.processorInventory?["cpu","ram","disk","screen","camera"]:p?.netcamProfile?["camera"]:["scanner"];
    if(!kinds.includes(componentKind)){componentKind=kinds[0];componentId="";}
    const names={cpu:"Processeur",ram:"RAM",disk:"Disque",screen:"Écran intégré",camera:"Caméra",scanner:"Scanner"};
    const kind=select("component-kind",kinds.map(k=>[k,names[k]]),componentKind);
    kind.onchange=()=>{componentKind=kind.value;componentId="";render();};
    const items={cpu:a.processors??[],ram:a.ramModules??[],disk:a.disks??[],screen:a.integratedScreen?[a.integratedScreen]:[],camera:[a.integratedCamera??a.netCamera].filter(Boolean),scanner:a.scanner?[a.scanner]:[]}[componentKind];
    if((p?.netcamProfile||mfc)&&items.length&&!items.some(c=>c.id===componentId))componentId=items[0].id;
    const current=items.find(c=>c.id===componentId);
    const item=select("component-id",[...((p?.netcamProfile||mfc)&&items.length?[]:[["","Nouveau"]]),...items.map(c=>[c.id,[c.marque,c.modele,c.capaciteGo?c.capaciteGo+" Go":"",c.resolution].filter(Boolean).join(" ")||c.id])],current?.id??"");item.onchange=()=>{componentId=item.value;render();};
    const section=el("section");section.append(el("h3","Composants"),label("Type",kind),label("Composant",item));const fields=el("div");fields.className="park-fields";const controls=[];
    const feeders=componentKind==="scanner"&&current&&feederChoices(a);
    const accessory=feeders?select("feeder",feeders,""):null;
    if(accessory){
     accessory.disabled=!canComponent("component.update",a.id);
     fields.append(label("Chargeur installé",accessory));
    }else for(const [key,title,format] of specs[componentKind]){
     const v=current?.[key],display=typeof v==="boolean"?(v?"Oui":"Non"):String(v??"");
     const control=Array.isArray(format)?select(key,[["","Non renseigné"],...format.map(x=>[x,x])],display):input(key,display);
     if(format===true)control.inputMode="decimal";
     controls.push([key,control,format]);fields.append(label(title,control));
    }
    if(canComponent(current?"component.update":"component.add",a.id))fields.append(btn(current?"Modifier le composant":"Ajouter le composant",()=>{
     const info=accessory?feederChange(a,accessory.value):Object.fromEntries(controls.map(([key,n])=>[key,["tactile","microphone","rectoVerso"].includes(key)?n.value===""?null:n.value==="Oui":n.value]));
     if(!info||!canComponent(current?"component.update":"component.add",a.id))return;
     const result=act(current?"component.update":"component.add",a.id,{kind:componentKind,...(current?{componentId:current.id}:{}),info});
     if(result.status==="applied"){componentId=result.result.component?.id??result.result.processor?.id??"";render();}
    }));
    if(current&&!p?.netcamProfile&&canComponent("component.remove",a.id))fields.append(btn("Retirer le composant",()=>{const result=act("component.remove",a.id,{kind:componentKind,componentId:current.id});if(result.status==="applied"){componentId="";render();}}));
    section.append(fields);detail.append(section);
   }
 }
 function render(){
  const {registry:r}=assembly.getSnapshot(),places=r.places,profiles=r.profiles,assets=r.assets;
  body.replaceChildren();
  if(mode==="components"){
   const a=assets.find(a=>a.id===fixedAssetId);
   if(!a){body.append(el("p","Équipement indisponible."));return;}
   renderComponents(body,a,profiles.find(p=>p.id===a.profileId));return;
  }
  if(mode==="profiles"){renderProfiles(profiles);return;}
  if(mode==="warranties"){warrantyOpen=true;renderWarrantyTypes(r.warrantyTypes??[]);return;}
  const placeOptions=[["","Sans lieu"],...places.map(p=>[p.id,placePath(places,p.id)])];
  if(mode==="inventory"){
   const name=input("new-name"),profile=select("new-profile",profiles.filter(p=>!legacyServer(p)).map(p=>[p.id,p.name]));
   const add=el("div");add.className="park-fields";add.append(label("Nom",name),label("Profil",profile),btn("Ajouter un équipement",()=>{const result=act("asset.create","registry",{profileId:profile.value,info:{name:name.value}});if(result.status==="applied"){selection=result.result.asset.id;render();}}));body.append(add);
  }else{
   const name=input("new-place"),parent=select("parent",[["","Aucun"],...places.map(p=>[p.id,placePath(places,p.id)])]);
   const add=el("div");add.className="park-fields";add.append(label("Nom du lieu",name),label("Parent",parent),btn("Créer le lieu",()=>act("place.create","registry",{name:name.value,parentId:parent.value||null})));body.append(add);
   const filter=select("place-filter",[["","Tous les lieux"],["unassigned","Sans lieu"],...places.map(p=>[p.id,placePath(places,p.id)])],placeFilter);filter.onchange=()=>{placeFilter=filter.value;render();};body.append(label("Lieu",filter));renderPlaceTree(places,assets,r.panels??[]);
  }
  if(mode==="inventory"&&allowProfileEditing){renderProfiles(profiles);renderWarrantyTypes(r.warrantyTypes??[]);}
  const visible=mode==="places"&&placeFilter?assets.filter(a=>placeFilter==="unassigned"?!a.placeId:descendants(places,placeFilter).has(a.placeId)):assets;
  if(!visible.some(a=>a.id===selection))selection=visible[0]?.id??"";
  if(mode==="inventory")renderInventoryList(body,visible,profiles,places);
  else {
  const list=el("ul");list.className="park-list";
  for(const a of visible){const li=el("li");const b=btn(a.name+" · "+a.status,()=>{selection=a.id;componentId="";render();});b.setAttribute("aria-pressed",String(a.id===selection));li.append(b,el("small",placePath(places,a.placeId)||"Sans lieu"));list.append(li);}
  body.append(list);
  }
  const a=assets.find(a=>a.id===selection);if(!a)return;
  const detail=el("section");detail.append(el("h3",a.name));
  const place=select("asset-place",placeOptions,a.placeId??"");
  detail.append(label("Emplacement",place),btn("Déplacer",()=>act("asset.move",a.id,{placeId:place.value||null})));
  if(mode==="inventory"){
   const actions=assetActions.filter(action=>action.available(a,r));
   if(actions.length){const nav=el("nav");nav.setAttribute("aria-label","Fonctions de l’équipement");for(const action of actions)nav.append(btn(action.label,()=>action.open(a.id)));detail.append(nav);}
   const name=input("asset-name",a.name),status=select("asset-status",["En service","Hors service","En stock"].map(x=>[x,x]),a.status),manufacturer=input("manufacturer",a.manufacturer??""),model=input("model",a.model??""),serial=input("serialNumber",a.serialNumber??""),reservable=el("input");reservable.type="checkbox";reservable.name="reservable";reservable.checked=!!a.reservable;
   const fields=el("div");fields.className="park-fields";fields.append(label("Nom",name),label("État",status),label("Marque",manufacturer),label("Modèle",model),label("Numéro de série",serial),label("Réservable",reservable),btn("Enregistrer",()=>act("asset.update",a.id,{info:{name:name.value,status:status.value,manufacturer:manufacturer.value,model:model.value,serialNumber:serial.value,reservable:reservable.checked}})),btn("Supprimer",async()=>{if(await confirmC2("Supprimer cet équipement ?",root.ownerDocument,"Supprimer"))act("asset.remove",a.id,{});}));detail.append(fields);
   renderWarranty(detail,a,r.warrantyTypes??[]);
   const p=profiles.find(p=>p.id===a.profileId);
   if(p?.fields.length)renderValues(detail,a,p);
   renderComponents(detail,a,p);
  }
  body.append(detail);
 }
 const unsubscribe=assembly.subscribe(render);render();
 return {selectAsset(id){if(!assembly.getSnapshot().registry.assets.some(a=>a.id===id))return false;selection=id;placeFilter="";searchText="";componentId="";render();return true;},destroy(){unsubscribe();root.replaceChildren();root.classList.remove("r2-park-editor");}};
}
