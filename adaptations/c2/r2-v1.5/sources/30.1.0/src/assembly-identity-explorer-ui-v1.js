/* Explorateur Identity Access, sans copie des fichiers ni des permissions. */
export function mountIdentityExplorer({root,assembly,assetId,session,commandId}){
 const doc=root.ownerDocument,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const q=request=>assembly.query({type:"identity.query",request}),items=type=>q({type}).data?.items??[];
 const heading=el("h3","Dossiers et lecteurs réseau"),body=el("div"),notice=el("p");notice.setAttribute("role","status");root.replaceChildren(heading,notice,body);
 if(!session){body.textContent="Ouvrez une session Windows pour accéder aux dossiers.";return {destroy(){root.replaceChildren();}};}
 let selected=null,folderId=null,networkAccount=null,credentialRevision=null;
 const button=(title,fn)=>{const b=el("button",title);b.type="button";b.onclick=fn;return b;};
 const field=(title,n)=>{const l=el("label",title+" ");l.append(n);return l;};
 const auth=()=>networkAccount?{credentialAccountId:networkAccount,credentialRevision}:{};
 function command(type,params){const r=assembly.dispatch({commandVersion:1,id:commandId(),type:"identity.command",targetId:"identity",params:{request:{type,actorSessionId:session.id,params}},expectedRevision:assembly.getSnapshot().revision});const result=r.status==="applied"?r.result:r;notice.textContent=result.code??result.message??"";notice.dataset.success=String(result.success===true);return result;}
 // Les notifications de sauvegarde et de réaffichage ne sont pas des essais.
 function inspect(request){
  if(!assembly.traceOperation)return q(request);
  let answer;
  const minimal={type:request.type,actorSessionId:session.id,params:{shareId:request.shareId,folderId:request.folderId,
   fileId:request.fileId,credentialAccountId:request.credentialAccountId}};
  const outcome=assembly.traceOperation({source:"assembly",action:"identity.query",targetId:assetId,request:{params:{request:minimal}}},()=>{
   answer=q(request);
   return {success:answer.success,code:answer.code};
  });
  return answer??outcome;
 }
 function refresh(explicit=false){
  body.replaceChildren();
  const folders=items("folder.list"),shares=items("share.list"),files=q({type:"file.list",sessionId:session.id}).data?.items??[],accounts=items("account.list");
  const active=q({type:"session.list",machineId:assetId}).data?.items?.find(s=>s.id===session.id&&s.active);
  if(!active){body.textContent="Session fermée.";return;}
  const select=el("select");select.name="identity-resource";
  select.add(new Option("Choisir un dossier ou lecteur",""));
  for(const f of folders.filter(f=>f.machineId===assetId&&!f.parentId))select.add(new Option(f.name,"local:"+f.id));
  for(const d of active.mappedDrives){const share=shares.find(s=>s.id===d.shareId);if(share)select.add(new Option(d.letter+": "+share.name,"smb:"+share.id));}
  for(const sh of shares.filter(s=>!active.mappedDrives.some(d=>d.shareId===s.id)))select.add(new Option("Partage : "+sh.name,"smb:"+sh.id));
  if(![...select.options].some(o=>o.value===selected)){selected=null;folderId=null;}
  select.value=selected??"";select.onchange=()=>{selected=select.value||null;folderId=null;networkAccount=null;credentialRevision=null;notice.textContent="";refresh(true);};
  body.append(field("Emplacement",select));
  if(!selected)return;
  const [kind,id]=selected.split(":"),remote=kind==="smb",share=remote?shares.find(s=>s.id===id):null;
  if(remote){
   const details=el("details"),summary=el("summary","Autre identité SMB"),account=el("select"),secret=el("input");secret.type="password";secret.inputMode="numeric";secret.autocomplete="off";
   account.add(new Option("Identité Windows",""));for(const a of accounts.filter(a=>a.kind==="domain"||a.ownerId===share.machineId))account.add(new Option(a.login,a.id));account.value=networkAccount??"";
   details.append(summary,field("Compte",account),field("Code fictif",secret),button("Appliquer",()=>{const raw=secret.value;secret.value="";if(account.value&&(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw)))){notice.textContent="Code fictif invalide.";return;}networkAccount=account.value||null;credentialRevision=networkAccount?Number(raw):null;refresh(true);}));body.append(details);
  }
  const baseId=remote?share.folderId:id;if(!folderId)folderId=baseId;
  let folder=folders.find(f=>f.id===folderId);
  if(!folder){folderId=baseId;folder=folders.find(f=>f.id===baseId);}
  if(!folder){body.append(el("p","Dossier indisponible."));return;}
  const access=remote?(explicit===true?inspect:q)({type:"smb.folderBrowse",sessionId:session.id,shareId:id,folderId,...auth()}):q({type:"access.evaluateLocal",sessionId:session.id,folderId,operation:"read"});
  if(!access.success){body.append(el("p",access.code??"Accès refusé."));if(folderId!==baseId)body.append(button("Retour",()=>{folderId=baseId;refresh(true);}));return;}
  body.append(el("h4",folder.name));
  if(folderId!==baseId)body.append(button("Dossier parent",()=>{folderId=folder.parentId??baseId;refresh(true);}));
  const children=remote?access.data.folders:folders.filter(f=>f.parentId===folderId&&q({type:"access.evaluateLocal",sessionId:session.id,folderId:f.id,operation:"read"}).success);
  const documents=remote?access.data.files:files.filter(f=>f.folderId===folderId);
  const list=el("ul");for(const f of children){const li=el("li");li.append(button(f.name,()=>{folderId=f.id;refresh(true);}));list.append(li);}body.append(list);
  const preview=el("pre"),fileList=el("ul"),name=el("input"),content=el("textarea");name.name="identity-file-name";content.name="identity-file-content";
  const prefix=remote?"smb.":"",common=()=>remote?{shareId:id,...auth()}:{};
  for(const f of documents){const li=el("li");
   li.append(button(f.name,()=>{const r=(remote?inspect:q)(remote?{type:"smb.fileRead",sessionId:session.id,shareId:id,fileId:f.id,...auth()}:{type:"file.read",sessionId:session.id,fileId:f.id});preview.textContent=r.success?r.data.file.content:r.code; if(r.success){name.value=f.name;content.value=r.data.file.content;}}),
    button("Renommer "+f.name,()=>command(prefix+(remote?"fileRename":"file.rename"),{...common(),fileId:f.id,name:name.value})),
    button("Modifier "+f.name,()=>command(prefix+(remote?"fileUpdate":"file.update"),{...common(),fileId:f.id,content:content.value})),
    button("Supprimer "+f.name,()=>command(prefix+(remote?"fileDelete":"file.delete"),{...common(),fileId:f.id})));fileList.append(li);
  }
  body.append(fileList,preview,field("Nom",name),field("Contenu",content),
   button("Créer un fichier",()=>command(remote?"smb.fileCreate":"file.create",{...common(),folderId,name:name.value,content:content.value})),
   button("Créer un dossier",()=>command(remote?"smb.folderCreate":"folder.create",{...common(),...(remote?{folderId}:{machineId:assetId,parentId:folderId}),name:name.value})),
   button("Renommer le dossier",()=>command(remote?"smb.folderRename":"folder.rename",{...common(),folderId,name:name.value})),
   button("Supprimer le dossier",()=>{const parent=folder.parentId;const r=command(remote?"smb.folderDelete":"folder.delete",{...common(),folderId});if(r.success){folderId=parent??baseId;refresh(true);}}));
 }
 const unsub=assembly.subscribe(()=>refresh());refresh();return {destroy(){unsub();root.replaceChildren();}};
}
