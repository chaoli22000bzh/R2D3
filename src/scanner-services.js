import {feederChoices,feederChange} from "./scanner-feeders.js?v=1";
import {parseSmbUnc} from "./smb-scan-client-v1.js";
import {mountDeviceJournal} from "./device-journal-v1.js";
import {mountPrinterAdmin} from "./printer-admin-ui-v1.js";

const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const choices=(values,current)=>values.map(v=>'<option value="'+esc(v)+'"'+(v===current?' selected':'')+'>'+esc(v)+'</option>').join("");

// La navigation du parc pilote les trois vues, sans seconde interface d'acquisition.
export function mountServiceConsole({root,registry,id,spool,getAttempts,...clients}){
 root.innerHTML=`<div class="mfc-admin">
  <section data-mfc-section="printing"></section>
  <section data-mfc-section="scanner" hidden></section>
  <section data-mfc-section="journal" hidden></section>
 </div>`;
 const section=key=>root.querySelector('[data-mfc-section="'+key+'"]');
 const printer=mountPrinterAdmin({root:section("printing"),registry,printerAssetId:id,sharedSpool:spool});
 const journal=mountDeviceJournal({root:section("journal"),showAuthor:true,getEntries:()=>[
  ...printer.getJournal(),...getAttempts().map(a=>({
   timestamp:a.timestamp??null,function:"scan",
   destination:({usb_key:"USB",smb:"SMB",smtp:"SMTP",cloud:"Cloud"})[a.destination],
   document:a.document,success:a.status==="termine",code:a.code,message:a.message,author:a.author?.label
  }))
 ]});
 const services=mountScannerServices({root:section("scanner"),registry,id,...clients});
 services.refresh();
 return {
  select(key){
   for(const panel of root.querySelectorAll("[data-mfc-section]"))panel.hidden=panel.dataset.mfcSection!==key;
   if(key==="journal")journal.refresh();
   if(key==="printing")printer.refresh();
   if(key==="scanner")services.refresh();
  },
  refresh(){
   printer.refresh();services.refresh();
   if(!section("journal").hidden)journal.refresh();
  },
  destroy(){services.destroy();journal.destroy();printer.destroy();root.replaceChildren();}
 };
}

function scannerFields(c){
 const select=(field,label,values,current)=>`<label>${label}<select name="${field}">
  <option value="">Non renseigné</option>${choices(values,current)}</select></label>`;
 return '<div class="mfc-scanner-fields">'+
  select("type","Type",["À plat","Défilement","Mixte"],c.type)+
  '<label>ADF (feuilles)<input name="adfFeuilles" type="number" min="0" step="1" value="'+esc(c.adfFeuilles)+'" placeholder="Non renseigné"></label>'+
  select("rectoVerso","Recto verso",["Oui","Non"],c.rectoVerso==null?"":c.rectoVerso?"Oui":"Non")+
  select("resolution","Résolution",["300 dpi","600 dpi","1200 dpi"],c.resolution)+
  select("format","Format",["A4","A3","A4 et A3"],c.format)+'</div>';
}

export function validSmtpHost(value){
 if(typeof value!=="string"||!value||value.length>253)return false;
 const labels=value.split('.');
 // Une adresse numérique incorrecte ne doit jamais être relue comme un nom DNS.
 if(/^[0-9.]+$/.test(value)){
  return labels.length===4 && labels.every(n=>/^(0|[1-9][0-9]{0,2})$/.test(n)&&Number(n)<=255);
 }
 return labels.every(n=>/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(n));
}

function serviceIcon(k){
 const paths={scan:'M3 13h18v7H3zM4 10l14-7 2 4M7 16h1m4 0h5',folder:'M2 5h8l2 3h10v12H2zM2 10h20',lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',cloud:'M7 19a5 5 0 1 1 1-10 7 7 0 0 1 13 3 4 4 0 0 1-1 7z',mail:'M2 5h20v14H2zM2 6l10 8L22 6',layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',};
 return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
}

