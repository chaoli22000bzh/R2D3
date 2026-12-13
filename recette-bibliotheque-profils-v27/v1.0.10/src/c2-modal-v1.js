// Adaptation autonome de la modale C2 notes.php (blob fa58cbac2625b974bc3e2a9d009702e355a8f9ec).
// Même structure note-modal/backdrop/dialog/actions ; aucun dialogue JavaScript du navigateur.
const active=new WeakMap();
function ask(doc,{message,title="Confirmation",accept="Confirmer",inputLabel=null,validate=null}){
 if(active.has(doc))return Promise.resolve(null);
 const previous=doc.activeElement,el=(tag,text)=>{const n=doc.createElement(tag);if(text!=null)n.textContent=text;return n};
 const href=new URL("./c2-modal-v1.css?v=1.0.0",import.meta.url).href;
 if(![...doc.querySelectorAll('link[rel="stylesheet"]')].some(l=>l.href===href)){const link=el("link");link.rel="stylesheet";link.href=href;doc.head.append(link);}
 const modal=el("div");modal.className="note-modal c2-modal";modal.hidden=false;
 const backdrop=el("div");backdrop.className="note-modal-backdrop";
 const panel=el("div");panel.className="note-modal-dialog";panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-labelledby","c2-modal-title");
 const h=el("h3",title);h.id="c2-modal-title";panel.append(h,el("p",message));
 let input,error;
 if(inputLabel){const label=el("label",inputLabel);input=el("input");input.type="text";input.autocomplete="off";label.append(input);panel.append(label);error=el("p");error.setAttribute("role","alert");panel.append(error);}
 const actions=el("div");actions.className="note-modal-actions";
 const cancel=el("button","Annuler"),ok=el("button",accept);cancel.type=ok.type="button";cancel.className="btn btn-secondary";ok.className="btn c2-modal-confirm";actions.append(cancel,ok);panel.append(actions);modal.append(backdrop,panel);
 const siblings=[...doc.body.children].map(node=>[node,node.inert]);for(const [node] of siblings)node.inert=true;doc.body.append(modal);
 return new Promise(resolve=>{
  let finished=false;
  const close=value=>{if(finished)return;finished=true;doc.removeEventListener("keydown",key,true);modal.remove();for(const [node,old] of siblings)node.inert=old;active.delete(doc);if(previous?.isConnected)previous.focus();resolve(value);};
  const submit=()=>{if(input&&validate&&!validate(input.value)){error.textContent="Adresse de lien invalide.";input.focus();return;}close(input?input.value:true);};
  const key=e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();close(null);}else if(e.key==="Enter"&&e.target===input){e.preventDefault();submit();}else if(e.key==="Tab"){const list=[...panel.querySelectorAll("input,button")];if(e.shiftKey&&doc.activeElement===list[0]){e.preventDefault();list.at(-1).focus();}else if(!e.shiftKey&&doc.activeElement===list.at(-1)){e.preventDefault();list[0].focus();}}};
  active.set(doc,close);cancel.onclick=()=>close(null);backdrop.onclick=()=>close(null);ok.onclick=submit;doc.addEventListener("keydown",key,true);(input??cancel).focus();
 });
}
export async function confirmC2(message,doc=document,accept="Confirmer"){return await ask(doc,{message,accept})===true;}
export function requestC2Text(message,{doc=document,label="Adresse du lien",validate}={}){return ask(doc,{title:"Insérer un lien",message,accept:"Insérer",inputLabel:label,validate});}
