import {compressUsersPhoto} from "./users-photo-v1.js";
import {accountReferenceKey as key} from "./users-core-v1.js";
export function mountUsers({root,engine,can=()=>true,initialUserId,openAsset,openAgdlp,onNavigate}){
 const doc=root.ownerDocument;
 const el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n};
 const button=(label,fn,target)=>{const b=el("button",label);b.type="button";b.onclick=()=>guard(fn,target);return b};
 const guard=(fn,target=notice)=>{try{notice.textContent="";target.textContent="";fn()}catch(e){target.textContent=e.message;if(target!==notice){target.focus();target.scrollIntoView({block:"nearest"});}}};
 const field=(label,input)=>{const l=el("label");input.setAttribute("aria-label",label);l.append(el("span",label),input);return l};
 const input=(value="",type="text")=>{const n=el("input");n.type=type;n.value=value;return n};
 let dirty=false;
 const canLeave=()=>!dirty||window.confirm("Abandonner les modifications non enregistrées ?");
 const notice=el("p");notice.setAttribute("role","status");notice.className="users-notice";
 const panel=el("section"),list=el("div"),search=input("", "search"),filter=el("select");
 for(const [v,t] of [["active","Actifs"],["inactive","Inactifs"],["all","Tous"]]){const o=el("option",t);o.value=v;filter.append(o)}
 const toolbar=el("div");toolbar.className="users-toolbar";toolbar.append(field("Recherche (nom, prénom, login)",search),field("Statut",filter), );
 if(can("users.addUser"))toolbar.append(button("Ajouter un utilisateur",()=>{if(canLeave())edit()}));
 if(can("users.addService")||can("users.renameService")||can("users.removeService"))toolbar.append(button("Gérer les services",()=>{if(canLeave())services()}));
 root.classList.add("users-module");root.replaceChildren(el("h2","Utilisateurs"),toolbar,notice,list,panel);
 function refresh(){
  list.replaceChildren();const names=new Map(engine.listServices().map(s=>[s.id,s.name]));
  const users=engine.listUsers({search:search.value,status:filter.value}).sort((a,b)=>a.lastName.localeCompare(b.lastName,"fr")||a.firstName.localeCompare(b.firstName,"fr"));
  if(!users.length)list.append(el("p","Aucun utilisateur."));
  for(const u of users){const row=el("div");row.className="users-row";const photo=el("div");photo.className="users-row-photo";if(u.photo){const img=el("img");img.src=u.photo;img.alt="Photo de "+u.firstName+" "+u.lastName;photo.append(img)}else{const icon=el("span","👤");icon.setAttribute("role","img");icon.setAttribute("aria-label","Sans photo : "+u.firstName+" "+u.lastName);photo.append(icon)}row.append(button(u.lastName+" "+u.firstName,()=>{if(canLeave())edit(u.id)}),photo,el("span",u.serviceIds.map(id=>names.get(id)).join(", ")||"Sans service"),el("span",u.active?"Actif":"Inactif"));list.append(row)}
 }
 function checks(title,options,selected,k,label){
  const fs=el("fieldset");fs.append(el("legend",title));const map=new Map(options.map(x=>[k(x),x]));
  for(const x of selected)if(!map.has(k(x)))map.set(k(x),x);
  const entries=[];
  for(const [id,x] of map){const c=input("","checkbox");c.checked=selected.some(s=>k(s)===id);const l=el("label");l.className="users-check";l.append(c,el("span",label(x,options.some(o=>k(o)===id))));fs.append(l);entries.push([c,x])}
  if(!entries.length)fs.append(el("p","Aucun élément disponible."));
  return {node:fs,values:()=>entries.filter(([c])=>c.checked).map(([,x])=>x)};
 }
 function edit(id){
  dirty=false;
  const u=id?engine.getUser(id):{lastName:"",firstName:"",email:"",phone:"",mobile:"",serviceIds:[],assetIds:[],accountRefs:[]};
  onNavigate?.(id?[u.firstName,u.lastName].join(" "):null);
  const editable=can(id?"users.updateUser":"users.addUser",id);
  const form=el("form");form.className="users-form";form.oninput=()=>{dirty=true;};
  const fields={};for(const [k,t,type] of [["lastName","Nom","text"],["firstName","Prénom","text"],["email","Adresse électronique","email"],["phone","Téléphone fixe","tel"],["mobile","Mobile","tel"]]){const n=input(u[k],type);n.required=k==="lastName"||k==="firstName";fields[k]=n;form.append(field(t,n))}
  const support=el("select");
  for(const [value,label] of [[0,"Non"],[1,"Niveau 1"],[2,"Niveau 2"]]){const option=el("option",label);option.value=String(value);support.append(option)}
  support.value=String(u.supportLevel??0);support.disabled=!editable;form.append(field("Technicien support",support));
  let photo=u.photo??null, pending=false;
  const photoBox=el("fieldset");photoBox.className="users-photo";photoBox.append(el("legend","Photo facultative"));
  const preview=el("div");preview.className="users-photo-preview";
  const file=el("input");file.type="file";file.disabled=!editable;file.accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";
  const remove=button("Retirer la photo",()=>{photo=null;dirty=true;renderPhoto()});
  const message=el("p");message.setAttribute("role","status");
  function renderPhoto(){preview.replaceChildren();if(photo){const img=el("img");img.src=photo;img.alt="Aperçu de la photo";preview.append(img)}else{const icon=el("span","👤");icon.setAttribute("role","img");icon.setAttribute("aria-label","Sans photo");preview.append(icon)}remove.disabled=!editable||!photo||pending}
  file.onchange=async()=>{const selected=file.files[0];if(!selected)return;pending=true;file.disabled=true;save.disabled=true;remove.disabled=true;message.textContent="Compression en cours…";try{photo=await compressUsersPhoto(selected,doc);message.textContent="Photo prête. Enregistrez la fiche."}catch(e){message.textContent=e.message}finally{pending=false;file.disabled=false;save.disabled=false;file.value="";renderPhoto()}};
  photoBox.append(preview,field("Importer ou remplacer la photo",file),remove,message);form.append(photoBox);renderPhoto();
  const ss=engine.listServices(),aa=engine.listAssets(),cc=engine.listAccounts();
  const s=checks("Services",ss,u.serviceIds.map(id=>({id})),x=>x.id,x=>x.name??x.id);
  const a=checks("Équipements et logiciels disponibles",aa,u.assetIds.map(id=>({id})),x=>x.id,(x,ok)=>ok?x.label:x.id+" (indisponible)");
  const c=checks("Comptes informatiques",cc,u.accountRefs,key,(x,ok)=>ok?x.label:x.engine+" / "+x.context+" / "+x.id+" (indisponible)");
  a.node.disabled=c.node.disabled=!can("users.associate");
  form.append(s.node,a.node,c.node);
  const errorNotice=()=>{const n=el("p");n.className="users-action-error";n.setAttribute("role","alert");n.tabIndex=-1;return n};
  const saveError=errorNotice(),statusError=errorNotice();
  const save=el("button","Enregistrer");save.type="submit";if(editable)form.append(save,saveError);
  else for(const control of form.querySelectorAll("input,select,button,fieldset"))control.disabled=true;
  form.append(button("Annuler",()=>{dirty=false;panel.replaceChildren();onNavigate?.(null)}));
  form.onsubmit=e=>{e.preventDefault();if(pending)return;guard(()=>{const p=Object.fromEntries(Object.entries(fields).map(([k,n])=>[k,n.value]));Object.assign(p,{supportLevel:Number(support.value),photo,serviceIds:s.values().map(x=>x.id),assetIds:a.values().map(x=>x.id),accountRefs:c.values().map(({engine,context,id})=>({engine,context,id}))});const uid=id?(engine.updateUser(id,p),id):engine.addUser(p);refresh();edit(uid);notice.textContent="Fiche enregistrée."},saveError)};
  panel.replaceChildren(el("h3",id?"Fiche utilisateur":"Nouvel utilisateur"),form);
  if(id){if(can("users.setActive",id))panel.append(button(u.active?"Désactiver":"Réactiver",()=>{if(!canLeave())return;engine.setActive(id,!u.active);refresh();edit(id);notice.textContent="Statut modifié."},statusError),statusError);
   if(openAsset)for(const id of u.assetIds){
    const asset=aa.find(a=>a.id===id);
    if(asset)panel.append(button("Ouvrir "+asset.label,()=>openAsset(id)));
   }
   for(const r of u.accountRefs){const account=cc.find(x=>key(x)===key(r));if(account&&engine.canOpenAgdlp(r))panel.append(button("Consulter AGDLP : "+account.label,()=>{if(canLeave()){const result=engine.openAgdlp(r);openAgdlp?.(result);}}))}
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
