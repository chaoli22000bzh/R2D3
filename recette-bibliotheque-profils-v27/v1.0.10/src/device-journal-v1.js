/* Journal commun, sans dépendance réseau. */
const clone=v=>JSON.parse(JSON.stringify(v));
export const isJournalEvent=e=>e.success?["job_printed","scan_completed"].includes(e.code):!["queue_empty","pin_required"].includes(e.code);
export function createDeviceJournal({saved=[],now=()=>new Date()}={}){
 if(!Array.isArray(saved)||saved.some(e=>!e||!["print","scan"].includes(e.function)||typeof e.document!=="string"||typeof e.destination!=="string"||typeof e.code!=="string"||typeof e.message!=="string"||typeof e.success!=="boolean"||!Number.isFinite(Date.parse(e.timestamp))))throw Error("Journal invalide.");
 const entries=clone(saved);
 function record({function:kind,destination,document="",result,message}){
  const e={timestamp:now().toISOString(),function:kind,destination,document:String(document??"").slice(0,120),success:!!result.success,code:result.code,message:String(message??result.message??result.job?.error??result.code)};
  if(!isJournalEvent(e))return null;
  entries.push(e);return clone(e);
 }
 return {record,exportState:()=>clone(entries)};
}
const columns=[["timestamp","Date et heure"],["function","Fonction"],["destination","Destination"],["document","Document"],["result","Résultat"]];
export function journalValue(e,key){
 if(key==="function")return e.function==="print"?"Impression":"Numérisation";
 if(key==="result")return e.success&&e.code==="job_printed"?"Imprimé":e.success&&e.code==="scan_completed"?"Scanné":e.message;
 return String(e[key]??"");
}
export function journalRows(entries,key="timestamp",direction="desc"){
 return entries.filter(isJournalEvent).map((e,i)=>({e,i})).sort((a,b)=>{
  let cmp;
  if(key==="timestamp"){
   const x=Date.parse(a.e.timestamp),y=Date.parse(b.e.timestamp);
   if(!Number.isFinite(x)||!Number.isFinite(y))return Number.isFinite(x)?-1:Number.isFinite(y)?1:b.i-a.i;
   cmp=x-y;
  }else cmp=journalValue(a.e,key).localeCompare(journalValue(b.e,key),"fr",{sensitivity:"base",numeric:true});
  return (direction==="asc"?cmp:-cmp)||b.i-a.i;
 }).map(x=>x.e);
}
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const columnsFor=showAuthor=>showAuthor?[...columns.slice(0,3),["author","Utilisateur"],...columns.slice(3)]:columns;
export function renderDeviceJournal(entries,key="timestamp",direction="desc",controls=false,showAuthor=false){
 const header=columnsFor(showAuthor).map(([column,label])=>{
  const active=column===key;
  if(!controls)return "<th>"+label+"</th>";
  return '<th'+(active?' aria-sort="'+(direction==="asc"?"ascending":"descending")+'"':'')+'><button type="button" data-journal-sort="'+column+'">'+label+(active?(direction==="asc"?" ↑":" ↓"):" ↕")+'</button></th>';
 }).join("");
 const rows=journalRows(entries,key,direction).map(e=>'<tr><td>'+esc(e.timestamp?new Date(e.timestamp).toLocaleString("fr-FR",{dateStyle:"short",timeStyle:"medium"}):"Non horodaté")+'</td><td>'+esc(journalValue(e,"function"))+'</td><td>'+esc(e.destination)+'</td>'+(showAuthor?'<td>'+esc(e.author??"")+'</td>':"")+'<td>'+esc(e.document||"")+'</td><td class="'+(e.success?"mfc-scan-good":"mfc-scan-bad")+'">'+esc(journalValue(e,"result"))+'</td></tr>').join("");
 return '<div class="mfc-scan-table"><table><thead><tr>'+header+'</tr></thead><tbody>'+(rows||'<tr><td colspan="'+columnsFor(showAuthor).length+'">Aucun événement.</td></tr>')+'</tbody></table></div>';
}
export function mountDeviceJournal({root,getEntries,showAuthor=false}){
 let key="timestamp",direction="desc";
 function refresh(){root.innerHTML=renderDeviceJournal(getEntries(),key,direction,true,showAuthor);}
 function click(e){const button=e.target.closest?.("[data-journal-sort]");const next=button?.dataset.journalSort;if(!columnsFor(showAuthor).some(([k])=>k===next))return;direction=next===key?(direction==="asc"?"desc":"asc"):"asc";key=next;refresh();root.querySelector('[data-journal-sort="'+key+'"]')?.focus();}
 root.addEventListener("click",click);refresh();
 return {refresh,destroy(){root.removeEventListener("click",click);root.replaceChildren();}};
}
