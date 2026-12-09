/* V27: shared hardware editor, native operation callbacks, no network simulation. */
import {portChoices,networkFamily,familyNames,profileDefinition,draftRegistry,editNetworkProfile,modelPortChoices,canonicalModelProfile,modelNeedsConformity,editModelHardware} from "./network-library-v1.js";
const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
const btn=(text,fn)=>{const n=el("button",text);n.type="button";n.onclick=fn;return n;};
const input=(value="",type="text")=>{const n=el("input");n.type=type;n.value=value??"";return n;};
const select=(options,value)=>{const n=el("select");for(const [v,t] of options)n.add(new Option(t,v));n.value=value??options[0]?.[0]??"";return n;};
const label=(title,n)=>{const l=el("label",title);n.setAttribute("aria-label",title);if(n.type==="checkbox")l.className="parc-field-check netlib-check";l.append(n);return l;};
const row=()=>{const n=el("div");n.className="parc-fields";return n;};
const block=(title)=>{const n=el("section");n.className="parc-block";n.append(el("h3",title));return n;};
function groupEditor(callback,title="Ajouter le groupe de ports",choices=portChoices){
 const d=row(),type=select(choices,choices[0]?.[0]),prefix=input("LAN"),start=input(1,"number"),count=input(1,"number"),digits=input(2,"number");
 start.min=0;start.max=9999;count.min=1;digits.min=1;digits.max=5;
 d.append(label("Type de port",type),label("Préfixe",prefix),label("Premier numéro",start),label("Quantité",count),label("Chiffres de numérotation",digits),
 btn(title,()=>callback({type:type.value,prefix:prefix.value,start:Number(start.value),count:Number(count.value),digits:Number(digits.value)})));
 return d;
}
const ethTypes=["ethernet-rj45","ethernet-fibre"];
const ethNames={"ethernet-rj45":"Ports RJ45","ethernet-fibre":"Ports fibre (LC)"};
const defaultPrefix={"ethernet-rj45":"LAN","ethernet-fibre":"SFP","usb-a":"USB","usb-b":"USB-B","usb-c":"USB-C","db9":"CONSOLE"};
const compactActions=(...items)=>{const n=el("div");n.className="netlib-actions";n.append(...items);return n;};
function fixedHardware(s,family,profile){
 const list=el("dl");list.className="netlib-specs";
 const entries=family==="box"?[
  ["WAN","1 port RJ45 externe"],["LAN","4 ports RJ45 externes (LAN1 à LAN4)"],
  ["Switch intégré","6 ports RJ45"],["Routeur intégré","WAN1 et RTLAN1"],
  ["Point d’accès intégré","APETH1 et RADIO1"],["Liaisons internes","LAN5 ↔ APETH1 ; LAN6 ↔ RTLAN1"]
 ]:[["Ethernet","1 port RJ45"],["Wi-Fi","1 interface radio"]];
 for(const [k,v] of entries)list.append(el("dt",k),el("dd",v));
 s.append(list,el("p","Composition matérielle fixe. Les réglages réseau se font dans l’administration de l’actif."));
 if(family==="wifi"&&profile?.portGroups&&(profile.portGroups.length!==2||profile.portGroups.some(g=>!["ethernet-rj45","wifi"].includes(g.type)||g.count!==1))){
  s.append(el("p","Ancien profil : les ports du parc existant restent inchangés. Créez un modèle conforme dans la bibliothèque."));
 }
}
export function renderProfileHardware({root,profile,perform,can=()=>true,onDirty=()=>{},defer=false}){
 const s=block("Caractéristiques matérielles");s.classList.add("netlib-section");
 const family=networkFamily(profile);
 if(!family)return {read:()=>null};
 if(["box","wifi"].includes(family)){fixedHardware(s,family,profile);root.append(s);return {read:()=>null};}
 const groups=profile.portGroups.map(g=>({...g})),choices=modelPortChoices(profile);
 for(const type of ethTypes)if(!groups.some(g=>g.type===type))groups.push({type,prefix:defaultPrefix[type],start:1,count:0,digits:2});
 const switchFamily=family.startsWith("switch-"),poe=input("","checkbox");poe.checked=profile.poe;
 const basic=el("div");basic.className="netlib-hardware-grid";
 const advanced=el("details");advanced.className="netlib-advanced";advanced.append(el("summary","Nommage et connectiques complémentaires"));
 const advancedRows=el("div");advanced.append(advancedRows);
 const controls=[];
 function wire(n){n.disabled=!can("hardware");n.addEventListener("input",onDirty);return n;}
 function addControls(g){
  const count=wire(input(g.count,"number"));count.min=0;count.step=1;count.required=true;
  const prefix=wire(input(g.prefix)),start=wire(input(g.start,"number")),digits=wire(input(g.digits??2,"number"));
  start.min=0;start.max=9999;start.step=1;digits.min=1;digits.max=5;digits.step=1;
  const base=ethNames[g.type]??portChoices.find(([t])=>t===g.type)?.[1]??g.type;
  const suffix=groups.filter(x=>x.type===g.type).length>1?" ("+g.prefix+")":"";
  const name=base+suffix;
  if(ethTypes.includes(g.type))basic.append(label(name,count));
  const d=el("div");d.className="netlib-group";
  d.append(el("strong",name));
  const fields=row();fields.className="netlib-numbering";
  if(!ethTypes.includes(g.type))fields.append(label("Quantité "+name,count));
  fields.append(label("Préfixe "+name,prefix),label("Premier numéro "+name,start),label("Chiffres "+name,digits));d.append(fields);advancedRows.append(d);
  controls.push({g,count,prefix,start,digits});
 }
 groups.forEach(addControls);
 if(switchFamily){wire(poe);basic.append(label("PoE",poe));}
 s.append(basic);
 if(can("hardware")){
  const extras=choices.filter(([t])=>!ethTypes.includes(t));
  if(extras.length)advanced.append(groupEditor(g=>{const next={...g};groups.push(next);addControls(next);onDirty();},"Ajouter une connectique",extras));
  advanced.append(groupEditor(g=>{const next={...g};groups.push(next);addControls(next);onDirty();},"Ajouter un groupe Ethernet",choices.filter(([t])=>ethTypes.includes(t))));
 }
 s.append(advanced);
 const read=()=>{
  const output=[];
  for(const {g,count,prefix,start,digits} of controls){
   if(count.value===""||!count.checkValidity())throw Error("Saisir une quantité entière positive ou nulle.");
   if(Number(count.value)===0)continue;
   if(start.value===""||digits.value===""||!start.checkValidity()||!digits.checkValidity())throw Error("Numérotation invalide.");
   output.push({...g,count:Number(count.value),prefix:prefix.value,start:Number(start.value),digits:Number(digits.value)});
  }
  return {groups:output,...(switchFamily?{poe:poe.checked}:{})};
 };
 if(!defer&&can("hardware")){
  const error=el("p");error.setAttribute("role","status");
  s.append(compactActions(btn("Enregistrer le matériel",()=>{try{perform("hardware",read());}catch(e){error.textContent=e.message;}})),error);
 }
 s.append(el("p","Ces choix s’appliquent aux futurs équipements. Les ports des actifs déjà créés restent inchangés."));
 root.append(s);return {read};
}
export function renderAssetExtensions({root,asset,add,remove,canAdd=true,canRemove=true}){
 if(!networkFamily(asset)||asset.boxConfig)return;
 if(asset.wifiConfig&&!asset.ports.some(p=>p.origin==="extension"))return;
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
 if(canAdd&&!asset.wifiConfig)s.append(groupEditor(add,"Ajouter une extension",modelPortChoices(asset).filter(([t])=>!asset.routerConfig||!ethTypes.includes(t))));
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
 let draft=null,selected=null,assetDraft=null,dirty=false,disposed=false,nameText="",legacy=false,fieldOpen=false;
 root.classList.add("parc-ui","netlib");const title=el("h2",mode==="profiles"?"Bibliothèque de profils":"Bibliothèque d’actifs"),body=el("div"),notice=el("p");notice.setAttribute("role","status");
 root.replaceChildren(title,notice,body);
 const allowed=()=>canEdit();
 function act(fn){try{if(!allowed())throw Error("Action non autorisée.");fn();notice.textContent="";notice.dataset.error="false";draw();}catch(e){notice.textContent=e.message;notice.dataset.error="true";}}
 function chooseProfile(e){legacy=modelNeedsConformity(e.profile);draft=canonicalModelProfile(e.profile);nameText=draft.name;selected=e.builtin?null:e.id;dirty=false;fieldOpen=false;draw();}
 function selectAsset(e){assetDraft=structuredClone(e);selected=e.id;dirty=false;draw();}
 function drawProfiles(){
  const all=library.listProfiles(),list=block("Profils disponibles");list.classList.add("netlib-list");
  for(const e of all){
   const d=el("div");d.className="netlib-list-row";d.dataset.profileId=e.id;
   const name=el("div");name.className="netlib-list-name";name.append(el("strong",e.profile.name));
   const family=familyNames[networkFamily(e.profile)];
   if(e.profile.name!==family)name.append(el("small",family));
   if(modelNeedsConformity(e.profile))name.append(el("small","Ancien modèle à mettre en conformité"));
   d.append(name);
   const actions=compactActions(btn(networkFamily(e.profile)==="box"?"Consulter":e.builtin?"Personnaliser":"Modifier",()=>{if(canLeave())chooseProfile(e);}));
   if(!e.builtin&&allowed()){
    actions.append(btn("Dupliquer",()=>act(()=>{if(!canLeave())return;draft=canonicalModelProfile(e.profile);draft.name=e.profile.name+" (copie)";nameText=draft.name;selected=null;dirty=true;legacy=modelNeedsConformity(e.profile);})),
     btn("Retirer",()=>act(()=>{if(!canLeave()||!confirm("Retirer ce modèle ? Les parcs existants ne sont pas modifiés."))return;library.remove("profiles",e.id);draft=null;selected=null;dirty=false;})));
   }
   d.append(actions);list.append(d);
  }
  body.append(list);
  if(!draft)return;
  const family=networkFamily(draft),s=block(familyNames[family]);s.classList.add("netlib-editor");s.dataset.family=family;
  if(family==="box"){renderProfileHardware({root:s,profile:draft});s.append(el("p","Le fabricant et le modèle commercial se renseignent dans la bibliothèque d’actifs."),compactActions(btn("Fermer",()=>{draft=null;selected=null;dirty=false;draw();})));body.append(s);return;}
  if(legacy)s.append(el("p","Ce modèle ancien sera mis en conformité à l’enregistrement. Les modèles d’actifs et les parcs déjà créés restent inchangés."));
  const {profile}=draftRegistry(draft),name=input(nameText);
  const nameRow=el("div");nameRow.className="netlib-name";nameRow.append(label("Nom du profil",name));s.append(nameRow);
  name.oninput=()=>{nameText=name.value;dirty=true;};
  const hardware=renderProfileHardware({root:s,profile,defer:true,can:allowed,onDirty:()=>{dirty=true;}});
  function sync(){
   const data=hardware.read();
   if(data)draft=editModelHardware(draft,data);
   draft=editNetworkProfile(draft,"rename",{name:nameText});
  }
  const perform=(operation,params)=>act(()=>{sync();draft=editNetworkProfile(draft,operation,params);dirty=true;});
  const fields=el("details");fields.className="netlib-advanced";fields.open=fieldOpen||draft.fields.length>0;
  fields.append(el("summary","Caractéristiques descriptives"));
  fields.ontoggle=()=>{if(fields.isConnected)fieldOpen=fields.open;};
  for(const [i,f] of [...draft.fields,null].entries()){
   const d=row(),title=input(f?.label??""),type=select([["text","Texte"],["number","Nombre"],["boolean","Oui / Non"],["select","Liste"],["date","Date"]],f?.type??"text"),unit=input(f?.unit??""),options=input(f?.options?.join(", ")??"");
   const optionLabel=label("Valeurs de la liste",options);optionLabel.hidden=type.value!=="select";type.onchange=()=>{optionLabel.hidden=type.value!=="select";};
   d.append(label("Libellé",title),label("Type",type),label("Unité",unit),optionLabel);
   const actions=compactActions(btn(f?"Modifier":"Ajouter le champ",()=>{
    const patch={label:title.value,type:type.value,unit:unit.value,...(type.value==="select"?{options:options.value.split(",").map(x=>x.trim()).filter(Boolean)}:{})};
    perform(f?"field.edit":"field.add",f?{key:f.key,patch}:{field:patch});
   }));
   if(f){const up=btn("Monter",()=>perform("field.move",{key:f.key,position:i-1})),down=btn("Descendre",()=>perform("field.move",{key:f.key,position:i+1}));up.disabled=i===0;down.disabled=i===draft.fields.length-1;actions.append(up,down,btn("Supprimer",()=>perform("field.remove",{key:f.key})));}
   const fieldRow=el("div");fieldRow.className="netlib-field";fieldRow.append(d,actions);fields.append(fieldRow);
  }
  const save=btn("Enregistrer dans la bibliothèque",()=>act(()=>{sync();const e=library.putProfile(canonicalModelProfile(draft),selected);selected=e.id;draft=e.profile;nameText=draft.name;dirty=false;legacy=false;}));save.className="parc-primary";
  s.append(fields,compactActions(save,btn("Annuler",()=>{draft=null;selected=null;dirty=false;draw();})));body.append(s);
 }
 function drawAssets(){
  const all=library.listAssets(),s=block("Modèles d’actifs réutilisables");s.classList.add("netlib-list");
  for(const e of all){
   const d=el("div");d.className="netlib-list-row";const name=el("div");name.className="netlib-list-name";name.append(el("strong",e.info.name),el("small",[e.info.manufacturer,e.info.model,e.profile.name!==e.info.name?e.profile.name:""].filter(Boolean).join(" · ")));const actions=compactActions(btn("Modifier",()=>{if(canLeave())selectAsset(e);}));d.append(name,actions);
   if(allowed())actions.append(btn("Dupliquer",()=>act(()=>{if(!canLeave())return;assetDraft=structuredClone(e);assetDraft.info.name+=" (copie)";selected=null;dirty=true;})),btn("Retirer",()=>act(()=>{if(!confirm("Retirer ce modèle ?"))return;library.remove("assets",e.id);assetDraft=null;selected=null;dirty=false;})));
   s.append(d);
  }
  if(allowed()){
   const ps=library.listProfiles(),choice=select(ps.map(e=>[e.id,e.profile.name]));
   s.append(label("Profil de départ",choice),btn("Créer un modèle d’actif",()=>{if(!canLeave())return;const p=ps.find(e=>e.id===choice.value);if(!p)return;assetDraft={profile:canonicalModelProfile(p.profile),info:{name:p.profile.name},values:{},extensions:[]};selected=null;dirty=true;draw();}));
  }
  body.append(s);if(!assetDraft)return;
  const f=block("Caractéristiques du modèle d’actif"),info=assetDraft.info,p=assetDraft.profile;f.classList.add("netlib-editor");
  f.append(el("p","Profil matériel : "+p.name+" (copie indépendante)."));
  const controls={name:input(info.name),manufacturer:input(info.manufacturer),model:input(info.model),status:select([["En service","En service"],["Hors service","Hors service"],["En stock","En stock"]],info.status??"En service"),reservable:input("","checkbox")};
  controls.reservable.checked=!!info.reservable;
  const labels={name:"Nom du modèle",manufacturer:"Fabricant",model:"Modèle commercial",status:"Statut initial",reservable:"Réservable"};
  const fieldControls=p.fields.map(field=>[field,fieldInput(field,assetDraft.values[field.key])]);
  const sync=()=>{for(const [k,c] of Object.entries(controls))info[k]=c.type==="checkbox"?c.checked:c.value;for(const [field,c] of fieldControls)assetDraft.values[field.key]=readValue(field,c);};
  const details=row();for(const [k,c] of Object.entries(controls)){c.oninput=()=>{sync();dirty=true;};details.append(label(labels[k],c));}
  for(const [field,c] of fieldControls){c.oninput=()=>{sync();dirty=true;};details.append(label(field.label+(field.unit?" ("+field.unit+")":""),c));}f.append(details);
  if(modelNeedsConformity(p)||networkFamily(p)==="wifi"&&assetDraft.extensions.length)f.append(el("p","Modèle ancien : l’enregistrement applique la composition et les fonctions de sa famille. Les parcs existants sont conservés."));
  const material=renderProfileHardware({root:f,profile:["box","wifi"].includes(networkFamily(p))?canonicalModelProfile(p):draftRegistry(canonicalModelProfile(p)).profile,defer:true,can:allowed,onDirty:()=>{dirty=true;}});
  const syncMaterial=()=>{const data=material.read();assetDraft.profile=data?editModelHardware(p,data):canonicalModelProfile(p);if(networkFamily(p)==="wifi"&&assetDraft.extensions.length)throw Error("Ce modèle ancien contient des extensions. Créez un nouveau modèle de borne conforme ; l’ancien reste intact.");};
  if(!["box","wifi"].includes(networkFamily(p))){
   for(const [i,g] of assetDraft.extensions.entries()){
    const d=row();d.append(el("span",g.type+" · "+g.prefix+" · "+g.count),btn("Retirer l’extension",()=>act(()=>{sync();syncMaterial();assetDraft.extensions.splice(i,1);dirty=true;})));f.append(d);
   }
   f.append(groupEditor(g=>act(()=>{sync();syncMaterial();assetDraft.extensions.push(g);dirty=true;}),"Ajouter une extension au modèle",modelPortChoices(p).filter(([t])=>networkFamily(p)!=="router"||!ethTypes.includes(t))));
  }
  const save=btn("Enregistrer le modèle d’actif",()=>act(()=>{sync();syncMaterial();const e=library.putAsset(assetDraft,selected);selected=e.id;assetDraft=e;dirty=false;}));save.className="parc-primary";f.append(compactActions(save,btn("Annuler",()=>{assetDraft=null;selected=null;dirty=false;draw();})));
  body.append(f);
 }
 function draw(){
  if(disposed)return;body.replaceChildren();
  if(mode==="profiles")drawProfiles();else drawAssets();
  if(!allowed())for(const c of body.querySelectorAll("input,select,button"))c.disabled=true;
 }
 function canLeave(){return !dirty||confirm("Abandonner les modifications non enregistrées ?");}
 const transfers=el("details");transfers.className="parc-block netlib-transfers";transfers.append(el("summary","Import / export des bibliothèques"));
 transfers.append(el("p","Les modèles sont indépendants du parc chargé. L’export contient les deux bibliothèques, sans données d’élèves ni état réseau."));
 const file=input("","file");file.accept=".json,application/json";
 transfers.append(btn("Exporter les bibliothèques",()=>{
  const blob=new Blob([JSON.stringify(library.exportState(),null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download="bibliotheque-r2d3.json";a.click();URL.revokeObjectURL(url);
 }),label("Importer les bibliothèques",file));
 file.disabled=!allowed();
 file.onchange=async()=>{try{const f=file.files[0];if(!f||!allowed()||!canLeave()||!confirm("Remplacer les modèles de cette bibliothèque ? Les parcs restent inchangés."))return;const data=JSON.parse(await f.text());if(disposed||!allowed())return;library.restore(data);draft=null;assetDraft=null;selected=null;dirty=false;notice.textContent="Bibliothèques importées.";draw();}catch(e){notice.textContent=e.message;}finally{file.value="";}};
 root.append(transfers);draw();
 return {canLeave,destroy(){disposed=true;root.replaceChildren();root.classList.remove("netlib");}};
}