const scannerIllustration=`<svg viewBox="0 0 200 195" aria-label="Multifonction" role="img">
<defs><linearGradient id="face" x2="0.5" y2="1"><stop stop-color="#fdfefe"/><stop offset="1" stop-color="#c1ccd7"/></linearGradient><linearGradient id="side" x2="0.8" y2=".6"><stop stop-color="#a1b2c4"/><stop offset="1" stop-color="#77899d"/></linearGradient><linearGradient id="black" x2=".4" y2="1"><stop stop-color="#49596b"/><stop offset="1" stop-color="#182637"/></linearGradient></defs>
<ellipse cx="103" cy="174" rx="85" ry="12" fill="#132440" opacity=".14"/>
<g stroke="#6b7989" stroke-width=".75" stroke-linejoin="round"><path fill="#313c4b" d="M37 152l102 14 29-19v9l-29 22-102-13z"/>
<path fill="url(#side)" d="M141 66l34-16-2 104-34 22z"/><path fill="url(#face)" d="M28 54l113 12-2 110-111-15z"/>
<path fill="url(#black)" d="M28 62l114 12-1 35-113-13z"/><path fill="#18202c" d="M32 68l79 8v22L32 89z"/><path fill="#99abba" d="M32 92l17-8 63 8-7 8z"/>
<path fill="url(#face)" d="M24 49l117 10v16L24 63z"/><path fill="url(#side)" d="M141 59l35-17v17l-35 16z"/><path fill="#e1e9ee" d="M24 49l34-17 118 10-35 17z"/>
<g data-feeder><path fill="#192635" d="M34 46l31-16 98 9-28 15z"/>
<path fill="url(#face)" d="M32 32l50 4 15 10 39 4v6L32 46z"/><path fill="#f3f6fa" d="M32 32l29-15 51 3-30 16z"/><path fill="#94a7ba" d="M82 36l30-16 16 11-31 15z"/>
<path fill="#b9c9d6" d="M91 32l60-10 15 8-59 13z"/><path fill="#fcfdff" d="M92 29l53-12 20 7-63 13z"/>
</g><path fill="#2b3847" d="M97 61l49 5-7 26-51-6z"/><path fill="#9fc3e5" d="M99 64l43 5-6 19-44-5z"/><path fill="#0d4f99" d="M99 64l43 5-1 5-44-5z"/>
<path fill="none" stroke="#7192b5" stroke-width="4" d="M99 75l31 3m-33 2 25 3"/>
<path fill="none" d="M28 115l112 14M28 137l112 15m-1-23 35-21m-35 44 34-21"/>
<path stroke="#56687b" stroke-width="3" d="M65 124l30 4m-30 19 30 4"/>
<path stroke="#516578" d="M149 93l17-9m-17 12 17-9m-17 12 17-9m-17 12 17-9"/>
<path fill="#3c82dd" stroke="#2365bf" d="M29 109l13 2v3l-13-2z"/>
</g></svg>`;

