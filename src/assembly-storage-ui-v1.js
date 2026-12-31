import {nativeProfileName} from "./profile-kind-v28.js?v=28.1";
import {byAssetName} from "./asset-name-order.js";
/* A3.2b : adaptateur de l'explorateur historique, sans stockage parallèle. */
import {createReaderExplorer,renderReaderExplorer} from "./storage-explorer-ui-v1.js";
export function mountAssemblyStorage({root,assembly,commandId,fixedAssetId=null,controlsOnly=false,deviceOnly=false,usbOnly=false,onMounted=()=>{},onRemoved=()=>{}}){
 const doc=root.ownerDocument,assets=()=>[...assembly.query({type:"asset.list"}).assets].sort(byAssetName);
 const profiles=()=>assembly.query({type:"profile.list"}).profiles;
 const type=a=>nativeProfileName(profiles().find(p=>p.id===a?.profileId));
 const supports=()=>assembly.query({type:"storage.usb.list"}).spaces??[];
 const heading=doc.createElement("h2");heading.textContent="Stockage USB";
 const asset=doc.createElement("select"),key=doc.createElement("select"),port=doc.createElement("select");
 asset.name="usb-asset";key.name="usb-space";port.name="usb-port";
 const field=(title,input)=>{const l=doc.createElement("label");l.textContent=title+" ";l.append(input);return l;};
 const controls=doc.createElement("div");controls.className="park-fields";
 const assetField=field("Équipement",asset);assetField.hidden=!!fixedAssetId;
 controls.append(assetField,field("Support",key),field("Port USB",port));
 const location=doc.createElement("p"),message=doc.createElement("p");message.setAttribute("role","status");
 const insert=doc.createElement("button"),remove=doc.createElement("button");insert.type=remove.type="button";insert.textContent="Insérer la clé USB";remove.textContent="Retirer la clé USB";
 const readers=doc.createElement("div"),files=doc.createElement("div");
 readers.dataset.usbReaders="";files.dataset.usbFiles="";
 root.replaceChildren(heading,controls,location,insert,remove,message,...(controlsOnly?[]:[readers,files]));
 let explorer=null,selectedAsset="",selectedKey="",selectedMount=null;
 const storage={listReaders:id=>(assembly.query({type:"storage.readers",targetId:id}).readers??[]).filter(r=>!usbOnly||r.type==="usb"),listFiles:({assetId,letter})=>usbOnly&&!storage.listReaders(assetId).some(r=>r.letter===letter&&r.type==="usb"&&r.available)?{success:false,code:"reader_unavailable"}:assembly.query({type:"storage.files",targetId:assetId,letter})};
 const options=(select,placeholder,items,previous)=>{
  select.replaceChildren(new Option(placeholder,""),...items.map(([label,value])=>new Option(label,value)));
  select.value=items.some(([,v])=>v===previous)?previous:"";
 };
 function render(){
  const all=assets(),eligible=all.filter(a=>(!fixedAssetId||a.id===fixedAssetId)&&["Ordinateur","Photocopieur multifonction laser couleur"].includes(type(a))&&a.ports.some(p=>p.type==="usb-a"));
  const keys=supports(),oldPort=port.value;
  options(asset,"Choisir un équipement",eligible.map(a=>[a.name,a.id]),fixedAssetId??asset.value);
  options(key,"Choisir un support",keys.map(k=>[k.name+(k.reserve?" (vierge disponible)":""),k.id]),key.value||(keys.find(k=>k.mount?.assetId===asset.value)?.id??keys.find(k=>k.reserve)?.id??(keys.length===1?keys[0].id:"")));
  const a=eligible.find(a=>a.id===asset.value),k=keys.find(k=>k.id===key.value),m=k?.mount;
  const ports=(a?.ports??[]).filter(p=>p.type==="usb-a"&&!p.connectedCableIds?.length&&!keys.some(k=>k.mount?.portId===p.id));
  options(port,"Choisir un port",ports.map(p=>[p.name??p.id,p.id]),ports.some(p=>p.id===oldPort)?oldPort:ports.length===1?ports[0].id:"");
  location.textContent=!k?"Aucun support sélectionné.":m&&deviceOnly?(m.assetId===a?.id?"Clé USB insérée.":"Clé USB indisponible."):m?"Clé USB insérée dans "+(all.find(a=>a.id===m.assetId)?.name??m.assetId):"Clé USB disponible.";
  insert.disabled=!a||!k||!!m||!port.value;remove.disabled=!a||!m||m.assetId!==a.id;
  port.disabled=!!m||!a;
  const mountedHere=m?.assetId===a?.id?m?.spaceId:null;
  if(selectedAsset!==asset.value){selectedAsset=asset.value;explorer=a?createReaderExplorer({getStorage:()=>storage,assetId:a.id}):null;selectedMount=null;}
  if(explorer&&mountedHere&&(selectedMount!==mountedHere||selectedKey!==key.value))explorer.openUsb(mountedHere);
  selectedMount=mountedHere;selectedKey=key.value;
  if(explorer&&!controlsOnly)renderReaderExplorer({explorer,readersRoot:readers,filesRoot:files,showLetters:type(a)!=="Photocopieur multifonction laser couleur",onChange:render,onWrite:type(a)==="Ordinateur"?(letter,file)=>assembly.dispatch({commandVersion:1,id:commandId(),type:"storage.file.write",targetId:a.id,params:{letter,file},expectedRevision:assembly.getSnapshot().revision}):null});
  else{readers.replaceChildren();files.replaceChildren();}
 }
 function change(){message.textContent="";render();}
 asset.onchange=key.onchange=port.onchange=change;
 function command(removeKey){
  const spaceId=key.value;
  const r=assembly.dispatch({commandVersion:1,id:commandId(),type:removeKey?"storage.usb.remove":"storage.usb.mount",targetId:asset.value,params:{spaceId:key.value,...(removeKey?{}:{portId:port.value})},expectedRevision:assembly.getSnapshot().revision});
  const result=r.status==="applied"?r.result:r;
  const ok=r.status==="applied"&&result.success;
  message.dataset.success=String(ok);message.textContent=ok?(removeKey?"Clé USB retirée.":"Clé USB insérée."):result.message??({already_mounted:"La clé est déjà insérée.",port_unavailable:"Port USB indisponible.",letter_conflict:"Aucune lettre disponible."}[result.code]??"Opération refusée.");
  render();
  if(ok)(removeKey?onRemoved:onMounted)(spaceId);
 }
 insert.onclick=()=>command(false);remove.onclick=()=>command(true);
 const unsub=assembly.subscribe(event=>{if(event?.type!=="storage.raid.rebuild.tick")render();});render();
 return {selectAsset(id){if(!Array.from(asset.options).some(o=>o.value===id))return false;asset.value=id;change();return true;},destroy(){unsub();root.replaceChildren();}};
}
