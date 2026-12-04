/* UI partagée : aucun annuaire, aucun calcul ACL, aucun stockage de secret. */
export function createLoginControl({authenticate,disconnect=()=>({success:true}),onChange=()=>{},idleMs=0,getIdentity,schedule=setTimeout,cancel=clearTimeout}={}){
 if(typeof authenticate!=="function"||typeof disconnect!=="function"||!Number.isFinite(idleMs)||idleMs<0)throw Error("Contrat de connexion invalide.");
 let identity=null,feedback="",success=false,timer=null,closed=false;
 const shared=typeof getIdentity==="function";
 if(shared&&idleMs!==0)throw Error("Session partagée sans temporisation locale requise.");
 function current(){const a=shared?getIdentity():identity;return a&&typeof a.accountId==="string"&&typeof a.label==="string"?{accountId:a.accountId,label:a.label}:null;}
 const snapshot=()=>{const active=current();return {identity:active,feedback:shared&&!active&&feedback==="Connexion réussie."?"":feedback,success:shared&&!active&&feedback==="Connexion réussie."?false:success};};
 function publish(){onChange(snapshot());}
 function clear(){if(timer!==null)cancel(timer);timer=null;}
 function touch(){clear();if(identity&&idleMs>0)timer=schedule(()=>logout("inactive"),idleMs);}
 function login(login,password){
  if(closed||current())return false;
  if(typeof login!=="string"||!login.trim()||typeof password!=="string"||!password){feedback="Identifiant et mot de passe requis.";success=false;publish();return false;}
  let r;try{r=authenticate({login:login.trim(),password});}catch{r=null;}
  if(r?.success===true&&typeof r.identity?.accountId==="string"&&r.identity.accountId&&typeof r.identity?.label==="string"&&r.identity.label){
   if(!shared)identity={accountId:r.identity.accountId,label:r.identity.label};success=true;feedback="Connexion réussie.";touch();publish();return true;
  }
  feedback="Connexion refusée.";success=false;publish();return false;
 }
 function logout(reason="manual"){
  if(shared&&closed)return false;
  clear();const previous=current();if(!previous)return false;
  identity=null;
  let r;try{r=disconnect({...previous},reason);}catch{r=null;}
  success=r?.success===true;feedback=success?(reason==="inactive"?"Déconnexion automatique.":"Déconnexion effectuée."):"Déconnexion locale effectuée ; fermeture distante non confirmée.";
  publish();return success;
 }
 function destroy(){if(closed)return;closed=true;if(!shared)logout("destroy");clear();}
 return {login,logout,touch,snapshot,destroy};
}
export function mountIdentityLogin({root,title="Connexion utilisateur",...options}={}){
 if(!root?.ownerDocument||!root.addEventListener)throw Error("Interface de connexion indisponible.");
 const doc=root.ownerDocument;
 root.innerHTML='<section class="identity-login"><h3 data-login-title></h3><form data-login-form><label>Identifiant<input name="login" required autocomplete="off"></label><label>Mot de passe<input name="password" type="password" required autocomplete="off"></label><button type="submit">Se connecter</button></form><div data-login-connected hidden><strong data-login-user></strong><button type="button" data-login-logout>Se déconnecter</button></div><p data-login-status role="status" aria-live="polite"></p></section>';
 const get=s=>root.querySelector(s),form=get("[data-login-form]"),connected=get("[data-login-connected]"),login=form.elements.namedItem("login"),password=form.elements.namedItem("password");
 get("[data-login-title]").textContent=title;
 const external=options.onChange;
 function render(state){form.hidden=!!state.identity;connected.hidden=!state.identity;get("[data-login-user]").textContent=state.identity?.label??"";const status=get("[data-login-status]");status.textContent=state.feedback;status.dataset.success=String(state.success);external?.(state);}
 const control=createLoginControl({...options,onChange:render});
 function submit(e){e.preventDefault();const user=login.value,secret=password.value;password.value="";if(control.login(user,secret))login.value="";else password.focus();}
 function logout(){login.value="";password.value="";control.logout();login.focus();}
 function activity(){control.touch();}
 form.addEventListener("submit",submit);get("[data-login-logout]").addEventListener("click",logout);root.addEventListener("pointerdown",activity);root.addEventListener("keydown",activity);
 if(typeof options.getIdentity==="function")render(control.snapshot());
 return {snapshot:control.snapshot,touch:control.touch,logout,refresh(){render(control.snapshot());},destroy(){control.destroy();form.removeEventListener("submit",submit);get("[data-login-logout]").removeEventListener("click",logout);root.removeEventListener("pointerdown",activity);root.removeEventListener("keydown",activity);root.replaceChildren();}};
}
