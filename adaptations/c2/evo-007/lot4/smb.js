// Module inséré dans mountNtfs. Même session, même révision et même cycle de vie.
const shares=new Map()
let client
const shareChoice=new Map(),principalChoice=new Map()
const listShares=id=>[...shares.keys()].filter(k=>shares.get(k).folder===id)
const networkName=x=>slash+slash+machine+slash+x.name
const safeName=n=>n.length>0&&n.length<160&&!/[\\/\x00-\x1f]/.test(n)&&!!n.trim()
function notice(d,text,error=false){
 const n=d.querySelector('.status');n.textContent=text;n.classList.toggle('error',error);n.setAttribute('role',error?'alert':'status')
}
function sharingPage(p,id,d){
 p.classList.add('smb')
 function display(){
  const ids=listShares(id)
  if(!ids.includes(shareChoice.get(id)))shareChoice.delete(id)
  const selected=()=>shareChoice.get(id)
  p.innerHTML='<div class="net">'+icon('folder')+'<span><b>'+esc(full(id))+'</b><br>'+(ids.length?'Dossier partagé':'Dossier non partagé')+'</span></div><h3>Chemins réseau</h3><div class="box" style="height:119px"><table><tbody>'+ids.map(k=>'<tr data-row><td>'+icon('pc')+esc(networkName(shares.get(k)))+'</td></tr>').join('')+'</tbody></table>'+(ids.length?'':'<p class="small" style="padding-left:12px">Aucun partage sur ce dossier.</p>')+'</div><div class="row"><button data-advanced>Partage avancé…</button><button data-newshare>Nouveau partage…</button></div><p class="small">Les autorisations de partage concernent les accès par le réseau. Les autorisations du dossier figurent dans Sécurité.</p>'
  const box=p.querySelector('.box'),advanced=p.querySelector('[data-advanced]')
  function mark(k){if(k)shareChoice.set(id,k);highlighted(box,ids,selected());advanced.disabled=ids.length>1&&!selected()}
  function launch(k){if(!sync()||!reachable(id))return;if(k&&shares.get(k)?.folder!==id){display();return}advancedShare(id,k,display)}
  if(ids.length===1&&!shareChoice.has(id)&&!d.seenShares)shareChoice.set(id,ids[0])
  d.seenShares=true
  bindList(box,ids,selected,mark,launch);mark(selected())
  advanced.disabled=ids.length>0&&!selected()
  advanced.onclick=()=>launch(selected())
  p.querySelector('[data-newshare]').onclick=()=>launch(null)
  p.querySelector('[data-newshare]').hidden=!ids.length
 }
 d.reloadShare=display;display()
}
function advancedShare(id,k,refresh){
 const d=win('Partage avancé');d.classList.add('smb')
 let original=k?shares.get(k):null
 let draft=original?structuredClone(original):{folder:id,name:f(id).name,acl:[]}
 let checked=!!original,dirty=false,selected=principalChoice.get(k)
 // Seule la confirmation nominative peut alimenter cette liste.
 let removals=new Set()
 const check=()=>d.open&&sync()&&reachable(id)&&(!k||shares.get(k)===original)
 function valid(){
  if(!safeName(draft.name))return 'Saisissez un nom de 1 à 159 caractères, sans barre oblique, barre inverse ni caractère de contrôle.'
  if([...shares].some(([key,x])=>key!==k&&x.name.toLowerCase()===draft.name.toLowerCase()))return 'Ce nom de partage existe déjà sur '+machine+'.'
  return ''
 }
 function save(close){
  if(!check())return
  if(!dirty){if(close)d.close();return}
  if(!checked&&k){
   const q=win('Arrêter le partage')
   q.lastChild.innerHTML='<p>Arrêter le partage <b>'+esc(networkName(original))+'</b> ?</p><p>Le dossier et ses autorisations NTFS seront conservés.</p>'
   const a=actions(q,()=>{
    if(!check())return
    const result=send('share.delete',{shareId:k})
    if(!d.open)return
    q.close()
    if(!result.success)return refusal(result)
    principalChoice.delete(k);shareChoice.delete(id);d.close();refresh();render('Partage arrêté. Dossier conservé.')
   })
   q.showModal();a[1].focus();return
  }
  if(!checked){if(close)d.close();return}
  if(valid())return notice(d,valid(),true)
  // Recalcul depuis le dernier état confirmé après chaque succès, y compris partiel.
  const steps=[]
  if(!k)steps.push(['share.create',{machineId:assetId,folderId:id,name:draft.name}])
  else if(original.name!==draft.name)steps.push(['share.rename',{name:draft.name}])
  for(const person of removals)if(original?.acl.some(r=>r.person===person)&&!draft.acl.some(r=>r.person===person))
   steps.push(['share.removePermission',{principalId:person}])
  for(const r of draft.acl)if(original?.acl.find(x=>x.person===r.person)?.level!==r.level){
   if(!people[r.person])return notice(d,'Identité indisponible. Actualisez le partage.',true)
   steps.push(['share.setPermission',{principalId:r.person,level:values[r.level]}])
  }
  let applied=0
  for(const [type,params] of steps){
   if(!check())return
   const result=send(type,k?{...params,shareId:k}:params)
   if(!d.open)return
   if(!result.success)return refusal(result,applied)
   if(!k)k=result.data?.share?.id
   original=shares.get(k)
   if(!original||original.folder!==id)return abandon(read(),true)
   applied++
   shareChoice.set(id,k);refresh();render('Partage actualisé.')
  }
  removals.clear();principalChoice.set(k,selected);dirty=false
  if(close)d.close();else{paint();notice(d,'Partage appliqué. La sauvegarde serveur reste distincte.')}
 }
 function refusal(r,count=0){
  const msg=({share_referenced:'Arrêt refusé. Retirez d’abord la règle de lecteur réseau qui utilise ce partage.',
   invalid_share:'Nom de partage invalide ou déjà utilisé.',invalid_permission:'Autorisation de partage invalide.',
   share_not_found:'Ce partage a disparu.'})[r.code]||error(r.code)
  notice(d,(count?count+' commande(s) déjà appliquée(s). ':'')+msg+' ('+r.code+')',true)
 }
 function paint(){
  d.lastChild.innerHTML='<p class="pathline">'+esc(full(id))+'</p><div class="panel"><label><input type="checkbox" data-enable>Partager ce dossier</label><fieldset><legend>Partage SMB</legend><label style="display:block;margin:0">Nom du partage<input data-name></label><p class="pathline" data-preview></p><button data-rights>Autorisations…</button><p class="small" data-count></p></fieldset><div class="status"></div></div>'
  const find=x=>d.querySelector(x),enable=find('[data-enable]'),input=find('[data-name]'),b=actions(d,()=>save(true),()=>save(false))
  function update(){
   enable.checked=checked;find('fieldset').disabled=!checked
   find('[data-preview]').textContent=networkName(draft)
   find('[data-count]').textContent=draft.acl.length?draft.acl.length+' autorisation(s) de partage.':'Aucune autorisation de partage. Aucun accès réseau accordé.'
   b[2].disabled=!dirty||(!k&&!checked)
   notice(d,checked?'':k?'L’arrêt du partage demandera confirmation.':'Cochez la case pour créer le partage.')
  }
  input.value=draft.name
  input.oninput=()=>{draft.name=input.value;dirty=true;update()}
  enable.onchange=()=>{checked=enable.checked;dirty=true;update()}
  find('[data-rights]').onclick=()=>{
   if(!check())return
   if(valid())return notice(d,valid(),true)
   permissions()
  }
  update();if(d.open)enable.focus()
 }
 function permissions(){
  const q=win('Autorisations pour '+draft.name);q.classList.add('wide','smb')
  let rows=structuredClone(draft.acl),sel=selected,initial=JSON.stringify(rows)
  const pending=new Set(removals)
  const guard=()=>q.open&&check()
  function draw(){
   q.lastChild.innerHTML='<div class="net">'+icon('pc')+'<span><b>'+esc(networkName(draft))+'</b><br>Autorisations de partage SMB</span></div><div class="panel"><div class="box"><table><thead><tr><th>Utilisateur ou groupe</th><th>Type</th><th>Niveau</th></tr></thead><tbody>'+rows.map(r=>'<tr data-row><td>'+icon(people[r.person]?.[2]||'user')+esc(people[r.person]?who(r.person):'Identité indisponible · '+r.person)+'</td><td>'+esc(people[r.person]?.[3]||'')+'</td><td>'+levels[r.level]+'</td></tr>').join('')+'</tbody></table></div><div class="row"><button data-add>Ajouter…</button><button data-remove>Supprimer</button></div><fieldset><legend>Niveau SMB dans R2D3</legend>'+levels.map((x,i)=>'<label><input type="radio" name="smb" value="'+i+'">'+x+'</label>').join('')+'</fieldset><div class="status"></div><div class="small">OK prépare ces autorisations. Validez ensuite dans Partage avancé.</div></div>'
   const el=x=>q.querySelector(x),box=el('.box'),ids=rows.map(r=>r.id)
   function choose(n){
    const r=rows.find(x=>x.id===n);sel=r?.id;highlighted(box,ids,sel)
    el('[data-remove]').disabled=!r;el('fieldset').disabled=!r||!people[r.person]
    q.querySelectorAll('[name=smb]').forEach(x=>x.checked=r?.level===Number(x.value))
    notice(q,r&&people[r.person]?'Sélection : '+who(r.person):'Sélectionnez une identité ou cliquez sur Ajouter.')
   }
   bindList(box,ids,()=>sel,choose);choose(sel)
   el('fieldset').onchange=e=>{if(!guard())return;const r=rows.find(x=>x.id===sel);if(!r)return;r.level=Number(e.target.value);box.querySelector('tr.sel').lastChild.textContent=levels[r.level]}
   el('[data-add]').onclick=()=>{if(guard())selector(id,{acl:rows},person=>{const x=entry("smb",person,1,false);pending.delete(person);rows.push(x);sel=x.id;draw();q.querySelector('tr.sel').focus()},guard)}
   el('[data-remove]').onclick=()=>{
    if(!guard())return
    const r=rows.find(x=>x.id===sel);if(!r)return
    const ask=win('Retirer une autorisation de partage')
    ask.lastChild.innerHTML='<p>Retirer l’autorisation SMB de <b>'+esc(people[r.person]?who(r.person):r.person)+'</b> sur <b>'+esc(networkName(draft))+'</b> ?</p><p>Les autorisations NTFS restent inchangées.</p>'
    const a=actions(ask,()=>{if(!guard())return;pending.add(r.person);rows=rows.filter(x=>x.id!==sel);sel=undefined;ask.close();draw();el('.box').focus()})
    ask.showModal();a[1].focus()
   }
   actions(q,()=>{
    if(!guard())return
    if(initial!==JSON.stringify(rows)){draft.acl=rows;dirty=true;removals=pending}
    selected=sel;q.close();paint()
   })
  }
  draw();q.showModal();(q.querySelector('tr.sel')||q.querySelector('.box')).focus()
 }
 paint();d.showModal()
}
$('client').onclick=()=>{
 if(!sync()||!client)return
 const d=win(client.name+' · Explorateur de fichiers');d.classList.add('smb','wide')
 let selected
 function draw(){
  const ids=[...shares.keys()].filter(k=>reachable(shares.get(k).folder)).sort((a,b)=>shares.get(a).name.localeCompare(shares.get(b).name,'fr'))
  if(!ids.includes(selected)){selected=undefined}
  const share=shares.get(selected)
  d.lastChild.innerHTML='<div class="net">'+icon('pc')+'<span><b>'+esc(client.name)+' · '+esc(who(client.account))+'</b><br>Réseau › '+esc(machine)+'</span></div><div class="panel"><div class="box"><table><thead><tr><th>Chemin réseau</th><th>Type</th></tr></thead><tbody>'+ids.map(k=>'<tr data-row><td>'+icon('folder')+esc(networkName(shares.get(k)))+'</td><td>Dossier partagé</td></tr>').join('')+'</tbody></table></div><div class="row"><button data-read>Ouvrir</button><button data-write>Tester l’écriture</button></div><div class="status" role="status"></div><div data-info></div></div><div class="row end"><button data-close>Fermer</button></div>'
  const el=x=>d.querySelector(x),box=el('.box')
  function choose(k){selected=k;highlighted(box,ids,k);el('[data-read]').disabled=el('[data-write]').disabled=!k;el('[data-info]').replaceChildren();notice(d,k?'Sélection : '+networkName(shares.get(k)):'Choisissez un partage pour tester l’accès réseau.')}
  function test(write){
   const x=shares.get(selected)
   if(!x||!reachable(x.folder)){draw();notice(d,'Partage indisponible. Sélectionnez une autre ressource.',true);return}
   if(!sync()||!client||!d.open)return
   const args={sessionId:client.id,shareId:selected}
   const r=ask('access.evaluateSmb',{...args,operation:write?'write':'read'})
   const result=!write&&r.success?ask('smb.folderBrowse',args):r
   const why=({share_insufficient_permission:'Droits SMB insuffisants',ntfs_insufficient_permission:'Droits NTFS insuffisants',
    server_unreachable:'Serveur inaccessible',service_unavailable:'Service SMB indisponible',
    actor_session_invalid:'Session fermée',identity_not_recognized:'Identité inconnue'})[result.code]||'Accès impossible'
   notice(d,(write?'Écriture':'Lecture')+(result.success?' autorisée':' refusée')+' sur '+networkName(x)+(result.success?'':' · '+why+' ('+result.code+')'),!result.success)
   const info=el('[data-info]');info.replaceChildren()
   if(!write&&result.success){
    const files=[...result.data.folders,...result.data.files]
    const line=document.createElement('p');line.textContent=files.map(y=>y.name).join(' · ')||'Aucun élément visible.';info.append(line)
   }
   const level=v=>levels[values.indexOf(v)]||'Indéterminé'
   if(r.data?.effectiveLevel)info.insertAdjacentHTML('beforeend','<p>Partage SMB : <b>'+level(r.data.shareLevel)+'</b> · Dossier NTFS : <b>'+level(r.data.ntfsLevel)+'</b> · Accès effectif : <b>'+level(r.data.effectiveLevel)+'</b></p>')
   info.insertAdjacentHTML('beforeend','<div class="small">Évaluation à la racine du partage. Aucun fichier écrit.</div>')
  }
  bindList(box,ids,()=>selected,choose,()=>test(false));choose(selected)
  el('[data-read]').onclick=()=>test(false);el('[data-write]').onclick=()=>test(true);el('[data-close]').onclick=()=>d.close()
 }
 d.recheck=draw;draw();d.showModal();d.querySelector('.box').focus()
}
