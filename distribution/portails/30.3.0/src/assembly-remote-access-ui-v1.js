import {rdsPicker} from "./rds-picker-v29.js";
/* V27 : vues de connexion et montage du bureau natif. Aucun simulateur de bureau. */
import {mountAssemblyDesktop} from "./assembly-desktop-ui-v1.js";
const messages={authorization_required:"En attente de l’autorisation de l’utilisateur.",network_unavailable:"Équipement inaccessible par le réseau.",credential_rejected:"Informations d’identification incorrectes.",rds_permission_required:"Compte non habilité au Bureau à distance.",user_session_unavailable:"Session utilisateur indisponible.",session_already_open:"Une session est déjà ouverte.",mode_forbidden:"Mode non autorisé.",domain_controller_unavailable:"Contrôleur de domaine indisponible.",domain_status_unknown:"Disponibilité du domaine inconnue."};
export function mountAssemblyRemoteAccess({root,controller,assetId,commandId,applications=[],searchAccounts=false,teamviewerUrl=new URL("../vendor/teamviewer-v1/teamviewer.html?embed=1",import.meta.url),mountDesktop=mountAssemblyDesktop}){
 const doc=root.ownerDocument,win=doc.defaultView;
 const el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const button=(label,fn)=>{const b=el("button",label);b.type="button";b.onclick=fn;return b;};
 const header=el("header"),title=el("strong"),status=el("span"),actions=el("div"),body=el("div"),notice=el("p");
 root.classList.add("remote-access");header.className="remote-access-header";actions.className="remote-access-actions";body.className="remote-access-body";notice.setAttribute("role","status");
 header.append(title,status);root.replaceChildren(header,actions,body,notice);
 let view=null,viewKey="",frame=null,frameLoaded=false,attempt=null,frameGrant=null,observer=null,mode=null,disposed=false,last;
 const url=new URL(teamviewerUrl,doc.baseURI);
 if(url.origin!==win.location.origin)throw Error("TeamViewer doit être distribué localement");
 function show(r){notice.textContent=r?.status==="ok"?"":messages[r?.code]??r?.message??r?.code??"";}
 function clear(){
  if(attempt)controller.cancelTeamViewer(attempt);
  observer?.disconnect();observer=null;view?.destroy();view=null;frame?.remove();frame=null;frameLoaded=false;frameGrant=null;attempt=null;activeGrant=null;body.replaceChildren();viewKey="";
 }
 function fit(){
  try{const p=frame?.contentDocument?.querySelector(".preview");if(p&&frameLoaded)frame.style.height=Math.ceil(p.getBoundingClientRect().height+2)+"px";}catch{/* Origine vérifiée lors du message. */}
 }
 function onMessage(e){
  if(disposed||!frame||!frameLoaded||e.source!==frame.contentWindow||e.origin!==url.origin||!attempt||!last?.authorized||!last.networkAvailable||last.assetId!==assetId)return;
  if(e.data?.type==="teamviewer:rejected"){
   if(["partner_id_rejected","credential_rejected"].includes(e.data.code))controller.recordInterfaceOutcome?.(assetId,"teamviewer",e.data.code,attempt);
   return;
  }
  if(e.data?.type!=="teamviewer:connected")return;
  // Le succès reste émis uniquement après validation des deux saisies.
  // La tentative est invalidée au changement de fenêtre ou de disponibilité.
  const a=attempt,grant=activeGrant; if(!grant||grant.attempt!==a)return;
  const r=controller.connectTeamViewer(a,grant.partnerId,grant.password);show(r);
  if(r.status!=="ok"){clear();render(controller.observe());}
 }
 // An iframe reloads when its root is adopted by another document.
 let messageWindow=win;
 let activeGrant=null;
 function mountTeamViewer(){
  const next=el("iframe");frame=next;next.title="TeamViewer";next.className="remote-teamviewer-frame";next.referrerPolicy="same-origin";
  next.addEventListener("load",()=>{
   if(disposed||frame!==next)return;
   observer?.disconnect();
   messageWindow.removeEventListener("message",onMessage);
   messageWindow=next.ownerDocument.defaultView;
   messageWindow.addEventListener("message",onMessage);
   frameLoaded=true;frameGrant=null;updateTeamViewer();fit();
   try{const p=next.contentDocument?.querySelector(".preview");if(p&&win.ResizeObserver){observer=new win.ResizeObserver(fit);observer.observe(p);}}catch{}
  });
  next.src=url.href;body.append(next);
 }
 // Intercepter la transmission du grant dans l'adaptateur lui-même, sans
 // modifier le protocole ou les sources du composant historique.
 function updateTeamViewer(){
  if(!frameLoaded||!frame)return;
  const key=String(last.authorized)+":"+String(last.networkAvailable)+":"+String(last.userSessionAvailable);
  if(frameGrant===key)return;
  activeGrant=null;
  if(attempt)controller.cancelTeamViewer(attempt);
  attempt=null;frameGrant=key;
  const r=last.authorized&&last.networkAvailable&&last.userSessionAvailable?controller.beginTeamViewer(assetId):null;
  if(r?.status==="ok"){activeGrant=r;attempt=r.attempt;}
  const data={type:"teamviewer:authorization",allowed:!!attempt,partnerId:attempt?r.partnerId:"",password:attempt?r.password:""};
  if(typeof messageWindow.postToHostedFrame!=="function")frame.contentWindow.postMessage(data,url.origin);
  else messageWindow.postToHostedFrame(frame,data,url.origin);
  if(last.authorized&&!last.userSessionAvailable)notice.textContent=messages.user_session_unavailable;
  else if(last.authorized&&!last.networkAvailable)notice.textContent=messages.network_unavailable;
  else if(r&&r.status!=="ok")show(r);else notice.textContent="";
 }
 function mountRds(){
  const form=el("form"),box=el("section"),legend=el("h3","Connexion Bureau à distance"),computer=el("input"),password=el("input");
  box.className="remote-rds-window";computer.value=last.name;computer.readOnly=true;
  password.name="rds-password";password.type="password";password.inputMode="numeric";password.autocomplete="off";password.required=true;
  const label=(text,node)=>{const l=el("label",text);l.append(node);return l;};
  const accounts=last.rdsAccounts;
  const picker=searchAccounts?rdsPicker(root.ownerDocument,accounts):null;
  const account=picker?.input??el("select");
  if(!picker){
   account.name="rds-account";
   account.required=true;
   account.append(new Option("Sélectionner un compte",""),...accounts.map(a=>new Option((a.kind==="domain"?"Domaine : ":"Local : ")+a.login,a.id)));
  }
  const user=picker?picker.root:label("Nom d’utilisateur",account);
  if(picker){
   const caption=el("label","Nom d’utilisateur");
   caption.htmlFor=account.id;
   user.prepend(caption);
  }
  const submit=el("button","Connexion");submit.type="submit";
  form.append(label("Ordinateur",computer),user,label("Mot de passe fictif",password),submit,button("Annuler",()=>{controller.recordInterfaceOutcome?.(assetId,"rds","cancelled");mode=null;clear();render(controller.observe());}));
  form.onsubmit=e=>{e.preventDefault();const accountId=picker?picker.resolve():account.value;if(!accountId)return;const raw=password.value;password.value="";if(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw))){controller.recordInterfaceOutcome?.(assetId,"rds","credential_rejected");show({code:"credential_rejected"});return;}show(controller.openRds(assetId,accountId,Number(raw)));};
  box.append(legend,form);body.append(box);
 }
 function render(rows){
  if(disposed)return;const t=rows.find(x=>x.assetId===assetId);if(!t){clear();status.textContent="Cible indisponible";return;}
  last=t;title.textContent=t.name;status.textContent=t.state==="connected"?"Connecté":t.state==="suspended"?"Connexion suspendue":t.poweredOn?"Déconnecté":"Éteint";
  root.dataset.state=t.state;actions.replaceChildren();
  if(t.state!=="closed"){
   actions.append(button("Déconnecter",()=>{mode=null;show(controller.close(assetId));}));
   if(t.canRestart)actions.append(button("Redémarrer",()=>show(controller.restart(assetId))));
  }else{
   for(const m of t.modes)actions.append(button(({teamviewer:"TeamViewer",rds:"Bureau à distance",local:"Sur place"})[m],()=>{
    notice.textContent="";if(m==="local"){show(controller.openLocal(assetId));return;}mode=m;clear();render(controller.observe());
   }));
  }
  if(t.localPowerAllowed&&(t.mode==="local"||t.state==="closed"&&!t.poweredOn))actions.append(button(t.poweredOn?"Éteindre sur place":"Allumer sur place",()=>show(controller.setLocalPower(assetId,!t.poweredOn))));
  if(t.state==="connected"){
   const key="desktop:"+t.mode+":"+t.sessionId;
   if(viewKey===key)return;clear();viewKey=key;notice.textContent="";
   const scoped=controller.scopedAssembly(assetId);
   if(scoped)view=mountDesktop({root:body,assembly:scoped,assetId,commandId,identityEnabled:true,fixedSessionId:t.sessionId,remote:t.mode!=="local",applications});
  }else if(t.state==="suspended"){
   if(viewKey!=="suspended"){clear();viewKey="suspended";body.append(el("p","Connexion interrompue. En attente de la disponibilité de l’équipement."));}notice.textContent=t.reason??"";
  }else{
   if(mode==="teamviewer"&&t.modes.includes(mode)){
    const key="teamviewer:"+t.authorized+":"+t.networkAvailable+":"+t.userSessionAvailable;
    if(viewKey!==key){clear();viewKey=key;mountTeamViewer();}
    updateTeamViewer();
   }else if(mode==="rds"&&t.modes.includes(mode)){
    // Recalcul des comptes au changement d'habilitation sans conserver de secret.
    const key="rds:"+JSON.stringify(t.rdsAccounts);
    if(viewKey!==key){clear();viewKey=key;mountRds();}
   }else if(viewKey!=="idle"){clear();viewKey="idle";body.append(el("p","Choisir un mode d’intervention."));}
  }
 }

 const unsub=controller.subscribe(render);
 return {destroy(){disposed=true;unsub();messageWindow.removeEventListener("message",onMessage);clear();root.replaceChildren();root.classList.remove("remote-access");}};
}
