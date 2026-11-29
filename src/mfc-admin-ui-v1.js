/* Administration du multifonction R2D3 V1.
 * Composition de l'interface d'impression partagée et du composant Scanner existant.
 * Aucun second actif, port réseau, moteur de numérisation ou file d'impression.
 */
import {mountPrinterAdmin} from "./printer-admin-ui-v1.js";

const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const choices=(values,current)=>values.map(v=>'<option value="'+esc(v)+'"'+(v===current?' selected':'')+'>'+esc(v)+'</option>').join("");
const name="Photocopieur multifonction laser couleur";
function renderScanner(registry,assetId,feedback=""){
 const a=registry.getAsset(assetId),c=a?.scanner;
 if(!c)return '<h3>Scanner intégré</h3><p>Aucun composant Scanner actuellement présent.</p>'+
  '<button type="button" data-mfc-action="add">Ajouter le Scanner</button>'+
  (feedback?'<p role="status">'+esc(feedback)+'</p>':"");
 const select=(field,title,values,value)=>'<label>'+title+'<select name="'+field+'"><option value="">Non renseigné</option>'+
  choices(values,value)+'</select></label>';
 return '<h3>Scanner intégré</h3><form data-mfc-form="scanner"><div class="mfc-scanner-fields">'+
  select("type","Type",["À plat","Défilement","Mixte"],c.type)+
  '<label>ADF (feuilles)<input name="adfFeuilles" type="number" min="0" step="1" inputmode="numeric" value="'+(c.adfFeuilles??"")+'" placeholder="Non renseigné"></label>'+
  select("rectoVerso","Recto verso",["Oui","Non"],c.rectoVerso===null?"":c.rectoVerso?"Oui":"Non")+
  select("resolution","Résolution",["300 dpi","600 dpi","1200 dpi"],c.resolution)+
  select("format","Format",["A4","A3","A4 et A3"],c.format)+
  '</div><div class="mfc-scanner-actions"><button type="submit">Enregistrer le Scanner</button>'+
  '<button type="button" data-mfc-action="remove">Supprimer le Scanner</button></div></form>'+
  (feedback?'<p role="status">'+esc(feedback)+'</p>':"");
}
export function mountMfcAdmin({root,registry,mfcAssetId,sourceAssetId,savedQueue}={}){
 if(!root?.addEventListener||!registry?.getAsset||!registry?.getProfile)
  throw Error("Interface ou registre d'actifs R2D3 indisponible.");
 const asset=registry.getAsset(mfcAssetId);
 if(!asset||registry.getProfile(asset.profileId)?.name!==name)
  throw Error("Actif multifonction laser couleur introuvable.");
 root.innerHTML='<div class="mfc-admin"><header><h2>'+esc(asset.name)+'</h2>'+
  '<p>Photocopieur multifonction laser couleur | Un seul actif réseau | '+esc(asset.ports.filter(p=>p.type==="ethernet-rj45").map(p=>p.name).join(", "))+'</p></header>'+
  '<nav class="mfc-tabs" aria-label="Administration du multifonction">'+
  '<button type="button" data-mfc-tab="printing" aria-selected="true">Impression</button>'+
  '<button type="button" data-mfc-tab="scanner" aria-selected="false">Scanner</button></nav>'+
  '<section data-mfc-section="printing"></section>'+
  '<section data-mfc-section="scanner" hidden></section></div>';
 const printerRoot=root.querySelector('[data-mfc-section="printing"]');
 const scannerRoot=root.querySelector('[data-mfc-section="scanner"]');
 const printer=mountPrinterAdmin({root:printerRoot,registry,printerAssetId:mfcAssetId,sourceAssetId,savedQueue});
 function scannerView(message=""){scannerRoot.innerHTML=renderScanner(registry,mfcAssetId,message);}
 function tab(target){
  for(const section of root.querySelectorAll("[data-mfc-section]"))section.hidden=section.dataset.mfcSection!==target;
  for(const button of root.querySelectorAll("[data-mfc-tab]"))
   button.setAttribute("aria-selected",String(button.dataset.mfcTab===target));
  if(target==="printing")printer.refresh();
 }
 function onClick(e){
  const button=e.target.closest?.("[data-mfc-tab],[data-mfc-action]");
  if(!button||!root.contains(button))return;
  if(button.dataset.mfcTab){tab(button.dataset.mfcTab);return;}
  if(button.dataset.mfcAction==="add"){
   const r=registry.addAssetComponent(mfcAssetId,"scanner");
   scannerView(r.success?"Scanner ajouté.":r.message);
  }else if(button.dataset.mfcAction==="remove"){
   const component=registry.getAsset(mfcAssetId)?.scanner;
   if(!component)return;
   const r=registry.removeAssetComponent(mfcAssetId,"scanner",component.id);
   scannerView(r.success?"Scanner supprimé.":r.message);
  }
 }
 function onSubmit(e){
  const form=e.target;
  if(form?.dataset?.mfcForm!=="scanner"||!root.contains(form))return;
  e.preventDefault();
  const c=registry.getAsset(mfcAssetId)?.scanner;if(!c){scannerView("Scanner absent.");return;}
  const d=new FormData(form),rv=d.get("rectoVerso");
  const next={type:String(d.get("type")??""),adfFeuilles:d.get("adfFeuilles")===""?null:Number(d.get("adfFeuilles")),
   rectoVerso:rv===""?null:rv==="Oui",resolution:String(d.get("resolution")??""),format:String(d.get("format")??"")};
  const r=registry.updateAssetComponent(mfcAssetId,"scanner",c.id,next);
  scannerView(r.success?"Caractéristiques du Scanner enregistrées.":r.message);
 }
 root.addEventListener("click",onClick);
 root.addEventListener("submit",onSubmit);
 scannerView();
 return {
  refresh(){printer.refresh();scannerView();},
  getStatus:()=>printer.getStatus(),
  getJobs:()=>printer.getJobs(),
  exportQueue:()=>printer.exportQueue(),
  destroy(){root.removeEventListener("click",onClick);root.removeEventListener("submit",onSubmit);printer.destroy();root.replaceChildren();}
 };
}
