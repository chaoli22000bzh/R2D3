/* A4.1 : montage du bureau commun sur un actif réel, sans autorité locale. */
import "./windows-c2.js";
import {createReaderExplorer,renderReaderExplorer} from "./storage-explorer-ui-v1.js";
export function mountAssemblyDesktop({root,assembly,assetId,applications=[]}){
 const doc=root.ownerDocument;
 const asset=()=>assembly.query({type:"asset.list"}).assets.find(a=>a.id===assetId);
 const appMap=new Map(applications.map(a=>[a.id,a]));
 const storage={listReaders:id=>assembly.query({type:"storage.readers",targetId:id}).readers??[],listFiles:({assetId,letter})=>assembly.query({type:"storage.files",targetId:assetId,letter})};
 let desktop=null,signature=null;
 function openApplication(id,host){
  if(id==="explorer"){
   const readers=doc.createElement("div"),files=doc.createElement("div");
   host.append(readers,files);
   const explorer=createReaderExplorer({getStorage:()=>storage,assetId});
   const refresh=()=>renderReaderExplorer({explorer,readersRoot:readers,filesRoot:files,showLetters:true,onChange:refresh});
   const unsub=assembly.subscribe(refresh);refresh();
   return {destroy(){unsub();host.replaceChildren();}};
  }
  const app=appMap.get(id);
  if(app)return app.mount({root:host,assembly,assetId});
  host.textContent="Fonction non disponible dans ce scénario.";
  return null;
 }
 function refresh(){
  const a=asset(),next=JSON.stringify(a?[a.name,a.status]:null);
  if(next===signature)return;
  signature=next;desktop?.destroy();desktop=null;
  if(!a||a.status!=="En service"){root.textContent=a?a.name+" : "+a.status:"Poste indisponible.";return;}
  desktop=new window.C2Windows11(root,{computer:a.name,apps:applications.map(({id,label,icon})=>({id,label,icon})),host:{modeLabel:"POSTE DE TRAVAIL",status:a.status,openApplication}});
 }
 const unsubscribe=assembly.subscribe(refresh);refresh();
 return {destroy(){unsubscribe();desktop?.destroy();root.replaceChildren();}};
}
