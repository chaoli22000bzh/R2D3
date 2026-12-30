/* Fenêtre locale réutilisable : aucun moteur ni état métier. */
export function mountAdminWindow({root,title,opener,onClose,closeLabel="Fermer l’administration",actions=[]}){
 const doc=root.ownerDocument,win=doc.defaultView,el=(tag,text)=>{const n=doc.createElement(tag);if(text)n.textContent=text;return n;};
 const frame=el("section"),bar=el("header"),heading=el("strong",title),content=el("div"),resize=el("button","↘"),maximize=el("button","□"),close=el("button","×");
 frame.className="r2-admin-window";frame.hidden=true;frame.setAttribute("role","dialog");frame.setAttribute("aria-label",title);
 bar.className="r2-admin-titlebar";content.className="r2-admin-content";resize.className="r2-admin-resize";
 for(const [b,label] of [[maximize,"Maximiser"],[close,closeLabel],[resize,"Redimensionner"]]){b.type="button";b.setAttribute("aria-label",label);b.title=label;}
 bar.append(heading,...actions,maximize,close);frame.append(bar,content,resize);root.append(frame);
 let geometry=null,action=null,maximized=false;
 const mobile=()=>win.innerWidth<=720;
 const clamp=(n,min,max)=>Math.max(min,Math.min(n,Math.max(min,max)));
 function bounds(){return {w:win.innerWidth,h:win.innerHeight};}
 function place(g){const {w,h}=bounds();const width=clamp(g.width,Math.min(360,w-16),w-16),height=clamp(g.height,Math.min(240,h-16),h-16);geometry={width,height,left:clamp(g.left,8,w-width-8),top:clamp(g.top,8,h-height-8)};for(const [k,v] of Object.entries(geometry))frame.style[k]=v+"px";}
 function fit(){if(mobile()||maximized){frame.classList.add("r2-admin-max");return;}frame.classList.remove("r2-admin-max");const {w,h}=bounds();place(geometry??{width:Math.min(1100,w-32),height:Math.min(760,h-32),left:Math.max(8,(w-1100)/2),top:Math.max(8,(h-760)/2)});}
 function show(){frame.hidden=false;fit();close.focus();}
 function hide(){frame.hidden=true;opener?.focus();}
 close.onclick=()=>onClose?.();
 maximize.onclick=()=>{maximized=!maximized;maximize.textContent=maximized?"❐":"□";maximize.setAttribute("aria-label",maximized?"Restaurer la taille":"Maximiser");fit();};
 function start(e,kind){if(mobile()||maximized||e.button!==0||kind==="move"&&e.target.closest("button"))return;const r=frame.getBoundingClientRect();action={kind,id:e.pointerId,x:e.clientX,y:e.clientY,g:{left:r.left,top:r.top,width:r.width,height:r.height}};e.currentTarget.setPointerCapture(e.pointerId);e.preventDefault();}
 bar.onpointerdown=e=>start(e,"move");resize.onpointerdown=e=>start(e,"resize");
 function motion(e){if(!action||action.id!==e.pointerId)return;const {g,kind,x,y}=action,dx=e.clientX-x,dy=e.clientY-y;place(kind==="move"?{...g,left:g.left+dx,top:g.top+dy}:{...g,width:g.width+dx,height:g.height+dy});}
 for(const n of [bar,resize]){n.onpointermove=motion;n.onpointerup=n.onpointercancel=n.onlostpointercapture=()=>{action=null;};}
 resize.onkeydown=e=>{if(!geometry||!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key))return;e.preventDefault();place({...geometry,width:geometry.width+({"ArrowLeft":-20,"ArrowRight":20}[e.key]??0),height:geometry.height+({"ArrowUp":-20,"ArrowDown":20}[e.key]??0)});};
 frame.addEventListener("keydown",e=>{if(e.key==="Escape"&&!e.defaultPrevented){e.preventDefault();e.stopPropagation();onClose?.();}});
 const onResize=()=>{if(!frame.hidden)fit();};win.addEventListener("resize",onResize);
 return {content,show,hide,destroy(){win.removeEventListener("resize",onResize);frame.remove();}};
}
