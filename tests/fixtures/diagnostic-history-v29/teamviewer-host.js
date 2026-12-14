
(function(global){
'use strict';
function create({host,getSession,origin=global.location.origin,document=global.document,events=global}){
  let frame=null,device=null,loaded=false,lastGrant=null,observer=null,session=null;
  function clear(){
    observer?.disconnect();observer=null;frame?.remove();frame=null;device=null;loaded=false;lastGrant=null;session=null;
  }
  function fit(){
    if(!frame||!loaded)return;
    try{const p=frame.contentDocument?.querySelector('.preview');if(p){const height=Math.ceil(p.getBoundingClientRect().height)+2;if(height>0)frame.style.height=height+'px';}}catch(_){}
  }
  function send(){
    if(!frame||!loaded||session!==getSession())return;
    const grant=session.authorizationFor(device),key=JSON.stringify(grant);
    if(key===lastGrant)return;
    lastGrant=key;
    frame.contentWindow.postMessage({type:'teamviewer:authorization',allowed:grant.allowed,partnerId:grant.allowed?grant.partnerId:'',password:grant.allowed?grant.password:''},origin);
  }
  function update(t){
    const current=getSession();
    if(t.selected!=='pc01'||t.connected.includes(t.selected)){clear();return;}
    if(frame&&(device!==t.selected||session!==current))clear();
    if(!frame){
      device=t.selected;session=current;
      const next=document.createElement('iframe');frame=next;next.title='TeamViewer';next.className='teamviewer-frame';
      next.referrerPolicy='same-origin';next.src='../../../vendor/teamviewer-v1/teamviewer.html?embed=1';
      next.addEventListener('load',()=>{
        if(frame!==next||session!==getSession())return;
        loaded=true;lastGrant=null;send();fit();
        try{const preview=next.contentDocument?.querySelector('.preview');if(preview&&global.ResizeObserver){observer?.disconnect();observer=new global.ResizeObserver(fit);observer.observe(preview);}}catch(_){}
      });
      host.append(next);
    }
    send();
  }
  function receive(event){
    if(!frame||!loaded||event.origin!==origin||event.source!==frame.contentWindow||event.data?.type!=='teamviewer:connected')return false;
    const current=getSession(),target=device;
    if(current!==session||!current.authorizationFor(target).allowed||current.getTechnical().selected!==target)return false;
    if(current.connectDevice(target)){clear();return true;}
    // Si une opération pédagogique est en cours, ne pas garder un formulaire verrouillé.
    clear();update(current.getTechnical());return false;
  }
  events.addEventListener('message',receive);
  return Object.freeze({update,reset:clear,destroy(){clear();events.removeEventListener('message',receive);}});
}
global.TeamViewerHost=Object.freeze({create});
})(window);
