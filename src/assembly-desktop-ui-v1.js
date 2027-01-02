import {mountScanFiles} from "./canon-ui.js";
import {mountControlCenter} from "./controlcenter4-ui.js";
import {mountSpool,mountDocument} from "./windows-spool-ui-v1.js";
import {mountWindowsPrinters} from "./windows-printers-ui-v1.js";
import {desktopFrame,qualified} from "./assembly-identity-session-ui-v1.js";
/* A4.1 : montage du bureau commun sur un actif réel, sans autorité locale. */
import "./windows-c2.js?v=29.14.2";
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
 const networkApp={id:"network-command",label:"Invite de commandes",icon:"command",mount:args=>mountAssemblyWindowsNetwork({...args,animatePing:true})};
 const scannerApp={id:"ip-scanner",label:"Advanced IP Scanner",icon:"ip-scanner",mount:args=>mountAssemblyIpScanner({...args,openWeb:(ip,port)=>{
  desktop.openHosted("web-browser","Navigateur Web");
  desktop.hostedWindows.get("web-browser")?.view?.navigate?.(ip,port);
 }})};
 const apps=[...applications];
 const vpnApp={id:"vpn-client",label:"Client VPN",icon:"vpn",mount:mountAssemblyVpnClient};
 const webApp={id:"web-browser",label:"Navigateur Web",icon:"chrome",mount:mountAssemblyWebBrowser};
 for(const app of [networkApp,scannerApp,vpnApp,webApp])if(!apps.some(a=>a.id===app.id))apps.push(app);
 const appMap=new Map(apps.map(a=>[a.id,a]));
 const storage={listReaders:id=>assembly.query({type:"storage.readers",targetId:id}).readers??[],listFiles:({assetId,letter})=>assembly.query({type:"storage.files",targetId:assetId,letter})};
 let desktop=null,signature=null,session=null,sessionView=null;
 const surface=doc.createElement('div'),sessionRoot=doc.createElement('div');root.replaceChildren();if(identityEnabled&&!fixedSessionId)root.append(sessionRoot);root.append(surface);
 const panel=root.closest('.r2-admin-content')
 const inPanel=panel && root.matches('[data-computer-admin-panel="desktop"]')
 function fitDesktop(){
  const area=surface.querySelector('.c2win-desktop')
  if(!area||(!identityEnabled&&!inPanel))return
  const top=area.getBoundingClientRect().top
  if(inPanel){
   if(!panel.clientHeight||!area.getClientRects().length)return
   // Mesurer la place sous les onglets et la session, indépendamment du défilement.
   const offset=top-panel.getBoundingClientRect().top-panel.clientTop+panel.scrollTop
   const padding=parseFloat(doc.defaultView.getComputedStyle(panel).paddingBottom)||0
   area.style.height=Math.max(260,Math.floor(panel.clientHeight-offset-padding))+'px'
   return
  }
  const bottom=doc.defaultView.innerHeight
  const room=panel?Math.max(150,Math.min(panel.clientHeight,bottom)-52):Math.max(150,Math.floor(bottom-Math.max(0,top)))
  area.style.maxHeight=room+'px'
 }
 const fit=new ResizeObserver(fitDesktop)
 if(identityEnabled||inPanel){if(panel)fit.observe(panel);fit.observe(sessionRoot);fit.observe(root);fit.observe(surface);doc.defaultView.addEventListener('resize',fitDesktop)}
 let fileToPrint=null;
 function openApplication(id,host){
  if(id==="scan-files"&&!appMap.has(id))return mountScanFiles({root:host,assembly,assetId,commandId,session,remote});
  if(id==="controlcenter4"&&!appMap.has(id))return mountControlCenter({root:host,assembly,assetId,commandId,remote,close:()=>desktop.close(id)});
  if(id==="windows-document"&&fileToPrint)return mountDocument({root:host,assembly,assetId,commandId,...fileToPrint,
   close:()=>desktop.close(id),show:n=>desktop.openHosted("print-queue-"+n,"File d’impression")});
  if(!appMap.has(id)&&(id==="services"||id==="run"||id.startsWith("print-queue-")))
   return mountSpool({root:host,assembly,assetId,commandId,kind:id.startsWith("print-queue-")?"queue":id,
    initialId:Number(id.split("-").at(-1)),open:action=>{desktop.close(id);if(action==="services")desktop.openApp(action)}});
  if(id==="explorer"&&identityEnabled)
   {
    fitDesktop()
    if(panel){
     const delta=surface.getBoundingClientRect().top-panel.getBoundingClientRect().top
     if(delta>0)panel.scrollTop+=delta
    }
    const view=mountIdentityExplorer({root:host,assembly,assetId,session,commandId,remote});
    const detach=desktopFrame(host,assembly,assetId,session);
    return {destroy(){detach();view.destroy()}};
   }
  if(id==="explorer"){
   const readers=doc.createElement("div"),files=doc.createElement("div");
   const explorerRoot=doc.createElement("div");explorerRoot.className="r2-usb-reader";readers.dataset.usbReaders="";files.dataset.usbFiles="";explorerRoot.append(readers,files);host.append(explorerRoot);const identityRoot=doc.createElement("div");if(identityEnabled)host.append(identityRoot);
   const explorer=createReaderExplorer({getStorage:()=>storage,assetId});
   const refresh=()=>{
    // La sélection et la version correspondent au même instant que la liste affichée.
    const snapshot=explorer.snapshot(),letter=snapshot.selected;
    const spaceId=snapshot.readers.find(r=>r.letter===letter)?.spaceId;
    renderReaderExplorer({explorer:{select:explorer.select,snapshot:()=>snapshot},readersRoot:readers,filesRoot:files,showLetters:true,onChange:refresh,
    onPrint:environment!=="windows-server"&&asset()?.values?.type_ordinateur!=="Serveur"&&assembly.query({type:"winprint.state",targetId:assetId}).state?.devices.length?
     name=>{
      const {version,documentRef}=snapshot.files?.versions?.find(v=>v.name===name)??{};
      fileToPrint={name,source:{letter,spaceId,version,documentRef}};
      desktop.close("windows-document");desktop.openHosted("windows-document","Imprimer");
     }:null,onWrite:(!identityEnabled||session)?(letter,file)=>assembly.dispatch({commandVersion:1,id:commandId(),type:"storage.file.write",targetId:assetId,params:{letter,file},expectedRevision:assembly.getSnapshot().revision}):null});
   };
   const usbRoot=doc.createElement("div");
   const hasUsb=asset()?.ports.some(p=>p.type==="usb-a")&&assembly.query({type:"storage.usb.list"}).spaces?.some(s=>s.reserve);
   let usbView=null;
   if(hasUsb&&remote){
    const reason=doc.createElement("p");
    reason.textContent="En prise en main distante, le branchement et l’éjection des clés USB nécessitent une intervention sur place.";
    host.insertBefore(reason,explorerRoot);
   }
   if(hasUsb&&!remote&&(!identityEnabled||session)){
    host.insertBefore(usbRoot,explorerRoot);
    usbView=mountAssemblyStorage({root:usbRoot,assembly,commandId,fixedAssetId:assetId,controlsOnly:true,onMounted:spaceId=>{explorer.openUsb(spaceId);refresh();},onRemoved:refresh});
   }
   const unsub=assembly.subscribe(event=>{if(event?.type!=="storage.raid.rebuild.tick")refresh();});refresh();
   const identityView=identityEnabled?mountIdentityExplorer({root:identityRoot,assembly,assetId,session,commandId}):null;
   return {destroy(){unsub();usbView?.destroy();identityView?.destroy();host.replaceChildren();}};
  }
  if((id==="settings"||id==="winprint")&&environment!=="windows-server"&&asset()?.values?.type_ordinateur!=="Serveur"&&!appMap.has(id))
   return mountWindowsPrinters({root:host,assembly,assetId,commandId,openQueue:n=>desktop.openHosted("print-queue-"+n,"File d’impression")});
  const app=appMap.get(id);
  if(app)return app.mount({root:host,assembly,assetId,session,commandId,remote});
  host.textContent="Fonction non disponible dans ce scénario.";
  return null;
 }
 function refresh(){
  if(fixedSessionId){
   const q=request=>assembly.query({type:"identity.query",request});
   const current=q({type:"session.list",machineId:assetId}).data?.items?.find(s=>s.id===fixedSessionId&&s.active);
   const account=q({type:"account.list"}).data?.items?.find(a=>a.id===current?.accountId);
   session=current&&account?.enabled&&!account.locked?{...current,label:qualified(assembly,assetId,account)}:null;
  }
  const a=asset(),next=JSON.stringify(a?[a.name,a.status,a.poweredOn!==false,session?.id,session?.label]:null);
  if(next===signature)return;
  signature=next;desktop?.destroy();desktop=null;
  if(!a||a.status!=="En service"||a.poweredOn===false||(fixedSessionId&&!session)){surface.textContent=!a?"Poste indisponible.":a.poweredOn===false?"Équipement éteint.":fixedSessionId&&!session?"Session indisponible.":a.name+" : "+a.status;return;}
  const entries=apps.map(({id,label,icon})=>({id,label,icon}));
  if(environment!=="windows-server"&&a.values?.type_ordinateur!=="Serveur"&&!appMap.has("winprint"))
   entries.push({id:"winprint",label:"Imprimantes et scanners",icon:"settings"});
  if(environment!=="windows-server"&&a.values?.type_ordinateur!=="Serveur"){
   if(!appMap.has("controlcenter4")&&assembly.query({type:"winprint.ccState",targetId:assetId}).items?.length)entries.push({id:"controlcenter4",label:"ControlCenter4",icon:"ip-scanner"});
   if(!remote&&!appMap.has("scan-files")&&(assembly.query({type:"winprint.canonFiles",targetId:assetId}).enabled||entries.some(e=>e.id==="controlcenter4")))entries.push({id:"scan-files",label:"Numérisations",icon:"explorer"});
   if(!appMap.has("services"))entries.push({id:"services",label:"Services",icon:"settings"});
   if(!appMap.has("run"))entries.push({id:"run",label:"Exécuter",icon:"command"});
  }
  desktop=new window.C2Windows11(surface,{computer:a.name,apps:entries,host:{osLabel:environment==="windows-server"||a.values?.type_ordinateur==="Serveur"?"Windows Server":"Windows 11",modeLabel:remote?"PRISE EN MAIN À DISTANCE":"POSTE DE TRAVAIL",status:session?.label? a.status+" · "+session.label:a.status,openApplication}});
 }
 if(identityEnabled&&!fixedSessionId)sessionView=mountAssemblyIdentitySession({root:sessionRoot,assembly,assetId,commandId,onSession:value=>{session=value;refresh();}});
 function runMenu(e){
  if(!desktop||!e.target.closest('[data-c2="start"]')||!desktop.app("run"))return;
  e.preventDefault();
  const menu=doc.createElement("div");menu.className="c2win-start";
  const run=doc.createElement("button");run.type="button";run.textContent="Exécuter";run.dataset.app="run";
  menu.append(run);surface.querySelector(".c2win-desktop").append(menu);
  menu.addEventListener("focusout",()=>queueMicrotask(()=>menu.remove()),{once:true});run.focus();
  run.onkeydown=e=>{if(e.key==="Escape")menu.remove()};
  run.onclick=e=>{e.stopPropagation();menu.remove();desktop.openApp("run")};
 }
 surface.addEventListener("contextmenu",runMenu);
 const unsubscribe=assembly.subscribe(refresh);refresh();
 return {destroy(){surface.removeEventListener("contextmenu",runMenu);fit.disconnect();doc.defaultView.removeEventListener("resize",fitDesktop);unsubscribe();sessionView?.destroy();desktop?.destroy();root.replaceChildren();}};
}
