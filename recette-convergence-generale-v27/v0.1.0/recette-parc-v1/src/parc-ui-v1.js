/* R2 V1: composants indépendants, aucune donnée métier locale. */
import {categories,generalColumns,categoryOf,sortRows,filterRows,displayValue,typedValue} from "./parc-core-v1.js";
import {assetIcon,glyphs} from "./archir-icons-v1.js";
import {warrantyEndDate} from "./asset-profiles.js";

const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
const button=(text,fn)=>{const b=el("button",text);b.type="button";b.onclick=fn;return b;};
const label=(text,c)=>{const l=el("label",text);l.append(c);return l;};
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
const categoryIcons=["computer","phone","switch","printer","camera","panel","device","group"];
const external=new Set(["Équipements passifs","Câbles","Architecture","Tickets","Utilisateurs","Lieux","Bibliothèque de profils"]);
export function mountParcNavigation({root,onSelect,initial="Parc"}){
 root.classList.add("parc-ui","parc-nav");let active=initial;const buttons=new Map();
 function choose(value){active=value;for(const [k,b] of buttons)b.setAttribute("aria-pressed",String(k===active));}
 function add(title,icon){const b=button(title,()=>{choose(title);onSelect(title);});if(icon)b.prepend(parcIcon(icon));buttons.set(title,b);root.append(b);}
 root.replaceChildren();add("Parc","group");categories.forEach((c,i)=>add(c,categoryIcons[i]));
 root.append(el("h3","Assistance"));add("Tickets");root.append(el("h3","Administration"));["Utilisateurs","Lieux","Bibliothèque de profils"].forEach(c=>add(c));choose(active);
 return {select:choose,destroy:()=>root.replaceChildren()};
}
const baseKeys=["name","type","status","manufacturer","model","serialNumber","place","users"];
// Les colonnes spécialisées ne sont ajoutées que si les profils les déclarent.
export function parcColumns(category,profiles){
 const cols=generalColumns.map(c=>[...c]);if(!category)return cols;
 const seen=new Set(baseKeys);
 for(const p of profiles)for(const f of p.fields??[]){const key="field:"+f.key;if(f.key==="type_ordinateur"||seen.has(key))continue;seen.add(key);cols.push([key,f.label+(f.unit?" ("+f.unit+")":"")]);}
 return cols;
}
function compatible(p,c){return !c||categoryOf({values:{},networkCapabilities:p.networkCapabilities??[]},p)===c||c==="Smartphones"&&p.fields?.some(f=>f.key==="type_ordinateur"&&f.options?.includes("Smartphone"));}
function message(r){return r?.result?.message??r?.message??r?.code??"Action indisponible.";}
export function mountParcTable({root,parc,category=null,onOpen,onCreated=onOpen}){
 root.classList.add("parc-ui");root.replaceChildren();let search="",status="",key="name",direction=1;
 const notice=el("p");notice.setAttribute("role","status");
 const toolbar=el("div");toolbar.className="parc-toolbar";
 const searchInput=input("","search"),statusInput=select([["","Tous les statuts"],...["En service","Hors service","En stock"].map(x=>[x,x])],"");
 const count=el("p");count.setAttribute("aria-live","polite");
 const wrap=el("div");wrap.className="parc-scroll";wrap.tabIndex=0;wrap.setAttribute("role","region");wrap.setAttribute("aria-label","Tableau du parc");
 const table=el("table");wrap.append(table);
 const creation=el("form");creation.className="parc-fields";creation.hidden=true;
 const profiles=()=>parc.profiles().filter(p=>compatible(p,category));
 const profile=select([],""),name=input("");name.required=true;
 const submit=el("button","Créer");submit.type="submit";
 creation.append(label("Profil",profile),label("Nom",name),submit,button("Annuler",()=>{creation.hidden=true;creation.reset();}));
 if(parc.can("asset.create","registry"))toolbar.append(button("Ajouter",()=>{profile.replaceChildren(...profiles().map(p=>{const o=el("option",p.name);o.value=p.id;return o;}));creation.hidden=false;name.focus();}));
 creation.onsubmit=e=>{e.preventDefault();const p=profiles().find(p=>p.id===profile.value);if(!p||!name.value.trim())return;
 // Le profil Ordinateur est commun aux smartphones: la commande native de champ est explicite.
 const r=parc.create(p.id,name.value.trim());notice.textContent=message(r);if(r.status!=="applied")return;
 const id=r.result?.asset?.id;
 if(category==="Smartphones"&&id&&p.fields?.some(f=>f.key==="type_ordinateur")){
 const typed=parc.field(id,"type_ordinateur","Smartphone");if(typed.status!=="applied")notice.textContent="Actif créé, type Smartphone non enregistré : "+message(typed);
 }
 creation.hidden=true;creation.reset();draw();if(id)onCreated?.(id);
 };
 toolbar.append(label("Rechercher",searchInput),label("Statut",statusInput));root.append(toolbar,creation,notice,count,wrap);
 function draw(){
 const source=parc.rows(category),details=new Map(source.map(r=>[r.id,parc.detail(r.id)]));
 const ps=category?parc.profiles().filter(p=>compatible(p,category)):[],cols=parcColumns(category,ps);
 if(!cols.some(c=>c[0]===key)){key="name";direction=1;}
 const projected=source.map(r=>{const d=details.get(r.id),out={...r};for(const f of d?.profile?.fields??[])out["field:"+f.key]=d.asset.values?.[f.key];return out;});
 const rows=sortRows(filterRows(projected,search).filter(r=>!status||r.status===status),key,direction);
 count.textContent=rows.length+" / "+source.length+" équipements";
 const head=el("thead"),tr=el("tr"),body=el("tbody");
 for(const [k,t] of cols){const th=el("th");th.scope="col";th.setAttribute("aria-sort",k===key?(direction===1?"ascending":"descending"):"none");th.append(button(t+(k===key?(direction===1?" ↑":" ↓"):""),()=>{direction=key===k?-direction:1;key=k;draw();}));tr.append(th);}head.append(tr);
 for(const r of rows){const row=el("tr");for(const [k] of cols){const td=el("td");if(k==="name"){const d=details.get(r.id),b=button(r.name,()=>onOpen?.(r.id));if(d)b.prepend(parcIcon(assetIcon(d.asset,d.profile)));td.append(b);}else td.textContent=displayValue(r[k]);row.append(td);}body.append(row);}
 if(!rows.length){const row=el("tr"),td=el("td","Aucun équipement");td.colSpan=cols.length;row.append(td);body.append(row);}
 table.replaceChildren(head,body);
 }
 searchInput.oninput=()=>{search=searchInput.value;draw();};statusInput.onchange=()=>{status=statusInput.value;draw();};draw();
 const unsubscribe=parc.subscribe(draw);return {refresh:draw,destroy(){unsubscribe?.();root.replaceChildren();}};
}
function placePath(places,p){const names=[],seen=new Set();while(p&&!seen.has(p.id)){seen.add(p.id);names.unshift(p.name);p=places.find(x=>x.id===p.parentId);}return names.join(" / ");}
export function mountParcDetail({root,parc,id,administration,users,technical,onClose}){
 root.classList.add("parc-ui");root.replaceChildren();
 const heading=el("h2"),notice=el("p"),form=el("div"),adminRoot=el("div");notice.setAttribute("role","status");adminRoot.hidden=true;
 let dirty=false,open=false,adminHandle,technicalHandle,disposed=false,saving=false;
 root.append(heading);if(onClose)root.append(button("Retour au parc",onClose));root.append(notice,form,adminRoot);
 function apply(action,after){saving=true;try{const r=action();notice.textContent=message(r);if(r.status==="applied"){after?.();return true;}return false;}catch(e){notice.textContent=e.message;return false;}finally{saving=false;}}
 function render(force=false){
 if(disposed||saving||dirty&&!force)return;
 const d=parc.detail(id);if(!d){heading.textContent="Actif indisponible";form.replaceChildren();return;}
 const a=d.asset,p=d.profile;heading.replaceChildren(parcIcon(assetIcon(a,p)),document.createTextNode(a.name));
 technicalHandle?.destroy?.();technicalHandle=null;form.replaceChildren();dirty=false;
 function controls(section,entries,permission,save){
 const g=grid(),cs={};for(const [k,t,c] of entries){cs[k]=c;c.disabled=!parc.can(permission,id);c.oninput=()=>{dirty=true;};g.append(label(t,c));}section.append(g);
 if(parc.can(permission,id)){section.append(button("Enregistrer",()=>{if(Object.values(cs).some(c=>!c.reportValidity()))return;if(apply(()=>save(cs),()=>{dirty=false;}))render(true);}),button("Annuler",()=>render(true)));}
 return cs;
 }
 const identity=block("Identification"),n=input(a.name);n.required=true;
 controls(identity,[["name","Nom",n],["status","Statut",select(["En service","Hors service","En stock"].map(x=>[x,x]),a.status)],["manufacturer","Fabricant",input(a.manufacturer)],["model","Modèle",input(a.model)],["serialNumber","N° de série",input(a.serialNumber)]],"asset.update",cs=>parc.update(id,Object.fromEntries(Object.entries(cs).map(([k,c])=>[k,c.value]))));
 controls(identity,[["place","Lieu",select([["","Sans lieu"],...d.places.map(x=>[x.id,placePath(d.places,x)])],a.placeId)]],"asset.move",cs=>parc.move(id,cs.place.value||null));
 const associated=el("p","Utilisateurs : "+(d.users.map(u=>[u.firstName,u.lastName].filter(Boolean).join(" ")||u.name||u.id).join(", ")||"Non renseigné"));identity.append(associated);
 if(users?.list&&parc.can("users.associate",id)){const g=grid(),checks=[];for(const u of users.list()){const c=input("","checkbox");c.checked=d.users.some(x=>x.id===u.id);c.onchange=()=>{dirty=true;};checks.push([u.id,c]);g.append(label([u.firstName,u.lastName].filter(Boolean).join(" ")||u.name||u.id,c));}identity.append(g,button("Enregistrer les utilisateurs",()=>{if(apply(()=>parc.setUsers(id,checks.filter(x=>x[1].checked).map(x=>x[0]))))render(true);}),button("Annuler",()=>render(true)));}
 const characteristics=block("Caractéristiques");
 for(const f of p?.fields??[]){const v=a.values?.[f.key],c=f.type==="boolean"?select([["","Non renseigné"],["true","Oui"],["false","Non"]],v==null?"":String(v)):f.type==="select"?select([["","Non renseigné"],...(f.options??[]).map(x=>[x,x])],v):input(v,f.type==="date"?"date":f.type==="number"?"number":"text");if(f.type==="number")c.step="any";
 controls(characteristics,[[f.key,f.label+(f.unit?" ("+f.unit+")":""),c]],"asset.field",cs=>parc.field(id,f.key,typedValue(f,cs[f.key].value)));}
 const warranty=block("Gestion administrative"),date=input(a.purchaseDate,"date"),months=input(a.warrantyMonths,"number");months.min="0";months.step="1";
 controls(warranty,[["date","Date d'achat",date],["months","Durée (mois)",months],["type","Type de garantie",select([["","Non renseigné"],...d.warrantyTypes.map(t=>[t.id,t.name])],a.warrantyTypeId)]],"asset.warranty",cs=>parc.warranty(id,{purchaseDate:cs.date.value||null,warrantyMonths:cs.months.value===""?null:Number(cs.months.value),warrantyTypeId:cs.type.value||null}));
 const end=el("output");const refresh=()=>{dirty=true;end.textContent=warrantyEndDate(date.value,months.value===""?null:Number(months.value))??"Non renseignée";};date.addEventListener("input",refresh);months.addEventListener("input",refresh);end.textContent=d.warrantyEnd??"Non renseignée";warranty.append(label("Fin de garantie",end));
 const tech=block("Technique");for(const port of a.ports??[])tech.append(el("p",[port.name??port.label??port.id,port.type].filter(Boolean).join(" · ")));
 for(const iface of d.interfaces)tech.append(el("p",[iface.name??iface.portId,iface.address??iface.ipv4?.address,iface.macAddress].filter(Boolean).join(" · ")));
 for(const cable of d.cables)tech.append(el("p",cable.name??cable.id));
 if(technical?.mount){const target=el("div");tech.append(target);technicalHandle=technical.mount({root:target,id,detail:d});}
 form.append(identity,characteristics,warranty,tech);
 if(administration?.available?.(d)){const b=button("Administration",()=>{open=!open;adminRoot.hidden=!open;b.setAttribute("aria-expanded",String(open));if(open&&!adminHandle)adminHandle=administration.mount({root:adminRoot,id,detail:parc.detail(id)})??{};});b.setAttribute("aria-expanded",String(open));form.append(b);}
 }
 render();const unsubscribe=parc.subscribe(()=>render());
 return {refresh:()=>render(),destroy(){disposed=true;unsubscribe?.();adminHandle?.destroy?.();technicalHandle?.destroy?.();root.replaceChildren();}};
}
export function mountParcView({root,parc,views={},administration,users,technical}){
 root.classList.add("parc-ui","parc-layout");const nav=el("nav"),main=el("div");main.className="parc-main";root.replaceChildren(nav,main);let handle,current="Parc";
 const release=()=>{handle?.destroy?.();main.replaceChildren();};
 function show(id){release();handle=mountParcDetail({root:main,parc,id,administration,users,technical,onClose:()=>choose(current)});}
 function choose(name){current=name;release();navigation.select(name);
 if(external.has(name)){const mount=views[name];if(mount)handle=mount({root:main,parc,onOpen:show});else main.append(el("p","Raccordement "+name+" indisponible."));}
 else{const heading=el("h2",name),target=el("div");main.append(heading,target);handle=mountParcTable({root:target,parc,category:name==="Parc"?null:name,onOpen:show});}}
 const navigation=mountParcNavigation({root:nav,onSelect:choose});choose("Parc");
 return {open:show,select:choose,destroy(){release();navigation.destroy();root.replaceChildren();}};
}
