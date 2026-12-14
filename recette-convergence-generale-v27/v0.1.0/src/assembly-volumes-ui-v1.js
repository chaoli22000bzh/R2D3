/* Raccordement des opérations historiques de StorageCore V2.
 * L'assemblage reste propriétaire des volumes, des lecteurs et des fichiers. */
import {confirmC2} from "./c2-modal-v1.js";
export function mountAssemblyVolumes({root,assembly,assetId,commandId}){
 const doc=root.ownerDocument,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const field=(title,value,type="text")=>{const label=el("label",title+" "),n=el("input");n.type=type;n.value=value??"";label.append(n);return {label,n};};
 const button=(title,fn)=>{const n=el("button",title);n.type="button";n.onclick=fn;return n;};
 const body=el("div"),status=el("p");status.setAttribute("role","status");root.replaceChildren(body,status);
 const act=(type,params)=>{const r=assembly.dispatch({commandVersion:1,id:commandId(),type,targetId:assetId,params,expectedRevision:assembly.getSnapshot().revision});status.textContent=r.result?.message??r.message??r.code??"Opération effectuée.";return r;};
 function render(){
  const data=assembly.query({type:"storage.layout",targetId:assetId});
  body.replaceChildren(el("h3","Volumes et lettres de lecteurs"));
  if(!data.success){body.append(el("p",data.message??"Stockage indisponible."));return;}
  if(!data.supports.length)body.append(el("p","Ajouter un disque dans les composants de cet équipement."));
  const readers=assembly.query({type:"storage.readers",targetId:assetId}).readers??[];
  for(const disk of data.supports){
   const section=el("section");section.className="parc-block";section.append(el("h4",disk.id+" · "+disk.capacityMB/1000+" Go"));
   for(const segment of disk.segments){
    const row=el("div");row.className="park-fields";
    const name=field("Nom",segment.kind==="volume"?segment.name:""),size=field("Capacité (Go)",segment.lengthMB/1000,"number");
    size.n.min="0.001";size.n.step="0.001";row.append(el("span",(segment.kind==="free"?"Non alloué":"Volume")+" · "+segment.startMB/1000+" Go"),name.label,size.label);
    if(segment.kind==="free")row.append(button("Créer le volume",()=>act("storage.volume.layout",{action:"create",info:{supportId:disk.id,startMB:segment.startMB,name:name.n.value,capacity:size.n.value,unit:"Go"}})));
    else{
     const letter=field("Lettre",(readers.find(r=>r.volumeId===segment.id)?.letter??"").replace(":",""));
     letter.n.maxLength=1;
     row.append(button("Modifier",()=>act("storage.volume.layout",{action:"modify",info:{volumeId:segment.id,name:name.n.value,capacity:size.n.value,unit:"Go"}})),letter.label,button("Attribuer / retirer",()=>act("storage.volume.setReader",{volumeId:segment.id,letter:letter.n.value.trim().toUpperCase()||null})),button("Supprimer",async()=>{if(await confirmC2("Supprimer ce volume et ses données ?",doc,"Supprimer"))act("storage.volume.layout",{action:"remove",info:{volumeId:segment.id}});}));
    }
    section.append(row);
   }
   body.append(section);
  }
 }
 const unsubscribe=assembly.subscribe(render);render();return {destroy(){unsubscribe();root.replaceChildren();}};
}
