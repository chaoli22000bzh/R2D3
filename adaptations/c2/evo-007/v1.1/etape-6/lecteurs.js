// Présentation des règles et des montages fournis par la façade Identity Access.
function mountDriveRules(root,{assembly,assetId,session,commandId,remote}){
 const doc=root.ownerDocument,ui=root.attachShadow({mode:'open'})
 const $=id=>ui.getElementById(id)
 ui.innerHTML=`<style>/* STYLE */</style>
 <section>
 <header><svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true"><path fill="#ddd" d="M2 18 7 6h18l5 12v7H2z"/><path fill="#5683a5" d="M3 18h26v6H3z"/><circle fill="#9bff91" cx="25" cy="21" r="2"/><path d="M16 25v4M7 29h18" stroke="white" stroke-width="2"/></svg><h2>Règles de lecteurs réseau</h2><span id="host"></span></header>
 <main>
 <p id="access" role="status"></p>
 <div id="view">
 <p>Une règle associe une lettre à un partage pour un utilisateur ou un groupe.</p>
 <div class="list" id="list" role="listbox" aria-label="Règles configurées"><table><thead><tr><th>Lecteur</th><th>Utilisateur ou groupe</th><th>Partage réseau</th></tr></thead><tbody id="rows"></tbody></table><p id="empty">Aucune règle configurée.</p></div>
 <div class="actions"><button id="newRule" class="primary">Nouvelle règle…</button><button id="editRule">Modifier…</button><button id="deleteRule">Supprimer…</button></div>
 <p id="status" role="status"></p>
 <div class="mounted"><h3>Lecteurs connectés dans la session</h3>
 <label>Session Windows<select id="observed"></select></label>
 <div id="actual" aria-live="polite"></div>
 <p class="muted">Les règles sont évaluées à l’ouverture d’une session du domaine. Reprendre une session conserve ses lecteurs.</p></div>
 </div>
 <div class="actions end"><button id="closeView">Fermer</button></div></main></section>
 <dialog aria-labelledby="heading"><header><h2 id="heading"></h2></header>
 <form><div id="fields"><label>Utilisateur ou groupe<select id="who"></select></label>
 <div class="pair"><label>Partage réseau<select id="share"></select></label><label>Lettre<select id="letter"></select></label></div></div>
 <p id="summary"></p><p id="feedback" role="status"></p>
 <div class="actions end"><button id="save" type="submit">OK</button><button id="cancel" type="button">Annuler</button></div>
 </form></dialog>`
 const dialog=ui.querySelector('dialog'),bs=String.fromCharCode(92)
 const theme=()=>root.toggleAttribute('data-dark',(doc.documentElement.dataset.ctpTheme||'').includes('dark'))
 const observer=new MutationObserver(theme)
 observer.observe(doc.documentElement,{attributes:true,attributeFilter:['data-ctp-theme']});theme()
 const query=(type,args={})=>assembly.query({type:'identity.query',request:{type,...args}})?.data
 const node=(name,text)=>{const n=doc.createElement(name);n.textContent=text;return n}
 const set=(el,rows,value,empty)=>{
  el.replaceChildren(new Option(empty,''),...rows.map(([k,label])=>new Option(label,k)))
  el.value=rows.some(([k])=>k===value)?value:''
 }
 const describe=(r,s)=>r.letter+': · '+(s.people.get(r.principalId)?.label||'Identité indisponible')+' · '+(s.paths.get(r.shareId)||'Partage indisponible')
 const skey=s=>JSON.stringify([s.id,s.machineId,s.accountId])
 const indices=new Map()
 let data,id='',draft=null,busy=false,disposed=false
 function read(){
  const rev=assembly.getSnapshot().revision
  const machines=new Map((assembly.query({type:'asset.list'}).assets||[]).map(x=>[x.id,x]))
  const online=a=>a&&a.poweredOn!==false&&(!a.status||a.status==='En service')
  const accounts=query('account.list')?.items||[],sessions=query('session.list')?.items||[]
  const eligible=x=>x.active&&online(machines.get(x.machineId))&&accounts.some(a=>a.id===x.accountId&&a.enabled&&!a.locked)
  const actor=accounts.find(a=>a.id===session.accountId)
  const server=machines.get(assetId)?.name
  const none={rev,server,rules:[],sessions:[],people:new Map(),paths:new Map(),signature:'',can:false,reason:'Session indisponible ou droits d’administration insuffisants.'}
  if(!actor||!sessions.some(x=>x.id===session.id&&x.accountId===actor.id&&x.machineId===assetId&&eligible(x)))return none
  const status=query('domain.status',{sourceMachineId:assetId}),domain=status?.domain
  const args={accountId:actor.id,machineId:assetId}
  if(!query('identity.administration',args)?.allowed)return none
  if(!domain)return {...none,reason:'Domaine indisponible.'}
  const rules=query('driveRule.list')?.items
  if(!rules)return {...none,reason:'Liste des règles indisponible.'}
  const can=actor.kind==='domain'&&actor.ownerId===domain.id&&status.directoryAvailable===true&&
   query('identity.administration',{...args,reference:{engine:'identity-access',id:actor.id,context:actor.ownerId}})?.allowed===true
  const people=new Map(),paths=new Map()
  for(const a of [...accounts,...(query('group.list')?.items||[])]){
   const local=['local','machine-local'].includes(a.kind)
   const owner=local?machines.get(a.ownerId)?.name:a.ownerId===domain.id?domain.shortName:null
   if(owner)people.set(a.id,{...a,label:owner+bs+(a.login||a.name)})
  }
  for(const s of query('share.list')?.items||[]){
   const host=machines.get(s.machineId)
   if(host)paths.set(s.id,bs+bs+host.name+bs+s.name)
  }
  const visible=sessions.filter(x=>eligible(x)&&people.has(x.accountId)&&(!remote||x.id===session.id))
  for(const x of visible)if(!indices.has(skey(x)))indices.set(skey(x),indices.size+1)
  const signature=JSON.stringify([rev,can,rules,[...people].map(([k,a])=>[k,a.label,a.kind]),[...paths]])
  return {rev,server,rules,people,paths,can,signature,sessions:visible,accounts,machines,
   reason:can?'':!status.directoryAvailable?'Lecture seule. Contrôleur de domaine indisponible.':'Lecture seule. L’administration du domaine est requise.'}
 }
 function readers(machineId){
  try{return assembly.query({type:'storage.readers',targetId:machineId})?.readers||null}catch{return null}
 }
 const same=(x,l)=>x.letter.replace(/:$/,'').toUpperCase()===l
 function mounts(){
  const box=$('actual'),s=data.sessions.find(x=>skey(x)===$('observed').value)
  box.replaceChildren()
  if(!s){box.textContent='Choisissez une session pour consulter ses lecteurs.';return}
  const rows=s.mappedDrives
  if(!Array.isArray(rows)){box.textContent='Montages indisponibles pour cette session.';return}
  if(!rows.length){box.textContent='Aucun lecteur réseau connecté dans cette session.';return}
  const disks=readers(s.machineId)
  for(const r of rows){
   const conflict=rows.some(x=>x!==r&&same(x,r.letter))||disks?.some(x=>same(x,r.letter))
   const line=node('p',r.letter+':　'+(data.paths.get(r.shareId)||'Partage indisponible')+(conflict?' · Conflit de lettre':''))
   if(conflict)line.className='warn'
   box.append(line)
  }
  if(!disks)box.append(node('p','Les lettres des lecteurs locaux ne sont pas disponibles.'))
 }
 function note(text,warn=false){
  $('status').textContent=text;$('status').classList.toggle('warn',warn)
 }
 function pick(next,focus=false){
  id=next
  const r=data.rules.find(x=>x.id===id)
  for(const tr of $('rows').rows){
   const on=tr.dataset.id===id
   tr.tabIndex=on?0:-1;tr.setAttribute('aria-selected',String(on))
   if(on&&focus)tr.focus()
  }
  $('list').tabIndex=r?-1:0
  $('newRule').disabled=!data.can
  $('editRule').disabled=!data.can||!r||!data.people.has(r.principalId)||!data.paths.has(r.shareId)
  $('deleteRule').disabled=!data.can||!r
  const conflict=r&&overlap(r.principalId,r.letter,r.id)
  if(conflict)return note(conflict,true)
  note(r?'Règle sélectionnée · '+describe(r,data):'Sélectionnez une règle pour la modifier ou la supprimer.')
 }
 function refresh(msg='',warn=false){
  if(disposed||busy)return
  const previous=data,next=read(),viewed=$('observed').value
  const focus=$('list').contains(ui.activeElement)
  if(draft&&draft.signature!==next.signature){
   draft=null;dialog.close();msg='Les données ont changé. Modifications provisoires abandonnées. Vérifiez la sélection.';warn=true
  }
  data=next
  $('host').textContent=data.server||''
  $('access').textContent=data.reason;$('view').hidden=!data.signature
  if(!data.signature){$('newRule').disabled=$('editRule').disabled=$('deleteRule').disabled=true;id='';$('rows').replaceChildren();$('observed').replaceChildren();$('actual').replaceChildren();return}
  if(!data.rules.some(x=>x.id===id)){if(id&&!msg){msg='La règle sélectionnée a disparu.';warn=true}id=''}
  if(previous?.signature!==data.signature){
   $('rows').replaceChildren()
   for(const r of data.rules){
    const tr=node('tr','');tr.dataset.id=r.id;tr.setAttribute('role','option')
    tr.append(node('td',r.letter+':'),node('td',data.people.get(r.principalId)?.label||'Identité indisponible'),node('td',data.paths.get(r.shareId)||'Partage indisponible'))
    tr.onclick=()=>pick(r.id,true);tr.ondblclick=()=>{pick(r.id,true);$('editRule').click()}
    $('rows').append(tr)
   }
  }
  $('empty').hidden=!!data.rules.length
  pick(id,focus)
  const choices=data.sessions.map(x=>[skey(x),data.people.get(x.accountId).label+' · '+(x.machineId===assetId?data.server:data.machines.get(x.machineId)?.name)+' · Session '+indices.get(skey(x))])
  set($('observed'),choices,remote?choices[0]?.[0]:viewed,'Choisir une session active')
  $('observed').disabled=remote||!choices.length
  mounts()
  if(viewed&&!$('observed').value&&!remote)$('actual').textContent='Cette session n’est plus disponible. Choisissez une autre session.'
  if(msg)note(msg,warn)
 }
 $('observed').onchange=mounts
 $('list').onkeydown=e=>{
  const i=data.rules.findIndex(x=>x.id===id),last=data.rules.length-1
  const j=({ArrowUp:i<0?last:i-1,ArrowDown:i+1,Home:0,End:last})[e.key]
  if(j!==undefined&&last>=0){e.preventDefault();pick(data.rules[Math.max(0,Math.min(last,j))].id,true)}
  if(e.key==='Enter'&&id){e.preventDefault();$('editRule').click()}
 }
 ui.addEventListener('keydown',e=>{if(e.key==='F5'){e.preventDefault();e.stopPropagation();refresh()}},true)
 function overlap(p,l,skip=draft?.id){
  const rules=data.rules.filter(r=>r.id!==skip&&r.letter===l)
  if(rules.some(r=>r.principalId===p))return 'Cette lettre est déjà attribuée à ce bénéficiaire.'
  if(!rules.length)return ''
  const owners=new Set([p,...rules.map(r=>r.principalId)].map(k=>data.people.get(k)).filter(a=>a?.kind==='machine-local').map(a=>a.ownerId))
  if(!owners.size)owners.add(assetId)
  for(const a of data.accounts){
   if(a.kind!=='domain')continue
   for(const machineId of owners){
    const members=new Set([a.id,...(query('identity.groups',{accountId:a.id,machineId})?.groupIds||[])])
    if(members.has(p)&&rules.some(r=>members.has(r.principalId)))return 'Conflit de lettre. Plusieurs règles attribueraient '+l+': à '+data.people.get(a.id)?.label+'.'
   }
  }
  return ''
 }
 function validate(){
  if(!draft||draft.op==='delete')return
  const p=$('who').value,s=$('share').value,l=$('letter').value
  const valid=data.people.has(p)&&data.paths.has(s)&&/^[A-Z]$/.test(l)
  const conflict=valid?overlap(p,l):''
  const a=data.people.get(p)
  let info=a?.kind==='local'?'Le moteur enregistre cette règle, mais ne monte pas de lecteur à l’ouverture d’une session locale.':'La règle sera évaluée à la prochaine ouverture de session du domaine.'
  if(valid&&!conflict){
   for(const x of data.sessions){
    if(data.people.get(x.accountId)?.kind!=='domain')continue
    if(p!==x.accountId&&!(query('identity.groups',{accountId:x.accountId,machineId:x.machineId})?.groupIds||[]).includes(p))continue
    if(readers(x.machineId)?.some(r=>same(r,l))){
     info='Attention, la lettre '+l+': est déjà utilisée par un lecteur local ou USB sur un poste concerné.';break
    }
   }
  }
  $('feedback').textContent=conflict||info;$('feedback').classList.toggle('warn',!!conflict||info.startsWith('Attention'))
  $('save').disabled=!valid||!!conflict||!data.can||!!draft.rule&&draft.rule.letter===l&&draft.rule.shareId===s&&draft.rule.principalId===p
 }
 function open(op){
  if(draft||busy||disposed)return
  if(read().signature!==data.signature){refresh('Les données ont changé. Vérifiez la sélection.',true);return}
  const r=op==='create'?null:data.rules.find(x=>x.id===id)
  if(!data.can||!r&&op!=='create')return
  draft={op,id:r?.id,rule:r,signature:data.signature,rev:data.rev}
  const del=op==='delete'
  $('heading').textContent=del?'Supprimer la règle ?':r?'Modifier le lecteur '+r.letter+':':'Nouvelle règle de lecteur'
  $('fields').hidden=del;$('summary').hidden=!del
  $('feedback').className=''
  $('save').textContent=del?'Supprimer la règle':'OK'
  $('save').disabled=false
  if(del){
   $('summary').textContent=describe(r,data)
   $('feedback').textContent='Le dossier et son partage seront conservés. Les sessions ouvertes garderont leurs lecteurs.'
  }else{
   const kind={domain:'Compte du domaine',local:'Compte local','domain-global':'Groupe global','domain-local':'Groupe de domaine local','machine-local':'Groupe local'}
   const byName=(a,b)=>a[1].localeCompare(b[1],'fr')
   set($('who'),[...data.people].map(([key,a])=>[key,a.label+' · '+kind[a.kind]]).sort(byName),r?.principalId,'Choisir un utilisateur ou un groupe')
   set($('share'),[...data.paths].sort(byName),r?.shareId,'Choisir un partage')
   set($('letter'),[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(l=>[l,l+':']),r?.letter,'Lettre')
   validate()
  }
  dialog.showModal();$(del?'cancel':'who').focus()
 }
 for(const k of ['who','share','letter'])$(k).onchange=validate
 $('newRule').onclick=()=>open('create')
 $('editRule').onclick=()=>open('update')
 $('deleteRule').onclick=()=>open('delete')
 $('closeView').hidden=!root.closest('details')
 $('closeView').onclick=()=>{const group=root.closest('details');if(group){group.open=false;group.querySelector('summary')?.focus()}}
 $('cancel').onclick=()=>{draft=null;dialog.close()}
 dialog.oncancel=()=>{draft=null}
 ui.querySelector('form').onsubmit=e=>{
  e.preventDefault()
  if(disposed||busy||!draft||!dialog.open)return
  const {op,id:ruleId,rev,signature}=draft
  if(read().signature!==signature){refresh();return}
  validate()
  if($('save').disabled)return
  const params=op==='delete'?{ruleId}:{principalId:$('who').value,shareId:$('share').value,letter:$('letter').value}
  if(op==='update')params.ruleId=ruleId
  busy=true
  let r
  try{
   const res=assembly.dispatch({commandVersion:1,id:commandId(),type:'identity.command',targetId:'identity',expectedRevision:rev,
    params:{request:{type:'driveRule.'+op,actorSessionId:session.id,params}}})
   r=res.status==='applied'?res.result:res
  }finally{busy=false}
  if(disposed)return
  if(!r?.success){
   const reason=({forbidden:'Session Windows non autorisée.',administrator_required:'Droits du domaine insuffisants.',drive_rule_not_found:'Cette règle a disparu.',invalid_drive_rule:'Vérifiez la lettre, le partage et le bénéficiaire.',revision_conflict:'Les données ont changé.',domain_controller_unavailable:'Contrôleur de domaine indisponible.',scenario_forbidden:'Le scénario ne permet pas cette opération.',session_context_forbidden:'Cette session ne peut pas effectuer cette opération.',access_unavailable:'Accès indisponible.'})[r?.code]||'Opération refusée. Vérifiez vos droits et la session.'
   refresh()
   if(draft){$('feedback').textContent=reason;$('feedback').className='warn'}
   return
  }
  draft=null;dialog.close()
  id=op==='delete'?'':ruleId||r.data?.rule?.id||''
  refresh(op==='delete'?'Règle supprimée. Le partage et le dossier sont conservés.':'Règle enregistrée. Les lecteurs des sessions ouvertes restent inchangés.')
 }
 const unsubscribe=assembly.subscribe(()=>refresh())
 refresh()
 return {destroy(){disposed=true;unsubscribe();observer.disconnect();dialog.close();root.remove()}}
}
