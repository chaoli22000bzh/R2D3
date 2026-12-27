// Adaptation de présentation. Les décisions d’accès et les mutations restent dans Identity Access.
export function mountAssemblyIdentityAdmin(options){
 const prior=mountLotTwo(options)
 const {root,session,accountId,role}=options
 if(!session||accountId||role&&role!=='smb')return prior
 const holder=root.ownerDocument.createElement('div')
 root.prepend(holder)
 const dispose=mountNtfs(holder.attachShadow({mode:'open'}),options)
 return {destroy(){dispose();prior.destroy()}}
}
function mountNtfs(ui,{root,assembly,assetId,session,commandId}){
 const document=root.ownerDocument
 ui.innerHTML=`<style>
*{box-sizing:border-box}#ntfs{color-scheme:light;--paper:white;--ui:#f1f1f1;--line:#c7c7c7;--ink:#151515;--btn:#e6e6e6;--edge:#979797;--hover:#e6f4ff;--sel:#cde8ff;--focus:#0078d7;--sub:#415873;margin:0;height:100dvh;background:#cedae4;color:var(--ink);font:14px "Segoe UI",Arial,sans-serif;display:flex;flex-direction:column;user-select:none}
#ntfs.dark{color-scheme:dark;--paper:#202224;--ui:#292b2e;--line:#505458;--ink:#f3f4f6;--btn:#393d41;--edge:#858990;--hover:#29465b;--sel:#165379;--focus:#62bcff;--sub:#bfd9ef;background:#101b25}
header,.title,nav,footer,.row,.tools,.tabs{display:flex;align-items:center}header{background:#123450;color:white;padding:8px 16px;gap:20px;font-size:14px}header b{font-size:18px;border-right:1px solid #718699;padding-right:15px}header button{background:#006cbd;color:white;border:1px solid #64b2ef;border-radius:4px;padding:5px 13px}header button:hover{background:#075897}.push{margin-left:auto}main{margin:12px 15px;flex:1;min-height:0;display:flex;flex-direction:column;background:var(--paper);border:1px solid var(--edge);box-shadow:0 4px 14px #0002}
.title{height:34px;background:var(--paper);padding-left:9px;gap:6px;flex-shrink:0}.title span{padding:0 16px;color:var(--sub)}
button,input,select{color:inherit;font:inherit;border:1px solid var(--edge);background:var(--btn);padding:4px 12px}button:hover:enabled,tr:hover,aside summary:hover{background:var(--hover);border-color:var(--focus)}button:active:enabled{background:var(--sel);transform:translateY(1px)}button:disabled{opacity:.5}button:focus-visible,summary:focus-visible,tr:focus-visible{outline:1px dotted currentColor;outline-offset:-3px}
nav button,.tools button,summary button,.title button,#menu button{background:none;border-color:transparent;padding:3px 9px}nav{padding-left:3px;border-bottom:1px solid var(--line)}.tools{background:var(--ui);gap:1px;padding:2px 6px;border-bottom:1px solid var(--line)}.tools button{padding:3px 5px}.tools i{height:21px;border-left:1px solid var(--line);margin:0 5px}svg{width:18px;height:18px;vertical-align:middle;flex-shrink:0}.workspace{display:grid;grid-template-columns:clamp(265px,26%,365px) 1fr;flex:1;min-height:0}aside,section{overflow:auto}aside{border-right:4px ridge var(--ui);padding:5px 2px;white-space:nowrap}details{margin-left:19px}aside>details{margin:0}summary{cursor:default;color:var(--sub);line-height:26px}summary span,aside button{color:var(--ink)}aside button{display:block;background:none;border:1px solid transparent;margin-left:33px;padding:3px 5px}aside svg,td svg{margin-right:5px}table{width:100%;border-collapse:collapse;white-space:nowrap;text-align:left}th{font-weight:400;border-right:1px solid var(--line);border-bottom:1px solid var(--line);color:var(--sub);padding:5px 8px}td{padding:3px 8px}tr.sel,aside button.sel,button.active{background:var(--sel);outline:1px solid var(--focus);outline-offset:-1px}footer{background:var(--ui);padding:5px 10px;border-top:1px solid var(--line);gap:14px;font-size:13px}footer span+span{border-left:1px solid var(--line);padding-left:14px}dialog,#menu{background:var(--ui);color:inherit;border:1px solid var(--edge);padding:0;box-shadow:0 12px 34px #0004}dialog{width:min(485px,96vw);max-height:96vh}dialog::backdrop{background:#00000008}dialog .title button{font-size:18px;width:44px}dialog .title button:hover{background:#c42b1c;color:white}.inner{padding:13px}.tabs{align-items:end}.tabs button{border-color:var(--line);padding:4px 10px}.tabs .current{background:var(--paper);padding-top:7px;border-bottom-color:var(--paper);margin-bottom:-1px;z-index:1}.panel{background:var(--paper);border:1px solid var(--line);padding:16px;min-height:min(350px,58vh)}.row{gap:7px;margin-top:10px}.end{justify-content:end}.row button{min-width:86px}.yes{outline:2px solid var(--focus);outline-offset:-2px}.box table{white-space:normal;overflow-wrap:anywhere}.box td:first-child{min-width:135px}.box{height:min(240px,36vh);overflow:auto;border:1px solid var(--edge);margin-top:5px;background:var(--paper)}input,select{background:var(--paper);width:100%;margin:5px 0 11px;padding:4px}fieldset{border:1px solid var(--line);margin:12px 0;padding:10px}fieldset label{display:block;margin:5px}input[type=radio]{width:auto;margin:0 6px}#menu{position:fixed;z-index:3;padding:3px;min-width:195px}#menu button{display:block;width:100%;text-align:left;padding:5px 24px}hr{border:none;border-top:1px solid var(--line)}p{line-height:1.55}.muted{color:var(--sub)}.note{min-height:18px;color:var(--sub);margin-top:7px}
tr:focus-visible,button:focus-visible,summary:focus-visible,.box:focus-visible,#list:focus-visible{outline:2px solid var(--focus);outline-offset:-2px}
tr.sel td:first-child{box-shadow:inset 4px 0 var(--focus)}
dialog .title,.panel .row,footer span,.inner label{overflow-wrap:anywhere}
dialog .title{height:auto;min-height:34px}
#target,#msg{max-width:31%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.box{height:min(222px,34vh)}.note{font-size:13px}

.workspace{grid-template-columns:310px minmax(0,1fr)}
main{border-radius:5px;overflow:hidden}
.title{font-size:15px;font-weight:600;height:39px;background:var(--ui)}
.scope{display:flex;align-items:center;padding:8px 13px;border-bottom:1px solid var(--line);gap:10px;font-size:13px;background:var(--paper)}
.scope strong{color:var(--sub)}
nav{gap:4px;padding:4px 8px}nav button{padding:5px 10px}
.tools{padding:5px 9px}.tools button{background:var(--btn);border-color:var(--line);padding:4px 9px}
aside{padding:9px 5px}aside>details>summary{font-weight:600}
aside button{margin-left:20px;min-width:145px;text-align:left}
section{padding:0 12px}section h2{font-size:15px;font-weight:600;margin:12px 0 8px;color:var(--sub)}
th{background:var(--ui);font-size:13px}td{padding:6px 8px}
dialog{width:min(540px,95vw);border-radius:5px;overflow:auto}dialog .inner{padding:15px}
.panel{min-height:0;padding:13px}.box{height:184px}.box table{table-layout:fixed}.box td:first-child{width:63%;word-break:break-word}
label.field{display:block;font-size:13px}input[type=checkbox]{width:auto;margin:0 6px 0 0}
input[readonly]{background:var(--ui)}input:focus,select:focus{outline:2px solid var(--focus);outline-offset:-1px}
.small{font-size:12px;color:var(--sub);line-height:1.45}.note{min-height:20px;margin-top:8px;line-height:1.4}.error{color:#ab2828}.dark .error{color:#ffac9e}
.dialog-heading{display:flex;align-items:center;gap:8px;font-weight:600;margin-bottom:12px}
#menu button{text-align:left}.muted{color:var(--sub)}.actionbar{display:flex;gap:7px;align-items:center;margin-top:10px}.actionbar button{min-width:90px}
#list:focus-visible,.box:focus-visible{outline:2px solid var(--focus)}
footer #target{max-width:40%}footer #msg{max-width:40%}
@media(max-width:850px){.workspace{grid-template-columns:240px minmax(0,1fr)}header{gap:7px;flex-wrap:wrap}}
[data-place]{margin:0 0 10px;padding:5px 10px 9px;background:var(--paper);color:var(--ink)}
[data-place] label{display:flex;align-items:center;padding:6px;margin:2px 0;cursor:pointer;border:1px solid transparent}
[data-place] label:hover{background:var(--hover)}
[data-place] label:has(:checked){background:var(--sel);border-color:var(--focus)}
[data-place] input{accent-color:var(--focus);margin:0 10px 0 2px}
[data-place] input:focus-visible{outline-offset:2px}
[data-objects] option:checked{background:var(--sel);color:var(--ink)}
@media(forced-colors:active){[data-objects] option:checked{background:Highlight;color:HighlightText}}
[data-state]{display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin:10px 0}
[data-state] label{white-space:nowrap}dialog .title,.note,dialog p,.dialog-heading{overflow-wrap:anywhere}dialog .title{max-height:88px;overflow:auto}section table{table-layout:fixed}section td{white-space:normal;overflow-wrap:anywhere}
.box td{white-space:normal;overflow-wrap:anywhere}

.workspace{grid-template-columns:280px minmax(0,1fr)}
#path{flex:1;background:var(--paper);border:1px solid var(--line);padding:6px 12px;white-space:nowrap;overflow:auto}
#path button{padding:2px 6px}aside details{margin-left:14px}aside button{margin:0;min-width:0;padding:4px 6px}aside .leaf{margin-left:32px}
aside summary{color:var(--ink)}aside summary button{color:inherit;display:inline-block}
#tree{padding:10px 6px}#tools{gap:6px}#tools button{padding:5px 10px}
section th,section td{padding:8px}section{padding:0}section th:first-child{width:42%}
dialog.wide{width:min(750px,96vw)}.wide .box{height:185px}.wide td:first-child,.wide th:first-child{width:45%;word-break:normal}.wide td,.wide th{padding:5px;white-space:normal;overflow-wrap:anywhere}
.wide th{position:sticky;top:0;background:var(--ui)}.wide .panel{padding:12px}
.pathline{margin:0 0 8px;overflow-wrap:anywhere;color:var(--sub)}
fieldset label{display:block;margin:6px 0}
#menu{max-width:290px}.warn{color:var(--sub);padding:7px 0;overflow-wrap:anywhere}
.wide .row{flex-wrap:wrap}.wide button{white-space:nowrap}
.prompt{display:block;margin:10px 0;width:100%;text-align:left;padding:10px}
#tree button.sel{background:var(--sel)}.leaf{display:block}

#ntfs{width:min(1220px,97vw);height:min(800px,95vh);margin:auto;padding:0;max-height:97vh;max-width:99vw}
#ntfs:not([open]){display:none}
#ntfs main{margin:0;border:0}
#launchNtfs{font:14px "Segoe UI",sans-serif;background:#0966ac;color:white;border:1px solid #477fa6;border-radius:4px;padding:7px 12px;margin:4px 0}
#launchNtfs:hover{background:#054f85}
#ntfs #msg{max-width:none;flex:1;white-space:normal;overflow-wrap:anywhere}
#ntfs #tools,#ntfs fieldset>div{flex-wrap:wrap}
#ntfs .error:not(:empty){border-left:3px solid #cb7424;padding:5px 8px;overflow-wrap:anywhere}
#ntfs select,#ntfs option{background:var(--paper);color:var(--ink)}
#ntfs .inner,#ntfs td{overflow-wrap:anywhere;white-space:normal}
#ntfs .title{height:auto;min-height:37px}
#ntfs .wide .box{height:170px}
#ntfs #tree button{white-space:normal;overflow-wrap:anywhere}
</style><button id="launchNtfs">Dossiers locaux et permissions NTFS</button><dialog id="ntfs" aria-label="Dossiers locaux et permissions NTFS">
<main><div class="title" id="caption"></div>
<nav><button id="back" title="Précédent">←</button><button id="next" title="Suivant">→</button><button id="up" title="Dossier parent">↑</button><div id="path"></div><button id="refresh">Actualiser</button></nav>
<div class="tools" id="tools"><button id="new">Nouveau dossier</button><button id="open">Ouvrir</button><button id="props">Propriétés</button><button id="rename">Renommer</button><button id="delete">Supprimer</button><button class="push" id="help">Aide</button></div>
<div class="workspace"><aside id="tree"></aside><section id="files"><table><thead><tr><th>Nom</th><th>Type</th><th>Héritage</th></tr></thead><tbody id="list"></tbody></table><p id="empty" class="small" style="text-align:center"></p></section></div>
<footer><span id="count"></span><span id="target"></span><span id="msg" role="status"></span><span class="push" id="host"></span></footer></main><div id="menu" hidden></div>

</dialog>`
const $=id=>ui.getElementById(id),frame=$('ntfs')
const folder='<path fill="#edb442" stroke="#ba8627" d="M1 3h8l3 3h11v14H1z"/><path fill="#ffda79" d="M2 9h21v10H2z"/>',person='<path fill="#2479bc" stroke="#15588e" d="M2 21v-4q7-8 14 0v4z"/><circle cx="9" cy="8" r="5" fill="#ffd7a3" stroke="#925925"/><path fill="#74522c" d="M4 8q0-9 10-4v4l-3-3z"/>'
function icon(k){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+({folder,ou:folder+'<path stroke="#885e19" fill="#fff3cd" d="M9 10h10v8H9zM11 13h6m-6 2h5"/>',user:person,group:'<path fill="#519368" d="M11 19V14q6-7 12 0v5z"/><circle cx="17" cy="7" r="4" fill="#eab782" stroke="#654129"/>'+person,pc:'<path fill="#758798" d="M1 2h22v16H1zM10 17h4v4h5v2H5v-2h5z"/><path fill="#72caef" d="M3 4h18v12H3z"/>',domain:'<path fill="#6688a1" stroke="#34526c" d="M9 1h6v8H9zM2 14h6v8H2zm14 0h6v8h-6zM12 9v3H5v2m7-2h7v2"/>',refresh:'<path fill="none" stroke="#48914b" stroke-width="2.5" d="M20 10a8 8 0 1 0 0 5M20 3v7h-7"/>',prop:'<path fill="white" stroke="#666" d="M4 2h16v20H4z"/><path stroke="#2483c3" stroke-width="2" d="M7 7h10M7 11h10M7 15h7"/>',up:folder+'<path fill="#287b38" d="M12 3l7 8h-5v7h-4v-7H5z"/>',back:'<path fill="#3789cd" d="M1 12L11 2v7h12v6H11v7z"/>',next:'<path fill="#3789cd" d="M23 12L13 2v7H1v6h12v7z"/>'}[k]||folder)+'</svg>'}
function highlighted(container,ids,selected){
 const lines=[...container.querySelectorAll('tr[data-row]')],valid=ids.includes(selected)
 lines.forEach((r,i)=>{const on=valid&&ids[i]===selected;r.tabIndex=on?0:-1;r.classList.toggle('sel',on);r.setAttribute('aria-selected',on)})
 container.tabIndex=valid?-1:0
}
function bindList(container,ids,get,choose,open,context){
 const lines=[...container.querySelectorAll('tr[data-row]')]
 lines.forEach((r,i)=>{
  r.onclick=()=>{choose(ids[i]);r.focus()}
  r.ondblclick=()=>{choose(ids[i]);open?.(ids[i])}
  if(context)r.oncontextmenu=e=>{e.preventDefault();choose(ids[i]);r.focus();context(e)}
 })
 container.onkeydown=e=>{
  const i=ids.indexOf(get())
  if(e.key==='Enter'&&i>=0&&open){e.preventDefault();open(ids[i]);return}
  if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key)||!ids.length)return
  e.preventDefault();const j=e.key==='Home'?0:e.key==='End'?ids.length-1:i<0?(e.key==='ArrowDown'?0:ids.length-1):Math.max(0,Math.min(ids.length-1,i+(e.key==='ArrowDown'?1:-1)))
  choose(ids[j]);lines[j].focus()
 }
}
function win(t){
 const d=document.createElement('dialog');d.setAttribute('aria-label',t);d.innerHTML='<div class="title">'+esc(t)+'<button class="push" aria-label="Fermer">×</button></div><div class="inner"></div>';frame.append(d);d.querySelector("button").onclick=()=>d.close();d.addEventListener('close',()=>d.remove());return d
}
function actions(d,ok,apply){
 const f=document.createElement('div');f.className='row end';f.innerHTML='<button class="yes">OK</button><button>Annuler</button>'+(apply?'<button disabled>Appliquer</button>':'')
 d.lastChild.append(f);f.children[0].onclick=ok;f.children[1].onclick=()=>d.close();if(apply)f.children[2].onclick=apply;return f.children
}
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const slash=String.fromCharCode(92),levels=['Aucun','Lecture','Écriture','Administration']
const saved=new Map(),picked=new Map(),collapsed=new Set(),folders=new Map()
const values=['none','read','write','admin']
let here='disk',historyIds=[here],at=0,machine,domain,people,online,blocked,stamp,busy=false,disposed=false
const ask=(type,args={})=>assembly.query({type:'identity.query',request:{type,...args}})
const items=type=>ask(type+'.list').data?.items||[]
const opened=()=>[...frame.querySelectorAll('dialog[open]')]
const who=k=>people[k][0]+slash+people[k][1]
function entry(id,person,level,prop=true,converted=false){
 return {person,level,prop,converted,id:JSON.stringify([id,person,converted])}
}
function read(){
 const host=assembly.query({type:'asset.list'}).assets.find(x=>x.id===assetId)
 const active=items('session').find(x=>x.active&&x.machineId===assetId&&x.id===session.id&&x.accountId===session.accountId)
 const accounts=items('account'),actor=accounts.find(a=>a.id===active?.accountId)
 const status=ask('domain.status',{sourceMachineId:assetId}).data
 const reason=!host||host.poweredOn===false||host.status&&host.status!=='En service'?'Machine indisponible.':
  !active?'Session fermée ou remplacée.':!actor?.enabled||actor.locked?'Compte désactivé ou verrouillé.':
  !ask('identity.administration',{machineId:assetId,accountId:actor.id}).data?.allowed?'Administration locale non autorisée.':''
 const pc=host?.name||assetId,ad=status?.domain?.shortName||'',ids=Object.create(null)
 if(!reason)for(const x of [...accounts,...items('group')]){
  const local=['local','machine-local'].includes(x.kind)
  if(local?x.ownerId!==assetId:!status?.domain||x.ownerId!==status.domain.id)continue
  ids[x.id]=[local?pc:ad,x.login||x.name,x.login?'user':'group',
   ({local:'Compte local',domain:'Compte du domaine','machine-local':'Groupe local','domain-global':'Groupe global','domain-local':'Groupe de domaine local'})[x.kind],local,x.enabled,x.locked]
 }
 const dirs=reason?[]:items('folder').filter(x=>x.machineId===assetId)
 return {pc,ad,ids,dirs,reason,login:actor?.login,available:!!status?.directoryAvailable,
  revision:ask('state.summary').data?.revision}
}
function adopt(s){
 stamp=JSON.stringify(s);machine=s.pc;domain=s.ad;people=s.ids;online=s.available;blocked=s.reason
 $('host').textContent=machine+' · '+(s.login||'Session fermée')
 folders.clear()
 folders.set('disk',{name:'Dossiers locaux',parent:null,acl:[]})
 for(const x of s.dirs)folders.set(x.id,{name:x.name,parent:x.parentId??'disk',inherit:x.inheritanceEnabled,
  acl:x.acl.map(a=>entry(x.id,a.principalId,values.indexOf(a.level),a.inheritable!==false,a.converted===true))})
 if(!folders.has(here)){here='disk';saved.clear()}
 if(historyIds.some(x=>!folders.has(x))){historyIds=[here];at=0}
 if(blocked){saved.clear();picked.clear()}
}
function abandon(s,applied=false){
 for(const d of opened().reverse())d.close()
 adopt(s);render((blocked?blocked+' ':'')+'Modification concurrente ou cible indisponible. '+(applied?'Commande appliquée. ':'')+'Modifications provisoires abandonnées.')
}
function sync(force=false){
 if(!frame.open||disposed||busy)return false
 const s=read(),changed=JSON.stringify(s)!==stamp
 if(changed&&opened().length){abandon(s);return false}
 if(changed)adopt(s)
 if(changed||force){
  const focus=$('list').contains(ui.activeElement)
  render(blocked||'Affichage actualisé')
  if(focus)($('list').querySelector('.sel')||$('list')).focus()
 }
 return true
}
function send(type,params){
 const rev=assembly.getSnapshot().revision
 if(!sync()||blocked)return {success:false}
 const before=JSON.parse(stamp).revision
 busy=true
 let result
 try{
  result=assembly.dispatch({commandVersion:1,id:commandId(),type:'identity.command',targetId:'identity',expectedRevision:rev,
   params:{request:{type,actorSessionId:session.id,params}}})
 }finally{busy=false}
 if(disposed)return {success:false}
 const r=result.status==='applied'?result.result:{success:false,code:result.code}
 const s=read(),step=r.success?1:0
 if(r.code==='revision_conflict'||assembly.getSnapshot().revision!==rev+step||s.revision!==before+step||s.reason||(!r.success&&JSON.stringify(s)!==stamp)){
  abandon(s,r.success);return {success:false}
 }
 if(r.success)adopt(s)
 return r
}
function error(code){
 return ({folder_not_empty:'Ce dossier contient des éléments ou reste partagé. Retirez ces références avant de le supprimer.',
  ntfs_insufficient_permission:'Vous ne disposez pas des autorisations nécessaires pour cette opération.',
  invalid_or_duplicate_folder:'Nom invalide ou déjà utilisé à cet emplacement.',duplicate_folder:'Un dossier porte déjà ce nom.',
  administrator_required:'Cette opération exige les droits d’administration sur la machine.',
  permission_not_found:'Cette autorisation n’existe plus.',forbidden:'Cette opération est interdite dans la séance.'})[code]||'Opération refusée. Vérifiez la cible et vos droits.'
}
function manage(remove){
 const id=chosen()
 if(!id||!reachable(id))return
 const d=win(remove?'Supprimer le dossier':'Renommer le dossier')
 d.lastChild.innerHTML='<p>'+esc(full(id))+'</p>'+(remove?'<p>Supprimer ce dossier ?</p>':'<label>Nom du dossier<input maxlength="159" value="'+esc(f(id).name)+'"></label>')+'<div role="alert" class="note error"></div>'
 const b=actions(d,()=>{
  const result=send(remove?'folder.delete':'folder.rename',{folderId:id,...(remove?{}:{name:d.querySelector('input').value.trim()})})
  if(!d.open)return
  if(!result.success){d.querySelector('.note').textContent=error(result.code);return}
  d.close();render(remove?'Dossier supprimé.':'Dossier renommé.')
 })
 d.showModal();if(remove)b[1].focus();else d.querySelector('input').select()
}
function effective(id){
 const d=win('Droits NTFS effectifs')
 d.lastChild.innerHTML='<p>'+esc(full(id))+'</p><label>Compte<select></select></label><p class="note" role="status"></p>'
 const s=d.querySelector('select')
 for(const [k,v] of Object.entries(people))if(v[2]==='user')s.add(new Option(who(k),k))
 s.value=session.accountId
 s.onchange=()=>{
  if(!sync())return
  const r=ask('ntfs.effectivePermission',{folderId:id,accountId:s.value})
  d.querySelector('.note').textContent=r.success?'Niveau NTFS calculé par le moteur · '+levels[values.indexOf(r.data.level)]:'Calcul indisponible. Vérifiez le compte.'
 }
 actions(d,()=>d.close());d.showModal();s.onchange()
}
const f=id=>folders.get(id),kids=id=>[...folders.keys()].filter(x=>f(x).parent===id).sort((a,b)=>f(a).name.localeCompare(f(b).name,'fr'))
function chain(id){let path=[];while(id){path.unshift(id);id=f(id).parent}return path}
const full=id=>machine+slash+chain(id).map(x=>f(x).name).join(slash)
const chosen=()=>saved.get(here)
function go(id,record=true){if(!f(id))return;if(record&&id!==here){historyIds.splice(++at);historyIds.push(id)}here=id;chain(id).forEach(x=>collapsed.delete(x));render()}
function drawTree(){
 const tree=$('tree');tree.replaceChildren()
 const root=document.createElement('div');root.innerHTML=icon('pc')+' Ce PC';tree.append(root)
 function node(id,parent){
  let children=kids(id),btn=document.createElement('button');btn.innerHTML=icon(id==='disk'?'pc':'folder')+esc(f(id).name);btn.className=id===here?'sel':''
  btn.onclick=e=>{e.preventDefault();go(id)}
  btn.oncontextmenu=e=>{e.preventDefault();menu(e,id)}
  if(children.length){
   const det=document.createElement('details'),sum=document.createElement('summary');det.open=!collapsed.has(id)
   det.ontoggle=()=>{if(det.isConnected)det.open?collapsed.delete(id):collapsed.add(id)}
   sum.append(btn);det.append(sum);parent.append(det);children.forEach(child=>node(child,det))
  }else{btn.classList.add('leaf');parent.append(btn)}
 }
 node('disk',tree)
}
function render(message=''){
 $('menu').hidden=true
 $('new').disabled=!!blocked

 const ids=kids(here),list=$('list')
 if(!ids.includes(chosen()))saved.delete(here)
 drawTree();$('caption').innerHTML=icon('folder')+esc(f(here).name)+'<span class="push small">Explorateur de fichiers</span><button aria-label="Fermer la console">×</button>'
 $('caption').lastChild.onclick=()=>frame.close()
 $('path').innerHTML='Ce PC › '+chain(here).map(id=>'<button data-go="'+esc(id)+'">'+esc(f(id).name)+'</button>').join(' › ')
 $('path').querySelectorAll('button').forEach(b=>b.onclick=()=>go(b.dataset.go))
 $('back').disabled=!at;$('next').disabled=at===historyIds.length-1;$('up').disabled=!f(here).parent
 list.innerHTML=ids.map(id=>'<tr data-row><td>'+icon('folder')+esc(f(id).name)+'</td><td>Dossier de fichiers</td><td>'+(f(id).parent==='disk'?'Racine':f(id).inherit?'Activé':'Désactivé')+'</td></tr>').join('')
 $('empty').textContent=ids.length?'':'Ce dossier est vide.'
 $('count').textContent=ids.length+' élément'+(ids.length>1?'s':'');$('msg').textContent=message||blocked
 function mark(){highlighted(list,ids,chosen());$('target').textContent=chosen()?'Sélection : '+f(chosen()).name:'Aucune sélection';$('open').disabled=$('rename').disabled=$('delete').disabled=$('props').disabled=!chosen()}
 bindList(list,ids,chosen,x=>{saved.set(here,x);mark();$('msg').textContent=''},go,e=>menu(e,chosen()));mark()
}
function reachable(id){
 const seen=new Set()
 while(id&&f(id)&&!seen.has(id)){if(id==='disk')return true;seen.add(id);id=f(id).parent}
 return false
}
function menu(e,id){
 e.preventDefault();const m=$('menu');m.replaceChildren()
 for(const [text,fn] of [['Ouvrir',()=>go(id)],['Nouveau dossier',()=>create(id)],...(id==='disk'?[]:[['Propriétés',()=>properties(id)]])]){
 const btn=document.createElement('button');btn.textContent=text;btn.onclick=()=>{m.hidden=true;fn()};m.append(btn)}
 m.hidden=false;m.style.top=Math.min(e.clientY,innerHeight-m.offsetHeight)+'px';m.style.left=Math.min(e.clientX,innerWidth-m.offsetWidth)+'px';m.firstChild.focus()
}
$('files').oncontextmenu=e=>{if(!e.target.closest('tr[data-row]'))menu(e,here)}
frame.addEventListener('pointerdown',e=>{if(!e.target.closest('#menu'))$('menu').hidden=true})
$('back').onclick=()=>go(historyIds[--at],false);$('next').onclick=()=>go(historyIds[++at],false);$('up').onclick=()=>go(f(here).parent)
$('new').onclick=()=>create(here);$('open').onclick=()=>go(chosen());$('props').onclick=()=>properties(chosen())
$('refresh').onclick=()=>sync(true)
$('rename').onclick=()=>manage(false);$('delete').onclick=()=>manage(true)
frame.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!$('menu').hidden){e.preventDefault();$('menu').hidden=true}
 if(e.key==='F5'){e.preventDefault();$('menu').hidden=true;$('refresh').onclick()}
 if(frame.querySelector('dialog[open]'))return
 if(e.altKey&&e.key==='Enter'&&chosen()){e.preventDefault();properties(chosen())}
 if(e.ctrlKey&&e.shiftKey&&e.key.toLowerCase()==='n'){e.preventDefault();create(here)}
},true)
$('list').addEventListener('keydown',e=>{if(e.altKey)e.stopImmediatePropagation()},true)
function create(parent){
 if(blocked||!reachable(parent))return
 const d=win('Nouveau dossier');d.lastChild.innerHTML='<p class="pathline">'+esc(full(parent))+'</p><label>Nom du dossier<input autofocus value="Nouveau dossier"></label><div class="note error" role="alert"></div>'
 const input=d.querySelector('input'),b=actions(d,()=>{
 const value=input.value.trim()
 if(!value||value.length>159||/[\\/:*?"<>|\x00-\x1f]/.test(value)||value.endsWith('.')||kids(parent).some(x=>f(x).name.toLowerCase()===value.toLowerCase())){d.querySelector('.note').textContent='Choisissez un nom de dossier valide et unique à cet emplacement.';return}

 const r=send('folder.create',{machineId:assetId,parentId:parent==='disk'?null:parent,name:value})
 if(!d.open)return
 if(!r.success){d.querySelector('.note').textContent=error(r.code);return}
 d.close();saved.set(parent,r.data.folder.id);go(parent);$('msg').textContent='Dossier créé.'
 });input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();b[0].click()}};d.showModal();input.select()
}
function rules(id,obj=f(id)){
 let all=obj.acl.map(x=>({...x,source:id})),parent=obj.parent
 if(obj.inherit&&parent&&parent!=='disk')all.push(...rules(parent).filter(x=>x.prop))
 return all
}
function origin(id,r){return r.source!==id?'Héritée':r.converted?'Convertie':'Directe'}
function showRules(box,id,obj,selection,choose,open){
 const all=rules(id,obj).filter(r=>people[r.person]),ids=all.map(x=>x.id)
 box.innerHTML='<table><thead><tr><th>Utilisateur ou groupe</th><th>Niveau</th><th>Origine</th></tr></thead><tbody>'+all.map(r=>'<tr data-row><td>'+icon(people[r.person][2])+esc(who(r.person))+'</td><td>'+levels[r.level]+'</td><td>'+origin(id,r)+'</td></tr>').join('')+'</tbody></table>'+(ids.length?'':'<p>Aucune autorisation.</p>')
 function mark(n){let r=all.find(x=>x.id===n);choose(r);highlighted(box,ids,r?.id)}
 bindList(box,ids,selection,mark,open);mark(selection())
}
function detail(r,id){return r?who(r.person)+' · '+people[r.person][3]+' · '+(r.source===id?origin(id,r):'Héritée de '+full(r.source))+' · '+(r.prop?'Dossier et sous-dossiers':'Ce dossier uniquement'):'Sélectionnez une autorisation.'}
function properties(id){
 if(!reachable(id)||id==='disk')return
 const d=win('Propriétés de '+f(id).name);d.classList.add('wide')
 function page(sec){
  d.lastChild.innerHTML='<div class="tabs"><button>Général</button><button disabled>Partage</button><button>Sécurité</button></div><div class="panel"><div class="dialog-heading">'+icon('folder')+esc(f(id).name)+'</div><p class="pathline">'+esc(full(id))+'</p></div>'
  const p=d.querySelector('.panel'),tabs=d.querySelectorAll('.tabs button');tabs[sec?2:0].className='current';tabs[0].onclick=()=>page(false);tabs[2].onclick=()=>page(true)
  if(sec){
   p.insertAdjacentHTML('beforeend','Noms de groupes ou d’utilisateurs<div class="box"></div><div class="note" role="status"></div><div class="row end"><button data-effective>Droits effectifs</button><button data-edit>Modifier…</button><button data-adv>Avancé</button></div>')
   const refresh=()=>showRules(p.querySelector('.box'),id,f(id),()=>picked.get(id),r=>{if(r)picked.set(id,r.id);else picked.delete(id);p.querySelector('.note').textContent=detail(r,id)},()=>edit(id,false,refresh))
   refresh();p.querySelector('[data-edit]').onclick=()=>edit(id,false,refresh);p.querySelector('[data-adv]').onclick=()=>edit(id,true,refresh)

   p.querySelector('[data-effective]').onclick=()=>effective(id)
  }else p.insertAdjacentHTML('beforeend','<hr><p>Type : dossier de fichiers</p><p>Contient : '+kids(id).length+' sous-dossier(s) direct(s)</p>')
  actions(d,()=>d.close(),()=>{});tabs[sec?2:0].focus()
 }
 page(false);d.showModal();d.querySelector('.current').focus()
}
function selector(id,obj,done,guard){
 const q=win('Sélectionner un utilisateur ou un groupe')
 q.lastChild.innerHTML='<p class="pathline">'+esc(full(id))+'</p><fieldset data-place><legend>Emplacement</legend><label><input type="radio" name="realm" checked>'+esc(machine)+' (ordinateur local)</label><label><input type="radio" name="realm" '+(online?'':'disabled')+'>'+esc(domain||'Indisponible')+' (domaine)</label></fieldset><label>Objets sans autorisation directe<select size="6"></select></label><div class="note"></div>'
 const s=q.querySelector('select'),radios=q.querySelectorAll('input'),b=actions(q,()=>{if(!guard())return;if(s.value&&people[s.value]){let k=s.value;q.close();done(k)}else q.recheck()})
 function list(){let realm=radios[0].checked;s.replaceChildren()
 for(let k in people)if(people[k][4]===realm&&!obj.acl.some(r=>r.person===k&&!r.converted))s.add(new Option(who(k)+' · '+people[k][3],k))
 s.selectedIndex=-1;b[0].disabled=true;q.querySelector('.note').textContent=s.length?'Sélectionnez un objet.':'Aucun autre objet disponible.'}
 q.recheck=()=>{
  const prior=s.value;list()
  if(prior&&people[prior]){s.value=prior;if(s.value)s.onchange()}
  else if(prior)q.querySelector('.note').textContent='Cible disparue. Sélectionnez un autre objet.'
 }
 radios.forEach(r=>r.onchange=list);list();s.onchange=()=>{b[0].disabled=!s.value;q.querySelector('.note').textContent=s.value&&people[s.value]?who(s.value):''}
 s.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();b[0].click()}};s.ondblclick=()=>b[0].click();q.showModal();radios[0].focus()
}
function edit(id,advanced,refresh){
 const d=win((advanced?'Paramètres de sécurité avancés de ':'Autorisations pour ')+f(id).name);d.classList.add('wide')
 let draft=structuredClone(f(id)),sel=picked.get(id),dirty=false,current
 const removals=new Set()
 let mode=null
 function check(){return d.open&&sync()&&reachable(id)}
 function commit(){
  if(!check())return false
  if(!dirty)return true
  const ops=[],live=f(id)
  // Seules les entrées explicitement modifiées ou retirées engendrent une commande.
  for(const a of draft.acl){
   if(a.converted)continue
   const old=live.acl.find(x=>x.id===a.id)
   if(!old||old.level!==a.level||old.prop!==a.prop)
    ops.push(['ntfs.setPermission',{principalId:a.person,level:values[a.level],inheritable:a.prop}])
  }
  for(const a of live.acl)if(removals.has(a.id)&&!draft.acl.some(x=>x.id===a.id))
   ops.push(['ntfs.removePermission',{principalId:a.person,source:a.converted?'converted':'explicit'}])
  if(mode)ops.push(mode==='enable'?['ntfs.enableInheritance',{}]:['ntfs.disableInheritance',{mode}])
  let applied=0
  for(const [type,params] of ops){
   const result=send(type,{folderId:id,...params})
   if(!d.open)return false
   if(!result.success){
    refresh();draw()
    const n=d.querySelector('.note');n.setAttribute('role','alert');n.classList.add('error')
    n.textContent=(applied?applied+' modification(s) déjà appliquée(s). ':'')+error(result.code)
    return false
   }
   applied++
  }
  removals.clear();mode=null;dirty=false;draft=structuredClone(f(id))
  picked.set(id,sel);refresh();draw();render('Autorisations actualisées.')
  d.querySelector('.note').textContent='Modifications appliquées au parc.'
  return true
 }
 function draw(){
  d.lastChild.innerHTML='<div class="panel"><p class="pathline">'+esc(full(id))+'</p><div class="box"></div><div class="row"><button data-add>Ajouter…</button><button data-del>Supprimer</button>'+(advanced?'<button class="push" data-inherit>'+(draft.inherit?'Désactiver':'Activer')+' l’héritage</button>':'')+'</div><div class="warn"></div><fieldset><legend>Niveau d’autorisation dans R2D3</legend><div style="display:flex;gap:14px">'+levels.map((x,i)=>'<label><input type="radio" name="level" value="'+i+'">'+x+'</label>').join('')+'</div><label><input type="checkbox" data-prop>Transmettre aux sous-dossiers</label></fieldset><div class="note" role="status"></div></div>'
  const el=x=>d.querySelector(x),b=actions(d,()=>{if(commit())d.close()},commit);b[2].disabled=!dirty
  const mark=()=>{dirty=true;b[2].disabled=false}
  function select(r){
   current=r;sel=r?.id
   const inherited=r&&r.source!==id
   el('[data-del]').disabled=!r||inherited||!!(r.converted&&mode);el('fieldset').disabled=!r||inherited||r.converted
   el('.warn').textContent=detail(r,id)
   el('.note').textContent=mode?'Validez le changement d’héritage avant une autre opération sur les entrées converties.':inherited?'Cette autorisation se modifie sur le dossier d’origine.':r?.converted?'Entrée convertie. Vous pouvez la retirer ou ajouter une entrée directe.':'« Aucun » ne bloque pas les droits obtenus par ailleurs.'
   d.querySelectorAll('[name=level]').forEach(x=>x.checked=r?.level===Number(x.value));el('[data-prop]').checked=!!r?.prop
  }
  showRules(el('.box'),id,draft,()=>sel,select)
  el('fieldset').onchange=()=>{if(!check())return;let x=draft.acl.find(x=>x.id===sel);if(!x||x.converted)return
   x.level=Number(el('[name=level]:checked').value);x.prop=el('[data-prop]').checked;mark()
   showRules(el('.box'),id,draft,()=>sel,select)}
  el('[data-add]').onclick=()=>check()&&selector(id,draft,k=>{const x=entry(id,k,1);removals.delete(x.id);draft.acl.push(x);sel=x.id;dirty=true;draw();d.querySelector('tr.sel').focus()},check)
  el('[data-del]').onclick=()=>{if(!check()||!current||current.source!==id)return
   const q=win('Retirer une autorisation');q.lastChild.innerHTML='<p>Retirer l’autorisation '+origin(id,current).toLowerCase()+' de <b>'+esc(who(current.person))+'</b> sur '+esc(full(id))+' ?</p><p>Le compte ou le groupe sera conservé.</p>'
   let a=actions(q,()=>{if(!check())return;removals.add(sel);draft.acl=draft.acl.filter(x=>x.id!==sel);sel=undefined;dirty=true;q.close();draw();el('.box').focus()});q.showModal();a[1].focus()}
  if(advanced){
   el('[data-inherit]').disabled=!!mode||!draft.parent||draft.parent==='disk'
   el('[data-inherit]').onclick=()=>{
    if(!check())return; if(!draft.inherit){mode='enable';draft.inherit=true;dirty=true;draw();return}
    const q=win('Bloquer l’héritage');q.lastChild.innerHTML='<p>'+esc(full(id))+'</p><p>Que faire des autorisations héritées ?</p><button class="prompt">Convertir les autorisations héritées en autorisations explicites</button><button class="prompt">Retirer toutes les autorisations héritées de ce dossier</button><button>Annuler</button>'
    const [convert,remove,cancel]=q.lastChild.querySelectorAll('button')
    function disable(keep){if(!check())return;
     const old=rules(id,draft).filter(r=>r.source!==id)
     if(keep)for(let r of old){
      let x=draft.acl.find(x=>x.person===r.person&&x.converted)
      if(!x){x=entry(id,r.person,r.level,r.prop,true);draft.acl.push(x)}else{x.level=Math.max(x.level,r.level);x.prop||=r.prop}
     }
     mode=keep?'preserve':'removeInherited';draft.inherit=false;dirty=true;q.close();draw()
    }
    convert.onclick=()=>disable(true);remove.onclick=()=>disable(false);cancel.onclick=()=>q.close();q.showModal();cancel.focus()
   }
  }
 }
 draw();d.showModal();(d.querySelector('tr.sel')||d.querySelector('.box')).focus()
}

$('help').onclick=()=>{
 const d=win('Autorisations NTFS')
 d.lastChild.innerHTML='<p>Ouvrez les propriétés du dossier puis Sécurité. Modifier permet de préparer des droits directs. Avancé gère les autorisations héritées. Validez le changement d’héritage avant de retirer une entrée convertie.</p><p>Les droits effectifs sont calculés par le moteur sur les modifications appliquées. Aucun ne constitue pas un refus explicite. Appliquer et OK ne confirment pas la sauvegarde serveur.</p>'
 actions(d,()=>d.close());d.showModal()
}
$('launchNtfs').onclick=()=>{frame.showModal();sync(true)}
const theme=()=>frame.classList.toggle('dark',(document.documentElement.dataset.ctpTheme||'').includes('dark'))
const observer=new MutationObserver(theme)
observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-ctp-theme']});theme()
const unsubscribe=assembly.subscribe(()=>sync())
return ()=>{disposed=true;observer.disconnect();unsubscribe();for(const d of opened().reverse())d.close();frame.close()}
}
