import {mountAssemblyStorage} from "../src/assembly-storage-ui-v1.js?v=1.4.8";
import {createAssetRegistry,installDesktopProfile,installScreenProfile,installMonochromePrinterProfile,installColorMfcProfile} from "../src/asset-profiles.js?v=1.4.8";
import {createAssembly} from "../src/assembly-v1.js?v=1.4.8";
import {mountAssemblyCabling} from "../src/assembly-cabling-ui-v1.js?v=1.4.8";
import {mountParkView} from "../src/assembly-park-ui-v1.js?v=1.4.8";
import {mountAssemblyNetwork} from "../src/assembly-network-ui-v1.js?v=1.4.8";
import {mountAssemblyAdmin} from "../src/assembly-network-admin-ui-v1.js?v=1.4.8";
import {createWifiAccessPoint} from "../src/wifi-ap-v1.js?v=1.4.8";
import {mountAssemblyServices} from "../src/assembly-services-ui-v1.js?v=1.4.8";
import {createRouter,configureRouterPort} from "../src/router-interfaces-v1.js?v=1.4.8";
import {configureRouterDhcp} from "../src/router-dhcp-service-v1.js?v=1.4.8";
const registry=createAssetRegistry();const desktop=installDesktopProfile(registry);installScreenProfile(registry);
const ethernet=registry.addPortGroup(desktop.profile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1,digits:1});
if(!ethernet.success)throw Error(ethernet.message);
const wifi=registry.addPortGroup(desktop.profile.id,{type:"wifi",prefix:"WIFI",start:1,count:1,digits:1});if(!wifi.success)throw Error(wifi.message);
const usbMode=new URLSearchParams(location.search).get("usb")==="1";
if(usbMode){const u=registry.addPortGroup(desktop.profile.id,{type:"usb-a",prefix:"USB",start:1,count:1});if(!u.success)throw Error(u.message);}
const office=registry.createPlace({name:"Bureau"}).place;registry.createPlace({name:"Réserve"});
const pc=registry.createAsset(registry.listProfiles().find(p=>p.name==="Ordinateur").id,{name:"PC01"}).asset;
registry.moveAssetToPlace(pc.id,office.id);
// Banc A2.3 : équipements préconfigurés, câblage laissé à l'utilisateur.
const must=r=>{if(!r.success)throw Error(JSON.stringify(r));return r;};
const router=must(createRouter(registry,{name:"RTR-DHCP",ports:4})).asset;
must(configureRouterPort(registry,router.id,router.ports[1].id,{role:"lan",mode:"static",address:"192.168.10.1",prefix:24}));
must(configureRouterDhcp(registry,router.id,{enabled:true,pools:[{id:"lan",portId:router.ports[1].id,start:"192.168.10.100",end:"192.168.10.110",prefix:24,gateway:"192.168.10.1",dns:[],leaseSeconds:600}]}));
const dp=must(registry.createProfile("Serveur DNS")).profile;
must(registry.addPortGroup(dp.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
must(registry.setProfileNetworkCapability(dp.id,"dns-server",true));
const dns=must(registry.createAsset(dp.id,{name:"SRV-DNS"})).asset;
must(registry.setAssetInterfaceIpv4(dns.id,dns.ports[0].id,{mode:"static",status:"disconnected",address:"192.168.20.2",prefix:24,gateway:null,dns:[]}));
must(registry.setAssetDnsServerConfig(dns.id,{assetId:dns.id,enabled:true,zones:[{domain:"atelier.test",records:[{name:"host.atelier.test",type:"A",value:"192.168.20.10",ttl:120}]}]}));
const swp=must(registry.createProfile("Switch L3")).profile;
must(registry.addPortGroup(swp.id,{type:"ethernet-rj45",prefix:"GE",start:1,count:8}));
for(const c of ["ethernet-switching","vlan","inter-vlan-routing","ip-helper","dhcp-server"])must(registry.setProfileNetworkCapability(swp.id,c,true));
must(registry.createAsset(swp.id,{name:"SW-L3"}));must(createWifiAccessPoint(registry,{name:"AP01"}));
if(new URLSearchParams(location.search).get("box")==="1")must(registry.createBoxComposite("BOX01"));
if(new URLSearchParams(location.search).get("print")==="1"){
 const pc2=must(registry.createAsset(pc.profileId,{name:"PC02"})).asset;
 const imp=must(registry.createAsset(installMonochromePrinterProfile(registry).profile.id,{name:"IMP01"})).asset;
 const mfc=must(registry.createAsset(installColorMfcProfile(registry).profile.id,{name:"MFC01"})).asset;
 const simple=must(registry.createProfile("Switch simple")).profile;
 must(registry.addPortGroup(simple.id,{type:"ethernet-rj45",prefix:"P",start:1,count:4}));
 must(registry.setProfileNetworkCapability(simple.id,"ethernet-switching",true));
 const sw=must(registry.createAsset(simple.id,{name:"SW-PRINT"})).asset;
 [pc,pc2,imp,mfc].forEach((a,i)=>{
  const port=a.ports.find(p=>p.type==="ethernet-rj45");
  must(registry.setAssetInterfaceIpv4(a.id,port.id,{mode:"static",status:"connected",address:"192.168.10."+(10+i),prefix:24,gateway:null,dns:[]}));
  const wire=must(registry.createCable()).cable;must(registry.connectCableEnd(wire.id,0,port.id));must(registry.connectCableEnd(wire.id,1,sw.ports[i].id));
 });
}
if(usbMode){
 must(registry.createAsset(pc.profileId,{name:"PC02"}));
 const m=must(installColorMfcProfile(registry)).profile;
 must(registry.addPortGroup(m.id,{type:"usb-a",prefix:"USB",start:1,count:1}));
 must(registry.createAsset(m.id,{name:"MFC01"}));must(registry.createAsset(m.id,{name:"MFC02"}));
 const disk=must(registry.addAssetComponent(pc.id,"disk",{type:"SSD NVMe",capaciteGo:1000})).component;
 const v=must(registry.applyStorageLayout(pc.id,"create",{supportId:disk.id,startMB:0,name:"Volume local",capacity:1,unit:"Go"})).volume;
 must(registry.setVolumeReader(pc.id,v.id,"D"));
}
const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:usbMode?"a3-usb":"a1-park",scenarioVersion:"1.0.0",registry:registry.exportState(),...(usbMode?{storage:{spaces:[{id:"usb-1",name:"Clé USB",type:"usb",files:["rapport.pdf"]}]}}:{})};
let assembly=createAssembly({scenario}),views=[],seq=0;
const commandId=()=> "park-"+(++seq);
function mount(){
 for(const v of views)v.destroy();
 views=[["inventory","inventory"],["places","places"]].map(([id,mode])=>mountParkView({root:document.getElementById(id),assembly,mode,commandId}));
 views.push(mountAssemblyAdmin({root:document.getElementById("admin"),assembly,commandId}));
 views.push(mountAssemblyNetwork({root:document.getElementById("network"),assembly,commandId}));
 views.push(mountAssemblyServices({root:document.getElementById("services"),assembly,commandId}));
 const storageRoot=document.getElementById("storage");storageRoot.hidden=!usbMode;
 if(usbMode)views.push(mountAssemblyStorage({root:storageRoot,assembly,commandId}));
 views.push(mountAssemblyCabling({root:document.getElementById("cabling"),assembly,commandId}));
}
mount();
const status=document.getElementById("save-status"),file=document.getElementById("restore-file");
function message(text,success){status.textContent=text;status.dataset.success=String(success);}
document.getElementById("save").onclick=()=>{
 const state=assembly.exportState(),blob=new Blob([JSON.stringify(state,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob);
 const a=document.createElement("a");a.href=url;a.download="parc-a2.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 message("Export JSON préparé.",true);
};
file.onchange=async()=>{
 const selected=file.files[0];file.value="";if(!selected)return;
 const previous=assembly;
 try{
  const candidate=createAssembly({scenario,savedState:JSON.parse(await selected.text())});
  if(assembly!==previous)throw Error("Le parc a changé pendant la lecture.");
  if(!window.confirm("Remplacer le parc courant par cette sauvegarde ?")){message("Restauration annulée.",false);return;}
  // Reprendre le compteur sans réutiliser les identifiants présents dans la sauvegarde.
  seq=Math.max(seq,...candidate.exportState().appliedCommandIds.filter(id=>/^park-[0-9]+$/.test(id)).map(id=>Number(id.slice(5))).filter(Number.isSafeInteger));
  assembly=candidate;mount();message("Restauration réussie.",true);
 }catch(e){message("Restauration refusée : "+e.message,false);}
};
