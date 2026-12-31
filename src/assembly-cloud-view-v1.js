import {scanPreview} from "./canon-view.js";
import {byAssetName} from "./asset-name-order.js";
/* Consultation pédagogique Cloud sur un poste déclaré, sans stockage local. */
export function mountAssemblyCloudView({root,assembly,commandId,mountIdentityLogin,fixedAssetId=null}){
 const el=(tag,text)=>{const n=root.ownerDocument.createElement(tag);if(text)n.textContent=text;return n;};
 const title=el("h2","Consultation Cloud"),label=el("label","Poste "),picker=el("select"),host=el("div"),status=el("p"),folders=el("select"),folderLabel=el("label","Dossier "),files=el("ul");
 picker.name="cloud-pc";folders.name="cloud-folder";status.setAttribute("role","status");label.append(picker);label.hidden=!!fixedAssetId;folderLabel.append(folders);root.replaceChildren(title,label,host,folderLabel,status,files);
 function refreshPicker(){
  const previous=picker.value;
  const pcs=assembly.query({type:"asset.list"}).assets
   .filter(a=>(!fixedAssetId||a.id===fixedAssetId)&&!a.printerConsumables&&assembly.query({type:"cloud.status",targetId:a.id}).status==="ok").sort(byAssetName);
  picker.replaceChildren(...pcs.map(a=>new Option(a.name,a.id)));
  if(pcs.some(a=>a.id===previous))picker.value=previous;
 }
 let login,selected="",busy=false;
 function send(type,params={},targetId=selected){const r=assembly.dispatch({commandVersion:1,id:commandId(),type,targetId,params});return r.status==="applied"?r.result:{success:false,code:r.code,message:r.message};}
 function refresh(){
  if(busy||!selected)return;
  const previous=folders.value,r=assembly.query({type:"cloud.folders",targetId:selected});
  folders.replaceChildren(...(r.success?r.folders.map(f=>new Option(f.path,f.id)):[]));folders.disabled=!r.success;
  if(r.success&&r.folders.some(f=>f.id===previous))folders.value=previous;
  files.replaceChildren();if(!r.success){status.textContent=r.message??"Connexion utilisateur requise.";return;}
  const result=assembly.query({type:"cloud.files",targetId:selected,folderId:folders.value});status.textContent=result.message??"";
  if(result.success)for(const file of result.files){
   const item=el("li",file),options={root,assembly,assetId:selected,commandId};
   const folderId=folders.value,match=j=>j.folderId===folderId&&j.name===file;
   if(scanPreview(options,match,false)){
    const open=el("button","Ouvrir");open.type="button";open.onclick=()=>scanPreview(options,match);item.append(open);
   }
   files.append(item);
  }
 }
 function open(){
  busy=true;login?.destroy();selected=picker.value;host.replaceChildren();
  if(selected){const url=el("input");login=mountIdentityLogin({root:host,idleMs:0,getIdentity:()=>assembly.query({type:"cloud.status",targetId:selected}).identity,authenticate:credentials=>send("cloud.authenticate",{...credentials,url:url.value.trim()}),disconnect:()=>send("cloud.disconnect"),onChange:()=>refresh()});
   url.type="url";url.required=true;url.autocomplete="off";url.name="cloud-url";const l=el("label","URL HTTPS ");l.append(url);host.querySelector("form")?.prepend(l);
  }
  busy=false;refresh();
 }
 picker.onchange=open;folders.onchange=refresh;const unsub=assembly.subscribe(event=>{
  if(event.type.startsWith("asset.")){refreshPicker();if(picker.value!==selected){open();return;}}
  refresh();
 });refreshPicker();open();
 return {destroy(){unsub();busy=true;login?.destroy();root.replaceChildren();}};
}
