// État de présentation uniquement. Une façade stable par copie, jamais de stockage persistant.
const caches=new WeakMap()
export function resetWindowContext(assembly){
 const c=caches.get(assembly)
 if(!c)return
 c.unwatch()
 c.memory.clear()
 for(const stop of [...c.live])stop()
 caches.delete(assembly)
}
function cache(assembly){
 if(!caches.has(assembly)){
  const memory=new Map()
  // Le formulaire peut être démonté avant la fermeture distante de sa session.
  const unwatch=assembly.subscribe(()=>{
   for(const assetId of new Set([...memory.values()].map(m=>m.assetId))){
    const items=ia(assembly,'session.list',{machineId:assetId})?.items
    prune(assembly,assetId,items||[])
   }
  })
  caches.set(assembly,{memory,live:new Set(),unwatch})
 }
 return caches.get(assembly)
}
function prune(assembly,assetId,sessions){
 const c=caches.get(assembly)
 if(!c)return
 for(const [key,r] of c.memory)
  if(r.assetId===assetId&&!sessions.some(s=>s.id===r.sid&&s.accountId===r.account&&s.machineId===assetId&&s.active))c.memory.delete(key)
}
export function attachWindow({assembly,assetId,session,node,bar,stage=null,id}){
 if(!node||!bar||!session)return ()=>{}
 const doc=node.ownerDocument,win=doc.defaultView,native=!!stage,c=cache(assembly)
 const key=JSON.stringify([assetId,session.id,session.accountId,id])
 const events=new AbortController()
 const on=(t,n,f,capture=false)=>t.addEventListener(n,f,{capture,signal:events.signal})
 const create=(name,parent)=>parent.appendChild(doc.createElement(name))
 const limit=(v,min,max)=>Math.max(min,Math.min(v,max))
 const bounds=()=>stage?[stage.clientWidth,stage.clientHeight]:[doc.documentElement.clientWidth,win.innerHeight]
 const active=()=>native?!node.hidden:node.open
 const child=()=>!!node.querySelector('dialog[open]')
 let pointer=null,keyboard=null,disposed=false,model,buttons=[],max,menu,opener
 const edges=[]
 const label=(b,name)=>{b.title=name;b.setAttribute('aria-label',name)}
 const style=create('style',node)
 style.textContent=`
 [data-evo-bar]{touch-action:none;user-select:none;cursor:move;min-width:0;white-space:nowrap;overflow:hidden}
 [data-evo-bar]>span{min-width:0;overflow:hidden;text-overflow:ellipsis}
 [data-evo-bar] button{flex-shrink:0}
 [data-evo-bar] button[data-evo]{padding:2px!important;width:36px!important;min-height:26px;margin:0!important;color:inherit;background:transparent;border:0}
 [data-evo-bar] button[data-evo]:hover{background:#729ac74d!important;color:inherit!important}
 [data-evo-bar] button[data-evo]:focus-visible{outline:2px solid #479eea;outline-offset:-3px}
 [data-evo-popup]{position:absolute;z-index:101;top:36px;left:8px;min-width:234px;padding:5px;background:var(--paper,Canvas);color:var(--ink,CanvasText);border:1px solid #8494a2;box-shadow:0 6px 20px #0003}
 [data-evo-popup] button{display:block;width:100%;text-align:left;background:transparent;color:inherit;border:0;padding:7px;cursor:pointer}
 [data-evo-popup] button:hover,[data-evo-popup] button:focus{background:#659ee547}
 [data-evo-popup][hidden],[data-evo-edge][hidden]{display:none!important}
 [data-evo-keys]{position:absolute;bottom:7px;left:8px;right:8px;pointer-events:none;background:#123450;color:white;padding:7px;font:13px "Segoe UI",sans-serif;z-index:100}
 [data-evo-frame] >main{min-width:0;min-height:0;overflow:auto}
 [data-evo-frame] .workspace{min-height:110px}
 [data-evo-frame] .tools{flex-wrap:wrap}
 [data-evo-frame] #caption{flex-shrink:0}
 [data-evo-frame] #caption>button[data-evo=max]{margin-left:auto!important} [data-evo-frame] #caption>button:last-child{margin-left:0!important}
 `
 if(!native)node.dataset.evoFrame=''
 bar.dataset.evoBar=''
 const hint=create('div',node);hint.dataset.evoKeys='';hint.hidden=true;hint.setAttribute('role','status')
 menu=create('div',node);menu.dataset.evoPopup='';menu.hidden=true
 function init(){
  if(!active()||disposed)return
  const [W,H]=bounds()
  if(!W||!H)return
  const w=Math.min(W,native?node.offsetWidth||W:Math.min(1160,Math.floor(W*.91)))
  const h=Math.min(H,native?node.offsetHeight||H:Math.min(760,Math.floor(H*.9)))
  model=c.memory.get(key)||{assetId,sid:session.id,account:session.accountId,mode:'',x:(W-w)/2,y:(H-h)/2,w,h}
  c.memory.set(key,model)
  if(!native)Object.assign(node.style,{position:'fixed',margin:'0',inset:'auto',maxWidth:'none',maxHeight:'none',overflow:'hidden'})
  render()
 }
 function rect(){
  const [W,H]=bounds()
  const tiny=W<480||H<280
  const minW=Math.min(W,native?310:Math.min(620,W*.8)),minH=Math.min(H,native?210:Math.min(380,H*.75))
  let w=limit(model.w,minW,W),h=limit(model.h,minH,H)
  if(tiny||model.mode){
   w=tiny||model.mode==='max'?W:W/2
   return {x:model.mode==='right'?W-w:0,y:0,w,h:H,tiny}
  }
  return {x:limit(model.x,0,W-w),y:limit(model.y,0,H-h),w,h,minW,minH}
 }
 function render(){
  if(!model||!active()||disposed)return
  const {x,y,w,h,tiny}=rect()
  if(!w||!h)return
  Object.assign(node.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'})
  for(const handle of edges)handle.hidden=!!(tiny||model.mode)
  if(max){
   max.textContent=model.mode?'❐':'□';label(max,model.mode?'Restaurer':'Agrandir');max.disabled=!!tiny
  }
  for(const b of buttons)b.disabled=!!(tiny||model.mode)
 }
 function snap(mode){
  if(child()||!model)return
  finish(false);menu.hidden=true;model.mode=mode;render()
 }
 const toggle=()=>snap(model?.mode?'':'max')
 function move(start,d,dx,dy){
  const [W,H]=bounds()
  let {x,y,w,h,minW,minH}=start
  if(d==='move'){x=limit(x+dx,0,W-w);y=limit(y+dy,0,H-h)}
  else{
   if(d.includes('w')){const a=limit(x+dx,0,x+w-minW);w+=x-a;x=a}
   if(d.includes('n')){const a=limit(y+dy,0,y+h-minH);h+=y-a;y=a}
   if(d.includes('e'))w=limit(w+dx,minW,W-x)
   if(d.includes('s'))h=limit(h+dy,minH,H-y)
  }
  Object.assign(model,{x,y,w,h});render()
 }
 function finish(cancel){
  if(cancel&&keyboard)Object.assign(model,keyboard.original)
  keyboard=null;hint.hidden=true
  if(pointer){const p=pointer;pointer=null;if(p.handle.hasPointerCapture(p.id))p.handle.releasePointerCapture(p.id)}
  if(cancel)render()
 }
 function grip(handle,d){
  on(handle,'pointerdown',e=>{
   if(native&&!e.target.closest("button"))e.stopImmediatePropagation()
   if(e.button!==0||e.target.closest('button')||child()||!model||model.mode||rect().tiny)return
   e.preventDefault();finish(false);menu.hidden=true
   if(native)node.dispatchEvent(new win.Event('pointerdown'))
   pointer={id:e.pointerId,x:e.clientX,y:e.clientY,start:rect(),handle,d}
   handle.setPointerCapture(e.pointerId)
  },true)
  on(handle,'pointermove',e=>{if(pointer?.id===e.pointerId)move(pointer.start,d,e.clientX-pointer.x,e.clientY-pointer.y)})
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])on(handle,ev,e=>{if(pointer?.id===e.pointerId)finish(false)})
 }
 grip(bar,'move')
 for(const d of ['n','s','e','w','ne','nw','se','sw']){
  const h=create('div',node);edges.push(h);h.dataset.evoEdge=d
  const size=d.length===2?11:5
  h.style.cssText='position:absolute;touch-action:none;z-index:90;cursor:'+d+'-resize;'+
   (d.includes('w')?'left:0;':d.includes('e')?'right:0;':'left:11px;right:11px;')+
   (d.includes('n')?'top:0;':d.includes('s')?'bottom:0;':'top:11px;bottom:11px;')+
   (/[we]/.test(d)?'width:'+size+'px;':'')+(/[ns]/.test(d)?'height:'+size+'px;':'')
  grip(h,d)
 }
 function command(name,fn){
  const b=create('button',menu);b.type='button';b.textContent=name
  b.onclick=()=>{menu.hidden=true;opener.focus();fn()};return b
 }
 function begin(d){
  keyboard={d,original:{...model}}
  hint.hidden=false;hint.textContent=(d==='move'?'Déplacer':'Taille · Maj pour le bord opposé')+' · Flèches · Entrée pour valider · Échap pour annuler'
 }
 buttons=[command('Déplacer',()=>begin('move')),command('Taille',()=>begin('size'))]
 command('Agrandir / Restaurer',toggle)
 function popup(){
  if(child())return
  finish(false);menu.hidden=!menu.hidden
  if(!menu.hidden)menu.querySelector('button:enabled')?.focus()
 }
 function equip(){
  if(disposed||bar.contains(opener||null))return
  opener=doc.createElement('button');opener.type='button';opener.dataset.evo='menu';opener.textContent='☰'
  label(opener,'Menu de la fenêtre (Alt + Espace)');opener.onclick=popup
  if(native){
   const controls=bar.querySelector('.c2win-window-controls')
   max=controls.children[3]
   for(const [j,action] of [[1,()=>snap('left')],[2,()=>snap('right')],[3,toggle]]){
    on(controls.children[j],'click',e=>{e.preventDefault();e.stopImmediatePropagation();action()},true)
   }
   controls.prepend(opener)
  }else{
   const close=bar.querySelector('button[aria-label="Fermer la console"]')
   if(!close){opener=null;return}
   max=doc.createElement('button');max.type='button';max.dataset.evo='max';max.onclick=toggle
   bar.prepend(opener);bar.insertBefore(max,close)
   const txt=[...bar.childNodes].find(n=>n.nodeType===3&&n.textContent.trim())
   if(txt){const span=doc.createElement('span');span.textContent=txt.textContent;txt.replaceWith(span)}
  }
  render()
 }
 on(bar,'dblclick',e=>{if(!e.target.closest('button'))toggle()})
 on(node,'pointerdown',e=>{if(!menu.contains(e.target)&&!opener?.contains(e.target))menu.hidden=true},true)
 on(node,'keydown',e=>{
  if(child()||!model)return
  const k=e.key
  if(e.altKey&&e.code==='Space'){e.preventDefault();e.stopImmediatePropagation();popup();return}
  if(!menu.hidden&&['Escape','ArrowDown','ArrowUp'].includes(k)){
   e.preventDefault();e.stopImmediatePropagation()
   if(k==='Escape'){menu.hidden=true;opener.focus();return}
   const a=[...menu.querySelectorAll('button:enabled')]
   a[(a.indexOf(e.target)+(k==='ArrowDown'?1:-1)+a.length)%a.length].focus();return
  }
  if(!keyboard)return
  if(k==='Tab'){finish(false);return}
  e.preventDefault();e.stopImmediatePropagation()
  if(k==='Escape'||k==='Enter'){finish(k==='Escape');return}
  const dx=Number(k==='ArrowRight')-Number(k==='ArrowLeft'),dy=Number(k==='ArrowDown')-Number(k==='ArrowUp')
  if(!dx&&!dy)return
  const step=e.ctrlKey?1:10
  move(rect(),keyboard.d==='move'?'move':dx?e.shiftKey?'w':'e':e.shiftKey?'n':'s',dx*step,dy*step)
 },true)
 on(node,'close',()=>{finish(false);menu.hidden=true})
 on(win,'resize',()=>{finish(false);render()})
 const observer=new MutationObserver(records=>{
  if(disposed)return
  if(!native)equip()
  if(records.some(r=>r.attributeName==='open')&&active())init()
 })
 if(!native){observer.observe(bar,{childList:true});observer.observe(node,{attributes:true,attributeFilter:['open']})}
 const resize=new ResizeObserver(()=>render());if(stage)resize.observe(stage)
 equip();init()
 function stop(){
  if(disposed)return
  disposed=true;finish(false);observer.disconnect();resize.disconnect();events.abort();c.live.delete(stop)
  for(const n of [...edges,menu,hint,style,opener,...(native?[]:[max])])n?.remove()
  if(!native&&node.open)node.close()
 }
 c.live.add(stop)
 return stop
}
export function consoleFrame(node,assembly,assetId,session){
 return attachWindow({node,assembly,assetId,session,bar:node.querySelector('#caption'),id:node.id})
}
export function desktopFrame(host,assembly,assetId,session){
 const node=host.closest('[data-hosted-window="explorer"]')
 if(!node)return ()=>{}
 return attachWindow({assembly,assetId,session,node,bar:node.querySelector('header'),stage:node.closest('.c2win-stage'),id:'explorer'})
}
