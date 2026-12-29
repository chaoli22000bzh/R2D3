import {accountReferenceKey} from "../src/users-core-v1.js";
const fold=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
const compare=new Intl.Collator("fr",{numeric:true,sensitivity:"base"}).compare;
function el(tag,text){
 const n=document.createElement(tag);
 if(text!==undefined)n.textContent=text;
 return n;
}
function button(label,fn){
 const b=el("button",label);b.type="button";b.onclick=fn;return b;
}
// Les totaux décrivent le périmètre complet. Les recherches restent cumulables.
export function overview(toolbar,title,items,choose){
 const box=el("div"),bar=el("div");
 box.className="v12-overview d3 d3-home";bar.className="d3-counters";
 bar.setAttribute("role","group");bar.setAttribute("aria-label",title);
 box.append(bar);toolbar.before(box);
 const cards=items.map(([label,icon,color],i)=>{
  const card=button("",()=>choose(i)),caption=el("span"),symbol=el("span"),number=el("strong");
  card.className="d3-counter d3-counter-"+color;
  symbol.className="d3-counter-icon";symbol.setAttribute("aria-hidden","true");symbol.append(icon);
  caption.append(symbol,label);card.append(caption,number);bar.append(card);
  return {card,number};
 });
 return (counts,active)=>cards.forEach(({card,number},i)=>{
  number.textContent=String(counts[i]);card.setAttribute("aria-pressed",String(i===active));
 });
}
export function directory({list,toolbar,search,engine,filter,onUser,core,onAssigned,onCurrent}){
 const columns=[
  ["name","Nom et prénom"],["service","Service"],
  ...core?[["level","Niveau",["N1","N2"]],["availability","Disponibilité",["Disponible","Occupé"]],
   ["count","Tickets affectés"],["current","Ticket en cours"]]:[],
  ["email","Courriel"],["phone","Téléphone"],
  ...core?[]:[["level","Support",["Non","N1","N2"]],["status","Statut",["Actif","Inactif"]]]
 ];
 const table=el("table"),head=table.createTHead(),labels=head.insertRow(),filters=head.insertRow(),body=table.createTBody();
 const total=el("p");total.className="r2-list-total";total.setAttribute("role","status");
 list.classList.add("v12-directory","parc-scroll");table.className="v12-grid";list.append(table,total);
 let sort="name",direction=1,rows=[];
 const fields=new Map();
 filters.hidden=true;filters.className="r294-filters";
 const toggle=button("Filtres par colonne",()=>{
  filters.hidden=!filters.hidden;
  toggle.textContent=filters.hidden?"Filtres par colonne":"Masquer les filtres";
  toggle.setAttribute("aria-expanded",String(!filters.hidden));
 });
 toggle.setAttribute("aria-expanded","false");
 toolbar.append(toggle,button("Effacer les filtres",()=>{
  search.value="";
  if(filter)filter.value="all";
  for(const field of fields.values())field.value="";
  show();
 }));
 labels.append(el("th","Photo"));filters.append(el("th"));
 for(const [k,label,options] of columns){
  const th=el("th");th.scope="col";th.dataset.key=k;
  th.append(button(label,()=>{direction=sort===k?-direction:1;sort=k;show()}));labels.append(th);
  const cell=el("th"),field=el(options?"select":"input");
  if(options){
   field.add(new Option("Tous",""));
   for(const option of options)field.add(new Option(option,option));
   field.onchange=()=>{if(k==="status")filter.value=field.value==="Actif"?"active":field.value?"inactive":"all";show()};
  }else{field.type="search";field.placeholder="Filtrer";field.oninput=show}
  field.setAttribute("aria-label","Filtrer "+label);fields.set(k,field);cell.append(field);filters.append(cell);
 }
 search.oninput=show;
 if(filter)filter.onchange=show;
 const groups=core?
  [["Tous","▦",0],["Disponibles","✓",4],["Occupés","Ⅱ",3],["Niveau 1","1",1],["Niveau 2","2",2]]:
  [["Tous","▦",0],["Actifs","✓",4],["Inactifs","■",5],["Support N1","1",1],["Support N2","2",2]];
 const summary=overview(toolbar,core?"Techniciens":"Utilisateurs",groups,i=>{
  fields.get("level").value=i>=3?"N"+(i-2):"";
  if(core)fields.get("availability").value=["","Disponible","Occupé"][i]||"";
  else filter.value=i===0?"all":i===2?"inactive":"active";
  show();
 });
 function show(){
  if(filter)fields.get("status").value=({active:"Actif",inactive:"Inactif",all:""})[filter.value];
  for(const th of labels.cells){
   if(th.dataset.key===sort)th.setAttribute("aria-sort",direction===1?"ascending":"descending");
   else th.removeAttribute("aria-sort");
  }
  const level=fields.get("level").value;
  const state=core?["","Disponible","Occupé"].indexOf(fields.get("availability").value):["all","active","inactive"].indexOf(filter.value);
  const scope=core?rows:rows.filter(r=>r.u.active);
  const n=core?rows.filter(r=>r.availability==="Disponible").length:scope.length;
  summary([rows.length,n,rows.length-n,...["N1","N2"].map(v=>scope.filter(r=>r.level===v).length)],
   !level?state:level==="Non"||state!==(core?0:1)?-1:level==="N1"?3:4);
  const terms=fold(search.value).split(/\s+/);
  const visible=rows.filter(r=>terms.every(t=>r.index.includes(t))&&columns.every(([k,,options])=>{
   const term=fold(fields.get(k).value);
   return !term||(options?fold(r[k])===term:fold(r[k]).includes(term));
  }));
  const byName=(a,b)=>compare(a.u.lastName,b.u.lastName)||compare(a.u.firstName,b.u.firstName)||compare(a.u.id,b.u.id);
  visible.sort((a,b)=>direction*(sort==="name"?byName(a,b):compare(a[sort],b[sort]))||byName(a,b));
  body.replaceChildren();
  for(const r of visible){
   const {u}=r,tr=body.insertRow();tr.dataset.userId=u.id;
   const photo=tr.insertCell();
   if(u.photo){const img=el("img");img.alt="";img.src=u.photo;photo.append(img)}
   else photo.append(el("span",(u.firstName[0]||"")+(u.lastName[0]||"")));
   for(const [k] of columns){
    const td=tr.insertCell();
    if(k==="name")td.append(button(r.name,()=>onUser(u.id)));
    else if(k==="count"||k==="current"){
     if(!r[k]){td.textContent="Aucun";continue}
     const a=el("a",k==="current"?"Voir le ticket "+r.current:r.count===1?"Voir le ticket affecté":"Voir les "+r.count+" tickets");
     a.href="#tickets";a.className="d3-tech-link";
     a.onclick=e=>{e.preventDefault();k==="current"?onCurrent(r.ticket.id):onAssigned(u.id)};td.append(a);
    }else{
     td.textContent=r[k]||"—";
     if(k==="availability"||k==="status")td.className=r[k]==="Disponible"||r[k]==="Actif"?"v12-ok":"v12-other";
    }
   }
  }
  if(!visible.length){
   const empty=body.insertRow().insertCell();empty.colSpan=columns.length+1;
   empty.textContent=core?"Aucun technicien.":"Aucun utilisateur.";
  }
  total.textContent=visible.length+" / "+rows.length+(core?" techniciens":" utilisateurs");
 }
 return function refresh(){
  const services=new Map(engine.listServices().map(s=>[s.id,s.name]));
  const logins=new Map(engine.listAccounts().map(a=>[accountReferenceKey(a),a.login]));
  const people=core?core.listTechnicians().map(p=>engine.getUser(p.id)):engine.listUsers();
  const names=people.map(u=>u.lastName+" "+u.firstName);
  rows=people.map((u,i)=>{
   const name=names[i]+(names.indexOf(names[i])!==names.lastIndexOf(names[i])?" · "+u.id:"");
   const r={name,service:u.serviceIds.map(id=>services.get(id)).join(", ")||"Sans service",
    email:u.email,phone:[u.phone,u.mobile].filter(Boolean).join(" / "),level:u.supportLevel?"N"+u.supportLevel:"Non"};
   if(core){
    r.availability=core.isBusy(u.id)?"Occupé":"Disponible";r.count=core.assignedCount(u.id);
    r.ticket=core.currentTicket(u.id);r.current=r.ticket?.number??0;
   }else r.status=u.active?"Actif":"Inactif";
   const index=fold([...columns.map(([k])=>r[k]),...u.accountRefs.map(a=>logins.get(accountReferenceKey(a)))].join(" "));
   return {...r,u,index};
  });show();
 };
}
export function mountD3Technicians(root,{users,...options}){
 const section=el("section"),toolbar=el("div"),search=el("input"),list=el("div");
 section.className="d3-technicians";toolbar.className="d3-filter-bar";
 search.type="search";search.placeholder="Nom, service, niveau, ticket…";search.setAttribute("aria-label","Rechercher un technicien");
 toolbar.append(search);section.append(el("h2","Techniciens"),toolbar,list);root.replaceChildren(section);
 const refresh=directory({engine:users,list,toolbar,search,...options});
 refresh();const unsubscribe=options.core.subscribe(refresh);
 return {destroy(){unsubscribe();section.remove()}};
}
