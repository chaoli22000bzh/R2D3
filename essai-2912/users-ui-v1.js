import {confirmC2} from "../src/c2-modal-v1.js?v=1.0.0";
import {compressUsersPhoto} from "../src/users-photo-v1.js";
import {accountReferenceKey as key} from "../src/users-core-v1.js";
export function mountUsers({root,engine,can=()=>true,initialUserId,openAsset,openAgdlp,onNavigate}){
 const doc=root.ownerDocument;
 const el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n};
 const button=(label,fn,target)=>{const b=el("button",label);b.type="button";b.onclick=()=>guard(fn,target);return b};
 const guard=async(fn,target=notice)=>{try{notice.textContent="";target.textContent="";await fn()}catch(e){target.textContent=e.message;if(target!==notice){target.focus();target.scrollIntoView({block:"nearest"});}}};
 const field=(label,input)=>{const l=el("label");input.setAttribute("aria-label",label);l.append(el("span",label),input);return l};
 const input=(value="",type="text")=>{const n=el("input");n.type=type;n.value=value;return n};
 let dirty=false;
 const canLeave=()=>!dirty||confirmC2("Abandonner les modifications non enregistrées ?",doc,"Abandonner");
 const notice=el("p");notice.setAttribute("role","status");notice.className="users-notice";
 const panel=el("section"),list=el("div"),search=input("", "search"),filter=el("select");panel.className="users-detail";
 for(const [v,t] of [["active","Actifs"],["inactive","Inactifs"],["all","Tous"]]){const o=el("option",t);o.value=v;filter.append(o)}
 const toolbar=el("div");toolbar.className="users-toolbar";toolbar.append(field("Recherche (nom, prénom, login)",search),field("Statut",filter), );
 if(can("users.addUser"))toolbar.append(button("Ajouter un utilisateur",async()=>{if(await canLeave())edit()}));
 if(can("users.addService")||can("users.renameService")||can("users.removeService"))toolbar.append(button("Gérer les services",async()=>{if(await canLeave())services()}));
 list.className="v12-directory";
 root.classList.add("users-module");root.replaceChildren(el("h2","Utilisateurs"),toolbar,notice,list,panel);
 function refresh(){
  list.replaceChildren();const names=new Map(engine.listServices().map(s=>[s.id,s.name]));
  const users=engine.listUsers({search:search.value,status:filter.value}).sort((a,b)=>a.lastName.localeCompare(b.lastName,"fr")||a.firstName.localeCompare(b.firstName,"fr"));
  if(!users.length)list.append(el("p","Aucun utilisateur."));
  for(const u of users){const row=el("div");row.className="users-row";const photo=el("div");photo.className="users-row-photo";if(u.photo){const img=el("img");img.src=u.photo;img.alt="Photo de "+u.firstName+" "+u.lastName;photo.append(img)}else{const icon=el("span","👤");icon.setAttribute("role","img");icon.setAttribute("aria-label","Sans photo : "+u.firstName+" "+u.lastName);photo.append(el("strong",(u.firstName[0]||"")+(u.lastName[0]||"")))}row.append(button(u.lastName+" "+u.firstName,async()=>{if(await canLeave())edit(u.id)}),photo,el("span",u.serviceIds.map(id=>names.get(id)).join(", ")||"Sans service"),el("span",u.active?"Actif":"Inactif"));list.append(row)}
 }
 function checks(title,options,selected,k,label){
  const fs=el("fieldset");fs.append(el("legend",title));const map=new Map(options.map(x=>[k(x),x]));
  for(const x of selected)if(!map.has(k(x)))map.set(k(x),x);
  const entries=[];
  for(const [id,x] of map){const c=input("","checkbox");c.checked=selected.some(s=>k(s)===id);const l=el("label");l.className="users-check";l.append(c,el("span",label(x,options.some(o=>k(o)===id))));fs.append(l);entries.push([c,x])}
  if(!entries.length)fs.append(el("p","Aucun élément disponible."));
  return {node:fs,values:()=>entries.filter(([c])=>c.checked).map(([,x])=>x)};
 }
 // Catalogue à la demande : seules les relations sélectionnées sont rendues au départ.
 // Les clés stables (y compris les références indisponibles) restent le brouillon de la fiche.
 function associations(title,kind,options,selected,k,label,editable){
  const fs=el("fieldset");fs.className="users-associations";fs.dataset.association=kind;fs.append(el("legend",title));
  const available=new Map(options.map(x=>[k(x),x])),chosen=new Map(selected.map(x=>[k(x),available.get(k(x))??x]));
  const rows=el("div");rows.className="users-associated-rows";fs.append(rows);
  const controls=el("div");controls.className="users-association-controls";controls.hidden=true;
  const q=input("","search");q.placeholder="Nom, identifiant…";q.setAttribute("aria-label",kind==="assets"?"Rechercher un équipement":"Rechercher un compte");
  const results=el("div");results.className="users-association-results";const paging=el("div");paging.className="users-association-paging";let page=0;
  const toggle=button(kind==="assets"?"Associer un équipement":"Associer un compte",()=>{controls.hidden=!controls.hidden;toggle.setAttribute("aria-expanded",String(!controls.hidden));if(!controls.hidden){page=0;renderResults();q.focus();}});
  toggle.setAttribute("aria-expanded","false");
  function describe(x){return label(x,available.has(k(x)));}
  function renderChosen(){
   rows.replaceChildren();
   if(!chosen.size)rows.append(el("p","Aucun élément associé."));
   for(const [id,x] of chosen){const row=el("div");row.className="users-associated-row";row.append(el("span",describe(x)));if(editable){const remove=button("Dissocier",()=>{chosen.delete(id);dirty=true;renderChosen();renderResults()});remove.setAttribute("aria-label","Dissocier "+describe(x));row.append(remove);}rows.append(row);}
  }
  const normalized=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  function renderResults(){
   if(controls.hidden)return;
   const term=normalized(q.value.trim());
   const found=[...available].filter(([id,x])=>!chosen.has(id)&&normalized(describe(x)+" "+(x.login??"")+" "+id).includes(term)).sort((a,b)=>describe(a[1]).localeCompare(describe(b[1]),"fr")||a[0].localeCompare(b[0]));
   const size=20;page=Math.max(0,Math.min(page,Math.ceil(found.length/size)-1));results.replaceChildren();paging.replaceChildren();
   for(const [id,x] of found.slice(page*size,(page+1)*size)){const b=button(describe(x),()=>{chosen.set(id,x);dirty=true;renderChosen();renderResults();q.focus();});b.className="users-association-option";results.append(b);}
   if(!found.length)results.append(el("p","Aucun résultat."));
   const count=el("span",found.length?String(page*size+1)+" à "+Math.min((page+1)*size,found.length)+" / "+found.length:"0 résultat");count.setAttribute("role","status");
   const prev=button("Précédent",()=>{page--;renderResults()}),next=button("Suivant",()=>{page++;renderResults()});prev.disabled=page===0;next.disabled=(page+1)*size>=found.length;paging.append(prev,count,next);
  }
  q.oninput=e=>{e.stopPropagation();page=0;renderResults()};
  controls.append(q,results,paging);if(editable)fs.append(toggle,controls);renderChosen();
  return {node:fs,values:()=>[...chosen.values()]};
 }
 function edit(id){
  dirty=false;
  const u=id?engine.getUser(id):{lastName:"",firstName:"",email:"",phone:"",mobile:"",serviceIds:[],assetIds:[],accountRefs:[]};
  onNavigate?.(id?[u.firstName,u.lastName].join(" "):null);
  const editable=can(id?"users.updateUser":"users.addUser",id);
  const form=el("form");form.className="users-form";form.oninput=()=>{dirty=true;};
  const identity=el("div"),fieldsBox=el("div");identity.className="users-identity";fieldsBox.className="users-ident-fields";
  const fields={};for(const [k,t,type] of [["lastName","Nom","text"],["firstName","Prénom","text"],["email","Adresse électronique","email"],["phone","Téléphone fixe","tel"],["mobile","Mobile","tel"]]){const n=input(u[k],type);n.required=k==="lastName"||k==="firstName";fields[k]=n;const l=field(t,n);l.dataset.field=k;fieldsBox.append(l)}
  const support=el("select");
  for(const [value,label] of [[0,"Non"],[1,"Niveau 1"],[2,"Niveau 2"]]){const option=el("option",label);option.value=String(value);support.append(option)}
  support.value=String(u.supportLevel??0);support.disabled=!editable;const supportField=field("Technicien support",support);supportField.dataset.field="support";fieldsBox.append(supportField);
  let photo=u.photo??null, pending=false;
  const photoBox=el("fieldset");photoBox.className="users-photo";photoBox.append(el("legend","Photo facultative"));
  const preview=el("div");preview.className="users-photo-preview";
  const file=el("input");file.type="file";file.disabled=!editable;file.accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";
  const remove=button("Retirer la photo",()=>{photo=null;dirty=true;renderPhoto()});
  const message=el("p");message.setAttribute("role","status");
  function renderPhoto(){preview.replaceChildren();if(photo){const img=el("img");img.src=photo;img.alt="Aperçu de la photo";preview.append(img)}else{const icon=el("span","👤");icon.setAttribute("role","img");icon.setAttribute("aria-label","Sans photo");preview.append(icon)}remove.disabled=!editable||!photo||pending}
  file.onchange=async()=>{const selected=file.files[0];if(!selected)return;pending=true;file.disabled=true;save.disabled=true;remove.disabled=true;message.textContent="Compression en cours…";try{photo=await compressUsersPhoto(selected,doc);message.textContent="Photo prête. Enregistrez la fiche."}catch(e){message.textContent=e.message}finally{pending=false;file.disabled=false;save.disabled=false;file.value="";renderPhoto()}};
  photoBox.append(preview,field("Importer ou remplacer la photo",file),remove,message);identity.append(fieldsBox,photoBox);form.append(identity);renderPhoto();
  const ss=engine.listServices(),aa=engine.listAssets(),cc=engine.listAccounts();
  const s=checks("Services",ss,u.serviceIds.map(id=>({id})),x=>x.id,x=>x.name??x.id);
  const canAssociate=editable&&can("users.associate");
  const a=associations("Équipements et logiciels associés","assets",aa,u.assetIds.map(id=>({id})),x=>x.id,(x,ok)=>ok?x.label:x.id+" (indisponible)",canAssociate);
  const c=associations("Comptes informatiques associés","accounts",cc,u.accountRefs,key,(x,ok)=>ok?x.label+(cc.some(other=>key(other)!==key(x)&&other.label===x.label)?" · "+x.context+" · "+x.id:""):x.engine+" / "+x.context+" / "+x.id+" (indisponible)",canAssociate);
  form.append(s.node,a.node,c.node);
  const errorNotice=()=>{const n=el("p");n.className="users-action-error";n.setAttribute("role","alert");n.tabIndex=-1;return n};
  const saveError=errorNotice(),statusError=errorNotice();
  const actions=el("div");actions.className="users-form-actions";const save=el("button","Enregistrer");save.type="submit";if(editable)actions.append(save);
  else for(const control of form.querySelectorAll("input,select,button,fieldset"))control.disabled=true;
  actions.append(button("Annuler",async()=>{if(await canLeave()){if(id)edit(id);else back()}}));form.append(actions);if(editable)form.append(saveError);
  form.onsubmit=e=>{e.preventDefault();if(pending)return;guard(()=>{const p=Object.fromEntries(Object.entries(fields).map(([k,n])=>[k,n.value]));Object.assign(p,{supportLevel:Number(support.value),photo,serviceIds:s.values().map(x=>x.id),assetIds:a.values().map(x=>x.id),accountRefs:c.values().map(({engine,context,id})=>({engine,context,id}))});const uid=id?(engine.updateUser(id,p),id):engine.addUser(p);refresh();edit(uid);notice.textContent="Fiche enregistrée."},saveError)};
  const head=el("div"),body=el("div"),links=el("div");
  head.className="v12-userhead";body.className="v12-userbody";links.className="v12-links";
  function back(){dirty=false;panel.replaceChildren();onNavigate?.(null);search.focus()}
  head.append(button("Retour aux utilisateurs",async()=>{if(await canLeave())back()}),el("h3",id?u.firstName+" "+u.lastName:"Nouvel utilisateur"));
  if(id){
   const state=el("span",u.active?"Actif":"Inactif");state.className="parc-status";state.dataset.status=u.active?"En service":"Hors service";head.append(state);
   const contacts=el("section"),assets=el("section"),services=el("section"),accounts=el("section");
   const profile=el("div");profile.className="v12-profile";
   if(u.photo){const img=el("img");img.src=u.photo;img.alt="Photo de "+u.firstName+" "+u.lastName;profile.append(img)}
   profile.append(el("h3",u.firstName+" "+u.lastName));contacts.append(profile);
   const dl=el("dl");
   for(const [k,v] of [["Courriel",u.email],["Téléphone fixe",u.phone],["Mobile",u.mobile],["Support",support.selectedOptions[0]?.textContent]])dl.append(el("dt",k),el("dd",v||"Non renseigné"));
   contacts.append(dl);assets.append(el("h3","Équipements et logiciels associés"),links);
   services.append(el("h3","Services"),el("p",u.serviceIds.map(id=>ss.find(s=>s.id===id)?.name??id).join(", ")||"Sans service"));
   accounts.append(el("h3","Comptes informatiques associés"));
   if(!u.assetIds.length)links.append(el("p","Aucun élément associé."));
   for(const aid of u.assetIds){
    const asset=aa.find(x=>x.id===aid);
    links.append(openAsset&&asset?button("Ouvrir "+asset.label,()=>openAsset(aid)):el("p",asset?.label??aid));
   }
   if(!u.accountRefs.length)accounts.append(el("p","Aucun compte associé."));
   for(const ref of u.accountRefs){
    const item=cc.find(x=>key(x)===key(ref));
    accounts.append(el("p",item?[item.label,item.context].filter(Boolean).join(" · "):ref.context+" / "+ref.id));
   }
   const left=el("div"),right=el("div");left.append(assets,accounts);right.append(contacts,services);body.append(left,right);
   form.hidden=true;
   if(editable){
    const modify=button("Modifier",()=>{form.hidden=false;body.hidden=true;modify.hidden=true;fields.lastName.focus()});
    modify.className="parc-primary";head.append(modify);
   }
  }else body.hidden=true;
  panel.replaceChildren(head,body,form);
  doc.defaultView.scrollTo(0,0);
  if(id){if(can("users.setActive",id)){const statusActions=el("div");statusActions.className="users-status-actions";statusActions.append(button(u.active?"Désactiver":"Réactiver",async()=>{if(!await canLeave())return;engine.setActive(id,!u.active);refresh();edit(id);notice.textContent="Statut modifié."},statusError),statusError);panel.append(statusActions);}
   for(const r of u.accountRefs){const account=cc.find(x=>key(x)===key(r));if(account&&engine.canOpenAgdlp(r))panel.append(button("Consulter AGDLP : "+account.label,async()=>{if(await canLeave()){const result=engine.openAgdlp(r);openAgdlp?.(result);}}))}
  }
 }
 function services(){
  dirty=false;onNavigate?.("Services");
  panel.replaceChildren(el("h3","Services"));const add=input();if(can("users.addService"))panel.append(field("Nouveau service",add),button("Ajouter le service",()=>{engine.addService(add.value);refresh();services()}));
  for(const s of engine.listServices()){const n=input(s.name),r=el("div");r.className="users-toolbar";r.append(field("Nom du service",n));n.disabled=!can("users.renameService",s.id);if(!n.disabled)r.append(button("Renommer",()=>{engine.renameService(s.id,n.value);refresh();services()}));if(can("users.removeService",s.id))r.append(button("Retirer le service",()=>{engine.removeService(s.id);refresh();services()}));panel.append(r)}
  panel.append(button("Fermer",()=>{panel.replaceChildren();onNavigate?.(null)}));
 }
 search.oninput=()=>guard(refresh);filter.onchange=()=>guard(refresh);refresh();if(initialUserId)guard(()=>edit(initialUserId));
 return {canLeave,refresh(){if(!dirty)refresh()},destroy(){root.replaceChildren();root.classList.remove("users-module")}};
}
