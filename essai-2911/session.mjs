// Ce banc autonome ne contacte ni C² ni un serveur de dépôt.
const el=id=>document.getElementById(id);
const say=t=>el('msg').textContent=t;
const slots=new Map(),drafts=new Map(),locks=new Map();
const key='r2d3.essai2911';
let visits=0,base,tech,bank,active=false,engine,delay,running,again=false,seq=0,broken=false;
const saved=()=>JSON.parse(sessionStorage.getItem(key)||'null');
const windows=()=>[1,2].filter(n=>slots.has(n)&&!slots.get(n).closed);
function release(n){for(const [id,v] of locks)if(v===n)locks.delete(id)}
function status(){
 for(const [n,w] of slots)if(w.closed){release(n);slots.delete(n)}
 const list=windows();
 el('both').hidden=list.length>0;
 for(const n of [1,2])el(n===1?'a':'b').classList.toggle('primary',list.length===1&&!list.includes(n));
 el('status').textContent=list.length===2?'Les deux fenêtres sont ouvertes.':list.length?'Fenêtre '+list[0]+' ouverte.':'';
 for(const n of [1,2])el(n===1?'a':'b').textContent=(list.includes(n)?'Afficher':'Ouvrir')+' la fenêtre '+n;
}
function openView(n){
 status();
 const existing=slots.get(n);
 if(existing){existing.focus();return true}
 const w=window.open('./vue.html?mode=pedagogical&vue='+n,'_blank','popup,width=1120,height=820,left='+(n===1?20:140)+',top='+(n===1?30:80)+',resizable=yes,scrollbars=yes');
 if(w)slots.set(n,w);
 status();return !!w;
}
function launch(ids){
 const blocked=ids.filter(n=>!openView(n));
 
 if(blocked.length)el('status').textContent='Ouverture bloquée. Clique sur « Ouvrir la fenêtre '+blocked[0]+' » ou autorise les fenêtres de ce site.';
}
el('both').onclick=()=>launch([1,2]);el('a').onclick=()=>launch([1]);el('b').onclick=()=>launch([2]);
el('file').onchange=async()=>{
 el('who').hidden=true;
 try{
  const f=el('file').files[0];if(!f)return;
  base=JSON.parse(await f.text());
  if(base.format!=='r2d3-functional-state'||base.version!==2)throw Error('Parc fonctionnel V2 requis.');
  const people=base.users.users.filter(x=>x.active&&[1,2].includes(x.supportLevel));
  if(!people.length)throw Error('Aucun technicien actif.');
  el('actor').replaceChildren(...people.map(x=>new Option(x.firstName+' '+x.lastName+' · N'+x.supportLevel,x.id)));
  const alex=people.find(x=>x.lastName.toUpperCase()==='RIEDONES'&&x.supportLevel===1);
  if(alex)el('actor').value=alex.id;
  el('who').hidden=false;say(f.name);
 }catch(e){say('Import impossible. '+e.message)}
};
function schedule(){
 if(!active)return;
 if(running)again=true;
 clearTimeout(delay);delay=setTimeout(()=>save().catch(()=>{}),420);
}
function report(state){
 const entries=state.pedagogicalTrace?.entries||[];
 const labels={'ui.asset.open':'Ouverture de fiche','users.associate':'Affectation','cable.connect':'Raccordement','cable.detach':'Débranchement','d3.note.add':'Note ou réponse','d3.create':'Création du ticket','d3.start':'Prise en charge'};
 el('proof').textContent=entries.length+' actions tracées · '+drafts.size+' brouillon(s) de message';
 el('actions').replaceChildren(...entries.slice(-8).reverse().map(e=>{
  const li=document.createElement('li');li.textContent=[e.sequence,labels[e.action]||e.action,e.context?.ticketId,e.outcome?.status].filter(Boolean).join(' · ');return li
 }));
}
function deposit({state}){
 const copy=JSON.stringify({state,actor:tech.id,drafts:[...drafts]});
 sessionStorage.setItem(key,copy);
 report(state);say('Enregistrement local confirmé à '+new Date().toLocaleTimeString('fr-FR'));broken=false;
 return {ok:true,depositId:'essai-'+(++seq),revision:seq};
}
async function save(){
 if(running){again=true;return running}
 clearTimeout(delay);delay=null;
 running=(async()=>{
  do{
   again=false;
   const receipt=await bank.submitPedagogicalWork();
   if(!receipt.ok)throw Error(receipt.message||'Conflit de sauvegarde');
  }while(again);
 })();
 try{await running}catch(e){broken=true;say('Enregistrement non confirmé. Garde les fenêtres ouvertes et réessaie. '+e.message);throw e}
 finally{running=null}
}
el('save').onclick=()=>save().catch(()=>{});
el('export').onclick=async()=>{
 try{
  await save();
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(saved().state,null,2)],{type:'application/json'}));
  a.download='Parc-traces-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }catch(e){say('Export impossible. '+e.message)}
};
function prepare(state,id,notes=[]){
 if(engine)return;
 tech=state.users.users.find(u=>u.id===id&&u.active&&[1,2].includes(u.supportLevel));
 if(!tech)return say('Technicien indisponible.');
 base=state;for(const [k,v] of notes)drafts.set(k,v);
 el('name').textContent=tech.firstName+' '+tech.lastName+' · N'+tech.supportLevel;
 el('load').hidden=true;say('Ouverture du parc…');
 engine=document.createElement('iframe');engine.hidden=true;
 engine.src='./vue.html?mode=pedagogical&vue=0';document.body.append(engine);
}
el('start').onclick=()=>{
 if(sessionStorage.getItem(key)&&!confirm('Remplacer la sauvegarde locale de cet essai ?'))return;
 prepare(base,el('actor').value)
};
try{el('resume').hidden=!saved()}catch{say('Stockage de session indisponible.')}
el('resume').onclick=()=>{const r=saved();prepare(r.state,r.actor,r.drafts)};
window.joinTrial=(w,n)=>{
 if(n===0?engine?.contentWindow!==w:!active||slots.get(n)!==w)throw Error('Vue inconnue');
 return {
  launch:{park:structuredClone(base),actorId:tech.id,supportLevel:tech.supportLevel,deposit},
  create(factory,options){
   if(n===0){if(bank)throw Error('Moteur déjà chargé');bank=factory(options);return bank}
   return bank;
  },
  ready(){
   if(n===0){active=true;bank.assembly.subscribe(schedule);bank.tickets.subscribe(schedule);el('panel').hidden=false;schedule();setInterval(status,800)}
  },
  error(e){say('Démarrage impossible. '+e.message+'. Actualise cet onglet pour recommencer.')},
  claim(id){
   if(!n)return true;
   status();release(n);
   if(!id)return true;
   if(locks.has(id))return false;
   locks.set(id,n);return true;
  },
  draft:id=>structuredClone(drafts.get(id)),
  write(id,value){if(locks.get('t'+id)!==n)return;if(value)drafts.set(id,structuredClone(value));else drafts.delete(id);schedule()},
  async confirmDraft(id,value){
   const owns=()=>slots.get(n)===w&&locks.get('t'+id)===n;
   if(!owns())return false;
   this.write(id,value);
   await save();
   const stored=new Map(saved()?.drafts).get(id)??null;
   return owns()&&JSON.stringify(stored)===JSON.stringify(value);
  },
  // Compteur de l'essai, hors du format de correction V29.10.
  consulted(){el('visits').textContent='Ouvertures de Techniciens pendant cet essai : '+(++visits)+' (hors notation)'},
  schedule,
  leave(){if(slots.get(n)===w){release(n);slots.delete(n);schedule()}}
 };
};
window.addEventListener('beforeunload',e=>{if(active&&(windows().length||broken||running||delay)){e.preventDefault();e.returnValue=''}});
window.addEventListener('pagehide',()=>{for(const w of slots.values())if(!w.closed)w.close()});
