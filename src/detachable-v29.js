import {mountAdminWindow} from "./r2-admin-window-v1.js";

function action(label,run){
 const button=document.createElement("button");
 button.type="button";
 button.textContent=label;
 button.onclick=run;
 return button;
}

// The opener owns the view. Moving its root never mounts a second application.
export function floatingView(title,mount,onClose=()=>{}){
 const shell=document.createElement("div"),root=document.createElement("div");
 shell.className="parc-ui floating-host";
 const opener=document.activeElement;
 const tray=action("Restaurer "+title,focus);
 tray.hidden=true;
 tray.className="floating-tray";
 shell.append(tray);
 document.body.append(shell);
 const minimize=action("Réduire",()=>{
  frame.hide();
  tray.hidden=false;
  tray.focus();
 });
 const detach=action("Détacher",openPopup);
 const frame=mountAdminWindow({root:shell,title,opener,onClose:destroy,
  closeLabel:"Fermer "+title,actions:[minimize,detach]});
 frame.content.append(root);
 let popup=null,closed=false,view,timer;
 const observer=new MutationObserver(syncTheme);
 function syncTheme(){
  if(!popup||popup.closed)return;
  const theme=document.documentElement.getAttribute("data-ctp-theme");
  const html=popup.document.documentElement;
  if(theme===null)html.removeAttribute("data-ctp-theme");
  else html.setAttribute("data-ctp-theme",theme);
 }
 function focus(){
  if(closed)return;
  if(popup&&!popup.closed){popup.focus();return;}
  if(popup)attach();
  tray.hidden=true;
  frame.show();
 }
 function attach(closePopup=true){
  if(!popup)return;
  const old=popup;
  popup=null;
  observer.disconnect();
  clearInterval(timer);
  if(root.parentNode!==frame.content)frame.content.append(root);
  tray.hidden=true;
  minimize.disabled=detach.disabled=false;
  if(!closed)frame.show();
  if(closePopup&&!old.closed)old.close();
 }
 function blocked(){
  attach();
  detach.textContent="Fenêtre bloquée · Réessayer";
  detach.focus();
 }
 function openPopup(){
  if(closed||popup)return;
  // A real same-origin URL supplies the referrer required by embedded tools.
  const url=new URL("./floating-view.html",import.meta.url);
  try{
   popup=window.open(url.href,"_blank","popup,width=1200,height=820");
   if(!popup||popup.closed)return blocked();
   minimize.disabled=detach.disabled=true;
   const child=popup,deadline=Date.now()+10000;
   timer=setInterval(()=>{
    if(child!==popup)return;
    try{
     if(child.closed||Date.now()>deadline)return blocked();
     const doc=child.document;
     if(doc.URL!==url.href||!doc.body?.hasAttribute("data-floating-view"))return;
     clearInterval(timer);
     present(child,doc);
    }catch{blocked();}
   },50);
  }catch{blocked();}
 }
 function present(child,doc){
   doc.body.replaceChildren();
   doc.title=title;
   doc.documentElement.lang=document.documentElement.lang;
   for(const el of document.querySelectorAll('link[rel=stylesheet],style')){
    const copy=el.cloneNode(true);
    if(el.href)copy.href=el.href;
    doc.head.append(copy);
   }
   syncTheme();
   observer.observe(document.documentElement,{attributes:true,attributeFilter:["data-ctp-theme"]});
   doc.body.className="parc-ui floating-popup";
   const bar=doc.createElement("div"),heading=doc.createElement("strong");
   heading.textContent=title;
   bar.className="floating-bar";
   bar.append(heading,action("Rattacher",()=>attach()),action("Fermer "+title,destroy));
   doc.body.append(bar,root);
   detach.textContent="Détacher";
   frame.hide();
   // An OS close may bypass pagehide. A stale child must never reclaim a later view.
   child.addEventListener("pagehide",()=>{if(child===popup)attach(false);},{once:true});
   timer=setInterval(()=>{if(child.closed&&child===popup)attach(false);},300);
 }
 function destroy(){
  if(closed)return;
  closed=true;
  window.removeEventListener("pagehide",destroy);
  attach();
  try{view?.destroy();}
  finally{frame.destroy();shell.remove();opener?.focus();onClose();}
 }
 try{frame.show();view=mount(root);}
 catch(error){destroy();throw error;}
 window.addEventListener("pagehide",destroy);
 return {destroy,focus};
}
