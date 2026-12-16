/*
 * Client VPN nomade réutilisable, sans stockage local ni accès réseau réel.
 * Utilise le registre R2, le moteur VPN et, si fourni, le Core DNS existant.
 * Le composant conserve seulement l'état de session simulée.
 */
import {connectRemoteVpn,disconnectRemoteVpn,observeRemoteVpnPing,observeRemoteVpnPingName,validateRemoteVpnSession} from "./router-vpn-remote-v1.js";
const esc=value=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
export function mountRemoteVpnClient({root,registry,routerId,clientId,addresses,targetId,dnsEngine,dnsClientId,dnsAssetId,ipHost,networkSourceId,networkTargetId}={}){
 if(!root||!registry?.getAsset||(!ipHost&&typeof addresses!=="function"))throw Error("Client VPN : paramètres manquants");
 let session=null,message="VPN déconnecté",error=false;
 const router=()=>registry.getAsset(routerId);
 const running=()=>router()?.status==="En service";
 const active=()=>router()?.routerConfig?.remoteVpn?.enabled===true;
 const connected=()=>session?.connected===true;
 const check=()=>{
  if(ipHost){const old=session;session=ipHost.getSession(clientId);if(old&&!session){message="VPN coupé. Reconnecte le PC.";error=true;}return;}
  if(!connected())return;
  const valid=validateRemoteVpnSession(registry,session);
  if(!valid.success){
   session=null;
   message=valid.code==="account_revoked"?"Compte VPN bloqué ou supprimé. Session déconnectée.":"VPN coupé. Reconnecte le PC.";
   error=true;
  }
 };
 function render({clearPassword=false}={}){
  // Les formulaires sont reconstruits à chaque résultat : mémoriser les saisies.
  const prior=root.querySelector('form[data-vpn="connect"]');
  const values=prior?Object.fromEntries(["serverAddress","username","password"].map(
   name=>[name,prior.elements.namedItem(name)?.value??""])):null;
  check();
  root.innerHTML='<section class="r2d3-vpn-client" style="max-width:460px;width:100%;color:inherit">'+
   '<h3>Client VPN</h3>'+
   '<form data-vpn="connect" style="display:grid;grid-template-columns:1fr;gap:9px">'+
   '<label>Adresse du serveur VPN<input name="serverAddress" inputmode="decimal" placeholder="203.0.113.10" style="width:100%" required></label>'+
   '<label>Identifiant<input name="username" autocomplete="off" style="width:100%" required></label>'+
   '<label>Mot de passe<input name="password" type="password" autocomplete="off" style="width:100%" required></label>'+
   '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="submit">Se connecter</button>'+
   '<button type="button" data-vpn-action="disconnect">Se déconnecter</button></div></form>'+
   '<p>État : <strong>'+ (connected()?(ipHost?.getStatus&&!ipHost.getStatus(clientId).connected?"Interrompu (adresse réservée)":"Connecté"):"Déconnecté")+'</strong></p>'+
   '<p>IPv4 VPN : <strong>'+esc(connected()?session.vpnAddress:"Aucune")+'</strong></p>'+
   '<p>DNS reçu : <strong>'+esc(connected()?((session.dnsServers??(session.dnsServer?[session.dnsServer]:[])).join(" / ")||"Aucun"):"Aucun")+'</strong></p>'+
   (targetId?'<form data-vpn="ping" style="display:grid;gap:8px">'+
    '<label>Machine à tester<select name="mode"><option value="ipv4">Par adresse IPv4</option><option value="name">Par nom DNS</option></select></label>'+
    '<label>Nom DNS<input name="name" placeholder="srv-local.entreprise.test" style="width:100%"></label>'+
    '<button type="submit">Tester le ping</button></form>':'')+
   '<p role="status" style="color:'+(error?"#ba3636":"inherit")+'">'+esc(message)+'</p></section>';
  if(values){
   const form=root.querySelector('form[data-vpn="connect"]');
   for(const [name,value] of Object.entries(values)){
    form.elements.namedItem(name).value=(name==="password"&&clearPassword)?"":value;
   }
  }
 }
 const doConnect=e=>{
  e.preventDefault();const f=e.target.elements;
  const credentials={serverAddress:f.serverAddress.value.trim(),username:f.username.value.trim(),password:f.password.value};
  const result=ipHost?ipHost.connect({routerId,clientId,credentials}):connectRemoteVpn(registry,routerId,clientId,addresses(),credentials);
  if(result.success){if(!ipHost&&session)disconnectRemoteVpn(session);session=result.session;}
  message=result.success?"VPN connecté":result.message;error=!result.success;render({clearPassword:result.success});
 };
 const doPing=e=>{
  e.preventDefault();check();const f=e.target.elements;
  let result;
  if(ipHost){
   if(f.mode.value==="name"){
    const answer=dnsEngine?.query({type:"dns.resolve",sourceId:networkSourceId,name:f.name.value.trim()});
    result=answer?.found&&answer.address?ipHost.observe({sourceId:clientId,targetId,targetAddress:answer.address}):{success:false,reason:"Résolution DNS impossible ou destination incorrecte"};
   }else result=ipHost.observe({sourceId:clientId,targetId});
  }else result=f.mode.value==="name"?
   observeRemoteVpnPingName(registry,session,f.name.value.trim(),targetId,addresses(),{dnsEngine,dnsClientId,dnsAssetId}):
   observeRemoteVpnPing(registry,session,targetId,addresses());
  message=result.success?"Ping réussi"+(result.resolvedAddress?" : "+result.resolvedAddress:""):
   "Ping échoué : "+(result.message||result.reason||"réseau indisponible");
  error=!result.success;render();
 };
 const onSubmit=e=>{
  if(!root.contains(e.target))return;
  if(e.target.matches('form[data-vpn="connect"]'))doConnect(e);
  if(e.target.matches('form[data-vpn="ping"]'))doPing(e);
 };
 const onClick=e=>{
  if(!root.contains(e.target)||!e.target.closest('[data-vpn-action="disconnect"]'))return;
  if(ipHost){const r=ipHost.disconnect(clientId);if(r?.success===false){message=r.message??"Déconnexion refusée.";error=true;render();return;}session=null;}else session=disconnectRemoteVpn(session);message="VPN déconnecté";error=false;render();
 };
 root.addEventListener("submit",onSubmit);root.addEventListener("click",onClick);render();
 return {
  refresh:render,
  getSession:()=>{check();return session?{...session}:null;},
  disconnect(){if(ipHost){ipHost.disconnect(clientId);session=null;}else session=disconnectRemoteVpn(session);message="VPN déconnecté";error=false;render();},
  destroy(){root.removeEventListener("submit",onSubmit);root.removeEventListener("click",onClick);root.replaceChildren();}
 };
}

