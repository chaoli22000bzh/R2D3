/* Sélection et consultation communes des lecteurs, sans état métier concurrent. */
export function createReaderExplorer({getStorage,assetId}){
 let selected=null;
 const readers=()=>getStorage().listReaders(assetId);
 function select(letter){selected=readers().find(r=>r.letter===letter&&r.available)?.letter??null;return selected;}
 function openUsb(spaceId){const r=readers().find(r=>r.type==="usb"&&r.spaceId===spaceId&&r.available);if(r)select(r.letter);return !!r;}
 function snapshot(){const list=readers();if(!list.some(r=>r.letter===selected&&r.available))selected=null;return {readers:list,selected,files:selected?getStorage().listFiles({assetId,letter:selected}):null};}
 return {select,openUsb,snapshot,reset:()=>{selected=null;}};
}
export function renderReaderExplorer({explorer,readersRoot,filesRoot,showLetters=true,onChange=()=>{},onWrite=null,onPrint=null}){
 const {readers,selected,files}=explorer.snapshot(),doc=readersRoot.ownerDocument;
 readersRoot.replaceChildren();filesRoot.replaceChildren();
 if(!readers.length){readersRoot.textContent="Aucun lecteur accessible.";return;}
 for(const r of readers){const b=doc.createElement("button");b.type="button";b.className="reader";b.textContent=r.name+(showLetters?" ("+r.letter+")":"");b.disabled=!r.available;b.setAttribute("aria-pressed",String(selected===r.letter));b.onclick=()=>{explorer.select(r.letter);onChange();};readersRoot.append(b);}
 if(!files)return;
 if(!files.success){filesRoot.textContent="Lecteur inaccessible.";return;}
 const h=doc.createElement("p");h.textContent="Fichiers : "+files.files.length;filesRoot.append(h);
 if(!files.files.length)filesRoot.append("Aucun fichier.");
 else{const ul=doc.createElement("ul");ul.className="files";for(const name of files.files){const li=doc.createElement("li");li.textContent=name;if(onPrint){const print=doc.createElement("button");print.type="button";print.textContent="Imprimer…";print.onclick=()=>onPrint(name,{letter:selected,spaceId:readers.find(r=>r.letter===selected)?.spaceId,version:files.versions?.find(v=>v.name===name)?.version??null});li.append(" ",print)}ul.append(li);}filesRoot.append(ul);}
 if(onWrite){const form=doc.createElement("form"),label=doc.createElement("label"),input=doc.createElement("input"),submit=doc.createElement("button"),notice=doc.createElement("p");label.textContent="Nom du fichier ";input.required=true;label.append(input);submit.type="submit";submit.textContent="Créer le fichier";notice.setAttribute("role","status");form.append(label,submit);form.onsubmit=e=>{e.preventDefault();const result=onWrite(selected,input.value.trim());if(result?.status==="applied"&&result.result?.success){onChange();}else notice.textContent=result?.message??result?.result?.message??result?.code??"Opération refusée.";};filesRoot.append(form,notice);}
}

/* Adaptateur de manipulation physique d'un support existant, indépendant du scanner. */
export function createUsbReaderControl({getStorage,registry,assetId,spaceId,letter="D:"}){
 const explorer=createReaderExplorer({getStorage,assetId});
 const mount=()=>getStorage().exportState().mounts.find(m=>m.spaceId===spaceId);
 function insert(){const storage=getStorage();if(mount())return {success:false,code:"already_mounted"};const ports=(registry.getAsset(assetId)?.ports??[]).filter(p=>p.type==="usb-a"&&!p.connectedCableIds?.length);const port=ports.find(p=>!storage.exportState().mounts.some(m=>m.assetId===assetId&&m.portId===p.id));if(!port)return {success:false,code:"port_unavailable"};const r=storage.mountUsb({spaceId,assetId,portId:port.id,letter});if(r.success)explorer.openUsb(spaceId);return r;}
 function remove(){const r=getStorage().removeUsb({spaceId,assetId});if(r.success)explorer.reset();return r;}
 function snapshot(){const m=mount();return {inserted:m?.assetId===assetId,elsewhere:!!m&&m.assetId!==assetId};}
 return {explorer,insert,remove,snapshot};
}
export function mountUsbReader({root,registry,assetId,getStorage,spaceId,onChange=()=>{}}){
 const control=createUsbReaderControl({getStorage,registry,assetId,spaceId});control.explorer.openUsb(spaceId);
 let message="";
 const messages={mounted:"Clé USB insérée.",removed:"Clé USB retirée.",already_mounted:"La clé est déjà insérée dans un équipement.",port_unavailable:"Aucun port USB-A disponible.",not_mounted:"Clé USB absente.",letter_conflict:"Lettre de lecteur déjà utilisée."};
 function refresh(){const state=control.snapshot();root.innerHTML='<div class="r2-usb-reader"><h3>Explorateur de fichiers</h3><div class="r2-usb-actions"><span>'+ (state.inserted?"Clé USB insérée":state.elsewhere?"Clé USB dans un autre équipement":"Clé USB absente")+'</span><button type="button" data-usb-reader-action="'+(state.inserted?"remove":"insert")+'"'+(state.elsewhere?" disabled":"")+'>'+(state.inserted?"Retirer la clé USB":"Insérer la clé USB")+'</button></div><p role="status" data-usb-reader-status></p><div data-usb-readers></div><div data-usb-files></div></div>';root.querySelector("[data-usb-reader-status]").textContent=message;renderReaderExplorer({explorer:control.explorer,readersRoot:root.querySelector("[data-usb-readers]"),filesRoot:root.querySelector("[data-usb-files]"),onChange:refresh});}
 function click(e){const b=e.target.closest?.("[data-usb-reader-action]");if(!b||!root.contains(b)||b.disabled)return;const r=b.dataset.usbReaderAction==="remove"?control.remove():control.insert();message=messages[r.code]??"Opération refusée.";refresh();if(r.success)onChange(r);}
 root.addEventListener("click",click);refresh();return {refresh,destroy(){root.removeEventListener("click",click);root.replaceChildren();}};
}
