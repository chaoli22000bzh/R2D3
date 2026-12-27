// Cette vue ne conserve que des références de sélection, sans droit calculé.
const smbEntry=document.createElement('div')
smbEntry.className='smb-entry'
smbEntry.innerHTML='<label>Session cliente <select name="smb-client-session"></select></label><button type="button" id="launchSmb">Tester un partage…</button><span role="status"></span>'
$('launchNtfs').before(smbEntry)
const picker=smbEntry.querySelector('select'),launch=$('launchSmb'),hint=smbEntry.querySelector('span')
let choice='',target='',popup=null,serial=0,previous='',shareStamp='',testing=false
const numbers=new Map()
const identityKey=x=>JSON.stringify([x.id,x.machineId,x.accountId])
function clients(){
 if(remote||!smbTests)return null
 const machines=assembly.query({type:'asset.list'}).assets||[],accounts=items('account'),sessions=items('session')
 const server=machines.find(x=>x.id===assetId),operator=accounts.find(a=>a.id===session.accountId)
 if(!server||server.poweredOn===false||server.status&&server.status!=='En service'||!operator?.enabled||operator.locked||
  !sessions.some(x=>x.active&&x.machineId===assetId&&x.id===session.id&&x.accountId===operator.id)||
  !ask('identity.administration',{machineId:assetId,accountId:operator.id}).data?.allowed)return null
 const domainId=ask('domain.status',{sourceMachineId:assetId}).data?.domain?.id
 const rows=[]
 for(const x of sessions){
  if(!x.active||x.machineId===assetId)continue
  const pc=machines.find(a=>a.id===x.machineId),a=accounts.find(a=>a.id===x.accountId)
  if(!pc||pc.poweredOn===false||pc.status!=='En service'||!a?.enabled||a.locked||a.kind!=='domain'||a.ownerId!==domainId)continue
  if(ask('identity.machine',{machineId:x.machineId}).data?.machine?.kind!=='computer')continue
  const key=identityKey(x)
  if(!numbers.has(key))numbers.set(key,++serial)
  const login=qualified(assembly,assetId,a)
  rows.push({id:x.id,key,pc:pc.name,login,full:a.displayName&&a.displayName!==a.login?a.displayName:'',n:numbers.get(key)})
 }
 return rows.sort((a,b)=>a.pc.localeCompare(b.pc,'fr',{numeric:true})||a.login.localeCompare(b.login,'fr')||a.n-b.n)
}
function message(text,kind=''){
 if(!popup)return
 const box=popup.querySelector('[data-result]')
 box.dataset.kind=kind;box.textContent=text
 popup.querySelector('[data-info]').replaceChildren()
}
function updateTests(changed=false){
 if(disposed||!smbTests)return
 const rows=clients(),available=!!rows
 smbEntry.hidden=false
 picker.parentElement.hidden=launch.hidden=!available
 $('client').hidden=!available
 $('client').disabled=!available
 $('client').textContent='Tester un partage…'
 const lost=choice&& !rows?.some(x=>x.key===choice)
 if(lost)choice=''
 const list=rows||[],signature=JSON.stringify(list),redraw=signature!==previous
 if(redraw){
  previous=signature
  picker.replaceChildren(new Option(list.length?'Choisir une session':'Aucune session disponible',''),
   ...list.map(r=>new Option(r.pc+' · '+r.login+' · Session '+r.n,r.id)))
 }
 const person=list.find(x=>x.key===choice)
 picker.value=person?.id||'';picker.disabled=!list.length
 const reason=remote?'Le choix d’une session cliente est indisponible en prise en main distante. Ouvrez la console directement sur le serveur.':
  !available?'Test indisponible. Vérifiez la session d’administration du serveur.':
  lost?'La session cliente n’est plus disponible. Choisissez une autre session.':''
 hint.textContent=reason
 if(!popup)return
 const d=popup,box=d.querySelector('.box'),select=d.querySelector('[data-share]')
 const paths=[...shares].filter(([,s])=>reachable(s.folder)).map(([id,s])=>[id,networkName(s),s.folder]).sort((a,b)=>a[1].localeCompare(b[1],'fr'))
 const mark=JSON.stringify(paths),newPaths=mark!==shareStamp
 const missing=target&&!paths.some(([id])=>id===target)
 if(missing)target=''
 if(newPaths){
  shareStamp=mark
  select.replaceChildren(new Option(paths.length?'Choisir un partage':'Aucun partage disponible',''),...paths.map(([id,text])=>new Option(text,id)))
 }
 select.value=target;select.disabled=!available||!paths.length
 const keys=list.map(x=>x.key)
 if(redraw||!box.dataset.ready){
  const focus=box.contains(ui.activeElement)
  box.dataset.ready='1'
  box.querySelector('tbody').innerHTML=list.map(r=>'<tr data-row><td>'+icon('pc')+esc(r.pc)+'</td><td>'+(r.full?esc(r.full)+' · ':'')+'<b>'+esc(r.login)+'</b></td><td>Session '+r.n+'</td><td>Active</td></tr>').join('')
  bindList(box,keys,()=>choice,k=>{choice=k;updateTests(true)})
  highlighted(box,keys,choice)
  if(focus)(box.querySelector('.sel')||box).focus()
 }
 highlighted(box,keys,choice)
 for(const b of d.querySelectorAll('[data-read],[data-write]'))b.disabled=testing||!target||!person||!available
 if(reason||missing||changed||newPaths||redraw){
  message(reason||(missing?'Le partage sélectionné n’est plus disponible.':!paths.length?'Aucun partage disponible.':!list.length?'Aucune session cliente disponible.':!person?'Aucune session sélectionnée.':!target?'Sélectionnez un partage.':'Le test ne crée aucun fichier.'),reason||missing?'warn':'')
 }
}
picker.onchange=()=>{
 const id=picker.value
 choice=clients()?.find(r=>r.id===id)?.key||''
 updateTests(true)
}
smbEntry.hidden=!smbTests
launch.onclick=()=>{
 if(!clients())return updateTests()
 if(!frame.open)$('launchNtfs').click()
 $('client').click()
}
$('client').onclick=()=>{
 if(popup||!sync()||blocked||!clients())return
 const d=popup=win('Tester l’accès au partage')
 d.classList.add('smb','wide','smb-test')
 d.lastChild.innerHTML='<div class="net">'+icon('folder')+'<label>Partage réseau<select data-share></select></label></div><p>Choisissez une session Windows ouverte sur un poste client.</p><div class="box" aria-label="Sessions clientes"><table><thead><tr><th>Ordinateur</th><th>Utilisateur</th><th>Session</th><th>État</th></tr></thead><tbody></tbody></table></div><div class="row"><button data-read class="yes">Tester la lecture</button><button data-write>Tester l’écriture</button></div><div data-result role="status" aria-live="polite"></div><div data-info></div><div class="row end"><button data-close>Fermer</button></div>'
 shareStamp=''
 const paths=[...shares].filter(([,s])=>reachable(s.folder))
 if(!target&&paths.length===1)target=paths[0][0]
 d.querySelector('[data-share]').onchange=e=>{target=e.target.value;updateTests(true)}
 const close=()=>{if(popup===d)popup=null}
 d.addEventListener('close',close,{once:true})
 d.querySelector('[data-close]').onclick=()=>d.close()
 function test(write){
  if(disposed||testing||!d.open||popup!==d)return
  const before=stamp,key=choice,selected=target,prev=previous
  if(!sync()||!d.open||blocked||!key||!selected||key!==choice||selected!==target)return
  if(before!==stamp||prev!==previous){message('Les données ont changé. Vérifiez la sélection avant de relancer le test.','warn');return}
  const client=clients()?.find(x=>x.key===key),x=shares.get(selected)
  if(!client||!x||!reachable(x.folder))return updateTests(true)
  testing=true
  try{
   /* PREUVE_R2 */
   if(!d.open||key!==choice||target!==selected||stamp!==before)return
   const why=({
    share_insufficient_permission:'Refus SMB. Vérifiez les autorisations du partage.',
    ntfs_insufficient_permission:'Refus NTFS. Vérifiez la sécurité du dossier.',
    server_unreachable:'Le serveur est inaccessible.',service_unavailable:'Le service SMB est indisponible.',
    actor_session_invalid:'La session cliente n’est plus disponible.',identity_not_recognized:'Le compte n’est plus reconnu.',
    share_not_found:'Le partage est introuvable.',service_status_unknown:'L’état du service SMB est inconnu.',
    network_status_unknown:'La connexion au serveur ne peut pas être vérifiée.'
   })[result?.code]||'Le test n’a pas pu aboutir. Vérifiez le poste et la session.'
   const denied=['share_insufficient_permission','ntfs_insufficient_permission'].includes(result?.code)
   const status=result?.success?' autorisée':denied?' refusée':' impossible'
   message((write?'Écriture':'Lecture')+status+' pour '+client.login+' sur '+client.pc+' (session '+client.n+'). '+
    (result?.success?(write?'Aucun fichier créé.':''):why),result?.success?'ok':'warn')
   if(!write&&result?.success){
    const files=[...(result.data?.folders||[]),...(result.data?.files||[])]
    d.querySelector('[data-info]').textContent=files.map(y=>y.name).join(' · ')||'Aucun élément visible.'
   }
  }finally{testing=false;updateTests()}
 }
 d.querySelector('[data-read]').onclick=()=>test(false)
 d.querySelector('[data-write]').onclick=()=>test(true)
 updateTests(true);d.showModal()
 ;(target?d.querySelector('tr.sel')||d.querySelector('.box'):d.querySelector('[data-share]')).focus()
}
