/* Journal commun, sans dépendance réseau. */
const clone=v=>JSON.parse(JSON.stringify(v));
export function createDeviceJournal({saved=[],now=()=>new Date()}={}){
 if(!Array.isArray(saved)||saved.some(e=>!e||!["print","scan"].includes(e.function)||typeof e.document!=="string"||typeof e.destination!=="string"||typeof e.code!=="string"||typeof e.message!=="string"||typeof e.success!=="boolean"||!Number.isFinite(Date.parse(e.timestamp))))throw Error("Journal invalide.");
 const entries=clone(saved);
 function record({function:kind,destination,document="",result,message}){
  const e={timestamp:now().toISOString(),function:kind,destination,document:String(document??"").slice(0,120),success:!!result.success,code:result.code,message:String(message??result.message??result.job?.error??result.code)};
  entries.push(e);return clone(e);
 }
 return {record,exportState:()=>clone(entries)};
}
export function journalRows(entries,filter="all"){
 return entries.filter(e=>filter==="all"||e.function===filter).map((e,i)=>({e,i})).sort((a,b)=>(Date.parse(b.e.timestamp)||0)-(Date.parse(a.e.timestamp)||0)||b.i-a.i).map(x=>x.e);
}
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function renderDeviceJournal(entries,filter="all"){
 const rows=journalRows(entries,filter).map(e=>'<tr><td>'+esc(e.timestamp?new Date(e.timestamp).toLocaleString("fr-FR",{dateStyle:"short",timeStyle:"medium"}):"Non horodaté")+'</td><td>'+(e.function==="print"?"Impression":"Numérisation")+'</td><td>'+esc(e.destination)+'</td><td>'+esc(e.document||"")+'</td><td class="'+(e.success?"mfc-scan-good":"mfc-scan-bad")+'">'+esc(e.message)+'</td></tr>').join("");
 return '<div class="mfc-scan-table"><table><thead><tr><th>Date et heure</th><th>Fonction</th><th>Destination</th><th>Document</th><th>Résultat</th></tr></thead><tbody>'+(rows||'<tr><td colspan="5">Aucun événement.</td></tr>')+'</tbody></table></div>';
}
