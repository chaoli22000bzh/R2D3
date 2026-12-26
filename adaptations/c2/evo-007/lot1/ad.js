// EVO-007, lot 1. Vue seule, ajoutée au module d’administration au moment de la construction.
export function mountAssemblyIdentityAdmin(options){
 const classic=mountOriginalAdmin(options);
 const {root,session,role,accountId}=options;
 if(!session||role==="smb"||accountId)return classic;
 const holder=root.ownerDocument.createElement("div");
 root.prepend(holder);
 const destroy=mountDomainConsole(holder.attachShadow({mode:"open"}),options);
 return {destroy(){destroy();classic.destroy()}};
}
function mountDomainConsole(ui,{root,assembly,assetId,session,commandId}){
 const doc=root.ownerDocument;
 ui.innerHTML=`<style>*{box-sizing:border-box}#console{--paper:white;--ui:#f1f1f1;--line:#c7c7c7;--ink:#151515;--btn:#e6e6e6;--edge:#979797;--hover:#e6f4ff;--sel:#cde8ff;--focus:#0078d7;--sub:#415873;margin:0;height:100%;background:#cedae4;color:var(--ink);font:14px "Segoe UI",Arial,sans-serif;display:flex;flex-direction:column;user-select:none}
#console.dark{color-scheme:dark;--paper:#202224;--ui:#292b2e;--line:#505458;--ink:#f3f4f6;--btn:#393d41;--edge:#858990;--hover:#29465b;--sel:#165379;--focus:#62bcff;--sub:#bfd9ef;background:#101b25}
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
#console{margin:auto;width:min(1220px,97vw);height:min(800px,95vh);padding:0;max-height:97vh;max-width:99vw}
#console:not([open]){display:none}
#launch{background:#0966ac;color:white;border:1px solid #447da5;border-radius:4px;padding:7px 12px;font:14px "Segoe UI",sans-serif}
#launch:hover{background:#07518a}
#launch:active{background:#12406a}
#console main{margin:0}
#console .workspace{grid-template-columns:min(30%,295px) minmax(0,1fr)}
#tree button{margin:0;max-width:100%;overflow:hidden;text-overflow:ellipsis}
#console .tools{flex-wrap:wrap}
#console td{max-width:320px;overflow:hidden;text-overflow:ellipsis}
#console #msg{max-width:none;white-space:normal;flex:1}
#console .error{border-left:4px solid #e58b25;padding:7px;background:var(--paper);overflow-wrap:anywhere}
#console .title button{margin-left:auto}
#console dialog{width:min(580px,94vw);overflow:auto}
#console .panel{min-height:180px}
#console .inner{overflow-wrap:anywhere}
#console .box{height:184px}
#console .box table{white-space:normal}
#console .row{flex-wrap:wrap}
#console select,#console option{color:var(--ink);background:var(--paper)}
#console .tools button:disabled{opacity:.42}
#console .tools button:hover:enabled{background:var(--hover)}
#console .tools svg{margin-right:4px}
#console #menu button:disabled{opacity:.45}
#console #menu{max-height:85vh;overflow:auto}
</style>
<button id="launch">Utilisateurs et ordinateurs Active Directory</button>
<dialog id="console" aria-label="Utilisateurs et ordinateurs Active Directory"><main>
<div class="title" id="caption"></div>
<nav><button id="file">Fichier</button><button id="action">Action</button><button id="view">Affichage</button><button id="help">?</button></nav>
<div class="tools" id="tools"></div>
<div class="workspace"><aside id="tree"></aside><section><table><thead><tr><th>Nom</th><th>Type</th><th>Informations</th></tr></thead><tbody id="list"></tbody></table></section></div>
<footer><span id="count"></span><span id="msg" role="status"></span><span id="domain"></span></footer></main>
<div id="menu" hidden></div></dialog>`;
const folder='<path fill="#edb442" stroke="#ba8627" d="M1 3h8l3 3h11v14H1z"/><path fill="#ffda79" d="M2 9h21v10H2z"/>',person='<path fill="#2479bc" stroke="#15588e" d="M2 21v-4q7-8 14 0v4z"/><circle cx="9" cy="8" r="5" fill="#ffd7a3" stroke="#925925"/><path fill="#74522c" d="M4 8q0-9 10-4v4l-3-3z"/>'
function icon(k){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+({folder,ou:folder+'<path stroke="#885e19" fill="#fff3cd" d="M9 10h10v8H9zM11 13h6m-6 2h5"/>',user:person,group:'<path fill="#519368" d="M11 19V14q6-7 12 0v5z"/><circle cx="17" cy="7" r="4" fill="#eab782" stroke="#654129"/>'+person,pc:'<path fill="#758798" d="M1 2h22v16H1zM10 17h4v4h5v2H5v-2h5z"/><path fill="#72caef" d="M3 4h18v12H3z"/>',domain:'<path fill="#6688a1" stroke="#34526c" d="M9 1h6v8H9zM2 14h6v8H2zm14 0h6v8h-6zM12 9v3H5v2m7-2h7v2"/>',refresh:'<path fill="none" stroke="#48914b" stroke-width="2.5" d="M20 10a8 8 0 1 0 0 5M20 3v7h-7"/>',prop:'<path fill="white" stroke="#666" d="M4 2h16v20H4z"/><path stroke="#2483c3" stroke-width="2" d="M7 7h10M7 11h10M7 15h7"/>',up:folder+'<path fill="#287b38" d="M12 3l7 8h-5v7h-4v-7H5z"/>',back:'<path fill="#3789cd" d="M1 12L11 2v7h12v6H11v7z"/>',next:'<path fill="#3789cd" d="M23 12L13 2v7H1v6h12v7z"/>'}[k]||folder)+'</svg>'}
function highlight(lines,ids,selected){
 const index=ids.indexOf(selected)
 lines.forEach((r,i)=>{r.tabIndex=i===index?0:-1;r.classList.toggle('sel',i===index);r.setAttribute('aria-selected',i===index)})
}
function listKeys(box,lines,ids,get,choose,open){
 box.onkeydown=e=>{
  const i=ids.indexOf(get())
  if(e.key==='Enter'&&i>=0){e.preventDefault();open(ids[i]);return}
  if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key)||!ids.length)return
  e.preventDefault()
  const j=e.key==='Home'?0:e.key==='End'?ids.length-1:i<0?(e.key==='ArrowDown'?0:ids.length-1):Math.max(0,Math.min(ids.length-1,i+(e.key==='ArrowDown'?1:-1)))
  choose(ids[j]);lines[j].focus()
 }
}
 const $=id=>ui.getElementById(id), frame=$('console'), menu=$('menu');
 const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const node=(tag,text)=>{const n=doc.createElement(tag);if(text!=null)n.textContent=text;return n};
 function button(name,fn,parent,disabled=false){
  const n=node('button',name);n.type='button';n.onclick=fn;n.disabled=disabled;parent.append(n);return n;
 }
 const q=(type,args={})=>assembly.query({type:'identity.query',request:{type,...args}}).data;
 const items=type=>q(type+'.list')?.items||[];
 const saved=new Map(), selections=new Map(), past=[], future=[];
 let dir=null, data, stamp='', busy=false, destroyed=false;
 const selected=()=>data.objects.get(saved.get(dir));
 const label=o=>o.login||o.name;
 const types={account:'Utilisateur',ou:'Unité d’organisation',global:'Groupe de sécurité · Global',local:'Groupe de sécurité · Domaine local'};
 function project(){
  const status=q('domain.status',{sourceMachineId:assetId}), domain=status?.domain;
  const active=items('session').find(s=>s.id===session.id&&s.machineId===assetId&&s.active);
  const accounts=items('account'), actor=accounts.find(a=>a.id===active?.accountId);
  const blocked=!active||active.accountId!==session.accountId?'Session fermée ou remplacée.':!actor?.enabled||actor.locked?'Compte désactivé ou verrouillé.':!domain?'Aucun domaine configuré.':!status.directoryAvailable?'Contrôleur de domaine indisponible.':
   !q('identity.administration',{machineId:assetId,accountId:actor.id,reference:{engine:'identity-access',id:actor.id,context:actor.ownerId}})?.allowed||actor.kind!=='domain'?'Cette session ne permet pas d’administrer le domaine.':'';
  const objects=new Map(),edges=new Map();
  if(!blocked){
   for(const o of items('ou'))objects.set(o.id,{...o,type:'ou',parent:o.parentId??null});
   for(const a of accounts)if(a.kind==='domain'&&a.ownerId===domain.id)objects.set(a.id,{...a,type:'account',parent:a.ouId??null});
   for(const g of items('group'))if(g.ownerId===domain.id&&['domain-global','domain-local'].includes(g.kind)){
    objects.set(g.id,{...g,type:g.kind.slice(7),parent:g.ouId??null});
    edges.set(g.id,q('group.members',{groupId:g.id})?.members.map(m=>m.memberId)??[]);
   }
  }
  return {domain,actor,objects,edges,blocked};
 }
 const inspect=state=>JSON.stringify([state.blocked,state.domain,[...state.objects],[...state.edges]]);
 const ous=()=>[...data.objects.values()].filter(o=>o.type==='ou');
 function path(id){
  const names=[];while(id&&data.objects.has(id)){const o=data.objects.get(id);names.unshift(label(o));id=o.parent}
  return [data.domain?.dnsName,...names].join('/');
 }
 const say=(text,error=false)=>{const n=$('msg');n.textContent=text;n.classList.toggle('error',error)};
 const dialogs=()=>[...frame.querySelectorAll('dialog[open]')];
 function refresh(force=false){
  if(destroyed||busy||!frame.open)return;
  const next=project(),key=inspect(next);
  if(!force&&key===stamp)return;
  const recovered=data?.blocked&&!next.blocked;
  const changed=stamp&&key!==stamp;
  data=next;stamp=key;
  if(recovered)say('Accès au domaine rétabli.');
  if(changed&&dialogs().length){
   for(const d of dialogs().reverse())d.close();
   say('Annuaire modifié. Les changements provisoires ont été abandonnés. Vérifiez la cible.',true);
  }
  if(dir&&!data.objects.has(dir)){dir=null;saved.clear();say('Unité indisponible. Sélectionnez une nouvelle cible.',true)}
  if(data.blocked){selections.clear();saved.clear();past.length=future.length=0;say(data.blocked,true)}
  else if(changed&&!dialogs().length&&!$('msg').classList.contains('error'))say('Annuaire actualisé.');
  draw();
 }
 // Seuls les gestes explicites suivent le chemin de commande tracé par l’hôte.
 function send(type,params){
  if(destroyed||!frame.open||data.blocked||inspect(project())!==stamp){refresh(true);return {success:false,code:'revision_conflict'}}
  busy=true;
  try{
   const r=assembly.dispatch({commandVersion:1,id:commandId(),type:'identity.command',targetId:'identity',
    params:{request:{type,actorSessionId:session.id,params}},expectedRevision:assembly.getSnapshot().revision});
   return r.status==='applied'?r.result:{success:false,code:r.code};
  }finally{busy=false;data=project();stamp=inspect(data)}
 }
 const errors={
  account_referenced:'Ce compte est utilisé. Vérifiez les sessions, groupes, rôles et permissions.',
  group_referenced:'Ce groupe est utilisé. Vérifiez les membres, les rôles, les permissions et les lecteurs.',
  organizational_unit_not_empty:'Déplacez d’abord les objets et les sous-unités.',
  invalid_parent_ou:'Une unité ne peut pas être déplacée sous elle-même ou sous un descendant.',
  administrator_required:'Vous ne disposez pas des droits nécessaires pour cette opération.',
  administrator_already_granted:'Ce rôle est déjà attribué.',administrator_not_found:'Cette attribution de rôle est introuvable.',
  membership_exists:'Ce membre appartient déjà au groupe.',membership_scope_invalid:'Ce type de membre est incompatible avec le groupe.',
  machine_not_domain_member:'Cet ordinateur ne fait pas partie du domaine.',membership_unchanged:'Cet ordinateur est déjà dans cet état.',
  revision_conflict:'Les données ont changé. Actualisez la console et recommencez.',
  forbidden:'Cette action n’est pas autorisée dans la séance.',domain_controller_unavailable:'Contrôleur de domaine indisponible.'
 };
 const message=code=>errors[code]||(/duplicate/.test(code)?'Nom invalide ou déjà utilisé pour cette catégorie.':'Opération refusée. Vérifiez la cible, la session et vos droits.');
 function status(d,text,error=false){const n=d.querySelector('.note');n.textContent=text;n.classList.toggle('error',error)}
 function win(title,html,ok,apply){
  const d=node('dialog');d.setAttribute('aria-label',title);
  d.innerHTML='<div class="title">'+esc(title)+'</div><div class="inner"><div class="content">'+html+'</div><div class="note" role="status"></div><div class="row end"></div></div>';
  button('×',()=>d.close(),d.firstChild).setAttribute('aria-label','Fermer');
  d.addEventListener('keydown',e=>{
   if(e.key==='Enter'&&e.target.matches('input:not([type=radio]),select')){e.preventDefault();d.querySelector('.yes')?.click()}
  });
  const bar=d.querySelector('.end');
  if(ok)button('OK',()=>ok(d),bar).className='yes';
  button(ok?'Annuler':'Fermer',()=>d.close(),bar);
  if(apply)d.apply=button('Appliquer',()=>apply(d),bar,true);
  frame.append(d);d.onclose=()=>d.remove();d.showModal();
  (d.querySelector('input:not(:disabled),select:not(:disabled)')||bar.children[ok?1:0]).focus();return d;
 }
 function execute(d,type,params){
  const result=send(type,params);
  if(!result.success){
   const denied=type==='domain.joinMachine'&&result.code==='administrator_required';
   status(d,denied?'Pour joindre cet ordinateur, il faut les droits d’administration sur la machine et sur le domaine.':message(result.code),true);return;
  }
  const created=result.data?.account||result.data?.group||result.data?.ou;
  if(created)saved.set(dir,created.id);
  d.close();refresh(true);say(data.blocked||'Commande appliquée.',!!data.blocked);
 }
 function table(box,objects,id,choose,open,context){
  const ids=objects.map(o=>o.id);
  box.innerHTML=objects.map(o=>'<tr><td>'+icon(o.type==='account'?'user':o.type==='ou'?'ou':'group')+esc(o.displayName||label(o))+'</td><td>'+types[o.type]+'</td><td>'+esc(box===$('list')?(o.login?[o.login,!o.enabled?'Désactivé':'',o.locked?'Verrouillé':''].filter(Boolean).join(' · '):''):path(o.parent))+'</td></tr>').join('');
  const rows=[...box.rows];
  function mark(k){id=ids.includes(k)?k:null;highlight(rows,ids,id);box.tabIndex=id?-1:0;choose(id)}
  rows.forEach((tr,i)=>{
   tr.onclick=()=>{mark(ids[i]);tr.focus()};
   tr.ondblclick=()=>open(ids[i]);
   if(context)tr.oncontextmenu=e=>{e.preventDefault();tr.onclick();context(e)};
  });
  listKeys(box,rows,ids,()=>id,mark,open);mark(id);
 }
 function go(id,record=true){
  if(id&&!data.objects.has(id))return;
  if(record&&id!==dir){past.push(dir);future.length=0}
  dir=id;say('');draw();($('list').querySelector('.sel')||$('list')).focus();
 }
 function draw(){
  menu.hidden=true;
  for(const stack of [past,future])for(let i=stack.length-1;i>=0;i--)if(stack[i]&&!data.objects.has(stack[i]))stack.splice(i,1);
  const focus=$('list').contains(ui.activeElement),tree=$('tree'),top=tree.scrollTop;
  tree.replaceChildren();$('domain').textContent=data.domain?.shortName||'';
  if(!data.blocked){
   function branch(id,depth){
    const b=button('',()=>go(id),tree);b.innerHTML=icon(id?'ou':'domain')+esc(id?label(data.objects.get(id)):data.domain.dnsName);
    b.style.paddingLeft=(6+depth*16)+'px';b.classList.toggle('sel',id===dir);
    for(const o of ous().filter(x=>x.parent===id))branch(o.id,depth+1);
   }
   branch(null,0);tree.scrollTop=top;
  }
  const rows=[...data.objects.values()].filter(o=>o.parent===dir).sort((a,b)=>(a.displayName||label(a)).localeCompare(b.displayName||label(b),'fr'));
  $('count').textContent=rows.length+' objet(s)';
  table($('list'),rows,saved.get(dir),id=>{saved.set(dir,id);tools()},open,e=>popup(e,'action'));
  if(focus)($('list').querySelector('.sel')||$('list')).focus();
 }
 function open(id){const o=data.objects.get(id);if(o)o.type==='ou'?go(id):properties(o)}
 function tools(){
  const t=$('tools');t.replaceChildren();
  const add=(i,name,fn,off)=>{const b=button('',fn,t,!!off);b.innerHTML=icon(i)+name;b.title=name};
  add('back','Précédent',()=>{future.push(dir);go(past.pop(),false)},!past.length);
  add('next','Suivant',()=>{past.push(dir);go(future.pop(),false)},!future.length);
  add('up','Parent',()=>go(data.objects.get(dir)?.parent??null),!dir);
  add('prop','Propriétés',()=>properties(selected()),!selected());
  for(const [i,n,k] of [['user','Utilisateur','account'],['group','Groupe','group'],['ou','Unité d’organisation','ou']])add(i,n,()=>edit(k),data.blocked);
  add('refresh','Actualiser',()=>refresh(true));
 }
 function popup(e,mode){
  menu.replaceChildren();const o=selected();
  function add(text,fn,off=false){button(text,()=>{menu.hidden=true;fn()},menu,off)}
  if(mode==='file')add('Fermer',()=>frame.close());
  if(mode==='view')add('Actualiser',()=>refresh(true));
  if(mode==='action'){
   add('Propriétés',()=>properties(o),!o);
   add('Renommer',()=>edit(o.type,o),!o);
   add('Déplacer…',()=>move(o),!o);
   add('Supprimer',()=>confirm(o,'Supprimer',o.type==='account'?'account.delete':o.type==='ou'?'ou.delete':'group.delete'),!o);
   if(o?.login){
    add(o.enabled?'Désactiver':'Activer',()=>confirm(o,o.enabled?'Désactiver':'Activer','account.setEnabled',{enabled:!o.enabled}));
    add(o.locked?'Déverrouiller':'Verrouiller',()=>confirm(o,o.locked?'Déverrouiller':'Verrouiller','account.setLocked',{locked:!o.locked}));
    add('Réinitialiser le code fictif',()=>confirm(o,'Réinitialiser le code de','account.resetCredential'));
   }
   if(o&&o.type!=='ou')for(const [v,k] of [['Accorder','grant'],['Retirer','revoke']])add(v+' le rôle administrateur du domaine',()=>confirm(o,v+' le rôle administrateur du domaine pour','administrator.'+k,{scope:'domain',principalId:o.id}));
   add('Ordinateurs du domaine…',machines,!!data.blocked);
  }
  menu.hidden=false;
  menu.style.left=Math.max(0,Math.min(e.clientX,doc.defaultView.innerWidth-menu.offsetWidth))+'px';
  menu.style.top=Math.max(0,Math.min(e.clientY,doc.defaultView.innerHeight-menu.offsetHeight))+'px';
  menu.querySelector(':enabled')?.focus();
 }
 const kind=o=>o.type==='account'?'account':o.type==='ou'?'ou':'group';
 function confirm(o,verb,type,params={}){
  win(verb,'<p>'+esc(verb+' « '+label(o)+' » ?')+'</p>',d=>execute(d,type,type.startsWith('administrator')?params:{[kind(o)+'Id']:o.id,...params}));
 }
 const destinations=()=>'<option value="">Racine du domaine</option>'+ous().map(o=>'<option value="'+esc(o.id)+'">'+esc(path(o.id))+'</option>').join('');
 function move(o){
  win('Déplacer '+label(o),'<label>Destination<select>'+destinations()+'</select></label>',d=>{
   const ouId=d.querySelector('select').value||null;
   if(o.type==='ou')execute(d,'ou.move',{ouId:o.id,parentId:ouId});
   else execute(d,'ou.assignObject',{ouId,objectId:o.id,kind:kind(o)});
  });
 }
 function machines(){
  const assets=assembly.query({type:'asset.list'}).assets.filter(a=>q('identity.machine',{machineId:a.id})?.machine);
  const d=win('Ordinateurs du domaine','<p>Ordinateurs du parc. La liste ne précise pas leur appartenance actuelle au domaine.</p><label>Ordinateur<select><option value="">Choisir un ordinateur</option>'+assets.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+'</option>').join('')+'</select></label><label>Destination<select>'+destinations()+'</select></label><div class="row"></div>');
  for(const [text,type] of [['Joindre','domain.joinMachine'],['Quitter','domain.leaveMachine'],['Affecter à l’unité','ou.assignObject']]){
   button(text,()=>{
    const [m,u]=d.querySelectorAll('select');if(!m.value)return status(d,'Choisissez un ordinateur.',true);
    if(!q('identity.machine',{machineId:m.value})?.machine)return status(d,'Ordinateur indisponible. Rouvrez la liste.',true);
    win(text,'<p>'+esc(text+' · '+m.selectedOptions[0].text+(type==='ou.assignObject'?' → '+u.selectedOptions[0].text:''))+' ?</p>'+(type==='domain.leaveMachine'?'<p>Après la sortie du domaine, le compte devra disposer de droits sur cet ordinateur pour le joindre à nouveau.</p>':''),c=>{
     execute(c,type,type==='ou.assignObject'?{kind:'machine',objectId:m.value,ouId:u.value||null}:{machineId:m.value});if(!c.open)d.close();
    });
   },d.querySelector('.content .row'));
  }
 }
 function edit(k,o){
  const type=o?kind(o):k;
  const d=win(o?'Renommer '+label(o):'Nouvel objet · '+({account:'Utilisateur',group:'Groupe',ou:'Unité d’organisation'})[type],
   '<p>'+esc(path(dir))+'</p><label>'+(type==='account'?'Identifiant':'Nom')+'<input maxlength="159" value="'+esc(o?label(o):'')+'"></label>'+
   (type==='account'?'<label>Nom complet<input value="'+esc(o?.displayName)+'"></label>':'')+
   (type==='group'&&!o?'<fieldset><legend>Étendue du groupe</legend><label><input type="radio" name="scope" value="domain-global" checked>Globale</label><label><input type="radio" name="scope" value="domain-local">Domaine local</label><label><input type="radio" disabled>Universelle</label></fieldset><fieldset><legend>Type</legend><label><input type="radio" checked disabled>Sécurité</label><label><input type="radio" disabled>Distribution</label></fieldset>':''),
   d=>{
    const [input,full]=d.querySelectorAll('input'),name=input.value.trim();
    if(!name||/[\\/\x00-\x1f]/.test(name))return status(d,'Saisissez un nom sans barre oblique ni caractère de contrôle.',true);
    const params=type==='account'?{login:name,displayName:full.value.trim()||name}:{name};
    if(o)params[type+'Id']=o.id;
    else if(type==='ou')params.parentId=dir;
    else Object.assign(params,{kind:type==='account'?'domain':d.querySelector(':checked').value,ownerId:data.domain.id,ouId:dir});
    execute(d,type+(o?'.rename':'.create'),params);
   });d.querySelector('input').select();
 }
 function properties(o,readOnly=false){
  if(!o)return;
  const group=kind(o)==='group',members='Membres';
  const tabs=['Général',...(group?[members]:[]),...(o.type==='ou'?[]:['Membre de'])];
  let draft=[...(data.edges.get(o.id)||[])],tab=tabs[0];
  const d=win('Propriétés de '+label(o),'',()=>apply(true),()=>apply(false));
  const diff=()=>{
   const base=data.edges.get(o.id)||[];
   return [...base.filter(x=>!draft.includes(x)).map(x=>[x,'removeMember']),...draft.filter(x=>!base.includes(x)).map(x=>[x,'addMember'])];
  };
  function apply(close){
   let count=0;
   for(const [memberId,action] of diff()){
    const m=data.objects.get(memberId);
    if(!m)return refresh(true);
    const r=send('group.'+action,{groupId:o.id,memberType:kind(m),memberId});
    if(!r.success){
     if(d.open){paint();status(d,(count?count+' modification(s) déjà appliquée(s). ':'')+message(r.code),true)}
     return;
    }
    count++;
    if(data.blocked){d.close();refresh(true);return}
   }
   if(count){draw();say('Appartenances mises à jour.')}
   if(close)d.close();else{paint();status(d,'Modifications appliquées.')}
  }
  function paint(){
   const content=d.querySelector('.content');content.innerHTML='<div class="tabs"></div><div class="panel"></div>';
   const panel=content.lastChild;
   for(const name of tabs){
    const b=button(name,()=>{tab=name;paint();content.querySelector('.current').focus()},content.firstChild);
    if(name===tab)b.className='current';
   }
   if(group)button('Géré par',null,content.firstChild,true);
   d.apply.disabled=readOnly||!diff().length;
   if(tab==='Général'){
    panel.innerHTML='<p>'+esc(types[o.type])+'</p><p>'+esc(path(o.id))+'</p>';
    if(group)panel.insertAdjacentHTML('beforeend','<fieldset><legend>Étendue du groupe</legend>'+['Domaine local','Globale','Universelle'].map((name,i)=>'<label><input disabled type="radio" '+(i===(o.type==='global'?1:0)?'checked':'')+'>'+name+'</label>').join('')+'</fieldset>');
    if(o.login)panel.append(node('p',o.displayName+' · '+(o.enabled?'Activé':'Désactivé')+' · '+(o.locked?'Verrouillé':'Non verrouillé')));
    return;
   }
   const direct=tab===members,key=JSON.stringify([o.id,tab]);
   const ids=direct?draft:[...data.edges].filter(([,arr])=>arr.includes(o.id)).map(([id])=>id);
   panel.innerHTML=tab+'<div class="box"><table><thead><tr><th>Nom</th><th>Type</th><th>Emplacement</th></tr></thead><tbody></tbody></table></div><div class="row"></div>';
   const bar=panel.lastChild,show=id=>properties(data.objects.get(id),true);
   let del;
   if(direct&&!readOnly){
    button('Ajouter…',()=>{
     const candidates=[...data.objects.values()].filter(x=>x.type===(o.type==='global'?'account':'global')&&!draft.includes(x.id)&&x.id!==o.id);
     const pick=win('Sélectionner un membre','<p>'+esc(o.type==='global'?'Utilisateurs du domaine':'Groupes globaux du domaine')+'</p><label>Objet<select size="7">'+candidates.map(x=>'<option value="'+esc(x.id)+'">'+esc((x.displayName||x.name)+(x.login?' ('+x.login+')':'')+' · '+path(x.parent))+'</option>').join('')+'</select></label>',q=>{
      const id=q.querySelector('select').value;
      if(!id)return;
      draft.push(id);selections.set(key,id);q.close();paint();status(d,'Ajout préparé. Cliquez sur Appliquer ou OK.');
     });
     const list=pick.querySelector('select');list.selectedIndex=-1;pick.querySelector('.yes').disabled=true;
     list.onchange=()=>pick.querySelector('.yes').disabled=!list.value;
     list.ondblclick=()=>pick.querySelector('.yes').click();
     if(!candidates.length)status(pick,'Aucun autre membre compatible.');
    },bar);
    del=button('Supprimer',()=>{
     const id=selections.get(key),m=data.objects.get(id);if(!m)return;
     win('Retirer un membre','<p>'+esc('Retirer '+(m.displayName||m.name)+(m.login?' ('+m.login+')':'')+' du groupe '+o.name+' ?')+'</p>',q=>{
      draft=draft.filter(x=>x!==id);selections.delete(key);q.close();paint();status(d,'Retrait préparé. Cliquez sur Appliquer ou OK.');
     });
    },bar);
   }
   const prop=button('Propriétés',()=>show(selections.get(key)),bar);
   table(panel.querySelector('tbody'),ids.map(id=>data.objects.get(id)).filter(Boolean),selections.get(key),id=>{
    selections.set(key,id);prop.disabled=!id;if(del)del.disabled=!id;
   },show);
  }
  paint();d.querySelector('.current').focus();
 }
 function theme(){frame.classList.toggle('dark',(doc.documentElement.dataset.ctpTheme||'').includes('dark'))}
 const observer=new MutationObserver(theme);
 observer.observe(doc.documentElement,{attributes:true,attributeFilter:['data-ctp-theme']});theme();
 $('launch').onclick=()=>{
  frame.showModal();refresh(true);
  const a=assembly.query({type:'asset.list'}).assets.find(x=>x.id===assetId);
  $('caption').innerHTML=icon('domain')+'Utilisateurs et ordinateurs Active Directory <span>'+esc(a?.name||assetId)+' · '+esc(data.actor?.login)+'</span>';
  button('×',()=>frame.close(),$('caption')).setAttribute('aria-label','Fermer la console');
 };
 for(const name of ['file','action','view'])$(name).onclick=e=>popup(e,name);
 $('help').onclick=()=>win('Active Directory','<p>Ouvrez une unité par double-clic. Sélectionnez un groupe puis Propriétés et Membres. Appliquer enregistre les changements dans le parc. La sauvegarde serveur est distincte.</p>');
 frame.onpointerdown=e=>{if(!menu.contains(e.target))menu.hidden=true};
 frame.onkeydown=e=>{
  if(e.key==='F5'){e.preventDefault();e.stopPropagation();refresh(true);return}
  if(dialogs().length)return;
  if(!menu.hidden&&['ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault();const choices=[...menu.querySelectorAll('button:enabled')];
   choices[(choices.indexOf(ui.activeElement)+(e.key==='ArrowDown'?1:-1)+choices.length)%choices.length]?.focus();return;
  }
  if(e.key==='Escape'&&!menu.hidden){e.preventDefault();menu.hidden=true;return}
  if(e.key==='F2'&&selected()){e.preventDefault();edit(selected().type,selected())}
 };
 const unsub=assembly.subscribe(()=>refresh());
 return ()=>{destroyed=true;observer.disconnect();unsub();for(const d of dialogs().reverse())d.close();frame.close()};
}
