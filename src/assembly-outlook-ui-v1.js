import {scanPreview} from "./canon-view.js";
/* Outlook assemblé : projections locales, autorité canonique par serveur. */
import {mountOutlook} from "./outlook.js";
export function mountAssemblyOutlook({root,assembly,assetId,session,commandId}){
 if(!session){root.textContent="Ouvrez une session Windows pour utiliser Outlook.";return {destroy(){root.replaceChildren();}};}
 const query=(type,extra={})=>assembly.query({type,targetId:assetId,sessionId:session.id,...extra});
 const dispatch=(type,params)=>{const r=assembly.dispatch({commandVersion:1,id:commandId(),type,targetId:assetId,params:{sessionId:session.id,...params},expectedRevision:assembly.getSnapshot().revision});return r.status==="applied"?r.result:{success:false,code:r.code,message:r.message};};
 const norm=s=>String(s??"").trim().toLowerCase();
 const initial=query("outlook.profile");if(!initial.success){root.textContent="Profil Outlook indisponible.";return {destroy(){root.replaceChildren();}};}
 let projection=initial.projection,cache=projection.cache,view,closed=false,queued=false,updating=false,validating=false;
 const notice=root.ownerDocument.createElement("p");notice.setAttribute("role","status");root.append(notice);
 const host=root.ownerDocument.createElement("div");root.append(host);
 const operation=(operation,account,data={})=>dispatch("outlook.operation",{operation,account,data});
 const accountFor=email=>query("outlook.profile").projection?.accounts.find(a=>norm(a.email)===norm(email));
 function save(value){
  if(closed||!value)return;
  const previous=query("outlook.profile").projection;if(!previous)return;
  // Les identifiants UI sont des alias ; les paramètres validés viennent du coordinateur.
  const accounts=value.accounts.map(a=>{const validated=previous.accounts.find(b=>norm(b.email)===norm(a.email));return validated?{...validated,id:a.id}:null;}).filter(Boolean);
  const next={...value,accounts,cache:cache.filter(m=>accounts.some(a=>norm(a.email)===norm(m.accountEmail))),drafts:value.drafts.filter(m=>accounts.some(a=>norm(a.email)===norm(m.accountEmail)))};
  if(JSON.stringify(previous)===JSON.stringify(next))return;
  const r=dispatch("outlook.profile.save",{projection:next});if(!r?.success)notice.textContent=r?.message??"Projection non enregistrée.";
 }
 function sync(){
  if(closed||!view||updating)return;
  updating=true;try{
   const accounts=query("outlook.profile").projection?.accounts??[];
   let next=cache.filter(m=>accounts.some(a=>norm(a.email)===norm(m.accountEmail)));
   for(const a of accounts){const r=query("outlook.messages",{email:a.email});if(r.success){next=next.filter(m=>norm(m.accountEmail)!==norm(a.email)).concat(r.messages.map(m=>({...m,accountId:a.id})));}}
   const changed=JSON.stringify(next)!==JSON.stringify(cache);cache=next;
   if(changed)view.update({messages:cache});
   save(view.getProjection());
  }finally{updating=false;}
 }
 function schedule(){if(closed||queued||validating)return;queued=true;queueMicrotask(()=>{queued=false;sync();});}
 const resultFor=(op,email,data)=>{const a=accountFor(email);if(!a)return {success:false,message:"Compte non configuré."};const r=operation(op,a,data);schedule();return r;};
 function canonical(id){return cache.find(m=>m.id===id)?.canonicalId;}
 view=mountOutlook(host,{accounts:projection.accounts,messages:[...cache,...projection.drafts],contacts:projection.contacts,calendarItems:projection.calendar,projection,messageStore:"external",callbacks:{
  onProjectionChange(value){if(view&&!updating)save(value);},
  onTestAccount(account){validating=true;try{return operation("validate",account);}finally{validating=false;}},
  onAccountAdded(){schedule();},
  onAccountRemoved(){schedule();},
  onSend(mail){return resultFor("send",mail.from,{to:mail.to,subject:mail.subject,body:mail.body,...(mail.attachments?{attachments:mail.attachments}:{})});},
  onScanPreview(id,name){
   const message=cache.find(m=>m.id===id);
   return !!message&&scanPreview({root,assembly,assetId,session,commandId},j=>
    j.name===name&&j.delivery?.serverId===message.serverId&&j.delivery?.messageIds.includes(message.canonicalId));
  },
  onMessageRead({id,accountEmail}){const mid=canonical(id);if(!mid)return;const r=resultFor("read",accountEmail,{id:mid});if(!r.success){cache=cache.map(m=>m.id===id?{...m,read:true}:m);}},
  onMessageFolderChange(data){return resultFor("folder",data.accountEmail,{...data,id:canonical(data.id)});},
  onEmptyTrash(data){return resultFor("emptyTrash",data.accountEmail,data);},
  onRestoreArchive({accountEmail,archive}){return resultFor("archive",accountEmail,{archive});},
  listAttachmentFiles(){const readers=assembly.query({type:"storage.readers",targetId:assetId}).readers??[];const files=[];for(const r of readers.filter(r=>r.available)){const list=assembly.query({type:"storage.files",targetId:assetId,letter:r.letter});if(list.success)for(const name of list.files)files.push({name,label:r.letter+" "+name});}return files;}
 }});
 const unsubscribe=assembly.subscribe(schedule);sync();
 return {destroy(){save(view.getProjection());closed=true;unsubscribe();view.destroy();root.replaceChildren();}};
}
