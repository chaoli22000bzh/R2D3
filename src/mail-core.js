/* Moteur de messagerie pédagogique R2D3 V1 : aucun protocole ni serveur réel. */
const clone = value => JSON.parse(JSON.stringify(value));
const norm = value => String(value ?? "").trim().toLowerCase();
const domainOk = value => /^(?=.{4,253}$)[a-z0-9]+(?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9]+(?:[a-z0-9-]*[a-z0-9])?)+$/.test(norm(value));
const emailOk = value => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(String(value ?? "").trim());
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
// Une pièce jointe est une copie de métadonnées fictives, jamais un chemin hôte ni un flux binaire.
const validAttachments = value => value === undefined || (Array.isArray(value) && value.length <= 100 && value.every(a => object(a) && Object.keys(a).every(k=>["name","type","size"].includes(k)) && typeof a.name==="string" && a.name.trim().length>0 && a.name.length<=255 && !/[\\/\x00-\x1f]/.test(a.name) && (a.type===undefined || typeof a.type==="string" && a.type.length<=100) && (a.size===undefined || Number.isSafeInteger(a.size) && a.size>=0)));
const attachmentFields = mail => mail.attachments===undefined ? {} : {attachments:clone(mail.attachments)};
const types = new Set(["pop3", "imap", "m365"]);
const fields = ["incomingHost","incomingPort","incomingSecurity","outgoingHost","outgoingPort","outgoingSecurity"];
const errorText = {
  incomingHost:"Serveur de courrier entrant incorrect.",
  incomingPort:"Port de courrier entrant incorrect.",
  incomingSecurity:"Sécurité du courrier entrant incorrecte.",
  incomingUsername:"Identifiant entrant incorrect.",
  incomingPassword:"Mot de passe entrant incorrect.",
  outgoingHost:"Serveur SMTP incorrect.",
  outgoingPort:"Port SMTP incorrect.",
  outgoingSecurity:"Sécurité SMTP incorrecte.",
  outgoingUsername:"Identifiant SMTP incorrect.",
  outgoingPassword:"Mot de passe SMTP incorrect.",
  username:"Identifiant Microsoft 365 incorrect.",
  password:"Mot de passe Microsoft 365 incorrect."
};
const response = (success,code,message,extra={}) => ({success,code,message,...extra});
const validDate = value => typeof value==="string" && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString()===value;
function scenarioDate(mail,now){
  if(mail.date!==undefined)return mail.date;
  if(mail.minutesAgo!==undefined)return new Date(now-mail.minutesAgo*60000).toISOString();
  return new Date(now).toISOString();
}
function incoming(a){return {user:a.incomingUsername ?? a.username ?? "",pass:a.incomingPassword ?? a.password ?? ""};}
function outgoing(a){
  return a.smtpAuthMode === "separate"
    ? {user:a.outgoingUsername ?? "",pass:a.outgoingPassword ?? ""}
    : incoming(a);
}
function checkScenario(scenario){
  if(!object(scenario)||!Array.isArray(scenario.accounts)||!scenario.accounts.length && !object(scenario.mailServer))
    throw Error("Scénario mail invalide");
  const addresses=new Set();
  for(const a of scenario.accounts){
    if(!object(a)||!emailOk(a.email)||!types.has(a.type)||!object(a.settings)||addresses.has(norm(a.email)))
      throw Error("Compte de référence invalide");
    addresses.add(norm(a.email));
    const required=a.type==="m365"?["username","password"]:
      [...fields,"incomingUsername","incomingPassword","outgoingUsername","outgoingPassword"];
    if(required.some(key=>typeof a.settings[key]!=="string"||!a.settings[key].trim()))
      throw Error("Paramètres de référence incomplets");
  }
  if(scenario.messages!==undefined&&(!Array.isArray(scenario.messages)||scenario.messages.some(m=>!object(m)||!emailOk(m.to)||!emailOk(m.from)||typeof m.subject!=="string"||typeof m.body!=="string"||!validAttachments(m.attachments)||
    (m.date!==undefined&&!validDate(m.date))||
    (m.minutesAgo!==undefined&&(!Number.isInteger(m.minutesAgo)||m.minutesAgo<0||m.minutesAgo>5256000))||
    (m.date!==undefined&&m.minutesAgo!==undefined))))
    throw Error("Courriel initial invalide");
}
export function createMailEngine(scenario,savedState){
  checkScenario(scenario);
  const reference=clone(scenario);
  if(reference.mailServer){
    const cfg=reference.mailServer;
    if(!object(cfg)||typeof cfg.domain!=="string"||!cfg.domain.trim()||!object(cfg.imap)||!object(cfg.pop3)||!object(cfg.smtp))throw Error("Serveur de messagerie invalide");
  }
  let state=savedState===undefined?{revision:0,nextId:1,configured:[],messages:[],events:[],mailboxes:[],
    domains:[],failures:{incomingDown:false,smtpDown:false,m365Down:false,...reference.failures}}:clone(savedState);
  if(!object(state)||!Number.isInteger(state.revision)||state.revision<0||!Number.isInteger(state.nextId)||state.nextId<1||
    !Array.isArray(state.configured)||!Array.isArray(state.messages)||!Array.isArray(state.events)||!object(state.failures)|| (state.mailboxes!==undefined&&!Array.isArray(state.mailboxes)))
    throw Error("Sauvegarde de messagerie invalide");
  if(state.messages.some(m=>!object(m)||!validAttachments(m.attachments)))throw Error("Pièces jointes de sauvegarde invalides");
  if(state.messages.some(m=>!["inbox","sent","deleted"].includes(m.folder)||(m.folder==="deleted"?!["inbox","sent"].includes(m.originalFolder):m.originalFolder!==undefined)))throw Error("Dossier de messagerie invalide");
  state.mailboxes??=[];
  state.domains??=[];
  if(!Array.isArray(state.domains))throw Error("Domaines de messagerie invalides");
  // Le domaine historique demeure disponible pour les scénarios existants.
  const legacyDomain=reference.mailServer?norm(reference.mailServer.domain):null;
  function listDomains(){
    if(!reference.mailServer)return [];
    return [...new Set([legacyDomain,...state.domains])].filter(Boolean);
  }
  function createDomain(value){
    if(!reference.mailServer)return response(false,"no_mail_server","Administration de messagerie non disponible.");
    const domain=norm(value);
    if(!domainOk(domain))return response(false,"invalid_domain","Nom de domaine invalide.");
    if(listDomains().includes(domain))return response(false,"domain_exists","Ce domaine existe déjà.");
    state.domains.push(domain);
    event("domain.created",{domain});
    return response(true,"domain_created","Domaine ajouté au serveur simulé.",{domain});
  }
  function getServerSettings(domainInput){
    if(!reference.mailServer)return null;
    const domain=norm(domainInput||legacyDomain);
    if(!listDomains().includes(domain))return null;
    const profile=reference.mailServer;
    const base=legacyDomain===domain?profile:null;
    return {
      domain,
      imap:{host:"imap."+domain,port:base?.imap.port??"993",security:base?.imap.security??"ssl"},
      pop3:{host:"pop."+domain,port:base?.pop3.port??"995",security:base?.pop3.security??"ssl"},
      smtp:{host:"smtp."+domain,port:base?.smtp.port??"587",security:base?.smtp.security??"starttls"}
    };
  }
  const lookup=email=>[...reference.accounts,...state.mailboxes].find(a=>norm(a.email)===norm(email));
  function event(type,info){state.revision++;state.events.push({id:state.revision,type,...info});}
  function receive(mail,initialDate){
    if(!object(mail)||!emailOk(mail.to)||!emailOk(mail.from)||typeof mail.subject!=="string"||typeof mail.body!=="string"||!validAttachments(mail.attachments)||!lookup(mail.to))
      return response(false,"invalid_message","Courriel entrant invalide ou destinataire inconnu.");
    const msg={id:"mail-"+state.nextId++,folder:"inbox",accountEmail:lookup(mail.to).email,from:mail.from,to:mail.to,
      subject:mail.subject,body:mail.body,...attachmentFields(mail),read:false,date:initialDate??new Date().toISOString()};
    state.messages.push(msg);event("mail.received",{messageId:msg.id,to:msg.accountEmail});
    return response(true,"received","Courriel reçu.",{message:clone(msg)});
  }
  if(savedState===undefined){
    const startupNow=Date.now();
    for(const mail of reference.messages??[]) receive(mail,scenarioDate(mail,startupNow));
  }
  function createMailbox({email,password,type="imap"}={}) {
    if(!reference.mailServer)return response(false,"no_mail_server","Administration de messagerie non disponible.");
    if(!emailOk(email)||!["imap","pop3"].includes(type)||typeof password!=="string"||password.length<4||password.length>100)
      return response(false,"invalid_mailbox","Adresse, protocole ou mot de passe invalide (4 à 100 caractères).");
    const domain=norm(email).split("@")[1];
    const profile=getServerSettings(domain);
    if(!profile)
      return response(false,"invalid_domain","Crée d'abord ce domaine sur le serveur.");
    if(lookup(email))return response(false,"mailbox_exists","Cette boîte existe déjà.");
    const incomingProfile=profile[type],smtp=profile.smtp;
    const required=[incomingProfile.host,incomingProfile.port,incomingProfile.security,smtp.host,smtp.port,smtp.security];
    if(required.some(v=>typeof v!=="string"||!v.trim()))
      return response(false,"invalid_mail_server","Paramètres du serveur incomplets.");
    const entry={email:norm(email),type,settings:{
      incomingHost:incomingProfile.host,incomingPort:incomingProfile.port,incomingSecurity:incomingProfile.security,
      incomingUsername:norm(email),incomingPassword:password,
      outgoingHost:smtp.host,outgoingPort:smtp.port,outgoingSecurity:smtp.security,
      outgoingUsername:norm(email),outgoingPassword:password
    }};
    state.mailboxes.push(entry);
    event("mailbox.created",{email:entry.email,protocol:type});
    // Mot de passe pédagogique fictif : pour un TP, l'état exporté ne doit pas être partagé publiquement.
    return response(true,"mailbox_created","Boîte créée sur le serveur simulé.",{email:entry.email,type});
  }
  function listMailboxes(){
    return state.mailboxes.map(({email,type})=>({email,type}));
  }
  function validateAccount(a){
    if(!object(a)||!emailOk(a.email)||!types.has(a.type))return response(false,"invalid_account","Compte invalide.");
    const ref=lookup(a.email);
    if(!ref||a.type!==ref.type)return response(false,"unknown_account","Compte ou protocole incorrect.");
    const expected=ref.settings;
    if(a.type==="m365"){
      if(state.failures.m365Down)return response(false,"m365_unavailable","Connexion Microsoft 365 indisponible.");
      for(const key of ["username","password"])
        if(String(a[key]??"")!==expected[key])return response(false,key,errorText[key]);
    }else{
      if(state.failures.incomingDown)return response(false,"incoming_unavailable","Serveur entrant indisponible.");
      for(const key of fields.slice(0,3))
        if(norm(a[key])!==norm(expected[key]))return response(false,key,errorText[key]);
      const actualIn=incoming(a);
      for(const [key,value] of [["incomingUsername",actualIn.user],["incomingPassword",actualIn.pass]])
        if(String(value)!==expected[key])return response(false,key,errorText[key]);
      if(state.failures.smtpDown)return response(false,"smtp_unavailable","Serveur SMTP indisponible.");
      for(const key of fields.slice(3))
        if(norm(a[key])!==norm(expected[key]))return response(false,key,errorText[key]);
      const actualOut=outgoing(a);
      for(const [key,value] of [["outgoingUsername",actualOut.user],["outgoingPassword",actualOut.pass]])
        if(String(value)!==expected[key])return response(false,key,errorText[key]);
    }
    const email=ref.email;
    if(!state.configured.includes(email))state.configured.push(email);
    event("account.validated",{email,protocol:a.type});
    return response(true,"configured","Le compte a été configuré.",{testMessageSent:false});
  }
  function validateSmtp(config){
    if(!object(config)||!emailOk(config.email))return response(false,"invalid_account","Compte SMTP invalide.");
    const ref=lookup(config.email);
    if(!ref||ref.type==="m365")return response(false,"unknown_account","Compte SMTP inconnu.");
    if(state.failures.smtpDown)return response(false,"smtp_unavailable","Serveur SMTP indisponible.");
    const expected=ref.settings;
    for(const [key,field] of [["host","outgoingHost"],["port","outgoingPort"],["security","outgoingSecurity"]]){
      if(norm(config[key])!==norm(expected[field]))return response(false,field,errorText[field]);
    }
    for(const [key,field] of [["username","outgoingUsername"],["password","outgoingPassword"]]){
      if(String(config[key]??"")!==expected[field])return response(false,field,errorText[field]);
    }
    return response(true,"smtp_authenticated","Authentification SMTP réussie.");
  }
  function distribute(mail,sender,recipients){
    const receivedIds=[];
    for(const recipient of new Set(recipients.map(norm))){
      if(lookup(recipient)){
        const result=receive({from:sender.email,to:recipient,subject:mail.subject,body:mail.body,...attachmentFields(mail)});
        receivedIds.push(result.message.id);
      }
    }
    return receivedIds;
  }
  function sendSmtp(config,mail){
    const auth=validateSmtp(config);
    if(!auth.success)return auth;
    const sender=lookup(config.email);
    if(!object(mail)||norm(mail.from)!==norm(sender.email)||typeof mail.to!=="string"||
      typeof mail.subject!=="string"||!mail.subject.trim()||typeof mail.body!=="string"||!validAttachments(mail.attachments))
      return response(false,"invalid_message","Expéditeur, destinataire, objet ou contenu invalide.");
    const recipients=mail.to.split(/[;,]/).map(x=>x.trim());
    if(recipients.some(x=>!emailOk(x)))return response(false,"invalid_recipient","Adresse du destinataire incorrecte.");
    const receivedIds=distribute(mail,sender,recipients);
    event("smtp.submitted",{from:sender.email,to:mail.to,receivedIds:[...receivedIds]});
    return response(true,"sent","Message envoyé par SMTP (simulation).",{receivedIds});
  }
  function send(mail){
    if(!object(mail)||!emailOk(mail.from)||typeof mail.to!=="string"||
      typeof mail.subject!=="string"||!mail.subject.trim()||typeof mail.body!=="string"||!validAttachments(mail.attachments))
      return response(false,"invalid_message","Destinataire, objet ou contenu invalide.");
    const sender=lookup(mail.from);
    if(!sender||!state.configured.includes(sender.email))
      return response(false,"account_not_configured","Compte expéditeur non configuré.");
    if((sender.type==="m365"&&state.failures.m365Down)||(sender.type!=="m365"&&state.failures.smtpDown))
      return response(false,"send_unavailable","Envoi impossible : service sortant indisponible.");
    const recipients=mail.to.split(/[;,]/).map(x=>x.trim());
    if(recipients.some(x=>!emailOk(x)))return response(false,"invalid_recipient","Adresse du destinataire incorrecte.");
    const sent={id:"mail-"+state.nextId++,folder:"sent",accountEmail:sender.email,
      from:sender.email,to:mail.to,subject:mail.subject,body:mail.body,...attachmentFields(mail),read:false,date:new Date().toISOString()};
    state.messages.push(sent);event("mail.sent",{messageId:sent.id,from:sender.email,to:mail.to});
    const received=distribute(mail,sender,recipients);
    // delivered est volontairement absent : l'interface Outlook ne doit pas créer une deuxième copie.
    return response(true,"sent","Message envoyé (simulation).",{messageId:sent.id,receivedIds:received});
  }
  function markRead(id){
    const m=state.messages.find(x=>x.id===id&&(x.folder==="inbox"||x.folder==="sent"));
    if(!m)return response(false,"message_not_found","Courriel introuvable.");
    if(!m.read){m.read=true;event("mail.read",{messageId:id,accountEmail:m.accountEmail});}
    return response(true,"read","Courriel marqué comme lu.");
  }
  function changeMessageFolder({id,accountEmail,action,confirmed=false}={}){
    const m=state.messages.find(x=>x.id===id&&norm(x.accountEmail)===norm(accountEmail));
    if(!m)return response(false,"message_not_found","Courriel introuvable pour ce compte.");
    if(action==="delete"&&["inbox","sent"].includes(m.folder)){
      m.originalFolder=m.folder;m.folder="deleted";
    }else if(action==="restore"&&m.folder==="deleted"){
      m.folder=m.originalFolder;delete m.originalFolder;
    }else if(action==="purge"&&m.folder==="deleted"){
      if(confirmed!==true)return response(false,"confirmation_required","Confirmation requise.");
      state.messages=state.messages.filter(x=>x!==m);
    }else return response(false,"invalid_action","Action impossible dans ce dossier.");
    event("mail."+action,{messageId:id,accountEmail:m.accountEmail});
    return response(true,action,action==="delete"?"Courriel déplacé dans les éléments supprimés.":action==="restore"?"Courriel restauré.":"Courriel supprimé définitivement.");
  }
  function emptyTrash({accountEmail,confirmed=false}={}){
    if(confirmed!==true)return response(false,"confirmation_required","Confirmation requise.");
    if(!lookup(accountEmail))return response(false,"unknown_account","Compte inconnu.");
    const before=state.messages.length;
    state.messages=state.messages.filter(m=>m.folder!=="deleted"||norm(m.accountEmail)!==norm(accountEmail));
    const count=before-state.messages.length;
    if(count)event("mail.trashEmptied",{accountEmail,count});
    return response(true,"trash_emptied","Éléments supprimés vidés.",{count});
  }
  function setFailure(name,enabled){
    if(!["incomingDown","smtpDown","m365Down"].includes(name)||typeof enabled!=="boolean")
      return response(false,"invalid_failure","Panne simulée inconnue.");
    state.failures[name]=enabled;event("mail.failureChanged",{name,enabled});
    return response(true,"updated","État du service modifié.");
  }
  function importArchive(email,archive){
    if(!lookup(email)||!object(archive)||norm(archive.sourceEmail)!==norm(email)||!Array.isArray(archive.messages))return response(false,"invalid_archive","Archive incompatible.");
    const identity=m=>JSON.stringify([m.folder,m.originalFolder??null,norm(m.from),norm(m.to),m.subject,m.body,m.date,m.attachments??[]]);
    const existing=new Set(state.messages.filter(m=>norm(m.accountEmail)===norm(email)).map(identity)),pending=[];
    let skipped=0;
    for(const m of archive.messages){
      if(!object(m)||norm(m.accountEmail)!==norm(email)||!["inbox","sent","deleted"].includes(m.folder)||(m.folder==="deleted"?!["inbox","sent"].includes(m.originalFolder):m.originalFolder!==undefined)||!emailOk(m.from)||typeof m.to!=="string"||!m.to.split(/[;,]/).every(x=>emailOk(x.trim()))||typeof m.subject!=="string"||typeof m.body!=="string"||typeof m.read!=="boolean"||!validDate(m.date)||!validAttachments(m.attachments))return response(false,"invalid_archive","Courriel incompatible.");
      const k=identity(m);if(existing.has(k)){skipped++;continue;}existing.add(k);
      pending.push({folder:m.folder,accountEmail:lookup(email).email,from:m.from,to:m.to,subject:m.subject,body:m.body,read:m.read,date:m.date,...(m.folder==="deleted"?{originalFolder:m.originalFolder}:{}),...attachmentFields(m)});
    }
    for(const m of pending)state.messages.push({id:"mail-"+state.nextId++,...m});
    if(pending.length)event("mail.archiveImported",{accountEmail:lookup(email).email,count:pending.length});
    return response(true,"archive_imported","Archive restaurée.",{restored:pending.length,skipped});
  }
  function getSnapshot(){return clone(state);}
  return {importArchive,createDomain,listDomains,getServerSettings,createMailbox,listMailboxes,validateAccount,validateSmtp,sendSmtp,send,receive,markRead,changeMessageFolder,emptyTrash,setFailure,getSnapshot,exportState:getSnapshot};
}
export const restoreMailEngine=(scenario,state)=>createMailEngine(scenario,state);
