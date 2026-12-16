/* A4.2 : contexte utilisateur du poste, sessions et profils natifs. */
export function mountAssemblyIdentitySession({root,assembly,assetId,commandId,onSession=()=>{}}){
 const doc=root.ownerDocument,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const q=request=>assembly.query({type:"identity.query",request});
 const items=type=>q({type,machineId:type==="session.list"?assetId:undefined}).data?.items??[];
 const form=el("form"),account=el("select"),secret=el("input"),submit=el("button","Ouvrir la session"),sessions=el("select"),close=el("button","Fermer la session"),notice=el("p"),profile=el("p"),drives=el("ul");
 account.name="identity-account";secret.name="credential-revision";secret.type="password";secret.inputMode="numeric";secret.required=true;secret.autocomplete="off";sessions.name="identity-session";close.type="button";notice.setAttribute("role","status");
 const label=(title,node)=>{const l=el("label",title+" ");l.append(node);return l;};
 form.append(label("Compte",account),label("Code fictif (révision du secret)",secret),submit);
 root.replaceChildren(el("h3","Session Windows"),form,label("Session active",sessions),close,notice,profile,drives);
 let selected="",last=null;
 function refresh(){
  const asset=assembly.query({type:"asset.get",targetId:assetId}).asset;
  const all=items("account.list"),active=items("session.list").filter(s=>s.active);
  const old=account.value;
  account.replaceChildren(...all.filter(a=>a.kind==="domain"||a.ownerId===assetId).map(a=>new Option((a.kind==="domain"?"Domaine : ":"Local : ")+a.login,a.id)));
  if([...account.options].some(o=>o.value===old))account.value=old;
  if(!active.some(s=>s.id===selected))selected=active[0]?.id??"";
  sessions.replaceChildren(new Option("Aucune session",""),...active.map(s=>new Option(all.find(a=>a.id===s.accountId)?.displayName??s.accountId,s.id)));sessions.value=selected;
  const session=active.find(s=>s.id===selected)??null;
  const user=all.find(a=>a.id===session?.accountId);
  profile.textContent=session?"Profil : "+session.profileId:"Aucune session sélectionnée.";
  drives.replaceChildren(...(session?.mappedDrives??[]).map(d=>el("li",d.letter+":")));
  submit.disabled=!asset||asset.status!=="En service";close.disabled=!session||submit.disabled;
  const key=JSON.stringify(session?[session.id,user?.displayName??user?.login]:null);
  if(last!==key){last=key;onSession(session?{...session,label:user?.displayName??user?.login}:null);}
 }
 function command(request){const r=assembly.dispatch({commandVersion:1,id:commandId(),type:"identity.command",targetId:"identity",params:{request},expectedRevision:assembly.getSnapshot().revision});const result=r.status==="applied"?r.result:r;notice.textContent=result.code??result.message??"";notice.dataset.success=String(result.success===true);return result;}
 form.onsubmit=e=>{e.preventDefault();const raw=secret.value;secret.value="";if(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw))){notice.textContent="Code fictif invalide.";return;}const r=command({type:"session.open",params:{machineId:assetId,accountId:account.value,credentialRevision:Number(raw)}});if(r.success){selected=r.data.session.id;refresh();}};
 sessions.onchange=()=>{selected=sessions.value;refresh();};
 close.onclick=()=>{if(selected)command({type:"session.close",actorSessionId:selected,params:{sessionId:selected}});};
 const unsub=assembly.subscribe(refresh);refresh();
 return {destroy(){unsub();root.replaceChildren();}};
}
