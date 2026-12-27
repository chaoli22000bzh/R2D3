const ia=(assembly,type,rest={})=>assembly.query({type:'identity.query',request:{type,...rest}}).data
export function qualified(assembly,assetId,a){
 if(!a)return 'Compte indisponible'
 const local=a.kind==='local'
 const domain=local?null:ia(assembly,'domain.status',{sourceMachineId:assetId})?.domain
 const name=local?assembly.query({type:'asset.list'}).assets?.find(x=>x.id===a.ownerId)?.name:
  domain?.id===a.ownerId?domain.shortName:null
 return (name||(local?'Ordinateur local':'Domaine'))+String.fromCharCode(92)+a.login
}
const failures={
 credential_rejected:'Code fictif incorrect.',account_locked:'Ce compte est verrouillé.',
 account_disabled:'Ce compte est désactivé.',identity_not_recognized:'Ce compte n’est pas reconnu sur cet ordinateur.',
 machine_not_domain_member:'Cet ordinateur ne fait pas partie du domaine.',
 domain_unavailable:'Le domaine est indisponible.',domain_controller_unavailable:'Le contrôleur de domaine est indisponible.',
 revision_conflict:'Le parc a changé. Vérifiez la session avant de recommencer.',
 session_not_found:'La session n’est plus disponible.',administrator_required:'Droits d’administration insuffisants.'
}
export function mountAssemblyIdentitySession({root,assembly,assetId,commandId,onSession=()=>{}}){
 const doc=root.ownerDocument,container=doc.createElement('div')
 root.replaceChildren(container)
 const ui=container.attachShadow({mode:'open'})
 ui.innerHTML=`<style>
 *{box-sizing:border-box}
 section{--base:#fff;--line:#c3cdd5;--ink:#172b3b;--muted:#41586a;--btn:#f4f6f8;--blue:#0067b2;--info:#eaf4fd;--danger:#a63012;color-scheme:light;font:14px "Segoe UI",Arial,sans-serif;color:var(--ink);background:var(--base);border:1px solid var(--line);border-radius:6px;overflow:hidden;margin:6px 0;container-type:inline-size}
 section.dark{--base:#202427;--line:#55616b;--ink:#f2f6fc;--muted:#c1d0df;--btn:#343c44;--blue:#80caff;--info:#193950;--danger:#ffb69e;color-scheme:dark}
 header{display:flex;align-items:center;gap:12px;padding:10px 15px;color:white;background:linear-gradient(115deg,#113758,#215c8a)}
 header span{font-size:13px;color:#dcedff}header strong{display:block;font-size:16px;margin-top:3px;overflow-wrap:anywhere}
 header button{margin-left:auto;background:#143959;color:white;border-color:#95b9d7}
 button,select,input{font:inherit;background:var(--btn);border:1px solid var(--line);border-radius:3px;color:inherit;min-height:33px;padding:5px 9px;min-width:0}
 button{cursor:pointer}button:disabled, input:disabled,select:disabled{opacity:.55;cursor:default}
 button:hover:enabled{border-color:var(--blue);background:var(--info);color:var(--ink)}
 button:active:enabled{transform:translateY(1px)}:focus-visible{outline:2px solid var(--blue);outline-offset:1px}
 label{font-size:13px;color:var(--muted);min-width:0}select,input{display:block;width:100%;margin-top:5px;color:var(--ink);font-size:14px}
 main{padding:10px 14px}form,.existing{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(120px,.8fr) minmax(140px,auto);align-items:end;gap:10px}
 .existing{margin-top:10px;grid-template-columns:minmax(0,1fr) minmax(140px,auto)}
 .primary{border:2px solid var(--blue)}
 p{margin:8px 0 0;line-height:1.45;overflow-wrap:anywhere}
 #msg:not(:empty){border-left:3px solid var(--blue);background:var(--info);padding:7px 10px}
 #msg.bad{color:var(--danger);border-color:currentColor}#drives{font-size:13px;color:var(--muted)}
 dialog{color:var(--ink);background:var(--base);border:1px solid var(--line);border-radius:5px;max-width:min(440px,96vw);padding:20px;box-shadow:0 10px 32px #0005}dialog::backdrop{background:#11273b44}dialog div{display:flex;justify-content:end;gap:8px;margin-top:18px}
 @container(max-width:610px){form,.existing{grid-template-columns:1fr}header{flex-wrap:wrap}header button{margin-left:0}}
 </style><section>
 <header><svg width="35" height="35" viewBox="0 0 32 32" fill="#d2edff" aria-hidden="true"><circle cx="16" cy="9" r="7"/><path d="M2 30Q3 6 16 21Q29 6 30 30Z"/></svg><div><span id="pc"></span><strong id="active"></strong></div><button id="close">Fermer la session</button></header>
 <main><form><label>Compte sélectionné<select name="identity-account" id="account"></select></label><label>Code fictif<input id="secret" name="credential-revision" type="password" inputmode="numeric" autocomplete="off"></label><button class="primary" id="submit">Ouvrir la session</button></form>
 <div class="existing"><label>Sessions disponibles<select name="identity-session" id="sessions"></select></label><button id="resume">Reprendre</button></div>
 <p id="msg" role="status" aria-live="polite"></p><p id="drives"></p></main>
 <dialog aria-label="Fermer la session Windows"><strong>Fermer la session Windows ?</strong><p id="confirm"></p><div><button id="yes">Fermer la session</button><button id="no" autofocus>Annuler</button></div></dialog>
 </section>`
 const $=id=>ui.getElementById(id),account=$('account'),secret=$('secret'),sessions=$('sessions'),dialog=ui.querySelector('dialog')
 let current='',last,disposed=false,busy=false,pending,model,initial=true
 const theme=()=>ui.querySelector('section').classList.toggle('dark',(doc.documentElement.dataset.ctpTheme||'').includes('dark'))
 const observer=new MutationObserver(theme);observer.observe(doc.documentElement,{attributes:true,attributeFilter:['data-ctp-theme']});theme()
 function say(msg,bad=false){$('msg').textContent=msg;$('msg').classList.toggle('bad',bad)}
 function read(){
  const rev=assembly.getSnapshot().revision
  const pc=assembly.query({type:'asset.get',targetId:assetId}).asset
  const accounts=(ia(assembly,'account.list')?.items||[]).filter(a=>a.ownerId===assetId&&a.kind==='local'||a.kind==='domain')
  const active=(ia(assembly,'session.list',{machineId:assetId})?.items||[]).filter(s=>s.machineId===assetId&&s.active)
  const names=new Map(accounts.map(a=>[a.id,qualified(assembly,assetId,a)]))
  const valid=id=>accounts.some(a=>a.id===id&&a.enabled&&!a.locked)
  const matches=id=>active.filter(s=>s.accountId===id)
  const title=s=>{
   const same=matches(s.accountId)
   return (names.get(s.accountId)||'Compte indisponible')+(same.length>1?' · Session '+(same.indexOf(s)+1)+' sur '+same.length:'')+(valid(s.accountId)?'':' · Indisponible')
  }
  return {rev,pc,accounts,active,names,valid,matches,title,online:pc?.status==='En service'&&pc.poweredOn!==false}
 }
 function options(el,rows,empty,value){
  const signature=JSON.stringify(rows)
  if(el.dataset.rows!==signature){
   el.replaceChildren(new Option(empty,''),...rows.map(([id,text])=>new Option(text,id)))
   el.dataset.rows=signature
  }
  el.value=rows.some(([id])=>id===value)?value:''
 }
 function refresh(){
  if(disposed||busy)return
  const old=model,m=model=read()
  prune(assembly,assetId,m.active)
  const usable=m.active.filter(s=>m.valid(s.accountId)&&m.online)
  if(initial&&m.active.length===1&&usable.length===1)current=usable[0].id
  initial=false
  const now=usable.find(s=>s.id===current)
  const lost=!!current&&!now
  if(!now)current=''
  if(pending&&(!now||pending.id!==current||pending.rev!==m.rev)){
   pending=null;dialog.close();say('La situation a changé. Fermeture annulée. Vérifiez la session.',true)
  }
  const picked=account.value,prev=sessions.value
  options(account,m.accounts.map(a=>[a.id,m.names.get(a.id)+(a.kind==='local'?' · Local':' · Domaine')]),'Choisir un compte',picked)
  options(sessions,m.active.map(s=>[s.id,m.title(s)]),m.active.length?'Choisir une session':'Aucune session ouverte',prev)
  const matches=m.matches(account.value)
  if(lost||picked!==account.value||matches.length||!m.online||old?.names.get(picked)!==m.names.get(picked))secret.value=''
  if(lost)say('La session utilisée n’est plus disponible. Choisissez une session ou un compte.',true)
  else if(prev&&!sessions.value)say('La session choisie n’est plus disponible.',true)
  else if(old&&picked&&old.matches(picked).length!==matches.length)say(matches.length?'Une session existe déjà. Choisissez-la dans les sessions disponibles.':'Vérifiez le compte avant de poursuivre.')
  $('pc').textContent='Session Windows · '+(m.pc?.name||'Poste indisponible')
  $('active').textContent=now?'Session utilisée · '+m.title(now):'Aucune session utilisée'
  $('close').disabled=!now
  sessions.disabled=!m.online||!m.active.length
  $('resume').disabled=!usable.some(s=>s.id===sessions.value)||sessions.value===current
  account.disabled=!m.online
  secret.disabled=!account.value||!m.valid(account.value)||!m.online||!!matches.length
  $('submit').textContent=matches.length>1?'Choisir la session':matches.length?matches[0].id===current?'Session utilisée':'Reprendre la session':'Ouvrir la session'
  $('submit').disabled=!account.value||!m.valid(account.value)||!m.online||matches.length===1&&matches[0].id===current
  const drives=now?.mappedDrives||[]
  $('drives').textContent=now?(drives.length?'Lecteurs réseau montés · '+drives.map(d=>d.letter+':').join('   '):'Aucun lecteur réseau monté.'):''
  const stamp=now?JSON.stringify([now.id,now.accountId,m.names.get(now.accountId)]):'none'
  if(last!==stamp){last=stamp;onSession(now?{...now,label:m.names.get(now.accountId)}:null)}
 }
 function resume(id){
  const m=read(),s=m.active.find(x=>x.id===id)
  secret.value=''
  if(!m.online||!s||!m.valid(s.accountId)){refresh();say('Cette session n’est plus disponible.',true);return}
  current=id;account.value='';sessions.value=id;refresh()
  say('Session reprise sur '+m.pc.name+' avec '+m.title(s)+'.')
 }
 function issue(request,rev){
  if(busy||disposed)return
  busy=true
  let r
  try{
   const res=assembly.dispatch({commandVersion:1,id:commandId(),type:'identity.command',targetId:'identity',params:{request},expectedRevision:rev})
   r=res.status==='applied'?res.result:res
  }finally{busy=false}
  if(disposed)return
  if(!r?.success){refresh();say(failures[r?.code]||'Opération refusée. Vérifiez le compte et la disponibilité du poste.',true);return}
  current=request.type==='session.open'?r.data.session.id:''
  account.value='';sessions.value='';refresh()
  if(current)say('Session ouverte sur '+model.pc.name+' avec '+model.names.get(request.params.accountId)+'.')
  else if(request.type==='session.close')say('Session fermée sur '+model.pc.name+'.')
 }
 account.onchange=()=>{
  secret.value='';sessions.value='';refresh()
  const id=account.value,count=model.matches(id).length
  if(!id)return say('')
  if(!model.valid(id))return say('Ce compte est désactivé ou verrouillé.',true)
  if(count===1){sessions.value=model.matches(id)[0].id;refresh()}
  say(count>1?'Plusieurs sessions existent pour ce compte. Choisissez celle à reprendre.':count?'Ce compte a déjà une session sur ce poste.':'Saisissez le code fictif pour ouvrir une session.')
 }
 sessions.onchange=()=>{secret.value='';account.value='';refresh();say(sessions.value===current&&current?'Cette session est déjà utilisée.':'')}
 $('resume').onclick=()=>resume(sessions.value)
 ui.querySelector('form').onsubmit=e=>{
  e.preventDefault()
  const id=account.value,raw=secret.value;secret.value=''
  const m=read(),same=m.matches(id)
  if(!id||!m.online||!m.valid(id)){refresh();say('Compte ou ordinateur indisponible.',true);return}
  if(same.length){
   const prior=model.matches(id)
   if(same.length===1&&prior.length===1&&same[0].id===prior[0].id)return resume(same[0].id)
   refresh();say('Une session existe déjà. Sélectionnez celle à reprendre.');sessions.focus();return
  }
  if(model.matches(id).length||model.rev!==m.rev){refresh();say('La situation a changé. Vérifiez le compte avant de continuer.',true);return}
  if(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw)))return say('Saisissez un code fictif numérique.',true)
  issue({type:'session.open',params:{machineId:assetId,accountId:id,credentialRevision:Number(raw)}},m.rev)
 }
 $('close').onclick=()=>{
  refresh()
  const s=model.active.find(x=>x.id===current)
  if(!s)return
  secret.value='';pending={id:s.id,rev:model.rev}
  $('confirm').textContent='Fermer '+model.title(s)+' sur '+model.pc.name+' ? Les fenêtres de cette session seront fermées.'
  dialog.showModal();$('no').focus()
 }
 dialog.oncancel=()=>{pending=null}
 $('no').onclick=()=>{pending=null;dialog.close()}
 $('yes').onclick=()=>{
  const target=pending;pending=null;dialog.close()
  const m=read()
  if(!target||target.id!==current||!m.online||target.rev!==m.rev||!m.active.some(x=>x.id===target.id)){
   refresh();say('La session a changé. Fermeture annulée.',true);return
  }
  issue({type:'session.close',actorSessionId:target.id,params:{sessionId:target.id}},m.rev)
 }
 const unsubscribe=assembly.subscribe(refresh);refresh()
 return {destroy(){disposed=true;secret.value='';dialog.close();observer.disconnect();unsubscribe();container.remove()}}
}
