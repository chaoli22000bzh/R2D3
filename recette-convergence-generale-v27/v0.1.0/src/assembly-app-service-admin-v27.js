/* Interfaces enseignant contextualisées sur le serveur, d'après le laboratoire
 * C2-Lab mail-server (domaine actif, boîtes, paramètres) et CloudCore V1.
 * Les opérations sont exécutées par l'hôte fonctionnel, jamais par un moteur local.
 */
import {confirmC2} from "./c2-modal-v1.js";
export function mountApplicationServiceAdmin({root,assembly,bank,assetId,canConfigure}){
 const doc=root.ownerDocument,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const container=el("div"),notice=el("p");container.className="app-service-admin";notice.setAttribute("role","status");root.replaceChildren(container,notice);
 let disposed=false,pending=false,activeDomain="",selectedCloudAccount="";
 const field=(title,n)=>{const l=el("label",title+" ");l.append(n);return l;};
 const input=(value="",type="text")=>{const n=el("input");n.value=value;n.type=type;n.required=true;n.autocomplete="off";return n;};
 const select=(pairs,value)=>{const n=el("select");n.required=true;for(const [v,t] of pairs)n.add(new Option(t,v));if(pairs.some(([v])=>v===value))n.value=value;return n;};
 const button=(title,fn)=>{const b=el("button",title);b.type="button";b.onclick=fn;return b;};
 const section=(title)=>{const n=el("section");n.className="parc-block";n.append(el("h3",title));container.append(n);return n;};
 const table=(headers,rows)=>{const t=el("table"),head=el("thead"),tr=el("tr"),body=el("tbody");for(const name of headers){const th=el("th",name);th.scope="col";tr.append(th);}head.append(tr);for(const row of rows){const line=el("tr");for(const v of row)line.append(el("td",String(v??"")));body.append(line);}t.append(head,body);return t;};
 async function execute(operation,portId){
  if(disposed||pending||!canConfigure())return;
  pending=true;
  try{
   if(!portId){notice.textContent="Choisir une interface réseau.";return;}
   if(!await confirmC2("Appliquer cette configuration ? Les connexions applicatives volatiles seront refermées, les données enregistrées conservées.",doc,"Appliquer")||disposed||!canConfigure())return;
   bank.configureServices({...operation,assetId,portId});notice.textContent="Configuration enregistrée.";render();
  }catch(e){if(!disposed)notice.textContent=e.message;}
  finally{pending=false;}
 }
 function portChoice(entry,section){
  const mapping=assembly.query({type:"network.projection"}).mapping.filter(m=>m.assetId===assetId&&!m.configurationDeferred&&["ethernet-rj45","ethernet-fibre","wifi","cellular"].includes(m.medium));
  const a=assembly.query({type:"asset.get",targetId:assetId}).asset;
  const port=select([["","Choisir une interface"],...mapping.map(m=>{const ip=assembly.query({type:"network.interfaces",targetId:assetId}).interfaces?.find(p=>p.id===m.portId)?.ipv4;return [m.portId,(a.ports.find(p=>p.id===m.portId)?.name??m.portId)+" · "+(ip?.address??"IPv4 non attribuée")];})],entry?.portId??(mapping.length===1?mapping[0].portId:""));
  port.disabled=!!entry;section.append(field("Interface réseau",port));return port;
 }
 function actionForm(section,items,title,fn){
  const form=el("form"),submit=el("button",title);form.className="park-fields";submit.type="submit";form.append(...items,submit);form.onsubmit=e=>{e.preventDefault();fn();};section.append(form);
 }
 function statusButton(section,port,service,label,operation){
  if(!port.value)return;
  const r=assembly.query({type:"network.applicationService",targetId:assetId,portId:port.value,service});
  const state=typeof r.enabled==="boolean"?(r.enabled?"Actif":"Arrêté"):({available:"Actif",unavailable:"Arrêté",unknown:"Non configuré",enabled:"Actif",running:"Actif"}[r.status]??"État indisponible");
  // Un état inconnu n'est pas assimilé à un service actif : deux commandes explicites.
  const row=el("div");row.className="park-fields";
  row.append(el("strong",label),el("span",state),button("Démarrer",()=>execute({...operation,service,enabled:true},port.value)),button("Arrêter",()=>execute({...operation,service,enabled:false},port.value)));section.append(row);
 }
 function render(){
  if(disposed)return;container.replaceChildren();
  if(!canConfigure()){container.append(el("p","Configuration réservée à l’administrateur."));return;}
  const defs=bank.serviceDefinitions(),identity=defs.identity?.machines.find(m=>m.assetId===assetId),mail=defs.mail?.servers.find(s=>s.assetId===assetId),cloud=defs.cloud?.services.find(s=>s.assetId===assetId);
  const httpSection=section("Serveur HTTP"),httpPort=portChoice(null,httpSection),httpStatus=el("div");
  httpSection.append(el("p","Le serveur doit être en service et disposer d’une adresse IPv4."),httpStatus);
  const refreshHttp=()=>{httpStatus.replaceChildren();statusButton(httpStatus,httpPort,"http","HTTP",{type:"http.service.set"});};
  httpPort.onchange=refreshHttp;refreshHttp();
  const identitySection=section("Identity Access et SMB"),identityPort=portChoice(identity,identitySection);
  if(!identity){const login=input("Administrateur");actionForm(identitySection,[field("Administrateur local",login)],"Raccorder Identity Access",()=>execute({type:"identity.machine.add",login:login.value},identityPort.value));}
  else{
   identitySection.append(el("p","Serveur raccordé à Identity Access."));
   const domain=assembly.query({type:"identity.query",request:{type:"domain.status",sourceMachineId:assetId}}).data?.domain;
   if(!domain){
    identitySection.append(el("p","Le contrôleur de domaine doit être en service et disposer d’une adresse IPv4."));
    const shortName=input(),dnsName=input(),login=input("admin");
    actionForm(identitySection,[field("Nom court",shortName),field("Nom DNS",dnsName),field("Administrateur du domaine",login)],"Créer le domaine",()=>execute({type:"identity.domain.create",shortName:shortName.value,dnsName:dnsName.value,login:login.value},identityPort.value));
   }else if(!domain.controllerAssetIds?.includes(assetId))identitySection.append(button("Ajouter comme contrôleur de domaine",()=>execute({type:"identity.domain.controller.add"},identityPort.value)));
   identitySection.append(button("Activer SMB",()=>execute({type:"identity.smb.enable"},identityPort.value)));
  }
  const mailSection=section("Serveur de messagerie"),mailPort=portChoice(mail,mailSection),domainInput=input();
  if(!defs.identity)mailSection.append(el("p","Les postes devront être raccordés à Identity Access pour ouvrir Outlook."));
  actionForm(mailSection,[field("Nom de domaine",domainInput)],"Ajouter le domaine",()=>{activeDomain=domainInput.value.trim().toLowerCase();execute({type:"mail.domain.add",domain:activeDomain},mailPort.value);});
  const overview=assembly.query({type:"mail.server.overview",targetId:assetId});
  if(overview.status==="ok"){
   const domains=overview.domains??[],choice=select(domains.map(d=>[d,d]),activeDomain);activeDomain=choice.value;
   if(domains.length){
    const email=input("@"+activeDomain,"email"),secret=input("","password"),protocol=select([["imap","IMAP"],["pop3","POP3"]],"imap"),settings=el("details");settings.open=true;settings.append(el("summary","Paramètres du domaine actif à utiliser dans Outlook"));
    const body=el("div");settings.append(body);
    const refreshDomain=()=>{activeDomain=choice.value;email.value=email.value.split("@")[0]+"@"+activeDomain;const v=overview.settings.find(x=>x.domain===activeDomain);body.replaceChildren(...(v?[table(["Service","Serveur","Port","Sécurité"],[["IMAP",v.imap.host,v.imap.port,v.imap.security],["POP3",v.pop3.host,v.pop3.port,v.pop3.security],["SMTP",v.smtp.host,v.smtp.port,v.smtp.security]])]:[]));};
    choice.onchange=refreshDomain;mailSection.append(field("Domaine actif",choice));
    actionForm(mailSection,[field("Adresse de la nouvelle boîte",email),field("Mot de passe fictif",secret),field("Accès au courrier entrant",protocol)],"Créer la boîte",()=>{
     if(email.value.trim().toLowerCase().split("@")[1]!==activeDomain){notice.textContent="L’adresse doit correspondre au domaine actif.";return;}
     execute({type:"mail.mailbox.create",email:email.value,password:secret.value,protocol:protocol.value},mailPort.value);secret.value="";
    });refreshDomain();mailSection.append(settings);
   }
   mailSection.append(table(["Boîtes créées","Accès entrant"],overview.accounts.map(a=>[a.email,a.type.toUpperCase()])));
   for(const service of ["smtp","imap","pop3",...(overview.accounts.some(a=>a.type==="m365")?["m365"]:[])])statusButton(mailSection,mailPort,service,service.toUpperCase(),{type:"mail.service.set"});
  }
  const cloudSection=section("Service Cloud"),cloudPort=portChoice(cloud,cloudSection),url=input(cloud?.service.url??"","url"),login=input(),secret=input("","password"),path=input("/Numerisations");
  url.readOnly=!!cloud;
  actionForm(cloudSection,[field("URL HTTPS",url),field("Identifiant",login),field("Mot de passe fictif",secret),field("Dossier",path)],"Créer le compte",()=>{execute({type:"cloud.account.add",url:url.value,login:login.value,password:secret.value,path:path.value},cloudPort.value);secret.value="";});
  if(cloud){
   cloudSection.append(el("p",cloud.service.enabled?"Service disponible":"Service arrêté"),button(cloud.service.enabled?"Arrêter le service":"Démarrer le service",()=>execute({type:"cloud.service.set",enabled:!cloud.service.enabled},cloudPort.value)));
   cloudSection.append(table(["Identifiant","État","Dossiers"],cloud.accounts.map(a=>[a.login,a.enabled?"Actif":"Désactivé",a.folders.map(f=>f.path).join(", ")])));
   if(cloud.accounts.length){
    const account=select(cloud.accounts.map(a=>[a.id,a.login]),selectedCloudAccount),newPath=input("/");selectedCloudAccount=account.value;account.onchange=()=>{selectedCloudAccount=account.value;};
    cloudSection.append(field("Compte",account));
    actionForm(cloudSection,[field("Nouveau dossier",newPath)],"Ajouter le dossier",()=>execute({type:"cloud.folder.add",accountId:account.value,path:newPath.value},cloudPort.value));
    cloudSection.append(button("Activer le compte",()=>execute({type:"cloud.account.setEnabled",accountId:account.value,enabled:true},cloudPort.value)),button("Désactiver le compte",()=>execute({type:"cloud.account.setEnabled",accountId:account.value,enabled:false},cloudPort.value)));
   }
  }
 }
 const unsub=assembly.subscribe(e=>{if(e.type==="convergence.restore"||e.targetId===assetId)render();});render();
 return {destroy(){disposed=true;unsub();root.replaceChildren();}};
}
