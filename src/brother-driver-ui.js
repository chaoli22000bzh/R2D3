import {defaults,sizes,envSize,sameSource,sources,automatic,reconcile,profileFor,fromWindows,preferences,modeCode,toWindows} from "./brother-driver.js";

const css=`*{box-sizing:border-box}:host{margin:0;font:13px "Segoe UI",Tahoma,Arial,sans-serif;--bg:#dee8f2;--panel:#fff;--face:#f2f2f2;--ink:#131820;--line:#acb0b6;--dull:#555e69;--hot:#0058a7;--summary:#173680;--a:#fdfdfd;--b:#e3e3e3;--ring:#0664cd;--chosen:#e5f1ff;--off:#606369;--input:white;color:var(--ink);}
:host([data-dark]),:host([dark]){color-scheme:dark;--bg:#101821;--panel:#20242a;--face:#2b3037;--ink:#f6f7fa;--line:#808997;--dull:#c8cfd8;--hot:#a8d6ff;--summary:#aecbff;--a:#424954;--b:#343a43;--ring:#80c8ff;--chosen:#26476a;--off:#b7bec7;--input:#181d24;background:radial-gradient(ellipse at 50% 28%,#233344,transparent 68%),var(--bg)}
button,input,select{font:inherit;color:inherit;min-width:0}button,select{background:linear-gradient(var(--a),var(--b));border:1px solid var(--line);border-radius:3px;box-shadow:inset 0 0 0 1px #ffffff18;padding:1px 9px;min-height:23px}
button:not(:disabled),select:not(:disabled),label:has(input:not(:disabled)){cursor:pointer}button:not(:disabled):hover,select:not(:disabled):hover{background:var(--chosen);border-color:var(--ring)}button:active:not(:disabled){box-shadow:inset 0 1px 3px #0003}
:focus-visible{outline:2px solid var(--ring);outline-offset:1px}button.primary{border-color:var(--ring);box-shadow:inset 0 0 0 1px var(--ring)}
:disabled{opacity:1;color:var(--off);background:var(--face);box-shadow:none}input:not([type=checkbox],[type=radio]){background:var(--input);border:1px solid var(--line);padding:2px 5px;height:23px;width:100%}input:disabled:not([type=checkbox],[type=radio]){background:var(--face)}input:is([type=checkbox],[type=radio]){accent-color:#0969bc;vertical-align:-2px;margin:0 5px 0 0;width:14px;height:14px}select{width:100%;padding:0 3px}option{background:var(--input);color:var(--ink)}[hidden]{display:none!important}
.grow{flex:1}main{flex:1;min-height:0;overflow:auto;display:flex;padding:10px}
#window{margin:auto;flex:none;width:684px;border:1px solid var(--line);border-radius:9px;overflow:hidden;background:var(--face);box-shadow:0 13px 40px #13284432,0 1px 4px #0001}
header{height:32px;padding:0 0 0 9px;display:flex;gap:7px;align-items:center;background:var(--face)}
header button{border:0;border-radius:0;height:100%;font-size:17px;width:40px;padding:0;box-shadow:none;background:none}header button.close:hover:not(:disabled){background:#c42b1c;color:white}
.banner{height:34px;background:linear-gradient(#1b5293,#042956 64%,#073c78);color:white;display:flex;align-items:center;margin:0 6px;padding-left:17px;border:1px solid #092c5a;text-shadow:0 1px #092a5a}
.logo{font:900 25px Arial;letter-spacing:-1.6px}.banner b{font-size:17px;margin-left:19px}
.sol{display:flex;align-items:center;border-left:1px solid #6593bd70;border-radius:6px;line-height:12px;margin-left:auto;background:linear-gradient(90deg,#ffffff10,transparent);padding:0 9px;font-size:12px;font-weight:bold;height:100%}.sol i{font:bold italic 30px Georgia;transform:rotate(18deg);margin:0 8px;color:#dcf4ff}
.columns{display:grid;grid-template-columns:217px 1fr;gap:9px;padding:8px 14px 0 6px}
aside{background:var(--panel);display:flex;flex-direction:column;padding:4px 11px 8px;grid-row:span 2}
#art{display:block;width:151px;height:151px;margin:0 auto 6px}
#summary{padding:0 3px;line-height:19px;font-size:12px;color:var(--summary)}
#summary div{white-space:normal;overflow-wrap:anywhere;max-width:195px}
.muted,label:has(input:disabled){color:var(--off)}
aside button{margin-top:7px}.tabs{height:24px;display:flex;align-items:flex-end;position:relative}
.tabs button{font-size:12.5px;line-height:18px;border-radius:3px 3px 0 0;padding:1px 9px;margin-right:-1px;height:22px;min-height:22px}
.tabs button[aria-selected=true]{position:relative;z-index:1;background:var(--panel);height:25px;border-bottom:1px solid var(--panel);margin-bottom:-1px}
.pane{background:var(--panel);border:1px solid var(--line);padding:10px 18px 8px;min-height:465px;display:flex;flex-direction:column}
.row,.adv{display:grid;align-items:center;grid-template-columns:46% 54%;min-height:25px;gap:0}
.adv{grid-template-columns:61% 39%;min-height:31px}
.line{display:flex;align-items:center;gap:12px}.line label{white-space:nowrap}.radio{display:grid;grid-template-columns:1fr 1fr}
.row .end{justify-self:end;width:159px;padding:0 3px}.indent{padding-left:15px}.sm{max-width:56px}
hr{margin:5px 0;border:none;border-top:1px solid var(--line);width:100%}.foot{display:flex;gap:9px;padding:0 0 10px;justify-content:flex-end;align-items:flex-start}
.foot button,.actions button{min-width:92px;height:25px}.reset{align-self:flex-end;margin-top:3px;width:95px}
.foot button{flex:1;max-width:98px}
#window.short{width:482px}#properties{flex:none;white-space:nowrap}#destination{flex:1;min-width:0} .short section,.popup{padding:15px 20px;background:var(--face)}
.actions{display:flex;justify-content:flex-end;gap:9px;margin-top:17px}
fieldset{border:1px solid var(--line);padding:13px;margin:10px 0}legend{padding:0 4px}
dialog{background:var(--face);color:var(--ink);padding:0;border:1px solid var(--line);border-radius:8px;width:430px;max-width:95vw;box-shadow:0 11px 46px #0004}
dialog::backdrop{background:#12182226}dialog header{background:var(--panel)}
.popup .row{min-height:32px;grid-template-columns:49% 51%}.popup .warn{color:#aa162a;margin:5px 0}:host([dark]) .warn,:host([data-dark]) .warn{color:#ffadb5}
#records small{font-size:12px;color:var(--dull)}.mini{width:17px;vertical-align:middle}
.foot{align-self:end}.symbol{position:relative}.symbol select{padding-left:23px}.symbol:before{content:"";position:absolute;left:5px;top:6px;width:12px;height:10px;pointer-events:none;background:linear-gradient(90deg,#cf3654 33%,#26a993 33% 66%,#4281dd 66%);box-shadow:1px 1px 0 #777}.symbol.mono:before{filter:grayscale(1)}
.choices{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}.choices label{text-align:center}.choices svg{display:block;margin:auto auto 6px}
@media(max-height:730px) and (min-width:900px){main{padding:3px}nav{padding:4px 12px}.review{min-height:31px;padding:2px 10px}.pane{min-height:451px;padding:6px 15px}.row{min-height:25px}}
@media(max-width:900px){nav{gap:5px;padding:6px}nav b,nav small{display:none}nav button,nav select{padding:4px 7px;font-size:12px}.review{gap:5px;padding:5px}main{padding:3px}}
@media(max-width:695px){#window{width:100%;font-size:12px}#window.short{width:100%}.columns{display:block;padding:7px}.pane{padding:8px;min-height:430px}.foot{padding:8px 0 0;gap:4px}.foot button{min-width:0}.tabs button{padding:0 4px;font-size:11.5px}.banner{padding-left:8px}.banner b{font-size:14px;margin-left:8px}.sol{display:none}aside{display:none}.row{min-height:27px}.adv{grid-template-columns:60% 40%}.adv button{padding:0 2px}.radio{gap:3px}.line{gap:5px}.sm{max-width:45px}.review span{flex-basis:100%}.row .end{max-width:100%}.popup{padding:10px}.actions button{min-width:75px}nav .grow{display:none}}

#driver{width:max-content;max-width:100vw;max-height:100dvh;border:0;border-radius:9px;overflow:auto;background:transparent;color:inherit;font:inherit;box-shadow:none;padding:0}
#driver:not([open]){display:none}
#driver::backdrop{background:#12182238}
`;

