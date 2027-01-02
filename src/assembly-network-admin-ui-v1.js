import {mountHardware} from "./canon-hardware.js";
import {mountPaper} from "./scan-originals-ui.js";
import {mountPrinterWindow} from "./printer-window.js";
import {mountCanon} from "./canon-ui.js";
import {mountOriginals} from "./controlcenter4-ui.js";
import {nativeProfileName} from "./profile-kind-v28.js?v=28.1";
import {byAssetName} from "./asset-name-order.js";
import {mountServiceConsole,validSmtpHost} from "./scanner-services.js?v=29.14.5";
import {mountMfcAdmin} from "./mfc-admin-ui-v1.js";
import {mountAssemblyStorage} from "./assembly-storage-ui-v1.js";
import {mountOutput} from "./windows-spool-ui-v1.js";
import {mountPrinterAdmin} from "./printer-admin-ui-v1.js";
import {createAssemblyAdminRegistry} from "./assembly-network-admin-v1.js?v=1.4.0";
import {mountBoxAdmin} from "./box-admin-ui-v1.js";
import {mountSwitchAdmin} from "./switch-admin-ui-v1.js?v=1.4.0";
import {mountRouterAdmin} from "./router-admin-ui-v1.js?v=1.4.0";
import {mountWifiAdmin} from "./wifi-admin-ui-v1.js?v=1.4.0";
import {mountSwitchAccessPolicy} from "./inter-vlan-policy-ui-v1.js?v=1.4.0";
export function mountAssemblyAdmin({root,assembly,commandId,mountIdentityLogin,permits,fixedAssetId=null}){
 const registry=createAssemblyAdminRegistry({assembly,commandId});
 const title=document.createElement("h2");title.textContent="Administration réseau";
 const picker=document.createElement("select");picker.name="admin-asset";picker.setAttribute("aria-label","Équipement à administrer");
 const host=document.createElement("div"),policy=document.createElement("div"),clients=document.createElement("section");root.replaceChildren(title,picker,host,policy,clients);picker.hidden=!!fixedAssetId;
 let mounted=[],selected="";
 const eligible=a=>(a.boxConfig||a.vlanConfig||a.routerConfig||a.wifiConfig||assembly.query({type:"print.status",targetId:a.id}).status==="ok");
 function mountPrint(a){
  const controls=document.createElement("div"),view=document.createElement("div");
  const source=document.createElement("select"),destination=document.createElement("select");
  source.name="print-source";destination.name="print-target-port";
  const label=(title,select)=>{const l=document.createElement("label");l.textContent=title+" ";l.append(select);return l;};
  if(!fixedAssetId)controls.append(label("Poste et interface source",source),label("Interface imprimante",destination));
  host.append(controls,view);
  const query=type=>assembly.query({type,targetId:a.id,...(type==="winprint.originals"?{thumbnails:true}:{})});
  const send=(type,params={},targetId=a.id)=>{
   if(type==="scan.smtp.configure"&&isCanon&&!validSmtpHost(params.host))
    return {success:false,message:"Nom de serveur ou adresse IPv4 non valide."};
   const r=assembly.dispatch({commandVersion:1,id:commandId(),type,targetId,params,expectedRevision:assembly.getSnapshot().revision});
   return r.status==="applied"?r.result:{success:false,code:r.code,message:r.message};
  };
  function refreshPorts(){
   if(fixedAssetId)return;
   const assets=registry.listAssets(),mapping=assembly.query({type:"network.projection"}).mapping;
   const sourceValue=source.value,targetValue=destination.value;
   const byId=new Map(assets.map(asset=>[asset.id,asset]));
   const options=mapping.filter(m=>m.assetId!==a.id&&!m.configurationDeferred&&["ethernet-rj45","ethernet-fibre","wifi"].includes(m.medium)&&assets.some(x=>x.id===m.assetId&&nativeProfileName(registry.getProfile(x.profileId))==="Ordinateur"))
    .sort((left,right)=>byAssetName(byId.get(left.assetId),byId.get(right.assetId))).map(m=>{
    const asset=assets.find(x=>x.id===m.assetId),port=asset.ports.find(p=>p.id===m.portId);
    return new Option(asset.name+" / "+(port?.name??m.portId),JSON.stringify([m.assetId,m.portId]));
   });
   source.replaceChildren(new Option("Choisir une interface",""),...options);
   source.value=options.some(o=>o.value===sourceValue)?sourceValue:"";
   const targets=mapping.filter(m=>m.assetId===a.id&&["ethernet-rj45","ethernet-fibre","wifi"].includes(m.medium)&&!m.configurationDeferred).map(m=>new Option(a.ports.find(p=>p.id===m.portId)?.name??m.portId,m.portId));
   destination.replaceChildren(new Option("Choisir une interface",""),...targets);
   destination.value=targets.some(o=>o.value===targetValue)?targetValue:targets.length===1?targets[0].value:"";
  }
  refreshPorts();
  const spool={deviceOnly:!!fixedAssetId,getStatus:()=>query("print.status").printer,getJobs:()=>query("print.jobs").jobs,getJournal:()=>query("print.journal").entries,
   submit:req=>{if(!source.value||!destination.value)return {success:false,message:"Choisir les interfaces réseau."};const [sourceAssetId,sourcePortId]=JSON.parse(source.value);return send("print.submit",{...req,sourceAssetId,sourcePortId,targetPortId:destination.value});},
   advance:()=>send("print.advance"),release:(jobId,pin)=>send("print.release",{jobId,pin}),retry:jobId=>send("print.retry",{jobId}),setEnabled:enabled=>send("print.setEnabled",{enabled})};
  const printRegistry={...registry,setAssetPrinterConsumables:(id,levels)=>send("print.setConsumables",{levels},id),updateAsset:(id,info)=>send("asset.update",{info},id)};
  const isCanon=query("winprint.canonState").status==="ok";
  const layout=fixedAssetId||isCanon?mountPrinterWindow({host,controls,view,registry,id:a.id,query,send}):null;
  title.hidden=!!layout;
  const output=document.createElement("section");if(!layout)controls.append(output);
  const tray=mountOutput({root:output,send,layout,read:()=>query("winprint.output")});
  const advanced=query("winprint.originals").status==="ok";
  let refreshOriginals=isCanon?()=>{}:(advanced?mountPaper:mountOriginals)(layout?.gestures??controls,query,send);
  const isScan=query("scan.attempts").status==="ok";
  let mountedPrint,usbSelector;
  if(isScan){
   let physical=layout?.gestures;
   if(physical&&isCanon){
    physical=document.createElement("div");
    physical.className="pw-original-usb";
    layout.gestures.append(physical);
   }
   const panel=query("winprint.canonState").status==="ok"?mountCanon({root:layout?.screen??controls,physical,assembly,scanner:a.id,query,send}):null;
   if(panel){
    const render=mountHardware({root:layout.gestures,asset:a,query,send,physical,showPanel:layout.showPanel});
    refreshOriginals=()=>{panel.refresh();render()};
   }
   usbSelector=document.createElement("select");usbSelector.name="scan-usb-space";(layout?.extra??controls).append(label("Support de numérisation",usbSelector));
   const refreshKeys=()=>{
    const old=usbSelector.value,keys=assembly.query({type:"storage.usb.list"}).spaces??[];
    usbSelector.replaceChildren(new Option("Choisir un support",""),...keys.map(k=>new Option(k.name,k.id)));
    usbSelector.value=keys.some(k=>k.id===old)?old:(keys.find(k=>k.mount?.assetId===a.id)?.id??(keys.length===1?keys[0].id:""));
   };
   refreshKeys();
   const storage={listReaders:id=>assembly.query({type:"storage.readers",targetId:id}).readers??[],listFiles:({assetId,letter})=>assembly.query({type:"storage.files",targetId:assetId,letter})};
   const sharedScan={
    getUsbSpaceId:()=>usbSelector.value,getStorage:()=>storage,
    getUsbKey:()=>assembly.query({type:"scan.usb",targetId:a.id,spaceId:usbSelector.value}).usb??{inserted:false,available:false,documents:[]},
    getAttempts:()=>query("scan.attempts").attempts??[],
    submit:req=>req.destination==="cloud"?send("scan.submit",{destination:"cloud",document:req.document,folderId:req.config.folderId}):req.destination==="smb"?send("scan.submit",{destination:"smb",document:req.document,path:req.config.path}):req.destination==="smtp"?send("scan.submit",{destination:"smtp",document:req.document,to:req.to}):req.spaceId?send("scan.submit",req):{success:false,message:"Choisir un support USB."},
    exportState:()=>{throw Error("Exporter le parc complet.");}
   };
   const mfcRegistry={...printRegistry,
    addAssetComponent:(id,kind,info={})=>send("component.add",{kind,info},id),
    removeAssetComponent:(id,kind,componentId)=>send("component.remove",{kind,componentId},id),
    updateAssetComponent:(id,kind,componentId,info)=>send("component.update",{kind,componentId,info},id)};
   const config=query("scan.smb.config");
   const sharedSmb=config.status==="ok"?{getConfig:()=>query("scan.smb.config").paths,configure:paths=>send("scan.smb.configure",{paths}),getSession:()=>query("scan.smb.status")}:undefined;
   const smbClient=sharedSmb?{
    authenticate:(credentials,paths,server)=>send("scan.smb.authenticate",{...credentials,server}),
    disconnect:()=>send("scan.smb.disconnect"),
    destinationStatus:()=>{const {paths,incident}=query("scan.smb.status");return {paths,incident};},
    destinations:()=>query("scan.smb.status").paths,
    getIdentity:()=>query("scan.smb.status").identity
   }:undefined;
   const smtp=query("scan.smtp.config");
   const sharedSmtp=smtp.status==="ok"?{getConfig:()=>query("scan.smtp.config").config,configure:config=>send("scan.smtp.configure",config)}:undefined;
   const cloudClient=query("cloud.status").status==="ok"?{authenticate:credentials=>send("cloud.authenticate",credentials),disconnect:()=>send("cloud.disconnect"),listFolders:()=>query("cloud.folders"),getIdentity:()=>query("cloud.status").identity}:undefined;
   if(isCanon){
    mountedPrint=mountServiceConsole({root:view,registry:mfcRegistry,id:a.id,spool,getAttempts:sharedScan.getAttempts,
     sharedSmb,sharedSmtp,smbClient,cloudClient,mountIdentityLogin,permits,
     cloudUrl:query("winprint.canonState").cloud?.url,showSheet:layout.registerSheet});
   }else mountedPrint=mountMfcAdmin({root:view,registry:mfcRegistry,mfcAssetId:a.id,sharedSpool:spool,sharedScan,sharedSmb,sharedSmtp,smbClient,cloudClient,sharedCloud:!!cloudClient,savedSmbConfig:config.status==="ok"?{paths:config.paths}:undefined,mountIdentityLogin});
   usbSelector.onchange=()=>mountedPrint.refresh();
   const usbRoot=document.createElement("section");let usbControls=null;
   if(!isCanon&&assembly.query({type:"storage.usb.list"}).spaces?.some(s=>s.reserve)&&a.ports.some(p=>p.type==="usb-a")){
    (layout?.storage??controls).append(usbRoot);
    usbControls=mountAssemblyStorage({root:usbRoot,assembly,commandId,fixedAssetId:a.id,controlsOnly:true,deviceOnly:!!layout,onMounted:spaceId=>{refreshKeys();usbSelector.value=spaceId;mountedPrint.refresh();},onRemoved:()=>{refreshKeys();mountedPrint.refresh();}});
   }
   layout?.start(mountedPrint.select);
  return {openHardware:layout?.openHardware,refresh(){layout?.refresh();tray.refresh();refreshOriginals();refreshPorts();refreshKeys();mountedPrint.refresh();},destroy(){layout?.destroy();panel?.destroy();usbControls?.destroy();mountedPrint.destroy();controls.remove();view.remove();}};
  }
  mountedPrint=mountPrinterAdmin({root:view,registry:printRegistry,printerAssetId:a.id,sharedSpool:spool,showJournal:true});
  layout?.start(mountedPrint.select);
  return {refresh(){layout?.refresh();tray.refresh();refreshOriginals();refreshPorts();mountedPrint.refresh();},destroy(){layout?.destroy();mountedPrint.destroy();controls.remove();view.remove();}};
 }
 let opening=false,pendingRefresh=false;
 function open(){
  if(opening)return;
  const requested=picker.value;opening=true;
  const previous=mounted;mounted=[];selected=requested;
  try{
  for(const m of previous)m?.destroy?.();host.replaceChildren();policy.replaceChildren();
  picker.value=requested;
  const a=registry.getAsset(selected);if(!a||!eligible(a))return;
  const options={root:host,registry,assetId:a.id};
  if(a.boxConfig)mounted.push(mountBoxAdmin(options));
  else if(a.routerConfig)mounted.push(mountRouterAdmin({...options,includeWanServices:true}));
  else if(a.wifiConfig)mounted.push(mountWifiAdmin({...options,managementDhcp:true,requestManagementDhcp:registry.requestManagementDhcp}));
  else if(a.printerConsumables)mounted.push(mountPrint(a));
  else if(a.vlanConfig){mounted.push(mountSwitchAdmin({...options,requestManagementDhcp:registry.requestManagementDhcp}));if(a.networkCapabilities.includes("inter-vlan-routing"))mounted.push(mountSwitchAccessPolicy({root:policy,registry,switchId:a.id}));}
  }finally{opening=false;if(pendingRefresh){pendingRefresh=false;refresh();for(const m of mounted)m?.refresh?.();}}
 }
 function refreshClients(){
  clients.replaceChildren();
  const ap=registry.getAsset(selected);
  if(!ap?.wifiConfig||ap.boxConfig)return;
  const heading=document.createElement("h3");heading.textContent="Clients Wi-Fi associés";clients.append(heading);
  const list=document.createElement("ul");
  for(const a of registry.listAssets())for(const p of a.ports.filter(p=>p.type==="wifi")){
   const x=assembly.query({type:"network.wifi.association",targetId:a.id,portId:p.id});
   if(!x.success||x.apId!==ap.id)continue;
   const item=document.createElement("li");item.textContent=a.name+" · "+x.ssid+" · "+x.band+" GHz";list.append(item);
  }
  if(!list.children.length){const p=document.createElement("p");p.textContent="Aucun client associé.";clients.append(p);}else clients.append(list);
 }
 function refresh(){
  const assets=registry.listAssets().filter(a=>eligible(a)&&(!fixedAssetId||a.id===fixedAssetId)).sort(byAssetName),old=selected;
  picker.replaceChildren(new Option("Choisir un équipement",""),...assets.map(a=>new Option(a.name,a.id)));
  picker.value=assets.some(a=>a.id===old)?old:"";
  if(old!==picker.value)open();refreshClients();
 }
 picker.onchange=()=>{open();refreshClients();};
 const unsub=assembly.subscribe(event=>{
  // Une reconstruction RAID ne modifie aucun contrôle réseau ou de numérisation.
  if(event.type==="storage.raid.rebuild.tick")return;
  if(opening){pendingRefresh=true;return;}
  refresh();
  const current=registry.getAsset(selected);
  const wanChanged=event.type.startsWith("cable.")||event.type.startsWith("network.dhcp.")||
   (event.targetId===selected&&["asset.update","network.ipv4.set","network.admin.configure"].includes(event.type));
  if(event.type==="simulation.advanceTime"||current?.printerConsumables||(current?.routerConfig||current?.boxConfig)&&wanChanged){
   for(const ui of mounted)(ui.refresh??ui.render)?.();
  }
 });refresh();if(fixedAssetId){picker.value=fixedAssetId;open();refreshClients();}
 return {openHardware(id=selected){return id===selected&&mounted.some(m=>m?.openHardware?.()===true);},async canLeave(){for(const m of mounted)if(m?.canLeave&&!await m.canLeave())return false;return true;},selectPort(id){return mounted.some(m=>m?.selectPort?.(id)===true);},selectAsset(id){if(!Array.from(picker.options).some(o=>o.value===id))return false;if(selected!==id){picker.value=id;open();refreshClients();}return true;},destroy(){unsub();for(const m of mounted)m?.destroy?.();root.replaceChildren();}};
}
