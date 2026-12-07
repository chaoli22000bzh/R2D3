import {statuses} from './d3-core-v1.js';
const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n};
const priorities=['Non déterminée','Faible','Moyenne','Élevée'];
export function mountD3(root,{core,adapters,actors,getContext,prioritySort=false,allowImpossible=false,allowN2Finish=false,canAct=()=>true}){
 let selected=null,query='',sort='newest',filter='',assigned='',error='',referenceQueries={requester:'',asset:''};
 const ctx=()=>getContext(), name=id=>actors.find(a=>a.id===id)?.label??id??'Non attribué';
 const run=(action,p={})=>{try{const t=core.command(action,p,ctx());if(t)selected=t.id;error='';}catch(e){error=e.message}render()};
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
  root.replaceChildren();root.classList.add('d3');
  root.append(el('h1','Gestion des incidents'));
  const alert=el('p',error);alert.setAttribute('role','alert');root.append(alert);
  const layout=el('div');layout.className='d3-layout';root.append(layout);
  const list=el('section'),detail=el('section');layout.append(list,detail);
  list.append(el('h2','Tickets'));
  const search=field(list,'Rechercher',input(query));search.oninput=()=>{query=search.value;renderTickets()};
  const ordering=field(list,'Trier',select([['newest','Plus récents'],['oldest','Plus anciens'],...(prioritySort?[['priority','Priorité']]:[])],sort));ordering.onchange=()=>{sort=ordering.value;render()};
  const sf=field(list,'État',select([['','Tous'],...statuses.map(s=>[s,s])],filter));sf.onchange=()=>{filter=sf.value;render()};
  const af=field(list,'Technicien',select([['','Tous'],...actors.filter(a=>a.role==='N1').map(a=>[a.id,a.label])],assigned));af.onchange=()=>{assigned=af.value;render()};
  const results=el('div');list.append(results);function renderTickets(){results.replaceChildren();for(const x of core.list({sort,status:filter,assignee:assigned,query})){
   const b=button('#'+x.number+' '+x.title,()=>{selected=x.id;referenceQueries={requester:'',asset:''};render()});b.className='d3-ticket';b.setAttribute('aria-pressed',String(x.id===selected));
   b.append(el('small',priorities[x.priority??0]+' | '+showDate(x.createdAt)),el('small',name(x.escalation?.n2??x.assignee)+' | '+x.status));results.append(b);
  }}renderTickets();
  if(canAct('create',{},ctx())){const f=form(list,'Nouveau ticket',()=>run('create',{title:title.value,source:source.value||null,previous:previous.value||null}));const title=field(f,'Titre',input());title.required=true;const source=field(f,'Source',select(opt(state.catalogs.source)));const previous=field(f,'Ticket précédent',select([['','Aucun'],...state.tickets.filter(x=>x.status==='Clôturé').map(x=>[x.id,'#'+x.number+' '+x.title])]));submit(f,'Créer')}
  if(!t){detail.append(el('p','Sélectionnez un ticket.'));}else{
   const p={ticketId:t.id}, current=(t.escalation?.n2??t.assignee)===who, closed=t.status==='Clôturé', n1=actors.find(a=>a.id===who)?.role==='N1';
   detail.append(el('h2','#'+t.number+' '+t.title),el('p',t.status+' | Priorité : '+priorities[t.priority??0]),el('p','Créé par '+name(t.creator)+' le '+showDate(t.createdAt)),el('p','Source : '+(state.catalogs.source.find(x=>x.id===t.source)?.label??'Non renseignée')),el('p','Technicien N1 : '+name(t.assignee)));
   if(t.escalation)detail.append(el('p','Technicien N2 : '+name(t.escalation.n2)));
   detail.append(el('p','Type : '+(t.type??'Non renseigné')+' | Catégorie : '+(state.catalogs.category.find(x=>x.id===t.category)?.label??'Non renseignée')),el('p','Urgence : '+(['Non renseignée','Faible','Moyenne','Élevée'][t.urgency??0])+' | Impact : '+(['Non renseigné','Limité','Important','Général'][t.impact??0])));if(t.description)detail.append(el('p',t.description));
   if(t.previous)detail.append(el('p','Ticket précédent : '+t.previous));
   if(t.waitReason)detail.append(el('p','Motif : '+t.waitReason));
   if(t.issue)detail.append(el('p',t.issue==='fixed'?'Le problème est réglé':'Je ne peux pas régler le problème'));
   for(const [key,label,adapter] of [['requester','Demandeur',adapters.users],['asset','Objet concerné',adapters.assets]]){
    const ref=adapter.get(t[key]);detail.append(el('p',label+' : '+(ref?ref.label+' '+ref.detail:'Non renseigné')));
   }
   if(!closed&&n1&&canAct('qualify',p,ctx())){
    const f=form(detail,'Qualification',()=>run('qualify',{...p,title:title.value,description:desc.value,source:source.value||null,type:type.value||null,category:cat.value||null,urgency:urg.value?Number(urg.value):null,impact:imp.value?Number(imp.value):null,requester:refs.requester.value||null,asset:refs.asset.value||null}));
    const title=field(f,'Titre',input(t.title)),desc=field(f,'Description',input(t.description,true)),source=field(f,'Source',select(opt(state.catalogs.source),t.source)),type=field(f,'Type',select([['','Non renseigné'],['Incident','Incident'],['Demande','Demande']],t.type)),cat=field(f,'Catégorie',select(opt(state.catalogs.category),t.category)),urg=field(f,'Urgence',select([['','Non renseignée'],[1,'Faible'],[2,'Moyenne'],[3,'Élevée']],t.urgency)),imp=field(f,'Impact',select([['','Non renseigné'],[1,'Limité'],[2,'Important'],[3,'Général']],t.impact));
    const refs={};
    for(const [key,label,adapter] of [['requester','Demandeur',adapters.users],['asset','Objet',adapters.assets]]){
     const q=field(f,'Rechercher '+label.toLowerCase(),input(referenceQueries[key]));const choices=select([]);field(f,label,choices);refs[key]=choices;
     const refresh=()=>{referenceQueries[key]=q.value;const old=choices.dataset.ready==='yes'?choices.value:t[key],items=adapter.search(q.value);choices.dataset.ready='yes';if(old&&!items.some(x=>x.id===old))items.push(adapter.get(old));choices.replaceChildren(...Array.from(select(opt(items.map(x=>({...x,label:x.label+' ('+x.id+') '+x.detail}))),old).children));choices.value=old??''};
     q.oninput=refresh;refresh();
    }submit(f,'Enregistrer');
   }
   if(!closed&&!t.escalation&&['Nouveau','En cours','En attente'].includes(t.status)&&canAct('assign',p,ctx())){const f=form(detail,'Affectation',()=>run('assign',{...p,assignee:a.value||null}));const a=field(f,'Technicien N1',select(opt(actors.filter(a=>a.role==='N1')),t.assignee));submit(f,'Attribuer')}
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
   detail.append(el('h3','Suivis'));
   for(const n of t.notes){const a=el('article');a.append(el('small',name(n.author)+' | '+n.provenance+' | '+showDate(n.createdAt)+(n.modifiedAt?' | Modifié '+showDate(n.modifiedAt):'')),el('p',n.text));detail.append(a);
    if(!closed&&n.author===who&&canAct('note.edit',p,ctx())){const f=form(a,'',()=>run('note.edit',{...p,noteId:n.id,text:v.value}));const v=field(f,'Modifier le suivi',input(n.text,true));submit(f,'Enregistrer la modification')}
   }
   if(current&&['En cours','En attente','Résolu'].includes(t.status)&&canAct('note.add',p,ctx())){const f=form(detail,'',()=>run('note.add',{...p,text:v.value}));const v=field(f,'Suivi',input('',true));v.required=true;submit(f,'Ajouter un suivi')}
   if(t.escalations.length){detail.append(el('h3','Escalades précédentes'));for(const e of t.escalations)detail.append(el('p',name(e.n2)+' | '+showDate(e.at)+' | '+showDate(e.returnedAt??e.closedAt)))}
  }
  if(canAct('catalog.add',{},ctx())){const catalogs=el('details');catalogs.append(el('summary','Catalogues'));root.append(catalogs);
   for(const kind of ['source','category']){const f=form(catalogs,kind==='source'?'Sources':'Catégories',()=>run('catalog.add',{kind,label:v.value}));const v=field(f,'Nouveau libellé',input());submit(f,'Ajouter');
    state.catalogs[kind].forEach((x,index)=>{const f=form(catalogs,'',()=>run('catalog.rename',{kind,id:x.id,label:v.value}));const v=field(f,'Libellé',input(x.label));submit(f,'Renommer');action(f,'Retirer','catalog.remove',{kind,id:x.id});if(index>0)action(f,'Monter','catalog.move',{kind,id:x.id,index:index-1});});
   }
  }
 }
 const unsubscribe=core.subscribe(render);render();return {render,destroy(){unsubscribe();root.replaceChildren()}};
}
