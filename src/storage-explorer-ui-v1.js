/* Sélection et consultation communes des lecteurs, sans état métier concurrent. */
export function createReaderExplorer({getStorage,assetId}){
 let selected=null;
 const readers=()=>getStorage().listReaders(assetId);
 function select(letter){selected=readers().find(r=>r.letter===letter&&r.available)?.letter??null;return selected;}
 function openUsb(spaceId){const r=readers().find(r=>r.type==="usb"&&r.spaceId===spaceId&&r.available);if(r)select(r.letter);return !!r;}
 function snapshot(){const list=readers();if(!list.some(r=>r.letter===selected&&r.available))selected=null;return {readers:list,selected,files:selected?getStorage().listFiles({assetId,letter:selected}):null};}
 return {select,openUsb,snapshot,reset:()=>{selected=null;}};
}
export function renderReaderExplorer({explorer,readersRoot,filesRoot,showLetters=true,onChange=()=>{}}){
 const {readers,selected,files}=explorer.snapshot(),doc=readersRoot.ownerDocument;
 readersRoot.replaceChildren();filesRoot.replaceChildren();
 if(!readers.length){readersRoot.textContent="Aucun lecteur accessible.";return;}
 for(const r of readers){const b=doc.createElement("button");b.type="button";b.className="reader";b.textContent=r.name+(showLetters?" ("+r.letter+")":"");b.disabled=!r.available;b.setAttribute("aria-pressed",String(selected===r.letter));b.onclick=()=>{explorer.select(r.letter);onChange();};readersRoot.append(b);}
 if(!files)return;
 if(!files.success){filesRoot.textContent="Lecteur inaccessible.";return;}
 const h=doc.createElement("p");h.textContent="Fichiers : "+files.files.length;filesRoot.append(h);
 if(!files.files.length){filesRoot.append("Aucun fichier.");return;}
 const ul=doc.createElement("ul");ul.className="files";for(const name of files.files){const li=doc.createElement("li");li.textContent=name;ul.append(li);}filesRoot.append(ul);
}
