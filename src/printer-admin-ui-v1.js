import {nativeProfileName} from "./profile-kind-v28.js?v=28.1";
import {mountDeviceJournal} from "./device-journal-v1.js?v=1.10.2";
/* Interface d'administration réutilisable de l'impression R2D3 V1.9.
 * Aucun état réseau ou métier duplicatif : registre d'actifs et service TCP 9100 partagés.
 * Le conteneur HTML et les deux actifs sont fournis par l'application hôte.
 */
import {createPrintServiceV1} from "./print-service-v1.js?v=1.10.2";

const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const labelStatus=s=>({en_attente:"En attente",en_cours:"En cours",imprime:"Imprimé",annule:"Annulé",erreur:"Erreur"}[s]??s);
const levelLabel=n=>n===0?"À remplacer":n<=10?"Niveau faible":"Normal";
const supplyLabels={toner:"Noir",cyan:"Cyan",magenta:"Magenta",yellow:"Jaune",drum:"Tambour"};
const swatches={toner:"#222222",cyan:"#00b8dc",magenta:"#d82a95",yellow:"#e7be00"};
const errorLabel=r=>r?.message??r?.code??"Opération refusée.";

export function mountPrinterAdmin({root,registry,printerAssetId,sourceAssetId,savedQueue,sharedSpool,showJournal=false}={}){
 if(!root?.addEventListener||!registry?.getAsset||!registry?.getProfile)
  throw Error("Interface ou registre d'actifs R2D3 indisponible.");
 if(!sharedSpool&&(typeof sourceAssetId!=="string"||!registry.getAsset(sourceAssetId)))
  throw Error("Le PC source de l'impression est introuvable.");
 let printerId=printerAssetId,spool=sharedSpool??createPrintServiceV1({registry,printerAssetId:printerId,saved:savedQueue});
 let feedback="",feedbackOk=true,activeTab="printing",journal=null;
 const standalone=()=>showJournal||nativeProfileName(registry.getProfile(registry.getAsset(printerId)?.profileId))!=="Photocopieur multifonction laser couleur";
 function info(){return {printer:registry.getAsset(printerId),status:spool.getStatus(),jobs:spool.getJobs()};}
 function render(){
  journal?.destroy();journal=null;
  const {printer,status,jobs}=info();
  const levels=status.consumables;
  const keys=status.colorPrinter?["toner","cyan","magenta","yellow","drum"]:["toner","drum"];
  const globalPaused=printer.status!=="En service"||!status.enabled||levels.toner===0||levels.drum===0;
  const colorBlocked=status.colorPrinter&&["cyan","magenta","yellow"].some(k=>levels[k]===0)&&jobs.some(j=>j.printMode==="color"&&j.status==="en_attente"&&j.security?.released!==false);
  const monoReady=jobs.some(j=>j.printMode!=="color"&&j.status==="en_attente"&&j.security?.released!==false);
  const queueStatus=globalPaused?"Suspendue":colorBlocked?(monoReady?"Active (travaux couleur suspendus)":"Suspendue (travaux couleur)"):"Active";
  const fields=keys.map(key=>{
   const swatch=swatches[key]?'<span class="r2-print-swatch" style="--swatch:'+swatches[key]+'" aria-hidden="true"></span>':"";
   const lvl=levels[key];
   return '<label class="r2-print-level">'+swatch+'<span>'+supplyLabels[key]+'<small>'+levelLabel(lvl)+'</small></span><input name="'+key+'" type="number" min="0" max="100" step="1" value="'+lvl+'" required aria-label="'+supplyLabels[key]+' en pourcentage"></label>';
  }).join("");
  const rows=jobs.filter(j=>!sharedSpool?.deviceOnly||!["imprime","annule"].includes(j.status)).map(job=>{
   const state=job.security?.released===false?"En attente du PIN":labelStatus(job.status);
   const action=job.security?.released===false?
    '<label class="r2-print-pin">PIN <input type="password" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" aria-label="PIN du travail '+esc(job.id)+'" data-pin="'+esc(job.id)+'"></label><button type="button" data-print-action="release" data-job="'+esc(job.id)+'">Libérer</button>':
    job.status==="erreur"?'<button type="button" data-print-action="retry" data-job="'+esc(job.id)+'">Relancer</button>':esc(job.error??"");
   return '<tr><td>'+esc(job.id)+'</td><td>'+esc(job.document)+'</td><td>'+job.pages+'</td><td>'+(job.printMode==="color"?"Couleur":"Noir et blanc")+'</td><td>'+esc(state)+'</td><td>'+action+'</td></tr>';
  }).join("");
  root.innerHTML='<div class="r2-print-admin">'+
   '<header><h2>Imprimante '+(status.colorPrinter?"laser couleur":"laser monochrome")+'</h2><p>'+esc(printer.name)+' | Service TCP 9100 : '+(status.enabled?"actif":"inactif")+' | Imprimante : '+esc(printer.status)+' | File : '+queueStatus+'</p></header>'+
   (standalone()?'<nav class="r2-print-tabs" aria-label="Administration imprimante"><button type="button" data-print-action="tab-printing" aria-selected="'+(activeTab==="printing")+'">Impression</button><button type="button" data-print-action="tab-journal" aria-selected="'+(activeTab==="journal")+'">Journal</button></nav>':"")+
   '<div data-print-panel="printing"'+(standalone()&&activeTab==="journal"?' hidden':'')+'>'+
   '<form data-print-form="levels"><h3>Consommables</h3><div class="r2-print-levels">'+fields+'</div><button type="submit">Enregistrer les niveaux</button></form>'+
   (sharedSpool?.deviceOnly?"":'<form data-print-form="submit"><h3>Envoyer un travail</h3><div class="r2-print-fields">'+
   '<label>Document<input name="document" maxlength="120" required value="rapport.pdf"></label>'+
   '<label>Pages<input name="pages" type="number" min="1" max="9999" step="1" required value="1"></label>'+
   '<label>Mode<select name="printMode"><option value="mono">Noir et blanc</option>'+(status.colorPrinter?'<option value="color">Couleur</option>':"")+'</select></label>'+
   '<label class="r2-print-check"><input name="secure" type="checkbox"> Impression sécurisée</label>'+
   '<label>PIN (si sécurisé)<input name="pin" type="password" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" placeholder="4 chiffres"></label>'+
   '</div><button type="submit">Envoyer au port 9100</button></form>')+
   '<section><h3>File d’impression</h3><div class="r2-print-actions">'+
   '<button type="button" data-print-action="advance">Traiter l’étape suivante</button>'+
   '<button type="button" data-print-action="service">'+(status.enabled?"Désactiver":"Activer")+' TCP 9100</button>'+
   '<button type="button" data-print-action="printer">'+(printer.status==="En service"?"Mettre hors service":"Remettre en service")+'</button>'+
   '</div><div class="r2-print-table"><table><thead><tr><th>Travail</th><th>Document</th><th>Pages</th><th>Mode</th><th>État</th><th>Action</th></tr></thead><tbody>'+
   (rows||'<tr><td colspan="6">'+(sharedSpool?.deviceOnly?"Aucun document en attente":"Aucun travail.")+'</td></tr>')+'</tbody></table></div></section>'+
   '<p class="r2-print-feedback" role="status" aria-live="polite" data-ok="'+feedbackOk+'">'+esc(feedback)+'</p></div>'+(standalone()?'<section data-print-panel="journal"'+(activeTab!=="journal"?' hidden':'')+'><h3>Journal de l’imprimante</h3><div data-print-journal></div></section>':"")+'</div>';
  if(standalone())journal=mountDeviceJournal({root:root.querySelector('[data-print-journal]'),getEntries:()=>spool.getJournal()});
 }
 function report(r,successMessage){
  feedback=r.success?(successMessage??r.message??"Opération effectuée."):errorLabel(r);
  feedbackOk=!!r.success;render();return r;
 }
 function onSubmit(e){
  const form=e.target;if(!root.contains(form)||!form.dataset?.printForm)return;
  e.preventDefault();const d=new FormData(form);
  if(form.dataset.printForm==="levels"){
   const keys=spool.getStatus().colorPrinter?["toner","cyan","magenta","yellow","drum"]:["toner","drum"];
   const levels=Object.fromEntries(keys.map(k=>[k,Number(d.get(k))]));
   report(registry.setAssetPrinterConsumables(printerId,levels));return;
  }
  if(form.dataset.printForm==="submit"){
   const secure=d.has("secure");
   report(spool.submit({sourceAssetId,document:String(d.get("document")??""),pages:Number(d.get("pages")),printMode:String(d.get("printMode")??"mono"),secure,...(secure?{pin:String(d.get("pin")??"")}:{})}));return;
  }
 }
 function onClick(e){
  const button=e.target.closest?.("button[data-print-action]");
  if(!button||!root.contains(button))return;
  const a=button.dataset.printAction,id=button.dataset.job;
  if(a==="tab-printing"||a==="tab-journal"){
   activeTab=a==="tab-journal"?"journal":"printing";
   for(const panel of root.querySelectorAll("[data-print-panel]"))panel.hidden=panel.dataset.printPanel!==activeTab;
   for(const tab of root.querySelectorAll(".r2-print-tabs button"))tab.setAttribute("aria-selected",String(tab.dataset.printAction==="tab-"+activeTab));
   if(activeTab==="journal")journal?.refresh();return;
  }
  if(a==="advance")return void report(spool.advance());
  if(a==="service")return void report(spool.setEnabled(!spool.getStatus().enabled));
  if(a==="printer"){
   const printer=registry.getAsset(printerId);
   const r=registry.updateAsset(printerId,{status:printer.status==="En service"?"Hors service":"En service"});
   if(r.success&&!sharedSpool)spool.syncPrinterState();
   return void report(r);
  }
  if(a==="release"){
   const field=[...root.querySelectorAll("input[data-pin]")].find(x=>x.dataset.pin===id);
   return void report(spool.release(id,field?.value??""));
  }
  if(a==="retry")return void report(spool.retry(id));
 }
 root.addEventListener("submit",onSubmit);
 root.addEventListener("click",onClick);
 render();
 return {
  refresh:render,
  getStatus:()=>spool.getStatus(),
  getJobs:()=>spool.getJobs(),
  getJournal:()=>spool.getJournal(),
  exportQueue:()=>{if(sharedSpool)throw Error("Exporter le parc complet.");return spool.exportState();},
  setAssetId(nextId,saved){
   if(sharedSpool)throw Error("Sélectionner un autre équipement dans le parc.");
   const next=createPrintServiceV1({registry,printerAssetId:nextId,saved});
   printerId=nextId;spool=next;feedback="";activeTab="printing";render();
  },
  destroy(){journal?.destroy();root.removeEventListener("submit",onSubmit);root.removeEventListener("click",onClick);root.replaceChildren();}
 };
}
