import {paintScan} from "./scan-document.js";
import {options} from "./canon-scan.js";
// Les sélections sont locales à la fenêtre. Seul l’assemblage déplace les feuilles.
const labels={adf:"Chargeur",output:"Sortie des originaux",plate:"Vitre",desk:"Table"};
function el(type,text,cls){
 const node=document.createElement(type);
 if(text!=null)node.textContent=text;
 if(cls)node.className=cls;
 return node;
}
function button(text,fn,disabled=false){
 const b=el("button",text);
 b.type="button";b.onclick=fn;b.disabled=disabled;
 return b;
}
export function mountPaper(root,query,send,{physical=false,plateOpen=()=>true}={}){
 const host=el("div",null,"pw-originals");
 const status=el("div",null,"pw-original-status");
 status.setAttribute("role","status");
 root.append(host);
 let source,sheet=null,drag,settings,animation;
 const thumbnails=new Map();
 function preview(doc){
  const dialog=el("dialog",null,"pw-scan-preview"),canvas=el("canvas");
  const bar=el("div",null,"pw-original-line"),body=el("div",null,"pw-scan-view"),info=el("span");
  let index=0;
  const previous=button("Précédente",()=>show(index-1)),next=button("Suivante",()=>show(index+1));
  const zoom=button("Agrandir",()=>{zoom.textContent=body.classList.toggle("zoom")?"Ajuster":"Agrandir";});
  function show(n){
   index=n;previous.disabled=n===0;next.disabled=n===doc.pages.length-1;
   info.textContent="Page "+(n+1)+" sur "+doc.pages.length;
   paintScan(canvas,doc.pages[n],doc.settings);
   body.scrollTop=body.scrollLeft=0;
  }
  bar.append(el("strong","Aperçu"),previous,info,next,zoom,button("Fermer",()=>dialog.close()));
  body.append(canvas);dialog.append(bar,body);host.append(dialog);
  dialog.onclose=()=>dialog.remove();
  dialog.setAttribute("aria-label","Aperçu de la numérisation");
  show(0);dialog.showModal();
 }
 function acquire(state){
  if(animation)return;
  status.textContent="";
  const result=send("winprint.acquire",{revision:state.revision,settings:{...settings}});
  if(!result.success){
   refresh();status.textContent=result.message||"Lecture impossible.";return;
  }
  const adf=settings.source==="adf",count=adf?state.positions.adf.length:1;
  let n=0;
  function tick(){
   if(!host.isConnected){animation=null;return;}
   if(n===count){
    animation=null;
    if(adf){source="output";sheet=null;}
    refresh();status.textContent="Lecture terminée.";return;
   }
   n++;
   if(adf){
    const from=host.querySelector('[data-zone="adf"]'),to=host.querySelector('[data-zone="output"]');
    const item=from.querySelector(".pw-original-sheet");
    const strip=to.querySelector(".pw-original-strip");
    if(!item){animation=null;refresh();return;}
    strip.querySelector("button:not(.pw-original-sheet)")?.remove();
    strip.append(item);
    from.querySelector("small").textContent=(count-n)+" / "+state.capabilities.capacity;
    to.querySelector("small").textContent=String(state.positions.output.length+n);
   }
   status.textContent="Lecture en cours… "+n+" / "+count;
   animation=setTimeout(tick,Math.min(260,4500/count));
  }
  host.querySelectorAll("button,select").forEach(b=>b.disabled=true);
  tick();
 }
 function scanControls(state){
  const c=state.capabilities;
  settings??={...(state.last?.settings??state.settings)};
  const box=el("div",null,"pw-original-line pw-scan-controls");
  function choice(key,label,values,labels={}){
   const select=el("select");select.setAttribute("aria-label",label);select.title=label;
   for(const v of values)select.add(new Option(labels[v]??(key==="dpi"?v+" ppp":v),v));
   select.value=String(settings[key]);select.disabled=values.length<2;
   select.onchange=()=>{
    settings[key]=values[select.selectedIndex];
    if(settings.source==="plate")settings.sides="Recto";
    refresh();
   };
   box.append(select);
  }
  choice("source","Source",[...(c.capacity?["adf"]:[]),...(c.plate?["plate"]:[])],{plate:"Vitre",adf:"Chargeur"});
  choice("sides","Lecture",c.duplex&&settings.source==="adf"?options.sides:["Recto"]);
  choice("dpi","Résolution",options.dpi.filter(n=>n<=c.maxDpi));
  choice("color","Couleur",options.color);
  choice("size","Format de lecture",options.size.filter(x=>c.sizes.includes(x)));
  box.append(button("Numériser",()=>acquire(state)));
  if(state.document)box.append(button("Aperçu ("+state.document.pages.length+")",()=>preview(state.document)));
  return box;
 }
 function select(zone,id=null){
  source=zone;sheet=id;status.textContent="";refresh();
 }
 function refresh(){
  if(animation||host.querySelector("dialog[open]"))return;
  const state=query("winprint.originals");
  if(state.status!=="ok"){host.replaceChildren();return;}
  const {positions:p,capabilities:c,revision,sheets}=state;
  const catalog=new Map(sheets.map(s=>[s.id,s]));
  const stacks={...p,plate:p.plate?[p.plate]:[]};
  const keys=Object.keys(labels).filter(k=>k==="desk"||(k==="plate"?c.plate:c.capacity>0));
  if(physical&&source==="plate"&&!plateOpen()){source=null;sheet=null;}
  if(!stacks[source]?.length){source=keys.find(k=>stacks[k].length&&(k!=="plate"||plateOpen()));sheet=null;}
  const current=stacks[source]??[];
  if(sheet!==null&&!current.some(f=>f.sheet===sheet))sheet=null;
  const count=sheet===null?current.length:1;
  function execute(action,to,from=source,id=sheet){
   const params={revision,action,source:from,sheet:id,...(to?{to}:{})};
   const r=send("winprint.originals",params);
   if(r.success&&to){source=to;sheet=physical?null:id;}
   refresh();
   status.textContent=r.success?"":r.message||"Manipulation impossible.";
  }
  const compact=el("div",keys.map(k=>labels[k]+" · "+stacks[k].length).join("   /   "),"pw-original-summary");
  const grid=el("div",null,"pw-original-grid");
  const blocked=k=>!count||source===k||k==="output"||
   k==="plate"&&(!plateOpen()||p.plate!==null||count!==1)||k==="adf"&&count+p.adf.length>c.capacity;
  refresh.place=k=>{
   if(!keys.includes(k)||k==="plate"&&!plateOpen())return;
   if(!blocked(k))execute("move",k);
   else if(stacks[k].length)select(k);
  };
  for(const k of keys){
   const list=stacks[k],cell=el("div",null,"pw-original-zone");
   cell.dataset.zone=k;
   const head=el("div",null,"pw-original-line");
   head.append(el("strong",labels[k]),el("small",list.length+(k==="adf"?" / "+c.capacity:"")));
   if(physical&&k==="plate"&&!plateOpen()){
    head.replaceChildren(el("strong",labels[k]),el("small","Capot fermé"));
    cell.append(head);grid.append(cell);continue;
   }
   if(physical){
    const stack=button(labels[k]+" · "+list.length+(k==="adf"?" / "+c.capacity:""),()=>select(k),!list.length);
    stack.setAttribute("aria-pressed",String(source===k&&!sheet&&!!list.length));
    stack.draggable=!!list.length;
    stack.ondragstart=e=>{drag={k,id:null,revision};e.dataTransfer.setData("text/plain",labels[k]);};
    stack.ondragend=()=>{drag=null;};
    head.replaceChildren(stack);
   }else if(list.length>1){
    const all=button("Toute la pile",()=>select(k));
    all.setAttribute("aria-pressed",String(source===k&&sheet===null));
    head.append(all);
   }
   const strip=el("div",null,"pw-original-strip");
   for(const [i,f] of list.entries()){
    const doc=catalog.get(f.sheet),visible=doc[f.up],other=doc[f.up==="front"?"back":"front"];
    const item=button("",()=>select(k,f.sheet));
    item.className="pw-original-sheet";
    item.dataset.face=visible?"ink":other?"shadow":"blank";
    item.setAttribute("aria-pressed",String(k===source&&(!sheet||sheet===f.sheet)));
    item.title=labels[k]+" · Feuille "+(i+1)+" · "+(visible?"Texte visible":other?"Traces diffuses":"Feuille blanche");
    item.setAttribute("aria-label",item.title);
    item.append(el("span",visible||other?String(sheets.indexOf(doc)+1):""));
    if(physical){
     item.setAttribute("aria-label","Feuille "+(i+1));
     item.title=labels[k]+" · Feuille "+(i+1);
     const key=JSON.stringify([doc.id,f.up,visible,other]);
     let canvas=thumbnails.get(key);
     if(!canvas){
      canvas=el("canvas");
      paintScan(canvas,{ref:visible||other,quality:visible?"readable":other?"showThrough":"blank",opacity:doc.opacity??.86,content:state.documents?.find(v=>v.id===(visible||other))},{dpi:24,color:"Auto"});
      thumbnails.set(key,canvas);
     }
     item.replaceChildren(canvas,el("small",(i+1)+" · "+doc.size));
     item.ondrop=e=>{
      if(!drag||drag.k!==k||drag.id===null)return;
      e.stopPropagation();e.preventDefault();
      const from=list.findIndex(f=>f.sheet===drag.id),picked=drag;drag=null;
      if(from<0||picked.revision!==revision)return;
      for(let j=0;j<Math.abs(from-i);j++){
       const r=send("winprint.originals",{action:from<i?"later":"earlier",source:k,sheet:picked.id,revision:revision+j});
       if(!r.success){status.textContent=r.message;break;}
      }
      select(k,picked.id);
     };
    }
    item.draggable=true;
    item.ondragstart=e=>{
     drag={k,id:f.sheet,revision};
     e.dataTransfer.setData("text/plain",item.title);
    };
    item.ondragend=()=>{drag=null;};
    strip.append(item);
   }
   if(!list.length||physical&&!blocked(k))strip.append(button(blocked(k)?"Vide":"Déposer ici",()=>execute("move",k),blocked(k)));
   cell.ondragover=e=>{if(drag&&k!=="output")e.preventDefault();};
   cell.ondrop=e=>{
    e.preventDefault();
    const picked=drag;drag=null;
    if(!animation&&picked&&picked.k!==k&&picked.revision===revision&&(k!=="plate"||plateOpen()))execute("move",k,picked.k,picked.id);
   };
   cell.append(head,strip);grid.append(cell);
  }
  const actions=el("div",null,"pw-original-line"),moves=el("div",null,"pw-original-line");
  const index=current.findIndex(f=>f.sheet===sheet);
  actions.append(el("strong",count?labels[source]+" · "+count:"Aucun original"),
   button(count>1?"Retourner la pile":"Retourner",()=>execute("flip"),!count),
   button("←",()=>execute("earlier"),index<=0),button("→",()=>execute("later"),index<0||index>=current.length-1),
   button("Inverser l’ordre",()=>execute("reverse"),count<2));
  actions.children[2].title="Avancer dans la pile";actions.children[3].title="Reculer dans la pile";
  moves.append(el("strong","Déplacer vers"));
  for(const k of keys)if(k!=="output")moves.append(button(labels[k],()=>execute("move",k),blocked(k)));
  if(physical){
   actions.children[1].textContent=sheet?"Retourner la feuille":"Retourner la pile";
   actions.children[2].textContent="Avant";actions.children[3].textContent="Après";
   actions.hidden=!count;
   host.replaceChildren(grid,actions,status);
  }else host.replaceChildren(compact,grid,actions,moves,scanControls(state),status);
  if(index>=0){
   const selected=grid.querySelector('[data-zone="'+source+'"] .pw-original-sheet[aria-pressed=true]');
   if(selected)selected.parentElement.scrollLeft=selected.offsetLeft-selected.parentElement.offsetLeft-4;
  }
 }
 refresh();
 return refresh;
}
