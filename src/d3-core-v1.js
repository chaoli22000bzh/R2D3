import {validateC2EditorContent, c2EditorPlainText} from "./c2-editor-delta-v1.js";
const copy = x => JSON.parse(JSON.stringify(x));
export const priority = (u,i) => u == null || i == null ? null : Math.ceil((u+i)/2);
export const statuses = ['Nouveau','En cours','En attente','Résolu','Clôturé'];
const sources = ['Téléphone','Courriel','Chat','En personne','Supervision','Portail de support'];
const fail = m => { throw new Error(m); };
const required = x => typeof x === 'string' && x.trim() ? x.trim() : fail('Texte obligatoire');
const level = x => x == null ? null : [1,2,3].includes(x) ? x : fail('Niveau invalide');
// Les échanges sont attachés à la révision D3 qui les déclenche.
// La date réelle reste intacte. Le jour pédagogique est relatif au ticket.
function validateDialogues(s,actor){
 if(s.dialogues===undefined){
  if(s.events.some(e=>e.exchange||e.action==='dialogue.advance'))fail("Dialogue manquant");
  return;
 }
 if(!Array.isArray(s.dialogues)||s.dialogues.length>32)fail("Scénarios D3 invalides");
 const keys=new Set();
 for(const d of s.dialogues){
  if(!d||typeof d.requester!=='string'||typeof d.asset!=='string'||!/^user-\d+$/.test(d.requester)||!actor(d.requester)||!['Demande','Incident'].includes(d.type)||
     !/^asset-\d+$/.test(d.asset)||!Array.isArray(d.steps)||!d.steps.length||d.steps.length>20)
   fail("Cible ou étapes du dialogue invalides");
  const target=d.ticketId?s.tickets.find(t=>t.id===d.ticketId):null;
  if(d.ticketId!==undefined?(!target||!matches(d,target)):(!Number.isSafeInteger(d.afterRevision)||d.afterRevision<0||d.afterRevision>s.revision))
   fail("Ticket ou révision du dialogue invalide");
  const key=d.ticketId??[d.requester,d.asset,d.type].join('/');
  if(keys.has(key))fail("Dialogue ambigu");
  keys.add(key);
  for(const [i,x] of d.steps.entries()){
   if(!x||!['question','dispute','confirm'].includes(x.kind)||!Number.isInteger(x.days)||x.days<0||x.days>31||
      typeof x.text!=='string'||!x.text.trim()||x.text.length>1500||(x.kind==='confirm')!==(i===d.steps.length-1))
    fail("Réponse simulée invalide");
  }
 }
 for(const e of s.events){
  if(e.action==='dialogue.advance'&&!e.exchange)fail("Retour sans scénario");
  if(e.exchange&&(!e.ticketId||!Number.isInteger(e.exchange.script)||!s.dialogues[e.exchange.script]))fail("Scénario absent");
 }
 for(const t of s.tickets)ticketDialogue(s,t);
}
const matches=(d,t)=>d.requester===t.requester&&d.asset===t.asset&&d.type===t.type;
export function ticketDialogue(s,t){
 if(!s.dialogues?.length)return null;
 const history=s.events.filter(e=>e.ticketId===t.id);
 const created=history.find(e=>e.action==='create')?.revision;
 const script=s.dialogues.findIndex(d=>d.ticketId===t.id||(!d.ticketId&&created>d.afterRevision&&matches(d,t)));
 const events=history.filter(e=>e.exchange);
 if(script<0){
  if(events.length)fail("La cible de l’échange ne peut plus être modifiée.");
  return null;
 }
 const d=s.dialogues[script];
 if(!matches(d,t))fail("Demandeur, matériel et type imposés par le scénario.");
 let index=0,day=0,sent=false,confirmed=false;
 const messages=[];
 for(const e of events){
  const x=e.exchange,step=d.steps[index];
  if(!step||x.script!==script||x.index!==index||e.provenance!=='student')fail("Progression du dialogue invalide");
  if(e.action==='note.add'){
   const note=t.notes.find(n=>n.id===e.details.noteId);
   if(sent||!note||note.author!==e.actor||note.provenance!=='student'||note.modifiedAt||e.status!=='En cours')fail("Réponse envoyée incohérente");
   sent=true;
  }else if(e.action==='dialogue.advance'&&sent){
   const expected={question:'En attente',dispute:'En cours',confirm:'Résolu'}[step.kind];
   if(e.status!==expected)fail("Statut du dialogue incohérent");
   day+=step.days;
   messages.push({at:e.at,order:e.revision,label:({question:'Question',dispute:'Contestation',confirm:'Confirmation'})[step.kind]+' · J+'+day,
    author:null,text:step.text,provenance:'simulated'});
   confirmed=step.kind==='confirm';index++;sent=false;
  }else fail("Étape de dialogue inattendue");
 }
 const step=d.steps[index];
 return {script,index,day,sent,confirmed,messages,requiresResolution:!!step&&step.kind!=='question',
  due:step?day+step.days:null,ready:sent&&t.status===(step.kind==='question'?'En attente':'Résolu')};
}

