import {confirmC2} from "./c2-modal-v1.js?v=1.0.0";
import {statuses,priority,ticketDialogue} from './d3-core-v1.js';
const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n};
const priorities=['Non déterminée','Faible','Moyenne','Élevée'];
export function mountD3(root,{core,adapters,observe,getContext,prioritySort=false,allowImpossible=false,allowN2Finish=false,canAct=()=>true,mountEditor,onNavigate,saveMessageDraft,initialTicketId=null,initialAssigneeId=null,canOpenDiagnostic=()=>false,onOpenDiagnostic}){
 let selected=initialTicketId,assigneeFilter=initialAssigneeId,query='',filter='',error='',creating=false,filtersOpen=false,catalogsOpen=false,assetMode='all',sortKey='createdAt',direction=-1,columnFilters={},referenceQueries={requester:'',asset:''};
 let reportRows;
 const ctx=()=>getContext(), name=id=>core.getActor(id)?.label??id??'Non attribué';
 const technicians=()=>{const list=core.listTechnicians();return list.map(a=>({...a,label:a.label+' (N'+a.supportLevel+')'+(list.some(b=>b.id!==a.id&&b.label===a.label&&b.supportLevel===a.supportLevel)?' · '+a.id:'')}));};
 const ordinary=(id,t)=>{const a=core.getActor(id);return a?.active&&[1,2].includes(a.supportLevel)&&t?.escalation?.n2!==id;};
 let editors=[],running=false,alert,submitting;
 const drafts=new Set();
 const confirmLoss=()=>confirmC2('Abandonner les modifications non enregistrées ?',root.ownerDocument,'Abandonner');
 const canLeave=()=>{
  if(!drafts.size)return true;
  const note=saveMessageDraft&&[...drafts].find(f=>f.dataset.section==='note');
  if(!note)return confirmLoss();
  return (async()=>{
   try{
    const value=note.readDraft();
    if(await saveMessageDraft(value)&&note.isConnected&&drafts.size===1&&drafts.has(note)
       &&JSON.stringify(value)===JSON.stringify(note.readDraft()))return true;
   }catch{/* En cas de doute, conserver la confirmation habituelle. */}
   return confirmLoss();
  })();
 };
 const report=e=>{error=e.message;alert.textContent=error;};
 // Les écritures partielles ne remplacent ni les autres formulaires ni leurs éditeurs.
 const feedback=(box,message,failed=false)=>{
  if(!box)return;
  let out=box.querySelector(':scope > .d3-feedback');
  if(!out){out=el('small');out.className='d3-feedback';box.append(out)}
  out.setAttribute('role',failed?'alert':'status');
  out.textContent=message;
 };
 const run=async(action,p={},box=submitting)=>{
  if(running)return;
  const partial=action==='qualify';
  const keepNotes=action==='note.add'||action==='note.edit';
  if(!partial&&!keepNotes&&[...drafts].some(form=>form!==box)&&!await canLeave())return;
  running=true;
  try {
   // Lors d'un ajout de suivi, restaurer les autres brouillons sur cette seule fiche.
   const pending=new Map();
   const before=partial?core.observe():null;
   const priorFlow=before?.dialogues&&ticketDialogue(before,before.tickets.find(t=>t.id===p.ticketId));
   if(keepNotes||before?.dialogues)for(const f of drafts)if(f!==box&&f.isConnected){
    pending.set(f.dataset.section,f.readDraft());
   }
   if(partial&&box?.lastSaved===JSON.stringify(p)){
    const current=core.observe().tickets.find(x=>x.id===p.ticketId);
    if(current&&Object.keys(p).every(k=>k==='ticketId'||JSON.stringify(current[k])===JSON.stringify(p[k]))){
     drafts.delete(box);feedback(box,'Déjà enregistré.');return true;
    }
   }
   const t=core.command(action,p,ctx());
   error='';alert.textContent='';
   if(partial){
    drafts.delete(box);
    if(before?.dialogues&&priorFlow?.script!==ticketDialogue(core.observe(),t)?.script){
     render(pending);return true;
    }
    box.lastSaved=JSON.stringify(p);
    if(p.title!==undefined)box.querySelector('input').value=t.title;
    const heading=root.querySelector('.d3-ticket-heading');
    const title='#'+t.number+' '+t.title;
    heading.querySelector('h2').textContent=title;
    onNavigate?.(title);
    const badge=heading.querySelector('[class*="d3-priority-"]');
    badge.textContent=priorities[t.priority??0];
    badge.className='d3-chip d3-priority-'+(t.priority??0);
    feedback(box,'Enregistré.');
    return true;
   }
   if(t){selected=t.id;creating=false;}
   render(pending);
   if(keepNotes)feedback(root.querySelector('.d3-note-add')||root.querySelector('.d3-timeline'),p.sendToRequester?'Réponse envoyée.':'Note technique enregistrée.');
   return true;
  } catch(e) { if(box)feedback(box,e.message,true);else report(e);return false; }
  finally { running=false; }
 };
 const button=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;return b};
 const field=(parent,label,input)=>{const l=el('label');l.append(el('span',label),input);parent.append(l);return input};
 const input=(value='',multiline=false)=>{const n=el(multiline?'textarea':'input');n.value=value??'';return n};
 function rich(parent,label,value='',readOnly=false){
  if(!mountEditor){
   const text=typeof value==='string'?value:value.ops.map(op=>typeof op.insert==='string'?op.insert:'[Image]').join('');
   if(readOnly){parent.append(el('p',text));return;}
   const ctrl=field(parent,label,input(text,true));return ()=>ctrl.value;
  }
  const box=el('div');box.className='d3-rich';
  if(!readOnly)box.append(el('span',label));
  const target=el('div');box.append(target);parent.append(box);
  const handle=mountEditor({root:target,value,label,readOnly,onChange:()=>{const form=target.closest('form');if(form){drafts.add(form);form.querySelector('.d3-feedback')?.remove();}}});
  editors.push(handle);
  return ()=>handle.getValue();
 }
 const select=(options,value)=>{const s=el('select');for(const [v,l] of options){const o=el('option',l);o.value=v??'';s.append(o)}s.value=value??'';return s};
 const form=(parent,title,submit)=>{
  const f=el('form');f.oninput=()=>{drafts.add(f);f.querySelector('.d3-feedback')?.remove()};
  if(title)f.append(el('h3',title));
  f.onsubmit=e=>{e.preventDefault();submitting=f;try{submit(f);}catch(error){feedback(f,error.message,true);}finally{submitting=null;}};
  parent.append(f);return f;
 };
 const submit=(f,label)=>{const b=el('button',label);b.type='submit';f.append(b)};
 const opt=(items)=>[['','Non renseigné'],...items.map(x=>[x.id,x.label])];
 const showDate=d=>d?new Date(d).toLocaleString('fr-FR'):'';
 const action=(parent,label,a,p={})=>{if(canAct(a,p,ctx()))parent.append(button(label,()=>run(a,p)))};
 function render(pending=new Map()){
  for(const editor of editors)editor.destroy();editors=[];drafts.clear();
  const state=core.observe(), t=state.tickets.find(x=>x.id===selected), who=ctx().actorId;
  const inScope=x=>!assigneeFilter||(x.assignee===assigneeFilter&&x.status!=='Clôturé');
  root.replaceChildren();root.classList.add('d3');root.classList.toggle('d3-home',!t);root.classList.toggle('d3-fiche',!!t);
  root.append(el('h1','Gestion des incidents'));
  onNavigate?.(t?'#'+t.number+' '+t.title:null);
  alert=el('p',error);alert.setAttribute('role','alert');root.append(alert);
  const catalogLabel=(kind,id)=>state.catalogs[kind].find(x=>x.id===id)?.label??'Non renseigné';
  const refLabel=(adapter,id)=>{const x=adapter.get(id);return x?(x.available?x.label:'Référence indisponible ('+x.id+')'):'Non renseigné'};
  if(!t){
   const counters=el('div');counters.className='d3-counters';root.append(counters);
   for(const [i,s] of ['Tous',...statuses].entries()){const value=i?s:'';const b=button('',async()=>{if(await canLeave()){filter=value;delete columnFilters.status;render();reportRows?.()}});const label=el('span');const pict=el('span',['▦','＋','▶','Ⅱ','✓','■'][i]);pict.className='d3-counter-icon';pict.setAttribute('aria-hidden','true');label.append(pict,document.createTextNode(s));b.append(label);b.className='d3-counter d3-counter-'+i;b.setAttribute('aria-pressed',String(filter===value));b.append(el('strong',String(state.tickets.filter(x=>inScope(x)&&(!value||x.status===value)).length)));counters.append(b)}
   const toolbar=el('div');toolbar.className='d3-toolbar';root.append(toolbar);
   if(assigneeFilter){const scopeLabel=el('p','Tickets non clôturés affectés à '+name(assigneeFilter));scopeLabel.className='d3-assignee-scope';root.append(scopeLabel);}
   if(canAct('create',{},ctx())){const add=button('＋ Nouveau ticket',async()=>{if(await canLeave()){creating=!creating;render()}});add.className='d3-add';toolbar.append(add)}
   const search=field(toolbar,'Rechercher un ticket',input(query));search.type='search';search.placeholder='Titre, demandeur, n° du ticket…';search.setAttribute('aria-label','Rechercher un ticket');const searchLabel=search.parentElement;searchLabel.className='d3-search-label';const searchBox=el('span');searchBox.className='d3-search-box';const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','2');const circle=document.createElementNS(svg.namespaceURI,'circle');circle.setAttribute('cx','10.5');circle.setAttribute('cy','10.5');circle.setAttribute('r','6.5');const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d','M16 16l5 5');svg.append(circle,path);searchBox.append(svg,search);searchLabel.append(searchBox);search.oninput=()=>{query=search.value;renderRows()};search.onchange=()=>reportRows?.();
   const filterBar=el('div');filterBar.className='d3-filter-bar';
   const toggle=button(filtersOpen?'Masquer les filtres':'Filtres par colonne',()=>{filtersOpen=!filtersOpen;filters.hidden=!filtersOpen;toggle.textContent=filtersOpen?'Masquer les filtres':'Filtres par colonne';toggle.setAttribute('aria-expanded',String(filtersOpen))});toggle.setAttribute('aria-expanded',String(filtersOpen));filterBar.append(toggle);
   filterBar.append(button('Effacer les filtres',async()=>{if(await canLeave()){query='';filter='';columnFilters={};assigneeFilter=null;render()}}));
   if(creating&&canAct('create',{},ctx())){const f=form(root,'Nouveau ticket',()=>run('create',{title:title.value,description:desc(),source:source.value||null,previous:previous.value||null,assignee:a.value||null}));const title=field(f,'Titre',input());title.required=true;const desc=rich(f,'Description');const source=field(f,'Source',select(opt(state.catalogs.source)));const a=field(f,'Technicien',select(opt(technicians())));const previous=field(f,'Ticket précédent',select([['','Aucun'],...state.tickets.filter(x=>x.status==='Clôturé').map(x=>[x.id,'#'+x.number+' '+x.title])]));submit(f,'Créer');f.append(button('Annuler',()=>{creating=false;render()}))}
   const columns=[['number','N°',x=>String(x.number),x=>x.number],['title','Titre',x=>x.title],['status','État',x=>x.status],['updatedAt','Dernière modification',x=>showDate(x.updatedAt),x=>x.updatedAt],['createdAt','Date d’ouverture',x=>showDate(x.createdAt),x=>x.createdAt],['priority','Priorité',x=>priorities[x.priority??0],x=>x.priority??0],['requester','Demandeur',x=>refLabel(adapters.users,x.requester)],['assignee','Technicien',x=>name(x.assignee)],['category','Catégorie',x=>catalogLabel('category',x.category)]];
   const wrap=el('div');wrap.className='d3-table-wrap';root.append(filterBar,wrap);const table=el('table');table.className='d3-table';wrap.append(table);const head=el('thead'),headers=el('tr'),filters=el('tr'),body=el('tbody');filters.className='d3-column-filters';filters.hidden=!filtersOpen;head.append(headers,filters);table.append(head,body);
   for(const [key,label] of columns){const th=el('th');th.scope='col';const sortable=key!=='priority'||prioritySort;if(sortable){th.setAttribute('aria-sort',sortKey===key?(direction===1?'ascending':'descending'):'none');th.append(button(label+(sortKey===key?(direction===1?' ▲':' ▼'):''),async()=>{if(await canLeave()){direction=sortKey===key?-direction:1;sortKey=key;render();reportRows?.()}}))}else th.textContent=label;headers.append(th);const cell=el('th');const f=input(columnFilters[key]??'');f.placeholder='Filtrer';f.setAttribute('aria-label','Filtrer '+label);f.oninput=()=>{columnFilters[key]=f.value;renderRows()};f.onchange=()=>reportRows?.();cell.append(f);filters.append(cell)}
   const normalize=x=>String(x??'').toLocaleLowerCase('fr');
   const total=el('p');total.className='d3-count';total.setAttribute('role','status');root.append(total);
   function renderRows(){body.replaceChildren();let rows=state.tickets.filter(x=>inScope(x)&&(!filter||x.status===filter)&&columns.some(col=>normalize(col[2](x)).includes(normalize(query)))&&columns.every(col=>normalize(col[2](x)).includes(normalize(columnFilters[col[0]]))));total.textContent=rows.length+(rows.length<=1?' ticket affiché sur ':' tickets affichés sur ')+state.tickets.length;const col=columns.find(x=>x[0]===sortKey);const val=col[3]??col[2];rows.sort((a,b)=>{if(sortKey==='priority'&&(a.priority==null||b.priority==null)&&a.priority!==b.priority)return a.priority==null?1:-1;const v=val(a),w=val(b);return direction*(typeof v==='number'?v-w:String(v).localeCompare(String(w),'fr',{numeric:true}))||(sortKey==='priority'?a.createdAt.localeCompare(b.createdAt):0)||a.number-b.number});
    reportRows=()=>{
     if(!body.isConnected)return;
     const members=Object.keys(columnFilters).filter(k=>columnFilters[k]);
     if(query.trim())members.push("search");
     if(assigneeFilter)members.push("technician");
     observe?.("ui.ticket.list",{members,status:filter,field:sortKey,direction,count:rows.length,rows:rows.slice(0,100).map(t=>t.number)});
    };
    for(const x of rows){const tr=el('tr');for(const [key,label,display] of columns){const td=el('td');td.dataset.label=label;if(key==='title'){const b=button(x.title,async()=>{if(await canLeave()){selected=x.id;referenceQueries={requester:'',asset:''};render()}});b.className='d3-title-link';td.append(b)}else if(key==='status'||key==='priority'){const badge=el('span',display(x));badge.className='d3-chip '+(key==='status'?'d3-state-'+statuses.indexOf(x.status):'d3-priority-'+(x.priority??0));td.append(badge)}else td.textContent=display(x);tr.append(td)}body.append(tr)}if(!rows.length){const tr=el('tr'),td=el('td','Aucun ticket');td.colSpan=columns.length;tr.append(td);body.append(tr)}}
   renderRows();
  }else{
   function bind(f,key,read){
    f.dataset.section=key;f.readDraft=read;
    if(pending.has(key))drafts.add(f);
    return pending.get(key);
   }
   const iconButton=(label,symbol,kind,fn)=>{const b=button('',fn);b.className='d3-treatment-button d3-treatment-'+kind;const i=el('span',symbol);if(symbol==='Ⅱ')i.className='d3-icon-pause';if(symbol==='＋')i.className='d3-icon-plus';i.setAttribute('aria-hidden','true');b.append(i,document.createTextNode(label));return b};
   const chip=(label,cls)=>{const b=el('span',label);b.className='d3-chip '+cls;return b};
   const heading=el('div');heading.className='d3-toolbar d3-ticket-heading';heading.append(button('Retour aux tickets',async()=>{if(await canLeave()){selected=null;error='';render()}}),el('h2','#'+t.number+' '+t.title),chip(t.status,'d3-state-'+statuses.indexOf(t.status)),chip(priorities[t.priority??0],'d3-priority-'+(t.priority??0)));root.append(heading);
   const layout=el('div');layout.className='d3-detail-layout';root.append(layout);const detail=el('section'),side=el('aside');layout.append(detail,side);
   const p={ticketId:t.id}, current=(t.escalation?.n2??t.assignee)===who, closed=t.status==='Clôturé', n1=ordinary(who,t);
   if(current&&!closed&&onOpenDiagnostic&&canOpenDiagnostic(t.id,ctx())){
    heading.append(button("Diagnostic",async()=>{if(canOpenDiagnostic(t.id,ctx()))await onOpenDiagnostic(t.id);}));
   }
   detail.append(el('h3','Historique du ticket'));
   const timeline=el('div');timeline.className='d3-timeline';detail.append(timeline);
   const initial=state.events.find(e=>e.ticketId===t.id&&e.action==='create')?.details;
   const editable=!closed&&n1&&canAct('qualify',p,ctx());
   const flow=ticketDialogue(state,t);
   const entries=[{at:t.createdAt,order:0,label:'Description initiale',author:name(t.creator),text:catalogLabel('source',initial?.source??t.source),initial:true}];
   const eventLabels={assign:'Affectation',start:'Prise en charge',wait:'Mise en attente',resume:'Reprise',escalate:'Transmission N2',return:'Restitution au titulaire',resolve:'Le problème est réglé',impossible:'Je ne peux pas régler le problème',reject:'La panne persiste',close:'Clôture'};
   // Reconstituer la nature de l'opération à partir de l'historique, y compris les anciens JSON V2.
   let priorAssignee=initial?.assignee??null, escalated=false;
   for(const e of state.events.filter(e=>e.ticketId===t.id&&eventLabels[e.action])){
    let label=eventLabels[e.action],value=e.details?.reason??'';
    if(e.action==='assign'){label=priorAssignee&&priorAssignee!==e.details?.assignee?'Réaffectation':'Affectation';priorAssignee=e.details?.assignee??null;value=name(priorAssignee);}
    if(e.action==='escalate'){label=escalated?'Transmission N2':'Escalade N2';escalated=true;value=name(e.details?.n2);}
    if(e.action==='return'){escalated=false;value=[name(e.details?.assignee??priorAssignee),e.details?.reason].filter(Boolean).join(' · ');}
    if(e.action==='close')escalated=false;
    entries.push({at:e.at,order:e.revision,label,author:name(e.actor),text:value,provenance:e.provenance});
   }
   if(flow)for(const m of flow.messages)entries.push({...m,incoming:true,label:'Demandeur · '+m.label,author:refLabel(adapters.users,t.requester)});
   for(const n of t.notes){const event=state.events.find(e=>e.action==='note.add'&&e.details?.noteId===n.id);entries.push({at:n.createdAt,order:event?.revision??0,sent:!!event?.exchange,label:event?.exchange?'Réponse au demandeur':'Note technique interne',author:name(n.author),text:n.text,provenance:n.provenance,note:n})}
   for(const item of entries.sort((a,b)=>a.at.localeCompare(b.at)||a.order-b.order)){
    const article=el('article');article.className='d3-history-item'+(item.initial?' d3-history-initial':item.note?' d3-history-note':' d3-history-event');
    if(item.incoming||item.note)article.classList.add(item.incoming?'d3-incoming':item.sent?'d3-reply':'d3-internal');
    const header=el('div');header.className='d3-history-header';const label=el('strong'),mark=el('span',item.initial?'▤':item.incoming?'↙':item.sent?'↗':item.note?'✎':'•');mark.setAttribute('aria-hidden','true');label.append(mark,document.createTextNode(item.label));header.append(label,el('small',showDate(item.at)+' · '+item.author+(item.provenance==='simulated'?' · Simulé':'')));article.append(header);
    if(item.text)rich(article,item.label,item.text,true);timeline.append(article);
    if(item.initial){
     if(editable){const f=form(article,'',()=>run('qualify',{...p,title:title.value,description:desc()}));f.className='d3-signal-form';const d=bind(f,'signal',()=>({title:title.value,description:desc()}))??t;const title=field(f,'Titre',input(d.title)),desc=rich(f,'Description',d.description);title.required=true;submit(f,'Enregistrer le titre et la description')}
     else if(t.description)rich(article,'Description',t.description,true);
    }
    const n=item.note;if(n?.modifiedAt)article.append(el('small','Modifié le '+showDate(n.modifiedAt)));
    if(n&&!item.sent&&!closed&&n.author===who&&canAct('note.edit',p,ctx())){const edit=el('details');edit.className='d3-note-edit';edit.append(el('summary','Modifier la note technique'));article.append(edit);const f=form(edit,'',()=>run('note.edit',{...p,noteId:n.id,text:v()}));const key='edit:'+n.id;const d=bind(f,key,()=>v());edit.open=pending.has(key);const v=rich(f,'Note technique',d??n.text);submit(f,'Enregistrer la modification')}
   }
   if(t.previous){const old=state.tickets.find(x=>x.id===t.previous);if(old)detail.append(button('Ticket précédent n° '+old.number,async()=>{if(await canLeave()){selected=old.id;render()}}))}
   const panel=(symbol,label)=>{const box=el('section');box.className='d3-side-panel';const h=el('h3'),i=el('span',symbol);i.setAttribute('aria-hidden','true');i.className='d3-panel-icon';h.append(i,document.createTextNode(label));box.append(h);side.append(box);return box};
   const actorsPanel=panel('♟','Acteurs'),assetPanel=panel('▣','Élément du parc'),qualPanel=panel('☷','Qualification');
   const effective=t.escalation?.n2??t.assignee;
   const routeFor=id=>{const route=core.assignmentRoute(t.id,id,ctx());return route&&canAct(route.action,route.payload,ctx())?route:null};
   const options=technicians().filter(a=>routeFor(a.id)).map(a=>{
    const route=routeFor(a.id);
    const suffix=route.action==='return'?' · Restitution':route.action==='escalate'?(t.escalation?' · Transmission N2':' · Escalade N2'):'';
    return [a.id,a.label+suffix];
   });
   if(routeFor(null))options.unshift(['','Non attribué']);
   actorsPanel.append(el('p','Titulaire : '+name(t.assignee)));
   if(t.escalation)actorsPanel.append(el('p','Intervenant N2 : '+name(effective)));
   if(options.length){
    const f=form(actorsPanel,'',()=>{const destination=a.value||null,route=routeFor(destination);if(!route)throw Error('Sélectionner un technicien autorisé');run('assign.menu',{...p,assignee:destination,expectedAction:route.action})});f.className='d3-inline-form';
    const a=field(f,'Technicien attribué',select([[effective??'',effective?name(effective)+' (actuel)':'Non attribué'],...options],effective));
    const draft=bind(f,'assignment',()=>a.value);if(draft!==undefined)a.value=draft;
    submit(f,'Attribuer');const send=f.querySelector('button[type=submit]');send.disabled=true;
    const updateAssignment=()=>{const route=routeFor(a.value||null);send.disabled=!route;send.textContent=route?.action==='return'?'Restituer':route?.action==='escalate'?(t.escalation?'Transmettre':'Escalader'):'Attribuer';};
    a.addEventListener('change',updateAssignment);updateAssignment();
    if(!t.escalation&&n1&&t.assignee!==who&&routeFor(who)?.action==='assign'&&(t.status!=='En cours'||!core.isBusy(who)))actorsPanel.append(iconButton("M’attribuer le ticket",'＋','primary',()=>run('assign.menu',{...p,assignee:who})));
   }
   const refText=x=>x?.available?x.label+(x.detail?' · '+x.detail:''):(x?'Référence indisponible ('+x.id+')':'Non renseigné');
   // The editable selection is kept in the component; the search text is never an ID.
   function picker(parent,label,adapter,id,lookup,onPick){
    const box=el('div');box.className='d3-picker';parent.append(box);const caption=el('span',label);caption.className='d3-picker-label';box.append(caption);
    const chosen=button(refText(adapter.get(id))+' ▾',()=>{popup.hidden=!popup.hidden;chosen.setAttribute('aria-expanded',String(!popup.hidden));if(!popup.hidden){refresh();q.focus()}});chosen.className='d3-picker-choice';chosen.setAttribute('aria-expanded','false');chosen.setAttribute('aria-label',label+' : '+refText(adapter.get(id)));box.append(chosen);
    const popup=el('div');popup.className='d3-picker-popup';popup.hidden=true;box.append(popup);
    const q=input();q.placeholder='Rechercher…';q.setAttribute('aria-label','Rechercher '+label.toLowerCase());const results=el('div');results.className='d3-picker-results';popup.append(q,results);
    let value=id??null;
    function refresh(){results.replaceChildren();const items=lookup(q.value);const option=(text,id)=>{const b=button(text,async()=>{
      popup.hidden=true;chosen.setAttribute('aria-expanded','false');
      if(value===id||!await onPick(id,box)){chosen.focus();return}
      value=id;q.value='';chosen.textContent=refText(adapter.get(id))+' ▾';chosen.setAttribute('aria-label',label+' : '+refText(adapter.get(id)));if(chosen.isConnected)chosen.focus()});b.setAttribute('aria-pressed',String(value===id));results.append(b)};option('Non renseigné',null);for(const x of items)option(refText(x),x.id);if(!items.length)results.append(el('small','Aucun résultat'));if(value&&!items.some(x=>x.id===value))results.append(el('small','Sélection actuelle hors résultats'))}
    q.oninput=refresh;box.onkeydown=e=>{if(e.key==='Escape'){popup.hidden=true;chosen.setAttribute('aria-expanded','false');chosen.focus()}};
    return {get value(){return value},refresh};
   }
   if(editable){
    const requester=picker(actorsPanel,'Demandeur',adapters.users,t.requester,q=>adapters.users.search(q),(id,box)=>run('qualify',{...p,requester:id},box));
    const mode=field(assetPanel,'Périmètre',select([['user','Éléments du demandeur'],['all','Tous les éléments']],assetMode));
    if(!adapters.assets.supportsUserAssets)assetPanel.append(el('small','Association au demandeur non disponible dans ce scénario.'));
    const asset=picker(assetPanel,'Équipement',adapters.assets,t.asset,q=>mode.value==='user'?adapters.assets.searchByUser(requester.value,q):adapters.assets.search(q),(id,box)=>run('qualify',{...p,asset:id},box));
    mode.onchange=()=>{assetMode=mode.value;asset.refresh()};
    const f=form(qualPanel,'',()=>run('qualify',{...p,source:source.value||null,type:type.value||null,category:cat.value||null,urgency:urg.value?Number(urg.value):null,impact:imp.value?Number(imp.value):null}));f.className='d3-qualification-form';
    const d=bind(f,'qualification',()=>({source:source.value,type:type.value,category:cat.value,urgency:urg.value,impact:imp.value}))??t;
    const pair=()=>{const row=el('div');row.className='d3-field-pair';f.append(row);return row};
    const first=pair(),source=field(first,'Source',select(opt(state.catalogs.source),d.source)),type=field(first,'Type',select([['','Non renseigné'],['Incident','Incident'],['Demande','Demande']],d.type)),cat=field(f,'Catégorie',select(opt(state.catalogs.category),d.category));
    const second=pair(),urg=field(second,'Urgence',select([['','Non renseignée'],[1,'Faible'],[2,'Moyenne'],[3,'Élevée']],d.urgency)),imp=field(second,'Impact',select([['','Non renseigné'],[1,'Limité'],[2,'Important'],[3,'Général']],d.impact));
    const pr=el('p');pr.className='d3-priority-display';f.append(pr);const preview=()=>{const value=urg.value&&imp.value?priority(Number(urg.value),Number(imp.value)):0;pr.replaceChildren(document.createTextNode('Priorité calculée : '),chip(priorities[value],'d3-priority-'+value))};urg.onchange=preview;imp.onchange=preview;preview();submit(f,'Enregistrer');
   }else{
    actorsPanel.append(el('p','Demandeur : '+refText(adapters.users.get(t.requester))));
    assetPanel.append(el('p',refText(adapters.assets.get(t.asset))));
    const row=(parent,items)=>{const box=el('div');box.className='d3-field-pair';for(const [label,value] of items){const p=el('p');p.append(el('strong',label),el('span',value));box.append(p)}parent.append(box)};
    row(qualPanel,[['Source',catalogLabel('source',t.source)],['Type',t.type??'Non renseigné']]);qualPanel.append(el('p','Catégorie : '+catalogLabel('category',t.category)));row(qualPanel,[['Urgence',['Non renseignée','Faible','Moyenne','Élevée'][t.urgency??0]],['Impact',['Non renseigné','Limité','Important','Général'][t.impact??0]]]);const pr=el('p');pr.append(document.createTextNode('Priorité calculée : '),chip(priorities[t.priority??0],'d3-priority-'+(t.priority??0)));qualPanel.append(pr);
   }
   const actions=el('div');actions.className='d3-actions d3-treatment';detail.append(actions);
   const bar=el('div');bar.className='d3-treatment-bar';actions.append(bar);const extra=el('div');extra.className='d3-treatment-extra';actions.append(extra);
   let opened=null,activeToggle=null;
   const direct=(label,symbol,kind,a)=>{if(canAct(a,p,ctx()))bar.append(iconButton(label,symbol,kind,()=>run(a,p)))};
   function buildExtra(a,build){
    build(extra);
    const f=extra.querySelector('form'),reason=f.querySelector('input');
    const value=bind(f,'extra:'+a,()=>reason.value);
    if(value!==undefined)reason.value=value;
   }
   const reveal=(label,symbol,kind,a,build)=>{if(!canAct(a,p,ctx()))return;const b=iconButton(label,symbol,kind,async()=>{const was=opened===a;const previousForm=extra.querySelector('form');if(previousForm&&drafts.has(previousForm)&&!await canLeave())return;drafts.delete(previousForm);extra.replaceChildren();if(activeToggle)activeToggle.setAttribute('aria-expanded','false');opened=null;activeToggle=null;if(!was){opened=a;activeToggle=b;b.setAttribute('aria-expanded','true');buildExtra(a,build);extra.querySelector('input,select,textarea')?.focus()}});b.setAttribute('aria-expanded','false');bar.append(b);
    if(pending.has('extra:'+a)){opened=a;activeToggle=b;b.setAttribute('aria-expanded','true');buildExtra(a,build)}
   };
   const cancel=f=>f.append(button('Annuler',()=>{drafts.delete(f);extra.replaceChildren();activeToggle?.setAttribute('aria-expanded','false');activeToggle?.focus();opened=null;activeToggle=null}));
   if(current&&!closed){
    if(t.status==='Nouveau')direct('Prendre en charge','▶','progress','start');
    if(t.status==='En attente'&&!flow?.ready)direct('Reprendre','▶','progress','resume');
    if(t.status==='En cours'){
     reveal('Mettre en attente','Ⅱ','warning','wait',parent=>{const f=form(parent,'Interrompre',()=>run('wait',{...p,reason:reason.value}));const reason=field(f,'Motif',input());reason.required=true;submit(f,'Mettre en attente');cancel(f)});
     if((n1||allowN2Finish)&&(!flow||flow.sent&&flow.requiresResolution)){direct(flow?'Marquer comme résolu':'Le problème est réglé','✓','success','resolve');if(!flow&&allowImpossible)reveal('Je ne peux pas régler le problème','!','danger','impossible',parent=>{const f=form(parent,'',()=>run('impossible',{...p,reason:reason.value}));const reason=field(f,'Motif si suivi nécessaire',input());submit(f,'Je ne peux pas régler le problème');cancel(f)})}
    }
    if((!flow||flow.confirmed)&&(n1||allowN2Finish)&&(t.status==='Résolu'||t.issue==='impossible'))direct('Clôturer','■','neutral','close');
   }
   if(!flow&&t.status==='Résolu')direct('La panne persiste','↻','warning','reject');
   if(!bar.children.length)actions.remove();
   if(flow&&current&&!closed&&!t.escalation&&ctx().provenance==='student'){
    const block=el('section');block.className='d3-dialogue';detail.append(block);
    block.append(el('strong','Échanges avec le demandeur · J+'+flow.day));
    if(flow.ready&&canAct('dialogue.advance',p,ctx())){
     block.append(button(flow.due===flow.day?'Consulter la réponse':'Avancer à J+'+flow.due+' et consulter la réponse',()=>run('dialogue.advance',p)));
    }else if(flow.confirmed)block.append(el('p','Le demandeur confirme que le ticket peut être fermé.'));
    else if(flow.sent)block.append(el('p',t.status==='En attente'?'Reprenez le ticket.':flow.requiresResolution?'Marquez la demande comme résolue pour obtenir la réponse.':'Mettez le ticket en attente de la réponse.'));

   }
   if(current&&['En cours','En attente','Résolu'].includes(t.status)&&canAct('note.add',p,ctx())){const f=form(detail,'',()=>run('note.add',{...p,text:v()}));f.className='d3-note-add';const d=bind(f,'note',()=>v());const v=rich(f,'Message',d??'');
    const actions=el('div');actions.className='d3-compose';f.append(actions);
    const add=(b,kind,symbol)=>{
     b.className=kind;const icon=el('span',symbol);icon.setAttribute('aria-hidden','true');b.prepend(icon);actions.append(b);
    };
    const note=el('button','Ajouter une note technique');note.type='submit';add(note,'d3-internal','✎');
    const reply=flow&&current&&ctx().provenance==='student'&&!t.escalation&&!flow.sent&&!flow.confirmed&&t.status==='En cours';
    if(reply)add(button('Répondre au demandeur',()=>run('note.add',{...p,text:v(),sendToRequester:true},f)),'d3-reply','↗');
    const help=button('?',()=>help.focus());help.className='d3-help';help.setAttribute('aria-label','Aide sur les échanges');
    const tip=el('span','La note reste interne au service informatique.'+(reply?' La réponse est envoyée au demandeur.':''));
    tip.id='d3-compose-help';tip.setAttribute('role','tooltip');help.setAttribute('aria-describedby',tip.id);
    help.onkeydown=e=>{if(e.key==='Escape')help.dataset.dismiss='1'};
    help.onmouseenter=help.onfocus=()=>delete help.dataset.dismiss;
    help.append(tip);actions.append(help);
   }

  }
  if(!t&&['catalog.add','catalog.rename','catalog.remove','catalog.move'].some(a=>canAct(a,{},ctx()))){const catalogs=el('details');catalogs.className='d3-catalogs';catalogs.open=catalogsOpen;catalogs.ontoggle=()=>{catalogsOpen=catalogs.open};catalogs.append(el('summary','Catalogues'));root.append(catalogs);
   const groups=el('div');groups.className='d3-catalog-groups';catalogs.append(groups);
   for(const kind of ['source','category']){const group=el('section');group.append(el('h3',kind==='source'?'Sources':'Catégories'));groups.append(group);
    if(canAct('catalog.add',{kind},ctx())){const f=form(group,'',()=>run('catalog.add',{kind,label:v.value}));f.className='d3-catalog-row';const v=input();v.placeholder='Nouveau libellé';v.setAttribute('aria-label','Nouveau libellé '+kind);v.required=true;f.append(v);submit(f,'Ajouter')}
    state.catalogs[kind].forEach((x,index)=>{const f=form(group,'',()=>run('catalog.rename',{kind,id:x.id,label:v.value}));f.className='d3-catalog-row';const v=input(x.label);v.setAttribute('aria-label','Libellé '+x.label);v.required=true;v.style.width=Math.max(12,Math.min(28,x.label.length+3))+'ch';f.append(v);if(canAct('catalog.rename',{kind,id:x.id},ctx()))submit(f,'Renommer');else v.readOnly=true;action(f,'Retirer','catalog.remove',{kind,id:x.id});if(index>0)action(f,'Monter','catalog.move',{kind,id:x.id,index:index-1});});
   }
  }
 }
 const unsubscribe=core.subscribe(()=>{if(!running&&!drafts.size)render();});
 render();
 return {render,canLeave,destroy(){unsubscribe();for(const editor of editors)editor.destroy();root.replaceChildren();root.classList.remove('d3','d3-home','d3-fiche');}};
}


