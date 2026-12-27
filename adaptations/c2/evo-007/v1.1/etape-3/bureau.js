// Adaptation de la surface existante. Aucune commande Identity Access ici.
 const locked=fixedSessionId!=null||remote
 let disposed=false,focusNext=false,noticeTimer
 const el=(tag,text)=>{const n=doc.createElement(tag);if(text)n.textContent=text;return n}
 const shell=el('div'),sheet=el('dialog'),style=el('style'),notice=el('div')
 shell.className='evo-desktop'
 sheet.className='evo-switch'
 sheet.setAttribute('aria-label','Changer de session Windows')
 notice.className='evo-feedback';notice.setAttribute('role','status');notice.hidden=true
 style.textContent=`
 .evo-desktop{position:relative;min-width:0;container-type:inline-size;font:14px "Segoe UI",Arial,sans-serif}
 .evo-desktop>.c2win{display:flex;flex-direction:column;border-radius:4px;box-shadow:none;height:var(--workspace);min-height:320px}
 .evo-desktop>.c2win>.c2win-desktop{flex:1 1 auto;height:auto!important;min-height:0}
 .evo-desktop .evo-strip{display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:flex-start;background:#143651;color:white;min-height:50px;height:auto;padding:7px 14px;flex:none}
 .evo-strip svg{width:26px;height:26px;flex:none}
 .evo-strip .evo-machine,.evo-strip .evo-user{min-width:0;overflow-wrap:anywhere;line-height:1.35;color:white;font-size:14px}
 .evo-strip .evo-machine small{display:block;color:#c6e5fc;font-size:12px;font-weight:400}
 .evo-strip .evo-user{flex:1 1 155px;border-left:1px solid #ffffff55;padding-left:14px}
 .evo-strip .evo-actions{display:flex;flex-wrap:wrap;gap:7px;margin-left:auto}
 .evo-desktop .evo-actions button,.evo-switch>button{cursor:pointer;background:#ffffff0d;color:#fff;border:1px solid #a6c3da;padding:6px 12px;font:13px "Segoe UI",Arial,sans-serif;border-radius:3px}
 .evo-desktop .evo-actions button:hover,.evo-switch>button:hover{background:#356282}
 .evo-desktop .evo-actions button:active,.evo-switch>button:active{background:#051f38}
 .evo-desktop .evo-actions button:focus-visible,.evo-switch>button:focus-visible{outline:2px solid #a4daff;outline-offset:2px}
 .evo-desktop .evo-switch{background:#143651;color:white;max-width:94vw;width:730px;padding:0;border:1px solid #7396b1;border-radius:6px;max-height:92dvh;overflow:auto;box-shadow:0 12px 38px #00172966}
 .evo-switch::backdrop{background:#07192f77}
 .evo-switch>button{float:right;margin:10px 14px}
 .evo-switch>p{margin:14px 14px 0}
 .evo-feedback{position:absolute;bottom:54px;right:10px;max-width:85%;overflow-wrap:anywhere;background:#143651;color:white;padding:10px 14px;border:1px solid #96c3db;border-radius:4px;z-index:60;pointer-events:none}
 .evo-desktop .c2win-icons{max-height:calc(100% - 68px);overflow:auto}
 .evo-desktop .c2win-start{max-height:calc(100% - 62px);overflow:auto;max-width:96%}
 @container(max-width:680px){.evo-strip .evo-actions{width:100%;margin-left:0}.evo-desktop .evo-strip{gap:6px}}
 `
 const cancel=el('button','Annuler')
 cancel.type='button'
 sheet.append(el('p','Changer de session laisse la session précédente ouverte.'),cancel)
 shell.append(style,sessionRoot,surface,sheet,notice)
 root.replaceChildren(shell)
 function fit(){
  if(disposed||!shell.clientWidth)return
  const y=Math.max(0,shell.getBoundingClientRect().top)
  const h=parseFloat(doc.defaultView.getComputedStyle(root).getPropertyValue('--evo-desktop-height'))
  shell.style.setProperty('--workspace',(h>0?h:Math.max(320,doc.documentElement.clientHeight-y-6))+'px')
 }
 const observer=new ResizeObserver(fit)
 observer.observe(root);observer.observe(shell)
 doc.defaultView.addEventListener('resize',fit)
 function feedback(message){
  clearTimeout(noticeTimer)
  notice.hidden=!message||!session||sheet.open
  notice.textContent=message
  if(!notice.hidden)noticeTimer=setTimeout(()=>{notice.hidden=true},3800)
 }
 function fold(){
  if(sheet.open)sheet.close()
  if(sessionRoot.parentNode!==shell)shell.insertBefore(sessionRoot,surface)
  sessionView?.compact(!!session)
 }
 cancel.onclick=fold
 sheet.oncancel=e=>{e.preventDefault();fold()}
 function showSessions(){
  if(!sessionView||locked||disposed)return
  notice.hidden=true
  sheet.prepend(sessionRoot)
  sessionView.compact(false)
  sheet.showModal()
  sessionView.focusChoice()
 }
 function paint(a){
  const strip=surface.querySelector('.c2win-remote')
  strip.classList.add('evo-strip')
  const icon=el('div')
  icon.innerHTML='<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="2" y="4" width="28" height="19" rx="2" fill="#54b9ef" stroke="#dcf3ff" stroke-width="2"/><path stroke="#dcf3ff" stroke-width="2" d="M16 23v5M9 28h14"/></svg>'
  const pc=el('strong',a.name),user=el('span',session.label)
  pc.className='evo-machine';user.className='evo-user'
  pc.append(el('small',desktop.host.osLabel+(remote?' · Prise en main à distance':locked?' · Session fixe':'')))
  strip.replaceChildren(icon,pc,user)
  if(!locked){
   const actions=el('div');actions.className='evo-actions'
   const change=el('button','Changer de session'),end=el('button','Fermer la session')
   change.type=end.type='button'
   change.onclick=showSessions
   end.onclick=()=>sessionView.requestClose()
   actions.append(change,end);strip.append(actions)
   if(focusNext)change.focus({preventScroll:true})
  }
  fit()
 }
 function refresh(){
  if(disposed)return
  if(locked){
   const q=request=>assembly.query({type:'identity.query',request}).data?.items||[]
   const s=q({type:'session.list',machineId:assetId}).find(x=>x.machineId===assetId&&x.id===fixedSessionId&&x.active)
   const user=s&&q({type:'account.list'}).find(x=>x.id===s.accountId&&x.enabled&&!x.locked)
   session=user?{...s,label:qualified(assembly,assetId,user)}:null
  }
  const a=asset(),key=JSON.stringify([a?.status,a?.poweredOn!==false,session?.id,session?.accountId])
  if(key===signature){
   if(desktop)paintLabel(a)
   return
  }
  signature=key
  desktop?.destroy();desktop=null;surface.replaceChildren();surface.classList.remove('c2win')
  notice.hidden=true
  const reason=!a?'Poste indisponible.':a.poweredOn===false?'Équipement éteint.':a.status!=='En service'?'Ordinateur hors service.':!session&&locked?'Session indisponible.':''
  if(reason||!session){
   surface.textContent=reason
   if(focusNext&&!locked)sessionView?.focusChoice()
   return
  }
  /* MONTAGE NATIF */
  paint(a)
 }
 function paintLabel(a){
  const pc=surface.querySelector('.evo-machine'),user=surface.querySelector('.evo-user')
  if(pc&&pc.firstChild.nodeValue!==a.name)pc.firstChild.nodeValue=a.name
  if(user&&user.textContent!==session.label)user.textContent=session.label
 }
 if(!locked){
  sessionView=mountAssemblyIdentitySession({root:sessionRoot,assembly,assetId,commandId,onFeedback:feedback,onSession:value=>{
   const changed=value?.id!==session?.id||value?.accountId!==session?.accountId
   focusNext=!!sessionView&&changed
   session=value
   if(changed)fold()
   refresh()
   focusNext=false
  }})
  sessionView.compact(!!session)
 }
 const off=assembly.subscribe(refresh)
 refresh();fit()
 return {destroy(){
  disposed=true;off();observer.disconnect();doc.defaultView.removeEventListener('resize',fit)
  clearTimeout(noticeTimer);sheet.close();sessionView?.destroy();desktop?.destroy();shell.remove()
 }}
