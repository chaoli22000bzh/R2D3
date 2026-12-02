/* Client-side mail projection, no additional canonical mailbox or transport.
 * Incoming and outgoing observations are separate. Existing local messages
 * remain available offline; no automatic sending or replay. */
const norm=s=>String(s??"").trim().toLowerCase();
const fail=(code,message)=>({success:false,code,message});
export function createMailNetworkClient({getEngine,observe,accounts=[]}={}){
 if(typeof getEngine!=="function"||typeof observe!=="function")throw Error("Dépendances client mail requises");
 const known=new Map(),local=new Map(),locallyRead=new Set();
 for(const a of accounts)if(a?.email)known.set(norm(a.email),{...a});
 function access(account,direction){
  if(!account)return fail("unknown_account","Compte inconnu.");
  const engine=getEngine(),failure=engine.getSnapshot().failures;
  const service=account.type==="m365"?"m365":direction==="incoming"?account.type:"smtp";
  const host=account.type==="m365"?null:direction==="incoming"?account.incomingHost:account.outgoingHost;
  if(failure[service==="m365"?"m365Down":direction==="incoming"?"incomingDown":"smtpDown"])return fail("service_unavailable","Service de messagerie indisponible.");
  const r=observe({accountEmail:account.email,service,host,direction});
  return r?.status==="ok"&&r.success===true?{success:true}:fail("mail_network_unreachable",r?.reason||"Serveur de messagerie inaccessible.");
 }
 function sync(){
  const messages=getEngine().getSnapshot().messages;
  for(const [email,a] of known){
   if(!access(a,"incoming").success)continue;
   for(const [id,m] of local)if(norm(m.accountEmail)===email)local.delete(id);
   for(const m of messages)if(norm(m.accountEmail)===email){
    if(m.read)locallyRead.delete(m.id);
    local.set(m.id,locallyRead.has(m.id)?{...m,read:true}:m);
   }
   for(const id of locallyRead)if(!messages.some(m=>m.id===id))locallyRead.delete(id);
  }
  return [...local.values()].map(m=>structuredClone(m));
 }
 function validateAccount(account){
  const incoming=access(account,"incoming");if(!incoming.success)return incoming;
  const outgoing=access(account,"outgoing");if(!outgoing.success)return outgoing;
  const r=getEngine().validateAccount(account);
  if(r.success){known.set(norm(account.email),{...account});sync();}
  return r;
 }
 function send(mail){
  const a=known.get(norm(mail.from)),check=access(a,"outgoing");if(!check.success)return check;
  const r=getEngine().send(mail);
  if(r.success){
   const sent=getEngine().getSnapshot().messages.find(m=>m.id===r.messageId);
   if(sent)local.set(sent.id,sent);
   sync();
  }
  return r;
 }
 function markRead(id){
  const m=local.get(id);if(!m)return fail("message_not_found","Courriel indisponible.");
  if(!access(known.get(norm(m.accountEmail)),"incoming").success){m.read=true;locallyRead.add(id);return {success:true,code:"read_local"};}
  const r=getEngine().markRead(id);if(r.success)sync();return r;
 }
 function mutate(method,data){
  const check=access(known.get(norm(data.accountEmail)),"incoming");if(!check.success)return check;
  const r=getEngine()[method](data);if(r.success)sync();return r;
 }
 return {sync,validateAccount,send,markRead,changeMessageFolder:data=>mutate("changeMessageFolder",data),emptyTrash:data=>mutate("emptyTrash",data),canRestore:email=>access(known.get(norm(email)),"incoming")};
}
