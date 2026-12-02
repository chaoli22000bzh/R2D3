/* Client SMTP de numérisation : Mail Core reste propriétaire des messages. */
export function createSmtpScanClient({mailEngine,networkEngine,sourceId,targetId,hostNames=[],requireDns=false}={}){
 if(!mailEngine?.sendSmtp||!networkEngine?.query||!sourceId||!targetId)throw Error("Dépendances SMTP requises.");
 const fail=(code,message)=>({success:false,code,message});
 function send(config,to,document){
  if(!config||typeof config.host!=="string"||!hostNames.some(h=>h.toLowerCase()===config.host.trim().toLowerCase()))return fail("smtp_invalid_config","Configuration SMTP incorrecte.");
  const reach=networkEngine.query({type:"network.applicationReachability",sourceId,targetId,service:"smtp"});
  const service=networkEngine.query({type:"network.applicationService",targetId,service:"smtp"});
  if(service.status!=="available")return fail("smtp_unavailable","Service SMTP indisponible.");
  if(reach.status!=="reachable")return fail("smtp_unreachable","Serveur SMTP inaccessible.");
  if(requireDns){
   const target=networkEngine.getSnapshot?.().objectsById?.[targetId]?.config?.ipv4?.address;
   const answer=networkEngine.query({type:"dns.resolve",sourceId,name:config.host.trim().toLowerCase(),recordType:"A"});
   if(!target||answer.status!=="ok"||!answer.found||answer.address!==target)return fail("smtp_dns_failed","Résolution DNS SMTP impossible ou adresse incorrecte.");
  }
  const r=mailEngine.sendSmtp(config,{from:config.email,to,subject:"Document numérisé",body:"Veuillez trouver le document numérisé en pièce jointe.",attachments:[{name:document,type:"application/pdf"}]});
  if(r.success)return r;
  const code=["outgoingUsername","outgoingPassword","unknown_account"].includes(r.code)?"smtp_auth_failed":r.code==="smtp_unavailable"?"smtp_unavailable":r.code==="invalid_recipient"?"smtp_invalid_recipient":["outgoingHost","outgoingPort","outgoingSecurity","invalid_account"].includes(r.code)?"smtp_invalid_config":"smtp_transfer_error";
  return fail(code,r.message);
 }
 return {send};
}
