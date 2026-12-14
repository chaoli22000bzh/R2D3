/* Console de configuration enseignant : raccordements explicites aux
 * interfaces du registre, aucun compte de démonstration ni succès simulé. */
import {confirmC2} from "./c2-modal-v1.js";
export function mountServiceAuthoring({root,assembly,bank,canConfigure,onConfigured}){
 const doc=root.ownerDocument,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const q=request=>assembly.query({type:"identity.query",request});
 const ops=[["identity.machine.add","Raccorder un poste, serveur ou MFC à Identity Access"],["identity.domain.create","Créer le domaine et son administrateur initial"],["identity.domain.join","Préparer une machine membre du domaine"],["identity.domain.controller.add","Ajouter un contrôleur de domaine"],["identity.smb.enable","Activer le service SMB"],["http.service.set","Démarrer ou arrêter le service HTTP"],["mail.domain.add","Créer un domaine de messagerie"],["mail.mailbox.create","Créer une boîte dans un domaine"],["mail.account.add","Créer un compte à paramètres personnalisés"],["mail.service.set","Démarrer ou arrêter un service de messagerie"],["mail.outlook.add","Installer Outlook sur un poste Identity Access"],["mail.client.add","Raccorder un client de messagerie"],["cloud.account.add","Créer un compte et un dossier Cloud"],["cloud.folder.add","Créer un dossier Cloud"],["cloud.account.setEnabled","Activer ou désactiver un compte Cloud"],["cloud.service.set","Démarrer ou arrêter le Cloud"],["cloud.client.add","Raccorder un client Cloud"]];
 const heading=el("h2","Configuration des services applicatifs"),notice=el("p");notice.setAttribute("role","status");
 const summary=el("section"),form=el("form");form.className="parc-block";
 const select=(name,choices)=>{const n=el("select");n.name=name;n.required=true;for(const [v,t] of choices)n.add(new Option(t,v));return n;};
 const label=(title,node)=>{const l=el("label",title+" ");l.append(node);return l;};
 const scope=select("service-scope",[["server","Serveurs"],["computer","Postes clients"],["mfc","Périphériques multifonctions"]]);
 const operationScopes={server:ops.map(([id])=>id).filter(id=>!["mail.outlook.add","mail.client.add","cloud.client.add"].includes(id)),computer:["identity.machine.add","identity.domain.join","mail.outlook.add","mail.client.add","cloud.client.add"],mfc:["identity.machine.add","mail.client.add","cloud.client.add"]};
 const action=select("type",ops.filter(([id])=>operationScopes.server.includes(id))),asset=select("assetId",[]),port=select("portId",[]),fields=el("div"),submit=el("button","Appliquer le raccordement");submit.type="submit";fields.className="park-fields";
 form.append(label("Nature du matériel",scope),label("Opération",action),label("Matériel",asset),label("Interface réseau",port),fields,submit);
 root.replaceChildren(heading,summary,form,notice);
 function textField(name,title,value="",secret=false){
  const n=el("input");n.name=name;n.value=value;n.required=true;n.type=secret?"password":"text";n.autocomplete="off";fields.append(label(title,n));return n;
 }
 function redrawSummary(){
  const defs=bank.serviceDefinitions(),assets=assembly.query({type:"asset.list"}).assets;
  const name=id=>assets.find(a=>a.id===id)?.name??id;
  summary.replaceChildren(el("h3","Raccordements existants"));
  const list=el("ul");
  for(const m of defs.identity?.machines??[])list.append(el("li","Identity Access · "+name(m.assetId)+" · "+m.kind));
  for(const s of defs.mail?.servers??[])list.append(el("li","Messagerie · "+name(s.assetId)+" · "+(assembly.query({type:"mail.server.overview",targetId:s.assetId}).accounts??[]).map(a=>a.email).join(", ")));
  for(const m of [...(defs.mail?.receivers??[]),...(defs.mail?.sources??[]),...(defs.mail?.outlookClients??[])])list.append(el("li","Client de messagerie · "+name(m.assetId)));
  for(const s of defs.cloud?.services??[])list.append(el("li","Cloud · "+name(s.assetId)+" · "+s.service.url+" · "+s.accounts.map(a=>a.login).join(", ")));
  for(const s of defs.cloud?.sources??[])list.append(el("li","Client Cloud · "+name(s.assetId)));
  if(!list.children.length)summary.append(el("p","Aucun service applicatif raccordé."));else summary.append(list);
 }
 function refreshPorts(){
  const old=port.value,mapping=assembly.query({type:"network.projection"}).mapping.filter(m=>m.assetId===asset.value&&!m.configurationDeferred&&["ethernet-rj45","ethernet-fibre","wifi","cellular"].includes(m.medium));
  const a=assembly.query({type:"asset.get",targetId:asset.value}).asset;
  port.replaceChildren(new Option("Choisir une interface",""),...mapping.map(m=>{const ip=assembly.query({type:"network.interfaces",targetId:m.assetId}).interfaces?.find(p=>p.id===m.portId)?.ipv4;return new Option((a?.ports.find(p=>p.id===m.portId)?.name??m.portId)+" · "+(ip?.address??"IPv4 non attribuée"),m.portId);}));
  if(mapping.some(m=>m.portId===old))port.value=old;else if(mapping.length===1)port.value=mapping[0].portId;
 }
 function refreshFields(){
  fields.replaceChildren();
  const a=assembly.query({type:"asset.get",targetId:asset.value}).asset,mfc=!!a?.scanner&&!!a?.printerConsumables;
  if(action.value==="identity.machine.add"&&!mfc){textField("login","Administrateur local","Administrateur");fields.append(el("p","Code fictif initial : 0."));}
  if(["identity.domain.create","identity.domain.join","identity.domain.controller.add"].includes(action.value))fields.append(el("p",action.value==="identity.domain.create"?"Le serveur doit être en service et disposer d’une adresse IPv4.":"La machine doit disposer d’une adresse IPv4 et pouvoir joindre un contrôleur AD DS."));
  if(action.value==="identity.domain.create"){textField("shortName","Nom court");textField("dnsName","Nom DNS");textField("login","Administrateur de domaine","admin");fields.append(el("p","Code fictif initial : 0."));}
  if(action.value==="mail.domain.add")textField("domain","Nom de domaine");
  if(action.value==="mail.mailbox.create"){
   const overview=assembly.query({type:"mail.server.overview",targetId:asset.value});
   const domain=select("domain",(overview.domains??[]).map(v=>[v,v]));fields.append(label("Domaine actif",domain));
   const email=textField("email","Adresse électronique");email.type="email";
   domain.onchange=()=>{email.value=email.value.split("@")[0]+"@"+domain.value;};
   if(domain.value)email.value="@"+domain.value;
   textField("password","Mot de passe fictif","",true);
   fields.append(label("Accès entrant",select("protocol",[["imap","IMAP"],["pop3","POP3"]])));
  }
  if(action.value==="http.service.set")fields.append(el("p","Le serveur doit être en service et disposer d’une adresse IPv4."));
  if(action.value==="mail.service.set")fields.append(label("Service",select("service",[["smtp","SMTP"],["imap","IMAP"],["pop3","POP3"],["m365","Microsoft 365"]])));
  if(["http.service.set","mail.service.set","cloud.service.set","cloud.account.setEnabled"].includes(action.value))fields.append(label("État",select("enabled",[["true","Actif"],["false","Arrêté / désactivé"]])));
  if(["cloud.folder.add","cloud.account.setEnabled"].includes(action.value)){
   const server=bank.serviceDefinitions().cloud?.services.find(s=>s.assetId===asset.value);
   fields.append(label("Compte",select("accountId",(server?.accounts??[]).map(a=>[a.id,a.login]))));
   if(action.value==="cloud.folder.add")textField("path","Nouveau dossier","/");
  }
  if(action.value==="mail.account.add"){
   textField("email","Adresse électronique");textField("password","Mot de passe fictif","",true);
   const p=select("protocol",[["imap","IMAP"],["pop3","POP3"],["m365","Microsoft 365"]]);fields.append(label("Protocole",p));
   textField("smtpHost","Serveur SMTP");const incoming=textField("incomingHost","Serveur entrant");
   p.onchange=()=>{incoming.required=p.value!=="m365";incoming.parentElement.hidden=p.value==="m365";};
  }
  if(action.value==="mail.client.add"&&!mfc){
   const accounts=(bank.serviceDefinitions().mail?.servers??[]).flatMap(s=>(assembly.query({type:"mail.server.overview",targetId:s.assetId}).accounts??[]).filter(a=>["imap","pop3"].includes(a.type)).map(a=>[a.email,a.email]));
   fields.append(label("Boîte de réception",select("email",[["","Choisir une boîte"],...accounts])));
  }
  if(action.value==="cloud.account.add"){textField("url","URL HTTPS");textField("login","Identifiant");textField("password","Mot de passe fictif","",true);textField("path","Dossier","/Numerisations");}
  submit.disabled=!canConfigure()||!asset.value;
 }
 function refreshAssets(){
  const old=asset.value,assets=assembly.query({type:"asset.list"}).assets,profiles=assembly.query({type:"profile.list"}).profiles;
  const rows=assets.filter(a=>{
   const p=profiles.find(p=>p.id===a.profileId),server=a.values?.type_ordinateur==="Serveur"||["Serveur DHCP","Serveur DNS"].includes(p?.name);
   const computer=p?.name==="Ordinateur"&&!["Serveur","Smartphone","Tablette"].includes(a.values?.type_ordinateur);
   return scope.value==="server"?server:scope.value==="computer"?computer:p?.name==="Photocopieur multifonction laser couleur";
  });
  asset.replaceChildren(new Option("Choisir un matériel",""),...rows.map(a=>new Option(a.name,a.id)));
  if(rows.some(a=>a.id===old))asset.value=old;
  refreshPorts();refreshFields();redrawSummary();
 }
 scope.onchange=()=>{action.replaceChildren(...ops.filter(([id])=>operationScopes[scope.value].includes(id)).map(([id,title])=>new Option(title,id)));refreshAssets();};
 action.onchange=refreshFields;asset.onchange= ()=>{refreshPorts();refreshFields();};
 form.onsubmit=async e=>{
  e.preventDefault();if(!canConfigure())return;
  const data=Object.fromEntries(new FormData(form));delete data["service-scope"];
  if(Object.hasOwn(data,"enabled"))data.enabled=data.enabled==="true";
  if(data.type==="mail.mailbox.create"&&data.email.split("@")[1]?.toLowerCase()!==data.domain){notice.textContent="L’adresse doit correspondre au domaine actif.";return;}
  if(!await confirmC2("Appliquer cette configuration ? Les connexions applicatives volatiles seront refermées, les données enregistrées conservées.",doc,"Appliquer"))return;
  if(!canConfigure())return;
  try{bank.configureServices(data);form.querySelectorAll('input[type="password"]').forEach(n=>n.value="");redrawSummary();notice.textContent="Raccordement enregistré.";onConfigured?.();}
  catch(error){notice.textContent=error.message;}
 };
 refreshAssets();
 const unsub=assembly.subscribe(event=>{if(event.type==="convergence.restore")redrawSummary();else if(event.type.startsWith("asset."))refreshAssets();});
 return {destroy(){unsub();root.replaceChildren();}};
}
