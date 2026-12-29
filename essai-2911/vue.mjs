// Adaptateurs chargés exclusivement par la carte des imports de vue.html.
import {createConvergence as create} from '../src/functional-host-v26.js';
import {mountParcView as mount} from '../src/parc-ui-v1.js';
import {mountD3 as tickets} from '../src/d3-ui-v1.js';
import {mountD3Technicians as technicians} from '../src/d3-ui-v1.js';

export function mountD3Technicians(root,options){
 const handle=technicians(root,options);
 if(n&&root.querySelector('.d3-technicians')){
  session.consulted();
  activity();
 }
 return handle;
}
const n=Number(new URL(location.href).searchParams.get('vue'));
const host=n?window.opener:window.parent;
const notice=document.getElementById('conflit');
const session=host?.joinTrial?.(window,n);
let readonly=false;
function claim(id){
 readonly=!session.claim(id);
 notice.hidden=!readonly;
 notice.textContent=readonly?'Fiche déjà ouverte dans l’autre fenêtre. Lecture seule. Reviens à la liste pour changer de fiche.':'';
}
function activity(){if(n)session.schedule()}
export function createConvergence(options){
 const shared=session.create(create,options);
 if(!n)return shared;
 // Un abonnement appartient à la vue. Fermer celle-ci ne ferme jamais le moteur.
 const cleanup=new Set();
 const local=service=>{
  if(!service?.subscribe)return service;
  return new Proxy(service,{get(target,key){
   if(key!=='subscribe')return target[key];
   return listener=>{
    const off=target.subscribe(listener);cleanup.add(off);
    return ()=>{cleanup.delete(off);off()}
   };
  }});
 };
 window.addEventListener('pagehide',()=>{
  for(const off of cleanup)try{off()}catch{}
  session.leave();
 },{once:true});
 return {...shared,assembly:local(shared.assembly),tickets:local(shared.tickets),parc:local(shared.parc),destroy(){}};
}
export function mountParcView(opts){

 const result=mount({...opts,initial:n===1?'Tickets':'Parc',
  onNavigate(path){claim(null);opts.onNavigate?.(path)},
  observe(action,p,target){
   if(action==='ui.asset.open'){
    claim('a'+target);
    if(readonly)for(const e of opts.root.querySelectorAll('.parc-detail,.parc-main > .parc-actions,.r2-detail-header button:not(.parc-back)'))e.inert=true;
   }
   opts.observe?.(action,p,target);activity();
  }});
 return result;
}
export function mountD3(root,opts){
 let number;
 const core={...opts.core,command(action,p,...rest){
  if(readonly)throw Error('Fiche ouverte en lecture seule');
  const current=number;
  const r=opts.core.command(action,p,...rest);
  if(action==='note.add'&&current)session.write(current,null);
  activity();return r;
 }};
 const message=value=>value.ops.every(op=>typeof op.insert==='string'&&!op.insert.trim())?null:value;
 return tickets(root,{...opts,core,
  saveMessageDraft:value=>!readonly&&number&&session.confirmDraft(number,message(value)),
  onNavigate(title){
   number=title?.match(/^#(\d+)/)?.[1];
   claim(number?'t'+number:null);
   opts.onNavigate?.(title);
   if(readonly)queueMicrotask(()=>{if(readonly)for(const e of root.querySelectorAll('.d3-detail-layout,.d3-ticket-heading button:not(:first-child)'))e.inert=true});
  },
  canAct:(...args)=>!readonly&&opts.canAct(...args),
  mountEditor(config){
   if(config.label!=='Message'||config.readOnly||!number||readonly)return opts.mountEditor(config);
   const id=number;
   const editor=opts.mountEditor({...config,value:session.draft(id)??config.value,
    onChange(...args){
     config.onChange?.(...args);
     session.write(id,message(editor.getValue()));
    }});
   return editor;
  }
 });
}
export async function acceptPedagogicalLaunch(start){
 if(!session){document.body.textContent='Ouvre cette vue depuis la page de l’essai.';return}
 try{
  document.title=n?'R2D3 • Fenêtre '+n:'Moteur de l’essai';
  document.querySelector('.parc-version').textContent='Essai 29.11 · '+n;
  await start(session.launch);
  session.ready();
  if(n){
   for(const event of ['click','change','drop','keydown','pointerup'])document.addEventListener(event,activity,true);
   const timer=setInterval(()=>{
    if(host.closed||!host.joinTrial){clearInterval(timer);document.body.inert=true;window.close()}
   },600);
   document.addEventListener('visibilitychange',activity);
  }
 }catch(e){session.error(e);throw e}
}
