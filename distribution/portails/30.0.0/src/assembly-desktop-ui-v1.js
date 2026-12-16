/* A4.1 : montage du bureau commun sur un actif réel, sans autorité locale. */
import "./windows-c2.js";
import {mountAssemblyIpScanner} from "./assembly-ip-scanner-ui-v1.js";
import {mountAssemblyVpnClient} from "./router-vpn-client-ui-v1.js";
import {mountAssemblyWebBrowser} from "./assembly-web-browser-v27.js?v=28.1";
import {mountAssemblyWindowsNetwork} from "./assembly-windows-network-v1.js?v=1.4.14";
import {mountIdentityExplorer} from "./assembly-identity-explorer-ui-v1.js";
import {mountAssemblyIdentitySession} from "./assembly-identity-session-ui-v1.js";
import {createReaderExplorer,renderReaderExplorer} from "./storage-explorer-ui-v1.js";
import {mountAssemblyStorage} from "./assembly-storage-ui-v1.js";
export function mountAssemblyDesktop({root,assembly,assetId,applications=[],commandId,identityEnabled=false,remote=false,fixedSessionId=null,environment=null}){
 const doc=root.ownerDocument;
 const asset=()=>assembly.query({type:"asset.list"}).assets.find(a=>a.id===assetId);
 const networkApp={id:"network-command",label:"Invite de commandes",icon:"command",mount:mountAssemblyWindowsNetwork};
 const scannerApp={id:"ip-scanner",label:"Advanced IP Scanner",icon:"ip-scanner",mount:mountAssemblyIpScanner};
 const apps=[...applications];
 const vpnApp={id:"vpn-client",label:"Client VPN",icon:"vpn",mount:mountAssemblyVpnClient};
 const webApp={id:"web-browser",label:"Navigateur Web",icon:"chrome",mount:mountAssemblyWebBrowser};
 for(const app of [networkApp,scannerApp,vpnApp,webApp])if(!apps.some(a=>a.id===app.id))apps.push(app);
 const appMap=new Map(apps.map(a=>[a.id,a]));
 const storage={listReaders:id=>assembly.query({type:"storage.readers",targetId:id}).readers??[],listFiles:({assetId,letter})=>assembly.query({type:"storage.files",targetId:assetId,letter})};
 let desktop=null,signature=null,session=null,sessionView=null;
 const surface=doc.createElement('div'),sessionRoot=doc.createElement('div');root.replaceChildren();if(identityEnabled&&!fixedSessionId)root.append(sessionRoot);root.append(surface);
 function openApplication(id,host){
  if(id==="explorer"){
   const readers=doc.createElement("div"),files=doc.createElement("div");
   const explorerRoot=doc.createElement("div");explorerRoot.className="r2-usb-reader";readers.dataset.usbReaders="";files.dataset.usbFiles="";explorerRoot.append(readers,files);host.append(explorerRoot);const identityRoot=doc.createElement("div");if(identityEnabled)host.append(identityRoot);
   const explorer=createReaderExplorer({getStorage:()=>storage,assetId});
   const refresh=()=>renderReaderExplorer({explorer,readersRoot:readers,filesRoot:files,showLetters:true,onChange:refresh,onWrite:(!identityEnabled||session)?(letter,file)=>assembly.dispatch({commandVersion:1,id:commandId(),type:"storage.file.write",targetId:assetId,params:{letter,file},expectedRevision:assembly.getSnapshot().revision}):null});
   const usbRoot=doc.createElement("div");
   const hasUsb=asset()?.ports.some(p=>p.type==="usb-a")&&assembly.query({type:"storage.usb.list"}).spaces?.some(s=>s.reserve);
   let usbView=null;
   if(hasUsb&&(!identityEnabled||session)){
    host.insertBefore(usbRoot,explorerRoot);
    usbView=mountAssemblyStorage({root:usbRoot,assembly,commandId,fixedAssetId:assetId,controlsOnly:true,onMounted:spaceId=>{explorer.openUsb(spaceId);refresh();},onRemoved:refresh});
   }
   const unsub=assembly.subscribe(event=>{if(event?.type!=="storage.raid.rebuild.tick")refresh();});refresh();
   const identityView=identityEnabled?mountIdentityExplorer({root:identityRoot,assembly,assetId,session,commandId}):null;
   return {destroy(){unsub();usbView?.destroy();identityView?.destroy();host.replaceChildren();}};
  }
  const app=appMap.get(id);
  if(app)return app.mount({root:host,assembly,assetId,session,commandId});
  host.textContent="Fonction non disponible dans ce scénario.";
  return null;
 }
 function refresh(){
  if(fixedSessionId){
   const q=request=>assembly.query({type:"identity.query",request});
   const current=q({type:"session.list",machineId:assetId}).data?.items?.find(s=>s.id===fixedSessionId&&s.active);
   const account=q({type:"account.list"}).data?.items?.find(a=>a.id===current?.accountId);
   session=current&&account?.enabled&&!account.locked?{...current,label:account.displayName??account.login}:null;
  }
  const a=asset(),next=JSON.stringify(a?[a.name,a.status,a.poweredOn!==false,session?.id,session?.label]:null);
  if(next===signature)return;
  signature=next;desktop?.destroy();desktop=null;
  if(!a||a.status!=="En service"||a.poweredOn===false||(fixedSessionId&&!session)){surface.textContent=!a?"Poste indisponible.":a.poweredOn===false?"Équipement éteint.":fixedSessionId&&!session?"Session indisponible.":a.name+" : "+a.status;return;}
  desktop=new window.C2Windows11(surface,{computer:a.name,apps:apps.map(({id,label,icon})=>({id,label,icon})),host:{osLabel:environment==="windows-server"||a.values?.type_ordinateur==="Serveur"?"Windows Server":"Windows 11",modeLabel:remote?"PRISE EN MAIN À DISTANCE":"POSTE DE TRAVAIL",status:session?.label? a.status+" · "+session.label:a.status,openApplication}});
 }
 if(identityEnabled&&!fixedSessionId)sessionView=mountAssemblyIdentitySession({root:sessionRoot,assembly,assetId,commandId,onSession:value=>{session=value;refresh();}});
 const unsubscribe=assembly.subscribe(refresh);refresh();
 return {destroy(){unsubscribe();sessionView?.destroy();desktop?.destroy();root.replaceChildren();}};
}
