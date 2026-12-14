/* Accès à des actifs réels du parc général, à partir de correspondances
 * Identity natives. Les configurations d'intervention sont volatiles. */
import {createAssemblyRemoteAccess} from "./assembly-remote-access-v1.js";
import {mountAssemblyRemoteAccess} from "./assembly-remote-access-ui-v1.js";
export function mountGeneralRemoteAccess({root,assembly,bank,commandId,applicationsFor,can}){
 const doc=root.ownerDocument,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const q=request=>assembly.query({type:"identity.query",request}),items=(type,extra={})=>q({type,...extra}).data?.items??[];
 const form=el("form"),source=el("select"),target=el("select"),session=el("select"),group=el("select"),partner=el("input"),password=el("input"),submit=el("button","Ajouter une intervention"),notice=el("p"),surface=el("div");
 notice.setAttribute("role","status");form.className="parc-block";surface.className="general-remote-grid";
 const label=(title,n)=>{const l=el("label",title+" ");l.append(n);return l;};
 const options=(select,placeholder,values)=>{const old=select.value;select.replaceChildren(new Option(placeholder,""),...values.map(([id,text])=>new Option(text,id)));if(values.some(([id])=>id===old))select.value=old;};
 const checkbox=(title)=>{const n=el("input");n.type="checkbox";return {n,label:label(title,n)};};
 const local=checkbox("Sur place"),tv=checkbox("TeamViewer"),rds=checkbox("Bureau à distance");
 partner.inputMode=password.inputMode="numeric";partner.autocomplete=password.autocomplete="off";password.type="password";
 const sessionLabel=label("Session utilisateur existante",session),groupLabel=label("Groupe RDS natif",group),partnerLabel=label("ID partenaire fictif",partner),passwordLabel=label("Mot de passe fictif",password);
 form.append(label("Interface du poste technicien",source),label("Équipement cible",target),local.label,tv.label,rds.label,sessionLabel,groupLabel,partnerLabel,passwordLabel,submit);
 root.replaceChildren(el("h2","Accès aux équipements"),form,notice,surface);
 const entries=new Map();let sources=new Map(),targets=new Map(),disposed=false;
 function refresh(){
  if(disposed)return;
  const assets=assembly.query({type:"asset.list"}).assets;
  const definition=bank.serviceDefinitions().identity;
  targets=new Map((definition?.machines??[]).filter(m=>["computer","server"].includes(m.kind)&&assets.some(a=>a.id===m.assetId)).map(m=>[m.assetId,m]));
  sources=new Map(assembly.query({type:"network.projection"}).mapping.filter(m=>!m.configurationDeferred&&["ethernet-rj45","ethernet-fibre","wifi","cellular"].includes(m.medium)&&assets.some(a=>a.id===m.assetId&&targets.get(a.id)?.kind==="computer")).map(m=>[m.objectId,{assetId:m.assetId,portId:m.portId}]));
  options(source,"Choisir une interface",[...sources].map(([key,m])=>[key,assets.find(a=>a.id===m.assetId).name+" / "+assets.find(a=>a.id===m.assetId).ports.find(p=>p.id===m.portId)?.name]));
  options(target,"Choisir un équipement",[...targets].filter(([id])=>!entries.has(id)).map(([id])=>[id,assets.find(a=>a.id===id).name]));
  refreshTarget();
 }
 function refreshTarget(){
  const m=targets.get(target.value),accounts=items("account.list");
  options(session,"Choisir une session",items("session.list",{machineId:target.value}).filter(s=>s.machineId===target.value&&s.active&&accounts.some(a=>a.id===s.accountId&&a.enabled&&!a.locked)).map(s=>[s.id,accounts.find(a=>a.id===s.accountId)?.login??s.id]));
  options(group,"Choisir un groupe autorisé",items("group.list").filter(g=>g.kind==="machine-local"&&g.ownerId===target.value||g.kind==="domain-global"||g.kind==="domain-local").map(g=>[g.id,g.name]));
  tv.n.disabled=m?.kind!=="computer";rds.n.disabled=m?.kind!=="server";
  if(tv.n.disabled)tv.n.checked=false;if(rds.n.disabled)rds.n.checked=false;
  sessionLabel.hidden=!(local.n.checked||tv.n.checked);session.required=!sessionLabel.hidden;
  groupLabel.hidden=!rds.n.checked;group.required=rds.n.checked;
  partnerLabel.hidden=passwordLabel.hidden=!tv.n.checked;partner.required=password.required=tv.n.checked;
  source.required=tv.n.checked||rds.n.checked;target.required=true;
  submit.disabled=!m||!can({action:"open",assetId:m.assetId});
 }
 target.onchange=local.n.onchange=tv.n.onchange=rds.n.onchange=refreshTarget;
 function remove(id){const e=entries.get(id);if(!e)return;entries.delete(id);e.destroy();e.section.remove();refresh();}
 form.onsubmit=e=>{
  e.preventDefault();notice.textContent="";
  try{
   const m=targets.get(target.value),from=sources.get(source.value);
   if(!m||entries.has(m.assetId)||!can({action:"open",assetId:m.assetId}))throw Error("Cible indisponible.");
   const modes=[...(local.n.checked?["local"]:[]),...(tv.n.checked?["teamviewer"]:[]),...(rds.n.checked?["rds"]:[])];
   if(!modes.length)throw Error("Choisir un mode d'intervention.");
   const config={...m,modes,...(session.required?{userSessionId:session.value}:{}),...(tv.n.checked?{teamviewer:{partnerId:partner.value,password:password.value}}:{}),...(rds.n.checked?{rdsGroupIds:[group.value]}:{})};
   const controller=createAssemblyRemoteAccess({assembly,commandId,source:from,targets:[config],can});
   const section=el("section"),controls=el("div"),host=el("div"),close=el("button","Fermer l'intervention");close.type="button";close.onclick=()=>remove(m.assetId);
   if(tv.n.checked){const authorize=checkbox("Autorisation donnée par l'utilisateur fictif");authorize.n.onchange=()=>{const r=controller.setTeamViewerAuthorization(m.assetId,authorize.n.checked);if(r.status!=="ok"){authorize.n.checked=false;notice.textContent=r.message??r.code;}};controls.append(authorize.label);}
   controls.append(close);section.append(controls,host);
   let view;
   try{view=mountAssemblyRemoteAccess({root:host,controller,assetId:m.assetId,commandId,applications:applicationsFor(m.assetId)});}catch(error){controller.destroy();throw error;}
   entries.set(m.assetId,{section,destroy(){view.destroy();controller.destroy();}});surface.append(section);
   partner.value=password.value="";refresh();
  }catch(error){notice.textContent=error.message;}
 };
 const unsub=assembly.subscribe(event=>{
  if(event.type==="convergence.restore"){for(const id of [...entries.keys()])remove(id);}
  else if(event.type.startsWith("asset.")||event.type==="identity.command"){for(const id of [...entries.keys()])if(!assembly.query({type:"asset.get",targetId:id}).asset)remove(id);}
  refresh();
 });
 refresh();
 return {destroy(){disposed=true;unsub();for(const e of entries.values())e.destroy();entries.clear();root.replaceChildren();}};
}
