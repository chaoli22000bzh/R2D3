import {confirmC2} from "./c2-modal-v1.js?v=1.0.0";
/* V27: shared hardware editor, native operation callbacks, no network simulation. */
import {portChoices,networkFamily,familyNames,profileDisplayName,profileDefinition,draftRegistry,editNetworkProfile,modelPortChoices,canonicalModelProfile,modelNeedsConformity,editModelHardware,printerFamilyId,isHistoricalPrinterProfile,printerVariantProfile} from "./network-library-v1.js";
const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
const btn=(text,fn)=>{const n=el("button",text);n.type="button";n.onclick=fn;return n;};
const input=(value="",type="text")=>{const n=el("input");n.type=type;n.value=value??"";return n;};
const select=(options,value)=>{const n=el("select");for(const [v,t] of options)n.add(new Option(t,v));n.value=value??options[0]?.[0]??"";return n;};
const label=(title,n)=>{const l=el("label",title);n.setAttribute("aria-label",title);if(n.type==="checkbox")l.className="parc-field-check netlib-check";l.append(n);return l;};
const row=()=>{const n=el("div");n.className="parc-fields";return n;};
const block=(title)=>{const n=el("section");n.className="parc-block";n.append(el("h3",title));return n;};
export function groupEditor(callback,title="Ajouter le groupe de ports",choices=portChoices){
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
  ["WAN","1 port RJ45 externe"],["LAN","4 ports RJ45 externes (LAN1 à LAN4)"],["Wi-Fi","1 interface radio"]
 ]:[["Ethernet","1 port RJ45"],["Wi-Fi","1 interface radio"]];
 for(const [k,v] of entries)list.append(el("dt",k),el("dd",v));
 s.append(list,el("p","Composition matérielle fixe. Les réglages réseau se font dans l’administration de l’actif."));
 if(family==="wifi"&&profile?.portGroups&&(profile.portGroups.length!==2||profile.portGroups.some(g=>!["ethernet-rj45","wifi"].includes(g.type)||g.count!==1))){
  s.append(el("p","Ancien profil : les ports du parc existant restent inchangés. Créez un modèle conforme dans la bibliothèque."));
 }
}
export function renderProfileHardware({root,profile,perform,can=()=>true,onDirty=()=>{},defer=false,creationRow=null}){
 const s=block("Caractéristiques matérielles");s.classList.add("netlib-section");
 const family=networkFamily(profile);
 if(!family)return {read:()=>null};
 if(["box","wifi"].includes(family)){if(!creationRow){fixedHardware(s,family,profile);root.append(s);}return {read:()=>null};}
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
 if(creationRow){basic.classList.add("r2-create-hardware");creationRow.append(basic);}else s.append(basic);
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
 if(!creationRow)s.append(el("p","Ces choix s’appliquent aux futurs équipements. Les ports des actifs déjà créés restent inchangés."));
 root.append(s);return {read};
}
export function renderAssetExtensions({root,asset,add,remove,canAdd=true,canRemove=true}){
 if(asset.boxConfig)return;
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
 if(canAdd&&!asset.wifiConfig)s.append(groupEditor(add,"Ajouter une extension",(networkFamily(asset)?modelPortChoices(asset):portChoices).filter(([t])=>!asset.routerConfig||!ethTypes.includes(t))));
 if(asset.routerConfig)s.append(el("p","Le nombre de ports Ethernet du routeur est fixe. Le registre contrôle les extensions autorisées."));
 root.append(s);
}
function fieldInput(f,value){
 if(f.type==="boolean")return select([["","Non renseigné"],["true","Oui"],["false","Non"]],value==null?"":String(value));
 if(f.type==="select")return select([["","Non renseigné"],...f.options.map(x=>[x,x])],value??"");
 const c=input(value??"",f.type==="date"?"date":f.type==="number"?"number":"text");if(f.type==="number")c.step="any";return c;
}
function readValue(f,c){return c.value===""?null:f.type==="boolean"?c.value==="true":f.type==="number"?Number(c.value):c.value;}
// Shared direct creation form: the selected profile stays unchanged; the
// native assembly creates an asset with its own identification and hardware.
export function mountNetworkAssetCreation({root,parc,profileId,onCreated,onCancel,onDirty=()=>{},initialName=""}){
 const p=parc.creationDefinition(profileId);
 if(!p)throw Error("Profil réseau introuvable.");
 const entry=parc.creationProfiles().find(x=>x.id===profileId),source=entry?.entry?.profile??entry;
 const form=el("form");form.className="netlib-editor parc-block";form.dataset.family=networkFamily(p);
 form.classList.add("r2-create-form");form.append(el("h3","Nouvel équipement · "+profileDisplayName(p)));
 if(source&&modelNeedsConformity(source))form.append(el("p","La création applique la composition et les fonctions obligatoires de cette famille, sans modifier l’ancien profil."));
 const infoGrid=row(),name=input(initialName),manufacturer=input(),model=input(),serial=input(),status=select([["En service","En service"],["Hors service","Hors service"],["En stock","En stock"]],"En service"),reservable=input("","checkbox");
 name.required=true;
 const places=parc.places(),path=place=>{const names=[],seen=new Set();while(place&&!seen.has(place.id)){seen.add(place.id);names.unshift(place.name);place=places.find(x=>x.id===place.parentId);}return names.join(" / ");};
 const place=select([["","Sans lieu"],...places.map(x=>[x.id,path(x)])],"");
 const controls={name,manufacturer,model,serialNumber:serial,status,reservable};
 infoGrid.classList.add("r2-create-identity");for(const [key,title] of [["name","Nom"],["manufacturer","Fabricant"],["model","Modèle"],["serialNumber","N° de série"],["status","Statut"]])infoGrid.append(label(title,controls[key]));
 const placeField=label("Lieu",place);placeField.classList.add("r2-create-place");
 const second=el("div");second.className="r2-create-second";second.append(label("Réservable",reservable));form.append(infoGrid,placeField,second);
 const material=renderProfileHardware({root:form,profile:["box","wifi"].includes(networkFamily(p))?p:draftRegistry(p).profile,defer:true,onDirty,creationRow:second});
 const values=p.fields.map(f=>[f,fieldInput(f,null)]);
 if(values.length){const fields=row();for(const [f,n] of values)fields.append(label(f.label+(f.unit?" ("+f.unit+")":""),n));form.append(el("h3","Caractéristiques descriptives"),fields);}
 form.addEventListener("input",onDirty);
 const notice=el("p");notice.setAttribute("role","status");notice.className="netlib-create-notice";
 const submit=el("button","Créer");submit.type="submit";submit.className="parc-primary";
 form.append(notice,compactActions(submit,btn("Annuler",()=>onCancel?.())));
 form.onsubmit=e=>{
  e.preventDefault();
  try{
   const info=Object.fromEntries(Object.entries(controls).map(([k,n])=>[k,n.type==="checkbox"?n.checked:n.value]));
   const result=parc.createFromProfile(profileId,{hardware:material.read(),info,values:Object.fromEntries(values.map(([f,n])=>[f.key,readValue(f,n)])),placeId:place.value||null});
   if(result.status!=="applied"){notice.textContent=result.message??result.code;notice.dataset.error="true";return;}
   onCreated?.(result.result.asset.id);
  }catch(error){notice.textContent=error.message;notice.dataset.error="true";}
 };
 root.replaceChildren(form);
 return {focus:()=>name.focus(),destroy:()=>root.replaceChildren()};
}
export function mountNetworkLibrary({root,library,parc,onOpen,mountLocalProfiles,canEdit=()=>true}){
 let draft=null,selected=null,dirty=false,disposed=false,nameText="",legacy=false,fieldOpen=false,creating=null,localHandle,localSelection=null,fieldEdit=null;
 root.classList.add("parc-ui","netlib");const title=el("h2","Bibliothèque de profils"),body=el("div"),notice=el("p");notice.setAttribute("role","status");
 root.replaceChildren(title,notice,body);
 const allowed=()=>canEdit();
 function act(fn){try{if(!allowed())throw Error("Action non autorisée.");fn();notice.textContent="";notice.dataset.error="false";draw();}catch(e){notice.textContent=e.message;notice.dataset.error="true";}}
 function chooseProfile(e){localSelection=null;fieldEdit=null;creating=null;legacy=modelNeedsConformity(e.profile);draft=canonicalModelProfile(e.profile);nameText=profileDisplayName(draft);selected=e.builtin?null:e.id;dirty=false;fieldOpen=false;draw();}
 function drawProfiles(){
  const local=mountLocalProfiles?(parc?.profiles()??[]):[],sameIdentity=(p,q)=>networkFamily(p)&&networkFamily(p)===networkFamily(q)&&profileDisplayName(p)===profileDisplayName(q);
  const candidates=[...library.listProfiles().filter(e=>!local.some(p=>sameIdentity(p,e.profile))),...local.map(profile=>({id:profile.id,profile,local:true}))];
  const box=candidates.find(e=>e.local&&networkFamily(e.profile)==="box")??candidates.find(e=>networkFamily(e.profile)==="box");
  const all=candidates.filter(e=>networkFamily(e.profile)!=="box"||e===box),list=block("Profils disponibles");list.classList.add("netlib-list");
  if(mountLocalProfiles&&allowed()){const add=btn("+ Nouveau profil",async()=>{if(!await canLeave())return;creating=null;draft=null;selected=null;dirty=false;localSelection="new";draw();});add.className="parc-primary";list.append(add);}
  if(localSelection!==null){const target=el("div"),back=btn("Retour aux profils",()=>{localSelection=null;draw();});body.append(back,target);localHandle=mountLocalProfiles(target,localSelection==="new"?"":localSelection);return;}
  const printers=parc?.unifiedPrinterChoice?local.filter(isHistoricalPrinterProfile):[];
  if(printers.length){
   const d=el("div");d.className="netlib-list-row";d.dataset.profileId=printerFamilyId;
   const name=el("div");name.className="netlib-list-name";name.append(el("strong","Imprimante"),el("small","Monochrome / couleur · Scanner intégré ou non"));
   const controls=el("div");controls.className="park-fields";
   const color=select([["mono","Monochrome"],["color","Couleur"]],"mono"),scanner=select([["false","Non"],["true","Oui"]],"false"),feedback=el("small");
   const variant=()=>printerVariantProfile(printers,color.value,scanner.value==="true");
   const edit=btn("Modifier la variante",async()=>{if(!await canLeave())return;const p=variant();if(p){localSelection=p.id;creating=null;draft=null;dirty=false;draw();}});
   const create=btn("Créer un actif",async()=>{if(!await canLeave())return;creating={id:printerFamilyId,printer:true};draft=null;selected=null;dirty=false;draw();});
   const refresh=()=>{edit.disabled=!variant()||!allowed();feedback.textContent=variant()?"Composition historique disponible.":"Composition non raccordée au moteur historique.";};
   color.onchange=scanner.onchange=refresh;refresh();
   controls.append(label("Mode d’impression",color),label("Scanner intégré",scanner),edit,feedback);
   if(parc.can("asset.create","registry"))controls.append(create);
   d.append(name,controls);list.append(d);
  }
  for(const e of all.filter(e=>!printers.some(p=>e.local&&p.id===e.id))){
   const d=el("div");d.className="netlib-list-row";d.dataset.profileId=e.id;
   const name=el("div");name.className="netlib-list-name";name.append(el("strong",profileDisplayName(e.profile)));
   const family=familyNames[networkFamily(e.profile)];
   if(family&&profileDisplayName(e.profile)!==family)name.append(el("small",family));
   if(!e.local&&modelNeedsConformity(e.profile))name.append(el("small","Ancien modèle à mettre en conformité"));
   d.append(name);
   const actions=compactActions(btn(networkFamily(e.profile)==="box"?"Consulter":e.local?"Modifier":e.builtin?"Personnaliser":"Modifier",async()=>{if(!await canLeave())return;if(e.local&&networkFamily(e.profile)!=="box"){localSelection=e.id;creating=null;draft=null;dirty=false;draw();}else chooseProfile(e);}));
   if(!e.local&&!e.builtin&&allowed()){
    actions.append(btn("Dupliquer",async()=>{if(!await canLeave())return;act(()=>{creating=null;draft=canonicalModelProfile(e.profile);draft.name=e.profile.name+" (copie)";nameText=draft.name;selected=null;dirty=true;legacy=modelNeedsConformity(e.profile);});}),
     btn("Retirer",async()=>{if(!await canLeave()||!await confirmC2("Retirer ce modèle ? Les parcs existants ne sont pas modifiés.",root.ownerDocument,"Retirer"))return;act(()=>{library.remove("profiles",e.id);creating=null;draft=null;selected=null;dirty=false;});}));
   }
   if(networkFamily(e.profile)&&parc?.can("asset.create","registry")&&parc.can("asset.library.create","registry")){const create=btn("Créer un actif",async()=>{if(!await canLeave())return;creating=e;draft=null;selected=null;dirty=false;draw();});create.className="parc-primary";actions.prepend(create);}
   d.append(actions);list.append(d);
  }
  body.append(list);
  if(creating){const target=el("div");body.append(target);
   if(creating.printer){
    const form=el("form");form.className="parc-block park-fields";
    const name=input(),color=select([["mono","Monochrome"],["color","Couleur"]],"mono"),scanner=select([["false","Non"],["true","Oui"]],"false"),submit=el("button","Créer"),status=el("p");name.required=true;submit.type="submit";status.setAttribute("role","status");
    form.append(el("h3","Nouvelle imprimante"),label("Nom",name),label("Mode d’impression",color),label("Scanner intégré",scanner),submit,btn("Annuler",()=>{creating=null;dirty=false;draw();}),status);
    form.oninput=()=>{dirty=true;};form.onsubmit=e=>{e.preventDefault();const result=parc.createPrinterVariant({name:name.value,color:color.value,scanner:scanner.value==="true"});if(result.status!=="applied"){status.textContent=result.message??result.code;return;}dirty=false;creating=null;onOpen?.(result.result.asset.id);};target.append(form);name.focus();
   }else mountNetworkAssetCreation({root:target,parc,profileId:creating.local?creating.id:"library:profile:"+creating.id,onDirty:()=>{dirty=true;},onCancel:()=>{creating=null;dirty=false;draw();},onCreated:id=>{dirty=false;creating=null;onOpen?.(id);}});
   return;
  }
  if(!draft)return;
  const family=networkFamily(draft),s=block(familyNames[family]);s.classList.add("netlib-editor");s.dataset.family=family;
  if(family==="box"){renderProfileHardware({root:s,profile:draft});s.append(el("p","Le fabricant et le modèle commercial se renseignent à la création de l’actif."),compactActions(btn("Fermer",()=>{draft=null;selected=null;dirty=false;draw();})));body.append(s);return;}
  if(legacy)s.append(el("p","Ce modèle ancien sera mis en conformité à l’enregistrement. Les actifs déjà créés restent inchangés."));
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
  const fields=el("section");fields.className="netlib-advanced";
  const header=el("div");header.className="r2-inline-actions";header.append(el("h3","Caractéristiques descriptives"),btn("+ Ajouter un champ",()=>{try{sync();fieldEdit="new";draw();}catch(e){notice.textContent=e.message;}}));fields.append(header);
  const table=el("table"),thead=el("thead"),tr=el("tr"),tbody=el("tbody");table.className="r2-compact-table";for(const t of ["Libellé","Type","Unité","Actions"])tr.append(el("th",t));thead.append(tr);table.append(thead,tbody);
  for(const [i,f] of draft.fields.entries()){const row=el("tr"),actions=el("td"),up=btn("↑",()=>perform("field.move",{key:f.key,position:i-1})),down=btn("↓",()=>perform("field.move",{key:f.key,position:i+1}));up.title="Monter";down.title="Descendre";up.disabled=i===0;down.disabled=i===draft.fields.length-1;actions.append(btn("Modifier",()=>{try{sync();fieldEdit=f.key;draw();}catch(e){notice.textContent=e.message;}}),up,down,btn("Supprimer",async()=>{if(await confirmC2("Supprimer ce champ ?",root.ownerDocument,"Supprimer")){fieldEdit=null;perform("field.remove",{key:f.key});}}));row.append(el("td",f.label),el("td",({text:"Texte",number:"Nombre",boolean:"Oui / Non",select:"Liste",date:"Date"})[f.type]??f.type),el("td",f.unit??""),actions);tbody.append(row);}
  if(draft.fields.length)fields.append(table);else fields.append(el("p","Aucun champ descriptif."));
  if(fieldEdit){const f=draft.fields.find(x=>x.key===fieldEdit);
   const d=el("div");d.className="r2-inline-fields";const title=input(f?.label??""),type=select([["text","Texte"],["number","Nombre"],["boolean","Oui / Non"],["select","Liste"],["date","Date"]],f?.type??"text"),unit=input(f?.unit??""),options=input(f?.options?.join(", ")??"");
   const optionLabel=label("Valeurs de la liste",options);optionLabel.hidden=type.value!=="select";type.onchange=()=>{optionLabel.hidden=type.value!=="select";};
   d.append(label("Libellé",title),label("Type",type),label("Unité",unit),optionLabel);
   const actions=compactActions(btn(f?"Modifier":"Ajouter le champ",()=>{
    const patch={label:title.value,type:type.value,unit:unit.value,...(type.value==="select"?{options:options.value.split(",").map(x=>x.trim()).filter(Boolean)}:{})};
    fieldEdit=null;perform(f?"field.edit":"field.add",f?{key:f.key,patch}:{field:patch});
   }),btn("Annuler",()=>{fieldEdit=null;draw();}));
   const fieldRow=el("div");fieldRow.className="netlib-field";fieldRow.append(d,actions);fields.append(fieldRow);
  }
  const save=btn("Enregistrer dans la bibliothèque",()=>act(()=>{sync();const e=library.putProfile(canonicalModelProfile(draft),selected);selected=e.id;draft=e.profile;nameText=draft.name;dirty=false;legacy=false;fieldEdit=null;}));save.className="parc-primary";
  s.append(fields,compactActions(save,btn("Annuler",()=>{draft=null;selected=null;dirty=false;draw();})));body.append(s);
 }
 function draw(){
  if(disposed)return;localHandle?.destroy?.();localHandle=null;body.replaceChildren();
  drawProfiles();
  if(!allowed()&&!creating)for(const c of body.querySelectorAll("input,select,button"))c.disabled=true;
 }
 function canLeave(){return !dirty||confirmC2("Abandonner les modifications non enregistrées ?",root.ownerDocument,"Abandonner");}
 const transfers=el("details");transfers.className="parc-block netlib-transfers";transfers.append(el("summary","Import / export de la bibliothèque"));
 transfers.append(el("p","Les profils sont indépendants du parc chargé. Les anciens modèles commerciaux des V1.0.0 et V1.0.1 restent conservés dans le fichier JSON pour éviter toute perte ; ils ne sont plus une étape de création."));
 const file=input("","file");file.accept=".json,application/json";
 transfers.append(btn("Exporter la bibliothèque",()=>{
  const blob=new Blob([JSON.stringify(library.exportState(),null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download="bibliotheque-r2d3.json";a.click();URL.revokeObjectURL(url);
 }),label("Importer la bibliothèque",file));
 file.disabled=!allowed();
 file.onchange=async()=>{try{const f=file.files[0];if(!f||!allowed()||!await canLeave()||!await confirmC2("Remplacer les modèles de cette bibliothèque ? Les parcs restent inchangés.",root.ownerDocument,"Remplacer"))return;const data=JSON.parse(await f.text());if(disposed||!allowed())return;library.restore(data);draft=null;creating=null;selected=null;dirty=false;notice.textContent="Bibliothèque importée.";draw();}catch(e){notice.textContent=e.message;}finally{file.value="";}};
 root.append(transfers);
 
 draw();
 return {canLeave,destroy(){disposed=true;localHandle?.destroy?.();root.replaceChildren();root.classList.remove("netlib");}};
}
