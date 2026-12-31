/* Windows C² — moteur commun réutilisable
 * Le TP fournit son scénario; ce fichier fournit le poste Windows, les fenêtres,
 * l'Explorateur, les applications, les états et les traces.
 */
(()=>{'use strict';
class C2Windows11{
 constructor(root,scenario={}){
  this.root=typeof root==='string'?document.querySelector(root):root;
  this.scenario=scenario;this.host=scenario.host||null;this.activeView=null;this.hostedWindows=new Map();this.windowSerial=0;this.state={connected:false,association:{...(scenario.association||{})},trace:[],openWindow:null,currentFile:null,currentApp:null};
  if(!this.root)throw new Error('Windows C²: conteneur absent');
  this.render();this.bind();
 }
 emit(type,detail={}){const e={type,at:Date.now(),...detail};this.state.trace.push(e);this.root.dispatchEvent(new CustomEvent('c2win:'+type,{bubbles:true,detail:e}));}
 app(id){return (this.scenario.apps||[]).find(a=>a.id===id)}
 file(name){return (this.scenario.files||[]).find(f=>f.name===name)}
 render(){
  const apps=this.scenario.apps||[];
  this.root.classList.add('c2win');
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  this.root.innerHTML=`
  <div class="c2win-remote"><b>${this.host?esc(this.host.modeLabel||"POSTE DE TRAVAIL"):"PRISE EN MAIN À DISTANCE"}</b><strong>${esc(this.scenario.computer||"PC-DISTANT")} · ${this.host?esc(this.host.osLabel||"Windows 11"):"Windows 11"}</strong><span>${this.host?esc(this.host.status||""):"● Connecté"}</span></div>
  <div class="c2win-desktop">
   <div class="c2win-icons">
    <button data-c2="explorer"><i class="c2ico folder"></i><span>Documents</span></button>
    ${apps.filter(a=>a.desktop!==false).map(a=>`<button data-app="${a.id}"><i class="c2ico ${a.icon||a.id}"></i><span>${a.label}</span></button>`).join('')}
    <button data-c2="trash"><i class="c2ico trash">🗑</i><span>Corbeille</span></button>
   </div>
   <div class="c2win-stage"></div>
   <div class="c2win-start" hidden><div class="c2win-search">🔎 Rechercher des applications</div>${apps.map(a=>`<button data-app="${a.id}"><i class="c2ico ${a.icon||a.id}"></i>${a.label}</button>`).join('')}<button data-c2="settings"><i class="c2ico settings">⚙</i>Paramètres</button></div>
   <div class="c2win-taskbar"><button data-c2="start" class="c2win-taskicon" aria-label="Démarrer"><svg class="c2win-tasksvg" viewBox="0 0 64 64" aria-hidden="true"><path fill="#25a9e0" d="M5 6h25v24H5z"/><path fill="#0786d5" d="M34 6h25v24H34z"/><path fill="#168fd7" d="M5 34h25v24H5z"/><path fill="#087bd1" d="M34 34h25v24H34z"/></svg></button><button data-c2="explorer" class="c2win-taskicon" aria-label="Explorateur de fichiers"><svg class="c2win-tasksvg" viewBox="0 0 64 64" aria-hidden="true"><path fill="#dda000" d="M6 15c0-4 3-7 7-7h14l8 8h16c4 0 7 3 7 7v5H6z"/><path fill="#ffd04b" d="M6 25c0-4 3-7 7-7h38c4 0 7 3 7 7v25c0 4-3 7-7 7H13c-4 0-7-3-7-7z"/><path fill="#147fd0" d="M23 47c0-4 3-7 7-7h12c4 0 7 3 7 7v10H23z"/><path fill="#3155a4" d="M29 44h14v3H29z"/></svg></button><span></span><time>${this.host?esc(new Date().toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"})):"09:58"}<small>${this.host?esc(new Date().toLocaleDateString("fr-FR")):"04/10/2026"}</small></time></div>
   <div class="c2win-toast" hidden></div>
  </div>`;
 }
 bind(){
  this.listener=e=>{
   if(this.host&&e.target.closest('.c2win-hosted'))return;
   const close=e.target.closest('[data-close]');if(close){this.close(close.closest('[data-hosted-window]')?.dataset.hostedWindow);return}
   const f=e.target.closest('[data-file]');if(f){this.openFile(f.dataset.file,f.dataset.with||'');return}
   const x=e.target.closest('[data-c2]');
   if(!x){const a=e.target.closest('[data-app]');if(a){this.openApp(a.dataset.app)}return}
   const act=x.dataset.c2;
   if(act==='start'){const m=this.root.querySelector('.c2win-start');m.hidden=!m.hidden}
   else if(act==='explorer')this.explorer();
   else if(act==='settings')this.settings();
   else if(act==='print')this.printPreview(x.dataset.app||this.state.currentApp);
   else if(act==='open-dialog')this.explorer(x.dataset.app||'');
   else if(act==='settings-installed')this.settingsInstalled();
   else if(act==='settings-defaults')this.settingsDefaults();
   else if(act==='assoc-menu')this.associationMenu(x.dataset.ext);
   else if(act==='associate')this.setAssociation(x.dataset.ext,x.dataset.app);
   else if(act==='trash'){if(this.host)this.openHosted('trash','Corbeille');else this.toast('La Corbeille est vide.');}
  };
  this.root.addEventListener('click',this.listener);
 }
 releaseView(){const v=this.activeView;this.activeView=null;v?.destroy?.();}
 destroy(){for(const id of [...this.hostedWindows.keys()])this.closeHosted(id);this.releaseView();this.root.removeEventListener('click',this.listener);const toast=this.root.querySelector('.c2win-toast');if(toast)clearTimeout(toast._t);this.root.replaceChildren();this.root.classList.remove('c2win');}
 openHosted(id,label){
 const existing=this.hostedWindows.get(id);if(existing){existing.node.hidden=false;this.focusHosted(id);return;}
 const doc=this.root.ownerDocument,stage=this.root.querySelector('.c2win-stage'),taskbar=this.root.querySelector('.c2win-taskbar');
 this.root.querySelector('.c2win-start').hidden=true;
 const node=doc.createElement('section'),header=doc.createElement('header'),title=doc.createElement('span'),controls=doc.createElement('div'),host=doc.createElement('div'),resize=doc.createElement('span'),task=doc.createElement('button');
 node.className='c2win-window hosted c2win-multi';node.dataset.hostedWindow=id;title.textContent=label;controls.className='c2win-window-controls';host.className='c2win-hosted';resize.className='c2win-resize';resize.setAttribute('aria-hidden','true');
 task.type='button';task.className='c2win-hosted-task';task.textContent=label;task.title=label;task.setAttribute('aria-label','Afficher '+label);
 const control=(symbol,name,action)=>{const b=doc.createElement('button');b.type='button';b.textContent=symbol;b.setAttribute('aria-label',name);b.title=name;b.onclick=e=>{e.stopPropagation();action();};return b;};
 const item={node,task,view:null,previous:null,dispose:[]};this.hostedWindows.set(id,item);
 const snap=where=>{
  const width=stage.clientWidth,height=stage.clientHeight;if(!width||!height)return;
  if(where==='restore'&&item.previous){Object.assign(node.style,item.previous);item.previous=null;}
  else{item.previous??={left:node.style.left,top:node.style.top,width:node.style.width,height:node.style.height};const half=where==='left'||where==='right';Object.assign(node.style,{left:where==='right'?'50%':'0px',top:'0px',width:half?'50%':'100%',height:'100%'});}
  this.focusHosted(id);
 };
 controls.append(control('−','Réduire',()=>{node.hidden=true;task.setAttribute('aria-pressed','false');}),control('◧','Ancrer à gauche',()=>snap('left')),control('◨','Ancrer à droite',()=>snap('right')),control('□','Agrandir ou restaurer',()=>snap(item.previous?'restore':'max')),control('×','Fermer',()=>this.closeHosted(id)));
 controls.lastChild.dataset.close='';header.append(title,controls);node.append(header,host,resize);stage.append(node);taskbar.insertBefore(task,taskbar.querySelector('time'));task.onclick=e=>{e.stopPropagation();node.hidden=false;this.focusHosted(id);};
 const offset=Math.min(this.hostedWindows.size-1,4)*14;
 Object.assign(node.style,{left:'calc(4% + '+offset+'px)',top:'calc(4% + '+offset+'px)',width:'calc(92% - '+offset+'px)',height:'calc(91% - '+offset+'px)'});
 // Après une réduction, garder les fenêtres déplacées dans la zone de travail.
 const keepVisible=()=>{
  if(!stage.clientWidth||!stage.clientHeight||node.querySelector('[data-evo-bar]'))return;
  const style=item.previous||node.style;
  if(!style.width.endsWith('px'))return;
  const w=Math.min(stage.clientWidth,parseFloat(style.width));
  const h=Math.min(stage.clientHeight,parseFloat(style.height));
  style.width=w+'px';style.height=h+'px';
  style.left=Math.min(parseFloat(style.left),stage.clientWidth-w)+'px';
  style.top=Math.min(parseFloat(style.top),stage.clientHeight-h)+'px';
 };
 const observer=new ResizeObserver(keepVisible);observer.observe(stage);item.dispose.push(()=>observer.disconnect());
 const pointer=(handle,mode)=>{
  const start=e=>{if(e.button!==0||e.target.closest('button')||stage.clientWidth<520)return;e.preventDefault();this.focusHosted(id);const bounds=node.getBoundingClientRect(),area=stage.getBoundingClientRect(),x=e.clientX,y=e.clientY,left=bounds.left-area.left,top=bounds.top-area.top,w=bounds.width,h=bounds.height;
   handle.setPointerCapture?.(e.pointerId);
   const move=ev=>{if(ev.pointerId!==e.pointerId)return;const dx=ev.clientX-x,dy=ev.clientY-y;if(mode==='move'){node.style.width=w+'px';node.style.height=h+'px';node.style.left=Math.max(0,Math.min(area.width-w,left+dx))+'px';node.style.top=Math.max(0,Math.min(area.height-h,top+dy))+'px';}else{node.style.left=left+'px';node.style.top=top+'px';node.style.width=Math.max(Math.min(300,area.width-left),Math.min(area.width-left,w+dx))+'px';node.style.height=Math.max(Math.min(160,area.height-top),Math.min(area.height-top,h+dy))+'px';}item.previous=null;};
   const end=ev=>{if(ev.pointerId!==e.pointerId)return;handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',end);handle.removeEventListener('pointercancel',end);};
   handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',end);handle.addEventListener('pointercancel',end);item.dispose.push(()=>{handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',end);handle.removeEventListener('pointercancel',end);});};
  handle.addEventListener('pointerdown',start);item.dispose.push(()=>handle.removeEventListener('pointerdown',start));
 };
 pointer(header,'move');pointer(resize,'resize');node.addEventListener('pointerdown',()=>this.focusHosted(id));this.focusHosted(id);
 try{item.view=this.host.openApplication(id,host)||null;}catch(e){this.closeHosted(id);throw e;}
}
focusHosted(id){const item=this.hostedWindows.get(id);if(!item)return;item.node.style.zIndex=String(++this.windowSerial);for(const [key,w] of this.hostedWindows)w.task.setAttribute('aria-pressed',String(key===id&&!w.node.hidden));this.state.openWindow=id;}
closeHosted(id){const item=this.hostedWindows.get(id);if(!item)return;this.hostedWindows.delete(id);for(const dispose of item.dispose)dispose();try{item.view?.destroy?.();}finally{item.node.remove();item.task.remove();if(this.state.openWindow===id)this.state.openWindow=null;}}

 window(title,body,cls=''){this.releaseView();this.root.querySelector('.c2win-start').hidden=true;const s=this.root.querySelector('.c2win-stage');s.innerHTML=`<section class="c2win-window ${cls}"><header><span>${title}</span><button data-close>×</button></header>${body}</section>`;this.state.openWindow=title}
 close(id){if(this.host){const key=id??this.state.openWindow;if(key)this.closeHosted(key);return;}this.releaseView();this.root.querySelector('.c2win-stage').innerHTML='';this.state.openWindow=null}
 explorer(openWith=''){
  if(this.host)return this.openHosted('explorer','Explorateur de fichiers');
  const files=this.scenario.files||[];
  this.window('📁 Documents',`<div class="c2win-explorerbar">Accueil　 Trier　 Afficher</div><div class="c2win-files">${files.map(f=>`<button data-file="${f.name}" ${openWith?`data-with="${openWith}"`:''}><i class="c2ico ${this.fileIcon(f)}"></i><span><b>${f.name}</b><small>${f.meta||this.meta(f.name)}</small></span></button>`).join('')}</div>`,'explorer');
  this.emit('explorer',{openWith});
 }
 fileIcon(f){const n=f.name||'';const ext='.'+n.split('.').pop().toLowerCase();const associated=this.state.association[ext];return associated?(this.app(associated)?.icon||associated):(f.icon||this.extIcon(n))}
 extIcon(n){return n.toLowerCase().endsWith('.pdf')?'pdf':'file'}
 meta(n){return n.toLowerCase().endsWith('.pdf')?'Document PDF':'Fichier'}
 openApp(id){
  const a=this.app(id);if(!a)return this.toast('Application indisponible.');
  if(this.host)return this.openHosted(id,a.label);
  this.state.currentApp=id;this.emit('app-open',{app:id});
  if(a.kind==='reader')this.reader(a);
  else if(a.kind==='browser')this.browser(a);
  else if(a.kind==='settings')this.settings();
  else this.window(a.label,`<div class="c2win-appempty"><i class="c2ico ${a.icon||id}"></i><h2>${a.label}</h2><p>Application ouverte.</p></div>`);
 }
 browser(a,file=null){
  const body=file?this.documentView(file,a.id):`<div class="c2win-browserhome"><i class="c2ico chrome big"></i><h2>${a.label}</h2><div>Rechercher sur Google ou saisir une URL</div></div>`;
  this.window(`${a.label}${file?' · '+file.name:''}`,`<div class="c2win-browserbar"><span>←　→　↻</span><div>${file?'Fichier local · '+file.name:'Nouvel onglet'}</div><button data-c2="open-dialog" data-app="${a.id}">📂 Ouvrir</button>${file?'<button data-c2="print" data-app="'+a.id+'">🖨 Aperçu avant impression</button>':''}</div>${body}`,'browser');
 }
 reader(a,file=null){
  if(!file){this.window(a.label,`<div class="c2win-readerbar"><b>${a.label}</b><button data-c2="open-dialog" data-app="${a.id}">📂 Ouvrir</button></div><div class="c2win-readerhome"><nav><b>Accueil</b><span>Récents</span><span>Favoris</span><h5>Fichiers</h5><span>Vos documents</span><span>Votre ordinateur</span></nav><main><h2>Bienvenue dans Acrobat Reader</h2><div class="c2win-tools"><span>Ajouter des commentaires</span><span>Remplir et signer</span><span>Partager</span><span>Exporter un PDF</span></div><h3>Récents</h3><p>Aucun document récent dans cette session.</p></main></div>`,'reader');return}
  this.window(`${a.label} · ${file.name}`,`<div class="c2win-readerbar"><b>${a.label}</b><button data-c2="open-dialog" data-app="${a.id}">📂 Ouvrir</button><button data-c2="print" data-app="${a.id}">🖨 Aperçu avant impression</button></div>${this.documentView(file,a.id)}`,'reader');
 }
 openFile(name,forced=''){
  const f=this.file(name);if(!f)return;
  const ext='.'+name.split('.').pop().toLowerCase(),app=forced||this.state.association[ext]||f.defaultApp||'';
  this.state.currentFile=name;this.state.currentApp=app;this.emit('file-open',{file:name,app});
  const a=this.app(app);if(!a)return this.toast('Aucune application associée à ce fichier.');
  if(a.kind==='reader')this.reader(a,f);else if(a.kind==='browser')this.browser(a,f);else this.openApp(app);
 }
 documentView(f,app){
  const content=typeof f.render==='function'?f.render({mode:'screen',app,state:this.state}):(f.html||'<div class="c2win-paper"><h2>'+f.name+'</h2></div>');
  return `<div class="c2win-document">${content}</div>`;
 }
 printPreview(app){
  const f=this.file(this.state.currentFile);if(!f)return;
  const content=typeof f.render==='function'?f.render({mode:'print',app,state:this.state}):(f.html||'');
  this.emit('print-preview',{file:f.name,app});
  this.window(`Aperçu avant impression · ${f.name}`,`<div class="c2win-printbar"><span>Imprimante : <b>${this.scenario.printer||'HP LaserJet - Rennes'}</b></span><button>Imprimer</button></div><div class="c2win-preview">${content}</div>`,'print');
 }
 settings(){
  if(this.host)return this.openHosted('settings','Paramètres');
  this.window('⚙ Paramètres',`<div class="c2win-settings"><nav><h3>Paramètres</h3><span>Système</span><span>Bluetooth et appareils</span><span>Réseau et Internet</span><span>Personnalisation</span><b>Applications</b><span>Comptes</span><span>Heure et langue</span><span>Accessibilité</span><span>Confidentialité et sécurité</span><span>Windows Update</span></nav><main><h2>Applications</h2><button class="c2win-settingcard" data-c2="settings-installed"><b>Applications installées</b><small>Désinstaller et gérer les applications</small><em>›</em></button><button class="c2win-settingcard" data-c2="settings-defaults"><b>Applications par défaut</b><small>Définir les valeurs par défaut pour les types de fichiers</small><em>›</em></button><div class="c2win-settingcard muted"><b>Paramètres avancés des applications</b><small>Choisir où obtenir les applications et gérer les fonctionnalités</small></div></main></div>`,'settings');
  this.emit('settings-open');
 }
 settingsInstalled(){
  const apps=(this.scenario.apps||[]).map(a=>`<div class="c2win-installed"><i class="c2ico ${a.icon||a.id}"></i><span><b>${a.label}</b><small>Application installée</small></span><button>⋯</button></div>`).join('');
  this.window('Paramètres · Applications installées',`<div class="c2win-settings"><nav><h3>Paramètres</h3><span>Système</span><b>Applications</b><span>Comptes</span><span>Accessibilité</span><span>Windows Update</span></nav><main><button class="c2win-back" data-c2="settings">← Applications</button><h2>Applications installées</h2><div class="c2win-settings-search">🔎 Rechercher dans les applications</div>${apps}</main></div>`,'settings');
  this.emit('installed-apps-view');
 }
 settingsDefaults(){
  const assoc=Object.entries(this.state.association).map(([ext,app])=>`<div class="c2win-assoc"><b>${ext}</b><button data-c2="assoc-menu" data-ext="${ext}"><i class="c2ico ${this.app(app)?.icon||app}"></i>${this.app(app)?.label||app}</button></div>`).join('');
  this.window('Paramètres · Applications par défaut',`<div class="c2win-settings"><nav><h3>Paramètres</h3><span>Système</span><b>Applications</b><span>Comptes</span><span>Accessibilité</span><span>Windows Update</span></nav><main><button class="c2win-back" data-c2="settings">← Applications</button><h2>Applications par défaut</h2><div class="c2win-settings-search">🔎 Rechercher un type de fichier ou une application</div><p>Définissez les valeurs par défaut pour les types de fichiers.</p>${assoc}</main></div>`,'settings');
  this.emit('defaults-view');
  Object.entries(this.state.association).forEach(([ext,app])=>this.emit('association-view',{ext,current:app,source:'defaults'}));
 }
 associationMenu(ext){
  const choices=(this.scenario.apps||[]).filter(a=>['browser','reader'].includes(a.kind));
  const current=this.state.association[ext];
  this.window('Choisir une application par défaut',`<div class="c2win-choose"><h2>Comment voulez-vous ouvrir les fichiers ${ext} ?</h2>${choices.map(a=>`<button data-c2="associate" data-ext="${ext}" data-app="${a.id}"><i class="c2ico ${a.icon||a.id}"></i><span><b>${a.label}</b><small>${a.id===current?'Application actuelle':'Définir par défaut'}</small></span></button>`).join('')}</div>`,'choose');
  this.emit('association-view',{ext,current});
 }
 setAssociation(ext,app){this.state.association[ext]=app;this.emit('association-change',{ext,app});this.settings()}
 toast(t){const x=this.root.querySelector('.c2win-toast');x.textContent=t;x.hidden=false;clearTimeout(x._t);x._t=setTimeout(()=>x.hidden=true,1800)}
 getTrace(){return [...this.state.trace]}
 has(type,predicate=()=>true){return this.state.trace.some(e=>e.type===type&&predicate(e))}
}
window.C2Windows11=C2Windows11;
})();