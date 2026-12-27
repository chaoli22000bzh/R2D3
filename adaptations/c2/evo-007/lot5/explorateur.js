// Point d'entrée du bureau. Aucune copie persistante des contenus ou des autorisations.
export function mountIdentityExplorer(options){
 const {root,assembly,assetId,session,commandId,initial,remote:distance=false}=options
 const document=root.ownerDocument
 const host=document.createElement('div')
 host.style.height='100%'
 root.replaceChildren(host)
 const ui=host.attachShadow({mode:'open'})
 ui.innerHTML=`<style>/* THEME */</style><div id="ntfs" open>
 <main><div class="title" id="caption"></div>
 <nav><button id="back" title="Précédent">←</button><button id="next" title="Suivant">→</button><button id="up" title="Dossier parent">↑</button><div id="path"></div><button id="refresh" title="Actualiser (F5)">↻</button></nav>
 <div class="tools" id="tools"><button id="folder" class="primary">＋ Dossier</button><button id="file">＋ Fichier</button><button id="open">Ouvrir</button><button id="rename">Renommer</button><button id="delete">Supprimer</button><button id="props">Propriétés</button><button id="auth">Identité SMB…</button><button id="usb" class="push" aria-describedby="physical">USB…</button></div><div id="physical" hidden>En prise en main distante, le branchement et l’éjection des clés USB nécessitent une intervention sur place.</div>
 <div class="workspace"><aside id="tree"></aside><section><div id="where"></div><table><thead><tr><th>Nom</th><th>Type</th></tr></thead><tbody id="list"></tbody></table><div class="empty" id="empty"></div></section></div>
 <footer><span id="count"></span><span id="msg" role="status"></span></footer></main></div>`
 /* OUTILS */
 const $=id=>ui.getElementById(id),frame=$('ntfs'),list=$('list')
 const query=(type,args={})=>assembly.query({type,targetId:assetId,...args})
 const ask=(type,args={})=>assembly.query({type:'identity.query',request:{type,...args}})
 const items=type=>ask(type+'.list').data?.items||[]
 const rev=()=>assembly.getSnapshot().revision
 const by=(a,id)=>a.find(x=>x.id===id)
 const slash=String.fromCharCode(92),unc=s=>slash+slash+machine(s.machineId)+slash+s.name
 const machine=id=>by(state.assets,id)?.name||id
 const say=t=>$('msg').textContent=t
 const text=(tag,t)=>{const n=document.createElement(tag);n.textContent=t;return n}
 const saved=new Map(),home={kind:'local'},history=[initial||home]
 let loc=history[0],pos=0,state,rows=[],access,auth={},popup,busy=false,dead=false,propsDispose,version
 const key=()=>JSON.stringify(loc),selected=()=>rows.find(x=>x.key===saved.get(key()))
 const remote=()=>loc.kind==='network'||loc.kind==='mapped'
 const share=()=>by(state.shares,loc.share)
 const credentials=()=>({shareId:loc.share,...auth})
 const req=()=>({sessionId:session.id,...credentials()})
 const errors={credential_rejected:'Code fictif refusé.',identity_not_recognized:'Identité non reconnue.',share_insufficient_permission:'Accès refusé par le partage SMB.',ntfs_insufficient_permission:'Accès refusé par les permissions NTFS.',duplicate_folder:'Ce dossier existe déjà.',invalid_file:'Nom déjà pris ou fichier invalide.',invalid_file_name:'Nom de fichier invalide ou déjà pris.',invalid_or_duplicate_folder:'Nom de dossier invalide ou déjà pris.',folder_not_empty:'Le dossier contient des éléments ou reste partagé.',file_exists:'Ce fichier existe déjà.',administrator_required:'Droits administratifs requis.',server_unreachable:'Serveur inaccessible.',service_unavailable:'Service indisponible.',letter_conflict:'Lettre de lecteur indisponible.'}
 const failure=r=>(errors[r.code]||'Opération refusée.')+' ('+(r.code||r.status||'indisponible')+')'
 // Seuls les gestes explicites déclenchent une preuve de consultation SMB.
 function inspect(type,args,explicit){
  if(!explicit||!assembly.traceOperation)return ask(type,args)
  let result
  const minimal={type,actorSessionId:session.id,params:{shareId:args.shareId,folderId:args.folderId,fileId:args.fileId,credentialAccountId:args.credentialAccountId}}
  const outcome=assembly.traceOperation({source:'assembly',action:'identity.query',targetId:assetId,request:{params:{request:minimal}}},()=>{
   result=ask(type,args);return {success:result.success,code:result.code}
  })
  return result||outcome
 }
 function read(){
  const assets=query('asset.list').assets||[],pc=by(assets,assetId)
  const active=session&&items('session').find(x=>x.id===session.id&&x.machineId===assetId&&x.active&&x.accountId===session.accountId)
  const accounts=items('account'),actor=by(accounts,active?.accountId)
  if(!pc||pc.poweredOn===false||pc.status&&pc.status!=='En service'||!active||!actor?.enabled||actor.locked)return null
  const drives=active.mappedDrives||[],readers=query('storage.readers').readers||[]
  const spaces=query('storage.usb.list').spaces||[],ports=(pc.ports||[]).filter(p=>p.type==='usb-a'&&!p.connectedCableIds?.length&&!spaces.some(s=>s.mount?.portId===p.id))
  return {assets,pc,actor,accounts,drives,readers,ports,spaces,folders:items('folder'),shares:items('share'),
   admin:!!ask('identity.administration',{machineId:assetId,accountId:actor.id}).data?.allowed}
 }
 const mappedLetter=d=>d.letter.replace(/:$/,'')+':'
 const conflict=l=>state.readers.filter(x=>x.letter===l).length+state.drives.filter(x=>mappedLetter(x)===l).length>1
 const localOK=(folderId,operation)=>ask('access.evaluateLocal',{folderId,operation,sessionId:session.id}).success
 const smbWrite=id=>{
  const r=ask('access.evaluateSmb',{...req(),operation:'write'})
  return !!r.success&&['write','admin'].includes(ask('ntfs.effectivePermission',{accountId:r.data.networkAccountId,folderId:id}).data?.level)
 }
 const folderRow=x=>({id:x.id,key:'d/'+x.id,name:x.name,dir:true})
 function project(explicit){
  rows=[]
  const denied=(why,path='Emplacement indisponible')=>({path,why})
  if(loc.kind==='volume'){
   const v=state.readers.find(x=>x.spaceId===loc.volume&&x.letter===loc.letter)
   if(!v?.available||conflict(loc.letter))return denied('Lecteur absent, indisponible ou lettre en conflit.')
   const r=query('storage.files',{letter:v.letter})
   if(!r.success)return denied(failure(r))
   rows=r.files.map(name=>({name,key:'v/'+name,flat:true}))
   return {path:v.name+' ('+v.letter+')',write:true,flat:true,info:'Stockage · Noms de fichiers uniquement'}
  }
  const dirs=state.folders
  if(!remote()&&!loc.folder){
   rows=dirs.filter(x=>x.machineId===assetId&&!x.parentId&&localOK(x.id,'read')).map(folderRow)
   return {path:'Ce PC › Dossiers locaux',root:true,write:state.admin,info:'Dossiers locaux · Permissions NTFS'}
  }
  let folder=by(dirs,loc.folder),base,files,children,write,sharePath
  if(remote()){
   const sh=share()
   if(!sh)return denied('Partage supprimé.')
   if(loc.kind==='mapped'&&(!state.drives.some(d=>d.shareId===sh.id&&mappedLetter(d)===loc.letter)||conflict(loc.letter)))return denied('Lecteur réseau déconnecté ou lettre en conflit.')
   base=sh.folderId;sharePath=(loc.letter?loc.letter+' › ':'')+unc(sh)
   const result=inspect('smb.folderBrowse',{...req(),folderId:loc.folder},explicit)
   if(!result.success)return {...denied(failure(result),result.code==='folder_not_found'?'Dossier indisponible':sharePath),authenticate:true,parent:loc.folder!==base?{...loc,folder:base}:null}
   folder=result.data.folder;children=result.data.folders;files=result.data.files;write=smbWrite(folder.id)
  }else{
   if(!folder||folder.machineId!==assetId)return denied('Dossier supprimé.')
   if(!localOK(folder.id,'read'))return denied('Accès NTFS refusé.')
   children=dirs.filter(x=>x.parentId===folder.id&&localOK(x.id,'read'))
   files=(ask('file.list',{sessionId:session.id}).data?.items||[]).filter(x=>x.folderId===folder.id)
   write=localOK(folder.id,'write')
  }
  const names=[]
  for(let x=folder;x&&x.id!==base;x=by(dirs,x.parentId))names.unshift(x.name)
  rows=children.map(folderRow).concat(files.map(x=>({id:x.id,key:'f/'+x.id,name:x.name})))
  const user=by(state.accounts,auth.credentialAccountId)||state.actor
  return {path:[sharePath||'Dossiers locaux',...names].join(' › '),write,authenticate:remote(),
   parent:folder.id===base?null:folder.parentId?{...loc,folder:folder.parentId}:home,
   info:(remote()?'SMB · '+user.login:'NTFS')+(write?' · Lecture et écriture':' · Lecture seule')}
 }
 function tree(){
  const t=$('tree');t.replaceChildren()
  function link(label,target,kind,disabled=false){
   const b=text('button','');b.innerHTML=icon(kind);b.append(label);b.disabled=disabled;b.onclick=()=>go(target)
   if(JSON.stringify(target)===key()){b.className='sel';b.setAttribute('aria-current','location')}
   t.append(b)
  }
  t.append(text('b','Ce PC'));link('Dossiers locaux',home,'folder')
  for(const v of state.readers){
   const bad=conflict(v.letter)
   link(v.name+' ('+v.letter+')'+(bad?' · Conflit':''),{kind:'volume',volume:v.spaceId,letter:v.letter},'pc',bad||!v.available)
  }
  t.append(text('b','Lecteurs réseau'))
  for(const d of state.drives){
   const sh=by(state.shares,d.shareId),letter=mappedLetter(d),bad=conflict(letter)
   link((sh?.name||'Indisponible')+' ('+letter+')'+(bad?' · Conflit':''),{kind:'mapped',letter,share:d.shareId,folder:sh?.folderId},'domain',bad||!sh)
  }
  if(!state.drives.length)t.append(text('small','Aucun lecteur connecté'))
  t.append(text('b','Réseau'))
  for(const s of state.shares)link(unc(s),{kind:'network',share:s.id,folder:s.folderId},'domain')
 }
 function mark(){
  const item=selected(),editable=item&&!item.flat&&(item.dir?(remote()?smbWrite(item.id):localOK(loc.folder||item.id,'write')):access.write)
  highlighted(list,rows.map(r=>r.key),item?.key)
  $('open').disabled=!item||item.flat
  $('rename').disabled=$('delete').disabled=!editable
  $('props').disabled=!item?.dir||remote()||!state?.admin
 }
 function paint(explicit=false,message=''){
  if(dead)return
  version=rev();state=read()
  if(!state){auth={};saved.clear();rows=[];access={path:'Session indisponible',why:'Session fermée, compte bloqué ou machine indisponible.'};$('tree').replaceChildren();dismiss();propsDispose?.()}
  else {access=project(explicit);tree()}
  $('caption').innerHTML=icon('folder')+' Explorateur de fichiers'
  if(state)$('caption').append(text('span',state.pc.name+' · '+state.actor.login))
  $('path').textContent=access.path;$('path').title=access.path
  $('where').textContent=access.why||access.info
  $('up').disabled=!access.parent;$('back').disabled=!state||!pos;$('next').disabled=!state||pos===history.length-1
  $('folder').disabled=!access.write||access.flat===true;$('file').disabled=!access.write||access.root===true
  $('auth').disabled=!access.authenticate
  $('physical').hidden=!distance
  $('usb').disabled=distance||!state||!state.spaces.some(s=>s.type==='usb')
  rows.sort((a,b)=>Number(!!b.dir)-Number(!!a.dir)||a.name.localeCompare(b.name,'fr',{numeric:true}))
  list.replaceChildren()
  for(const x of rows){
   const tr=text('tr',''),td=text('td','');tr.dataset.row=''
   td.innerHTML=icon(x.dir?'folder':'prop');td.append(x.name)
   tr.append(td,text('td',x.dir?'Dossier':x.flat?'Fichier':'Fichier texte'));list.append(tr)
  }
  if(!selected())saved.delete(key())
  bindList(list,rows.map(x=>x.key),()=>selected()?.key,k=>{saved.set(key(),k);mark()},openItem)
  mark()
  $('empty').textContent=rows.length||access.why?'':'Ce dossier est vide.'
  $('count').textContent=rows.length+' élément(s)';say(message)
 }
 function go(target,record=true){
  if(!state||!target)return
  if(target.share!==loc.share||target.kind!==loc.kind)auth={}
  if(record){history.splice(++pos);history.push(target)}
  loc=target;paint(true)
 }
 function dismiss(){if(popup){popup.close();popup.remove();popup=null;frame.querySelector("main").inert=false;(list.querySelector(".sel")||list).focus()}}
 function update(force=false){
  if(busy||dead)return
  if(!force&&version===rev())return
  const focus=list.contains(ui.activeElement),changed=version!==rev()||!read()
  const lost=popup&&changed
  if(lost)dismiss()
  paint(false,lost?'Modification concurrente. Modifications provisoires abandonnées.':force?'Affichage actualisé.':'')
  if(focus)(list.querySelector('.sel')||list).focus()
 }
 function dialog(title,action,run){
  dismiss()
  const d=document.createElement('dialog');popup=d;d.setAttribute('aria-label',title)
  d.innerHTML='<div class="title"></div><div class="inner"><div class="fields"></div><div class="error" role="alert"></div><div class="row"><button class="ok"></button><button class="cancel"></button></div></div>'
  d.firstChild.textContent=title
  const fields=d.querySelector('.fields'),ok=d.querySelector('.ok'),cancel=d.querySelector('.cancel')
  ok.textContent=action;cancel.textContent='Annuler';cancel.onclick=dismiss
  d.oncancel=e=>{e.preventDefault();dismiss()}
  const fail=m=>d.querySelector('.error').textContent=m
  ok.onclick=()=>{
   if(!d.open)return
   if(rev()!==version||!read()){update(true);return}
   run(fail)
  }
  d.onkeydown=e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();ok.click()}}
  frame.append(d)
  const field=(label,kind='input',value='')=>{
   const l=text('label',label),n=document.createElement(kind);n.value=value;l.append(n);fields.append(l);return n
  }
  return {field,fields,ok,cancel,show(focus){frame.querySelector("main").inert=true;d.show();(focus||cancel).focus()}}
 }
 function send(type,params,fail){
  const storage=type.startsWith('storage.')
  const c={commandVersion:1,id:commandId(),expectedRevision:version,type:storage?type:'identity.command',targetId:storage?assetId:'identity',
   params:storage?params:{request:{type,actorSessionId:session.id,params}}}
  let result
  busy=true
  try{result=assembly.dispatch(c)}finally{busy=false}
  if(dead)return
  if(result.status!=='applied'){
   if(result.code==='revision_conflict'||rev()!==version||!read()){
    dismiss();paint(false,'Conflit ou session indisponible. Modifications provisoires abandonnées.')
   }else fail(failure(result))
   return
  }
  const changed=rev()!==version+1
  dismiss()
  const created=result.result?.data
  if(created?.file||created?.folder)saved.set(key(),created.file?'f/'+created.file.id:'d/'+created.folder.id)
  if(type==='storage.usb.mount'&&!changed){
   const drive=query('storage.readers').readers?.find(x=>x.spaceId===params.spaceId)
   if(drive)go({kind:'volume',volume:drive.spaceId,letter:drive.letter})
  }
  if(type==='storage.usb.remove'&&loc.volume===params.spaceId)go(home)
  paint(false,changed?'Commande appliquée. État concurrent actualisé.':'Commande appliquée.')
 }
 function mutate(action,item){
  if(!state||version!==rev()){update(true);return}
  const create=action==='create',remove=action==='delete',edit=action==='update',dir=!!item.dir
  const title=create?(dir?'Nouveau dossier':'Nouveau fichier'):edit?item.name:(remove?'Supprimer':'Renommer')+' « '+item.name+' »'
  let value='',input,content
  if(edit){
   const res=remote()?inspect('smb.fileRead',{...req(),fileId:item.id},true):ask('file.read',{sessionId:session.id,fileId:item.id})
   if(!res.success){say(failure(res));return}
   value=res.data.file.content
  }
  const label=create?'Créer':remove?'Supprimer':edit?access.write?'Enregistrer':'Fermer':'Renommer'
  const d=dialog(title,label,fail=>{
   if(edit&&!access.write){dismiss();return}
   if(input&&!input.value.trim())return fail('Saisissez un nom.')
   if(access.flat)return send('storage.file.write',{letter:loc.letter,file:input.value},fail)
   const kind=dir?'folder':'file'
   const type=remote()?'smb.'+kind+action[0].toUpperCase()+action.slice(1):kind+'.'+action
   const params=remote()?credentials():{}
   if(create&&dir&&!remote())Object.assign(params,{machineId:assetId,parentId:loc.folder||null})
   else if(create)params.folderId=loc.folder
   else params[kind+'Id']=item.id
   if(input)params.name=input.value
   if(content)params.content=content.value
   send(type,params,fail)
  })
  d.fields.append(text('p',access.path))
  if(remove)d.fields.append(text('p','Confirmer la suppression de « '+item.name+' » ?'))
  else{
   if(!edit)input=d.field('Nom','input',create?dir?'Nouveau dossier':'Nouveau.txt':item.name)
   if(!dir&&!access.flat&&(edit||create)){
    content=d.field(access.write?'Contenu':'Contenu · Lecture seule','textarea',value)
    content.maxLength=20000;content.readOnly=!access.write
    if(!access.write)d.cancel.hidden=true
   }
  }
  d.show(input||content);input?.select()
 }
 function openItem(){
  const item=selected()
  if(!item||item.flat)return
  if(item.dir)go({...loc,folder:item.id})
  else mutate('update',item)
 }
 function identity(){
  const d=dialog('Identité SMB','Appliquer',fail=>{
   const raw=code.value;code.value=''
   if(user.value&&(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw))))return fail('Saisissez le code fictif numérique.')
   auth=user.value?{credentialAccountId:user.value,credentialRevision:Number(raw)}:{}
   dismiss();paint(true)
  })
  d.fields.append(text('p',unc(share())))
  const user=d.field('Compte','select'),code=d.field('Code fictif')
  code.type='password';code.autocomplete='off';code.inputMode='numeric'
  user.add(new Option('Identité Windows · '+state.actor.login,''))
  const ad=ask('domain.status',{sourceMachineId:assetId}).data?.domain?.shortName||'Domaine'
  for(const a of state.accounts)if(a.kind==='domain'||a.ownerId===share().machineId)
   user.add(new Option((a.kind==='domain'?ad:machine(a.ownerId))+slash+a.login,a.id))
  user.value=auth.credentialAccountId||''
  user.onchange=()=>{code.disabled=!user.value;code.value=''};user.onchange();d.show(user)
 }
 function usb(){
  if(distance||!state)return
  const free=[...'DEFGHIJKLMNOPQRSTUVWXYZ'].find(l=>!state.readers.some(x=>x.letter===l+':'))
  const conflict=!free||state.drives.some(x=>mappedLetter(x)===free+':')
  const d=dialog('Périphériques USB','Brancher',fail=>{
   const s=by(state.spaces,key.value)
   if(!s||s.mount&&s.mount.assetId!==assetId)return fail('Clé indisponible.')
   if(s.mount)return send('storage.usb.remove',{spaceId:s.id},fail)
   if(conflict)return fail('Lettre indisponible ou déjà utilisée par un lecteur réseau.')
   if(!port.value)return fail('Choisissez un port libre.')
   send('storage.usb.mount',{spaceId:s.id,portId:port.value},fail)
  })
  const key=d.field('Clé USB','select'),port=d.field('Port USB','select'),notice=text('p','')
  const keys=state.spaces.filter(x=>x.type==='usb')
  const mounted=keys.filter(x=>x.mount?.assetId===assetId)
  const preferred=mounted.find(x=>loc.kind==='volume'&&loc.volume===x.id)
    ||mounted[0]||keys.find(x=>x.reserve&&!x.mount)||keys.find(x=>!x.mount)||keys[0]
  for(const s of keys){
   const suffix=s.mount?' · '+machine(s.mount.assetId)+' ('+s.mount.letter+')':s.reserve?' · Clé vierge disponible':''
   key.add(new Option(s.name+suffix,s.id))
  }
  key.value=preferred.id
  for(const p of state.ports)port.add(new Option(p.name||p.id,p.id))
  d.fields.append(notice)
  key.onchange=()=>{
   const m=by(state.spaces,key.value)?.mount,other=m&&m.assetId!==assetId
   d.ok.textContent=m?'Éjecter':'Brancher';port.disabled=!!m
   d.ok.disabled=!!other||!m&&(conflict||!port.value)
   notice.textContent=other?'Clé déjà utilisée sur une autre machine.':m?'Lecteur '+m.letter:!port.value?'Aucun port libre.':conflict?'Lettre indisponible ou déjà utilisée par un lecteur réseau.':'Lettre automatique attribuée par Stockage : '+free+':'
  }
  key.onchange();d.show(key)
 }
 function properties(){
  const item=selected()
  if(!item?.dir||!state?.admin||remote()||version!==rev()){update(true);return}
  propsDispose?.()
  const holder=document.createElement('div');holder.dataset.folder=item.id;host.after(holder)
  const shadow=holder.attachShadow({mode:'open'}),dispose=mountNtfs(shadow,options)
  propsDispose=()=>{propsDispose=null;dispose();holder.remove()}
  const dialog=shadow.getElementById('ntfs')
  dialog.addEventListener('close',()=>{if(holder.isConnected)propsDispose?.()},{once:true})
  shadow.getElementById('launchNtfs').click()
 }
 $('folder').onclick=()=>mutate('create',{dir:true})
 $('file').onclick=()=>mutate('create',{})
 $('rename').onclick=()=>mutate('rename',selected())
 $('delete').onclick=()=>mutate('delete',selected())
 $('props').onclick=properties;$('open').onclick=openItem
 $('auth').onclick=identity;$('usb').onclick=usb
 $('back').onclick=()=>go(history[--pos],false);$('next').onclick=()=>go(history[++pos],false)
 $('up').onclick=()=>go(access.parent);$('refresh').onclick=()=>update(true)
 frame.addEventListener('keydown',e=>{
  if(e.key==='F5'){e.preventDefault();update(true);return}
  if(popup){if(e.key==='Escape'){e.preventDefault();e.stopPropagation();dismiss()}return}
  const action=e.altKey?{ArrowLeft:'back',ArrowRight:'next',ArrowUp:'up',Enter:'props'}[e.key]:e.ctrlKey&&e.shiftKey&&e.key.toLowerCase()==='n'?'folder':{F2:'rename',Delete:'delete'}[e.key]
  if(action){e.preventDefault();e.stopPropagation();$(action).click()}
 },true)
 const theme=()=>frame.classList.toggle('dark',(document.documentElement.dataset.ctpTheme||'').includes('dark'))
 const observer=new MutationObserver(theme)
 observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-ctp-theme']});theme()
 const stop=assembly.subscribe(()=>update())
 paint()
 return {destroy(){dead=true;stop();observer.disconnect();dismiss();propsDispose?.();auth={};host.remove()}}
}
