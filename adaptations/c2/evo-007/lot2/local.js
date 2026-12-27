// Lot 2. La console historique et le lot 1 conservent leur propre cycle de vie.
export function mountAssemblyIdentityAdmin(options){
 const previous=mountLotOne(options);
 const {root,session,role,accountId}=options;
 if(!session||accountId||role&&role!=='identity')return previous;
 const holder=root.ownerDocument.createElement('div');
 root.prepend(holder);
 const detach=mountLocal(holder.attachShadow({mode:'open'}),options);
 return {destroy(){detach();previous.destroy()}};
}
function mountLocal(ui,{root,assembly,session,commandId,assetId,protectedLocalObjects=[]}){
 const document=root.ownerDocument;
 ui.innerHTML=`<style>*{box-sizing:border-box}#local{color-scheme:light;--paper:white;--ui:#f1f1f1;--line:#c7c7c7;--ink:#151515;--btn:#e6e6e6;--edge:#979797;--hover:#e6f4ff;--sel:#cde8ff;--focus:#0078d7;--sub:#415873;margin:0;height:100dvh;background:#cedae4;color:var(--ink);font:14px "Segoe UI",Arial,sans-serif;display:flex;flex-direction:column;user-select:none}
#local.dark{color-scheme:dark;--paper:#202224;--ui:#292b2e;--line:#505458;--ink:#f3f4f6;--btn:#393d41;--edge:#858990;--hover:#29465b;--sel:#165379;--focus:#62bcff;--sub:#bfd9ef;background:#101b25}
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

#local{width:min(1220px,97vw);height:min(800px,95vh);margin:auto;padding:0;max-height:97vh;max-width:99vw}
#local:not([open]){display:none}
#local main{margin:0;border:0}
#launchLocal{font:14px "Segoe UI",sans-serif;background:#0966ac;color:white;border:1px solid #477fa6;border-radius:4px;padding:7px 12px;margin:4px 0}
#launchLocal:hover{background:#054f85}
#launchLocal:active{background:#153853}
#local .scope{flex-wrap:wrap}
#local #msg{max-width:none;flex:1;white-space:normal;overflow-wrap:anywhere}
#local .error:not(:empty){border-left:3px solid #cb7424;padding:5px 8px;overflow-wrap:anywhere}
#local select,#local option{background:var(--paper);color:var(--ink)}
#local .inner{overflow-wrap:anywhere}
#local .title{height:auto;min-height:37px}
#local #list td{white-space:normal;overflow-wrap:anywhere}
#local table{table-layout:fixed}
#local .box td{white-space:normal;overflow-wrap:anywhere}
#local .box td:first-child{width:63%}
</style><button id="launchLocal">Gestion de l’ordinateur</button><dialog id="local" aria-label="Gestion de l’ordinateur"><main><div class="title" id="caption"></div>
<div class="scope"><strong>Ordinateur administré</strong> <span id="host"></span><span class="push muted" id="actor"></span></div>
<nav><button data-menu="file">Fichier</button><button data-menu="action">Action</button><button data-menu="view">Affichage</button><button id="help">Aide</button></nav>
<div class="tools" id="tools"></div>
<div class="workspace"><aside id="tree"></aside><section><h2 id="category"></h2><table><thead id="head"></thead><tbody id="list"></tbody></table></section></div>
<footer><span id="count"></span><span id="target"></span><span id="msg" role="status"></span><span class="push">Portée locale</span></footer>
</main><div id="menu" hidden></div>
</dialog>`;
const $=id=>ui.getElementById(id),frame=$('local');
const folder='<path fill="#edb442" stroke="#ba8627" d="M1 3h8l3 3h11v14H1z"/><path fill="#ffda79" d="M2 9h21v10H2z"/>',person='<path fill="#2479bc" stroke="#15588e" d="M2 21v-4q7-8 14 0v4z"/><circle cx="9" cy="8" r="5" fill="#ffd7a3" stroke="#925925"/><path fill="#74522c" d="M4 8q0-9 10-4v4l-3-3z"/>'
function icon(k){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+({folder,ou:folder+'<path stroke="#885e19" fill="#fff3cd" d="M9 10h10v8H9zM11 13h6m-6 2h5"/>',user:person,group:'<path fill="#519368" d="M11 19V14q6-7 12 0v5z"/><circle cx="17" cy="7" r="4" fill="#eab782" stroke="#654129"/>'+person,pc:'<path fill="#758798" d="M1 2h22v16H1zM10 17h4v4h5v2H5v-2h5z"/><path fill="#72caef" d="M3 4h18v12H3z"/>',domain:'<path fill="#6688a1" stroke="#34526c" d="M9 1h6v8H9zM2 14h6v8H2zm14 0h6v8h-6zM12 9v3H5v2m7-2h7v2"/>',refresh:'<path fill="none" stroke="#48914b" stroke-width="2.5" d="M20 10a8 8 0 1 0 0 5M20 3v7h-7"/>',prop:'<path fill="white" stroke="#666" d="M4 2h16v20H4z"/><path stroke="#2483c3" stroke-width="2" d="M7 7h10M7 11h10M7 15h7"/>',up:folder+'<path fill="#287b38" d="M12 3l7 8h-5v7h-4v-7H5z"/>',back:'<path fill="#3789cd" d="M1 12L11 2v7h12v6H11v7z"/>',next:'<path fill="#3789cd" d="M23 12L13 2v7H1v6h12v7z"/>'}[k]||folder)+'</svg>'}
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const object=id=>data.get(id)
const name=id=>object(id)?.name||'Objet indisponible'
const qualified=id=>object(id)?object(id).realm+'\\'+name(id):'Objet indisponible'
const kindLabel=id=>object(id)?.kind==='user'?'Utilisateur':object(id)?.kind==='domainGroup'?'Groupe global':object(id)?.kind==='domainLocal'?'Groupe de domaine local':'Groupe local'
const iconFor=id=>icon(object(id)?.kind==='user'?'user':'group')
const saved=new Map(),memberChoice=new Map()
let category='users',rows=[],machine='',domain='',actorLabel='',online=false
let data=new Map(),edges=new Map(),signature='',blockedReason='',busy=false,disposed=false
const q=(type,args={})=>assembly.query({type:'identity.query',request:{type,...args}}).data
const items=type=>q(type+'.list')?.items||[]
const origin=id=>object(id)?.local?'local':'domain'
const dialogs=()=>[...frame.querySelectorAll('dialog[open]')]

// Références fournies par le scénario, sans déduction par nom ou par rôle.
function protectedRef(type,id){
 return protectedLocalObjects.some(ref=>ref.machineId===assetId&&ref.type===type&&ref.id===id)
}
// Projection de la cible. Aucune écriture dans les objets renvoyés par le moteur.
function read(){
 const host=assembly.query({type:'asset.list'}).assets.find(x=>x.id===assetId)
 const active=items('session').find(x=>x.active&&x.id===session.id&&x.machineId===assetId&&x.accountId===session.accountId)
 const accounts=items('account'),actor=accounts.find(a=>a.id===active?.accountId)
 const status=q('domain.status',{sourceMachineId:assetId}),realm=status?.domain
 const reason=!host||host.poweredOn===false||host.status&&host.status!=='En service'?'Ordinateur indisponible.':
  !active?'Session fermée ou remplacée.':!actor?.enabled||actor.locked?'Compte désactivé ou verrouillé.':
  !q('identity.administration',{machineId:assetId,accountId:actor.id})?.allowed?'Cette session ne donne pas les droits d’administration locale.':''
 const pc=host?.name||assetId,ad=realm?.shortName||'',available=!!realm&&!!status.directoryAvailable
 const list=[],links=[]
 if(!reason){
  for(const a of accounts){
   const local=a.kind==='local'&&a.ownerId===assetId
   if(!local&&!(realm&&a.kind==='domain'&&a.ownerId===realm.id))continue
   list.push([a.id,{kind:'user',local,protectedObject:local&&protectedRef('account',a.id),realm:local?pc:ad,name:a.login,full:a.displayName,enabled:a.enabled,locked:a.locked,revision:a.credentialRevision}])
  }
  for(const g of items('group')){
   const local=g.kind==='machine-local'&&g.ownerId===assetId
   if(!local&&!(realm&&g.ownerId===realm.id&&['domain-global','domain-local'].includes(g.kind)))continue
   list.push([g.id,{protectedObject:local&&protectedRef('group',g.id),kind:local?'group':g.kind==='domain-global'?'domainGroup':'domainLocal',local,realm:local?pc:ad,name:g.name}])
   if(local)links.push([g.id,(q('group.members',{groupId:g.id})?.members||[]).map(m=>m.memberId)])
  }
 }
 const actorName=actor?'Session · '+(actor.kind==='local'?pc:ad)+String.fromCharCode(92)+actor.login:''
 return {list,links,pc,ad,available,actorName,reason,domainId:realm?.id}
}
function adopt(state){
 signature=JSON.stringify(state)
 data=new Map(state.list);edges=new Map(state.links)
 machine=state.pc;domain=state.ad;online=state.available;actorLabel=state.actorName;blockedReason=state.reason
}
function refresh(force=true){
 if(disposed||busy||!frame.open)return
 const state=read(),different=signature!==JSON.stringify(state)
 if(!force&&!different)return
 const from=$('list').contains(ui.activeElement),open=dialogs()
 if(different){
  for(const d of open.reverse())d.close()
  adopt(state)
  if(blockedReason){saved.clear();memberChoice.clear()}
 }
 const lost=different&&open.length
 render(lost?'Modification concurrente ou cible indisponible. Les modifications provisoires ont été abandonnées.':different?'Liste actualisée.':$('msg').textContent)
 if(lost&&blockedReason)$('msg').textContent=blockedReason+' Modifications provisoires abandonnées.'
 if(from)($('list').querySelector('.sel')||$('list')).focus()
}
function allowed(group,id,current=[]){
 const x=object(id)
 return object(group)?.kind==='group'&&!!x&&!current.includes(id)&&group!==id&&
  (x.local?x.kind==='user':online&&['user','domainGroup','domainLocal'].includes(x.kind))
}
function invalidate(applied){
 for(const d of dialogs().reverse())d.close()
 if(blockedReason){saved.clear();memberChoice.clear()}
 render()
 $('msg').textContent=(blockedReason?blockedReason+' ':'')+'Modification concurrente détectée. '+
  (applied?'La commande a été appliquée. ':'')+'Les changements provisoires ont été abandonnés. Vérifiez la cible.'
 return {success:false,code:'revision_conflict'}
}
function send(type,params){
 const target=params.accountId??params.groupId??params.principalId
 if(object(target)?.protectedObject)return {success:false,code:'protected_object'}
 if(disposed||!frame.open||blockedReason||JSON.stringify(read())!==signature){
  refresh();return {success:false,code:'revision_conflict'}
 }
 // Les notifications synchrones sont différées pendant dispatch. Relire avant
 // d’autoriser le geste suivant, même si la commande vient de réussir.
 const expectedRevision=assembly.getSnapshot().revision
 const groupId=params.groupId
 const expectedMembers=groupId?new Set(edges.get(groupId)||[]):null
 busy=true
 let result
 try{
  result=assembly.dispatch({commandVersion:1,id:commandId(),type:'identity.command',targetId:'identity',
   expectedRevision,params:{request:{type,actorSessionId:session.id,params}}})
 }finally{busy=false}
 if(disposed)return {success:false,code:'session_closed'}
 const applied=result.status==='applied'&&result.result?.success===true
 const next=read(),rev=assembly.getSnapshot().revision
 const conflict=result.code==='revision_conflict'||result.result?.code==='revision_conflict'||
  rev!==expectedRevision+(applied?1:0)||(!applied&&JSON.stringify(next)!==signature)
 adopt(next)
 let mismatch=false
 if(expectedMembers&&type!=='group.delete'){
  if(applied&&type==='group.addMember')expectedMembers.add(params.memberId)
  if(applied&&type==='group.removeMember')expectedMembers.delete(params.memberId)
  const actual=edges.get(groupId)
  mismatch=!actual||actual.length!==expectedMembers.size||actual.some(x=>!expectedMembers.has(x))
 }
 if(conflict||mismatch)return invalidate(applied)
 if(blockedReason){
  for(const d of dialogs().reverse())d.close()
  saved.clear();memberChoice.clear();render()
 }
 return result.status==='applied'?result.result:{success:false,code:result.code}
}
function explain(code,type){
 if(code==='membership_scope_invalid'&&type==='group.removeMember')
  return 'Retrait refusé. Pour retirer ce groupe du domaine, le simulateur exige que cet ordinateur soit membre du domaine.'
 const errors={
  account_referenced:'Retirez les références avant de supprimer ce compte. Vérifiez ses sessions, appartenances, droits, partages, lecteurs et rôles.',
  group_referenced:'Retirez les références avant de supprimer ce groupe. Vérifiez ses membres, droits, partages, lecteurs et rôles.',
  administrator_required:'Vous ne disposez pas des droits nécessaires sur cet ordinateur.',
  membership_scope_invalid:'Membre incompatible. Pour ajouter un groupe du domaine, cet ordinateur doit être membre du domaine.',
  membership_exists:'Ce membre appartient déjà au groupe.',
  administrator_already_granted:'Ce rôle est déjà attribué à cette identité.',
  administrator_not_found:'Cette identité ne possède pas ce rôle directement.',
  revision_conflict:'Les données ont changé. Vérifiez la cible avant de recommencer.',
  forbidden:'Cette opération est interdite dans la séance.'
 }
 return errors[code]||(/duplicate/.test(code)?'Nom déjà utilisé ou invalide.':'Opération refusée. Vérifiez les droits, la session et la cible.')
}
function invalid(n,kind,self){
 if(!n.trim()||n.length>159||/[\\/\u0000-\u001f]/.test(n))return 'Saisissez un nom de 1 à 159 caractères, sans barre oblique, barre inverse ni caractère de contrôle.'
 if([...data].some(([id,x])=>id!==self&&x.kind===kind&&x.local&&x.name.toLowerCase()===n.toLowerCase()))return 'Ce nom existe déjà pour ce type d’objet sur '+machine+'.'
 return ''
}
function state(o){return (o.enabled?'Actif':'Désactivé')+(o.locked?' · Verrouillé':'')}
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
function change(c){category=c;render()}
$('caption').innerHTML=icon('pc')+' Gestion de l’ordinateur <span class="push small">Console locale</span>'
$('tree').innerHTML='<details open><summary><span>'+icon('pc')+'Gestion de l’ordinateur (local)</span></summary><details open><summary>'+icon('folder')+'<span>Outils système</span></summary><div style="padding-left:22px"><span class="muted">'+icon('folder')+'Dossiers partagés</span></div><details open><summary>'+icon('folder')+'<span>Utilisateurs et groupes locaux</span></summary><button id="users">'+icon('folder')+'Utilisateurs</button><button id="groups">'+icon('folder')+'Groupes</button></details></details><div style="padding:8px 0 8px 38px" class="muted">'+icon('folder')+'Stockage</div><div style="padding:4px 0 8px 38px" class="muted">'+icon('folder')+'Services et applications</div></details>'
for(let c of ['users','groups']){$(c).onclick=()=>change(c);$(c).oncontextmenu=e=>{e.preventDefault();change(c);popup(e,'folder')}}
$('tools').innerHTML='<button id="new"></button><i></i><button id="props">'+icon('prop')+' Propriétés</button><button id="refresh">'+icon('refresh')+' Actualiser</button>'
$('new').onclick=()=>create();$('props').onclick=()=>{if(saved.has(category))openProps(saved.get(category))};$('refresh').onclick=refresh
function render(msg=''){
 const kind=category==='users'?'user':'group'
 $('menu').hidden=true
 $('new').disabled=!!blockedReason
 $('actor').textContent=actorLabel
 $('host').textContent=machine
 rows=[...data.keys()].filter(id=>object(id).local&&object(id).kind===kind).sort((a,b)=>name(a).localeCompare(name(b),'fr'))
 if(!rows.includes(saved.get(category)))saved.delete(category)
 $('category').textContent=category==='users'?'Utilisateurs locaux':'Groupes locaux'
 $('head').innerHTML='<tr><th style="width:29%">Nom</th>'+(category==='users'?'<th style="width:27%">Nom complet</th>':'')+(kind==='user'?'<th>État</th>':'<th>Membres directs</th>')+'</tr>'
 $('list').innerHTML=rows.map(id=>'<tr data-row><td>'+iconFor(id)+esc(name(id))+'</td>'+(category==='users'?'<td>'+esc(object(id).full)+'</td>':'')+'<td>'+(kind==='user'?state(object(id)):edges.get(id).length)+'</td></tr>').join('')
 for(let c of ['users','groups'])$(c).classList.toggle('sel',c===category)
 $('new').innerHTML=icon(kind)+' '+(kind==='user'?'Nouvel utilisateur…':'Nouveau groupe…')
 $('count').textContent=rows.length+' objet(s)';$('msg').textContent=blockedReason||msg
 function choose(id){saved.set(category,id);mark()}
 bindList($('list'),rows,()=>saved.get(category),choose,openProps,e=>popup(e,'object'))
 mark()
}
function mark(){let id=saved.get(category);highlighted($('list'),rows,id);$('target').textContent=id?'Sélection : '+qualified(id):'Aucune sélection';$('target').title=$('target').textContent;$('props').disabled=!id}
function popup(a,k){
 const m=$('menu'),r=a.getBoundingClientRect?.(),id=saved.get(category),n=category==='users'?'Nouvel utilisateur…':'Nouveau groupe…'
 const opts={file:[['Fermer',()=>frame.close()]],action:[[n,create],['Propriétés',id?()=>openProps(id):null],['Supprimer',id&&!object(id)?.protectedObject?()=>deleteObject(id):null],['Actualiser',refresh]],view:[['Actualiser',refresh]],folder:[[n,create],['Actualiser',refresh]],object:[['Propriétés',id?()=>openProps(id):null],['Supprimer',id&&!object(id)?.protectedObject?()=>deleteObject(id):null]]}[k]
 if(blockedReason&&k!=='file'&&k!=='view')return
 if((k==='action'||k==='object')&&id&&!object(id)?.protectedObject)for(const [text,op] of [['Accorder le rôle administrateur local','grant'],['Retirer le rôle administrateur local','revoke']])opts.push([text,()=>roleChange(id,text,op)])
 m.replaceChildren()
 for(let [label,fn] of opts){let b=document.createElement('button');b.textContent=label;b.disabled=!fn;b.onclick=()=>{m.hidden=true;fn()};m.append(b)}
 m.hidden=false;m.style.left=Math.min(r?r.left:a.clientX,innerWidth-m.offsetWidth)+'px';m.style.top=Math.min(r?r.bottom:a.clientY,innerHeight-m.offsetHeight)+'px';m.querySelector(':enabled')?.focus()
}
ui.querySelectorAll('[data-menu]').forEach(b=>b.onclick=()=>popup(b,b.dataset.menu))

frame.addEventListener('pointerdown',e=>{if(!e.target.closest('#menu'))$('menu').hidden=true})
frame.addEventListener('keydown',e=>{
 const m=$('menu');
 if(e.key==='Escape'&&!m.hidden){m.hidden=true;e.preventDefault()}
 if(e.key==='F5'){e.preventDefault();e.stopPropagation();refresh()}
 if(!m.hidden&&['ArrowUp','ArrowDown'].includes(e.key)){
  e.preventDefault();const a=[...m.querySelectorAll(':enabled')];
  a[(a.indexOf(ui.activeElement)+(e.key==='ArrowDown'?1:-1)+a.length)%a.length]?.focus()
 }
})
function win(t){
 const d=document.createElement('dialog');d.setAttribute('aria-label',t)
 d.innerHTML='<div class="title">'+esc(t)+'<button class="push" aria-label="Fermer">×</button></div><div class="inner"></div>'
 d.querySelector('button').onclick=()=>d.close()
 frame.append(d);d.addEventListener('close',()=>d.remove());return d
}
function actions(d,ok,apply){
 const f=document.createElement('div');f.className='row end';f.innerHTML='<button class="yes">OK</button><button>Annuler</button>'+(apply?'<button disabled>Appliquer</button>':'')
 d.lastChild.append(f);f.children[0].onclick=ok;f.children[1].onclick=()=>d.close();if(apply)f.children[2].onclick=apply;return f.children
}
function field(label,key,value='',readonly=false){return '<label class="field">'+label+'<input data-field="'+key+'" value="'+esc(value)+'" '+(readonly?'readonly':'')+'></label>'}
function picker(group,getCurrent,onPick){
 const q=win('Sélectionner des utilisateurs ou des groupes')
 q.lastChild.innerHTML='<fieldset data-place><legend>Emplacement</legend><label><input type="radio" name="origine" value="local" checked>'+esc(machine)+' (ordinateur local)</label><label><input type="radio" name="origine" value="domain" '+(online?'':'disabled')+'>'+esc(domain||'Aucun domaine')+' (domaine)</label></fieldset><p class="small">Ajouter à <b>'+esc(qualified(group))+'</b>. '+(online?'Les groupes du domaine exigent une machine membre.':'Annuaire indisponible. Seuls les comptes locaux sont proposés.')+'</p><label class="field">Objets disponibles<select data-objects size="6"></select></label><div class="note" role="status"></div>'
 const p=q.querySelector('[data-place]'),s=q.querySelector('[data-objects]'),note=q.querySelector('.note'),b=actions(q,()=>{if(!allowed(group,s.value,getCurrent())||origin(s.value)!==p.querySelector('input:checked').value)return q.recheck();const id=s.value;q.close();onPick(id)})
 function populate(keep){const x=keep?s.value:'';s.replaceChildren();let ids=[...data.keys()].filter(id=>allowed(group,id,getCurrent())&&origin(id)===p.querySelector('input:checked').value).sort((a,b)=>name(a).localeCompare(name(b),'fr'));for(let id of ids)s.add(new Option(qualified(id)+(object(id).kind==='user'?'':' · '+kindLabel(id)),id));s.value=x;b[0].disabled=!s.value;note.textContent=s.value?'Sélection : '+qualified(s.value):ids.length?(x&&!s.value?'Sélectionnez de nouveau un objet.':'Sélectionnez un objet.'): 'Aucun objet admissible dans cet emplacement.'}
 q.recheck=()=>populate(true);p.onchange=()=>populate(false);s.onchange=()=>{note.textContent=s.value?'Sélection : '+qualified(s.value):'Sélectionnez un objet.';b[0].disabled=!allowed(group,s.value,getCurrent())};s.ondblclick=()=>b[0].click();s.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();b[0].click()}}
 populate(false);q.showModal();p.querySelector('input:checked').focus()
}
function openProps(id){
 const o=object(id);if(!o||!o.local)return
 const d=win('Propriétés de '+name(id)),isGroup=o.kind==='group',locked=!!o.protectedObject
 const tabs=isGroup?['Général']:['Général','Membre de']
 let draftName=o.name,draftFull=o.full,enabled=o.enabled,blocked=o.locked,reset=false,memberDraft=isGroup?[...(edges.get(id)||[])]:[...edges.keys()].filter(g=>edges.get(g).includes(id)),dirty=false,t=0
 // Une absence dans la liste affichée ne vaut jamais confirmation de retrait.
 const confirmedRemovals=new Set()
 const key='members:'+id
 function updateTitle(){d.querySelector('.title').firstChild.textContent='Propriétés de '+name(id);d.setAttribute('aria-label','Propriétés de '+name(id))}
 function warn(text){d.querySelector('[data-alert]').textContent=text}

 let baseline=[...memberDraft],original=memberChoice.get(key)
 function choose(x){if(memberDraft.includes(x)&&object(x))memberChoice.set(key,x);else memberChoice.delete(key);highlighted(d.querySelector('.box'),memberDraft.filter(x=>object(x)),memberChoice.get(key));const del=d.querySelector('[data-remove]');if(del)del.disabled=locked||!isGroup||!memberChoice.has(key);const n=d.querySelector('.selection');if(n)n.textContent=memberChoice.has(key)?'Sélection : '+qualified(memberChoice.get(key)):'Aucune sélection'}
 function paint(){
  d.lastChild.innerHTML='<div class="dialog-heading">'+iconFor(id)+esc(qualified(id))+'</div>'+(tabs.length>1?'<div class="tabs">'+tabs.map((x,i)=>'<button data-tab="'+i+'" class="'+(i===t?'current':'')+'">'+x+'</button>').join('')+'</div>':'')+'<div class="panel"></div>'
  const p=d.querySelector('.panel')
  if(t===0){
   p.innerHTML=field(isGroup?'Nom du groupe':'Nom d’utilisateur','name',draftName,locked)+(!isGroup?field('Nom complet','full',draftFull,locked):'')
   if(!isGroup&&!locked){
    p.insertAdjacentHTML('beforeend','<div data-state><label><input type="checkbox" data-disabled>Compte désactivé</label><label><input type="checkbox" data-locked>Compte verrouillé</label><button data-reset>Réinitialiser le code fictif…</button></div><div class="small" data-resetnote></div>')
    let off=p.querySelector('[data-disabled]'),lock=p.querySelector('[data-locked]'),btn=p.querySelector('[data-reset]')
    off.checked=!enabled;lock.checked=blocked
    off.onchange=()=>{enabled=!off.checked;changed()};lock.onchange=()=>{blocked=lock.checked;changed()}
    const pending=()=>{btn.disabled=reset;p.querySelector('[data-resetnote]').textContent=reset?'Réinitialisation en attente. Validez avec Appliquer ou OK.':''}
    pending()
    btn.onclick=()=>{let q=win('Réinitialisation du code fictif');q.lastChild.innerHTML='<p>Préparer la réinitialisation du code fictif de <b>'+esc(qualified(id))+'</b> ?</p>';let a=actions(q,()=>{reset=true;pending();changed();q.close()});q.showModal();a[1].focus()}
   }
  }
  d.lastChild.insertAdjacentHTML('beforeend','<div role="alert" class="note error" data-alert></div>')
  if(isGroup||t===1){
   const ids=memberDraft.filter(x=>object(x))
   p.insertAdjacentHTML('beforeend','<label class="field">'+(isGroup?'Membres':'Membre de')+'</label><div class="box"><table><thead><tr><th>Nom</th><th>Type</th></tr></thead><tbody>'+ids.map(x=>'<tr data-row><td>'+iconFor(x)+esc(qualified(x))+'</td><td>'+kindLabel(x)+'</td></tr>').join('')+'</tbody></table></div>'+(isGroup?'<div class="actionbar"><button data-add>Ajouter…</button><button data-remove>Supprimer</button></div>':'')+'<div class="selection note" role="status"></div>')
   if(isGroup){
    const add=d.querySelector('[data-add]');add.disabled=locked;add.onclick=()=>picker(id,()=>memberDraft,x=>{confirmedRemovals.delete(x);memberDraft.push(x);dirty=true;memberChoice.set(key,x);paint();d.querySelector('.box .sel')?.focus()})
    d.querySelector('[data-remove]').onclick=()=>{const x=memberChoice.get(key);if(!memberDraft.includes(x)||!object(x))return refresh();const q=win('Retirer un membre');q.lastChild.innerHTML='<p>Retirer <b>'+esc(qualified(x))+'</b> du groupe <b>'+esc(qualified(id))+'</b> ?</p><p>Le compte ou le groupe restera disponible.</p>';let b=actions(q,()=>{if(!object(id)||!object(x)||!memberDraft.includes(x))return q.recheck();if(baseline.includes(x))confirmedRemovals.add(x);memberDraft=memberDraft.filter(y=>y!==x);dirty=true;memberChoice.delete(key);q.close();paint();d.querySelector('.box').focus()});q.recheck=()=>{b[0].disabled=!object(x)||!object(id)||!memberDraft.includes(x)};q.showModal();b[1].focus()}
   }
   bindList(d.querySelector('.box'),ids,()=>memberChoice.get(key),choose,x=>{if(object(x)?.local)details(x)})
   choose(memberChoice.get(key))
  }
  if(locked)p.insertAdjacentHTML('beforeend','<p class="small">Objet protégé du scénario. Consultation uniquement.</p>')
  else if(!isGroup&&t===1)p.insertAdjacentHTML('beforeend','<p class="small">Pour modifier une appartenance, ouvrez le groupe local concerné.</p>')
  const b=actions(d,()=>{if(commit())d.close()},commit)
  b[2].disabled=!dirty||locked
  function changed(){dirty=true;b[2].disabled=false;warn('')}
  for(let f of d.querySelectorAll('[data-field]'))if(!f.readOnly)f.oninput=()=>{if(f.dataset.field==='full')draftFull=f.value;else draftName=f.value;changed()}
  for(let bt of d.querySelectorAll('[data-tab]'))bt.onclick=()=>{t=Number(bt.dataset.tab);paint();d.querySelector('.current').focus()}
  // Calculer le reliquat depuis la dernière projection confirmée, jamais depuis les clics.
  function commit(){
   if(locked||!dirty)return true
   const current=object(id),err=invalid(draftName,o.kind,id)
   if(!current||err){warn(err||'Cible indisponible.');return false}
   const ops=[]
   if(isGroup){
    const members=edges.get(id)
    if(current.name!==draftName)ops.push(['group.rename',{groupId:id,name:draftName}])
    const membership=(action,x)=>ops.push(['group.'+action,{groupId:id,memberId:x,memberType:object(x)?.kind==='user'?'account':'group'}])
    if(members.length!==baseline.length||baseline.some(x=>!members.includes(x))){
     invalidate(false);return false
    }
    for(const x of confirmedRemovals)if(baseline.includes(x)&&!memberDraft.includes(x))membership('removeMember',x)
    for(const x of memberDraft)if(!members.includes(x)){
     if(!allowed(id,x,members)){warn('Membre indisponible. Vérifiez la sélection.');return false}
     membership('addMember',x)
    }
   }else{
    const full=draftFull.trim()||draftName
    if(current.name!==draftName||current.full!==full)ops.push(['account.rename',{accountId:id,login:draftName,displayName:full}])
    if(reset)ops.push(['account.resetCredential',{accountId:id}])
    if(current.enabled!==enabled)ops.push(['account.setEnabled',{accountId:id,enabled}])
    if(current.locked!==blocked)ops.push(['account.setLocked',{accountId:id,locked:blocked}])
   }
   let applied=0
   for(const [type,params] of ops){
    const result=send(type,params)
    if(!d.open||disposed)return false
    if(!result.success){
     updateTitle();render();paint()
     warn((applied?applied+' modification(s) déjà appliquée(s). ':'')+explain(result.code,type))
     return false
    }
    if(type==='account.resetCredential')reset=false
    if(isGroup){
     baseline=[...edges.get(id)]
     if(type==='group.removeMember')confirmedRemovals.delete(params.memberId)
    }
    applied++
   }
   if(isGroup){memberDraft=[...baseline];confirmedRemovals.clear()}
   draftFull=object(id).full;original=memberChoice.get(key);dirty=false
   updateTitle();render('Modifications appliquées à '+qualified(id));paint()
   d.querySelector('.yes').focus();return true
  }
 }
 d.addEventListener('close',()=>{if(dirty){if(original&&object(original)&&baseline.includes(original))memberChoice.set(key,original);else memberChoice.delete(key)}})
 paint();d.showModal();return d
}
function create(){
 const isUser=category==='users',cat=category,d=win(isUser?'Nouvel utilisateur':'Nouveau groupe')
 d.lastChild.innerHTML='<div class="dialog-heading">'+icon(isUser?'user':'group')+' Créer sur '+esc(machine)+'</div><div class="panel">'+field(isUser?'Nom d’utilisateur':'Nom du groupe','name')+(isUser?field('Nom complet','full'):'')+(isUser?'<p class="small">La réinitialisation du code fictif est disponible dans les propriétés du compte.</p>':'<p class="small">Ouvrez ensuite les propriétés du groupe pour ajouter ses membres.</p>')+'<div class="note error" role="alert"></div></div>'
 const get=k=>d.querySelector('[data-field="'+k+'"]')?.value||'',b=actions(d,()=>{
  const n=get('name'),err=invalid(n,isUser?'user':'group')
  if(err){d.querySelector('.error').textContent=err;return}
  const result=send(isUser?'account.create':'group.create',isUser?
   {kind:'local',ownerId:assetId,login:n,displayName:get('full').trim()||n}:
   {kind:'machine-local',ownerId:assetId,name:n})
  if(!result.success){d.querySelector('.error').textContent=explain(result.code);return}
  saved.set(cat,(result.data.account||result.data.group).id);d.close();category=cat;render('Objet créé sur '+machine+'.')
 });b[0].textContent='Créer';for(const f of d.querySelectorAll('input'))f.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();b[0].click()}};d.showModal();d.querySelector('input').focus()
}
function details(id){
 const d=win('Propriétés de '+name(id))
 d.lastChild.innerHTML='<p>'+esc(qualified(id))+'</p><p>'+esc(object(id).full||kindLabel(id))+'</p><p>Ouvrez directement cet objet dans la console pour le modifier.</p>'
 actions(d,()=>d.close());d.showModal()
}
function confirmLocal(id,verb,type,params){
 if(!object(id)?.local||object(id).protectedObject)return
 const d=win(verb)
 d.lastChild.innerHTML='<p>'+esc(verb)+' · <b>'+esc(qualified(id))+'</b> ?</p><p>'+kindLabel(id)+'</p><div role="alert" class="note error"></div>'
 const buttons=actions(d,()=>{
  const result=send(type,params)
  if(!result.success){d.querySelector('.error').textContent=explain(result.code);return}
  d.close();render('Commande appliquée.')
 })
 d.showModal();buttons[1].focus()
}
function deleteObject(id){
 const type=object(id).kind==='user'?'account':'group'
 confirmLocal(id,'Supprimer cet objet local',type+'.delete',{[type+'Id']:id})
}
function roleChange(id,text,op){
 confirmLocal(id,text,'administrator.'+op,{principalId:id,scope:'machine',machineId:assetId})
}
$('help').onclick=()=>{
 const d=win('Gestion de l’ordinateur')
 d.lastChild.innerHTML='<p>Créez un utilisateur ou un groupe sur cet ordinateur. Dans les propriétés du groupe, cliquez sur Ajouter et choisissez la machine ou le domaine.</p><p>Tab quitte une liste. Les flèches changent la sélection. F5 actualise. Échap abandonne la saisie en cours.</p><p>Appliquer modifie le parc. La sauvegarde serveur reste distincte.</p>'
 actions(d,()=>d.close());d.showModal()
}
$('caption').insertAdjacentHTML('beforeend','<button aria-label="Fermer la console">×</button>')
$('caption').lastChild.onclick=()=>frame.close()
$('launchLocal').onclick=()=>{frame.showModal();refresh()}
const theme=()=>frame.classList.toggle('dark',(document.documentElement.dataset.ctpTheme||'').includes('dark'))
const observer=new MutationObserver(theme)
observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-ctp-theme']});theme()
const unsubscribe=assembly.subscribe(()=>refresh(false))
return ()=>{disposed=true;observer.disconnect();unsubscribe();for(const d of dialogs().reverse())d.close();frame.close()}
}