// Dialogue natif dans le ShadowRoot de la fenêtre appelante. Aucun stockage du code.
export function brotherDialog(root,device,{context='job',settings,mode,pin='',prompt=false,commit}){
 const doc=root.ownerDocument,model=profileFor(device.driver);
 const wrap=doc.createElement('div');
 const sheet=new doc.defaultView.CSSStyleSheet();
 sheet.replaceSync(css);
 const shadow=wrap.attachShadow({mode:'open'});
 const host=root.host;
 const theme=()=>wrap.toggleAttribute('dark',host.hasAttribute('dark')||host.hasAttribute('data-dark'));
 const observer=new MutationObserver(theme);
 observer.observe(host,{attributes:true});theme();
 shadow.adoptedStyleSheets=[sheet];
 shadow.innerHTML='<dialog id="driver"><main><article id="window"></article></main></dialog><dialog id="modal"></dialog>';
 root.append(wrap);
 const $=id=>shadow.getElementById(id);
 let draft=structuredClone(settings??fromWindows(device)),ticket=draft,tab='basic',dirty=false,
     modeChanged=mode!==undefined,draftCredential=!!pin,validInBox=false;
 function cancel(){
  pin='';observer.disconnect();
  for(const id of ['modal','driver'])if($(id).open)$(id).close();
  wrap.remove();
 }
 function accept(applyOnly=false){
  reconcile(draft,model);
  const clean=preferences(draft,model);
  const result=context==='prefs'?toWindows(clean):{settings:clean,secure:clean.secure,
   ...(modeChanged?{mode:modeCode(clean.mode)}:{}),...(clean.secure&&pin?{pin}:{})};
  if(commit(result)===false)return;
  if(!applyOnly)return cancel();
  dirty=false;draw();
 }
function safe(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
const cn=()=> 'Brother '+model.id;
const opt=(arr,v)=>arr.map(x=>'<option '+(x===v?'selected':'')+'>'+safe(x)+'</option>').join('');
const sel=(k,arr,label,off=false)=>'<select id="'+k+'" data-field="'+k+'" aria-label="'+label+'" '+(off?'disabled':'')+'>'+opt(arr,draft[k])+'</select>';
const row=(label,control,indent=false)=>'<div class="row"><span class="'+(indent?'indent':'')+'">'+label+'</span>'+control+'</div>';
const disabled=t=>'<button disabled>'+t+'</button>';
const action=(text,id,off=false,c='')=>'<button id="'+id+'" class="'+c+'" '+(off?'disabled':'')+'>'+text+'</button>';
const chk=(k,t,off=false)=>'<label><input id="'+k+'" type="checkbox" data-field="'+k+'" '+(draft[k]?'checked ':'')+(off?'disabled':'')+'>'+t+'</label>';
const radio=(k,v,t)=>'<label><input type="radio" name="'+k+'" value="'+v+'" data-field="'+k+'" '+(v===draft[k]?'checked':'')+'>'+t+'</label>';
const icon='<svg class="mini" viewBox="0 0 20 18" aria-hidden="true"><path fill="white" stroke="#647080" d="M5 8V1H15V8"/><rect x="1" y="6" width="18" height="9" rx="2" fill="#718695"/><path fill="#f2f6fc" stroke="#425b67" d="M4 10H16V17H4Z"/><path stroke="#64ffbd" d="M14 8H17"/><path stroke="#6b7783" d="M6 13H14M6 15H12"/></svg>';
function title(t,close='closeWin'){return '<header>'+icon+'<span class="grow">'+safe(t)+'</span><button aria-label="Fermer" class="close" id="'+close+'">×</button></header>'}
function edgeNames(d){return d.orientation==='Portrait'?['Bord long (gauche)','Bord long (droite)','Bord court (haut)','Bord court (bas)']:['Bord long (haut)','Bord long (bas)','Bord court (gauche)','Bord court (droite)']}
function art(){
 const mono=draft.mode==='Mono',land=draft.orientation==='Paysage';
 const bars=Array.from({length:9},(_,i)=>'<path d="M'+(7+i*3)+' 105v-'+[23,10,19,15,32,28,12,24,17][i]+'" stroke="'+['#d77348','#335aa3','#98b548'][i%3]+'" stroke-width="2"/>').join('');
 const text=Array.from({length:10},(_,i)=>'<path d="M'+(i<5?35:7)+' '+(10+i*4.3)+' H'+(77-i%3*5)+'" stroke="#282522" stroke-width="'+(i%4?1.4:2.6)+'"/>').join('');
 const flower=Array.from({length:14},(_,i)=>'<ellipse rx="3.3" ry="12.2" fill="'+(i%2?'#ffde32':'#edb613')+'" transform="rotate('+i*360/14+') translate(0 -10)"/>').join('');
 return '<svg id="art" viewBox="0 0 150 150" style="filter:'+(mono?'grayscale(1)':'none')+'" aria-hidden="true"><g transform="'+(land?'translate(6 32) scale(1.38 .76)':'translate(22 7)')+'"><path fill="#0002" d="M4 4h85v116H4z"/><rect width="85" height="116" fill="white" stroke="#777"/><text x="6" y="31" font-family="Georgia,serif" font-size="32" fill="#212121">A</text>'+text+'<rect x="7" y="54" width="70" height="17" fill="#f6cb71"/><path d="M7 59H77M7 65H77M19 54V71M40 54V71M66 54V71" stroke="#fff9"/>'+bars+'<rect x="40" y="74" width="38" height="32" fill="#285599"/><path d="M62 105L50 87" stroke="#76932e" stroke-width="4"/><g transform="translate(55 90) scale(.67)">'+flower+'<circle r="6" fill="#693813"/></g></g><path d="M116 101L132 119" stroke="#757575" stroke-width="6"/><path d="M116 101L132 119" stroke="#cfd2d6" stroke-width="3"/><circle cx="97" cy="87" r="25" fill="#ffffff0a" stroke="#777f89" stroke-width="4"/><circle cx="97" cy="87" r="25" fill="none" stroke="#ccd3de" stroke-width="2"/></svg>'
}
function summary(){
 const d=draft,[w,h]=sizes[d.paper],entry=(s,m=false)=>'<div class="'+(m?'muted':'')+'" title="'+safe(s)+'">'+safe(s)+'</div>';
 return art()+'<section id="summary">'+entry('Format papier : '+d.paper)+entry(w+' x '+h+' mm')+entry('('+(w/25.4).toFixed(1)+' x '+(h/25.4).toFixed(1)+' pouces)')+entry('Type de support : '+d.media)+entry('Copies : '+d.copies)+entry((model.color?'Qualité d’impression':'Résolution')+' : '+d.quality)+entry('Recto verso/Livret : '+d.duplex,d.duplex==='Aucun')+entry('Mise à l’échelle : '+(d.scale==='off'?'Désactivée':d.scale==='fit'?d.fit:d.pct+' %'),d.scale==='off')+entry('Filigrane : Désactivé',true)+entry('Impression sécurisée : '+(d.secure?'Activée':'Désactivée'),!d.secure)+'</section>'
}
const canDuplex=()=>automatic(draft,model)&&(draft.scale!=='fit'||draft.fit==='A4');
const two=()=>draft.duplex!=='Aucun';
function basic(){
 const d=draft,normal=d.multi==='Normale',trays=sources(d,model);
 return row('Format papier',sel('paper',Object.keys(sizes),'Format papier'))+
 row('Orientation','<div class="radio">'+radio('orientation','Portrait','Portrait')+radio('orientation','Paysage','Paysage')+'</div>')+
 row('Copies','<div class="line"><input id="copies" aria-label="Copies" type="number" min="1" max="999" data-field="copies" class="sm" value="'+d.copies+'">'+chk('collate','Trier',d.copies<2)+'</div>')+
 row('Type de support',sel('media',model.types,'Type de support'))+
 row(model.color?'Qualité d’impression':'Résolution',sel('quality',model.quality,'Qualité ou résolution'))+
 (model.color?row('Couleur / Mono','<div class="symbol '+(d.mode==='Mono'?'mono':'')+'">'+sel('mode',['Auto','Couleur','Mono'],'Couleur / Mono')+'</div>'):'')+
 row(model.color?'Type de document':'Paramètres d’impression',sel('content',model.color?['Document (mixte)','Photo','Graphiques','Personnalisé']:['Graphiques','Texte','Manuel'],'Type de document'))+
 row('','<div class="end" style="display:grid">'+disabled(model.color?'Paramètres…':'Paramètres manuels…')+'</div>')+'<hr>'+
 row('Imp. multi-pages',sel('multi',['Normale','2 en 1','4 en 1','9 en 1','16 en 1'],'Impression multi-pages'))+
 row('<span class="'+(normal?'muted':'')+'">Ordre des pages</span>',sel('order',['À droite puis en bas','En bas puis à droite','À gauche puis en bas','En bas puis à gauche'],'Ordre des pages',normal),true)+
 row('<span class="'+(normal?'muted':'')+'">Bordure</span>',sel('border',['Aucune','Ligne continue','Ligne pointillée'],'Bordure',normal),true)+
 row('Recto verso/Livret',sel('duplex',canDuplex()?['Aucun','Recto verso','Recto verso (manuel)','Livret','Livret (manuel)']:['Aucun'],'Recto verso/Livret',!canDuplex()))+
 row('',action(d.duplex.startsWith('Livret')?'Paramètres livret…':'Paramètres recto verso…','binding',!two(),'end'))+
 '<hr><div style="line-height:20px">Alimentation</div>'+
 row('Première page',sel('first',trays,'Première page',trays.length===1),true)+row('Autres pages',sel('other',[sameSource,...trays],'Autres pages'),true);
}
function advanced(){
 const pair=(a,b)=>'<div class="adv"><div>'+a+'</div>'+b+'</div>',option=disabled('Paramètres…');
 return row('Mise à l’échelle',radio('scale','off','Désactivée'))+
 row('',radio('scale','fit','Ajuster à la taille du papier'))+
 row('',sel('fit',envSize(draft.paper)?[draft.paper]:Object.keys(sizes).filter(v=>!envSize(v)),'Taille de destination',draft.scale!=='fit'||envSize(draft.paper)))+
 row('',radio('scale','free','Libre [ de 25 à 400 % ]'))+
 row('','<div class="line"><input type="number" aria-label="Échelle" id="pct" data-field="pct" min="25" max="400" value="'+draft.pct+'" class="sm" '+(draft.scale==='free'?'':'disabled')+'> %</div>')+
 pair(chk('reverse','Impression inversée'),'')+'<hr>'+
 pair('<label><input disabled type="checkbox">Utiliser filigrane</label>',option)+
 pair('<label><input disabled type="checkbox">Impression En-tête/Bas de page</label>',option)+'<hr>'+
 pair(chk('save','Mode économie'),'')+
 (model.secure?pair('Impression sécurisée',action('Paramètres…','security')):'')+
 pair('Administrateur',option)+pair('Authentification de l’utilisateur',option)+'<hr>'+
 '<div style="text-align:right">'+disabled('Autres options d’impression…')+'</div>'
}
function draw(){
 const pref=context==='prefs';
 $('window').innerHTML=title((pref?'Options d’impression ':'Propriétés de ')+cn())+
 '<div class="banner"><span class="logo">brother</span><b>'+model.id+'</b><span class="sol"><i>S</i>Brother<br>Solutions Center</span></div>'+
 '<div class="columns"><aside><div id="info">'+summary()+'</div><div class="grow"></div>'+disabled('Ajouter un profil…')+disabled('Assistance…')+'</aside>'+
 '<div><div class="tabs" role="tablist"><button role="tab" id="basic" aria-selected="'+(tab==='basic')+'">Élémentaire</button><button role="tab" id="advanced" aria-selected="'+(tab==='advanced')+'">Avancé</button>'+disabled('Profils d’impression')+'</div>'+
 '<div class="pane" role="tabpanel" aria-labelledby="'+tab+'">'+(tab==='basic'?basic():advanced())+'<div class="grow"></div>'+action('Défaut','reset',false,'reset')+'</div></div>'+
 '<div class="foot">'+action('OK','ok',false,'primary')+action('Annuler','cancel')+(pref?action('Appliquer','apply',!dirty):'')+disabled('Aide')+'</div></div>';
}
function update(){
 dirty=true;
 if($('apply'))$('apply').disabled=false;
 $('info').innerHTML=summary();
}
function changed(el){
 const k=el.dataset.field;if(!k)return;
 if(el.type==='number'&&!el.validity.valid||el.type==='number'&&!el.value){el.value=draft[k];return}
 draft[k]=el.type==='checkbox'?el.checked:el.type==='number'?Number(el.value):el.value;
 if(k==='mode')modeChanged=true;
 if(k==='orientation')draft.edge=0;
 reconcile(draft,model,k);
 if(draft.copies===1)draft.collate=false;
 update();
 if(['copies','media','paper','scale','multi','duplex','fit'].includes(k)){
  const focus=el.matches(':focus'),pos=$('window').parentNode.scrollTop;
  const neo=doc.createElement('template');neo.innerHTML=(tab==='basic'?basic():advanced());
  const pane=shadow.querySelector('.pane');while(pane.firstChild&&!pane.firstChild.classList?.contains('grow'))pane.firstChild.remove();pane.prepend(neo.content);
  if(focus)(el.type==='radio'?shadow.querySelector('input[name="'+k+'"]:checked'):$(k))?.focus({preventScroll:true});
  $('window').parentNode.scrollTop=pos;
 }else if(k==='mode')el.parentNode.classList.toggle('mono',draft.mode==='Mono')
}
function pop(t,content,act){
 const m=$('modal');m.innerHTML=title(t,'dismiss')+'<div class="popup">'+content+'<div role="alert" class="warn" id="warning"></div><div class="actions">'+action('OK',act,false,'primary')+action('Annuler','dismiss2')+'</div></div>';m.showModal()
}
function dismiss(){validInBox=false;const m=$('modal');m.querySelectorAll('input').forEach(e=>e.value='');m.close();m.replaceChildren();if(prompt)cancel()}
function secure(atSend=false){
 const active=atSend||draft.secure;
 validInBox=!atSend&&context==='job'&&draft.secure&&draftCredential;
 if(!atSend&&context==='prefs'){
  pop('Paramètres d’impression sécurisée','<label><input id="protect" type="checkbox" '+(active?'checked':'')+'>Impression sécurisée</label>','validatePIN');
  $('protect').focus();return
 }
 pop('Paramètres d’impression sécurisée','<label><input id="protect" type="checkbox" '+(active?'checked ':'')+(atSend?'disabled':'')+'>Impression sécurisée</label><fieldset id="secureFields" '+(active?'':'disabled')+'>'+
 row('Mot de passe','<input type="password" aria-label="Mot de passe" inputmode="numeric" id="pin" maxlength="4" autocomplete="new-password">')+
 row('Confirmer le mot de passe','<input type="password" aria-label="Confirmer le mot de passe" inputmode="numeric" id="repeat" maxlength="4" autocomplete="new-password">')+
 '<hr>'+row('Nom d’utilisateur','<input id="username" aria-label="Nom d’utilisateur" autocomplete="off" maxlength="30" value="'+safe(atSend?ticket.user||'':draft.user||'')+'">')+
 row('Nom de la tâche','<input id="jobname" aria-label="Nom de la tâche" autocomplete="off" maxlength="30" value="'+safe(atSend?ticket.name||'':draft.name||'')+'">')+'</fieldset>',atSend?'validateSend':'validatePIN');
 if(validInBox){$('pin').placeholder=$('repeat').placeholder='••••'}
 if(active)$('pin').focus();else $('protect').focus();

}
function validate(atSend){
 const d=atSend?ticket:draft,locked=$('protect').checked;
 if(locked&&context==='job'){
 const p=$('pin').value,c=$('repeat').value;
 if(!p&&!c&&validInBox){}
 else if(!/^\d{4}$/.test(p)){$('warning').textContent='Le mot de passe doit comporter quatre chiffres.';$('pin').focus();return}
 else if(c!==p){$('warning').textContent='Les mots de passe ne correspondent pas.';$('repeat').focus();return}
 }
 if(!locked)pin='';
 else if(context==='job'&&!validInBox)pin=$('pin').value;
 d.secure=locked;
 if(context==='job'&&locked){d.user=$('username').value;d.name=$('jobname').value}else{delete d.user;delete d.name}
 if(atSend){accept();return}
 dismiss();
 draftCredential=locked&&context==='job';update()
}
function binding(){
 const d=draft,land=d.orientation==='Paysage';
 const choices=edgeNames(d).map((t,i)=>{
 const edge=land?[2,3,0,1][i]:i;
 return '<label><svg viewBox="0 0 62 70" width="51" height="65"><g transform="'+(land?'translate(1 13) scale(1.25 .72)':'translate(7 3)')+'"><rect x="1" y="1" width="46" height="62" fill="white" stroke="#687485"/><path stroke="#717c91" stroke-width="2" d="M10 19H37M10 25H34M10 31H39M10 37H38M10 43H31"/><path d="'+['M4 1V63','M44 1V63','M1 4H47','M1 60H47'][edge]+'" stroke="#1268bc" stroke-width="4" stroke-dasharray="4 2"/></g></svg><input name="edge" type="radio" value="'+i+'" '+(i===d.edge?'checked':'')+'>'+t+'</label>'
 }).join('');
 pop('Paramètres recto verso','<fieldset><legend>Type de recto verso</legend><div class="choices">'+choices+'</div></fieldset><label><input type="checkbox" id="shift" '+(d.offset?'checked':'')+'>Marge de reliure</label><div class="line" style="margin-top:8px"><input aria-label="Marge de reliure" type="number" min="0" max="30" id="offset" value="'+d.offset+'" class="sm" '+(d.offset?'':'disabled')+'> mm</div>','bindOK')
}
function activate(id){
 if(!id)return;
 switch(id){
 case 'closeWin':case 'cancel':cancel();break;
 case 'basic':case 'advanced':tab=id;draw();$(id).focus({preventScroll:true});break;
 case 'security':secure();break;
 case 'validatePIN':case 'validateSend':validate(id==='validateSend');break;
 case 'dismiss':case 'dismiss2':dismiss();break;
 case 'binding':binding();break;
 case 'bindOK':
  if($('shift').checked&&(!$('offset').value||!$('offset').validity.valid)){$('warning').textContent='Marge de reliure incorrecte.';return}
  draft.edge=Number(shadow.querySelector('input[name=edge]:checked').value);draft.offset=$('shift').checked?Number($('offset').value):0;dismiss();update();break;
 case 'ok':case 'apply':accept(id==='apply');break;
 case 'reset':pin='';draft=defaults(model);modeChanged=context==='job'&&model.color;draftCredential=false;dirty=true;draw();break;
 }
}
shadow.addEventListener('click',e=>{const b=e.target.closest('button');if(b&&!b.disabled)activate(b.id)});
shadow.addEventListener('input',e=>{
 if(e.target.matches('#pin,#repeat')){validInBox=false; $('pin').placeholder=$('repeat').placeholder='';$('warning').textContent=''; }
});
shadow.addEventListener('change',e=>{
 const el=e.target;
 if(el.id==='protect'){
  validInBox=false;
  if(!$('secureFields'))return;
  $('pin').placeholder=$('repeat').placeholder='';
  $('secureFields').disabled=!el.checked;$('warning').textContent='';
 if(el.checked)$('pin').focus();else{$('pin').value='';$('repeat').value=''}
 }else if(el.id==='shift')$('offset').disabled=!el.checked;
 else changed(el)
});
$('modal').addEventListener('cancel',e=>{e.preventDefault();dismiss()});
shadow.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!$('modal').open){
  e.preventDefault();cancel()
 }
 if(e.key==='Enter'&&e.target.matches('input:not([type=checkbox],[type=radio])')){
 e.preventDefault();e.target.blur();if($('modal').open)$('modal').querySelector('.primary').click();else $('ok')?.click()
 }
 if(e.target.matches('[role=tab]')&&['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();activate(tab==='basic'?'advanced':'basic')}
});

 $('driver').addEventListener('cancel',e=>{e.preventDefault();cancel()});
 if(prompt)secure(true);
 else{draw();$('driver').showModal()}
}
