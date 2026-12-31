import {scanPreview} from "./canon-view.js";
import {consoleFrame,qualified,outcome} from "./assembly-identity-session-ui-v1.js";
// Point d'entrée du bureau. Aucune copie persistante des contenus ou des autorisations.
export function mountIdentityExplorer(options){
 const {root,assembly,assetId,session,commandId,initial,remote:distance=false}=options
 const document=root.ownerDocument
 const host=document.createElement('div')
 host.style.height='100%'
 root.replaceChildren(host)
 const ui=host.attachShadow({mode:'open'})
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
.net{display:flex;align-items:center;gap:12px;background:var(--hover);padding:11px 12px;border-left:3px solid var(--focus);margin-bottom:13px;overflow-wrap:anywhere}
.net svg{height:25px;width:25px}.smb h3{font-size:14px;font-weight:600;margin:9px 0}
.smb .box{height:154px}.smb .box th:first-child{width:53%}
.smb .box td{overflow-wrap:anywhere;white-space:normal}
.smb .box td:first-child{word-break:normal}
.smb .row label{margin:4px 0}.smb .status{margin-top:9px;min-height:20px;overflow-wrap:anywhere}
.smb .pathline,.smb .net,.smb .status{user-select:text}
.smb input[type=checkbox]{accent-color:var(--focus)}
.smb fieldset{margin:8px 0}.smb .row{flex-wrap:wrap}
.smb fieldset label{display:inline-block;margin-right:14px}
.smb .box td svg{margin-right:5px}
.smb .box tr.sel{background:var(--sel)}
.smb .title{overflow-wrap:anywhere}
.smb .box th{position:sticky;top:0;background:var(--ui)}
.smb .net span{min-width:0}
.smb .row:not(.end){margin-top:9px;gap:7px}.smb .box table{width:100%}.smb fieldset input[type=radio]{width:auto;margin-right:5px}
#ntfs{display:flex!important;width:100%;height:100%;max-width:none;max-height:none;min-height:320px;min-width:0;background:var(--paper);border:1px solid var(--edge);container-type:inline-size}
#ntfs main{min-width:0;margin:0}#ntfs .workspace{grid-template-columns:clamp(150px,30%,244px) minmax(0,1fr)}
#ntfs aside{padding:8px 5px;border-right:1px solid var(--line);overflow:auto}
#ntfs aside b{display:block;color:var(--sub);padding:11px 6px 5px;font-weight:600;font-size:13px}
#ntfs aside button{width:100%;padding:5px 7px;text-align:left;overflow-wrap:anywhere;white-space:normal}
#ntfs .title{background:var(--ui);font-weight:600;padding:7px 10px}
#ntfs .title span{padding:0 6px;font-weight:400;overflow-wrap:anywhere}
#ntfs nav{min-width:0}#ntfs #path{min-width:0;padding:5px 8px;overflow:auto}
#ntfs #tools{padding:7px;gap:3px;background:var(--paper)}
#ntfs #tools button{background:transparent;border-color:transparent;border-radius:3px;padding:5px 7px}
#ntfs #tools button:enabled:hover{border-color:var(--line);background:var(--hover)}
#ntfs #tools .primary{background:var(--sel)}
#ntfs #list td:first-child{width:auto}#ntfs section th:first-child{width:63%}
#ntfs #where{color:var(--sub);padding:9px 10px;overflow-wrap:anywhere;border-bottom:1px solid var(--line);font-size:13px}
#ntfs footer{min-height:32px}#ntfs #msg{max-height:70px;overflow:auto}
#ntfs textarea{display:block;resize:vertical;width:100%;height:220px;background:var(--paper);color:var(--ink);border:1px solid var(--edge);padding:9px;font:14px Consolas,monospace}
#ntfs dialog label{display:block;margin-bottom:12px}#ntfs dialog input,#ntfs dialog select{display:block;width:100%;padding:6px;margin-top:5px}
#ntfs dialog .row{justify-content:flex-end;gap:8px;margin-top:14px}
#ntfs dialog::backdrop{background:#10203040}
#ntfs .empty{color:var(--sub);text-align:center;padding:20px}
#ntfs button:focus-visible,#ntfs tr:focus-visible{outline:2px solid var(--focus);outline-offset:-2px}
@container(max-width:480px){#ntfs .workspace{grid-template-columns:130px minmax(0,1fr)}#ntfs .title{flex-wrap:wrap}#ntfs section th,#ntfs section td{padding:6px 3px}}
#ntfs{position:relative;overflow:hidden}
#ntfs dialog[open]{position:absolute;inset:0;z-index:2;margin:auto;width:min(480px,95%);height:fit-content;max-height:96%;box-shadow:0 12px 32px #0005,0 0 0 1200px #10203029}
#ntfs dialog .title{overflow-wrap:anywhere}
#ntfs #physical{padding:7px 10px;background:var(--hover);color:var(--ink);font-size:13px}
</style><div id="ntfs" open>
 <main><div class="title" id="caption"></div>
 <nav><button id="back" title="Précédent">←</button><button id="next" title="Suivant">→</button><button id="up" title="Dossier parent">↑</button><div id="path"></div><button id="refresh" title="Actualiser (F5)">↻</button></nav>
 <div class="tools" id="tools"><button id="folder" class="primary">＋ Dossier</button><button id="file">＋ Fichier</button><button id="open">Ouvrir</button><button id="rename">Renommer</button><button id="delete">Supprimer</button><button id="props">Propriétés</button><button id="auth">Identité SMB…</button><button id="usb" class="push" aria-describedby="physical">USB…</button></div><div id="physical" hidden>En prise en main distante, le branchement et l’éjection des clés USB nécessitent une intervention sur place.</div>
 <div class="workspace"><aside id="tree"></aside><section><div id="where"></div><table><thead><tr><th>Nom</th><th>Type</th></tr></thead><tbody id="list"></tbody></table><div class="empty" id="empty"></div></section></div>
 <footer><span id="count"></span><span id="msg" role="status"></span></footer></main></div>`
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
 const failure=r=>(errors[r.code]||'Opération refusée.')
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
   info:(remote()?'SMB · '+qualified(assembly,assetId,user):'NTFS')+(write?' · Lecture et écriture':' · Lecture seule')}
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
 function preview(item,open){
  return !distance&&scanPreview(options,j=>item.flat?j.spaceId===loc.volume&&j.name===item.name:
    !!j.delivery?.fileId&&j.delivery.fileId===item.id&&j.name===item.name,open)
 }
 function mark(){
  const item=selected(),editable=item&&!item.flat&&(item.dir?(remote()?smbWrite(item.id):localOK(loc.folder||item.id,'write')):access.write)
  highlighted(list,rows.map(r=>r.key),item?.key)
  $('open').disabled=!item||item.flat&&!preview(item,false)
  $('rename').disabled=$('delete').disabled=!editable
  $('props').disabled=!item?.dir||remote()||!state?.admin
 }
 function paint(explicit=false,message=''){
  if(dead)return
  version=rev();state=read()
  if(!state){auth={};saved.clear();rows=[];access={path:'Session indisponible',why:'Session fermée, compte bloqué ou machine indisponible.'};$('tree').replaceChildren();dismiss();propsDispose?.()}
  else {access=project(explicit);tree()}
  $('caption').innerHTML=icon('folder')+' Explorateur de fichiers'
  if(state)$('caption').append(text('span',state.pc.name+' · '+qualified(assembly,assetId,state.actor)))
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
  if(!item||!item.dir&&preview(item,true)||item.flat)return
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
  user.add(new Option('Identité Windows · '+qualified(assembly,assetId,state.actor),''))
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

function mountNtfs(ui,{root,assembly,assetId,session,commandId,smbClientSessionId}){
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
.net{display:flex;align-items:center;gap:12px;background:var(--hover);padding:11px 12px;border-left:3px solid var(--focus);margin-bottom:13px;overflow-wrap:anywhere}
.net svg{height:25px;width:25px}.smb h3{font-size:14px;font-weight:600;margin:9px 0}
.smb .box{height:154px}.smb .box th:first-child{width:53%}
.smb .box td{overflow-wrap:anywhere;white-space:normal}
.smb .box td:first-child{word-break:normal}
.smb .row label{margin:4px 0}.smb .status{margin-top:9px;min-height:20px;overflow-wrap:anywhere}
.smb .pathline,.smb .net,.smb .status{user-select:text}
.smb input[type=checkbox]{accent-color:var(--focus)}
.smb fieldset{margin:8px 0}.smb .row{flex-wrap:wrap}
.smb fieldset label{display:inline-block;margin-right:14px}
.smb .box td svg{margin-right:5px}
.smb .box tr.sel{background:var(--sel)}
.smb .title{overflow-wrap:anywhere}
.smb .box th{position:sticky;top:0;background:var(--ui)}
.smb .net span{min-width:0}
.smb .row:not(.end){margin-top:9px;gap:7px}.smb .box table{width:100%}.smb fieldset input[type=radio]{width:auto;margin-right:5px}
</style><button id="launchNtfs">Dossiers locaux, NTFS et partages SMB</button><dialog id="ntfs" aria-label="Dossiers locaux, NTFS et partages SMB">
<main><div class="title" id="caption"></div>
<nav><button id="back" title="Précédent">←</button><button id="next" title="Suivant">→</button><button id="up" title="Dossier parent">↑</button><div id="path"></div><button id="refresh">Actualiser</button></nav>
<div class="tools" id="tools"><button id="new">Nouveau dossier</button><button id="open">Ouvrir</button><button id="props">Propriétés</button><button id="rename">Renommer</button><button id="delete">Supprimer</button><button id="client" hidden>Accès réseau</button></div>
<div class="workspace"><aside id="tree"></aside><section id="files"><table><thead><tr><th>Nom</th><th>Type</th><th>Héritage</th><th>Partages SMB</th></tr></thead><tbody id="list"></tbody></table><p id="empty" class="small" style="text-align:center"></p></section></div>
<footer><span id="count"></span><span id="target"></span><span id="msg" role="status"></span><span class="push" id="host"></span></footer></main><div id="menu" hidden></div>

</dialog>`
const $=id=>ui.getElementById(id),frame=$('ntfs')

const detachFrame=consoleFrame(frame,assembly,assetId,session)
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
 const client=!reason&&smbClientSessionId&&items('session').find(x=>x.active&&x.id===smbClientSessionId)
 const clientHost=client&&assembly.query({type:'asset.list'}).assets.find(x=>x.id===client.machineId)
 return {pc,ad,ids,dirs,reason,
  client:clientHost&&clientHost.poweredOn!==false&&(!clientHost.status||clientHost.status==='En service')&&ids[client.accountId]?{id:client.id,name:clientHost.name,account:client.accountId}:null,
  shares:reason?[]:items('share').filter(x=>x.machineId===assetId),login:actor?qualified(assembly,assetId,actor):null,available:!!status?.directoryAvailable,
  revision:ask('state.summary').data?.revision}
}
function adopt(s){
 stamp=JSON.stringify(s);machine=s.pc;domain=s.ad;people=s.ids;online=s.available;blocked=s.reason
 $('host').textContent=machine+' · '+(s.login||'Session fermée')
 shares.clear()
 for(const x of s.shares)shares.set(x.id,{folder:x.folderId,name:x.name,acl:x.acl.map(a=>entry('smb',a.principalId,values.indexOf(a.level),false))})
 client=s.client
 $('client').hidden=!smbClientSessionId
 $('client').disabled=!client
 $('client').textContent=client?'Voir depuis '+client.name:'Session cliente indisponible'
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
  const params={folderId:id,accountId:s.value},type='ntfs.effectivePermission'
  const inspect=()=>ask(type,params)
  const r=assembly.traceOperation?assembly.traceOperation({source:'assembly',action:'identity.query',
   targetId:id,request:{params:{request:{type,params}}}},inspect):inspect()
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
 list.innerHTML=ids.map(id=>'<tr data-row><td>'+icon('folder')+esc(f(id).name)+'</td><td>Dossier de fichiers</td><td>'+(f(id).parent==='disk'?'Racine':f(id).inherit?'Activé':'Désactivé')+'</td><td>'+esc(listShares(id).map(k=>networkName(shares.get(k))).join(', ')||'—')+'</td></tr>').join('')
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
  d.lastChild.innerHTML='<div class="tabs"><button>Général</button><button>Partage</button><button>Sécurité</button></div><div class="panel"><div class="dialog-heading">'+icon('folder')+esc(f(id).name)+'</div><p class="pathline">'+esc(full(id))+'</p></div>'
  const p=d.querySelector('.panel'),tabs=d.querySelectorAll('.tabs button');tabs[sec==='share'?1:sec?2:0].className='current';tabs[0].onclick=()=>page(false);tabs[2].onclick=()=>page(true);tabs[1].onclick=()=>page('share')
  if(sec==='share'){sharingPage(p,id,d)}else if(sec){
   p.insertAdjacentHTML('beforeend','Noms de groupes ou d’utilisateurs<div class="box"></div><div class="note" role="status"></div><div class="row end"><button data-effective>Droits effectifs</button><button data-edit>Modifier…</button><button data-adv>Avancé</button></div>')
   const refresh=()=>showRules(p.querySelector('.box'),id,f(id),()=>picked.get(id),r=>{if(r)picked.set(id,r.id);else picked.delete(id);p.querySelector('.note').textContent=detail(r,id)},()=>edit(id,false,refresh))
   refresh();p.querySelector('[data-edit]').onclick=()=>edit(id,false,refresh);p.querySelector('[data-adv]').onclick=()=>edit(id,true,refresh)

   p.querySelector('[data-effective]').onclick=()=>effective(id)
  }else p.insertAdjacentHTML('beforeend','<hr><p>Type : dossier de fichiers</p><p>Contient : '+kids(id).length+' sous-dossier(s) direct(s)</p>')
  actions(d,()=>d.close(),()=>{});tabs[sec==='share'?1:sec?2:0].focus()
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
  const msg=({share_referenced:'Arrêt refusé. Retirez d’abord le mappage qui utilise ce partage.',
   invalid_share:'Nom de partage invalide ou déjà utilisé.',invalid_permission:'Autorisation de partage invalide.',
   share_not_found:'Ce partage a disparu.'})[r.code]||error(r.code)
  notice(d,(count?count+' commande(s) déjà appliquée(s). ':'')+msg,true)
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
  function choose(k){selected=k;highlighted(box,ids,k);el('[data-read]').disabled=el('[data-write]').disabled=!k;el('[data-info]').replaceChildren();notice(d,k?'Sélection : '+networkName(shares.get(k)):'Aucun partage sélectionné.')}
  function test(write){
   const x=shares.get(selected)
   if(!x||!reachable(x.folder)){draw();notice(d,'Partage indisponible. Sélectionnez une autre ressource.',true);return}
   if(!sync()||!client||!d.open)return
   const args={sessionId:client.id,shareId:selected}
   // Un geste explicite, une preuve. Les rafraîchissements restent silencieux.
   let r,result
   const inspect=()=>{
    r=ask('access.evaluateSmb',{...args,operation:write?'write':'read'})
    result=!write&&r.success?ask('smb.folderBrowse',args):r
    return {success:result.success,code:result.code}
   }
   if(assembly.traceOperation){
    const request={type:'access.evaluateSmb',actorSessionId:client.id,
     params:{shareId:selected,operation:write?'write':'read'}}
    const outcome=assembly.traceOperation({source:'assembly',action:'identity.query',
     request:{params:{request}}},inspect)
    if(!result)r=result=outcome
   }else inspect()
   const why=({share_insufficient_permission:'Droits SMB insuffisants',ntfs_insufficient_permission:'Droits NTFS insuffisants',
    server_unreachable:'Serveur inaccessible',service_unavailable:'Service SMB indisponible',
    actor_session_invalid:'Session fermée',identity_not_recognized:'Identité inconnue'})[result.code]||'Accès impossible'
   notice(d,(write?'Écriture':'Lecture')+(result.success?' autorisée':' refusée')+' sur '+networkName(x)+(result.success?'':' · '+why),!result.success)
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

$('launchNtfs').onclick=()=>{
 frame.showModal();sync(true)
 const id=ui.host.dataset.folder
 if(!blocked&&reachable(id)&&id!=='disk')properties(id)
}
const theme=()=>frame.classList.toggle('dark',(document.documentElement.dataset.ctpTheme||'').includes('dark'))
const observer=new MutationObserver(theme)
observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-ctp-theme']});theme()
const unsubscribe=assembly.subscribe(()=>sync())
return ()=>{disposed=true;detachFrame();observer.disconnect();unsubscribe();for(const d of opened().reverse())d.close();frame.close()}
}
