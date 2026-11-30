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
const columns=[["function","Fonction"],["destination","Destination"],["document","Document"],["result","Résultat"]];
export function journalValue(e,key){
 if(key==="function")return e.function==="print"?"Impression":"Numérisation";
 if(key==="result")return e.success&&e.code==="job_printed"?"Imprimé":e.success&&e.code==="scan_completed"?"Scanné":e.message;
 return String(e[key]??"");
}
export function journalRows(entries,filter="all",direction="desc"){
 const filters=typeof filter==="string"?(filter==="all"?{}:{function:filter==="print"?"Impression":"Numérisation"}):filter;
 return entries.filter(isJournalEvent).filter(e=>columns.every(([key])=>!Object.hasOwn(filters,key)||journalValue(e,key)===filters[key])).map((e,i)=>({e,i})).sort((a,b)=>{
 const x=Date.parse(a.e.timestamp),y=Date.parse(b.e.timestamp);
 if(!Number.isFinite(x)||!Number.isFinite(y))return Number.isFinite(x)?-1:Number.isFinite(y)?1:b.i-a.i;
 return (direction==="asc"?x-y:y-x)||(direction==="asc"?a.i-b.i:b.i-a.i);
 }).map(x=>x.e);
}
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function renderDeviceJournal(entries,filter="all",direction="desc",controls=false){
 entries=entries.filter(isJournalEvent);
 const filters=typeof filter==="string"?{}:filter;
 const header=columns.map(([key,label])=>{
 if(!controls)return "<th>"+label+"</th>";
 const values=[...new Set(entries.map(e=>journalValue(e,key)))].sort((a,b)=>a.localeCompare(b,"fr"));
 const active=Object.hasOwn(filters,key);
 return '<th><label class="r2-journal-filter'+(active?' active':'')+'"><span>'+label+'</span><select data-journal-column="'+key+'" aria-label="Filtrer : '+label+'"><option value="">Tout</option>'+values.map(v=>'<option value="'+esc("v:"+v)+'"'+(active&&filters[key]===v?' selected':'')+'>'+esc(v||"(Vide)")+'</option>').join("")+'</select></label></th>';
 }).join("");
 const rows=journalRows(entries,filter,direction).map(e=>'<tr><td>'+esc(e.timestamp?new Date(e.timestamp).toLocaleString("fr-FR",{dateStyle:"short",timeStyle:"medium"}):"Non horodaté")+'</td><td>'+esc(journalValue(e,"function"))+'</td><td>'+esc(e.destination)+'</td><td>'+esc(e.document||"")+'</td><td class="'+(e.success?"mfc-scan-good":"mfc-scan-bad")+'">'+esc(journalValue(e,"result"))+'</td></tr>').join("");
 const date=controls?'<button type="button" data-journal-sort aria-label="Inverser le tri chronologique">Date et heure '+(direction==="asc"?"↑":"↓")+'</button>':"Date et heure";
 return '<div class="mfc-scan-table"><table><thead><tr><th'+(controls?' aria-sort="'+(direction==="asc"?"ascending":"descending")+'"':'')+'>'+date+'</th>'+header+'</tr></thead><tbody>'+(rows||'<tr><td colspan="5">Aucun événement.</td></tr>')+'</tbody></table></div>';
}
export function mountDeviceJournal({root,getEntries}){
 let filters={},direction="desc";
 function refresh(){root.innerHTML=renderDeviceJournal(getEntries(),filters,direction,true);}
 function change(e){const key=e.target?.dataset?.journalColumn;if(!columns.some(([k])=>k===key))return;if(e.target.value==="")delete filters[key];else filters[key]=e.target.value.slice(2);refresh();root.querySelector('[data-journal-column="'+key+'"]')?.focus();}
 function click(e){if(!e.target.closest?.("[data-journal-sort]"))return;direction=direction==="asc"?"desc":"asc";refresh();root.querySelector("[data-journal-sort]")?.focus();}
 root.addEventListener("change",change);root.addEventListener("click",click);refresh();
 return {refresh,destroy(){root.removeEventListener("change",change);root.removeEventListener("click",click);root.replaceChildren();}};
}
