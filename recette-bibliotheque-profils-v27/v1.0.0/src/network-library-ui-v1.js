/* V27: shared hardware editor, native operation callbacks, no network simulation. */
import {networkCapabilityChoices,portChoices,networkFamily,familyNames,defaultNetworkProfiles,profileDefinition,draftRegistry,editNetworkProfile} from "./network-library-v1.js";
const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
const btn=(text,fn)=>{const n=el("button",text);n.type="button";n.onclick=fn;return n;};
const input=(value="",type="text")=>{const n=el("input");n.type=type;n.value=value??"";return n;};
const select=(options,value)=>{const n=el("select");for(const [v,t] of options)n.add(new Option(t,v));n.value=value??options[0]?.[0]??"";return n;};
const label=(title,n)=>{const l=el("label",title);n.setAttribute("aria-label",title);l.append(n);return l;};
const row=()=>{const n=el("div");n.className="parc-fields";return n;};
const block=(title)=>{const n=el("section");n.className="parc-block";n.append(el("h3",title));return n;};
function groupEditor(callback,title="Ajouter le groupe de ports"){
 const d=row(),type=select(portChoices,"ethernet-rj45"),prefix=input("LAN"),start=input(1,"number"),count=input(1,"number"),digits=input(2,"number");
 start.min=0;start.max=9999;count.min=1;digits.min=1;digits.max=5;
 d.append(label("Type de port",type),label("Préfixe",prefix),label("Premier numéro",start),label("Quantité",count),label("Chiffres de numérotation",digits),
 btn(title,()=>callback({type:type.value,prefix:prefix.value,start:Number(start.value),count:Number(count.value),digits:Number(digits.value)})));
 return d;
}
export function renderProfileHardware({root,profile,perform,can=()=>true}){
 const s=block("Ports et capacités techniques");
 if(profile.networkCapabilities.includes("box-internet")){
  s.append(el("p","Composition native fixe : WAN1, LAN1 à LAN4 externes ; switch six ports, routeur et radio internes. Les deux câbles internes sont protégés."));
  root.append(s);return;
 }
 for(const g of profile.portGroups){
  const d=row();const text=portChoices.find(([id])=>id===g.type)?.[1]??g.type;
  d.append(el("span",text+" · "+g.count+" · "+g.prefix+String(g.start).padStart(g.digits??2,"0")+"…"));
  if(can("port.remove"))d.append(btn("Retirer le groupe",()=>perform("port.remove",{groupId:g.id})));
  s.append(d);
 }
 if(can("port.add"))s.append(groupEditor(group=>perform("port.add",{group})));
 const capabilities=block("Fonctions réseau du profil");
 for(const [capability,title] of networkCapabilityChoices){
  const c=input("","checkbox");c.checked=profile.networkCapabilities.includes(capability);c.disabled=!can("capability");
  c.onchange=()=>perform("capability",{capability,enabled:c.checked});
  capabilities.append(label(title,c));
 }
 const poe=input("","checkbox");poe.checked=profile.poe;poe.disabled=!profile.networkCapabilities.includes("ethernet-switching")||!can("poe");
 poe.onchange=()=>perform("poe",{enabled:poe.checked});
 capabilities.append(label("PoE (switch)",poe),el("p","Les changements de ports, capacités et PoE concernent les futurs actifs."));
 s.append(capabilities);root.append(s);
}
export function renderAssetExtensions({root,asset,add,remove,canAdd=true,canRemove=true}){
 if(!networkFamily(asset)||asset.boxConfig)return;
 const s=block("Extensions matérielles");
 const groups=new Map();
 for(const p of asset.ports.filter(p=>p.origin==="extension")){
  if(!groups.has(p.groupId))groups.set(p.groupId,[]);
  groups.get(p.groupId).push(p);
 }
 for(const [id,ports] of groups){
  const d=row();d.append(el("span",ports.map(p=>p.name).join(", ")));
  if(canRemove)d.append(btn("Retirer l’extension",()=>remove(id)));
  s.append(d);
 }
 if(canAdd)s.append(groupEditor(add,"Ajouter une extension"));
 if(asset.routerConfig)s.append(el("p","Le nombre de ports Ethernet du routeur est fixe. Le registre contrôle les extensions autorisées."));
 root.append(s);
}
function fieldInput(f,value){
 if(f.type==="boolean")return select([["","Non renseigné"],["true","Oui"],["false","Non"]],value==null?"":String(value));
 if(f.type==="select")return select([["","Non renseigné"],...f.options.map(x=>[x,x])],value??"");
 const c=input(value??"",f.type==="date"?"date":f.type==="number"?"number":"text");if(f.type==="number")c.step="any";return c;
}
function readValue(f,c){return c.value===""?null:f.type==="boolean"?c.value==="true":f.type==="number"?Number(c.value):c.value;}
export function mountNetworkLibrary({root,library,mode="profiles",canEdit=()=>true,onCreated}){
 let draft=null,selected=null,assetDraft=null,dirty=false,disposed=false;
 root.classList.add("parc-ui");const title=el("h2",mode==="profiles"?"Bibliothèque de profils":"Bibliothèque d’actifs"),body=el("div"),notice=el("p");notice.setAttribute("role","status");
 root.replaceChildren(title,body,notice);
 const allowed=()=>canEdit();
 function act(fn){try{if(!allowed())throw Error("Action non autorisée.");fn();notice.textContent="";draw();}catch(e){notice.textContent=e.message;notice.dataset.error="true";draw();}}
 function chooseProfile(e){draft=structuredClone(e.profile);selected=e.builtin?null:e.id;dirty=false;draw();}
 function selectAsset(e){assetDraft=structuredClone(e);selected=e.id;dirty=false;draw();}
 function drawProfiles(){
  const all=library.listProfiles(),list=block("Familles et modèles");
  for(const e of all){
   const d=row();d.append(el("span",e.profile.name+" · "+(familyNames[networkFamily(e.profile)]??"Profil réseau")+(e.builtin?" · Gabarit":"")));
   d.append(btn(e.builtin?"Personnaliser":"Modifier",()=>{if(canLeave())chooseProfile(e);}));
   if(!e.builtin&&allowed()){
    d.append(btn("Dupliquer",()=>act(()=>{draft=structuredClone(e.profile);draft.name+=" (copie)";selected=null;dirty=true;})),
     btn("Retirer de la bibliothèque",()=>act(()=>{if(!confirm("Retirer ce modèle de la bibliothèque ? Les parcs existants ne sont pas modifiés."))return;library.remove("profiles",e.id);draft=null;selected=null;dirty=false;})));
   }
   list.append(d);
  }
  if(allowed())list.append(btn("Nouveau profil vide",()=>{if(canLeave()){draft={name:"Nouveau profil réseau",fields:[],portGroups:[],networkCapabilities:[],poe:false};selected=null;dirty=true;draw();}}));
  body.append(list);
  if(!draft)return;
  const s=block("Personnaliser le profil");
  if(networkFamily(draft)==="box"){s.append(el("p","Le profil Box est réservé au constructeur natif. Personnalisez fabricant et modèle dans la bibliothèque d’actifs."));body.append(s);return;}
  const {profile}=draftRegistry(draft);
  const perform=(operation,params)=>act(()=>{draft=editNetworkProfile(draft,operation,params);dirty=true;});
  const name=input(draft.name);
  s.append(label("Nom du profil",name),btn("Renommer",()=>perform("rename",{name:name.value})));
  name.oninput=()=>{dirty=true;};
  renderProfileHardware({root:s,profile,perform,can:allowed});
  const fields=block("Caractéristiques descriptives");
  for(const [i,f] of [...draft.fields,null].entries()){
   const d=row(),title=input(f?.label??""),type=select([["text","Texte"],["number","Nombre"],["boolean","Oui / Non"],["select","Liste"],["date","Date"]],f?.type??"text"),unit=input(f?.unit??""),options=input(f?.options?.join(", ")??"");
   d.append(label("Libellé",title),label("Type",type),label("Unité",unit),label("Choix séparés par des virgules",options),btn(f?"Modifier le champ":"Ajouter le champ",()=>{
    const patch={label:title.value,type:type.value,unit:unit.value,...(type.value==="select"?{options:options.value.split(",").map(x=>x.trim()).filter(Boolean)}:{})};
    perform(f?"field.edit":"field.add",f?{key:f.key,patch}:{field:patch});
   }));
   if(f){const up=btn("Monter",()=>perform("field.move",{key:f.key,position:i-1})),down=btn("Descendre",()=>perform("field.move",{key:f.key,position:i+1}));up.disabled=i===0;down.disabled=i===draft.fields.length-1;d.append(up,down,btn("Supprimer",()=>perform("field.remove",{key:f.key})));}
   fields.append(d);
  }
  s.append(fields,btn("Enregistrer dans la bibliothèque",()=>act(()=>{const e=library.putProfile({...draft,name:name.value},selected);selected=e.id;draft=e.profile;dirty=false;})),
  btn("Annuler",()=>{draft=null;selected=null;dirty=false;draw();}));body.append(s);
 }
 function drawAssets(){
  const all=library.listAssets(),s=block("Modèles d’actifs réutilisables");
  for(const e of all){
   const d=row();d.append(el("span",e.info.name+" · "+(e.info.manufacturer??"")+" "+(e.info.model??"")+" · "+e.profile.name),btn("Modifier",()=>{if(canLeave())selectAsset(e);}));
   if(allowed())d.append(btn("Dupliquer",()=>act(()=>{assetDraft=structuredClone(e);assetDraft.info.name+=" (copie)";selected=null;dirty=true;})),btn("Retirer",()=>act(()=>{if(!confirm("Retirer ce modèle ?"))return;library.remove("assets",e.id);assetDraft=null;selected=null;dirty=false;})));
   s.append(d);
  }
  if(allowed()){
   const ps=library.listProfiles(),choice=select(ps.map(e=>[e.id,e.profile.name]));
   s.append(label("Profil de départ",choice),btn("Créer un modèle d’actif",()=>{if(!canLeave())return;const p=ps.find(e=>e.id===choice.value);if(!p)return;assetDraft={profile:p.profile,info:{name:p.profile.name},values:{},extensions:[]};selected=null;dirty=true;draw();}));
  }
  body.append(s);if(!assetDraft)return;
  const f=block("Caractéristiques du modèle d’actif"),info=assetDraft.info,p=assetDraft.profile;
  f.append(el("p","Profil matériel : "+p.name+" (copie indépendante). Les identités, MAC, câbles et configurations d’exploitation sont propres au futur parc."));
  const controls={name:input(info.name),manufacturer:input(info.manufacturer),model:input(info.model),status:select([["En service","En service"],["Hors service","Hors service"],["En stock","En stock"]],info.status??"En service"),reservable:input("","checkbox")};
  controls.reservable.checked=!!info.reservable;
  const labels={name:"Nom du modèle",manufacturer:"Fabricant",model:"Modèle commercial",status:"Statut initial",reservable:"Réservable"};
  const fieldControls=p.fields.map(field=>[field,fieldInput(field,assetDraft.values[field.key])]);
  const sync=()=>{for(const [k,c] of Object.entries(controls))info[k]=c.type==="checkbox"?c.checked:c.value;for(const [field,c] of fieldControls)assetDraft.values[field.key]=readValue(field,c);};
  for(const [k,c] of Object.entries(controls)){c.oninput=()=>{sync();dirty=true;};f.append(label(labels[k],c));}
  for(const [field,c] of fieldControls){c.oninput=()=>{sync();dirty=true;};f.append(label(field.label+(field.unit?" ("+field.unit+")":""),c));}
  if(networkFamily(p)!=="box"){
   for(const [i,g] of assetDraft.extensions.entries()){
    const d=row();d.append(el("span",g.type+" · "+g.prefix+" · "+g.count),btn("Retirer l’extension",()=>act(()=>{sync();assetDraft.extensions.splice(i,1);dirty=true;})));f.append(d);
   }
   f.append(groupEditor(g=>act(()=>{sync();assetDraft.extensions.push(g);dirty=true;}),"Ajouter une extension au modèle"));
  }
  f.append(btn("Enregistrer le modèle d’actif",()=>act(()=>{sync();const e=library.putAsset(assetDraft,selected);selected=e.id;assetDraft=e;dirty=false;})),btn("Annuler",()=>{assetDraft=null;selected=null;dirty=false;draw();}));
  body.append(f);
 }
 function draw(){
  if(disposed)return;body.replaceChildren();
  if(mode==="profiles")drawProfiles();else drawAssets();
  if(!allowed())for(const c of body.querySelectorAll("input,select,button"))c.disabled=true;
 }
 function canLeave(){return !dirty||confirm("Abandonner les modifications non enregistrées ?");}
 const transfers=block("Portabilité de la bibliothèque");
 transfers.append(el("p","Les modèles sont indépendants du parc chargé. L’export contient les deux bibliothèques, sans données d’élèves ni état réseau."));
 const file=input("","file");file.accept=".json,application/json";
 transfers.append(btn("Exporter les bibliothèques",()=>{
  const blob=new Blob([JSON.stringify(library.exportState(),null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download="bibliotheque-r2d3.json";a.click();URL.revokeObjectURL(url);
 }),label("Importer les bibliothèques",file));
 file.disabled=!allowed();
 file.onchange=async()=>{try{const f=file.files[0];if(!f||!allowed()||!canLeave()||!confirm("Remplacer les modèles de cette bibliothèque ? Les parcs restent inchangés."))return;const data=JSON.parse(await f.text());if(disposed||!allowed())return;library.restore(data);draft=null;assetDraft=null;selected=null;dirty=false;notice.textContent="Bibliothèques importées.";draw();}catch(e){notice.textContent=e.message;}finally{file.value="";}};
 root.append(transfers);draw();
 return {canLeave,destroy(){disposed=true;root.replaceChildren();}};
}