// D11 : projection de consultation. Aucun état de disponibilité n'est stocké.
export function mountD3Technicians(root,{core,onAssigned,onCurrent}){
 const section=el('section');section.className='parc-block d3-technicians';
 let column=0,direction=1,expanded=false;
 const terms=['','','','',''];
 const fold=v=>String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const search=el('input');search.type='search';search.placeholder='Nom, niveau, disponibilité, ticket…';
 search.setAttribute('aria-label','Rechercher un technicien');
 const filters=el('div');filters.className='d3-filter-bar';
 const toggle=el('button'),clear=el('button','Effacer les filtres'),total=el('p');
 toggle.type=clear.type='button';total.setAttribute('role','status');total.className='r2-list-total';
 filters.append(search,toggle,clear);
 
 const collator=new Intl.Collator('fr',{numeric:true,sensitivity:'base'});
 const names=p=>[p.lastName||p.label,p.firstName||''];
 const byName=(a,b)=>collator.compare(names(a)[0],names(b)[0])||collator.compare(names(a)[1],names(b)[1])||a.id.localeCompare(b.id);
 function render(){
  const people=core.listTechnicians();
  const title=el('h2','Techniciens');
  if(!people.length){total.textContent='0 / 0 techniciens';section.replaceChildren(title,el('p','Aucun technicien actif.'),total);return;}
  const surface=el('div');surface.className='parc-scroll';
  const table=el('table'),head=el('thead'),row=el('tr'),body=el('tbody');
  const columns=['Nom','Niveau','Disponibilité','Tickets affectés','Ticket en cours'];
  columns.forEach((label,i)=>{
   const cell=el('th');cell.scope='col';
   const sort=el('button',label);sort.type='button';
   if(column===i){
    cell.setAttribute('aria-sort',direction===1?'ascending':'descending');
    const arrow=el('span',direction===1?' ▲':' ▼');arrow.setAttribute('aria-hidden','true');sort.append(arrow);
   }
   sort.onclick=()=>{direction=column===i?-direction:1;column=i;render();section.querySelector('th[aria-sort] button').focus()};
   cell.append(sort);row.append(cell);
  });
  const inputs=el('tr');inputs.className='r294-filters';
  const refresh=()=>{
   let n=0;
   for(const tr of body.rows){
    const values=Array.from(tr.cells,c=>fold(c.textContent));
    tr.hidden=!values.some(v=>v.includes(fold(search.value)))||!terms.every((v,i)=>values[i].includes(fold(v)));
    if(!tr.hidden)n++;
   }
   total.textContent=n+' / '+people.length+' techniciens';
  };
  const display=()=>{inputs.hidden=!expanded;toggle.textContent=expanded?'Masquer les filtres':'Filtres par colonne';toggle.setAttribute('aria-expanded',String(expanded))};
  toggle.onclick=()=>{expanded=!expanded;display()};display();
  search.oninput=refresh;
  columns.forEach((name,i)=>{
   const th=el('th'),input=el('input');input.type='search';input.placeholder='Filtrer';input.value=terms[i];input.setAttribute('aria-label','Filtrer '+name);
   input.oninput=()=>{terms[i]=input.value;refresh()};th.append(input);inputs.append(th);
  });
  clear.onclick=()=>{terms.fill('');search.value='';inputs.querySelectorAll('input').forEach(e=>e.value='');refresh()};
  head.append(row,inputs);
  const records=people.map(person=>({person,count:core.assignedCount(person.id),busy:core.isBusy(person.id),ticket:core.currentTicket(person.id)}));
  const value=r=>[0,r.person.supportLevel,Number(r.busy),r.count,r.ticket?.number??0][column];
  records.sort((a,b)=>direction*(column?value(a)-value(b):byName(a.person,b.person))||byName(a.person,b.person));
  for(const {person,count,busy,ticket} of records){
   const tr=el('tr');tr.dataset.userId=person.id;
   const name=names(person).join(' ').trim()+(people.some(a=>a.id!==person.id&&a.label===person.label)?' · '+person.id:'');

   for(const value of [name,'Niveau '+person.supportLevel,busy?'Occupé':'Disponible'])tr.append(el('td',value));
   const linkCell=(label,fn)=>{const td=el('td');if(fn){const a=el('a',label);a.href='#tickets';a.className='d3-tech-link';a.onclick=e=>{e.preventDefault();fn()};td.append(a);}else td.textContent=label;return td;};
   tr.append(linkCell(count===0?'Aucun':count===1?'Voir le ticket affecté':'Voir les '+count+' tickets',count&&onAssigned?()=>onAssigned(person.id):null));

   tr.append(linkCell(ticket?'Voir le ticket '+ticket.number:'Aucun',ticket&&onCurrent?()=>onCurrent(ticket.id):null));
   body.append(tr);
  }
  table.append(head,body);surface.append(table);section.replaceChildren(title,filters,surface,total);refresh();
 }
 root.replaceChildren(section);
 const unsubscribe=core.subscribe(render);render();
 return {destroy(){unsubscribe();section.remove()}};
}
