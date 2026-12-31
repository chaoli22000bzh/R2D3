import {confirmC2} from "./c2-modal-v1.js?v=1.0.0";
/* Outlook UI shared component v0.9.5. Display and actions only; no transport or validation rules. */
export function mountOutlook(host, options = {}) {
  if (!(host instanceof HTMLElement)) throw new TypeError('Outlook: host missing');
  const callbacks = options.callbacks || {};
  // When R2D3 owns the mailbox, only update({messages}) may change message lists.
  const externalMessageStore = options.messageStore === 'external';
  const account = Object.assign({email:'contact@atelier-kerwen.fr',type:'imap',incomingHost:'imap.entreprise.fr',incomingPort:'993',incomingSecurity:'ssl',outgoingHost:'smtp.entreprise.fr',outgoingPort:'587',outgoingSecurity:'starttls',username:'contact@atelier-kerwen.fr',password:''},options.account || {});
  // Legacy username/password remain accepted for existing callers.
  account.incomingUsername ??= account.username;
  account.incomingPassword ??= account.password;
  account.outgoingUsername ??= account.incomingUsername;
  account.outgoingPassword ??= account.incomingPassword;
  account.smtpAuthMode ??= 'same';
  const normalize=(a,i)=>({ ...account,...a,id:a.id||'acct-'+(i+1),incomingUsername:a.incomingUsername??a.username??a.email??'',incomingPassword:a.incomingPassword??a.password??'',smtpAuthMode:a.smtpAuthMode||'same' });
  const accounts=(Array.isArray(options.accounts)?options.accounts:options.account?[options.account]:[account]).map(normalize);
  const blank=()=>({id:null,email:'',type:'imap',incomingHost:'',incomingPort:'993',incomingSecurity:'ssl',outgoingHost:'',outgoingPort:'587',outgoingSecurity:'starttls',incomingUsername:'',incomingPassword:'',outgoingUsername:'',outgoingPassword:'',smtpAuthMode:'same',username:'',password:''});
  const state = {view:'mail',folder:'inbox',configOpen:false,composeOpen:false,accountMenuOpen:false,mobileFoldersOpen:false,accounts,activeId:accounts[0]?.id||null,account:accounts[0]||blank(),adding:accounts.length===0,messages:(options.messages||[]).map(x=>({...x,accountId:x.accountId||accounts[0]?.id||'acct-1'})),selected:null,result:null,accountNotice:null,testing:false,testSeq:0,sending:false,sendSeq:0,compose:{fromAccountId:accounts[0]?.id||null,to:'',subject:'',body:''},draftId:null,settingsTab:'accounts',deleteConfirm:false,contacts:(options.contacts||[]).map(x=>({...x})),calendarItems:(options.calendarItems||[{title:'Réunion équipe',day:1,time:'09:30'},{title:'Suivi SAV',day:3,time:'14:00',shared:true}]).map(x=>({...x}))};
  const copyAttachments = value => Array.isArray(value)?value.map(a=>({name:a.name,...(a.type===undefined?{}:{type:a.type}),...(a.size===undefined?{}:{size:a.size})})):[];
  const validAttachments = value => value===undefined || (Array.isArray(value)&&value.length<=100&&value.every(a=>a&&typeof a==="object"&&!Array.isArray(a)&&Object.keys(a).every(k=>["name","type","size"].includes(k))&&typeof a.name==="string"&&a.name.trim()&&a.name.length<=255&&!/[\\/\x00-\x1f]/.test(a.name)&&(a.type===undefined||typeof a.type==="string"&&a.type.length<=100)&&(a.size===undefined||Number.isSafeInteger(a.size)&&a.size>=0)));
  let attachmentChoices=null;
  let attachmentPreview=null;
  let accountNoticeTimer=null;
  let destroyed=false;
  const initialProjection=options.projection;
  if(initialProjection?.compose?.open){state.compose={...state.compose,...initialProjection.compose.fields};state.composeOpen=true;state.draftId=initialProjection.compose.draftId??null;}
  function getProjection(){captureCompose();return structuredClone({accounts:state.accounts,drafts:state.messages.filter(m=>m.folder==='drafts'&&m.localDraft),contacts:knownContacts(),calendar:state.calendarItems,compose:state.composeOpen?{open:true,fields:state.compose,draftId:state.draftId}:null});}
  function notifyProjection(){if(!destroyed&&typeof callbacks.onProjectionChange==='function')callbacks.onProjectionChange(getProjection());}
  function clearAccountNotice(){
    if(accountNoticeTimer!==null){clearTimeout(accountNoticeTimer);accountNoticeTimer=null;}
    state.accountNotice=null;
  }
  function showAccountNotice(message){
    clearAccountNotice();
    state.accountNotice=message;
    accountNoticeTimer=setTimeout(()=>{
      accountNoticeTimer=null;
      if(destroyed)return;
      state.accountNotice=null;
      // Retirer uniquement la notification pour ne pas reconstruire
      // Outlook pendant une saisie ou une autre interaction.
      root.querySelector('.ou-account-notice')?.remove();
    },4000);
  }
  const avatar={photoUrl:options.avatar?.photoUrl||'',initials:options.avatar?.initials||'',fallbackUrl:options.avatar?.fallbackUrl??new URL('./assets/pepette.webp',import.meta.url).href,alt:options.avatar?.alt||'Pépette'};
  function avatarHtml(){const src=avatar.photoUrl||(!avatar.initials?avatar.fallbackUrl:'');return src?`<img class="ou-avatar-photo" src="${esc(src)}" alt="${esc(avatar.alt)}">`:esc(avatar.initials||'');}
  // R2D3 identifies mailboxes with accountEmail; legacy UI callers may use accountId.
  const normEmail=v=>String(v||'').trim().toLowerCase();
  const belongsTo=(m,a)=>!!a&&(m.accountEmail!=null?normEmail(m.accountEmail)===normEmail(a.email):m.accountId===a.id);
  const activeAccount=()=>state.accounts.find(a=>a.id===state.activeId)||null;
  const root=document.createElement('div');root.className='ou-app';host.replaceChildren(root);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const emit=(name,data)=>{if(typeof callbacks[name]==='function') return callbacks[name](data);};
  function attachmentList(items,compose=false){
    return items?.length?`<div class="ou-attachments" aria-label="Pièces jointes">${items.map((a,i)=>`<span class="ou-attachment"><button type="button" class="ou-secondary" data-action="${compose?'preview-draft-attachment':'preview-attachment'}" data-index="${i}">📎 ${esc(a.name)}</button>${compose?`<button type="button" data-action="remove-attachment" data-index="${i}" aria-label="Retirer ${esc(a.name)}" ${state.sending?'disabled':''}>×</button>`:''}</span>`).join('')}</div>`:'';
  }
  function attachmentPicker(){
    if(!attachmentChoices)return '';
    return `<div class="ou-attachment-picker"><label for="ou-attachment-file">Fichier de l'ordinateur simulé</label><select id="ou-attachment-file">${attachmentChoices.map((a,i)=>`<option value="${i}">${esc(a.label||a.name)}</option>`).join('')}</select><button type="button" class="ou-secondary" data-action="confirm-attachment" ${attachmentChoices.length?'':'disabled'}>Joindre</button><button type="button" class="ou-secondary" data-action="cancel-attachment">Annuler</button>${attachmentChoices.length?'':'<p>Aucun fichier accessible.</p>'}</div>`;
  }
  function previewHtml(){
    return attachmentPreview?`<div class="ou-attachment-preview" role="dialog" aria-label="Aperçu de la pièce jointe"><h3>${esc(attachmentPreview.name)}</h3><p>Document fictif de simulation</p>${attachmentPreview.type==='application/pdf'||/\.pdf$/i.test(attachmentPreview.name)?'<div class="ou-preview-paper"><strong>Document numérisé</strong><p>Exemple de document pédagogique.</p><hr><hr><hr></div>':''}<button type="button" class="ou-secondary" data-action="close-attachment-preview">Fermer</button></div>`:'';
  }
  function render(){
    root.classList.toggle('ou-mobile-folders-open',state.mobileFoldersOpen);
    root.classList.toggle('ou-mobile-reading-open',state.view==='mail'&&!!state.selected&&state.folder!=='drafts');
    root.innerHTML=`<div class="ou-top"><div class="ou-waffle" aria-hidden="true">▦</div><strong>Outlook</strong><div class="ou-search" aria-label="Rechercher">⌕ &nbsp; Rechercher</div><button class="ou-gear" data-action="settings" title="Paramètres" aria-label="Paramètres"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 2.7a2 2 0 0 1 2 1.8l.18 1.2a7 7 0 0 1 1.55.9l1.16-.46a2 2 0 0 1 2.5.88l.55.95a2 2 0 0 1-.46 2.61l-.97.76a7 7 0 0 1 0 1.8l.97.76a2 2 0 0 1 .46 2.61l-.55.95a2 2 0 0 1-2.5.88l-1.16-.46a7 7 0 0 1-1.55.9l-.18 1.2a2 2 0 0 1-2 1.8h-1.1a2 2 0 0 1-2-1.8l-.18-1.2a7 7 0 0 1-1.55-.9l-1.16.46a2 2 0 0 1-2.5-.88l-.55-.95a2 2 0 0 1 .46-2.61l.97-.76a7 7 0 0 1 0-1.8l-.97-.76a2 2 0 0 1-.46-2.61l.55-.95a2 2 0 0 1 2.5-.88l1.16.46a7 7 0 0 1 1.55-.9l.18-1.2a2 2 0 0 1 2-1.8z"/><circle cx="11.45" cy="12" r="3.05"/></svg></button><div class="ou-avatar" title="Compte">${avatarHtml()}</div></div>
    ${state.accountNotice?`<div class="ou-account-notice" role="status" aria-live="polite"><span>✓ ${esc(state.accountNotice)}</span><button type="button" data-action="dismiss-account-notice" aria-label="Masquer la confirmation">×</button></div>`:''}
    <div class="ou-shell"><nav class="ou-rail" aria-label="Applications"><button data-view="mail" class="${state.view==='mail'?'current':''}" title="Courrier" aria-label="Courrier">✉</button><button data-view="calendar" class="${state.view==='calendar'?'current':''}" title="Calendrier" aria-label="Calendrier">▦</button><button data-view="people" class="${state.view==='people'?'current':''}" title="Personnes" aria-label="Personnes">♙</button></nav>
    ${state.view==='mail'?mailHtml():state.view==='calendar'?calendarHtml():peopleHtml()}</div>
    ${state.configOpen?settingsHtml():''}${state.composeOpen?composeHtml():''}${previewHtml()}`;
    notifyProjection();
  }
  // Format a stored timestamp using the student's computer clock and local timezone.
  // Legacy pedagogical labels remain readable until their scenarios are migrated.
  function displayMailDate(value){
    if(!value)return '';
    if(value==='Brouillon')return value;
    if(typeof value!=='string'&&typeof value!=='number'&&!(value instanceof Date))return '';
    const raw=String(value);
    if(!/^\d{4}-\d{2}-\d{2}T/.test(raw)&&typeof value==='string')return value;
    const at=new Date(value);
    if(Number.isNaN(at.getTime()))return raw;
    const now=new Date();
    const midnight=new Date(now.getFullYear(),now.getMonth(),now.getDate());
    const yesterday=new Date(now.getFullYear(),now.getMonth(),now.getDate()-1);
    const mailDay=new Date(at.getFullYear(),at.getMonth(),at.getDate());
    const time=at.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
    if(mailDay.getTime()===midnight.getTime())return 'Aujourd’hui à '+time;
    if(mailDay.getTime()===yesterday.getTime())return 'Hier à '+time;
    return at.toLocaleDateString('fr-FR',{day:'2-digit',month:'2-digit',year:'numeric'})+' à '+time;
  }
  function mailHtml(){
    const folders=[['inbox','Boîte de réception'],['sent','Éléments envoyés'],['drafts','Brouillons'],['deleted','Éléments supprimés']];
    const shown=state.messages.filter(m=>(m.folder||'inbox')===state.folder&&belongsTo(m,activeAccount()));
    const selected=shown.find(m=>m.id===state.selected);
    return `<aside class="ou-folders"><button class="ou-new" data-action="compose">✎ &nbsp; Nouveau courrier</button><div class="ou-folder-title">Comptes de messagerie</div>${state.accounts.map(a=>`<div class="ou-mail-account"><div class="ou-mail-account-name" title="${esc(a.email)}">${esc(a.email)}</div>${folders.map(f=>`<button type="button" class="ou-folder ${a.id===state.activeId&&state.folder===f[0]?'selected':''}" data-account-folder="${esc(a.id)}" data-target-folder="${f[0]}"><span>▤</span><span class="ou-folder-label">${f[1]}</span><small>${f[0]==='inbox'?(state.messages.filter(m=>(m.folder||'inbox')==='inbox'&&belongsTo(m,a)&&m.read===false).length||''):f[0]==='drafts'?(state.messages.filter(m=>m.folder==='drafts'&&belongsTo(m,a)).length||''):f[0]==='sent'?(state.messages.filter(m=>m.folder==='sent'&&belongsTo(m,a)&&m.read===false).length||''):''}</small></button>`).join('')}</div>`).join('')||'<p class="ou-empty">Aucun compte configuré.</p>'}</aside>
    <section class="ou-list"><div class="ou-list-title"><button type="button" class="ou-mobile-folders-toggle" data-action="mobile-folders" aria-expanded="${state.mobileFoldersOpen}" aria-label="Choisir un compte ou un dossier">☰ &nbsp; Dossiers</button><div class="ou-list-heading"><b>${esc(folders.find(f=>f[0]===state.folder)?.[1])}</b><span class="ou-mobile-current">${esc(activeAccount()?.email||'')}</span></div>${state.folder==='deleted'&&shown.length?'<button type="button" class="ou-danger" data-action="empty-trash">Vider</button>':'<small class="ou-desktop-filter">Filtrer &nbsp;⌄</small>'}</div>${shown.map(m=>`<button class="ou-message ${selected?.id===m.id?'active':''} ${m.read===false?'ou-unread':''}" data-message="${esc(m.id)}"><span class="ou-initial">${esc((m.from||'?').slice(0,1).toUpperCase())}</span><span class="ou-msg-summary"><strong>${esc(m.from)}</strong><b>${m.attachments?.length?'<span aria-label="Pièce jointe">📎 </span>':''}${esc(m.subject)}</b><small>${esc((m.body||'').replace(/\s+/g,' ').slice(0,95))}</small></span><time>${esc(displayMailDate(m.date))}</time></button>`).join('')||'<p class="ou-empty">Aucun message.</p>'}</section>
    <article class="ou-reading">${selected?`<button type="button" class="ou-mobile-back" data-action="mobile-back">← &nbsp; Messages</button><h2>${esc(selected.subject)}</h2><div class="ou-from"><div class="ou-initial">${esc((selected.from||'?').slice(0,1).toUpperCase())}</div><div><b>${esc(selected.from)}</b><small>À : ${esc(selected.to||state.account.email)}</small></div></div>${attachmentList(selected.attachments)}<div class="ou-letter">${esc(selected.body||'').replace(/\n/g,'<br>')}</div><div class="ou-reading-actions">${selected.folder==='deleted'?'<button class="ou-reply" data-action="restore-message">Restaurer</button><button class="ou-danger" data-action="purge-message">Supprimer définitivement</button>':'<button class="ou-reply" data-action="reply">↶ &nbsp; Répondre</button><button class="ou-reply" data-action="forward">↪ &nbsp; Transférer</button><button class="ou-reply" data-action="delete-message">Supprimer</button>'}</div>`:'<div class="ou-placeholder">Sélectionnez un élément pour le lire.</div>'}</article>`;
  }
  function calendarHtml(){const days=['lun.','mar.','mer.','jeu.','ven.'];return `<aside class="ou-folders"><div class="ou-folder-title">Calendriers</div><label class="ou-check"><input type="checkbox" checked disabled> Mon calendrier</label><label class="ou-check"><input type="checkbox" checked disabled> Équipe SAV</label></aside><section class="ou-other"><div class="ou-headline"><h2>Calendrier</h2><span>Semaine</span></div><div class="ou-cal">${days.map(d=>`<div>${d}</div>`).join('')}${days.map((_,day)=>`<section>${state.calendarItems.filter(x=>Number(x.day)===day).map(x=>`<span class="${x.shared?'shared':''}">${esc(x.title)}<br>${esc(x.time||x.start||'')}</span>`).join('')}</section>`).join('')}</div></section>`;}
  function peopleHtml(){return `<aside class="ou-folders"><div class="ou-folder-title">Contacts</div><div class="ou-folder selected">Vos contacts</div><div class="ou-folder">Annuaire</div></aside><section class="ou-other"><div class="ou-headline"><h2>Personnes</h2></div>${knownContacts().map(c=>`<div class="ou-person"><div class="ou-initial">${esc((c.name||'?').slice(0,1))}</div><div><b>${esc(c.name)}</b><small>${esc(c.email)}</small></div></div>`).join('')}</section>`;}
  function settingsHtml(){
 const a=state.account,m365=a.type==='m365';
 const field=(label,name,type='text')=>`<label class="ou-field">${label}<input name="${name}" type="${type}" value="${esc(a[name])}" autocomplete="off"></label>`;
 const select=(label,name,items)=>`<label class="ou-field">${label}<select name="${name}">${items.map(([v,t])=>`<option value="${v}" ${a[name]===v?'selected':''}>${t}</option>`).join('')}</select></label>`;
 const security=[['none','Aucune'],['ssl','SSL/TLS'],['starttls','STARTTLS']];
 const portHint='<p class="ou-port-hint">Ports proposés automatiquement. Vous pouvez les modifier selon votre serveur.</p>';
 return `<div class="ou-shade" data-action="close-settings"></div><section class="ou-settings" role="dialog" aria-label="Paramètres Outlook" aria-modal="true"><header><h2>Paramètres</h2><button type="button" data-action="close-settings" aria-label="Fermer les paramètres">×</button></header>${(state.settingsTab==='accounts'||state.settingsTab==='backup')&&state.result?.message?`<div class="ou-settings-feedback ${state.result?.success===true?'ou-result-success':state.result?.success===false?'ou-result-error':''}" role="status" aria-live="polite">${esc(state.result.message)}</div>`:''}<div class="ou-settings-frame"><nav class="ou-settings-nav" aria-label="Paramètres"><div class="ou-settings-nav-section">Comptes</div><button type="button" data-settings-tab="accounts" class="ou-settings-nav-item ${state.settingsTab==='accounts'?'ou-settings-nav-active':''}">Vos comptes</button><div class="ou-settings-nav-section">Fichiers</div><button type="button" data-settings-tab="backup" class="ou-settings-nav-item ${state.settingsTab==='backup'?'ou-settings-nav-active':''}">Importer / Exporter</button></nav><div class="ou-setting-body">${state.settingsTab==='backup'?backupHtml():`<h3>Vos comptes</h3><div class="ou-account-list">${state.accounts.map(x=>`<button type="button" data-account="${esc(x.id)}" class="ou-account-choice ${x.id===state.activeId&&!state.adding?'selected':''}">✉ &nbsp; ${esc(x.email)}</button>`).join('')}<button type="button" data-action="add-account" class="ou-account-add">＋ Ajouter un compte</button></div><div class="ou-account-identity"><span class="ou-account-symbol">✉</span><div><b>${esc(a.email||'Nouveau compte')}</b><small>${m365?'Microsoft 365':a.type==='pop3'?'POP3':'IMAP'}</small></div></div><div class="ou-account-management">${!state.adding&&state.activeId?'<button type="button" class="ou-danger" data-action="delete-account">Supprimer ce compte</button>':''}</div>${state.deleteConfirm?`<div class="ou-warning" role="alert"><b>Supprimer ${esc(state.account.email)} de cet Outlook ?</b><p>Les messages locaux de ce compte seront retirés. Cette opération ne supprime pas la boîte aux lettres hébergée. Les sauvegardes déjà exportées ne sont pas affectées.</p><div class="ou-actions"><button type="button" class="ou-danger" data-action="confirm-delete">Confirmer la suppression</button><button type="button" data-action="cancel-delete">Annuler</button></div></div>`:''}<form id="ou-account"><h4>${state.adding?'Ajouter un compte':'Paramètres du compte'}</h4>${field('Adresse e-mail','email')}${select('Type de compte','type',[['pop3','POP3'],['imap','IMAP'],['m365','Microsoft 365']])}${m365?`<div class="ou-info">Se connecter à un compte professionnel ou scolaire</div><h4 class="ou-subheading">Informations de connexion</h4>${field('Nom d’utilisateur','username')}${field('Mot de passe','password','password')}`:`<h4 class="ou-subheading">Courrier entrant (${a.type==='pop3'?'POP3':'IMAP'})</h4>${field('Serveur','incomingHost')}<div class="ou-fields">${field('Port','incomingPort')}${select('Méthode de chiffrement','incomingSecurity',security)}</div>${field('Nom d’utilisateur entrant','incomingUsername')}${field('Mot de passe entrant','incomingPassword','password')}<h4 class="ou-subheading">Courrier sortant (SMTP)</h4>${field('Serveur','outgoingHost')}<div class="ou-fields">${field('Port','outgoingPort')}${select('Méthode de chiffrement','outgoingSecurity',security)}</div>${portHint}${select('Authentification SMTP','smtpAuthMode',[['same','Utiliser les identifiants du serveur entrant'],['separate','Utiliser des identifiants différents']])}${a.smtpAuthMode==='separate'?`${field('Nom d’utilisateur SMTP','outgoingUsername')}${field('Mot de passe SMTP','outgoingPassword','password')}`:''}`}<div class="ou-actions"><button class="ou-primary" type="submit" ${state.testing?'disabled':''}>${state.testing?'Vérification…':state.adding?'Ajouter le compte':'Enregistrer et vérifier'}</button></div></form>`}</div></div></section>`;
}

  function backupHtml(){return `<h3>Importer ou exporter</h3><div class="ou-info">Archive pédagogique au format JSON, inspirée des sauvegardes PST. Ce fichier n'est pas compatible avec Microsoft Outlook. En mode R2D3, l'export est une copie pédagogique ; la restauration du moteur s'effectue séparément.</div><section class="ou-backup-section"><h4>Exporter les données</h4><p>Courriels (avec leur état de lecture), contacts et rendez-vous. Les mots de passe et les paramètres du compte ne sont jamais exportés.</p><label class="ou-field">Compte à sauvegarder<select id="ou-backup-account">${state.accounts.map(a=>`<option value="${esc(a.id)}" ${a.id===state.activeId?'selected':''}>${esc(a.email)}</option>`).join('')}</select></label><button type="button" class="ou-primary" data-action="export-backup" ${state.accounts.length?'':'disabled'}>Exporter les données</button></section><section class="ou-backup-section"><h4>Importer les données</h4><p>Sélectionnez une archive de messagerie. Les courriels sont ajoutés au compte correspondant, sans supprimer ceux qui sont déjà présents.</p><label class="ou-field">Compte de destination<select id="ou-restore-account">${state.accounts.map(a=>`<option value="${esc(a.id)}" ${a.id===state.activeId?'selected':''}>${esc(a.email)}</option>`).join('')}</select></label><label class="ou-field">Fichier de sauvegarde<input type="file" id="ou-import-file" accept=".json,application/json" ${state.accounts.length?'':'disabled'}></label><button type="button" class="ou-primary" data-action="import-backup" ${state.accounts.length?'':'disabled'}>Importer les données</button></section>`;}
  function makeArchive(id){const a=state.accounts.find(x=>x.id===id);if(!a)throw Error('Sélectionnez un compte.');return {format:'c2-outlook-pst-training',version:1,sourceEmail:a.email,exportedAt:new Date().toISOString(),messages:state.messages.filter(m=>belongsTo(m,a)).map(({accountId,...m})=>({...m})),contacts:knownContacts(id).map(c=>({...c})),calendar:state.calendarItems.map(c=>({...c}))};}
  function downloadArchive(id){const pack=makeArchive(id);const blob=new Blob([JSON.stringify(pack,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='sauvegarde-outlook-'+pack.sourceEmail.replace(/[^a-z0-9.-]/gi,'_')+'.pst-demo.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);emit('onBackupExport',{accountId:id,sourceEmail:pack.sourceEmail,messageCount:pack.messages.length});return pack.messages.length;}
  function validateArchive(data){if(!data||data.format!=='c2-outlook-pst-training'||data.version!==1||!Array.isArray(data.messages)||!Array.isArray(data.contacts)||!Array.isArray(data.calendar)||data.messages.length>1000||data.contacts.length>1000||data.calendar.length>1000)throw Error('Fichier incompatible avec cette sauvegarde pédagogique.');for(const m of data.messages)if(!m||typeof m!=='object'||typeof m.subject!=='string'||typeof m.body!=='string'||!validAttachments(m.attachments)||!['inbox','sent','drafts','deleted'].includes(m.folder||'inbox')||(m.folder==='deleted'&&!['inbox','sent'].includes(m.originalFolder)))throw Error('La sauvegarde contient un message invalide.');for(const c of data.contacts)if(!c||typeof c.name!=='string'||typeof c.email!=='string')throw Error('La sauvegarde contient un contact invalide.');for(const c of data.calendar)if(!c||typeof c.title!=='string')throw Error('La sauvegarde contient un rendez-vous invalide.');return data;}
  async function restoreArchive(data,accountId){
    const a=state.accounts.find(x=>x.id===accountId);
    if(!a)throw Error('Sélectionnez un compte de destination.');
    const pack=validateArchive(data);
    if(String(pack.sourceEmail||'').trim().toLowerCase()!==a.email.toLowerCase())
      throw Error('Le compte de destination ne correspond pas à la sauvegarde. Configurez le compte '+String(pack.sourceEmail||'')+' avant la restauration.');
    // The engine must own restored messages when the store is external.
    let externalReport=null;
    if(externalMessageStore){
      if(typeof callbacks.onRestoreArchive!=='function')
        throw Error('Restauration indisponible : aucun gestionnaire R2D3 raccordé.');
      // Drafts belong to Outlook, not the external mail transport engine.
      const drafts=pack.messages.filter(m=>m.folder==='drafts');
      for(const m of drafts){
        if(normEmail(m.accountEmail)!==normEmail(a.email)||typeof m.to!=='string'||typeof m.from!=='string'||normEmail(m.from)!==normEmail(a.email))
          throw Error('Sauvegarde : brouillon incompatible avec le compte choisi.');
      }
      externalReport=await callbacks.onRestoreArchive({accountEmail:a.email,archive:{...pack,messages:pack.messages.filter(m=>m.folder!=='drafts')}});
      if(!externalReport||externalReport.success!==true)
        throw Error(externalReport?.message||'Restauration refusée par R2D3.');
    }
    // Re-importing the same archive must not duplicate messages.
    let fresh=[],skipped=0;
    if(externalMessageStore){
      skipped=externalReport.skipped;
      fresh=Array.from({length:externalReport.restored},()=>null);
      const identity=m=>JSON.stringify([normEmail(m.from),m.to||'',m.subject||'',m.body||'',copyAttachments(m.attachments)]);
      const existing=new Set(state.messages.filter(m=>m.folder==='drafts'&&belongsTo(m,a)).map(identity));
      const ids=new Set(state.messages.map(m=>m.id));
      for(const m of pack.messages.filter(m=>m.folder==='drafts')){
        const key=identity(m);
        if(existing.has(key)){skipped++;continue;}
        let id;do{id='draft-restored-'+Date.now()+'-'+(++state.sendSeq);}while(ids.has(id));
        ids.add(id);existing.add(key);
        const draft={id,folder:'drafts',localDraft:true,accountId:a.id,accountEmail:a.email,fromAccountId:a.id,from:a.email,to:m.to,subject:m.subject,body:m.body,date:'Brouillon',attachments:copyAttachments(m.attachments)};
        state.messages.push(draft);fresh.push(draft);
      }
    }else{
      const identity=m=>JSON.stringify([m.originalFolder||m.folder||'inbox',m.from||'',m.to||'',m.subject||'',m.body||'',m.date||'',m.attachments||[]]);
      const existing=new Set(state.messages.filter(m=>belongsTo(m,a)).map(identity));
      const token='restored-'+Date.now()+'-';
      for(let i=0;i<pack.messages.length;i++){
        const m=pack.messages[i],key=identity(m);
        if(existing.has(key))continue;
        existing.add(key);
        fresh.push({...m,id:token+i,accountId:a.id,accountEmail:a.email});
      }
      skipped=pack.messages.length-fresh.length;
      state.messages.push(...fresh);
    }
    const contactKeys=new Set(state.contacts.map(c=>c.email.toLowerCase()));
    for(const c of pack.contacts)if(!contactKeys.has(c.email.toLowerCase())){state.contacts.push({...c});contactKeys.add(c.email.toLowerCase());}
    const calendarKeys=new Set(state.calendarItems.map(c=>JSON.stringify([c.title,c.day,c.time||c.start])));
    for(const c of pack.calendar){const key=JSON.stringify([c.title,c.day,c.time||c.start]);if(!calendarKeys.has(key)){state.calendarItems.push({...c});calendarKeys.add(key);}}
    state.activeId=accountId;state.account=a;state.selected=null;state.folder='inbox';
    emit('onBackupRestore',{accountId,sourceEmail:pack.sourceEmail,messageCount:fresh.length,skippedDuplicates:skipped});
    return {restored:fresh.length,skipped};
  }
  function composeHtml(){const d=state.compose;return `<section class="ou-compose" role="dialog" aria-label="Nouveau courrier"><header><b>Nouveau courrier</b><button data-action="close-compose" aria-label="Fermer">×</button></header><form id="ou-compose-form"><div class="ou-compose-toolbar"><button type="submit" class="ou-primary" ${state.sending?'disabled':''}>➤ &nbsp; ${state.sending?'Envoi…':'Envoyer'}</button><button type="button" data-action="save-draft" class="ou-secondary">Enregistrer le brouillon</button><button type="button" data-action="discard-draft" class="ou-trash" title="Supprimer le brouillon">⌫</button></div><div class="ou-compose-row"><label for="ou-from">De</label><select id="ou-from" name="fromAccountId" aria-label="Compte expéditeur" ${state.sending?'disabled':''}>${state.accounts.map(a=>`<option value="${esc(a.id)}" ${a.id===d.fromAccountId?'selected':''}>${esc(a.email)}</option>`).join('')}</select></div><div class="ou-compose-row ou-compose-recipient-row"><label for="ou-to">À</label><div class="ou-recipient-field"><input id="ou-to" name="to" value="${esc(d.to)}" placeholder="Nom ou adresse du destinataire" autocomplete="off" aria-autocomplete="list" aria-controls="ou-contact-suggestions" aria-expanded="false" required><div id="ou-contact-suggestions" class="ou-contact-suggestions" role="listbox" aria-label="Contacts proposés" hidden></div></div></div><div class="ou-compose-row"><label for="ou-subject">Objet</label><input id="ou-subject" name="subject" value="${esc(d.subject)}" required></div>${typeof callbacks.listAttachmentFiles==='function'?`<button type="button" class="ou-secondary" data-action="choose-attachment" ${state.sending?'disabled':''}>📎 Joindre un fichier</button>`:''}${attachmentPicker()}${attachmentList(d.attachments,true)}<textarea name="body" aria-label="Corps du message" placeholder="Rédigez votre message…">${esc(d.body)}</textarea><div class="ou-result" role="status">${state.result?esc(state.result.message):''}</div></form></section>`;}
  // Usual ports are suggestions only. Existing custom server ports are preserved.
  const standardIncomingPorts=new Set(['110','143','993','995']);
  const standardOutgoingPorts=new Set(['25','465','587']);
  function defaultIncomingPort(type,security){
    if(type==='pop3')return security==='ssl'?'995':'110';
    return security==='ssl'?'993':'143';
  }
  function defaultOutgoingPort(security){return security==='ssl'?'465':security==='starttls'?'587':'25';}
  function captureAccountFields(){const form=root.querySelector('#ou-account');if(!form)return;Object.assign(state.account,Object.fromEntries(new FormData(form)));}
  function switchAccount(id){captureAccountFields();const a=state.accounts.find(x=>x.id===id);if(!a)return;if(state.composeOpen){saveDraft();state.composeOpen=false;}state.account=a;state.activeId=id;state.accountMenuOpen=false;state.adding=false;state.deleteConfirm=false;state.result=null;state.testSeq++;state.testing=false;state.selected=null;state.folder='inbox';}
  function startAccount(){captureAccountFields();state.account=blank();state.adding=true;state.deleteConfirm=false;state.result=null;state.testSeq++;state.testing=false;}
  // Carnet de contacts partagé : suggestions locales pendant la rédaction.
  // Les destinataires saisis librement restent acceptés.
  function knownContacts(accountId=null){
    const map=new Map();
    function add(email,name){
      const address=String(email||'').trim();
      if(!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(address))return;
      const key=normEmail(address);
      if(!map.has(key))map.set(key,{name:String(name||address),email:address});
      else if(name&&map.get(key).name===map.get(key).email)map.get(key).name=String(name);
    }
    function addAddress(value){
      const raw=String(value||'').trim(), match=raw.match(/^(.*?)\s*<([^<>]+)>$/);
      if(match)add(match[2],match[1].trim().replace(/^"|"$/g,''));
      else add(raw);
    }
    for(const c of state.contacts)add(c.email,c.name);
    for(const a of state.accounts)add(a.email,a.name||a.displayName);
    for(const m of state.messages){
      if(!state.accounts.some(a=>belongsTo(m,a)&&(!accountId||a.id===accountId)))continue;
      if((m.originalFolder||m.folder||'inbox')==='inbox')addAddress(m.from);
      if((m.originalFolder||m.folder)==='sent')for(const address of String(m.to||'').split(/[;,]/))addAddress(address);
    }
    return [...map.values()].sort((a,b)=>a.email.localeCompare(b.email,'fr'));
  }
  function rememberContacts(){
    const keys=new Set(state.contacts.map(c=>normEmail(c.email)));
    for(const c of knownContacts())if(!keys.has(normEmail(c.email))){state.contacts.push({...c});keys.add(normEmail(c.email));}
  }
  function contactMatches(value){
    const token=String(value||'').split(/[;,]/).pop().trim().toLocaleLowerCase('fr');
    if(!token)return [];
    return knownContacts().filter(c=>String(c.name||'').toLocaleLowerCase('fr').includes(token)||
      String(c.email||'').toLocaleLowerCase('fr').includes(token)).slice(0,8);
  }
  function hideContactSuggestions(){
    const list=root.querySelector('#ou-contact-suggestions');
    const input=root.querySelector('#ou-to');
    if(list){list.replaceChildren();list.hidden=true;}
    if(input)input.setAttribute('aria-expanded','false');
  }
  function showContactSuggestions(){
    const list=root.querySelector('#ou-contact-suggestions');
    const input=root.querySelector('#ou-to');
    if(!list||!input)return;
    const matches=contactMatches(input.value);
    list.replaceChildren();
    matches.forEach((contact,index)=>{
      const choice=document.createElement('button');
      choice.type='button';choice.className='ou-contact-suggestion';
      choice.dataset.contactEmail=contact.email;
      choice.id='ou-contact-option-'+index;
      choice.setAttribute('role','option');
      const name=document.createElement('strong'),mail=document.createElement('small');
      name.textContent=String(contact.name||contact.email);
      mail.textContent=String(contact.email||'');
      choice.append(name,mail);list.append(choice);
    });
    list.hidden=!matches.length;
    input.setAttribute('aria-expanded',String(matches.length>0));
  }
  function chooseContact(email){
    const contact=knownContacts().find(c=>normEmail(c.email)===normEmail(email));
    const input=root.querySelector('#ou-to');
    if(!contact||!input)return;
    // Remplacer uniquement la dernière adresse en cours de saisie.
    const value=input.value;
    const lastSeparator=Math.max(value.lastIndexOf(';'),value.lastIndexOf(','));
    const prefix=lastSeparator<0?'':value.slice(0,lastSeparator+1).trimEnd()+' ';
    input.value=prefix+contact.email;
    state.compose.to=input.value;
    hideContactSuggestions();
    input.focus();
  }
  root.addEventListener('input',e=>{
    if(e.target.id==='ou-to'){
      state.compose.to=e.target.value;
      showContactSuggestions();
    }
    if(e.target.form?.id==='ou-compose-form')notifyProjection();
  });
  root.addEventListener('keydown',e=>{
    if(e.target.id!=='ou-to')return;
    const list=root.querySelector('#ou-contact-suggestions');
    if(e.key==='Escape'){hideContactSuggestions();return;}
    if(e.key==='ArrowDown'&&list&&!list.hidden){
      e.preventDefault();list.querySelector('button')?.focus();
    }
  });
  root.addEventListener('keydown',e=>{
    const item=e.target.closest('.ou-contact-suggestion');
    if(!item)return;
    if(e.key==='Escape'){e.preventDefault();hideContactSuggestions();root.querySelector('#ou-to')?.focus();}
    if(e.key==='ArrowDown'){e.preventDefault();(item.nextElementSibling||item.parentElement.firstElementChild)?.focus();}
    if(e.key==='ArrowUp'){e.preventDefault();(item.previousElementSibling||root.querySelector('#ou-to'))?.focus();}
  });
  root.addEventListener('focusout',e=>{
    if(!e.target.closest('.ou-recipient-field'))return;
    // Le clic sur une suggestion déclenche d'abord son action.
    setTimeout(()=>{if(!root.querySelector('.ou-recipient-field')?.contains(document.activeElement))hideContactSuggestions();},0);
  });
  function captureCompose(){const form=root.querySelector('#ou-compose-form');if(form)state.compose={...state.compose,...Object.fromEntries(new FormData(form))};}
  function openCompose(d=null){if(state.composeOpen)saveDraft();state.compose=d?{fromAccountId:d.fromAccountId||d.accountId||state.activeId,to:d.to||'',subject:d.subject||'',body:d.body||'',attachments:copyAttachments(d.attachments)}:{fromAccountId:state.activeId,to:'',subject:'',body:'',attachments:[]};attachmentChoices=null;state.draftId=d?.id||null;state.composeOpen=true;state.result=null;}
  function saveDraft(){captureCompose();const d=state.compose;if(!d.to.trim()&&!d.subject.trim()&&!d.body.trim()&&!d.attachments?.length)return;const sender=state.accounts.find(a=>a.id===d.fromAccountId)||state.accounts.find(a=>a.id===state.activeId);if(!sender)return;let item=state.messages.find(m=>m.id===state.draftId&&m.folder==='drafts');if(!item){item={id:'draft-'+Date.now()+'-'+(++state.sendSeq),folder:'drafts',localDraft:true};state.messages.unshift(item);state.draftId=item.id;}Object.assign(item,d,{from:sender.email,accountId:sender.id,accountEmail:sender.email,date:'Brouillon'});emit('onDraftSave',{...d,id:item.id,accountId:sender.id,accountEmail:sender.email});}
  root.addEventListener('error',e=>{if(!e.target.matches('.ou-avatar-photo'))return;const img=e.target;if(avatar.initials){img.replaceWith(document.createTextNode(avatar.initials));return;}if(avatar.fallbackUrl&&img.getAttribute('src')!==avatar.fallbackUrl){img.src=avatar.fallbackUrl;return;}img.replaceWith(document.createTextNode(''));},true);
  root.addEventListener('click',async e=>{
    const suggestion=e.target.closest('.ou-contact-suggestion');
    if(suggestion){chooseContact(suggestion.dataset.contactEmail);return;}
    if(!e.target.closest('.ou-recipient-field'))hideContactSuggestions();
    const view=e.target.closest('[data-view]');if(view){state.accountMenuOpen=false;captureAccountFields();if(state.composeOpen)saveDraft();state.view=view.dataset.view;state.configOpen=false;state.composeOpen=false;render();return;}
    const accountFolder=e.target.closest('[data-account-folder]');if(accountFolder){const id=accountFolder.dataset.accountFolder;if(id!==state.activeId)switchAccount(id);else if(state.composeOpen){saveDraft();state.composeOpen=false;}state.folder=accountFolder.dataset.targetFolder;state.selected=null;state.mobileFoldersOpen=false;render();return;}
    const folder=e.target.closest('[data-folder]');if(folder){state.accountMenuOpen=false;if(state.composeOpen){saveDraft();state.composeOpen=false;}state.folder=folder.dataset.folder;state.selected=null;state.mobileFoldersOpen=false;render();return;}
    const tab=e.target.closest('[data-settings-tab]');if(tab){captureAccountFields();state.settingsTab=tab.dataset.settingsTab;state.deleteConfirm=false;state.result=null;render();return;}
    const quickAccount=e.target.closest('[data-switch-account]');if(quickAccount){switchAccount(quickAccount.dataset.switchAccount);render();return;}
    const accountChoice=e.target.closest('[data-account]');if(accountChoice){switchAccount(accountChoice.dataset.account);render();return;}
    const msg=e.target.closest('[data-message]');if(msg){state.mobileFoldersOpen=false;state.selected=msg.dataset.message;const opened=state.messages.find(m=>m.id===state.selected&&belongsTo(m,activeAccount()));if(opened&&['inbox','sent'].includes(opened.folder||'inbox')&&opened.read===false){opened.read=true;emit('onMessageRead',{id:opened.id,accountId:state.activeId,accountEmail:opened.accountEmail||activeAccount()?.email,message:{...opened}});}if(state.folder==='drafts'){const d=state.messages.find(m=>m.id===state.selected);if(d)openCompose(d);}render();return;}
    const act=e.target.closest('[data-action]');if(!act){if(state.accountMenuOpen){state.accountMenuOpen=false;render();}return;}
    const action=act.dataset.action;
    if(['delete-message','restore-message','purge-message','empty-trash'].includes(action)){
      const a=activeAccount(),m=state.messages.find(x=>x.id===state.selected&&belongsTo(x,a));
      if(!a||action!=='empty-trash'&&!m)return;
      const permanent=action==='purge-message'||action==='empty-trash';
      if(permanent&&!await confirmC2(action==='empty-trash'?'Vider définitivement les éléments supprimés de ce compte ?':'Supprimer définitivement ce courriel ?',root.ownerDocument,'Supprimer'))return;
      rememberContacts();
      const op=action==='delete-message'?'delete':action==='restore-message'?'restore':'purge';
      let result={success:true};
      if(externalMessageStore){
        result=await emit(action==='empty-trash'?'onEmptyTrash':'onMessageFolderChange',action==='empty-trash'?{accountEmail:a.email,confirmed:true}:{id:m.id,accountEmail:a.email,action:op,confirmed:permanent});
      }else if(action==='empty-trash')state.messages=state.messages.filter(x=>x.folder!=='deleted'||!belongsTo(x,a));
      else if(op==='delete'){m.originalFolder=m.folder||'inbox';m.folder='deleted';}
      else if(op==='restore'){m.folder=m.originalFolder;delete m.originalFolder;}
      else state.messages=state.messages.filter(x=>x!==m);
      if(result?.success){state.selected=null;showAccountNotice(result.message||'Opération effectuée.');}
      else showAccountNotice(result?.message||'Opération impossible.');
      render();return;
    }
    if(action==='choose-attachment'||action==='confirm-attachment'||action==='cancel-attachment'||action==='remove-attachment'||action==='preview-draft-attachment'||action==='preview-attachment'||action==='close-attachment-preview'){
      captureCompose();
      if(action==='choose-attachment'&&!state.sending){try{const files=await emit('listAttachmentFiles');attachmentChoices=(Array.isArray(files)?files:[]).filter(a=>validAttachments(copyAttachments([a])));}catch{attachmentChoices=[];}}
      if(action==='confirm-attachment'&&!state.sending){const chosen=attachmentChoices?.[Number(root.querySelector('#ou-attachment-file')?.value)];if(chosen&&state.compose.attachments.length<100)state.compose.attachments=[...state.compose.attachments,...copyAttachments([chosen])];attachmentChoices=null;}
      if(action==='cancel-attachment')attachmentChoices=null;
      if(action==='remove-attachment'&&!state.sending)state.compose.attachments=state.compose.attachments.filter((_,i)=>i!==Number(act.dataset.index));
      if(action==='preview-attachment'||action==='preview-draft-attachment'){const msg=state.messages.find(m=>m.id===state.selected&&belongsTo(m,activeAccount()));const a=(action==='preview-attachment'?msg?.attachments:state.compose.attachments)?.[Number(act.dataset.index)];if(a){
        if(action==='preview-attachment'&&callbacks.onScanPreview?.(msg.id,a.name))return;
        attachmentPreview={...a};emit('onOpenAttachment',{attachment:{...a}});
      }}
      if(action==='close-attachment-preview')attachmentPreview=null;
      render();return;
    }
    if(action==='mobile-folders'){state.mobileFoldersOpen=!state.mobileFoldersOpen;state.selected=null;render();return;}
    if(action==='mobile-back'){state.selected=null;render();return;}
    if(action==='toggle-account-menu'){if(!state.accounts.length){state.configOpen=true;state.settingsTab='accounts';state.accountMenuOpen=false;}else{state.accountMenuOpen=!state.accountMenuOpen;}render();return;}state.accountMenuOpen=false;if(action==='close-settings')captureAccountFields();
    if(action==='settings'){state.mobileFoldersOpen=false;state.configOpen=true;state.settingsTab='accounts';state.deleteConfirm=false;state.result=null;clearAccountNotice();}
    if(action==='dismiss-account-notice'){clearAccountNotice();root.querySelector('.ou-account-notice')?.remove();return;}
    if(action==='close-settings'){state.configOpen=false;state.result=null;}
    if(action==='compose'){openCompose();}
    if(action==='close-compose'){saveDraft();state.composeOpen=false;state.result=null;state.sending=false;state.sendSeq++;}
    if(action==='reply'||action==='forward'){const m=state.messages.find(x=>x.id===state.selected&&belongsTo(x,activeAccount()))||state.messages.find(x=>x.folder===state.folder&&belongsTo(x,activeAccount()));if(m){const prefix=action==='reply'?'RE: ':'TR: ';const original=m.subject||'';const subject=original.toLowerCase().startsWith(prefix.toLowerCase())?original:prefix+original;openCompose({to:action==='reply'?(m.replyTo||m.email||m.from||''):'',subject,attachments:action==='forward'?copyAttachments(m.attachments):[],body:'\n\nDe : '+(m.from||'')+'\nObjet : '+original+'\n\n'+(m.body||'')});}}
    if(action==='add-account')startAccount();
    if(action==='delete-account'){captureAccountFields();state.deleteConfirm=true;}
    if(action==='cancel-delete'){state.deleteConfirm=false;}
    if(action==='confirm-delete'){const id=state.activeId;const removed=state.accounts.find(a=>a.id===id);if(removed){state.accounts=state.accounts.filter(a=>a.id!==id);if(!externalMessageStore)state.messages=state.messages.filter(m=>!belongsTo(m,removed));state.account=state.accounts[0]||blank();state.activeId=state.accounts[0]?.id||null;state.adding=state.accounts.length===0;state.selected=null;state.folder='inbox';state.testSeq++;state.result={success:true,message:'Compte supprimé de cet Outlook. Les sauvegardes exportées sont conservées.'};emit('onAccountRemoved',{id,email:removed.email});}state.deleteConfirm=false;}
    if(action==='export-backup'){try{const id=root.querySelector('#ou-backup-account')?.value;const n=downloadArchive(id);state.result={success:true,message:n+' courriel(s) sauvegardé(s). Conservez le fichier pour la restauration.'};}catch(err){state.result={success:false,message:err.message||'Export impossible.'};}}
    if(action==='import-backup'){const file=root.querySelector('#ou-import-file')?.files?.[0];const id=root.querySelector('#ou-restore-account')?.value;if(!file){state.result={success:false,message:'Choisissez un fichier de sauvegarde.'};}else if(file.size>3000000){state.result={success:false,message:'Fichier trop volumineux pour la simulation.'};}else{try{const pack=JSON.parse(await file.text());const report=await restoreArchive(pack,id);state.result={success:true,message:report.restored+' courriel(s) restauré(s), '+report.skipped+' doublon(s) ignoré(s). Contacts et rendez-vous fusionnés.'};}catch(err){state.result={success:false,message:err instanceof SyntaxError?'Le fichier de sauvegarde est illisible.':err.message||'Restauration impossible.'};}}}
    if(action==='save-draft'){saveDraft();state.composeOpen=false;state.folder='drafts';state.selected=state.draftId;state.result=null;}
    if(action==='discard-draft'){const discardedId=state.draftId;if(discardedId)state.messages=state.messages.filter(m=>m.id!==discardedId);state.composeOpen=false;state.draftId=null;state.selected=null;state.result=null;emit('onDraftDiscard',{id:discardedId,accountId:state.activeId});}
    render();
  });
  root.addEventListener('keydown',e=>{if(e.key==='Escape'&&state.accountMenuOpen){state.accountMenuOpen=false;render();}});
  // Preserve the settings panel scroll position while rebuilding its form.
  // Status is a sticky banner: preserve the scroll position even on success.
  function renderSettingsAtCurrentPosition(){
    const previousTop=root.querySelector('.ou-settings')?.scrollTop??0;
    render();
    const next=root.querySelector('.ou-settings');
    if(next)next.scrollTop=previousTop;
  }
  root.addEventListener('submit',async e=>{
    if(e.target.id==='ou-account'){
      e.preventDefault();if(state.testing)return;
      captureAccountFields();if(state.adding&&state.accounts.some(a=>a.email.toLowerCase()===state.account.email.trim().toLowerCase())){state.result={success:false,message:'Ce compte existe déjà dans Outlook.'};renderSettingsAtCurrentPosition(true);return;}if(!state.account.email.trim()){state.result={success:false,message:'Renseignez une adresse e-mail.'};renderSettingsAtCurrentPosition(true);return;}state.testing=true;state.result={message:'Connexion en cours…'};const sequence=++state.testSeq;
      const snapshot={...state.account};renderSettingsAtCurrentPosition();
      try{const response=await emit('onTestAccount',snapshot);if(sequence!==state.testSeq)return;state.result=response&&typeof response.success==='boolean'?response:{success:false,message:'La connexion n’a pas pu être vérifiée.'};}
      catch(err){if(sequence!==state.testSeq)return;state.result={success:false,message:'La connexion n’a pas pu être établie.'};}
      if(state.adding&&state.result?.success){const created={...state.account,id:'acct-'+(Date.now())};state.accounts.push(created);state.activeId=created.id;state.account=created;state.adding=false;state.folder='inbox';emit('onAccountAdded',{...created});}
      state.testing=false;
      if(state.result?.success){
        state.configOpen=false;
        showAccountNotice('Paramètres enregistrés et vérifiés.');
        render();
      }else renderSettingsAtCurrentPosition();
    }
    if(e.target.id==='ou-compose-form'){
      e.preventDefault();if(state.sending)return;captureCompose();const message={...state.compose};const sender=state.accounts.find(a=>a.id===message.fromAccountId);if(!sender){state.result={success:false,message:'Sélectionnez un compte expéditeur valide.'};render();return;}state.sending=true;state.result={message:'Envoi en cours…'};const seq=++state.sendSeq;render();
      try{const result=await emit('onSend',{...message,accountId:sender.id,accountEmail:sender.email,from:sender.email});if(seq!==state.sendSeq)return;state.result=result||{success:false,message:'Envoi impossible.'};if(result?.success){if(state.draftId)state.messages=state.messages.filter(m=>m.id!==state.draftId);if(!externalMessageStore){state.messages.unshift({id:'sent-'+seq,folder:'sent',from:sender.email,accountId:sender.id,accountEmail:sender.email,...message,read:false,date:new Date().toISOString()});
          if(result.delivered===true){
            const recipients=String(message.to||'').split(/[;,]/).map(x=>x.trim().toLowerCase());
            for(const recipient of recipients){
              const destination=state.accounts.find(a=>a.email.toLowerCase()===recipient);
              if(destination)state.messages.unshift({id:'inbox-'+seq+'-'+destination.id,folder:'inbox',from:sender.email,to:destination.email,accountId:destination.id,subject:message.subject,body:message.body,attachments:copyAttachments(message.attachments),date:new Date().toISOString(),read:false});
            }
          }
          } // Local delivery is disabled when the engine manages messages.
          state.composeOpen=false;state.account=sender;state.activeId=sender.id;state.folder='sent';state.selected=null;state.draftId=null;state.result=null;}}
      catch(err){state.result={success:false,message:'Le message n’a pas pu être envoyé.'};}
      state.sending=false;render();
    }
  });
  root.addEventListener('change',e=>{
    if(e.target.form?.id==='ou-account'){captureAccountFields();state.testSeq++;state.testing=false;if(['type','smtpAuthMode','incomingSecurity','outgoingSecurity'].includes(e.target.name)){if(['type','incomingSecurity'].includes(e.target.name)&&['pop3','imap'].includes(state.account.type)&&(!state.account.incomingPort.trim()||standardIncomingPorts.has(state.account.incomingPort.trim())))state.account.incomingPort=defaultIncomingPort(state.account.type,state.account.incomingSecurity);if(e.target.name==='outgoingSecurity'&&(!state.account.outgoingPort.trim()||standardOutgoingPorts.has(state.account.outgoingPort.trim())))state.account.outgoingPort=defaultOutgoingPort(state.account.outgoingSecurity);state.result=null;renderSettingsAtCurrentPosition();}else if(state.result){state.result=null;const status=root.querySelector('.ou-result');if(status){status.textContent='';status.className='ou-result';}}}
  });
  function update(patch={}){captureCompose();if(patch.avatar)Object.assign(avatar,patch.avatar);if(patch.account){state.testSeq++;state.testing=false;}if(patch.account)state.account={...state.account,...patch.account};if(patch.messages){rememberContacts();const localDrafts=externalMessageStore?state.messages.filter(m=>m.folder==='drafts'&&m.localDraft):[];const external=patch.messages.map(x=>({...x}));const ids=new Set(external.map(m=>m.id));state.messages=external.concat(localDrafts.filter(m=>!ids.has(m.id)));}if(patch.result)state.result=patch.result;render();}
  render();return {update,getProjection,destroy(){destroyed=true;clearAccountNotice();root.remove()},getAccount(){return {...state.account}},getAccounts(){return state.accounts.map(a=>({...a}))},getMessages(){return state.messages.map(m=>({...m}))},getContacts(){return knownContacts().map(c=>({...c}))},getCalendarItems(){return state.calendarItems.map(c=>({...c}))}};
}
