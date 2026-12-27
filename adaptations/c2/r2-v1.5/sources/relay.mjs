// Adaptation C2 limitee au cadre R2D3 de meme origine.
function ensureParkUUID(inner){
 const c=inner.crypto;
 if(typeof c?.randomUUID==="function")return;
 if(typeof c?.getRandomValues!=="function")throw Error("Generateur aleatoire indisponible.");
 Object.defineProperty(c,"randomUUID",{configurable:true,writable:true,value:function randomUUID(){
  const b=c.getRandomValues(new Uint8Array(16));
  b[6]=(b[6]&15)|64;
  b[8]=(b[8]&63)|128;
  const h=Array.from(b,x=>x.toString(16).padStart(2,"0")).join("");
  return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join("-");
 }});
}
import {mountPedagogicalPark} from './30.1.0/src/pedagogical-bridge-v30-1.js';
const app=document.querySelector('meta[name=app]').content;
if(parent===window||app===location.origin)throw Error('Contexte invalide');
let bound=false;
window.addEventListener('message',async e=>{
 if(bound||e.origin!==app||e.source!==parent||e.data?.kind!=='launch'||e.ports.length!==1)return;
 bound=true;
 const port=e.ports[0],{park,actorId,supportLevel}=e.data;
 let active=null,instance,ack;
 port.onmessage=async({data:d})=>{
  if(d.kind==='ack'&&ack&&active===d.id){const done=ack;ack=null;done(d.result);return}
  if(!instance||active!==null||d.kind!=='snapshot'||!Number.isSafeInteger(d.id))return;
  active=d.id;
  try{const result=await instance.submit();port.postMessage({kind:'result',id:d.id,result})}
  finally{active=null;ack=null}
 };
 try{
 instance=await mountPedagogicalPark({iframe:document.querySelector('iframe'),applicationUrl:'./30.1.0/index.html',park,actorId,supportLevel,
 deposit:({state,actorId})=>new Promise(resolve=>{ack=resolve;port.postMessage({kind:'state',id:active,state,actorId})})});
 ensureParkUUID(document.querySelector("iframe").contentWindow);
 if(e.data.observe===true){
  const inner=document.querySelector('iframe').contentWindow;
  const signal=()=>port.postMessage({kind:'activity'});
  for(const name of ['click','change','input','drop','submit','keyup','pointerup'])inner.addEventListener(name,signal,true);
  inner.addEventListener('blur',signal);
 }
 port.postMessage({kind:'started'})
 }catch(e){port.postMessage({kind:'error',message:e.message})}
});
parent.postMessage({kind:'park-ready'},app);