// Raccordement du client historique au bureau assemblé. Seul l'hôte possède
// les sessions, l'adresse virtuelle et les preuves de transport.
export function mountAssemblyVpnClient({root,assembly,assetId,commandId}){
 const doc=root.ownerDocument,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const router=el("select"),port=el("select"),protocol=el("select"),remotePort=el("input"),host=el("div"),options=el("div");
 options.className="park-fields";router.name="vpn-router";port.name="vpn-interface";protocol.name="vpn-protocol";remotePort.name="vpn-port";
 remotePort.type="number";remotePort.min=1;remotePort.max=65535;remotePort.inputMode="numeric";
 protocol.append(new Option("UDP","udp"),new Option("TCP","tcp"));
 const label=(title,node)=>{const l=el("label",title+" ");l.append(node);return l;};
 options.append(label("Service VPN",router),label("Interface réseau",port),label("Protocole",protocol),label("Port distant",remotePort));
 root.replaceChildren(options,host);
 const query=q=>assembly.query(q);
 const registry={getAsset:id=>query({type:"asset.get",targetId:id}).asset};
 const status=()=>query({type:"network.vpn.remote.status",clientId:assetId});
 const dispatch=(type,params)=>{const r=assembly.dispatch({commandVersion:1,id:commandId(),type,targetId:assetId,params,expectedRevision:assembly.getSnapshot().revision});return r.status==="applied"?{success:true,...r.result}:{success:false,code:r.code,message:r.message};};
 const choices=(control,items,placeholder)=>{const old=control.value;control.replaceChildren(new Option(placeholder,""),...items.map(([id,text])=>new Option(text,id)));control.value=items.some(([id])=>id===old)?old:items.length===1?items[0][0]:"";};
 function refreshChoices(){
  choices(router,query({type:"asset.list"}).assets.filter(a=>a.id!==assetId&&a.routerConfig?.remoteVpn).map(a=>[a.id,a.name]),"Choisir un service VPN");
  choices(port,(query({type:"network.interfaces",targetId:assetId}).interfaces??[]).filter(p=>["ethernet-rj45","ethernet-fibre","wifi","cellular"].includes(p.type)&&p.ipv4?.address).map(p=>[p.id,p.name+" · "+p.ipv4.address]),"Choisir une interface");
 }
 refreshChoices();
 const existing=status().session;
 if(existing&&[...router.options].some(o=>o.value===existing.routerId))router.value=existing.routerId;
 const entry=existing&&query({type:"network.vpn.tunnels"}).tunnels?.find(t=>t.sessionId===existing.sessionId);
 if(entry&&[...port.options].some(o=>o.value===entry.clientPortId))port.value=entry.clientPortId;
 const view=mountRemoteVpnClient({root:host,registry,routerId:router.value,clientId:assetId,
  ipHost:{
   getSession:()=>status().session??null,getStatus:status,
   connect:({credentials})=>dispatch("network.vpn.remote.connect",{routerId:router.value,clientPortId:port.value,...credentials,protocol:protocol.value,...(remotePort.value?{port:Number(remotePort.value)}:{})}),
   disconnect:()=>dispatch("network.vpn.remote.disconnect",{})
  }});
 function populateServer(){
  const cfg=registry.getAsset(router.value)?.routerConfig?.remoteVpn;
  const form=host.querySelector('form[data-vpn="connect"]');
  form.elements.serverAddress.value=cfg?(query({type:"network.interfaces",targetId:router.value}).interfaces??[]).find(p=>p.id===cfg.wanPortId)?.ipv4?.address??"":"";
  form.elements.username.value="";form.elements.password.value="";
  remotePort.value=cfg?.transport?.port??"";protocol.value=cfg?.transport?.protocol??"udp";
 }
 router.onchange=populateServer;populateServer();
 if(existing){const form=host.querySelector('form[data-vpn="connect"]');form.elements.serverAddress.value=existing.serverAddress;form.elements.username.value=existing.username;}
 let disposed=false;
 const unsubscribe=assembly.subscribe(()=>queueMicrotask(()=>{if(!disposed){refreshChoices();view.refresh();}}));
 return {destroy(){disposed=true;unsubscribe();view.destroy();root.replaceChildren();}};
}