export function createD3({actorSource={get:()=>null,listTechnicians:()=>[]},clock=()=>new Date().toISOString(),authorize=()=>false,allowImpossible=false,allowN2Finish=false,canClose=()=>true,guard=()=>true,prioritySort=false,initialTickets=[],scope=null}={}) {
 const instanceScope=copy(scope), actor=id=>actorSource.get(id);
 const blank={version:2,scope:copy(instanceScope),next:1,revision:0,catalogs:{source:sources.map((label,i)=>({id:'s'+(i+1),label})),category:[]},tickets:[],events:[]};
 let state=copy(blank); const listeners=new Set();
 const emit=()=>{for(const f of listeners)try{f(copy(state));}catch{}};
 const active=t=>t.escalation?.n2 ?? t.assignee;
 const busy=(s,id,except)=>s.tickets.some(t=>t.id!==except && t.status==='En cours' && active(t)===id);
 const eligible=(a,min=1)=>a?.kind==='user'&&a.active&&[1,2].includes(a.supportLevel)&&a.supportLevel>=min;
 const tech=(id,min=1)=>{if(!eligible(actor(id),min))fail('Technicien invalide ou inactif');return id};
 const historicalTech=id=>{if(actor(id)?.kind!=='user')fail('Référence technicien invalide');};
 const openResponsibility=(s,id)=>s.tickets.some(t=>t.status!=='Clôturé'&&(t.assignee===id||t.escalation?.n2===id));
 // One destination menu, with no authority of its own. Existing business permissions
 // and the scenario guard are checked on the actual operation.
 function assignmentRoute(ticketId,destination,ctx={}){
  const t=state.tickets.find(x=>x.id===ticketId),who=actor(ctx.actorId);
  if(!t||t.status==='Clôturé'||!who?.active)return null;
  if(destination===active(t))return null;
  if(t.escalation){
   if(active(t)!==who.id||!['En cours','En attente','Résolu'].includes(t.status))return null;
   if(destination===t.assignee)return {action:'return',payload:{ticketId}};
   if(t.status==='En cours'&&eligible(actor(destination),2))return {action:'escalate',payload:{ticketId,n2:destination}};
   return null;
  }
  if(!['Nouveau','En cours','En attente'].includes(t.status))return null;
  if(destination==null)return t.status==='Nouveau'?{action:'assign',payload:{ticketId,assignee:null}}:null;
  if(!eligible(actor(destination)))return null;
  if(t.status==='En cours'&&active(t)===who.id&&eligible(who)&&eligible(actor(destination),2))
   return {action:'escalate',payload:{ticketId,n2:destination}};
  return {action:'assign',payload:{ticketId,assignee:destination}};
 }
 function command(action,p={},ctx={}) {
  if(action==='assign.menu'){
   const route=assignmentRoute(p.ticketId,p.assignee??null,ctx);
   if(!route)fail('Destination ou affectation impossible dans ce contexte');
   if(p.expectedAction!=null&&p.expectedAction!==route.action)fail('Le contexte du ticket a changé : sélectionner de nouveau le technicien');
   return command(route.action,route.payload,ctx);
  }
  const who=actor(ctx.actorId); if(!who||!who.active)fail('Acteur inconnu ou inactif'); if(!['actor','student','simulated','system'].includes(ctx.provenance??'actor'))fail('Provenance invalide');
  if(!authorize(action,copy(p),copy(ctx)))fail('Action non autorisée');
  if(!guard(action,copy(p),copy(ctx),copy(state)))fail('Condition du TP non remplie');
  const s=copy(state), now=String(clock()), id=()=>String(s.next++);
  if(!Number.isFinite(Date.parse(now)))fail('Horloge invalide');
  let previousText;
  let t=s.tickets.find(t=>t.id===p.ticketId);
  const ref=(kind,v)=>{if(v==null||v==='')return null;if(!s.catalogs[kind].some(x=>x.id===v))fail('Référence de catalogue inconnue');return v};
  const assign=v=>v==null?null:tech(v);
  const current=()=>{if(active(t)!==who.id)fail('Technicien non chargé du ticket')};
  const available=v=>{if(!v||busy(s,v,t.id))fail('Technicien indisponible')};
  const status=(...allowed)=>{if(!allowed.includes(t.status))fail('Transition interdite')};
  const finish=()=>{current();if(t.escalation&&!allowN2Finish)fail('Fin réservée au N1')};
  const change=v=>{t.status=v;t.updatedAt=now};
  const flow=t&&ticketDialogue(s,t);
  let exchange;
  if(flow){
   const outbound=action==='note.add'&&p.sendToRequester===true;
   if(outbound||action==='dialogue.advance'){
    current();
    if(t.escalation||ctx.provenance!=='student'||flow.confirmed)fail('Échange indisponible');
    exchange={script:flow.script,index:flow.index};
    if(outbound&&(flow.sent||t.status!=='En cours'))fail('Réponse déjà envoyée ou ticket à reprendre');
   }
   if(action==='note.edit'&&s.events.some(e=>e.exchange&&e.details?.noteId===p.noteId))fail('Réponse déjà envoyée');
   if(action==='close'&&!flow.confirmed)fail('Confirmation du demandeur attendue');
   if(action==='resolve'&&(!flow.sent||!flow.requiresResolution))fail('Terminez les échanges avant la résolution');
   if(['reject','impossible'].includes(action))fail('Le scénario pilote la réponse du demandeur');
   if(action==='resume'&&flow.sent&&!flow.requiresResolution)fail('Consultez la réponse du demandeur avant de reprendre');
   if(action==='escalate'&&(flow.sent||flow.confirmed))fail('Échange en cours avec le demandeur');
  }else if(action==='dialogue.advance'||(action==='note.add'&&p.sendToRequester))fail('Aucun dialogue pour ce ticket');
  const qualify=()=>{for(const k of ['type','category','urgency','impact','source','requester','asset','description','title'])if(Object.hasOwn(p,k)){
   let v=p[k]; if(k==='type'&&v!=null&&!['Incident','Demande'].includes(v))fail('Type invalide');
   if(k==='category'||k==='source')v=ref(k,v);
   if(k==='urgency'||k==='impact')v=level(v);
   if(k==='title')v=required(v);
   if(['requester','asset'].includes(k)&&v!=null&&(typeof v!=='string'||!v.trim()))fail('Référence invalide');
   if(k==='description')v=validateC2EditorContent(v);
   t[k]=v;
  }t.priority=priority(t.urgency,t.impact)};
  if(action.startsWith('catalog.')){
   const list=s.catalogs[p.kind];if(!Array.isArray(list))fail('Catalogue inconnu');
   const item=list.find(x=>x.id===p.id);
   if(action==='catalog.add')list.push({id:'c'+id(),label:required(p.label)});
   else if(!item)fail('Entrée inconnue');
   else if(action==='catalog.move'){if(!Number.isInteger(p.index)||p.index<0||p.index>=list.length)fail('Position invalide');list.splice(list.indexOf(item),1);list.splice(p.index,0,item);}
   else if(action==='catalog.rename')item.label=required(p.label);
   else if(action==='catalog.remove'){if(s.tickets.some(t=>t[p.kind]===item.id))fail('Entrée utilisée');list.splice(list.indexOf(item),1)}
   else fail('Action inconnue');
  }else if(action==='create'){
   const n=id();t={id:'T'+n,number:1+Math.max(0,...s.tickets.map(x=>x.number)),title:required(p.title),description:'',source:null,creator:who.id,requester:null,asset:null,type:null,category:null,urgency:null,impact:null,priority:null,assignee:assign(p.assignee),status:'Nouveau',createdAt:now,updatedAt:now,assignedAt:p.assignee?now:null,startedAt:null,issue:null,previous:p.previous??null,notes:[],escalations:[],escalation:null,waitReason:null};
   if(t.previous&&!s.tickets.some(x=>x.id===t.previous&&x.status==='Clôturé'))fail('Ticket précédent non clôturé');
   qualify();s.tickets.push(t);
  }else{
   if(!t||t.status==='Clôturé')fail('Ticket absent ou clôturé');
   switch(action){
    case 'qualify':if(!eligible(who)||t.escalation?.n2===who.id)fail('Qualification réservée à une intervention N1');qualify();break;
    case 'assign':status('Nouveau','En cours','En attente');if(t.escalation)fail('Escalade active');{const a=assign(p.assignee);if(t.status==='En cours')available(a);if(t.status==='En attente'&&!a)fail('Affectation requise pour reprendre');t.assignee=a;t.assignedAt=now;}break;
    case 'start':status('Nouveau');current();available(who.id);t.startedAt=now;change('En cours');break;
    case 'wait':status('En cours');current();t.waitReason=required(p.reason);change('En attente');break;
    case 'resume':status('En attente');current();available(who.id);t.waitReason=null;t.issue=null;change('En cours');break;
    case 'escalate':status('En cours');current();if(!eligible(who)||p.n2===who.id||p.n2===t.assignee)fail('Escalade interdite');{
     const n2=tech(p.n2,2);available(n2);
     if(t.escalation)t.escalations.push({...t.escalation,transferredAt:now,transferredTo:n2});
     t.escalation={n1:t.assignee,n2,at:now,returnedAt:null};
    }break;
    case 'return':status('En cours','En attente','Résolu');current();if(!t.escalation)fail('Aucune escalade');
     {
      const previous=t.escalation;
      // Restitution atomique : sortir de l'escalade avant d'appliquer l'attente éventuelle.
      t.escalations.push({...previous,returnedAt:now});t.escalation=null;
      if(t.status!=='Résolu'&&busy(s,t.assignee,t.id)){t.waitReason='Technicien indisponible';change('En attente');}
     }break;
    case 'dialogue.advance':{
     if(!flow.ready)fail('Réponse indisponible à cette étape');
     if(s.dialogues[flow.script].steps[flow.index].kind==='dispute'){
      available(who.id);t.issue=null;change('En cours');
     }
    }break;
    case 'note.add':current();status('En cours','En attente','Résolu');t.notes.push({id:'N'+id(),text:validateC2EditorContent(p.text,{required:true}),author:who.id,provenance:ctx.provenance??'actor',step:ctx.step??null,createdAt:now,modifiedAt:null});break;
    case 'note.edit':{const n=t.notes.find(n=>n.id===p.noteId);if(!n||n.author!==who.id)fail('Suivi non modifiable');// Conserver seulement le texte déjà enregistré, sans image ni HTML.
     if(ctx.provenance==='student'&&n.provenance==='student'){
      const parts=typeof n.text==='string'?[n.text]:n.text.ops.map(op=>op.insert);
      if(parts.every(v=>typeof v==='string')){
       const prior=parts.join('');
       if(prior.length<=4096)previousText=prior;
      }
     }
     n.text=validateC2EditorContent(p.text,{required:true});n.modifiedAt=now;}break;
    case 'resolve':status('En cours');finish();t.issue='fixed';change('Résolu');break;
    case 'impossible':status('En cours');finish();if(!allowImpossible)fail('Issue indisponible');t.issue='impossible';if(p.reason){t.waitReason=required(p.reason);change('En attente');}else{t.waitReason=null;}break;
    case 'reject':status('Résolu');available(active(t));t.issue=null;change('En cours');break;
    case 'close':finish();if(t.status!=='Résolu'&&!(t.issue==='impossible'&&['En cours','En attente'].includes(t.status)))fail('Issue requise');if(!canClose(copy(t),copy(ctx)))fail('Clôture non autorisée par le TP');if(t.escalation){t.escalations.push({...t.escalation,closedAt:now});t.escalation=null;}change('Clôturé');break;
    default:fail('Action inconnue');
   }
   t.updatedAt=now;
  }
  s.revision++;s.events.push({revision:s.revision,action,ticketId:t?.id??null,actor:who.id,provenance:ctx.provenance??'actor',step:ctx.step??null,at:now,status:t?.status??null,issue:t?.issue??null,details:action.startsWith('note.')?{noteId:action==='note.add'?t.notes.at(-1).id:p.noteId,...(previousText!==undefined?{previousText}:{})}:action==='return'?{...copy(p),assignee:t.assignee,...(t.status==='En attente'?{reason:t.waitReason}: {})}:copy(p)});
  if(exchange)s.events.at(-1).exchange=exchange;
  if(t&&s.dialogues)ticketDialogue(s,t);
  state=s;emit();return t?copy(t):null;
 }
 function restore(raw){
  const s=copy(typeof raw==='string'?JSON.parse(raw):raw);
  if(s?.version!==2)fail('Sauvegarde D3 incompatible : identifiants Users requis');
  if(JSON.stringify(s.scope??null)!==JSON.stringify(instanceScope)||!Number.isSafeInteger(s.next)||s.next<1||!Array.isArray(s.tickets)||!Array.isArray(s.events)||!Number.isSafeInteger(s.revision)||!Array.isArray(s.catalogs?.source)||!Array.isArray(s.catalogs?.category))fail('Sauvegarde invalide');
  const ids=new Set(),occupied=new Set();
  const date=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
  const optionalDate=v=>v===null||date(v);
  const refId=v=>v===null||typeof v==='string'&&v.trim().length>0;
  const provenance=v=>['actor','student','simulated','system'].includes(v);
  for(const t of s.tickets){if(ids.has(t.id)||!statuses.includes(t.status)||typeof t.title!=='string'||!Array.isArray(t.notes)||!Array.isArray(t.escalations)||t.priority!==priority(level(t.urgency),level(t.impact)))fail('Ticket invalide');ids.add(t.id);if(t.status==='En cours'){const a=active(t);if(!actor(a)||occupied.has(a))fail('Occupation invalide');occupied.add(a)}}
  const allIds=new Set();let max=0;
  const unique=(v,prefix)=>{if(typeof v!=='string'||v[0]!==prefix||!Number.isSafeInteger(Number(v.slice(1)))||Number(v.slice(1))<1||String(Number(v.slice(1)))!==v.slice(1)||allIds.has(v))fail('Identifiant invalide');allIds.add(v);max=Math.max(max,Number(v.slice(1)))};
  for(const kind of ['source','category']){const seen=new Set();for(const x of s.catalogs[kind]){if(typeof x.id!=='string'||seen.has(x.id)||!required(x.label))fail('Catalogue invalide');seen.add(x.id);if(x.id.startsWith('c'))unique(x.id,'c');}}
  const nums=new Set();
  for(const t of s.tickets){unique(t.id,'T');if(!Number.isSafeInteger(t.number)||t.number<1||nums.has(t.number)||!actor(t.creator)||!required(t.title))fail('Ticket invalide');nums.add(t.number);
   if(t.assignee!=null){historicalTech(t.assignee);if(t.status!=='Clôturé')tech(t.assignee);}
   if(!date(t.createdAt)||!date(t.updatedAt)||!optionalDate(t.assignedAt)||!optionalDate(t.startedAt)||!refId(t.requester)||!refId(t.asset)||![null,'Incident','Demande'].includes(t.type)||!(t.waitReason===null||typeof t.waitReason==='string'))fail('Champs du ticket invalides');
   validateC2EditorContent(t.description);
   for(const k of ['source','category'])if(t[k]!=null&&!s.catalogs[k].some(x=>x.id===t[k]))fail('Catalogue référencé absent');
   if(t.previous!=null&&!s.tickets.some(x=>x.id===t.previous&&x.id!==t.id&&x.status==='Clôturé'))fail('Lien invalide');
   if(t.escalation){tech(t.escalation.n1);tech(t.escalation.n2,2);if(t.escalation.n1!==t.assignee||t.escalation.n2===t.assignee||t.status==='Clôturé')fail('Escalade invalide')}
   for(const e of t.escalations){historicalTech(e.n1);historicalTech(e.n2);if(e.n1===e.n2)fail('Escalade historique invalide');if(e.transferredTo!=null){historicalTech(e.transferredTo);if(e.transferredTo===e.n1||e.transferredTo===e.n2||!date(e.transferredAt))fail('Transmission historique invalide');}}
   for(const n of t.notes){unique(n.id,'N');if(!actor(n.author)||!date(n.createdAt)||!optionalDate(n.modifiedAt)||!provenance(n.provenance))fail('Suivi invalide');validateC2EditorContent(n.text,{required:true})}
   if(![null,'fixed','impossible'].includes(t.issue)||t.status==='Résolu'&&t.issue!=='fixed'||t.status==='Clôturé'&&!t.issue)fail('Issue invalide');
  }
  const actions=['dialogue.advance','create','qualify','assign','start','wait','resume','escalate','return','note.add','note.edit','resolve','impossible','reject','close','catalog.add','catalog.rename','catalog.remove','catalog.move'];
  if(s.next<=max||s.revision!==s.events.length||s.events.some((e,i)=>e.revision!==i+1||!actions.includes(e.action)||!actor(e.actor)||!provenance(e.provenance)||!date(e.at)||e.ticketId!==null&&!ids.has(e.ticketId)))fail('Révision invalide');
  for(const event of s.events){
   if(event.details?.previousText!==undefined&&(event.action!=='note.edit'||typeof event.details.previousText!=='string'||event.details.previousText.length>4096))fail('Version de suivi invalide');
   if(event.details && Object.hasOwn(event.details,'description'))validateC2EditorContent(event.details.description);
   if(['assign','create'].includes(event.action)&&event.details?.assignee!=null)historicalTech(event.details.assignee);
   if(event.action==='escalate')historicalTech(event.details?.n2);
  }
  validateDialogues(s,actor);
  state=s;emit();
 }
 for(const entry of initialTickets)command('create',entry.payload,entry.context);
 const initial=copy(state);
 return {command,getActor:id=>{const a=actor(id);return a?copy(a):null},listTechnicians:()=>copy(actorSource.listTechnicians()),hasOpenResponsibility:id=>openResponsibility(state,id),assignmentRoute,assignedCount:id=>state.tickets.filter(t=>t.status!=='Clôturé'&&t.assignee===id).length,currentTicket:id=>{const t=state.tickets.find(t=>t.status==='En cours'&&active(t)===id);return t?copy(t):null},observe:()=>copy(state),export:()=>copy(state),restore,reset:()=>{state=copy(initial);emit()},subscribe:f=>{listeners.add(f);return()=>listeners.delete(f)},isBusy:id=>busy(state,id),list:({sort='newest',status=null,assignee=null,query=''}={})=>{
 if(sort==='priority'&&!prioritySort)fail('Tri indisponible');
 return copy(state.tickets.filter(t=>(!status||t.status===status)&&(!assignee||t.assignee===assignee)&&(''+t.number+' '+t.title+' '+c2EditorPlainText(t.description)).toLowerCase().includes(query.toLowerCase())).sort((a,b)=>sort==='priority'?(b.priority??0)-(a.priority??0)||a.createdAt.localeCompare(b.createdAt)||a.number-b.number:sort==='oldest'?a.createdAt.localeCompare(b.createdAt)||a.number-b.number:b.createdAt.localeCompare(a.createdAt)||b.number-a.number));
 }};
}
