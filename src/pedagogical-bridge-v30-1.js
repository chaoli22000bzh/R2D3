// Interface interne de montage et de dépôt de l'hôte, hors des six services H1.
const protocol="r2d3-pedagogical-30.1";
const fail=(code,message)=>({ok:false,code,message});
const codes=new Set(["UNAVAILABLE","UNAUTHORIZED","INVALID","CONFLICT","TOO_LARGE","FAILED"]);
const ack=r=>r?.ok===true&&typeof r.data?.depositId==="string"&&r.data.depositId.trim()&&
 Number.isSafeInteger(r.revision)&&r.revision>=0
 ?{ok:true,depositId:r.data.depositId,revision:r.revision}
 :r?.ok===false&&codes.has(r.code)?fail(r.code,"Dépôt non confirmé."):fail("FAILED","Dépôt non confirmé.");
const validActor=({actorId,supportLevel})=>typeof actorId==="string"&&actorId.trim()&&actorId!=="system-admin"&&[1,2].includes(supportLevel);

export async function mountPedagogicalPark({iframe,applicationUrl,park,actorId,supportLevel,deposit,timeoutMs=30000}){
 if(!iframe||typeof deposit!=="function"||!validActor({actorId,supportLevel})||!Number.isFinite(timeoutMs)||timeoutMs<=0)
  throw Error("Paramètres pédagogiques invalides.");
 const win=iframe.ownerDocument.defaultView;
 const url=new URL(applicationUrl,win.location.href);
 if(url.origin!==win.location.origin||!["http:","https:"].includes(url.protocol))throw Error("Origine pédagogique non autorisée.");
 url.searchParams.set("mode","pedagogical");
 const channel=new MessageChannel(),port=channel.port1;
 let closed=false,initialized=false,sequence=0,pending=null;
 const cleanup=()=>{win.removeEventListener("message",ready);port.close();};
 function ready(event){
  if(initialized||closed||event.origin!==url.origin||event.source!==iframe.contentWindow||
   event.data?.protocol!==protocol||event.data.type!=="ready")return;
  initialized=true;
  iframe.contentWindow.postMessage({protocol,type:"launch",park,actorId,supportLevel},url.origin,[channel.port2]);
 }
 const started=new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error("Démarrage pédagogique non confirmé.")),timeoutMs);
  port.onmessage=async({data:m})=>{
   if(closed||m?.protocol!==protocol)return;
   if(m.type==="started"||m.type==="startupFailed"){
    clearTimeout(timer);
    if(m.type==="started")resolve();else reject(Error(m.message||"Parc pédagogique refusé."));
   }else if(m.type==="deposit"&&pending&&m.id===pending.id&&!pending.deposited){
    pending.deposited=true;
    let result;
    try{
     if(m.actorId!==actorId)result=fail("UNAUTHORIZED","Acteur non autorisé.");
     else result=ack(await deposit({state:m.state,actorId:m.actorId}));
    }catch{result=fail("FAILED","Dépôt non confirmé.");}
    if(!closed&&pending?.id===m.id)port.postMessage({protocol,type:"depositResult",id:m.id,result});
   }else if(m.type==="submitted"&&pending?.id===m.id){
    const p=pending;pending=null;clearTimeout(p.timer);p.resolve(m.result);
   }
  };
  win.addEventListener("message",ready);
  iframe.src=url.href;
 });
 try{await started;}catch(e){closed=true;cleanup();iframe.removeAttribute("src");throw e;}
 return Object.freeze({
  submit(){
   if(closed)return Promise.resolve(fail("UNAVAILABLE","Parc fermé."));
   if(pending)return Promise.resolve(fail("CONFLICT","Une remise est déjà en cours."));
   return new Promise(resolve=>{
    const id=++sequence;
    const timer=setTimeout(()=>{if(pending?.id===id){pending=null;resolve(fail("FAILED","Dépôt non confirmé."));}},timeoutMs);
    pending={id,resolve,timer,deposited:false};
    port.postMessage({protocol,type:"submit",id});
   });
  },
  destroy(){
   closed=true;
   if(pending){clearTimeout(pending.timer);pending.resolve(fail("FAILED","Parc fermé."));pending=null;}
   cleanup();iframe.removeAttribute("src");
  }
 });
}

// Enfant : une seule initialisation par la fenêtre parent et de même origine.
export function acceptPedagogicalLaunch(start){
 if(window.parent===window||!["http:","https:"].includes(location.protocol))return Promise.reject(Error("Hôte pédagogique requis."));
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{window.removeEventListener("message",receive);reject(Error("Contexte pédagogique absent."));},30000);
  async function receive(event){
   const m=event.data;
   if(event.origin!==location.origin||event.source!==window.parent||m?.protocol!==protocol||
    m.type!=="launch"||event.ports.length!==1)return;
   clearTimeout(timer);window.removeEventListener("message",receive);
   const port=event.ports[0];
   let current=null,submit;
   try{
    if(!validActor(m))throw Error("Acteur N1/N2 invalide.");
    submit=await start({park:m.park,actorId:m.actorId,supportLevel:m.supportLevel,deposit:({state,actorId})=>{
     if(!current||current.resolveDeposit)return Promise.resolve(fail("CONFLICT","Dépôt inattendu."));
     return new Promise(resolveDeposit=>{
      current.resolveDeposit=resolveDeposit;
      current.timer=setTimeout(()=>resolveDeposit(fail("FAILED","Dépôt non confirmé.")),30000);
      port.postMessage({protocol,type:"deposit",id:current.id,state,actorId});
     });
    }});
    port.onmessage=async({data:q})=>{
     if(q?.protocol!==protocol)return;
     if(q.type==="depositResult"&&current?.id===q.id&&current.resolveDeposit){
      clearTimeout(current.timer);current.resolveDeposit(q.result);return;
     }
     if(q.type!=="submit"||!Number.isSafeInteger(q.id))return;
     if(current){port.postMessage({protocol,type:"submitted",id:q.id,result:fail("CONFLICT","Une remise est déjà en cours.")});return;}
     current={id:q.id};
     let result;
     try{result=await submit();}catch{result=fail("FAILED","Dépôt non confirmé.");}
     clearTimeout(current.timer);current=null;
     port.postMessage({protocol,type:"submitted",id:q.id,result});
    };
    port.postMessage({protocol,type:"started"});resolve();
   }catch(error){port.postMessage({protocol,type:"startupFailed",message:error.message});port.close();reject(error);}
  }
  window.addEventListener("message",receive);
  window.parent.postMessage({protocol,type:"ready"},location.origin);
 });
}
