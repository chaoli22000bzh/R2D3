import {statuses} from './d3-core-v1.js';
const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n};
const priorities=['Non déterminée','Faible','Moyenne','Élevée'];
export function mountD3(root,{core,adapters,actors,getContext,prioritySort=false,allowImpossible=false,allowN2Finish=false,canAct=()=>true}){
 let selected=null,query='',filter='',error='',creating=false,filtersOpen=false,catalogsOpen=false,assetMode='all',sortKey='createdAt',direction=-1,columnFilters={},referenceQueries={requester:'',asset:''};
 const ctx=()=>getContext(), name=id=>actors.find(a=>a.id===id)?.label??id??'Non attribué';
 const run=(action,p={})=>{try{const t=core.command(action,p,ctx());if(t){selected=t.id;creating=false;}error='';}catch(e){error=e.message}render()};
 const button=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;return b};
 const field=(parent,label,input)=>{const l=el('label');l.append(el('span',label),input);parent.append(l);return input};
 const input=(value='',multiline=false)=>{const n=el(multiline?'textarea':'input');n.value=value??'';return n};
 const select=(options,value)=>{const s=el('select');for(const [v,l] of options){const o=el('option',l);o.value=v??'';s.append(o)}s.value=value??'';return s};
 const form=(parent,title,submit)=>{const f=el('form');if(title)f.append(el('h3',title));f.onsubmit=e=>{e.preventDefault();submit(f)};parent.append(f);return f};
 const submit=(f,label)=>{const b=el('button',label);b.type='submit';f.append(b)};
 const opt=(items)=>[['','Non renseigné'],...items.map(x=>[x.id,x.label])];
 const showDate=d=>d?new Date(d).toLocaleString('fr-FR'):'';
 const action=(parent,label,a,p={})=>{if(canAct(a,p,ctx()))parent.append(button(label,()=>run(a,p)))};
 function render(){
  const state=core.observe(), t=state.tickets.find(x=>x.id===selected), who=ctx().actorId;
  root.replaceChildren();root.classList.add('d3');root.classList.toggle('d3-home',!t);
  root.append(el('h1','Gestion des incidents'));
  const alert=el('p',error);alert.setAttribute('role','alert');root.append(alert);
  const catalogLabel=(kind,id)=>state.catalogs[kind].find(x=>x.id===id)?.label??'Non renseigné';
  const refLabel=(adapter,id)=>{const x=adapter.get(id);return x?(x.available?x.label:'Référence indisponible'):'Non renseigné'};
  if(!t){
   const counters=el('div');counters.className='d3-counters';root.append(counters);
   for(const [i,s] of ['Tous',...statuses].entries()){const value=i?s:'';const b=button('',()=>{filter=value;delete columnFilters.status;render()});const label=el('span');const pict=el('span',['▦','＋','▶','Ⅱ','✓','■'][i]);pict.className='d3-counter-icon';pict.setAttribute('aria-hidden','true');label.append(pict,document.createTextNode(s));b.append(label);b.className='d3-counter d3-counter-'+i;b.setAttribute('aria-pressed',String(filter===value));b.append(el('strong',String(state.tickets.filter(x=>!value||x.status===value).length)));counters.append(b)}
   const toolbar=el('div');toolbar.className='d3-toolbar';root.append(toolbar);
   const search=field(toolbar,'Rechercher',input(query));search.oninput=()=>{query=search.value;renderRows()};
   if(canAct('create',{},ctx())){const add=button('＋ Ajouter',()=>{creating=!creating;render()});add.className='d3-add';toolbar.append(add)}
   const toggle=button(filtersOpen?'Masquer les filtres':'Filtres par colonne',()=>{filtersOpen=!filtersOpen;filters.hidden=!filtersOpen;toggle.textContent=filtersOpen?'Masquer les filtres':'Filtres par colonne';toggle.setAttribute('aria-expanded',String(filtersOpen))});toggle.setAttribute('aria-expanded',String(filtersOpen));toolbar.append(toggle);
   toolbar.append(button('Effacer les filtres',()=>{query='';filter='';columnFilters={};render()}));
   if(creating&&canAct('create',{},ctx())){const f=form(root,'Nouveau ticket',()=>run('create',{title:title.value,description:desc.value,source:source.value||null,previous:previous.value||null,assignee:a.value||null}));const title=field(f,'Titre',input());title.required=true;const desc=field(f,'Signalement',input('',true));const source=field(f,'Source',select(opt(state.catalogs.source)));const a=field(f,'Technicien N1',select(opt(actors.filter(a=>a.role==='N1'))));const previous=field(f,'Ticket précédent',select([['','Aucun'],...state.tickets.filter(x=>x.status==='Clôturé').map(x=>[x.id,'#'+x.number+' '+x.title])]));submit(f,'Créer');f.append(button('Annuler',()=>{creating=false;render()}))}
   const columns=[['number','N°',x=>String(x.number),x=>x.number],['title','Titre',x=>x.title],['status','État',x=>x.status],['updatedAt','Dernière modification',x=>showDate(x.updatedAt),x=>x.updatedAt],['createdAt','Date d’ouverture',x=>showDate(x.createdAt),x=>x.createdAt],['priority','Priorité',x=>priorities[x.priority??0],x=>x.priority??0],['requester','Demandeur',x=>refLabel(adapters.users,x.requester)],['assignee','Technicien',x=>name(x.escalation?.n2??x.assignee)],['category','Catégorie',x=>catalogLabel('category',x.category)]];
   const wrap=el('div');wrap.className='d3-table-wrap';root.append(wrap);const table=el('table');table.className='d3-table';wrap.append(table);const head=el('thead'),headers=el('tr'),filters=el('tr'),body=el('tbody');filters.className='d3-column-filters';filters.hidden=!filtersOpen;head.append(headers,filters);table.append(head,body);
   for(const [key,label] of columns){const th=el('th');th.scope='col';const sortable=key!=='priority'||prioritySort;if(sortable){th.setAttribute('aria-sort',sortKey===key?(direction===1?'ascending':'descending'):'none');th.append(button(label+(sortKey===key?(direction===1?' ▲':' ▼'):''),()=>{direction=sortKey===key?-direction:1;sortKey=key;render()}))}else th.textContent=label;headers.append(th);const cell=el('th');const f=input(columnFilters[key]??'');f.placeholder='Filtrer';f.setAttribute('aria-label','Filtrer '+label);f.oninput=()=>{columnFilters[key]=f.value;renderRows()};cell.append(f);filters.append(cell)}
   const normalize=x=>String(x??'').toLocaleLowerCase('fr');
   function renderRows(){body.replaceChildren();let rows=state.tickets.filter(x=>(!filter||x.status===filter)&&columns.some(col=>normalize(col[2](x)).includes(normalize(query)))&&columns.every(col=>normalize(col[2](x)).includes(normalize(columnFilters[col[0]]))));const col=columns.find(x=>x[0]===sortKey);const val=col[3]??col[2];rows.sort((a,b)=>{if(sortKey==='priority'&&(a.priority==null||b.priority==null)&&a.priority!==b.priority)return a.priority==null?1:-1;const v=val(a),w=val(b);return direction*(typeof v==='number'?v-w:String(v).localeCompare(String(w),'fr',{numeric:true}))||(sortKey==='priority'?a.createdAt.localeCompare(b.createdAt):0)||a.number-b.number});for(const x of rows){const tr=el('tr');for(const [key,label,display] of columns){const td=el('td');td.dataset.label=label;if(key==='title'){const b=button(x.title,()=>{selected=x.id;referenceQueries={requester:'',asset:''};render()});b.className='d3-title-link';td.append(b)}else if(key==='status'||key==='priority'){const badge=el('span',display(x));badge.className='d3-chip '+(key==='status'?'d3-state-'+statuses.indexOf(x.status):'d3-priority-'+(x.priority??0));td.append(badge)}else td.textContent=display(x);tr.append(td)}body.append(tr)}if(!rows.length){const tr=el('tr'),td=el('td','Aucun ticket');td.colSpan=columns.length;tr.append(td);body.append(tr)}}
   renderRows();
  }else{
   const heading=el('div');heading.className='d3-toolbar';heading.append(button('Retour aux tickets',()=>{selected=null;error='';render()}),el('h2','#'+t.number+' '+t.title),el('span',t.status));root.append(heading);
   const layout=el('div');layout.className='d3-detail-layout';root.append(layout);const detail=el('section'),side=el('aside');layout.append(detail,side);
   const p={ticketId:t.id}, current=(t.escalation?.n2??t.assignee)===who, closed=t.status==='Clôturé', n1=actors.find(a=>a.id===who)?.role==='N1';
   detail.append(el('h3','Historique du ticket'));
   const timeline=el('div');timeline.className='d3-timeline';detail.append(timeline);
   const initial=state.events.find(e=>e.ticketId===t.id&&e.action==='create')?.details;
   const entries=[{at:t.createdAt,order:0,label:'Signalement initial',author:name(t.creator),text:[catalogLabel('source',initial?.source??t.source),initial?.description||initial?.title||t.description||t.title].join(' · ')}];
   const eventLabels={assign:'Affectation',start:'Prise en charge',wait:'Mise en attente',resume:'Reprise',escalate:'Transmission N2',return:'Restitution N1',resolve:'Le problème est réglé',impossible:'Je ne peux pas régler le problème',reject:'La panne persiste',close:'Clôture'};
   for(const e of state.events.filter(e=>e.ticketId===t.id&&eventLabels[e.action]))entries.push({at:e.at,order:e.revision,label:eventLabels[e.action],author:name(e.actor),text:e.action==='assign'?name(e.details?.assignee):e.action==='escalate'?name(e.details?.n2):e.details?.reason??'',provenance:e.provenance});
   for(const n of t.notes){const event=state.events.find(e=>e.action==='note.add'&&e.details?.noteId===n.id);entries.push({at:n.createdAt,order:event?.revision??0,label:'Suivi',author:name(n.author),text:n.text,provenance:n.provenance,note:n})}
   for(const item of entries.sort((a,b)=>a.at.localeCompare(b.at)||a.order-b.order)){const article=el('article');article.append(el('strong',item.label),el('small',showDate(item.at)+' · '+item.author+(item.provenance==='simulated'?' · Simulé':'')),el('p',item.text));timeline.append(article);const n=item.note;if(n?.modifiedAt)article.append(el('small','Modifié le '+showDate(n.modifiedAt)));if(n&&!closed&&n.author===who&&canAct('note.edit',p,ctx())){const f=form(article,'',()=>run('note.edit',{...p,noteId:n.id,text:v.value}));const v=field(f,'Modifier le suivi',input(n.text,true));submit(f,'Enregistrer la modification')}}
   if(t.previous){const old=state.tickets.find(x=>x.id===t.previous);if(old)detail.append(button('Ticket précédent n° '+old.number,()=>{selected=old.id;render()}))}
   side.append(el('h3','Qualification et attribution'),el('p','Priorité : '+priorities[t.priority??0]));
   if(t.escalation)side.append(el('p','Technicien N2 : '+name(t.escalation.n2)));
   if(closed||!n1||!canAct('qualify',p,ctx())){side.append(el('p','Type : '+(t.type??'Non renseigné')),el('p','Catégorie : '+catalogLabel('category',t.category)),el('p','Urgence : '+(['Non renseignée','Faible','Moyenne','Élevée'][t.urgency??0])),el('p','Impact : '+(['Non renseigné','Limité','Important','Général'][t.impact??0])),el('p','Demandeur : '+refLabel(adapters.users,t.requester)),el('p','Équipement : '+refLabel(adapters.assets,t.asset)))}
   if(closed||t.escalation||!['Nouveau','En cours','En attente'].includes(t.status)||!canAct('assign',p,ctx()))side.append(el('p','Technicien N1 : '+name(t.assignee)));
   if(!closed&&n1&&canAct('qualify',p,ctx())){
    const f=form(side,'Qualification',()=>run('qualify',{...p,title:title.value,description:desc.value,source:source.value||null,type:type.value||null,category:cat.value||null,urgency:urg.value?Number(urg.value):null,impact:imp.value?Number(imp.value):null,requester:refs.requester.value||null,asset:refs.asset.value||null}));
    const title=field(f,'Titre',input(t.title)),desc=field(f,'Description',input(t.description,true)),source=field(f,'Source',select(opt(state.catalogs.source),t.source)),type=field(f,'Type',select([['','Non renseigné'],['Incident','Incident'],['Demande','Demande']],t.type)),cat=field(f,'Catégorie',select(opt(state.catalogs.category),t.category)),urg=field(f,'Urgence',select([['','Non renseignée'],[1,'Faible'],[2,'Moyenne'],[3,'Élevée']],t.urgency)),imp=field(f,'Impact',select([['','Non renseigné'],[1,'Limité'],[2,'Important'],[3,'Général']],t.impact));
    const refs={};let refreshAssets=()=>{};
    for(const [key,label,adapter] of [['requester','Demandeur',adapters.users],['asset','Équipement',adapters.assets]]){
     let mode=null;if(key==='asset'){mode=field(f,'Périmètre',select([['all','Ensemble du parc'],['user','Équipements du demandeur']],assetMode));if(!adapter.supportsUserAssets)f.append(el('small','Association au demandeur non disponible dans ce scénario.'))}
     const q=field(f,'Rechercher '+label.toLowerCase(),input(referenceQueries[key]));const choices=select([]);field(f,label,choices);refs[key]=choices;
     const refresh=()=>{referenceQueries[key]=q.value;const old=choices.dataset.ready==='yes'?choices.value:t[key];const scoped=key==='asset'&&mode.value==='user';const items=scoped?adapter.searchByUser(refs.requester.value,q.value):adapter.search(q.value);choices.dataset.ready='yes';if(old&&!items.some(x=>x.id===old)){const existing=adapter.get(old);items.push({...existing,label:existing.available?existing.label+' (sélection actuelle, hors résultats)':'Référence indisponible'})}choices.replaceChildren(...Array.from(select(opt(items.map(x=>({...x,label:x.available?x.label+(x.detail?' · '+x.detail:''):'Référence indisponible'}))),old).children));choices.value=old??''};
     q.oninput=refresh;refresh();if(key==='asset'){refreshAssets=refresh;mode.onchange=()=>{assetMode=mode.value;refresh()}}else choices.onchange=()=>refreshAssets();
    }submit(f,'Enregistrer');
   }
   if(!closed&&!t.escalation&&['Nouveau','En cours','En attente'].includes(t.status)&&canAct('assign',p,ctx())){const f=form(side,'Affectation',()=>run('assign',{...p,assignee:a.value||null}));const a=field(f,'Technicien N1',select(opt(actors.filter(a=>a.role==='N1')),t.assignee));submit(f,'Attribuer')}
   const actions=el('div');actions.className='d3-actions';detail.append(actions);
   if(current&&!closed){
    if(t.status==='Nouveau')action(actions,'Prendre en charge','start',p);
    if(t.status==='En attente')action(actions,'Reprendre','resume',p);
    if(t.status==='En cours'){
     if(canAct('wait',p,ctx())){const f=form(actions,'Interrompre',()=>run('wait',{...p,reason:reason.value}));const reason=field(f,'Motif',input());reason.required=true;submit(f,'Mettre en attente')}
     if(n1&&!t.escalation&&canAct('escalate',p,ctx())){const f=form(actions,'Escalade',()=>run('escalate',{...p,n2:n2.value}));const n2=field(f,'Technicien N2',select(opt(actors.filter(a=>a.role==='N2'))));submit(f,'Transmettre')}
     if(n1||allowN2Finish){action(actions,'Le problème est réglé','resolve',p);if(allowImpossible&&canAct('impossible',p,ctx())){const f=form(actions,'',()=>run('impossible',{...p,reason:reason.value}));const reason=field(f,'Motif si suivi nécessaire',input());submit(f,'Je ne peux pas régler le problème')}}
    }
    if(t.escalation&&['En cours','En attente','Résolu'].includes(t.status))action(actions,'Restituer au N1','return',p);
    if((n1||allowN2Finish)&&(t.status==='Résolu'||t.issue==='impossible'))action(actions,'Clôturer','close',p);
   }
   if(t.status==='Résolu')action(actions,'La panne persiste','reject',p);
   if(current&&['En cours','En attente','Résolu'].includes(t.status)&&canAct('note.add',p,ctx())){const f=form(detail,'',()=>run('note.add',{...p,text:v.value}));const v=field(f,'Suivi',input('',true));v.required=true;submit(f,'Ajouter un suivi')}

  }
  if(!t&&['catalog.add','catalog.rename','catalog.remove','catalog.move'].some(a=>canAct(a,{},ctx()))){const catalogs=el('details');catalogs.className='d3-catalogs';catalogs.open=catalogsOpen;catalogs.ontoggle=()=>{catalogsOpen=catalogs.open};catalogs.append(el('summary','Catalogues'));root.append(catalogs);
   const groups=el('div');groups.className='d3-catalog-groups';catalogs.append(groups);
   for(const kind of ['source','category']){const group=el('section');group.append(el('h3',kind==='source'?'Sources':'Catégories'));groups.append(group);
    if(canAct('catalog.add',{kind},ctx())){const f=form(group,'',()=>run('catalog.add',{kind,label:v.value}));f.className='d3-catalog-row';const v=input();v.placeholder='Nouveau libellé';v.setAttribute('aria-label','Nouveau libellé '+kind);v.required=true;f.append(v);submit(f,'Ajouter')}
    state.catalogs[kind].forEach((x,index)=>{const f=form(group,'',()=>run('catalog.rename',{kind,id:x.id,label:v.value}));f.className='d3-catalog-row';const v=input(x.label);v.setAttribute('aria-label','Libellé '+x.label);v.required=true;v.style.width=Math.max(12,Math.min(28,x.label.length+3))+'ch';f.append(v);if(canAct('catalog.rename',{kind,id:x.id},ctx()))submit(f,'Renommer');else v.readOnly=true;action(f,'Retirer','catalog.remove',{kind,id:x.id});if(index>0)action(f,'Monter','catalog.move',{kind,id:x.id,index:index-1});});
   }
  }
 }
 const unsubscribe=core.subscribe(render);render();return {render,destroy(){unsubscribe();root.replaceChildren()}};
}
