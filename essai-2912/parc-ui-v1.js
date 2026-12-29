import {overview} from "../src/annuaire-v2912.js";
import {legacyServer} from "../src/asset-profiles.js";
import {mountAdminWindow} from "../src/r2-admin-window-v1.js";
import {confirmC2} from "../src/c2-modal-v1.js?v=1.0.0";
/* R2 V1: composants indépendants, aucune donnée métier locale. */
import {categories,generalColumns,categoryOf,computerEnvironment,sortRows,filterRows,displayValue,typedValue} from "../src/parc-core-v1.js";
import {assetIcon,glyphs} from "../src/archir-icons-v1.js";
import {warrantyEndDate} from "../src/asset-profiles.js";
import {renderAssetExtensions,mountNetworkAssetCreation} from "../src/network-library-ui-v1.js";
import {networkFamily,printerFamilyId,isHistoricalPrinterProfile} from "../src/network-library-v1.js";

const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
const button=(text,fn)=>{const b=el("button",text);b.type="button";b.onclick=fn;return b;};
const label=(text,c)=>{const l=el("label",text);c.setAttribute("aria-label",text);l.append(c);return l;};
const input=(value,type="text")=>{const c=el("input");c.type=type;c.value=value??"";return c;};
const select=(options,value)=>{const c=el("select");for(const [v,t] of options){const o=el("option",t);o.value=v;c.append(o);}c.value=value??"";return c;};
const block=(title)=>{const s=el("section");s.className="parc-block";s.append(el("h3",title));return s;};
const grid=()=>{const d=el("div");d.className="parc-fields";return d;};
const svgNS="http://www.w3.org/2000/svg";
export function parcIcon(kind){
 const s=document.createElementNS(svgNS,"svg"),p=document.createElementNS(svgNS,"path");
 s.setAttribute("viewBox",kind==="switch"?"0 0 43 24":"0 0 24 24");s.setAttribute("aria-hidden","true");s.classList.add("parc-icon");
 p.setAttribute("d",glyphs[kind]??glyphs.device);p.setAttribute("fill","none");p.setAttribute("stroke","currentColor");p.setAttribute("stroke-width","1.5");s.append(p);return s;
}
const categoryIcons=["computer","switch","printer","camera","computer","panel","group"];
const external=new Set(["Câblage","Architecture","Tickets","Techniciens","Utilisateurs","Lieux","Bibliothèque de profils","Diagnostic"]);
export function mountParcNavigation({root,onSelect,initial="Parc",extraAdministration=[],extraAssistance=[],available=()=>true}){
 root.classList.add("parc-ui","parc-nav");let active=initial;const buttons=new Map(),sections=new Map();
 root.setAttribute("aria-label","Navigation principale");
 function choose(value){active=value;for(const [k,b] of buttons){const selected=k===active;b.setAttribute("aria-pressed",String(selected));if(selected){b.setAttribute("aria-current","page");const section=sections.get(k);if(section)section.open=true;}else b.removeAttribute("aria-current");}}
 function section(title,icon,items,landing=false){
  items=items.filter(([name])=>available(name));
  if(!items.length&&!landing)return;
  const details=el("details"),summary=el("summary",landing?"Catégories":title),list=el("div");
  details.className="parc-nav-section";details.open=true;
  summary.prepend(parcIcon(icon));list.className="parc-nav-items";details.append(summary,list);
  function entry(name,kind,parent){
   const b=button(name,()=>{choose(name);onSelect(name);});b.prepend(parcIcon(kind));buttons.set(name,b);parent.append(b);return b;
  }
  if(landing)entry(title,icon,root).classList.add("parc-nav-home");
  if(items.length)root.append(details);
  for(const [name,kind] of items){entry(name,kind,list);sections.set(name,details);}
 }
 root.replaceChildren();
 section("Parc","group",categories.map((c,i)=>[c,categoryIcons[i]]),available("Parc"));
 section("Assistance","device",[["Tickets","device"],...extraAssistance.map(name=>[name,"group"])]);
 section("Administration","group",[["Utilisateurs","group"],["Lieux","panel"],["Bibliothèque de profils","device"],...extraAdministration.map(name=>[name,"device"])]);
 choose(active);return {select:choose,destroy:()=>root.replaceChildren()};
}
const baseKeys=generalColumns.map(([key])=>key);
// Les colonnes spécialisées ne sont ajoutées que si les profils les déclarent.
export function parcColumns(category,profiles){
 const cols=generalColumns.map(c=>[...c]);if(!category)return cols;
 const last=cols.pop(),seen=new Set(baseKeys);
 for(const p of profiles)for(const f of p.fields??[]){const key="field:"+f.key;if(f.key==="type_ordinateur"||seen.has(key))continue;seen.add(key);cols.push([key,f.label+(f.unit?" ("+f.unit+")":"")]);}
 cols.push(last);return cols;
}
function compatible(p,c){return !c||categoryOf({values:{},networkCapabilities:p.networkCapabilities??[]},p)===c;}
function message(r){return r?.result?.message??r?.message??r?.code??"Action indisponible.";}
export function mountParcTable({root,parc,category=null,observe,onOpen,onCreated=onOpen}){
 root.classList.add("parc-ui");root.replaceChildren();let search="",status="",key="name",direction=1;
 const notice=el("p");notice.setAttribute("role","status");
 const toolbar=el("div");toolbar.className="parc-toolbar";
 const searchInput=input("","search"),statusInput=select([["","Tous les statuts"],...["En service","Hors service","En stock"].map(x=>[x,x])],"");
 const count=el("p");count.setAttribute("aria-live","polite");
 const wrap=el("div");wrap.className="parc-scroll";wrap.tabIndex=0;wrap.setAttribute("role","region");wrap.setAttribute("aria-label","Tableau du parc");
 const table=el("table");table.className="parc-inventory-table";wrap.append(table);
 const creation=el("form");creation.className="parc-fields";creation.hidden=true;
 const profiles=()=>{
  const items=(parc.creationProfiles?.()??parc.profiles()).filter(p=>!legacyServer(p)&&compatible(p,category));
  if(!parc.unifiedPrinterChoice||!items.some(isHistoricalPrinterProfile))return items;
  return [...items.filter(p=>!isHistoricalPrinterProfile(p)),{id:printerFamilyId,name:"Imprimante",fields:[],networkCapabilities:[]}];
 };
 const profile=input("","hidden"),tiles=el("div"),name=input("");tiles.className="r2-profile-tiles";tiles.setAttribute("role","group");tiles.setAttribute("aria-label","Choisir un profil");name.required=true;name.addEventListener("input",()=>{creationDirty=true;});
 const direct=el("div");let directHandle=null,creationDirty=false;
 const submit=el("button","Créer");submit.type="submit";
 const computerType=el("select"),typeLabel=label("Type d’ordinateur",computerType);typeLabel.hidden=true;computerType.disabled=true;
 const ordinary=el("div");ordinary.className="parc-fields";const printerColor=select([["mono","Monochrome"],["color","Couleur"]],"mono"),printerScanner=select([["false","Non"],["true","Oui"]],"false");
 printerColor.name="printer-color";printerScanner.name="printer-scanner";
 const colorLabel=label("Mode d’impression",printerColor),scannerLabel=label("Scanner intégré",printerScanner);
 colorLabel.hidden=scannerLabel.hidden=true;printerColor.disabled=printerScanner.disabled=true;
 ordinary.append(label("Nom",name),typeLabel,colorLabel,scannerLabel,submit,button("Annuler",closeCreation));
 ordinary.hidden=true;creation.classList.add("r2-create-picker");creation.append(tiles,profile,ordinary);const cancelPicker=button("Annuler le choix",closeCreation);creation.append(cancelPicker);
 function closeCreation(){creation.hidden=true;directHandle?.destroy();direct.replaceChildren();directHandle=null;creationDirty=false;creation.reset();profile.value="";ordinary.hidden=true;}
 function selectCreation(){
  directHandle?.destroy();directHandle=null;creationDirty=false;
  const definition=parc.creationDefinition?.(profile.value);ordinary.hidden=!!definition;name.required=!definition;
  const printer=profile.value===printerFamilyId;colorLabel.hidden=scannerLabel.hidden=!printer;printerColor.disabled=printerScanner.disabled=!printer;
  const types=profiles().find(p=>p.id===profile.value)?.fields?.find(f=>f.key==="type_ordinateur")?.options??[];
  computerType.replaceChildren(...types.map(v=>new Option(v,v)));typeLabel.hidden=!!definition||!types.length;computerType.disabled=typeLabel.hidden;
  if(types.includes("PC fixe"))computerType.value="PC fixe";
  if(definition){directHandle=mountNetworkAssetCreation({root:direct,parc,profileId:profile.value,onDirty:()=>{creationDirty=true;},onCancel:closeCreation,onCreated:id=>{closeCreation();draw();onCreated?.(id);}});directHandle.focus();}
  else name.focus();
 }
 async function pickProfile(id){if(profile.value===id)return;if(creationDirty&&!await confirmC2("Abandonner la saisie de cet équipement ?",root.ownerDocument,"Abandonner"))return;profile.value=id;for(const b of tiles.children)b.setAttribute("aria-pressed",String(b.dataset.profileId===id));selectCreation();cancelPicker.hidden=true;}
 function renderTiles(){cancelPicker.hidden=false;tiles.replaceChildren();for(const p of profiles()){const def=parc.creationDefinition?.(p.id)??p,b=button("",()=>pickProfile(p.id));b.dataset.profileId=p.id;b.setAttribute("aria-pressed","false");const family=networkFamily(def);const title=el("strong",p.label?.replace(/ · Bibliothèque$/,"")??p.name);const txt=el("span");txt.append(title);const groups=def.portGroups??[];const count=t=>groups.filter(g=>g.type===t).reduce((n,g)=>n+g.count,0);const desc=family==="box"?"1 WAN · 4 LAN · Wi-Fi": [count("ethernet-rj45")?count("ethernet-rj45")+" RJ45":"",count("ethernet-fibre")?count("ethernet-fibre")+" LC":"",count("wifi")?"Wi-Fi":"",def.poe?"PoE":""].filter(Boolean).join(" · ");if(desc)txt.append(el("small",desc));b.append(parcIcon(assetIcon(def,def)),txt);tiles.append(b);}}
 if(parc.can("asset.create","registry")){const add=button("＋ Nouvel équipement",()=>{if(!creation.hidden)return;renderTiles();creation.hidden=false;tiles.querySelector("button")?.focus();});add.className="parc-primary btn";toolbar.append(add);}
 creation.onsubmit=e=>{e.preventDefault();if(directHandle)return;const p=profiles().find(p=>p.id===profile.value);if(!p||!name.value.trim())return;
 // Le profil Ordinateur est commun aux smartphones: la commande native de champ est explicite.
 const r=p.id===printerFamilyId?parc.createPrinterVariant({name:name.value.trim(),color:printerColor.value,scanner:printerScanner.value==="true"}):parc.create(p.id,name.value.trim());notice.textContent=message(r);if(r.status!=="applied")return;
 const id=r.result?.asset?.id;
 if(id&&!computerType.disabled&&computerType.value){
 const typed=parc.field(id,"type_ordinateur",computerType.value);if(typed.status!=="applied")notice.textContent="Actif créé, type non enregistré : "+message(typed);
 }
 closeCreation();draw();if(id)onCreated?.(id);
 };
 const searchLabel=label("Rechercher un équipement",searchInput);searchLabel.className="r2-search-label";searchInput.placeholder="Nom, modèle, IPv4, MAC, n° de série…";const searchBox=el("span");searchBox.className="r2-search-box";const svg=document.createElementNS(svgNS,"svg");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("fill","none");svg.setAttribute("stroke","currentColor");svg.setAttribute("stroke-width","2");svg.setAttribute("aria-hidden","true");const circle=document.createElementNS(svgNS,"circle");circle.setAttribute("cx","10.5");circle.setAttribute("cy","10.5");circle.setAttribute("r","6.5");const line=document.createElementNS(svgNS,"path");line.setAttribute("d","M16 16l5 5");svg.append(circle,line);searchBox.append(svg,searchInput);searchLabel.append(searchBox);toolbar.append(searchLabel);const filters=el("div");filters.className="r2-table-filters";const terms=new Map();
 const toggle=button("Filtres par colonne",()=>{fields.hidden=!fields.hidden;syncToggle();});
 let selectedCategory=null;
 const reset=button("Effacer les filtres",()=>{
  selectedCategory=null;
  search=searchInput.value=status=statusInput.value="";
  terms.clear();
  for(const field of fields.querySelectorAll("input"))field.value="";
  syncToggle();draw();
 });
 filters.append(label("Statut",statusInput),toggle,reset);
 const head=el("thead"),titles=el("tr"),fields=el("tr"),body=el("tbody");
 fields.className="r2-column-filters";fields.hidden=true;
 head.append(titles,fields);table.append(head,body);
 function syncToggle(){
  toggle.setAttribute("aria-expanded",String(!fields.hidden));
  toggle.textContent=fields.hidden?"Filtres par colonne"+(terms.size?" ("+terms.size+")":""):"Masquer les filtres";
 }
 syncToggle();
 const fold=value=>String(value??"").trim().toLocaleLowerCase("fr");
 let schema="";
 function syncHead(cols){
  const next=JSON.stringify(cols);
  if(schema!==next){
   schema=next;titles.replaceChildren();fields.replaceChildren();
   const keys=new Set(cols.map(([k])=>k));
   for(const k of terms.keys())if(!keys.has(k))terms.delete(k);
   for(const [k,t] of cols){
    const th=el("th"),cell=el("th");th.scope="col";
    th.append(button(t,()=>{direction=key===k?-direction:1;key=k;draw();}));
    titles.append(th);
    // Le sélecteur Statut est déjà accessible dans la barre au-dessus du tableau.
    if(k!=="status"){
     const field=input(terms.get(k)??"","search");
     field.size=5;field.placeholder="Filtrer";field.setAttribute("aria-label","Filtrer "+t);
     field.oninput=()=>{
      const value=fold(field.value);
      if(value)terms.set(k,value);else terms.delete(k);
      syncToggle();draw();
     };
     field.onchange=report;
     cell.append(field);
    }
    fields.append(cell);
   }
   syncToggle();
  }
  cols.forEach(([k,t],i)=>{
   const th=titles.cells[i];
   th.setAttribute("aria-sort",k===key?(direction===1?"ascending":"descending"):"none");
   th.firstChild.textContent=t+(k===key?(direction===1?" ↑":" ↓"):"");
  });
 }
 count.className="r2-list-total";
 root.append(toolbar,creation,direct,notice,filters,wrap,count);
 const types=[null,...categories.slice(0,5)];
 const summary=category?null:overview(toolbar,"Catégories du parc",
  types.map((name,i)=>[name||"Tous",i?parcIcon(categoryIcons[i-1]):"▦",i]),
  i=>{selectedCategory=types[i];draw();report()});
 let matches=[];
 function report(){
  if(!root.isConnected||(!search.trim()&&!terms.size&&!status&&!selectedCategory))return;
  observe?.("ui.asset.search",{members:[...(search.trim()||terms.size||selectedCategory?["search"]:[]),...(status?["status"]:[])],count:matches.length,rows:matches.slice(0,100)});
 }
 searchInput.onchange=report;
 function draw(){
 const all=parc.rows(category);
 summary?.(types.map(c=>c?all.filter(r=>r.category===c).length:all.length),types.indexOf(selectedCategory));
 const source=selectedCategory?all.filter(r=>r.category===selectedCategory):all,details=new Map(source.map(r=>[r.id,parc.detail(r.id)]));
 const ps=category?parc.profiles().filter(p=>compatible(p,category)):[],cols=parcColumns(category,ps);
 if(!cols.some(c=>c[0]===key)){key="name";direction=1;}
 const projected=source.map(r=>{const d=details.get(r.id),out={...r};for(const f of d?.profile?.fields??[])out["field:"+f.key]=d.asset.values?.[f.key];out.networkTerms=[...(d?.interfaces??[]),...(d?.asset?.ports??[])].flatMap(p=>[p.ipv4?.address,p.macAddress,p.macAddress?.replace(/[:-]/g,"")]).filter(Boolean).join(" ");
 return out;});
 const term=/^(?:[a-f0-9]{2}[:-]){2,5}[a-f0-9]{2}$/i.test(search.trim())?search.trim().replace(/[:-]/g,""):search;
 syncHead(cols);
 const active=[...terms];
 const rows=sortRows(filterRows(projected,term).filter(r=>
  (!status||r.status===status)&&active.every(([k,q])=>fold(displayValue(r[k])).includes(q))
 ),key,direction);
 matches=rows.map(r=>r.id);count.textContent=rows.length+" / "+source.length+" équipements";
 body.replaceChildren();
 for(const r of rows){const row=el("tr");for(const [k] of cols){const td=el("td");td.dataset.column=k;if(k==="name"){const d=details.get(r.id),b=el("a",r.name);b.href="#equipement";b.className="parc-asset-link";b.onclick=e=>{e.preventDefault();onOpen?.(r.id);};if(d)b.prepend(parcIcon(assetIcon(d.asset,d.profile)));td.append(b);}else if(k==="status"){const pill=el("span",displayValue(r[k]));pill.className="parc-status";pill.dataset.status=r[k];td.append(pill);}else td.textContent=displayValue(r[k]);row.append(td);}body.append(row);}
 if(!rows.length){const row=el("tr"),td=el("td","Aucun équipement");td.colSpan=cols.length;row.append(td);body.append(row);}
 }
 searchInput.oninput=()=>{search=searchInput.value;draw();};statusInput.onchange=()=>{status=statusInput.value;draw();report();};draw();
 const unsubscribe=parc.subscribe(draw);return {canLeave:()=>!creationDirty||confirmC2("Abandonner la saisie de cet équipement ?",root.ownerDocument,"Abandonner"),refresh:draw,destroy(){directHandle?.destroy();unsubscribe?.();root.replaceChildren();}};
}
function placePath(places,p){const names=[],seen=new Set();while(p&&!seen.has(p.id)){seen.add(p.id);names.unshift(p.name);p=places.find(x=>x.id===p.parentId);}return names.join(" / ");}
const portTypes={"ethernet-rj45":"Ethernet RJ45","ethernet-fibre":"Ethernet fibre (LC)",wifi:"Wi-Fi",bluetooth:"Bluetooth",cellular:"Réseau mobile","usb-a":"USB-A","usb-b":"USB-B","usb-c":"USB-C",hdmi:"HDMI",displayport:"DisplayPort","mini-displayport":"Mini DisplayPort",vga:"VGA",dvi:"DVI",db9:"DB9 (série)",audio:"Audio","rj45":"RJ45"};
const personName=u=>[u.firstName,u.lastName].filter(Boolean).join(" ")||u.name||"Utilisateur";
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// Les identifiants sélectionnés restent locaux jusqu'à l'enregistrement de la fiche.
function mountAssignments({assignment,users,d,allowed,register,changed}){
 const names=new Map((users?.services?.()??[]).map(s=>[s.id,s.name]));
 const services=u=>(u.serviceIds??[]).map(id=>names.get(id)).filter(Boolean).join(", ");
 const eligible=u=>u.active||!users.locked;
 const normalize=s=>s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().trim();
 const directory=new Map(d.users.map(u=>[u.id,u]));
 const selected=new Set(directory.keys());
 const list=el("div");list.className="v12-assigned";assignment.append(list);
 const add=button("Ajouter un utilisateur",openPicker);
 add.className="v12-add";add.setAttribute("aria-haspopup","dialog");
 if(allowed){
  register(()=>[...selected].sort());
  assignment.append(add);
 }
 function portrait(u){
  const node=el("span");node.className="v12-avatar";node.setAttribute("aria-hidden","true");
  if(u.photo){const img=el("img");img.src=u.photo;img.alt="";img.loading="lazy";node.append(img);}
  else node.textContent=((u.firstName?.[0]||"")+(u.lastName?.[0]||"")).toUpperCase()||"?";
  return node;
 }
 function render(){
  list.replaceChildren();
  if(!selected.size)list.append(el("p","Aucun utilisateur associé"));
  for(const id of selected){
   const u=directory.get(id),row=el("div"),name=personName(u);
   row.className="v12-person";
   const text=el("div");
   text.append(users?.open?button(name,()=>users.open(id)):el("strong",name));
   if(services(u))text.append(el("small",services(u)));
   row.append(portrait(u),text);
   if(allowed&&eligible(u)){
    const remove=button("Dissocier",()=>{selected.delete(id);render();changed();add.focus();});
    remove.setAttribute("aria-label","Dissocier "+name);row.append(remove);
   }
   list.append(row);
  }
 }
 function openPicker(){
  const dialog=el("dialog"),query=input("","search"),results=el("div"),footer=el("div");
  const pending=new Set(),count=el("span"),title=el("h3","Ajouter un utilisateur");
  dialog.className="v12-picker";dialog.setAttribute("aria-label",title.textContent);
  query.placeholder="Nom, prénom, service ou courriel";query.setAttribute("aria-label",query.placeholder);
  const candidates=users.list().filter(u=>!selected.has(u.id)&&eligible(u))
   .sort((a,b)=>a.lastName.localeCompare(b.lastName,"fr")||a.firstName.localeCompare(b.firstName,"fr"));
  const indexed=candidates.map(u=>{
   directory.set(u.id,u);
   return [u,normalize([personName(u),u.email,services(u)].join(" "))];
  });
  const apply=button("Ajouter",()=>{
   for(const id of pending)selected.add(id);
   dialog.close();render();changed();add.focus();
  });
  apply.className="parc-primary";
  function update(){
   apply.disabled=!pending.size;
   count.textContent=pending.size>1?pending.size+" personnes sélectionnées":pending.size===1?"1 personne sélectionnée":"Aucune sélection";
  }
  function search(){
   const terms=normalize(query.value).split(/\s+/);
   results.replaceChildren();results.scrollTop=0;
   for(const [u,key] of indexed){
    if(!terms.every(t=>key.includes(t)))continue;
    const line=el("label"),check=input("","checkbox"),text=el("span");
    check.checked=pending.has(u.id);
    check.onchange=()=>{if(check.checked)pending.add(u.id);else pending.delete(u.id);update();};
    text.append(el("strong",personName(u)),el("small",u.email||u.id));
    line.append(check,portrait(u),text,el("span",services(u)||"Sans service"));results.append(line);
   }
   if(!results.childElementCount)results.append(el("p","Aucun autre utilisateur trouvé."));
  }
  results.className="v12-results";footer.className="v12-picker-actions";
  count.setAttribute("role","status");footer.append(count,button("Annuler",()=>dialog.close()),apply);
  query.oninput=search;dialog.append(title,query,results,footer);
  dialog.onclose=()=>dialog.remove();assignment.append(dialog);search();update();dialog.showModal();query.focus();
 }
 render();
}

