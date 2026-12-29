/* A3.5b : une autorité Mail Core par serveur et configuration par MFC. */
import {createMailNetworkClient} from "./mail-network-client-v1.js";
import {createMailEngine} from "./mail-core.js";
import {createAssemblySmtpClient} from "./assembly-smtp-client-v1.js?v=1.4.12";
const copy=v=>JSON.parse(JSON.stringify(v));
const obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const exact=(v,keys)=>obj(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const text=v=>typeof v==="string";
const id=v=>text(v)&&v.length>0&&v===v.trim();
const norm=v=>String(v??"").trim().toLowerCase();
const configKeys=["email","host","port","security","username","password"];
export const validAssemblySmtpConfig=c=>exact(c,configKeys)&&configKeys.every(k=>text(c[k]));
export function createAssemblyMail({assembly,definition,savedMail,savedSmtp}){
 const fail=()=>{throw Error("Configuration ou sauvegarde de messagerie incompatible.");};
 if(!exact(definition,["servers","sources","smtpConfig",...(Object.hasOwn(definition??{},"receivers")?["receivers"]:[]),...(Object.hasOwn(definition??{},"outlook")?["outlook"]:[]),...(Object.hasOwn(definition??{},"outlookClients")?["outlookClients"]:[])])||!Array.isArray(definition.servers)||!Array.isArray(definition.sources))fail();
 const outlookEnabled=definition.outlook===true;
 const servers=new Map(),sources=new Map(),aliases=new Map();
 const accountsFor=(server,state)=>[...server.scenario.accounts,...(state?.mailboxes??[])];
 for(const s of definition.servers){
  if(!exact(s,["assetId","portId","hostNames","scenario"])||!id(s.assetId)||!id(s.portId)||servers.has(s.assetId)||!Array.isArray(s.hostNames)||!s.hostNames.length||s.hostNames.some(n=>!id(n)))fail();
  for(const name of s.hostNames){if(aliases.has(norm(name)))fail();aliases.set(norm(name),s.assetId);}
  servers.set(s.assetId,s);
 }
 for(const s of definition.sources){
  if(!exact(s,["assetId","portId"])||!id(s.assetId)||!id(s.portId)||sources.has(s.assetId)||servers.has(s.assetId))fail();
  sources.set(s.assetId,s);
 }
 const receivers=new Map(),clients=new Map(),outlookClients=new Map();
 if(!Array.isArray(definition.receivers??[]))fail();
 for(const a of definition.receivers??[]){
  if(!exact(a,["assetId","portId","serverId","email"])||!id(a.assetId)||!id(a.portId)||!id(a.email)||receivers.has(a.assetId)||sources.has(a.assetId)||servers.has(a.assetId))fail();
  const server=servers.get(a.serverId),account=server&&accountsFor(server,savedMail?.[a.serverId]).find(x=>norm(x.email)===norm(a.email));
  if(!account||!["imap","pop3"].includes(account.type)||!id(account.settings.incomingHost))fail();
  receivers.set(a.assetId,{...a,account:{email:account.email,type:account.type,incomingHost:account.settings.incomingHost}});
 }
 if(!Array.isArray(definition.outlookClients??[]))fail();
 for(const a of definition.outlookClients??[]){
  if(!outlookEnabled||!exact(a,["assetId","portId"])||!id(a.assetId)||!id(a.portId)||receivers.has(a.assetId)||sources.has(a.assetId)||servers.has(a.assetId)||outlookClients.has(a.assetId))fail();
  outlookClients.set(a.assetId,a);
 }
 const validateConfig=c=>{if(!exact(c,[...sources.keys()])||Object.values(c).some(v=>!validAssemblySmtpConfig(v)))fail();return copy(c);};
 validateConfig(definition.smtpConfig);
 let config=validateConfig(savedSmtp===undefined?definition.smtpConfig:savedSmtp);
 const make=(s,state)=>createMailEngine(s.scenario,state);
 const initial=Object.fromEntries([...servers].map(([key,s])=>[key,make(s).exportState()]));
 const stateKeys=["revision","nextId","configured","messages","events","mailboxes","domains","failures"];
 function validateState(key,state){
  if(outlookEnabled){
   if(!exact(state,stateKeys)||!exact(state.failures,["incomingDown","smtpDown","m365Down"])||Object.values(state.failures).some(x=>typeof x!=="boolean")||!Array.isArray(state.messages)||!Array.isArray(state.events)||!Array.isArray(state.configured)||!Array.isArray(state.mailboxes)||!Array.isArray(state.domains)||!Number.isSafeInteger(state.nextId)||state.nextId<1||state.revision!==state.events.length)fail();
   const server=servers.get(key),reference=server.scenario;
   if(!reference.mailServer&&(state.mailboxes.length||state.domains.length))fail();
   if(reference.mailServer){
    // Vérification des définitions par le moteur historique, sans rejouer les messages.
    const verifier=createMailEngine({...reference,messages:[]});
    for(const domain of state.domains){if(!verifier.createDomain(domain).success)fail();}
    for(const box of state.mailboxes){
     if(!exact(box,["email","type","settings"])||!obj(box.settings)||!verifier.createMailbox({email:box.email,type:box.type,password:box.settings.incomingPassword}).success)fail();
    }
    const normalized=verifier.exportState();
    if(JSON.stringify(normalized.domains)!==JSON.stringify(state.domains)||JSON.stringify(normalized.mailboxes)!==JSON.stringify(state.mailboxes))fail();
   }
   const addresses=accountsFor(server,state).map(a=>norm(a.email)),known=new Set(addresses),ids=new Set();
   if(known.size!==addresses.length)fail();
   if(new Set(state.configured).size!==state.configured.length||state.configured.some(e=>!text(e)||!known.has(norm(e))))fail();
   for(const m of state.messages){const keys=["id","folder","accountEmail","from","to","subject","body","read","date",...(m.folder==="deleted"?["originalFolder"]:[]),...(Object.hasOwn(m,"attachments")?["attachments"]:[])];if(!exact(m,keys)||!/^mail-[1-9][0-9]*$/.test(m.id)||Number(m.id.slice(5))>=state.nextId||ids.has(m.id)||!["inbox","sent","deleted"].includes(m.folder)||m.folder==="deleted"&&!["inbox","sent"].includes(m.originalFolder)||["id","accountEmail","from","to","subject","body","date"].some(k=>!text(m[k]))||!known.has(norm(m.accountEmail))||typeof m.read!=="boolean"||!Number.isFinite(Date.parse(m.date)))fail();ids.add(m.id);}
   const eventKeys={"account.validated":["email","protocol"],"mail.received":["messageId","to"],"mail.sent":["messageId","from","to"],"mail.read":["messageId","accountEmail"],"mail.delete":["messageId","accountEmail"],"mail.restore":["messageId","accountEmail"],"mail.purge":["messageId","accountEmail"],"mail.trashEmptied":["accountEmail","count"],"smtp.submitted":["from","to","receivedIds"],"mail.archiveImported":["accountEmail","count"],...(reference.mailServer?{"domain.created":["domain"],"mailbox.created":["email","protocol"]}:{})};
   for(const [i,e] of state.events.entries()){const keys=eventKeys[e?.type];if(!keys||!exact(e,["id","type",...keys])||e.id!==i+1||keys.some(k=>k==="count"?(!Number.isSafeInteger(e[k])||e[k]<0):k==="receivedIds"?(!Array.isArray(e[k])||e[k].some(x=>!text(x))):!text(e[k])))fail();}
   return make(servers.get(key),state);
  }
  if(!exact(state,stateKeys)||!exact(state.failures,["incomingDown","smtpDown","m365Down"])||Object.values(state.failures).some(x=>typeof x!=="boolean")||!Array.isArray(state.messages)||!Array.isArray(state.events)||!Array.isArray(state.configured)||state.configured.length!==0||!Array.isArray(state.mailboxes)||state.mailboxes.length!==0||!Array.isArray(state.domains)||state.domains.length!==0)fail();
  const msgKeys=["id","folder","accountEmail","from","to","subject","body","read","date"];
  const ids=new Set();
  for(const m of state.messages){
   if(!obj(m)||!exact(m,[...msgKeys,...(Object.hasOwn(m,"attachments")?["attachments"]:[])])||msgKeys.filter(k=>k!=="read").some(k=>!text(m[k]))||typeof m.read!=="boolean"||m.folder!=="inbox"||ids.has(m.id)||!/^mail-[1-9][0-9]*$/.test(m.id)||!Number.isFinite(Date.parse(m.date)))fail();
   ids.add(m.id);
  }
  if(!Number.isSafeInteger(state.nextId)||state.nextId!==state.messages.length+1||state.messages.some((m,i)=>m.id!=="mail-"+(i+1))||state.revision!==state.events.length)fail();
  for(const [i,e] of state.events.entries()){
   if(!obj(e)||e.id!==i+1)fail();
   if(e.type==="mail.received"){if(!exact(e,["id","type","messageId","to"])||!ids.has(e.messageId)||!text(e.to))fail();}
   else if(e.type==="mail.read"){if(!exact(e,["id","type","messageId","accountEmail"])||!ids.has(e.messageId)||!text(e.accountEmail))fail();}
   else if(e.type==="smtp.submitted"){if(!exact(e,["id","type","from","to","receivedIds"])||!text(e.from)||!text(e.to)||!Array.isArray(e.receivedIds)||e.receivedIds.some(x=>!ids.has(x)))fail();}
   else fail();
  }
  return make(servers.get(key),state);
 }
 if(savedMail!==undefined&&!exact(savedMail,[...servers.keys()]))fail();
 let engines=new Map([...servers].map(([key])=>[key,validateState(key,savedMail===undefined?initial[key]:savedMail[key])]));
 let candidate=null;
 const validMapping=end=>{
  const m=assembly.query({type:"network.projection"}).mapping.find(x=>x.assetId===end.assetId&&x.portId===end.portId);
  return m&&!m.configurationDeferred&&["ethernet-rj45","ethernet-fibre","wifi","cellular"].includes(m.medium);
 };
 function validate(){if([...sources.values(),...servers.values(),...receivers.values(),...outlookClients.values()].some(s=>!validMapping(s)))fail();}
 validate();
 function observation(receiver){
  const server=servers.get(receiver.serverId);
  const dns=assembly.query({type:"network.dns.resolve",targetId:receiver.assetId,portId:receiver.portId,name:receiver.account.incomingHost,recordType:"A"});
  if(dns.status!=="ok"||!dns.found||!dns.address)return {status:"unavailable",success:false,reason:"Résolution DNS impossible."};
  const result=assembly.query({type:"network.applicationReachability",sourceId:receiver.assetId,sourcePortId:receiver.portId,targetId:server.assetId,targetPortId:server.portId,targetAddress:dns.address,service:receiver.account.type});
  return {status:result.status==="reachable"||result.status==="unreachable"?"ok":"unavailable",success:result.status==="reachable",reason:result.status==="reachable"?null:"Service de messagerie inaccessible."};
 }
 for(const [key,a] of receivers){
  // La projection locale du client historique n'est pas une deuxième autorité.
  clients.set(key,createMailNetworkClient({accounts:[a.account],observe:()=>observation(a),getEngine:()=>({
   getSnapshot:()=>{const state=engines.get(a.serverId).getSnapshot();return {failures:state.failures,messages:state.messages.filter(m=>norm(m.accountEmail)===norm(a.email))};},
   markRead:id=>{if(!candidate)fail();const engine=make(servers.get(a.serverId),candidate.get(a.serverId).exportState());const m=engine.getSnapshot().messages.find(m=>m.id===id&&norm(m.accountEmail)===norm(a.email));if(!m)return {success:false,code:"message_not_found",message:"Courriel indisponible."};const result=engine.markRead(id);if(result.success){validateState(a.serverId,engine.exportState());candidate.set(a.serverId,engine);}return result;}
  })}));
 }
 function serverFor(email){return [...servers].find(([key,s])=>accountsFor(s,engines.get(key).getSnapshot()).some(a=>norm(a.email)===norm(email)));}
 function outlookAccess(assetId,account,direction){
  const source=outlookClients.get(assetId)??receivers.get(assetId),entry=serverFor(account?.email);if(!outlookEnabled||!source||!entry)return {success:false,code:"unknown_account",message:"Compte inconnu."};
  const [key,server]=entry,reference=accountsFor(server,engines.get(key).getSnapshot()).find(a=>norm(a.email)===norm(account.email));
  if(reference.type!==account.type)return {success:false,code:"unknown_account",message:"Protocole incorrect."};
  const service=account.type==="m365"?"m365":direction==="incoming"?account.type:"smtp",host=account.type==="m365"?null:direction==="incoming"?account.incomingHost:account.outgoingHost;
  let targetAddress;
  if(host){
   const dns=assembly.query({type:"network.dns.resolve",targetId:assetId,portId:source.portId,name:host,recordType:"A"});
   if(dns.status!=="ok"||!dns.found||!dns.address)return {success:false,code:"mail_dns_failed",message:"Résolution DNS impossible."};
   targetAddress=dns.address;
   // La résolution réussie ne garantit pas la disponibilité du service.
   // Le contrôle applicatif adressé ci-dessous vérifie le trajet sans ICMP.
  }
  const r=assembly.query({type:"network.applicationReachability",sourceId:assetId,sourcePortId:source.portId,targetId:key,targetPortId:server.portId,service,...(targetAddress===undefined?{}:{targetAddress})});
  if(r.status!=="reachable")return {success:false,code:"mail_network_unreachable",message:"Service de messagerie inaccessible."};
  return {success:true,key};
 }
 function outlookOperation(assetId,account,operation,data={}){
  if(!candidate)fail();const entry=serverFor(account?.email);if(!entry)return {success:false,code:"unknown_account"};
  const [key,server]=entry,engine=make(server,candidate.get(key).exportState());
  const incoming=outlookAccess(assetId,account,"incoming"),outgoing=outlookAccess(assetId,account,"outgoing");
  if(operation==="validate"&&(!incoming.success||!outgoing.success))return incoming.success?outgoing:incoming;
  if(operation==="send"&&!outgoing.success)return outgoing;
  if(!["validate","send"].includes(operation)&&!incoming.success)return incoming;
  const result=operation==="archive"?engine.importArchive(account.email,data.archive):operation==="validate"?engine.validateAccount(account):operation==="send"?engine.send({...data,from:account.email}):operation==="read"?(engine.getSnapshot().messages.some(m=>m.id===data.id&&norm(m.accountEmail)===norm(account.email))?engine.markRead(data.id):{success:false,code:"message_not_found"}):operation==="folder"?engine.changeMessageFolder({...data,accountEmail:account.email}):operation==="emptyTrash"?engine.emptyTrash({...data,accountEmail:account.email}):{success:false,code:"unsupported_operation"};
  if(result.success){validateState(key,engine.exportState());candidate.set(key,engine);}return result;
 }
 return {
  outlookAccess,outlookOperation,
  outlookMessages(assetId,account){const access=outlookAccess(assetId,account,"incoming");if(!access.success)return access;const snapshot=engines.get(access.key).getSnapshot();if(snapshot.failures[account.type==="m365"?"m365Down":"incomingDown"])return {success:false,code:"service_unavailable"};const messages=snapshot.messages.filter(m=>norm(m.accountEmail)===norm(account.email));return {success:true,messages:messages.map(m=>({...m,id:access.key+":"+m.id,canonicalId:m.id,serverId:access.key}))};},
  receiverIds:()=>[...receivers.keys()],
  outlookClientIds:()=>[...new Set([...receivers.keys(),...outlookClients.keys()])],
  serverOverview:key=>{const s=servers.get(key),e=engines.get(key);if(!s||!e)return null;return {domains:e.listDomains(),settings:e.listDomains().map(d=>e.getServerSettings(d)),accounts:accountsFor(s,e.getSnapshot()).map(({email,type})=>({email,type}))};},
  inbox(id){const a=receivers.get(id),client=clients.get(id);if(!a)return null;return {account:a.email,online:client.canRestore(a.email).success,messages:client.sync()};},
  markRead(id,messageId){return clients.get(id)?.markRead(messageId)??{success:false,code:"unknown_account",message:"Compte inconnu."};},
  has:id=>sources.has(id),
  sourceIds:()=>[...sources.keys()],
  config:id=>copy(config[id]),
  configure(id,value){config={...config,[id]:copy(value)};return {success:true};},
  begin(){if(candidate)fail();candidate=new Map(engines);},
  scanClient(id){return {send(c,to,document){
   if(!candidate)fail();
   const key=aliases.get(norm(c.host)),server=servers.get(key);
   if(!server)return {success:false,code:"smtp_invalid_config"};
   const engine=make(server,candidate.get(key).exportState());
   const client=createAssemblySmtpClient({assembly,mailEngine:engine,source:sources.get(id),target:server,hostNames:server.hostNames,requireDns:true});
   const result=client.send(c,to,document);
   // Le serveur de simulation ne relaie pas les messages vers Internet.
   // Le moteur candidat reste isolé si une seule boîte manque.
   if(result.success){
    const count=new Set(to.split(/[;,]/).map(norm)).size;
    if(!count||result.receivedIds?.length!==count)
     return {success:false,code:"smtp_mailbox_missing"};
    validateState(key,engine.exportState());candidate.set(key,engine);
    return {...result,delivery:{serverId:key,messageIds:result.receivedIds}};
   }
   return result;
  }};},
  validate,
  commit(){if(candidate)engines=candidate;candidate=null;},
  rollback(){candidate=null;},
  exportMail:()=>Object.fromEntries([...engines].map(([id,e])=>[id,e.exportState()])),
  exportConfig:()=>copy(config)
 };
}
