// Les sélections sont locales à la fenêtre. Seul l’assemblage déplace les feuilles.
const labels={adf:"Chargeur",output:"Sortie des originaux",plate:"Vitre",desk:"Plan de travail"};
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
export function mountPaper(root,query,send){
 const host=el("div",null,"pw-originals");
 const status=el("div",null,"pw-original-status");
 status.setAttribute("role","status");
 root.append(host);
 let source,sheet=null,drag;
 function select(zone,id=null){
  source=zone;sheet=id;status.textContent="";refresh();
 }
 function refresh(){
  const state=query("winprint.originals");
  if(state.status!=="ok"){host.replaceChildren();return;}
  const {positions:p,capabilities:c,revision,sheets}=state;
  const catalog=new Map(sheets.map(s=>[s.id,s]));
  const stacks={...p,plate:p.plate?[p.plate]:[]};
  const keys=Object.keys(labels).filter(k=>k==="desk"||(k==="plate"?c.plate:c.capacity>0));
  if(!stacks[source]?.length){source=keys.find(k=>stacks[k].length);sheet=null;}
  const current=stacks[source]??[];
  if(sheet!==null&&!current.some(f=>f.sheet===sheet))sheet=null;
  const count=sheet===null?current.length:1;
  function execute(action,to,from=source,id=sheet){
   const params={revision,action,source:from,sheet:id,...(to?{to}:{})};
   const r=send("winprint.originals",params);
   if(r.success&&to){source=to;sheet=id;}
   refresh();
   status.textContent=r.success?"":r.message||"Manipulation impossible.";
  }
  const compact=el("div",keys.map(k=>labels[k]+" · "+stacks[k].length).join("   /   "),"pw-original-summary");
  const grid=el("div",null,"pw-original-grid");
  const blocked=k=>!count||source===k||k==="output"||
   k==="plate"&&(p.plate!==null||count!==1)||k==="adf"&&count+p.adf.length>c.capacity;
  for(const k of keys){
   const list=stacks[k],cell=el("div",null,"pw-original-zone");
   cell.dataset.zone=k;
   const head=el("div",null,"pw-original-line");
   head.append(el("strong",labels[k]),el("small",list.length+(k==="adf"?" / "+c.capacity:"")));
   if(list.length>1){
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
    item.draggable=true;
    item.ondragstart=e=>{
     drag={k,id:f.sheet,revision};
     e.dataTransfer.setData("text/plain",item.title);
    };
    item.ondragend=()=>{drag=null;};
    strip.append(item);
   }
   if(!list.length)strip.append(button(blocked(k)?"Vide":"Déposer ici",()=>execute("move",k),blocked(k)));
   cell.ondragover=e=>{if(drag&&k!=="output")e.preventDefault();};
   cell.ondrop=e=>{
    e.preventDefault();
    const picked=drag;drag=null;
    if(picked&&picked.k!==k&&picked.revision===revision)execute("move",k,picked.k,picked.id);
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
  host.replaceChildren(compact,grid,actions,moves,status);
  if(index>=0){
   const selected=grid.querySelector('[data-zone="'+source+'"] .pw-original-sheet[aria-pressed=true]');
   if(selected)selected.parentElement.scrollLeft=selected.offsetLeft-selected.parentElement.offsetLeft-4;
  }
 }
 refresh();
 return refresh;
}
