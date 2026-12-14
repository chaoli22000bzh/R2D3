/* Adaptateur visuel ChatCore 0.1. Les réponses restent déterministes.
 * L'animation ne modifie ni l'historique du moteur ni les faits techniques. */
(function(global){
 'use strict';
 function mount(target,scenario,options={}){
   const root=typeof target==='string'?document.querySelector(target):target;
   if(!root)throw Error('ChatCore UI : élément introuvable');
   const chat=options.source||global.ChatCore.create(scenario);
   const client=scenario.clientName||'Client';
   root.classList.add('chatcore');
   root.innerHTML='<div class="cc-head"><span class="cc-avatar" aria-hidden="true"></span><div><strong class="cc-person"></strong><small>Conversation de support</small></div></div><div class="cc-history" role="log" aria-live="polite" aria-relevant="additions"></div><div class="cc-compose"><strong>Quel message veux-tu envoyer ?</strong><div class="cc-choices" role="group" aria-label="Messages à envoyer directement"></div><p class="cc-hint" aria-live="polite">Clique sur une phrase pour envoyer le message.</p></div>';
   root.querySelector('.cc-person').textContent=client;
   if(options.source)root.querySelector('.cc-compose > strong').textContent='Phrases proposées';
   root.querySelector('.cc-avatar').textContent=client.split(/\s+/).map(x=>x[0]).join('').slice(0,2).toUpperCase();
   const historyHost=root.querySelector('.cc-history'),choiceHost=root.querySelector('.cc-choices'),hint=root.querySelector('.cc-hint');
   const reducedMotion=!!(global.matchMedia&&global.matchMedia('(prefers-reduced-motion: reduce)').matches);
   let rendered=0,typing=null,destroyed=false,first=true,lastReset=null,lastMessages=[];
   let typingSpeed=scenario.typingSpeed??'slow';
   function scrollEnd(){historyHost.scrollTop=historyHost.scrollHeight;}
   function cancelTyping(){
     if(typing){clearTimeout(typing.timer);typing=null;}
   }
   function makeBubble(message){
     const bubble=document.createElement('div');
     if(message.role==='technical'){
       bubble.className='cc-technical '+(message.style||'');
       const title=document.createElement('strong');title.textContent=message.text;bubble.append(title);
       for(const part of Array.isArray(message.observation)?message.observation:[message.observation]){
         if(part==null)continue;const data=typeof part==='string'?{type:'text',text:part}:part;
         if(data.type==='image'){const fig=document.createElement('figure'),img=document.createElement('img');img.src=data.src;img.alt=data.alt||'';fig.append(img);if(data.caption){const cap=document.createElement('figcaption');cap.textContent=data.caption;fig.append(cap);}bubble.append(fig);}
         else{const node=document.createElement(data.type==='command'?'pre':'p');node.textContent=data.text||'';bubble.append(node);}
       }
       historyHost.append(bubble);return null;
     }
     bubble.className='cc-bubble '+(message.role==='client'?'cc-client':'cc-me');
     const name=document.createElement('strong');
     name.className='cc-author';name.textContent=message.role==='client'?client:'Moi';
     const body=document.createElement('p');
     // Une seule annonce accessible, pas une annonce répétée à chaque lettre.
     body.setAttribute('aria-label',message.text);
     bubble.append(name,body);
     historyHost.append(bubble);
     return body;
   }
   function renderChoices(){
     choiceHost.replaceChildren();
     hint.textContent=options.source?'Clique sur une phrase pour l’envoyer.':'Clique sur une phrase pour envoyer le message.';
     let category=null;
     chat.available().forEach(item=>{
       if(item.category&&item.category!==category){category=item.category;const heading=document.createElement('strong');heading.className='cc-category';heading.textContent=category;choiceHost.append(heading);}
       const b=document.createElement('button');
       b.type='button';b.className='cc-choice';b.textContent=item.text;
       if(item.subtitle){const sub=document.createElement('small');sub.className='cc-subtitle';sub.textContent=item.subtitle;b.append(sub);}
       if(item.visited)b.classList.add('cc-visited');
       b.disabled=!!typing||!!item.disabled;
       b.addEventListener('click',()=>{if(!typing&&!destroyed)chat.send(item.id);});
       choiceHost.append(b);
     });
     skip.hidden=!typing;
     if(typing)hint.textContent=client+' écrit…';
     else if(!choiceHost.childElementCount)hint.textContent='Plus de message proposé pour le moment.';
   }
   function finishTyping(){
     if(!typing)return;
     const item=typing;clearTimeout(item.timer);typing=null;
     item.body.textContent=item.message.text;
     scrollEnd();renderChoices();
   }
   function animateReply(message){
     const body=makeBubble(message);
     const chars=Array.from(message.text);
     if(reducedMotion||chars.length===0){
       body.textContent=message.text;
       scrollEnd();
       return;
     }
     // Une lettre à la fois, vitesse configurable par scénario (lent 65, normal 35, rapide 15 ms).
     const profiles={slow:65,normal:35,fast:15};
     const setting=typingSpeed;
     const tickMs=typeof setting==='number'&&Number.isFinite(setting)
       ?Math.max(10,Math.min(200,setting))
       :(profiles[setting]??profiles.slow);
     typing={body,message,chars,index:0,timer:null};
     function tick(){
       if(destroyed||!typing||typing.body!==body)return;
       const item=typing;
       item.index=Math.min(chars.length,item.index+1);
       body.textContent=chars.slice(0,item.index).join('');
       scrollEnd();
       if(item.index>=chars.length){finishTyping();return;}
       item.timer=setTimeout(tick,tickMs);
     }
     typing.timer=setTimeout(tick,280);
   }
   function show(state){
     if(destroyed)return;
     const reset=state.resetKey??null;
     if(reset!==lastReset||state.history.length<rendered||lastMessages.some((m,i)=>JSON.stringify(m)!==JSON.stringify(state.history[i]))){
       cancelTyping();historyHost.replaceChildren();rendered=0;
     }
     const replay=first||reset!==lastReset;lastReset=reset;first=false;
     const newMessages=state.history.slice(rendered);
     // Si un fait technique est communiqué pendant une réponse en cours, l'animation continue.
     // Une nouvelle conversation ou un retour historique ne laisse aucun minuteur orphelin.
     if(newMessages.length&&typing)finishTyping();
     newMessages.forEach((message,index)=>{
       if(!replay&&message.role==='client'&&message.id!=='greeting'&&index===newMessages.length-1)animateReply(message);
       else{const body=makeBubble(message);if(body)body.textContent=message.text;scrollEnd();}
     });
     lastMessages=JSON.parse(JSON.stringify(state.history));
     rendered=state.history.length;
     renderChoices();
   }
   const skip=document.createElement('button');skip.type='button';skip.className='cc-skip';skip.textContent='Afficher la réponse entière';skip.hidden=true;skip.onclick=finishTyping;hint.after(skip);
   const unsubscribe=chat.subscribe(show);
   return Object.freeze({
     chat,
     restart:()=>{cancelTyping();return chat.restart?.();},
     notify:event=>chat.notify?.(event),
     setFacts:patch=>chat.setFacts?.(patch),
     setTypingSpeed:value=>{if(value!=='slow'&&value!=='normal'&&value!=='fast'&&!(typeof value==='number'&&Number.isFinite(value)))throw Error('ChatCore UI : vitesse invalide');typingSpeed=value;return typingSpeed;},
     destroy:()=>{destroyed=true;cancelTyping();unsubscribe();root.replaceChildren();root.classList.remove('chatcore');}
   });
 }
 global.ChatCoreUI=Object.freeze({version:'0.1.0',mount});
})(window);