let serviceNumber=0;
// Les quatre panneaux restent montés. Les champs non validés appartiennent à
// cette fenêtre uniquement, les sessions et configurations au coordinateur.
function mountScannerServices({root,registry,id,sharedSmtp,sharedSmb,smbClient,cloudClient,
 mountIdentityLogin,permits,showSheet,cloudUrl=""}){
 const get=s=>root.querySelector(s),asset=()=>registry.getAsset(id);
 const allowed=type=>permits?.(type,id)===true;
 const title=(icon,text)=>`<h2>${serviceIcon(icon)}${text}</h2>`;
 const row=(label,value)=>`<div class="svc-line"><span>${label}</span><b>${esc(value||"Non renseigné")}</b></div>`;
 const tabs=[["scanner","Scanner intégré","scan"],["smb","Dossier réseau (SMB)","folder"],
  ["smtp","Messagerie (SMTP)","mail"],["cloud","Cloud","cloud"]];
 const uid="svc-"+(++serviceNumber)+"-";
 root.classList.add("pw-services");
 root.innerHTML=`<div role="tablist" aria-label="Services du scanner"></div>
  <div data-service="scanner" class="svc-grid"></div>
  <div data-service="smb" class="svc-grid">
   <article>${title("folder","Destinations SMB")}
    <form data-path><label>Chemin réseau SMB<input name="path" required maxlength="160" autocomplete="off" placeholder="\\\\\\\\serveur\\\\partage"></label>
    <div class="svc-actions"><span role="status"></span><button>Ajouter</button></div></form><ul></ul>
   </article><article data-account="smb"></article>
  </div>
  <div data-service="smtp"><form data-mail>
   <div class="svc-grid"><article>${title("mail","Serveur d’envoi")}
    <label>Adresse de l’expéditeur<input name="email" type="email" required></label>
    <label>Serveur SMTP<input required name="host" autocomplete="off" spellcheck="false"></label>
    <div class="svc-pair"><label>Port<input type="number" min="1" max="65535" required name="port"></label>
    <label>Sécurité<select name="security"><option value="starttls">STARTTLS</option><option value="ssl">SSL</option><option value="none">Aucune</option></select></label></div>
   </article><article>${title("lock","Authentification SMTP")}
    <label>Identifiant<input name="username" required autocomplete="off"></label>
    <label>Mot de passe<input type="password" name="password" autocomplete="new-password"></label>
    <small>Le mot de passe enregistré reste inchangé si le champ est vide.</small>
   </article></div>
   <div class="svc-actions"><span role="status"></span><button type="button">Annuler</button><button>Enregistrer</button></div>
  </form></div>
  <div data-service="cloud" class="svc-grid"><article>${title("cloud","Stockage Cloud")}
   <label>URL HTTPS<input type="url" required data-cloud-url autocomplete="off"></label>
   ${row("Connecteur","R2D3")}${row("Protocole","HTTPS")}${row("Session","Non connectée")}
  </article><article data-account="cloud"></article></div>
  <dialog></dialog>`;
 const nav=get('[role="tablist"]'),dialog=get("dialog");
 // La fiche est accessible depuis le bandeau même lorsque Services est masqué.
 const sheetHost=document.createElement("div");
 sheetHost.className="pw-services mfc-admin";
 sheetHost.append(dialog);
 root.closest(".pw").append(sheetHost);
 function select(index){
  tabs.forEach(([key],i)=>{
   const button=nav.children[i];
   button.tabIndex=i===index?0:-1;
   button.setAttribute("aria-selected",String(i===index));
   get("[data-service="+key+"]").hidden=i!==index;
  });
 }
 tabs.forEach(([key,label,icon],i)=>{
  const panel=get("[data-service="+key+"]"),button=document.createElement("button");
  panel.id=uid+key;panel.setAttribute("role","tabpanel");
  button.type="button";button.id=panel.id+"-tab";button.setAttribute("role","tab");
  panel.setAttribute("aria-labelledby",button.id);button.setAttribute("aria-controls",panel.id);
  button.innerHTML=serviceIcon(icon)+label;
  button.onclick=()=>select(i);
  button.onkeydown=e=>{
   const n=tabs.length,j={ArrowLeft:(i+n-1)%n,ArrowRight:(i+1)%n,Home:0,End:n-1}[e.key];
   if(j!==undefined){e.preventDefault();select(j);nav.children[j].focus();}
  };
  nav.append(button);
 });
 select(0);
 function specs(a){
  const c=a.scanner;
  if(!c)return "Scanner absent.";
  return row("Type",c.type==="Mixte"?"Mixte · Vitre et chargeur":c.type)+
   row("Chargeur automatique",c.type==="À plat"?"Aucun":c.adfFeuilles==null?"":c.adfFeuilles===0?"Aucun":c.adfFeuilles+" feuilles")+
   row("Recto verso",c.rectoVerso==null?"":c.rectoVerso?"Oui":"Non")+row("Résolution",c.resolution)+row("Formats",c.format);
 }
 function hardware(){
  const a=asset(),panel=get("[data-service=scanner]");
  panel.innerHTML=`<article>${title("scan","Scanner intégré")}<figure>${scannerIllustration.replaceAll("id=\"",`id="${uid}`).replaceAll("url(#","url(#"+uid)}
   <figcaption><small>${esc(a.manufacturer)}</small><b>${esc(a.model)}</b><span>${esc(a.status)}</span></figcaption></figure>
   ${row("Équipement",a.name)}${row("N° de série",a.serialNumber)}</article>
   <article>${title("layers","Capacités de numérisation")}${specs(a)}</article>`;
  if(a.scanner?.type==="À plat"||!a.scanner?.adfFeuilles)panel.querySelector("[data-feeder]").remove();
 }
 function ask(body,accept,act){
  dialog.innerHTML=`<form>${body}<div class="svc-actions"><span role="status"></span><button type="button">${act?"Annuler":"Fermer"}</button>${act?"<button>"+accept+"</button>":""}</div></form>`;
  dialog.querySelector("button").onclick=()=>dialog.close();
  dialog.querySelector("form").onsubmit=e=>{
   e.preventDefault();
   const r=act?.(e.target);
   if(r&&!r.success)dialog.querySelector("span[role=status]").textContent=r.message||"Modification refusée.";
   else dialog.close();
  };
  dialog.showModal();
 }
 showSheet(()=>{
  const a=asset(),c=a.scanner;
  const header=`<h2>Fiche équipement · ${esc(a.name)}</h2><p>${esc(a.model)} · ${esc(a.serialNumber)}</p>`;
  if(!c||!allowed("component.update"))return ask(header+specs(a)+"<p>Lecture seule</p>");
  const options=feederChoices(a);
  if(options){
   const menu=options.map(([key,label])=>`<option value="${key}">${esc(label)}</option>`).join("");
   ask(header+'<label>Chargeur installé<select name="feeder">'+menu+'</select></label>'+
    row("Recto verso",c.rectoVerso==null?"":c.rectoVerso?"Oui":"Non")+row("Résolution",c.resolution)+row("Formats",c.format),
    "Enregistrer",form=>{
     if(!allowed("component.update"))return {success:false};
     if(!form.elements.feeder.value)return;
     const live=asset();
     if(JSON.stringify(live.scanner)!==JSON.stringify(c))return {success:false,message:"La fiche a changé. Rouvrez-la."};
     const data=feederChange(live,form.elements.feeder.value);
     if(!data)return {success:false};
     return registry.updateAssetComponent(id,"scanner",c.id,data);
    });
   return;
  }
  ask(header+scannerFields(c),"Enregistrer",form=>{
   if(!allowed("component.update"))return {success:false};
   const data=Object.fromEntries(new FormData(form));
   data.adfFeuilles=data.adfFeuilles===""?null:Number(data.adfFeuilles);
   data.rectoVerso=data.rectoVerso===""?null:data.rectoVerso==="Oui";
   const r=registry.updateAssetComponent(id,"scanner",c.id,data);
   if(r.success)hardware();
   return r;
  });
 });
 const mail=get("[data-mail]"),host=mail.elements.host,undo=mail.querySelector("button"),save=mail.querySelector("button:last-child");
 const keys=["email","host","port","security","username"];
 let initial=null;
 const dirty=()=>!!mail.elements.password.value||keys.some(k=>mail.elements[k].value!==initial[k]);
 function validate(){
  const editable=allowed("scan.smtp.configure");
  for(const key of [...keys,"password"])mail.elements[key].disabled=!editable;
  const valid=validSmtpHost(host.value);
  const reason=valid?"":host.value?"Nom de serveur ou adresse IPv4 non valide.":"Serveur SMTP requis.";
  host.setCustomValidity(reason);host.setAttribute("aria-invalid",String(!valid));
  mail.querySelector("[role=status]").textContent=reason;
  undo.disabled=!editable||!dirty();
  save.disabled=undo.disabled||!valid||!mail.checkValidity()||!mail.elements.username.value.trim();
 }
 function loadMail(config=sharedSmtp.getConfig()){
  for(const key of keys)mail.elements[key].value=config[key];
  initial=Object.fromEntries(keys.map(k=>[k,mail.elements[k].value]));
  const secret=mail.elements.password;
  secret.value="";secret.required=!config.password;secret.placeholder=config.password?"Inchangé":"";
  validate();
 }
 mail.oninput=validate;undo.onclick=()=>loadMail();
 mail.onsubmit=e=>{
  e.preventDefault();validate();if(save.disabled)return;
  const data=Object.fromEntries(new FormData(mail));
  const live=sharedSmtp.getConfig();
  if(keys.some(k=>String(live[k])!==initial[k])){
   mail.querySelector("[role=status]").textContent="Configuration modifiée. Annulez pour recharger.";return;
  }
  data.password=data.password||live.password;
  data.username=data.username.trim();
  const r=sharedSmtp.configure(data);
  if(r.success)loadMail();
  mail.querySelector("[role=status]").textContent=r.success?"Configuration SMTP enregistrée.":"Configuration refusée.";
 };
 const pathForm=get("[data-path]"),path=pathForm.elements.path,list=get("ul"),feedback=pathForm.querySelector("span");
 function validatePath(){
  path.disabled=!allowed("scan.smb.configure");
  pathForm.querySelector("button").disabled=path.disabled||!path.value;
 }
 path.oninput=validatePath;
 function configure(paths,message){
  if(!allowed("scan.smb.configure"))return {success:false};
  const r=sharedSmb.configure(paths);
  feedback.textContent=r.success?message:"Modification refusée.";
  if(r.success)refreshSmb();
  return r;
 }
 pathForm.onsubmit=e=>{
  e.preventDefault();
  if(!allowed("scan.smb.configure"))return;
  const paths=sharedSmb.getConfig();
  if(!parseSmbUnc(path.value))feedback.textContent="Chemin UNC invalide.";
  else if(paths.some(p=>p.toLowerCase()===path.value.toLowerCase()))feedback.textContent="Destination déjà enregistrée.";
  else if(configure([...paths,path.value],"Destination ajoutée.").success){path.value="";validatePath();}
 };
 const url=get("[data-cloud-url]");
 url.value=cloudUrl;
 const logins=[];
 function login(kind,client){
  const slot=get("[data-account="+kind+"]");
  if(!client||!mountIdentityLogin){slot.textContent="Connexion indisponible.";return;}
  const cloud=kind==="cloud";
  const prefix=cloud?"cloud.":"scan.smb.";
  const controller=mountIdentityLogin({root:slot,idleMs:0,getIdentity:()=>client.getIdentity(),
   authenticate:credentials=>!allowed(prefix+"authenticate")?{success:false}:cloud?client.authenticate({...credentials,url:url.value}):
    client.authenticate(credentials,sharedSmb.getConfig(),slot.querySelector("select").value),
   disconnect:()=>allowed(prefix+"disconnect")?client.disconnect():{success:false},onChange:state=>{
    slot.querySelector("[data-login-logout]").disabled=!allowed(prefix+"disconnect");
    if(cloud){
     url.disabled=!!state.identity||!allowed(prefix+"authenticate");
     get("[data-service=cloud] .svc-line:last-child b").textContent=state.identity?"Connectée":"Non connectée";
    }
   }});
  const form=slot.querySelector("form");
  form.addEventListener("submit",()=>ready());
  if(!cloud)form.insertAdjacentHTML("afterbegin",'<label>Serveur<select required data-smb-server></select></label>');
  slot.querySelector("h3").insertAdjacentHTML("afterbegin",serviceIcon("lock"));
  function ready(){
   const enabled=allowed(prefix+"authenticate");
   for(const input of form.querySelectorAll("input,select"))input.disabled=!enabled;
   let valid=true;
   if(cloud){
    try{const u=new URL(url.value);valid=u.protocol==="https:"&&!u.username&&!u.password;}catch{valid=false;}
    url.setCustomValidity(valid?"":"URL HTTPS requise.");
   }
   form.querySelector("button").disabled=!enabled||!valid||!form.checkValidity()||!form.elements.login.value.trim();
  }
  form.addEventListener("submit",e=>{
   ready();if(form.querySelector("button").disabled){e.preventDefault();e.stopImmediatePropagation();}
  },true);
  form.oninput=ready;if(cloud)url.oninput=ready;
  logins.push({controller,ready});
 }
 login("cloud",cloudClient);login("smb",smbClient);
 function refreshSmb(){
  validatePath();
  const paths=sharedSmb.getConfig();
  list.replaceChildren();
  for(const p of paths){
   const li=document.createElement("li");
   li.innerHTML=serviceIcon("folder")+"<span>"+esc(p)+'</span><button type="button">Supprimer</button>';
   const b=li.querySelector("button");b.disabled=!allowed("scan.smb.configure");
   b.setAttribute("aria-label","Supprimer "+p);
   b.onclick=()=>ask("<h2>Supprimer la destination ?</h2><p>"+esc(p)+"</p>","Supprimer",
    ()=>configure(sharedSmb.getConfig().filter(v=>v!==p),"Destination supprimée."));
   list.append(li);
  }
  if(!paths.length)list.textContent="Aucune destination.";
  const server=get("[data-smb-server]");
  if(server){
   const old=server.value,servers=[...new Map(paths.map(p=>parseSmbUnc(p)?.server).filter(Boolean).map(s=>[s.toLowerCase(),s])).values()];
   server.replaceChildren(new Option("Choisir un serveur",""),...servers.map(s=>new Option(s,s)));
   if(servers.includes(old))server.value=old;
  }
 }
 for(const [key,service] of [["smtp",sharedSmtp],["smb",sharedSmb],["cloud",cloudClient]]){
  if(!service)get("[data-service="+key+"]").textContent="Service non configuré.";
 }
 return {refresh(){
  hardware();
  if(sharedSmtp&&(!initial||!dirty())){
   const live=sharedSmtp.getConfig();
   if(!initial||keys.some(k=>live[k]!==initial[k]))loadMail(live);
  }
  if(sharedSmtp&&initial&&mail.elements.host.disabled===allowed("scan.smtp.configure"))validate();
  if(sharedSmb)refreshSmb();
  for(const l of logins){l.controller.refresh();l.ready();}
 },destroy(){dialog.close();sheetHost.remove();for(const l of logins)l.controller.destroy();}};
}