export function mountParcDetail({root,parc,id,administration,users,technical,onClose,onOpenPort}){
 root.classList.add("parc-ui");root.replaceChildren();
 const header=el("div"),heading=el("h2"),notice=el("div"),form=el("div"),adminRoot=el("div"),actions=el("div");
 notice.setAttribute("role","status");notice.setAttribute("aria-live","polite");notice.className="parc-feedback";
 form.className="parc-detail";actions.className="parc-actions";adminRoot.hidden=true;
 let selectedPort,editing=false;
 let open=false,adminHandle,adminWindow,adminKey,technicalHandle,technicalKey,disposed=false,saving=false,groups=[],techTable,techSummary,adminButton,technicalTarget,portInfo;
 const back=onClose?button("Retour au parc",async()=>{if(await canLeave())onClose();}):null;
 if(back)back.className="parc-back";
 const save=button("Enregistrer",saveAll),cancel=button("Annuler",()=>{notice.replaceChildren();editing=false;build();root.ownerDocument.defaultView.scrollTo(0,0);});
 save.className="parc-primary btn";const remove=button("Supprimer",removeAsset);remove.className="parc-danger";
 actions.append(save,cancel);if(parc.can("asset.remove",id))actions.append(remove);
 header.className="r2-detail-header";if(back)header.append(back);header.append(heading);root.append(header,notice,adminRoot,form,actions);
 function changed(g){return !same(g.read(),g.baseline);}
 function dirty(){return groups.some(changed);}
 function syncActions(){const pending=dirty();save.disabled=saving||!pending;cancel.disabled=saving;remove.disabled=saving;}
 async function canLeave(){if(adminHandle?.canLeave&&!await adminHandle.canLeave())return false;return !dirty()||confirmC2("Abandonner les modifications non enregistrées ?",root.ownerDocument,"Abandonner");}
 function setAdmin(next){open=next;adminButton?.setAttribute("aria-expanded",String(open));if(open){if(!adminWindow){adminKey=administration.key?.(parc.detail(id));adminRoot.hidden=false;adminWindow=mountAdminWindow({root:adminRoot,title:"Administration · "+parc.detail(id).asset.name,opener:adminButton,onClose:()=>setAdmin(false)});adminHandle=administration.mount({root:adminWindow.content,id,detail:parc.detail(id)})??{};}adminWindow.show();}else adminWindow?.hide();}
 function openPort(p){const d=parc.detail(id);if(!d)return;const a=d.asset,eth=["ethernet-rj45","ethernet-fibre"].includes(p.type);if(p.connector!=null&&p.type!=="wifi"&&onOpenPort){onOpenPort(p.id);return;}
  if(administration?.available?.(d)&&["wifi","cellular"].includes(p.type)&&(a.boxConfig||a.wifiConfig||computerEnvironment(a,d.profile))){setAdmin(true);if(adminHandle?.selectPort?.(p.id))return;setAdmin(false);}
  if(networkFamily(a)!=="switch-simple"&&technicalHandle?.selectPort?.(p.id))return;
  if(portInfo){portInfo.replaceChildren(el("h3",p.name),el("p",portTypes[p.type]??p.type),el("p","Adresse MAC : "+(p.macAddress??"Sans objet")),el("p",p.connectedCableIds?.length?"Raccordé":"Libre"));portInfo.hidden=false;}
 }
 function setNotice(lines,error=false){notice.replaceChildren(...lines.map(t=>el("p",t)));notice.dataset.error=String(error);}
 function group(title,controls,read,run){
  const g={title,controls,read,run,baseline:read()};groups.push(g);
  for(const c of controls){c.addEventListener("input",syncActions);c.addEventListener("change",syncActions);}
  return g;
 }
 function addField(g,title,c,permission,wide=false){
  c.disabled=typeof permission==="boolean"?!permission:!parc.can(permission,id);const l=label(title,c);
  if(wide)l.classList.add("parc-field-wide");
  if(c.type==="number"||c.type==="date")l.classList.add("parc-field-short");
  if(c.type==="checkbox")l.classList.add("parc-field-check");
  g.append(l);return c;
 }
 // Lecture du détail déjà chargé, sans nouvelle interrogation réseau.
 function portIpv4(asset,port,iface){
  let ip=iface?.ipv4;
  if(asset.boxConfig){
   const box=asset.boxConfig;
   if(box.mode==="bridge")return "Sans objet";
   if(port.id===box.ports.wanPortId)ip=box.wan.mode==="static"?box.wan:ip??box.wanDhcpLease;
   else if(box.ports.lanPortIds.includes(port.id))ip=box.lan;
   else return "Sans objet";
  }else if(asset.routerConfig){
   const cfg=asset.routerConfig.interfaces[port.id];
   if(!cfg)return "Sans objet";
   if(cfg.mode==="static")ip=cfg;
  }else if(!iface||networkFamily(asset)==="switch-simple"||asset.managementConfig){
   return "Sans objet";
  }
  if(!ip?.address)return "Non attribuée";
  return ip.address+(Number.isInteger(ip.prefix)?"/"+ip.prefix:"");
 }
 function refreshTech(d){
  if(!techTable)return;
  const covered=new Set(),cards=new Map();
  const panel=techTable.closest(".parc-block").querySelector(":scope > .r294-network");
  if(panel?.classList.contains("r294-network")){
   panel.replaceChildren();
   for(const port of d.asset.ports??[]){
    const nic=d.interfaces?.find(x=>(x.id??x.portId)===port.id);
    if(!nic||!["ethernet-rj45","ethernet-fibre","wifi","rj45"].includes(port.type)||d.asset.routerConfig||d.asset.boxConfig||d.asset.managementConfig)continue;
    const ip=nic.ipv4??{},prefix=ip.prefix;
    const mask=Number.isInteger(prefix)&&prefix>=0&&prefix<=32?[0,8,16,24].map(offset=>256-2**(8-Math.max(0,Math.min(8,prefix-offset)))).join("."):"";
    const card=el("section"),list=el("dl");
    card.append(el("strong",(port.name??port.label??port.id)+" · "+(port.type==="wifi"?"Wi-Fi":"Ethernet")),list);
    const pairs=[["IPv4",ip.address||"Non attribuée"],["Masque",ip.address&&mask],["Passerelle",ip.gateway],["DNS",ip.dns?.join(", ")],["DHCP",ip.mode==="dhcp"?"Oui":ip.mode==="static"?"Non":"—"],["MAC",nic.macAddress??port.macAddress]];
    for(const [k,v] of pairs)list.append(el("dt",k),el("dd",v||"—"));
    cards.set(port.id,card);panel.append(card);
    covered.add(port.id);
   }
  }
  const a=d.asset,body=el("tbody"),interfaces=d.interfaces??[],ports=(a.ports??[]).filter(p=>!a.boxConfig?.internalPortIds?.includes(p.id));
  // Un port sans fiche peut encore porter une adresse, notamment sur un équipement mixte.
  const data=ports.map(p=>{
   const iface=interfaces.find(x=>(x.id??x.portId)===p.id);
   return {port:p,mac:iface?.macAddress??p.macAddress,ipv4:portIpv4(a,p,iface)};
  });
  const showMac=data.some(x=>!covered.has(x.port.id)&&x.mac);
  const showIp=data.some(x=>!covered.has(x.port.id)&&x.ipv4!=="Sans objet");
  const labels=["Port","Interface"];
  if(showMac)labels.push("Adresse MAC");
  if(showIp)labels.push("IPv4/CIDR");
  labels.push("État","Câble");
  const head=el("thead"),header=el("tr");
  for(const text of labels){const th=el("th",text);th.scope="col";header.append(th);}
  head.append(header);
  if(!cards.has(selectedPort))selectedPort=cards.keys().next().value;
  function showInterface(portId){
   selectedPort=portId;
   for(const [key,card] of cards)card.hidden=key!==portId;
   for(const row of body.rows){
    const active=row.dataset.nic===portId&&portId!=null;
    row.classList.toggle("v12-selected",active);
    row.querySelector(".v12-show")?.setAttribute("aria-pressed",String(active));
   }
  }
  for(const [i,{port:p,mac,ipv4}] of data.entries()){
   const type=portTypes[p.type]??p.type?.replaceAll("-"," ")??"Port";
   const mobile=p.type==="cellular",sim=a.cellularConfig?.[p.id]?.sim;
   const tr=el("tr");
   const cell=el("td"),portName=(p.name??p.label??("Port "+(i+1)))+(a.boxConfig?.internalPortIds?.includes(p.id)?" (interne)":"");const link=button(portName,()=>openPort(p));link.className="r2-port-link";cell.append(link);const state=p.connectedCableIds?.length?"Raccordé":p.type==="wifi"?"Wi-Fi":mobile?"Mobile":"Libre";tr.append(cell,el("td",type+(mobile&&sim?" ("+sim+")":"")));
   if(showMac)tr.append(el("td",mac??(mobile?"Sans objet":"Non renseignée")));
   if(showIp)tr.append(el("td",ipv4));
   const cable=el("td"),stateCell=el("td",state);
   if(p.connectedCableIds?.length)stateCell.className="v12-connected";
   const links=d.cables.filter(c=>c.ends.some(e=>e?.portId===p.id));
   cable.textContent=links.map(c=>c.name||"Câble "+(d.cables.indexOf(c)+1)).join(", ")||(p.type==="wifi"?"Sans objet":"Aucun");
   if(cards.has(p.id)){
    tr.dataset.nic=p.id;
    const show=button("⌄",()=>showInterface(p.id));show.className="v12-show";
    show.setAttribute("aria-label","Détails "+portName);cable.append(show);
    tr.onclick=e=>{if(!e.target.closest("button"))showInterface(p.id);};
   }
   tr.append(stateCell,cable);
   body.append(tr);
  }
  if(!ports.length){const tr=el("tr"),td=el("td","Aucun port");td.colSpan=labels.length;tr.append(td);body.append(tr);}
  techTable.replaceChildren(head,body);showInterface(selectedPort);
  const names=(d.cables??[]).map((c,i)=>c.name||"Câble "+(i+1));
  techSummary.textContent=names.length?"Câbles raccordés : "+names.join(", "):"Aucun câble raccordé";
 }
 function saveAll(){
  if(saving||disposed)return;
  const pending=groups.filter(changed);
  for(const g of pending)for(const c of g.controls)if(!c.disabled&&!c.validity.valid){const section=c.closest("details");if(section)section.open=true;c.reportValidity();return;}
  const applied=[],failed=[];saving=true;syncActions();
  try{
   for(const g of pending){
    try{
     const value=g.read(),r=g.run(value,g.baseline);
     if(r?.status==="applied"){g.baseline=value;applied.push(g.title);}
     else failed.push(g.title+" : "+message(r));
    }catch(e){failed.push(g.title+" : "+e.message);}
   }
  }finally{saving=false;}
  if(failed.length){
   // Les commandes validées ne sont pas rejouées ; les valeurs refusées restent dans les contrôles.
   const d=parc.detail(id);if(d){heading.setAttribute("aria-label",d.asset.name);heading.replaceChildren(parcIcon(assetIcon(d.asset,d.profile)),document.createTextNode(d.asset.name));refreshTech(d);}
   setNotice([...(applied.length?["Enregistré : "+applied.join(", ")+"."]:[]),"Non enregistré : "+failed.join(" ; ")+".","Les brouillons refusés sont conservés. Corrigez-les ou annulez les modifications restantes."],true);
   syncActions();
  }else{
   editing=false;build();root.ownerDocument.defaultView.scrollTo(0,0);setNotice([applied.length?"Modifications enregistrées.":"Aucune modification." ]);
  }
 }
 async function removeAsset(){
  if(saving||disposed||!parc.can("asset.remove",id))return;
  const d=parc.detail(id);if(!d)return;
  if(!await confirmC2("Supprimer définitivement "+d.asset.name+" ?"+(dirty()?" Les modifications non enregistrées seront perdues en cas de réussite.":""),root.ownerDocument,"Supprimer"))return;
  if(disposed||saving||!parc.can("asset.remove",id))return;
  saving=true;let r;try{r=parc.remove(id);}catch(e){setNotice([e.message],true);return;}finally{saving=false;}
  if(r?.status==="applied"){if(onClose)onClose();else build();return;}
  setNotice([message(r)],true);syncActions();
 }
 function build(){
  if(disposed)return;const d=parc.detail(id);groups=[];
  if(!d){heading.removeAttribute("aria-label");heading.textContent="Actif indisponible";form.replaceChildren();actions.hidden=true;adminHandle?.destroy?.();adminWindow?.destroy();technicalHandle?.destroy?.();adminRoot.hidden=true;return;}
  const a=d.asset,p=d.profile;heading.setAttribute("aria-label",a.name);heading.replaceChildren(parcIcon(assetIcon(a,p)),document.createTextNode(a.name));
  const identity=block("Identification"),g=grid(),n=input(a.name);g.classList.add("r2-identification");n.required=true;
  const common=[["name","Nom",n],["manufacturer","Fabricant",input(a.manufacturer)],["model","Modèle",input(a.model)],["serialNumber","N° de série",input(a.serialNumber)],["status","Statut",select(["En service","Hors service","En stock"].map(x=>[x,x]),a.status)]];
  {const reserve=input("","checkbox");reserve.checked=!!a.reservable;common.push(["reservable","Réservable",reserve]);}
  for(const [k,t,c] of common){addField(g,t,c,"asset.update");c.parentElement.dataset.field=k;}
  const place=addField(g,"Lieu",select([["","Sans lieu"],...d.places.map(x=>[x.id,placePath(d.places,x)])],a.placeId),"asset.move",true);
  place.parentElement.classList.add("r2-place-wide");identity.append(g);
  if(parc.can("asset.update",id))group("Identification",common.map(x=>x[2]),()=>Object.fromEntries(common.map(([k,,c])=>[k,c.type==="checkbox"?c.checked:c.value])),(v,old)=>parc.update(id,Object.fromEntries(Object.entries(v).filter(([k,x])=>x!==old[k]))));
  if(!place.disabled)group("Lieu",[place],()=>place.value,v=>parc.move(id,v||null));
  const blocks=[identity];
  if(p?.fields?.length){
   const characteristics=block("Caractéristiques"),cg=grid();
   for(const f of p.fields){
    const v=a.values?.[f.key],c=f.type==="boolean"?select([["","Non renseigné"],["true","Oui"],["false","Non"]],v==null?"":String(v)):f.type==="select"?select([["","Non renseigné"],...(f.options??[]).map(x=>[x,x])],v):input(v,f.type==="date"?"date":f.type==="number"?"number":"text");
    if(f.type==="number")c.step="any";
    addField(cg,f.label+(f.unit?" ("+f.unit+")":""),c,"asset.field",f.type==="text"&&String(v??"").length>22);
    if(!c.disabled)group(f.label,[c],()=>c.value,v=>parc.field(id,f.key,typedValue(f,v)));
   }
   characteristics.append(cg);blocks.push(characteristics);
  }
  const warranty=block("Gestion administrative"),wg=grid(),date=input(a.purchaseDate,"date"),months=input(a.warrantyMonths,"number");months.min="0";months.step="1";
  const type=select([["","Non renseigné"],...d.warrantyTypes.map(t=>[t.id,t.name])],a.warrantyTypeId);
  addField(wg,"Date d'achat",date,"asset.warranty");addField(wg,"Durée (mois)",months,"asset.warranty");addField(wg,"Type de garantie",type,"asset.warranty");
  const end=el("output");const refresh=()=>{end.textContent=warrantyEndDate(date.value,months.value===""?null:Number(months.value))??"Non renseignée";};
  date.addEventListener("input",refresh);months.addEventListener("input",refresh);refresh();wg.append(label("Fin de garantie",end));warranty.append(wg);blocks.push(warranty);
  if(!date.disabled)group("Garantie",[date,months,type],()=>({purchaseDate:date.value||null,warrantyMonths:months.value===""?null:Number(months.value),warrantyTypeId:type.value||null}),v=>parc.warranty(id,v));
  const tech=block("Technique");if(networkFamily(a)?.startsWith("switch-")){const specs=el("dl");specs.className="netlib-specs";specs.append(el("dt","PoE"),el("dd",a.poe?"Oui":"Non"));tech.append(specs);}
  const panel=el("div");panel.className="r294-network";tech.append(panel);const wrap=el("div");wrap.className="parc-scroll";techTable=el("table");techTable.className="parc-ports";
  wrap.append(techTable);tech.prepend(wrap);tech.prepend(tech.querySelector("h3"));techSummary=el("p");techSummary.className="parc-muted";tech.append(techSummary);portInfo=el("section");portInfo.className="r2-port-info";portInfo.hidden=true;tech.append(portInfo);refreshTech(d);
  if(parc.addExtension&&parc.removeExtension){
   const extensionAction=(fn)=>{if(dirty()){setNotice(["Enregistrez ou annulez les modifications de la fiche avant de modifier les extensions."],true);return;}const r=fn();setNotice([message(r)],r.status!=="applied");};
   renderAssetExtensions({root:tech,asset:a,canAdd:parc.can("asset.extension.add",id),canRemove:parc.can("asset.extension.remove",id),add:g=>extensionAction(()=>parc.addExtension(id,g)),remove:extensionId=>extensionAction(()=>parc.removeExtension(id,extensionId))});
  }
  if(parc.saveAssetModel&&networkFamily(a)&&parc.can("asset.library.create","registry"))tech.append(button("Enregistrer comme modèle d’actif",()=>{if(dirty()){setNotice(["Enregistrez ou annulez les modifications avant de créer le modèle."],true);return;}const r=parc.saveAssetModel(id);setNotice([message(r)],r.status!=="applied");}));
  if(technical?.mount){
   const key=technical.key?.(d);
   if(technicalTarget&&technical.key&&technicalKey!==key){technicalHandle?.destroy?.();technicalTarget=null;}
   if(technicalTarget){for(const node of form.querySelectorAll(".v12-tech > h3 > button,.v12-more > details[data-tool]"))technicalTarget.append(node);}
   if(!technicalTarget){technicalKey=key;technicalTarget=el("div");technicalHandle=technical.mount({root:technicalTarget,id,detail:d});}
   tech.append(technicalTarget);
  }
  if(adminWindow&&administration.key&&adminKey!==administration.key(d)){adminHandle?.destroy?.();adminWindow.destroy();adminHandle=adminWindow=null;open=false;adminButton?.setAttribute("aria-expanded","false");adminRoot.hidden=true;}
  if(administration?.available?.(d)){
   if(!adminButton){adminButton=button("Administration",()=>setAdmin(!open));adminButton.className="parc-primary btn";adminButton.setAttribute("aria-expanded",String(open));}
   header.append(adminButton);
  }else if(adminButton){adminButton.remove();}
  // La vue de consultation partage les contrôles d'origine avec le mode édition.
  const layout=el("div"),side=el("aside"),summary=block("Identification"),assignment=block("Affectation");
  layout.className="v12-layout";side.className="v12-side";tech.classList.add("v12-tech");
  function title(node,text,icon){
   const h=node.querySelector("h3");h.replaceChildren(parcIcon(icon),document.createTextNode(text));
  }
  title(tech,"Connexions","panel");title(summary,"Identification","device");title(assignment,"Affectation","group");
  const values=el("dl");summary.append(values);
  for(const [k,v] of [["Type",a.values?.type_ordinateur||p?.name],["Fabricant",a.manufacturer],["Modèle",a.model],["N° de série",a.serialNumber],["Lieu",place.selectedOptions[0]?.textContent],["Réservable",a.reservable?"Oui":"Non"]]){
   values.append(el("dt",k),el("dd",v||"Non renseigné"));
  }
  mountAssignments({assignment,users,d,
   allowed:!!(users?.list&&parc.can("users.associate",id)&&!networkFamily(a)&&!a.boxConfig&&!a.routerConfig&&!a.wifiConfig&&!a.vlanConfig),
   register:read=>group("Utilisateurs",[],read,v=>parc.setUsers(id,v)),
   changed(){actions.hidden=!editing&&!dirty();syncActions();}
  });
  const more=el("div");more.className="v12-more";
  function fold(node,label){
   const section=el("details"),caption=el("summary",label);
   node.querySelector(":scope > h3")?.remove();section.append(caption,node);return section;
  }
  for(const node of blocks.slice(1)){
   const caption=node===warranty?"Achat et garantie":"Caractéristiques";
   more.append(fold(node,caption));
  }
  const tools=technicalTarget;
  if(tools){
   const cable=tools.querySelector(":scope > button");
   if(cable)tech.firstElementChild.append(cable);
   for(const node of tools.querySelectorAll(":scope > details")){
    if(node.firstElementChild.textContent!=="Interfaces réseau"){node.dataset.tool="";more.insertBefore(node,more.lastElementChild);}
    else if(!d.interfaces.length&&!a.ports.some(port=>/ethernet|wifi|cellular|rj45/.test(port.type)))node.hidden=true;
   }
  }
  const extension=tech.querySelector(":scope > .parc-block");
  if(extension)tech.append(fold(extension,"Extensions matérielles"));
  const editBox=el("div");editBox.className="v12-editor";editBox.hidden=true;
  const toggle=button("Modifier",()=>startEdit());
  function startEdit(){
   editing=true;editBox.hidden=false;actions.hidden=false;toggle.hidden=true;
   summary.hidden=true;
   for(const section of more.children)if(section.querySelector(".parc-fields"))section.open=true;
   for(const label of more.querySelectorAll(".v12-value"))label.remove();
   more.classList.remove("v12-reading");
   const control=identity.querySelector("input:enabled,select:enabled");
   (control||more.querySelector("input:enabled,select:enabled"))?.focus();
  }

  for(const label of more.querySelectorAll(".parc-fields > label")){
   const control=label.querySelector("input,select,output");
   if(control)label.append(Object.assign(el("span",control.selectedOptions?.[0]?.textContent||control.value||"Non renseigné"),{className:"v12-value"}));
  }
  more.classList.add("v12-reading");
  editBox.append(identity);side.append(summary,editBox,assignment,more);
  layout.append(tech,side);form.replaceChildren(layout);
  header.querySelector(".v12-edit")?.remove();
  toggle.className="parc-primary btn v12-edit";if(groups.length)header.insertBefore(toggle,adminButton?.parentElement===header?adminButton:null);
  const badge=el("span",a.status);badge.className="parc-status";badge.dataset.status=a.status;
  heading.append(badge,el("small",[a.manufacturer,a.model].filter(Boolean).join(" ")));
  actions.hidden=true;form.hidden=false;syncActions();
  if(editing)startEdit();
 }
 build();root.ownerDocument.defaultView.scrollTo(0,0);const unsubscribe=parc.subscribe(()=>{if(disposed||saving)return;const d=parc.detail(id);if(!d||(!dirty()&&!form.querySelector("dialog[open]")))build();else refreshTech(d);});
 return {canLeave,refresh:()=>{if(!dirty()&&!form.querySelector("dialog[open]"))build();else{const d=parc.detail(id);if(d)refreshTech(d);}},destroy(){disposed=true;unsubscribe?.();adminHandle?.destroy?.();adminWindow?.destroy();technicalHandle?.destroy?.();root.replaceChildren();}};
}
export function mountParcView({root,parc,observe,views={},administration,users,technical,onNavigate,extraAdministration=[],extraAssistance=[],available=()=>true,initial="Parc"}){
 root.classList.add("parc-ui","parc-layout");const nav=el("nav"),main=el("div");main.className="parc-main";root.replaceChildren(nav,main);let handle,current=initial;
 const assistance=[...new Set([...(views.Techniciens?["Techniciens"]:[]),...extraAssistance])];
 const release=()=>{handle?.destroy?.();main.replaceChildren();};
 async function openPort(portId){if(!available("Câblage"))return false;const ok=await choose("Câblage");return ok?handle?.selectPort?.(portId)??false:false;}
 function show(id,confirmed=false){if(!available("Parc")||!parc.detail(id))return false;if(!confirmed){const currentHandle=handle,ok=handle?.canLeave?.();if(ok?.then)return ok.then(yes=>yes&&handle===currentHandle?show(id,true):false);if(ok===false)return false;}if(external.has(current)&&!categories.includes(current)||extraAdministration.includes(current)||assistance.includes(current))current="Parc";navigation.select(current);release();onNavigate?.({section:"Parc",page:current,asset:parc.detail(id)?.asset.name??""});handle=mountParcDetail({root:main,parc,id,administration,users,technical,onOpenPort:openPort,onClose:()=>choose(current,true)});observe?.("ui.asset.open",{},id);return true;}
 function choose(name,confirmed=false){if(name==="Câbles"||name==="Équipements passifs")name="Câblage";if(!available(name))return false;if(!confirmed){const currentHandle=handle,ok=handle?.canLeave?.();if(ok?.then){navigation.select(current);return ok.then(yes=>yes&&handle===currentHandle?choose(name,true):false);}if(ok===false){navigation.select(current);return false;}}current=name;release();navigation.select(name);const section=["Tickets","Techniciens","Diagnostic",...assistance].includes(name)?"Assistance":(["Utilisateurs","Lieux","Bibliothèque de profils",...extraAdministration].includes(name)?"Administration":"Parc");onNavigate?.({section,page:name});
 if(external.has(name)||extraAdministration.includes(name)||assistance.includes(name)){const mount=views[name]??(name==="Câblage"?(views["Câbles"]??views["Équipements passifs"]):null);if(mount)handle=mount({root:main,parc,onOpen:show});else main.append(el("p","Raccordement "+name+" indisponible."));}
 else{const heading=el("h2",name),target=el("div");main.append(heading,target);handle=mountParcTable({root:target,parc,observe,category:name==="Parc"?null:name,onOpen:show});}return true;}
 const navigation=mountParcNavigation({root:nav,onSelect:choose,extraAdministration,extraAssistance:assistance,available,initial});choose(initial);
 return {open:show,select:choose,destroy(){release();navigation.destroy();root.replaceChildren();}};
}
