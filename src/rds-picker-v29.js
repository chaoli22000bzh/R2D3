// The input and its listbox travel together when the workspace changes document.
// Only the account ID resolved from the controller's current choices is submitted.
let serial=0;
export function rdsPicker(doc,accounts){
 const root=doc.createElement("div"),input=doc.createElement("input"),list=doc.createElement("div");
 root.className="rds-picker";
 list.id="rds-options-"+(++serial);
 list.setAttribute("role","listbox");
 list.setAttribute("aria-label","Comptes autorisés");
 list.hidden=true;
 input.id=list.id+"-input";
 input.name="rds-account";
 input.required=true;
 input.autocomplete="off";
 input.spellcheck=false;
 input.placeholder="Saisir ou choisir un compte";
 input.setAttribute("role","combobox");
 input.setAttribute("aria-autocomplete","list");
 input.setAttribute("aria-expanded","false");
 input.setAttribute("aria-controls",list.id);
 root.append(input,list);
 const fold=s=>s.trim().toLocaleLowerCase("fr");
 const rows=accounts.map(a=>{
  const label=(a.kind==="domain"?"Domaine : ":"Local : ")+a.login;
  return {id:a.id,label,login:fold(a.login),search:fold(label+" "+(a.displayName??""))};
 });
 let matches=[],active=-1,chosen=null;
 function close(){
  list.hidden=true;
  active=-1;
  input.setAttribute("aria-expanded","false");
  input.removeAttribute("aria-activedescendant");
 }
 function pick(row){
  chosen=row;
  input.value=row.label;
  input.setCustomValidity("");
  close();
 }
 function open(){
  const query=chosen?"":fold(input.value);
  matches=rows.filter(row=>row.search.includes(query));
  list.replaceChildren();
  active=-1;
  input.removeAttribute("aria-activedescendant");
  for(const [i,row] of matches.entries()){
   const option=doc.createElement("div");
   option.id=list.id+"-"+i;
   option.setAttribute("role","option");
   option.setAttribute("aria-selected",String(chosen===row));
   option.textContent=row.label;
   option.onmousedown=e=>e.preventDefault();
   option.onclick=()=>pick(row);
   list.append(option);
  }
  if(!matches.length)list.textContent="Aucun compte disponible";
  list.hidden=false;
  input.setAttribute("aria-expanded","true");
 }
 input.onclick=()=>{if(chosen)input.select();open();};
 input.oninput=()=>{chosen=null;input.setCustomValidity("");open();};
 input.onblur=close;
 input.onkeydown=e=>{
  if(e.key==="Escape"&&!list.hidden){e.preventDefault();e.stopPropagation();close();return;}
  if(e.key==="Enter"&&active>=0){e.preventDefault();pick(matches[active]);return;}
  if(e.key!=="ArrowDown"&&e.key!=="ArrowUp")return;
  e.preventDefault();
  if(list.hidden)open();
  if(!matches.length)return;
  active=e.key==="ArrowDown"?Math.min(active+1,matches.length-1):active<0?matches.length-1:Math.max(0,active-1);
  const option=list.children[active];
  input.setAttribute("aria-activedescendant",option.id);
  for(const item of list.children)item.classList.toggle("rds-active",item===option);
  option.scrollIntoView({block:"nearest"});
 };
 function resolve(){
  if(chosen)return chosen.id;
  const exact=rows.filter(r=>r.login===fold(input.value)||fold(r.label)===fold(input.value));
  if(exact.length===1){pick(exact[0]);return chosen.id;}
  input.setCustomValidity(exact.length?"Précisez le compte local ou du domaine.":"Choisissez un compte autorisé.");
  input.reportValidity();
  return null;
 }
 return {root,input,resolve};
}
