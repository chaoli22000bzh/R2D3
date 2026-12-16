/* Port du panneau C2-Lab validé le 1/12/2026, sans instance StorageCore locale. */
import {renderRaidResults} from "./raid-results-v29.js";
import {createStoragePanelBridge} from "./storage-panel-bridge-v29.js";
import {mountAssemblyStorage} from "./assembly-storage-ui-v1.js";
import {confirmC2} from "./c2-modal-v1.js";
export function mountStoragePanelV29({root,assembly,assetId,commandId}){
 const {registry,storage}=createStoragePanelBridge({assembly,commandId});
 const document=root.ownerDocument;
 root.classList.add("storage-panel-v29");
 root.innerHTML="<section><h2>Disques physiques</h2><div class=\"scroll\"><table><thead><tr><th>Identifiant</th><th>Type</th><th>Interface</th><th>Capacité</th><th>Marque / modèle</th><th>N° série</th><th>Actions</th></tr></thead><tbody data-storage-id=\"disks\"></tbody></table></div><p><strong data-storage-id=\"total\"></strong></p><div class=\"actions\"><button data-storage-id=\"add\" class=\"primary\">Ajouter un disque</button></div><p data-storage-id=\"status\" role=\"status\" aria-live=\"polite\"></p></section><section><h2>Disques non installés</h2><div class=\"scroll\"><table><thead><tr><th>Identifiant</th><th>Type</th><th>Capacité</th><th>Action</th></tr></thead><tbody data-storage-id=\"detached\"></tbody></table></div></section><section data-storage-id=\"editor\" hidden><h2 data-storage-id=\"editor-title\">Ajouter un disque</h2><form data-storage-id=\"form\"><div class=\"fields\"><label>Type<select data-storage-id=\"type\"><option value=\"\">Non renseigné</option><option>HDD</option><option>SSD 2,5 pouces</option><option>SSD NVMe</option></select></label><label>Interface<select data-storage-id=\"interface\"><option value=\"\">Non renseignée</option><option>SATA</option><option>NVMe</option><option>SAS</option><option>USB</option></select></label><label>Capacité<input data-storage-id=\"capacity\" class=\"short\" inputmode=\"decimal\" required></label><label>Unité<select data-storage-id=\"unit\"><option>Go</option><option>To</option></select></label><label>Marque<input data-storage-id=\"brand\" class=\"medium\"></label><label>Modèle<input data-storage-id=\"model\" class=\"medium\"></label><label>N° série<input data-storage-id=\"serial\" class=\"medium\"></label></div><p class=\"actions\"><button class=\"primary\" type=\"submit\">Enregistrer</button><button type=\"button\" data-storage-id=\"cancel\">Annuler</button></p><p data-storage-id=\"edit-status\" role=\"status\" aria-live=\"polite\"></p></form></section><section><h2>Grappes RAID</h2><label>Niveau <select data-storage-id=\"raid-level\"><option>1</option><option>5</option><option>6</option><option>0</option><option>10</option><option>01</option></select></label><div data-storage-id=\"raid-members\"></div><button data-storage-id=\"raid-create\">Créer la grappe</button><div data-storage-id=\"raid-list\"></div><p data-storage-id=\"raid-status\" role=\"status\"></p></section><section><h2>Volumes et zones non allouées</h2><label>Support de stockage <select data-storage-id=\"support\"></select></label><p data-storage-id=\"layout-total\"></p><p data-storage-id=\"reader-status\" role=\"status\" aria-live=\"polite\"></p><div data-storage-id=\"layout-map\" class=\"map\" aria-label=\"Disposition des volumes\"></div><div class=\"scroll\"><table class=\"segment-list\"><thead><tr><th>Zone</th><th>Début</th><th>Capacité</th><th>Lettre</th><th>Actions</th></tr></thead><tbody data-storage-id=\"segments\"></tbody></table></div><div data-storage-id=\"volume-editor\" hidden><h3 data-storage-id=\"volume-title\"></h3><p data-storage-id=\"volume-limit\"></p><form data-storage-id=\"volume-form\"><div class=\"fields\"><label>Nom<input data-storage-id=\"volume-name\" class=\"medium\" required maxlength=\"120\"></label><label>Capacité<input data-storage-id=\"volume-capacity\" class=\"short\" inputmode=\"decimal\" required></label><label>Unité<select data-storage-id=\"volume-unit\"><option>Go</option><option>To</option></select></label></div><p class=\"actions\"><button type=\"submit\" class=\"primary\">Enregistrer</button><button type=\"button\" data-storage-id=\"volume-cancel\">Annuler</button></p></form></div><p data-storage-id=\"volume-status\" role=\"status\" aria-live=\"polite\"></p></section><small>Capacités décimales. Chaque disque est un enregistrement du registre. RAID Core fournit les capacités utiles et la disponibilité ; reconstruction pédagogique simulée.</small><section data-storage-id=\"usb-explorer\"></section>";
const $=id=>root.querySelector('[data-storage-id="'+id+'"]');
const usb=mountAssemblyStorage({root:$("usb-explorer"),assembly,commandId,fixedAssetId:assetId});
let editing=null,volumeEditing=null;
const fmt=n=>new Intl.NumberFormat("fr-FR",{maximumFractionDigits:6}).format(n>=1000?n/1000:n)+(n>=1000?" To":" Go");
function render(){const ds=(registry.getAsset(assetId)?.disks??[]);$("disks").replaceChildren(...ds.map(d=>{const tr=document.createElement("tr");for(const v of [d.id,d.type,d.interface,fmt(d.capaciteGo),[d.marque,d.modele].filter(Boolean).join(" / "),d.numeroSerie]){const td=document.createElement("td");td.textContent=v||"Non renseigné";tr.append(td)}const td=document.createElement("td");td.className="actions";const modify=document.createElement("button");modify.textContent="Modifier";modify.onclick=()=>openEditor(d);const remove=document.createElement("button");remove.textContent="Retirer";remove.onclick=()=>{closeVolume();const r=registry.detachPhysicalDisk(assetId,d.id);$("status").textContent=r.message+" ("+d.id+")";if(editing===d.id)closeEditor();render();};td.append(modify,remove);tr.append(td);return tr}));$("total").textContent="Total : "+ds.length+" disque(s) / "+fmt(ds.reduce((sum,d)=>sum+d.capaciteGo,0));renderDetached();renderRaids();renderLayout();}
function renderDetached(){const body=$("detached");body.replaceChildren();for(const d of registry.listDetachedDisks()){const tr=document.createElement("tr");for(const v of [d.id,d.type,fmt(d.capaciteGo)]){const td=document.createElement("td");td.textContent=v||"Non renseigné";tr.append(td);}const td=document.createElement("td"),b=document.createElement("button");b.textContent="Installer";b.onclick=()=>{closeVolume();const r=registry.attachPhysicalDisk(assetId,d.id);$("status").textContent=r.message;render();};td.append(b);tr.append(td);body.append(tr);}if(!body.children.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=4;td.textContent="Aucun disque non installé.";tr.append(td);body.append(tr);}}

function openEditor(d){editing=d?.id??null;$("editor").hidden=false;$("editor-title").textContent=d?"Modifier "+d.id:"Ajouter un disque";$("type").value=d?.type??"";$("interface").value=d?.interface??"";$("capacity").value=d?.capaciteGo??"";$("unit").value="Go";$("brand").value=d?.marque??"";$("model").value=d?.modele??"";$("serial").value=d?.numeroSerie??"";$("edit-status").textContent="";$("capacity").focus();}
function closeEditor(){editing=null;$("editor").hidden=true;}
$("add").onclick=()=>openEditor();$("cancel").onclick=closeEditor;
$("form").onsubmit=e=>{e.preventDefault();const n=$("capacity").value.trim().replace(",",".");const capacity=/^[0-9]+(?:\.[0-9]+)?$/.test(n)?Number(n)*($("unit").value==="To"?1000:1):NaN;const raw={type:$("type").value,interface:$("interface").value,capaciteGo:capacity,marque:$("brand").value,modele:$("model").value,numeroSerie:$("serial").value};const r=editing?registry.updateAssetComponent(assetId,"disk",editing,raw):registry.addAssetComponent(assetId,"disk",raw);$("edit-status").textContent=r.message;if(r.success){$("status").textContent=r.message+" ("+r.component.id+")";closeEditor();render();}};
const fmtMB=n=>n===0?"0 Go":n<1000?n+" Mo":fmt(n/1000);
function renderRaids(){
 const list=registry.listAssetRaids(assetId),used=new Set(list.flatMap(g=>g.members.map(m=>m.diskId)));
 const previous=new Map([...$("raid-members").querySelectorAll("select")].map(s=>[s.dataset.diskId,s.value]));
 $("raid-members").replaceChildren();
 for(const d of (registry.getAsset(assetId)?.disks??[]).filter(d=>!used.has(d.id))){
  const p=document.createElement("p"),label=document.createElement("label"),sel=document.createElement("select");sel.dataset.diskId=d.id;
  for(const [v,t] of [["","Non sélectionné"],["active","Actif"],["spare","Spare"]]){const o=document.createElement("option");o.value=v;o.textContent=t;sel.append(o);}
  sel.value=previous.get(d.id)??"";label.textContent=d.id+" · "+fmt(d.capaciteGo)+" ";label.append(sel);p.append(label);$("raid-members").append(p);
 }
 $("raid-list").replaceChildren();
 for(const g of list){const p=document.createElement("p");const status=g.failed?"HS":g.rebuild?"En reconstruction":!g.failures.available?"Indisponible":g.failures.degraded?"Dégradé":"Disponible";p.textContent=g.id+" · RAID "+g.level+" · "+fmt(g.calculated.capacitiesTB.usable*1000)+" utiles · "+status+" · "+g.members.map(m=>m.diskId+(m.role==="spare"?" (Spare)":"")).join(", ")+" ";const b=document.createElement("button");b.textContent="Dissoudre";b.onclick=async()=>{if(g.failed&&!await confirmC2("Dissoudre définitivement "+g.id+" (HS) ? Tous ses volumes seront supprimés. Les disques physiques seront conservés.",document,"Dissoudre")){$("raid-status").textContent="Dissolution annulée.";return;}const r=registry.removeAssetRaid(assetId,g.id,{confirmLoss:g.failed===true});$("raid-status").textContent=r.message;if(r.success){closeVolume();render();}};p.append(b);$("raid-list").append(p);
 if(g.rebuild){const line=document.createElement("p"),progress=document.createElement("progress");progress.max=100;progress.value=g.rebuild.progress;progress.setAttribute("aria-label","Progression de la reconstruction");line.dataset.rebuildId=g.id;const label=document.createElement("span");label.textContent=g.rebuild.target+" → "+g.rebuild.spare+" : "+g.rebuild.progress+" % ";line.append(label,progress);$("raid-list").append(line);}
 if(!g.failed){const eligible=(registry.getAsset(assetId)?.disks??[]).filter(d=>!used.has(d.id)&&!currentLayout().find(x=>x.id===d.id)?.volumes.length&&d.capaciteGo>=g.memberCapacityTB*1000);if(eligible.length){const line=document.createElement("p"),sel=document.createElement("select"),add=document.createElement("button");sel.setAttribute("aria-label","Nouveau Spare");for(const d of eligible){const o=document.createElement("option");o.value=d.id;o.textContent=d.id+" · "+fmt(d.capaciteGo);sel.append(o);}add.textContent="Ajouter comme Spare";add.onclick=()=>{const r=registry.addRaidSpare(assetId,g.id,sel.value);$("raid-status").textContent=r.message;if(r.success)render();};line.append(sel,add);$("raid-list").append(line);}}
 const view=document.createElement("div");renderRaidResults(view,{ok:true,value:g.calculated});$("raid-list").append(view);}
}
$("raid-create").onclick=()=>{const members=[...$("raid-members").querySelectorAll("select")].filter(x=>x.value).map(x=>({diskId:x.dataset.diskId,role:x.value}));const r=registry.createAssetRaid(assetId,$("raid-level").value,members);$("raid-status").textContent=r.message;if(r.success){closeVolume();for(const s of $("raid-members").querySelectorAll("select"))s.value="";render();}};
// Les événements de progression proviennent de l'assemblage, jamais du DOM.
function refreshProgress(){
 const raids=registry.listAssetRaids(assetId);
 const lines=[...$("raid-list").querySelectorAll("[data-rebuild-id]")];
 const rebuilding=raids.filter(g=>g.rebuild);
 if(lines.length!==rebuilding.length||rebuilding.some(g=>!lines.some(line=>line.dataset.rebuildId===g.id))){render();return;}
 for(const g of rebuilding){const line=lines.find(x=>x.dataset.rebuildId===g.id);line.querySelector("span").textContent=g.rebuild.target+" → "+g.rebuild.spare+" : "+g.rebuild.progress+" % ";line.querySelector("progress").value=g.rebuild.progress;}
}
function currentLayout(){const r=registry.inspectStorageLayout(assetId);return r.success?r.supports:[];}
const segmentKey=(d,seg)=>JSON.stringify([d.id,seg.kind,seg.kind==="free"?seg.startMB:seg.id]);
function syncSelection(){
 const key=volumeEditing?segmentKey({id:volumeEditing.supportId},volumeEditing.segment):null;
 for(const b of $("layout-map").children)b.setAttribute("aria-pressed",String(key!==null&&b.dataset.segmentKey===key));
 for(const tr of $("segments").children)tr.classList.toggle("selected",key!==null&&tr.dataset.segmentKey===key);
}
function closeVolume(){volumeEditing=null;$("volume-editor").hidden=true;syncSelection();}
function renderLayout(){
 const supports=currentLayout(),sel=$("support"),previous=sel.value;
 sel.replaceChildren(...supports.map(d=>{const o=document.createElement("option");o.value=d.id;o.textContent=d.id+" · "+d.type+" · "+fmtMB(d.capacityMB);return o;}));
 if(supports.some(d=>d.id===previous))sel.value=previous;
 const d=supports.find(x=>x.id===sel.value);
 $("layout-total").textContent=d?"Capacité : "+fmtMB(d.capacityMB)+" | Alloué : "+fmtMB(d.allocatedMB)+" | Non alloué : "+fmtMB(d.unallocatedMB):"Aucun disque.";
 $("layout-map").replaceChildren();$("segments").replaceChildren();
 if(!d){closeVolume();return;}
 if(d.available===false){closeVolume();$("layout-total").textContent+=" | Grappe HS";return;}
 if(volumeEditing&&(volumeEditing.supportId!==d.id||!d.segments.some(seg=>segmentKey(d,seg)===segmentKey(d,volumeEditing.segment)&&seg.lengthMB===volumeEditing.segment.lengthMB)))closeVolume();
 for(const seg of d.segments){
  const letter=registry.listVolumeReaders(assetId).find(x=>x.volumeId===seg.id)?.letter;const name=seg.kind==="free"?"Non alloué":seg.name+(letter?" ("+letter+":)":"");
  const b=document.createElement("button");b.className=seg.kind==="free"?"free":"vol";b.style.flex="0 0 "+100*seg.lengthMB/d.capacityMB+"%";b.textContent=name+" ("+fmtMB(seg.lengthMB)+")";b.title=b.textContent;b.dataset.segmentKey=segmentKey(d,seg);b.setAttribute("aria-pressed","false");b.onclick=()=>openVolume(d,seg);$("layout-map").append(b);
  const tr=document.createElement("tr");tr.dataset.segmentKey=segmentKey(d,seg);tr.tabIndex=0;tr.onclick=e=>{if(!e.target.closest("button,select"))openVolume(d,seg);};tr.onkeydown=e=>{if(e.target===tr&&(e.key==="Enter"||e.key===" ")){e.preventDefault();openVolume(d,seg);}};for(const v of [name,fmtMB(seg.startMB),fmtMB(seg.lengthMB)]){const td=document.createElement("td");td.textContent=v;tr.append(td);}
  const letterCell=document.createElement("td");if(seg.kind==="volume"){const sel=document.createElement("select");sel.setAttribute("aria-label","Lettre de "+seg.name);const current=registry.listVolumeReaders(assetId).find(x=>x.volumeId===seg.id)?.letter??"";for(const letter of ["",..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"]){const o=document.createElement("option");o.value=letter;o.textContent=letter?letter+":":"Sans lettre";sel.append(o);}sel.value=current;sel.onclick=e=>e.stopPropagation();sel.onchange=()=>{const r=storage.setVolumeReader(assetId,seg.id,sel.value||null);$("volume-status").textContent=r.message;$("reader-status").textContent=r.message;if(r.success)renderLayout();else sel.value=current;};letterCell.append(sel);}tr.append(letterCell);const td=document.createElement("td");td.className="actions";const edit=document.createElement("button");edit.textContent=seg.kind==="free"?"Créer":"Modifier";edit.onclick=()=>openVolume(d,seg);td.append(edit);
  if(seg.kind==="volume"){const remove=document.createElement("button");remove.textContent="Supprimer";remove.onclick=async()=>{if(!await confirmC2("Supprimer ce volume et ses données ?",document,"Supprimer"))return;const r=registry.applyStorageLayout(assetId,"remove",{volumeId:seg.id});$("volume-status").textContent=r.message;closeVolume();renderLayout();};td.append(remove);}
  tr.append(td);$("segments").append(tr);
 }
 syncSelection();
}
function openVolume(d,seg){
 volumeEditing={supportId:d.id,segment:seg};$("volume-editor").hidden=false;syncSelection();
 const free=seg.kind==="free",right=d.segments.find(x=>x.kind==="free"&&x.startMB===seg.startMB+seg.lengthMB);
 $("volume-title").textContent=free?"Créer un volume":"Modifier "+seg.name;
 $("volume-limit").textContent="Début : "+fmtMB(seg.startMB)+" | Capacité maximale : "+fmtMB(seg.lengthMB+(free?0:right?.lengthMB??0));
 $("volume-name").value=free?"":seg.name;$("volume-capacity").value=String(seg.lengthMB/1000);$("volume-unit").value="Go";$("volume-status").textContent="";$("volume-name").focus();
}
$("support").onchange=()=>{closeVolume();renderLayout();};
$("volume-cancel").onclick=closeVolume;
$("volume-form").onsubmit=e=>{
 e.preventDefault();if(!volumeEditing)return;
 const {supportId,segment}=volumeEditing,action=segment.kind==="free"?"create":"modify";
 const r=registry.applyStorageLayout(assetId,action,{supportId,startMB:segment.startMB,volumeId:segment.id,name:$("volume-name").value,capacity:$("volume-capacity").value,unit:$("volume-unit").value});
 $("volume-status").textContent=r.message;
 if(r.success){closeVolume();renderLayout();}
};

 closeEditor();closeVolume();render();
 const unsubscribe=assembly.subscribe(event=>{
  if(event?.type==="storage.raid.rebuild.tick"){if(event.targetId===assetId)refreshProgress();return;}
  if(event?.type==="convergence.restore"||event?.type?.startsWith("component.")||event?.type?.startsWith("storage.")||event?.type==="asset.remove")render();
 });
 return {refresh:render,destroy(){unsubscribe();usb.destroy();root.classList.remove("storage-panel-v29");root.replaceChildren();}};
}
