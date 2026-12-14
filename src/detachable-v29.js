import {mountAdminWindow} from "./r2-admin-window-v1.js";

// One live subtree. The popup never boots the application.
export function floatingView(title,mount,onClose){
 const shell=document.createElement("div");
 shell.className="parc-ui";
 document.body.append(shell);
 const frame=mountAdminWindow({root:shell,title,onClose:destroy});
 const bar=shell.querySelector(".r2-admin-titlebar");
 bar.lastChild.setAttribute("aria-label","Fermer "+title);
 const root=document.createElement("div");
 const detach=document.createElement("button");
 detach.textContent="Détacher";
 bar.firstChild.after(detach);
 frame.content.append(root);
 frame.show();
 const view=mount(root);
 let popup,closed=false;
 function attach(){
  if(!popup)return;
  const old=popup;
  popup=null;
  frame.content.append(root);
  frame.show();
  if(!old.closed)old.close();
 }
 detach.onclick=()=>{
  popup=window.open("","_blank","popup,width=1080,height=800");
  if(!popup){detach.textContent="Fenêtre bloquée · Réessayer";return;}
  const doc=popup.document;
  doc.title=title;
  for(const el of document.querySelectorAll('link[rel=stylesheet],style')){
   const copy=el.cloneNode(true);
   if(el.href)copy.href=el.href;
   doc.head.append(copy);
  }
  for(const attr of document.documentElement.attributes)doc.documentElement.setAttribute(attr.name,attr.value);
  doc.body.className=document.body.className+" parc-ui";
  const back=doc.createElement("button");
  back.textContent="Rattacher";
  back.onclick=attach;
  doc.body.append(back,root);
  frame.hide();
  popup.addEventListener("pagehide",attach,{once:true});
 };
 function destroy(){
  if(closed)return;
  closed=true;
  window.removeEventListener("pagehide",destroy);
  attach();
  view.destroy();
  frame.destroy();
  shell.remove();
  onClose();
 }
 window.addEventListener("pagehide",destroy);
 return {destroy,focus(){if(popup)popup.focus();else frame.show();}};
}
