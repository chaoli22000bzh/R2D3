import {nativeProfileName,retainFamily} from "./profile-kind-v28.js?v=28.1";
import {validSiteVpnStorage,validRemoteVpnStorage,validSiteVpnMutation} from "./vpn-site-config-v1.js";
import {allocateInternetDomain,internetAddressPlan,internetPool,validInternetDomain} from "./internet-addressing-v1.js";
import {createEngine,validDnsConfig,validDhcpExclusions,dhcpExcluded} from "./r2d3-core.js";
import {defaultWifiRadios,validWifiRadios} from "./wifi-radio-config-v1.js";
import {capacityMB,analyzeLayout,changeLayout,diskSupports,validateDiskLayout} from "./storage-layout-v2.js";
import {inspectAssetRaid} from "./raid-r2d3-adapter.js";
import {allocateInterfaceMac,normalizeInterfaceMac} from "./mac-address-v1.js";
/* R2D3 : profils descriptifs R2, sans simulation de protocoles. */
const clone=x=>JSON.parse(JSON.stringify(x));
const trim=x=>String(x??"").trim();
const result=(success,code,message,extra={})=>({success,code,message,...extra});
const types=["text","number","boolean","select","date"];
const common=["name","manufacturer","model","serialNumber","status","location","reservable"];
const validPrinterLevel=n=>Number.isInteger(n)&&n>=0&&n<=100;
const printerProfiles=["Imprimante laser monochrome","Imprimante laser couleur","Photocopieur multifonction laser couleur"];
const validPrinterConsumables=(c,color=false)=>!!c&&validPrinterLevel(c.toner)&&validPrinterLevel(c.drum)&&(!color||["cyan","magenta","yellow"].every(k=>validPrinterLevel(c[k])));
// Capacités métier connues. Les champs descriptifs ne déclenchent jamais une simulation.
const supportedNetworkCapabilities=["ethernet-switching","vlan","inter-vlan-routing","ip-helper","dhcp-server","dns-server","ipv4-router","wifi-ap","box-internet"];
const wifiDefault=a=>({assetId:a.id,enabled:true,radios:defaultWifiRadios(),ssids:[{id:"ssid-1",name:"WIFI-01",enabled:true,security:"open",password:"",bands:["2.4","5"],clientIsolation:false}]});
const validWifiConfig=(a,c)=>!!a.networkCapabilities?.includes("wifi-ap")&&c?.assetId===a.id&&typeof c.enabled==="boolean"&&(c.radios===undefined||validWifiRadios(c.radios))&&a.ports.some(p=>["ethernet-rj45","ethernet-fibre"].includes(p.type))&&a.ports.some(p=>p.type==="wifi")&&Array.isArray(c.ssids)&&new Set(c.ssids.map(x=>x.id)).size===c.ssids.length&&c.ssids.every(x=>typeof x.id==="string"&&x.id.length>0&&typeof x.name==="string"&&x.name.length>=1&&x.name.length<=32&&typeof x.enabled==="boolean"&&["open","wpa2-personal","wpa3-personal","wpa2-wpa3-personal"].includes(x.security)&&typeof x.password==="string"&&(x.security==="open"?x.password==="":x.password===""||x.password.length>=8&&x.password.length<=63)&&typeof x.clientIsolation==="boolean"&&(x.vlanNumber===undefined||x.vlanNumber===null||Number.isInteger(x.vlanNumber)&&x.vlanNumber>=1&&x.vlanNumber<=4094)&&Array.isArray(x.bands)&&x.bands.length>0&&new Set(x.bands).size===x.bands.length&&x.bands.every(b=>["2.4","5","6"].includes(b))&&(!x.bands.includes("6")||x.security==="wpa3-personal"));
const empty=v=>v===undefined||v===null||v==="";
const routerPorts=a=>a.ports.filter(p=>p.type==="ethernet-rj45"||p.type==="ethernet-fibre");
const routerIpv4=v=>typeof v==="string"&&/^\d{1,3}(\.\d{1,3}){3}$/.test(v)&&v.split(".").every(x=>Number(x)<=255);
const routerDefaults=a=>({assetId:a.id,patRules:[],interfaces:Object.fromEntries(routerPorts(a).map((p,i)=>[p.id,{role:i===0?"wan":"lan",mode:"dhcp",address:"",prefix:null,gateway:"",respondToPing:i!==0}]))});
const validPatRules=(a,c)=>c.patRules===undefined||(Array.isArray(c.patRules)&&new Set(c.patRules.map(r=>r.id)).size===c.patRules.length&&c.patRules.every(r=>r&&typeof r.id==="string"&&r.id.length>0&&typeof r.wanPortId==="string"&&a.ports.some(p=>p.id===r.wanPortId)&&c.interfaces?.[r.wanPortId]?.role==="wan"&&["tcp","udp"].includes(r.protocol)&&Number.isInteger(r.externalPort)&&r.externalPort>=1&&r.externalPort<=65535&&routerIpv4(r.internalAddress)&&Number.isInteger(r.internalPort)&&r.internalPort>=1&&r.internalPort<=65535&&typeof r.enabled==="boolean")&&new Set(c.patRules.map(r=>r.wanPortId+":"+r.protocol+":"+r.externalPort)).size===c.patRules.length);
const routerValid=(a,c)=>!!c&&c.assetId===a.id&&validPatRules(a,c)&&validSiteVpnStorage(c)&&validRemoteVpnStorage(c)&&c.interfaces&&typeof c.interfaces==="object"&&!Array.isArray(c.interfaces)&&Object.keys(c.interfaces).length===routerPorts(a).length&&routerPorts(a).every(p=>{
 const i=c.interfaces[p.id];return !!i&&["wan","lan","dmz"].includes(i.role)&&["dhcp","static"].includes(i.mode)&&typeof i.respondToPing==="boolean"&&(i.dns===undefined||Array.isArray(i.dns)&&i.dns.length<=2&&i.dns.every(routerIpv4))&&(i.mode==="dhcp"?(i.address===""&&i.prefix===null&&i.gateway===""):(routerIpv4(i.address)&&Number.isInteger(i.prefix)&&i.prefix>=0&&i.prefix<=32&&(i.gateway===""||routerIpv4(i.gateway))));
});
function validBoxLan(asset,lan){
 if(!lan||!routerIpv4(lan.address)||!Number.isInteger(lan.prefix)||lan.prefix<1||lan.prefix>30||
    typeof lan.dhcpEnabled!=="boolean"||!Array.isArray(lan.pools)||lan.pools.length>1)return false;
 if(lan.pools.length===0)return true;
 const p=lan.pools[0],port=asset.boxConfig?.components?.router?.lanPortId;
 const int=x=>x.split(".").reduce((n,o)=>(n*256+Number(o))>>>0,0);
 const subnet=(x,prefix)=>(int(x)&((0xffffffff<<(32-prefix))>>>0))>>>0;
 return !!p&&p.portId===port&&typeof p.id==="string"&&p.id.length>0&&
   routerIpv4(p.start)&&routerIpv4(p.end)&&(p.gateway==null||p.gateway===lan.address)&&
   p.prefix===lan.prefix&&int(p.start)<=int(p.end)&&
   subnet(p.start,p.prefix)===subnet(p.end,p.prefix)&&
   subnet(p.start,p.prefix)===subnet(lan.address,lan.prefix)&&
   Number.isInteger(p.leaseSeconds)&&p.leaseSeconds>=60&&p.leaseSeconds<=2592000&&
   Array.isArray(p.dns??[])&&(p.dns??[]).length<=2&&(p.dns??[]).every(routerIpv4);
}
/* WAN IPv4 de la box : configuration seulement, pas un bail DHCP fictif. */
const defaultBoxWan=()=>({mode:"dhcp",address:"",prefix:null,gateway:"",dns:[]});
// Le moteur DHCP est identique dans le registre autonome et dans le parc assemblé.
function initialBoxWan(domain){
 const pool=internetPool(domain);
 const engine=createEngine({format:"r2d3-scenario",schemaVersion:1,scenarioId:"box-wan-init",scenarioVersion:"1",
  capabilities:{network:true},objects:[
   {id:"box",kind:"network-interface",name:"Box WAN",ports:[{id:"wan",type:"rj45"}],
    config:{ipv4:{mode:"dhcp",interfaceId:"wan",address:null,prefix:null,lease:null}}},
   {id:"internet",kind:"dhcp-server",name:"Internet",ports:[{id:"access",type:"rj45"}],
    config:{dhcpPools:[pool],dhcpEnabled:true}}
  ],links:[{id:"implicit-access",connected:true,endpoints:[{objectId:"box",portId:"wan"},{objectId:"internet",portId:"access"}]}]});
 const result=engine.dispatch({commandVersion:1,id:"initial",type:"dhcp.request",targetId:"box",
  params:{serverId:"internet",poolId:pool.id}});
 if(result.status!=="applied")throw Error("Attribution initiale WAN refusée");
 const ip=engine.exportState().objectsById.box.config;
 return {address:ip.ipv4.address,prefix:ip.ipv4.prefix,gateway:ip.networkOptions.gateway,dns:ip.networkOptions.dns,source:"internet-simule"};
}
function effectiveBoxWan(config){
 if(config.wan.mode==="static")return {...clone(config.wan),source:"statique"};
 return config.wanDhcpLease?clone(config.wanDhcpLease):null;
}
function validBoxWan(wan){
 if(!wan||!["dhcp","static"].includes(wan.mode)||!Array.isArray(wan.dns)||
    wan.dns.length>2||wan.dns.some(x=>!routerIpv4(x)))return false;
 if(wan.mode==="dhcp")return wan.address===""&&wan.prefix===null&&wan.gateway===""&&wan.dns.length===0;
 return routerIpv4(wan.address)&&Number.isInteger(wan.prefix)&&wan.prefix>=1&&wan.prefix<=30&&
    (wan.gateway===""||routerIpv4(wan.gateway));
}
function validBoxWifi(asset,wifi){
 if(!wifi||typeof wifi.enabled!=="boolean"||!validWifiRadios(wifi.radios)||
    !Array.isArray(wifi.ssids))return false;
 return validWifiConfig({...asset,networkCapabilities:["wifi-ap"]},{
  ...wifi,assetId:asset.id,ssids:wifi.ssids.map(ssid=>({...ssid,vlanNumber:undefined}))})&&
  wifi.ssids.every(ssid=>ssid.vlanNumber===undefined);
}
export const internetId="archir:internet";
const internetPlug={"ethernet-rj45":"rj45-male","ethernet-fibre":"lc-plug"};
const cableConnectors=[
 "rj45-male","rj45-female","usb-a-plug","usb-a-socket",
 "usb-b-plug","usb-b-socket","usb-c-plug","usb-c-socket",
 "hdmi-plug","hdmi-socket","vga-male","vga-female",
 "dvi-male","dvi-female","displayport-plug","displayport-socket",
 "mini-displayport-plug","mini-displayport-socket",
 "db9-male","db9-female","db25-male","db25-female",
 "lc-plug","lc-socket","sc-plug","sc-socket"
];
const connectorInfo=code=>{
 const suffix=code?.match(/-(male|female|plug|socket)$/)?.[1];
 return suffix?{family:code.slice(0,-suffix.length-1),gender:suffix}:null;
};
const isCompatible=(cableEnd,portEnd)=>{
 const a=connectorInfo(cableEnd),b=connectorInfo(portEnd);
 return !!a&&!!b&&a.family===b.family&&(
 (a.gender==="male"&&b.gender==="female")||
 (a.gender==="female"&&b.gender==="male")||
 (a.gender==="plug"&&b.gender==="socket")||
 (a.gender==="socket"&&b.gender==="plug")
 );
};
/* Adresse IPv4 portée par une interface réseau, jamais par la catégorie de matériel.
   Les valeurs DHCP sont issues du Core via les adaptateurs réseau partagés. */
const ipv4Address=v=>typeof v==="string"&&/^\d{1,3}(\.\d{1,3}){3}$/.test(v)&&v.split(".").every(o=>Number(o)<=255);
const clientNetworkTypes=["ethernet-rj45","ethernet-fibre","wifi","cellular"];
const blankDhcp=()=>({mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]});
const ipv4InterfaceValid=(v,ports)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.entries(v).every(([portId,c])=>
 ports.some(p=>p.id===portId&&clientNetworkTypes.includes(p.type))&&c&&
 ["dhcp","static"].includes(c.mode)&&["connected","disconnected"].includes(c.status)&&
 ((c.mode==="dhcp"&&c.address===null&&c.prefix===null&&c.gateway===null)||
  (ipv4Address(c.address)&&Number.isInteger(c.prefix)&&c.prefix>=1&&c.prefix<=32&&
   (c.gateway===null||ipv4Address(c.gateway))))&&Array.isArray(c.dns)&&c.dns.length<=2&&
 c.dns.every(ipv4Address));

// Paramètres d'association enregistrés par interface cliente Wi-Fi.
// Aucune borne ni serveur DHCP n'est créé implicitement.
const validClientWifi=(data,ports)=>data&&typeof data==="object"&&!Array.isArray(data)&&
 Object.entries(data).every(([portId,c])=>
  ports.some(p=>p.id===portId&&p.type==="wifi")&&c&&
  typeof c.ssid==="string"&&c.ssid.length<=32&&
  ["open","wpa2-personal","wpa3-personal","wpa2-wpa3-personal"].includes(c.security)&&
  typeof c.password==="string"&&c.password.length<=63&&
  (c.security==="open"?c.password==="":c.password===""||c.password.length>=8)&&
  (c.association===undefined||c.association&&typeof c.association.apId==="string"&&c.association.apId.length>0&&typeof c.association.ssidId==="string"&&c.association.ssidId.length>0&&["2.4","5","6"].includes(c.association.band)));
// État des baux produit par le Core DHCP et conservé par l'actif box.
const validBoxDhcpState=v=>v&&typeof v==="object"&&!Array.isArray(v)&&
 Number.isSafeInteger(v.clock)&&v.clock>=0&&Array.isArray(v.clients)&&
 new Set(v.clients.map(c=>c.assetId+"|"+c.portId)).size===v.clients.length&&
 v.clients.every(c=>typeof c.assetId==="string"&&c.assetId.length>0&&
 typeof c.portId==="string"&&c.portId.length>0&&
 typeof c.mac==="string"&&/^([0-9A-F]{2}-){5}[0-9A-F]{2}$/i.test(c.mac)&&
 ipv4InterfaceValid({[c.portId]:{mode:"dhcp",status:"connected",address:c.address,
  prefix:c.prefix,gateway:c.gateway,dns:c.dns}},[{id:c.portId,type:"wifi"}])&&
 c.lease&&typeof c.lease.serverId==="string"&&
 typeof c.lease.poolId==="string"&&Number.isSafeInteger(c.lease.start)&&
 Number.isSafeInteger(c.lease.expires)&&c.lease.expires>c.lease.start);
const physicalPortConnector={"ethernet-rj45":"rj45-female","ethernet-fibre":"lc-socket","usb-a":"usb-a-socket","usb-b":"usb-b-socket","usb-c":"usb-c-socket","hdmi":"hdmi-socket","vga":"vga-female","dvi":"dvi-female","displayport":"displayport-socket","mini-displayport":"mini-displayport-socket","db9":"db9-male"};

const portTypes={
 "ethernet-rj45":{medium:"ethernet",connector:"RJ45"},
 "ethernet-fibre":{medium:"ethernet",connector:"Fibre"},
 "usb-a":{medium:"usb",connector:"USB-A"},
 "usb-b":{medium:"usb",connector:"USB-B"},
 "usb-c":{medium:"usb",connector:"USB-C"},
 "hdmi":{medium:"video",connector:"HDMI"},
 "vga":{medium:"video",connector:"VGA"},
 "dvi":{medium:"video",connector:"DVI"},
 "displayport":{medium:"video",connector:"DisplayPort"},
 "mini-displayport":{medium:"video",connector:"Mini DisplayPort"},
 "db9":{medium:"serial",connector:"DB9"},
 "wifi":{medium:"wireless",connector:null},
 "bluetooth":{medium:"wireless",connector:null},
 "cellular":{medium:"wireless",connector:null}
};
const portGroupValid=g=>g&&Object.hasOwn(portTypes,g.type)&&/^[A-Za-z][A-Za-z0-9_-]{0,19}$/.test(g.prefix||"")&&Number.isSafeInteger(g.count)&&g.count>=1&&(["ethernet-rj45","ethernet-fibre"].includes(g.type)?g.count<=0xffffffff&&Number.isSafeInteger(g.start+g.count-1):g.count<=128)&&Number.isInteger(g.start)&&g.start>=0&&g.start<=9999;
const portNames=g=>Array.from({length:g.count},(_,i)=>g.prefix+String(g.start+i).padStart(g.digits,"0"));
const isEthernetPort=p=>["ethernet-rj45","ethernet-fibre"].includes(p?.type)&&p?.medium==="ethernet";
const macEligible=p=>["ethernet-rj45","ethernet-fibre","wifi"].includes(p?.type);
const vlanDefault=asset=>({
 assetId:asset.id,vlans:[{id:"vlan-1",number:1,name:"Défaut"}],nextVlanId:2,
 ports:Object.fromEntries(asset.ports.filter(isEthernetPort).map(p=>[p.id,{mode:"access",vlanId:"vlan-1"}]))
});
function validVlanConfiguration(asset,config){
 if(!asset.networkCapabilities?.includes("vlan")||!asset.networkCapabilities.includes("ethernet-switching")||
    !config||config.assetId!==asset.id||!Array.isArray(config.vlans)||
    !Number.isInteger(config.nextVlanId)||config.nextVlanId<2||
    !config.ports||typeof config.ports!=="object"||Array.isArray(config.ports))return false;
 const ids=new Set(),numbers=new Set();
 for(const v of config.vlans){
  if(!v||typeof v.id!=="string"||!v.id||ids.has(v.id)||
     !Number.isInteger(v.number)||v.number<1||v.number>4094||numbers.has(v.number)||
     typeof v.name!=="string"||!trim(v.name))return false;
  ids.add(v.id);numbers.add(v.number);
 }
 if(!numbers.has(1))return false;
 const ports=asset.ports.filter(isEthernetPort).map(p=>p.id);
 if(ports.length<2||Object.keys(config.ports).length!==ports.length||
    ports.some(p=>!Object.hasOwn(config.ports,p)))return false;
 return ports.every(id=>{
  const v=config.ports[id];
  if(!v)return false;
  if(v.mode==="access")return ids.has(v.vlanId);
  return v.mode==="trunk"&&Array.isArray(v.allowedVlanIds)&&v.allowedVlanIds.length>0&&
   new Set(v.allowedVlanIds).size===v.allowedVlanIds.length&&
   v.allowedVlanIds.every(x=>ids.has(x));
 });
}

const validIPv4=value=>typeof value==="string"&&value.split(".").length===4&&value.split(".").every(o=>/^\d{1,3}$/.test(o)&&Number(o)<=255);
function validRoutingConfiguration(asset,config){
 if(!asset.networkCapabilities?.includes("inter-vlan-routing")||!asset.networkCapabilities.includes("vlan")||
    !config||config.assetId!==asset.id||typeof config.routingEnabled!=="boolean"||
    !config.interfaces||typeof config.interfaces!=="object"||Array.isArray(config.interfaces))return false;
 const vlanNumbers=new Set(asset.vlanConfig?.vlans?.map(v=>v.number));
 for(const [key,v] of Object.entries(config.interfaces)){
  const number=Number(key);
  if(!/^(?:[1-9]\d{0,3})$/.test(key)||number>4094||!vlanNumbers.has(number)||!v||
     !validIPv4(v.address)||!Number.isInteger(v.prefix)||v.prefix<1||v.prefix>30||
     typeof v.enabled!=="boolean")return false;
 }
 // Règles L3 directionnelles persistées sur le switch. Anciennes sauvegardes compatibles.
 if(config.accessRules!==undefined){
  if(!Array.isArray(config.accessRules))return false;
  const ids=new Set();
  for(const rule of config.accessRules){
   if(!rule||typeof rule.id!=="string"||!/^[-a-zA-Z0-9_]{1,40}$/.test(rule.id)||ids.has(rule.id)||
    !Number.isInteger(rule.sourceVlan)||!vlanNumbers.has(rule.sourceVlan)||
    !Number.isInteger(rule.targetVlan)||!vlanNumbers.has(rule.targetVlan)||
    rule.sourceVlan===rule.targetVlan||rule.action!=="deny"||typeof rule.enabled!=="boolean")return false;
   ids.add(rule.id);
  }
 }
 return true;
}
// La configuration IP Helper appartient à l'actif, et non à son profil ni au scénario.
function validIpHelperConfiguration(asset,config){
 if(!asset.networkCapabilities?.includes("ip-helper")||
    !config||config.assetId!==asset.id||
    !config.helpers||typeof config.helpers!=="object"||Array.isArray(config.helpers))return false;
 for(const [key,entry] of Object.entries(config.helpers)){
  if(!entry||typeof entry.enabled!=="boolean"||
     typeof entry.serverAddress!=="string"||!validIPv4(entry.serverAddress))return false;
  if(key.startsWith("vlan:")){
   const value=key.slice(5),number=Number(value);
   if(!/^[1-9][0-9]{0,3}$/.test(value)||number>4094||
      !asset.networkCapabilities.includes("vlan")||
      !asset.vlanConfig?.vlans.some(v=>v.number===number))return false;
  }else if(key.startsWith("interface:")){
   const id=key.slice(10);
   if(!asset.ports.some(p=>p.id===id&&p.medium==="ethernet"))return false;
  }else return false;
 }
 return true;
}
// Adresse d'administration propre aux switchs L2/L3.

// Serveur autonome : plages indépendantes du réseau de son interface locale.
const standaloneDhcp=c=>!c.some(x=>["ethernet-switching","vlan","inter-vlan-routing","ipv4-router","wifi-ap","box-internet"].includes(x));
export function legacyServer(profile){
 return ["Serveur DHCP","Serveur DNS"].includes(nativeProfileName(profile))&&
  profile.networkCapabilities?.some(c=>["dhcp-server","dns-server"].includes(c));
}
export function hostedServer(asset,profile){
 return !!asset&&standaloneDhcp(asset.networkCapabilities??[])&&
  (asset.values?.type_ordinateur==="Serveur"||legacyServer(profile));
}
function validAssetDnsServer(asset,conf){
 return asset.networkCapabilities?.includes("dns-server")&&
  !!conf&&conf.assetId===asset.id&&typeof conf.enabled==="boolean"&&
  Array.isArray(conf.zones)&&conf.zones.every(z=>z&&validDnsConfig({dnsEnabled:conf.enabled,dnsZone:z}))&&
  new Set(conf.zones.map(z=>z.domain.toLowerCase())).size===conf.zones.length;
}
function validAssetDhcpServer(asset,conf){
 if(!asset.networkCapabilities?.includes("dhcp-server")||
    !(asset.networkCapabilities.includes("inter-vlan-routing")||asset.networkCapabilities.includes("ipv4-router")||
      (standaloneDhcp(asset.networkCapabilities)&&asset.ports.some(p=>["ethernet-rj45","ethernet-fibre"].includes(p.type))))||
    !conf||conf.assetId!==asset.id||typeof conf.enabled!=="boolean"||
    !Array.isArray(conf.pools))return false;
 const seen=new Set(),ranges=[];
 const val=x=>validIPv4(x)?x.split(".").reduce((a,n)=>(a*256+Number(n))>>>0,0):null;
 for(const p of conf.pools){
  if(!p||typeof p.id!=="string"||!/^[a-zA-Z0-9_-]+$/.test(p.id)||
   seen.has(p.id)||(p.scope!==undefined&&p.scope!=="remote")||
   (p.scope==="remote"?p.portId!==undefined||p.vlanNumber!==undefined||standaloneDhcp(asset.networkCapabilities):asset.networkCapabilities.includes("ipv4-router")
     ? typeof p.portId!=="string"||p.vlanNumber!==undefined||
       !asset.routerConfig?.interfaces?.[p.portId]||!["lan","dmz"].includes(asset.routerConfig.interfaces[p.portId].role)
     : asset.networkCapabilities.includes("inter-vlan-routing")
       ? !Number.isInteger(p.vlanNumber)||p.vlanNumber<1||p.vlanNumber>4094||
         !asset.vlanConfig?.vlans.some(v=>v.number===p.vlanNumber)||p.portId!==undefined
       : p.portId!==undefined||p.vlanNumber!==undefined)||
   val(p.start)===null||val(p.end)===null||
   val(p.start)>val(p.end)||
   !Number.isInteger(p.prefix)||p.prefix<1||p.prefix>30||
   !sameNet(p.start,p.end,p.prefix)||
   (p.gateway!=null&&(!validIPv4(p.gateway)||!sameNet(p.start,p.gateway,p.prefix)))||
   !Array.isArray(p.dns??[])||(p.dns??[]).length>2||(p.dns??[]).some(x=>!validIPv4(x))||
   !Number.isInteger(p.leaseSeconds)||p.leaseSeconds<60||p.leaseSeconds>2592000||
   !validDhcpExclusions(p.exclusions,p.start,p.end)||
   (p.reservations!==undefined&&(!Array.isArray(p.reservations)||
     p.reservations.some(r=>!r||typeof r.mac!=="string"||!/^([0-9A-F]{2}-){5}[0-9A-F]{2}$/i.test(r.mac)||
      val(r.address)===null||val(r.address)<val(p.start)||val(r.address)>val(p.end)||
      dhcpExcluded(p.exclusions,r.address))||
     new Set(p.reservations.map(r=>r.mac.toUpperCase())).size!==p.reservations.length||
     new Set(p.reservations.map(r=>r.address)).size!==p.reservations.length)))
   return false;
  if(asset.networkCapabilities.includes("ipv4-router")&&p.scope!=="remote"){
    const iface=asset.routerConfig.interfaces[p.portId];
    if(iface.mode!=="static"||(p.gateway!=null&&iface.address!==p.gateway)||iface.prefix!==p.prefix||!sameNet(p.start,iface.address,p.prefix))return false;
  }
  if(ranges.some(r=>val(p.start)<=r.end&&r.start<=val(p.end)))return false;
  seen.add(p.id);ranges.push({start:val(p.start),end:val(p.end)});
 }
 return true;
}

const managementDefault=asset=>({assetId:asset.id,mode:"dhcp",address:null,prefix:null,gateway:null,dns:[],lease:null});
const sameNet=(a,b,prefix)=>{
 const parse=x=>x.split(".").reduce((n,v)=>((n<<8)|Number(v))>>>0,0);
 const mask=(0xffffffff<<(32-prefix))>>>0;
 return (parse(a)&mask)===(parse(b)&mask);
};
function validManagement(asset,c){
 if(!(asset.networkCapabilities?.includes("vlan")||asset.networkCapabilities?.includes("wifi-ap"))||!c||c.assetId!==asset.id||
    !["static","dhcp"].includes(c.mode))return false;
 // Accepter les anciennes sauvegardes sans champ DNS.
 const dns=c.dns??[];
 if(!Array.isArray(dns)||dns.length>2||dns.some(address=>!validIPv4(address)))return false;
 if(c.mode==="static")return validIPv4(c.address)&&Number.isInteger(c.prefix)&&
   c.prefix>=1&&c.prefix<=30&&
   (c.gateway===null||validIPv4(c.gateway)&&sameNet(c.address,c.gateway,c.prefix))&&c.lease===null;
 return (c.address===null&&c.prefix===null&&c.gateway===null&&c.lease===null)||
   (typeof c.address==="string"&&/^169\.254\./.test(c.address)&&validIPv4(c.address)&&
    c.prefix===16&&c.gateway===null&&c.lease===null)||
   (validIPv4(c.address)&&Number.isInteger(c.prefix)&&c.prefix>=1&&c.prefix<=30&&
    (c.gateway===null||validIPv4(c.gateway))&&c.lease&&typeof c.lease==="object"&&
    typeof c.lease.serverId==="string"&&typeof c.lease.poolId==="string"&&
    Number.isFinite(c.lease.expires));
}
const fieldValid=f=>f&&/^[a-z][a-z0-9_]*$/.test(f.key||"")&&trim(f.label)&&types.includes(f.type)&&(f.type!=="select"||Array.isArray(f.options)&&f.options.length>0&&f.options.every(x=>typeof x==="string"&&trim(x)));
function valueValid(f,v){
 if(empty(v))return true;
 if(f.type==="text")return typeof v==="string";
 if(f.type==="number")return typeof v==="number"&&Number.isFinite(v);
 if(f.type==="boolean")return typeof v==="boolean";
 if(f.type==="select")return typeof v==="string"&&f.options.includes(v);
 if(f.type==="date")return typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v+"T00:00:00Z"));
 return false;
}

/* Inventaire optionnel des processeurs : composants du PC, jamais actifs autonomes. */
function validProcessor(cpu){
 return cpu&&typeof cpu.id==="string"&&cpu.id.length>0&&
  ["marque","modele"].every(k=>typeof cpu[k]==="string")&&
  Number.isInteger(cpu.quantite)&&cpu.quantite>0&&
  (cpu.frequenceMHz===null||Number.isFinite(cpu.frequenceMHz)&&cpu.frequenceMHz>0)&&
  (cpu.coeurs===null||Number.isInteger(cpu.coeurs)&&cpu.coeurs>0)&&
  (cpu.threads===null||Number.isInteger(cpu.threads)&&cpu.threads>0);
}
function processorData(raw={},id){
 const number=(v,integer=false)=>{
  if(v===null||v===undefined||v==="")return null;
  const n=Number(v);
  return Number.isFinite(n)&&n>0&&(!integer||Number.isInteger(n))?n:NaN;
 };
 return {id,marque:trim(raw.marque),modele:trim(raw.modele),quantite:number(raw.quantite,true),
  frequenceMHz:number(raw.frequenceMHz),coeurs:number(raw.coeurs,true),threads:number(raw.threads,true)};
}


const computerComponentSchema={
 ram:{prefix:"ram",fields:["marque","modele","type","frequenceMHz","capaciteGo","quantite"]},
 disk:{prefix:"disk",fields:["marque","modele","type","interface","capaciteGo","numeroSerie"]}
};
function componentData(kind,raw,id){
 const v={id,marque:trim(raw.marque),modele:trim(raw.modele),quantite:raw.quantite===""||raw.quantite===null||raw.quantite===undefined?NaN:Number(raw.quantite)};
 if(kind==="ram"){v.type=trim(raw.type);v.frequenceMHz=raw.frequenceMHz===""||raw.frequenceMHz==null?null:Number(raw.frequenceMHz);v.capaciteGo=Number(raw.capaciteGo);}
 else {
  delete v.quantite;
  v.type=trim(raw.type);
  v.interface=trim(raw.interface); // Champ historique conservé pour les anciennes sauvegardes.
  v.capaciteGo=Number(raw.capaciteGo);v.numeroSerie=trim(raw.numeroSerie);
 }
 return v;
}
function componentValid(kind,v){
 return !!computerComponentSchema[kind]&&v&&typeof v.id==="string"&&v.id.length>0&&
  (kind==="disk"?!Object.hasOwn(v,"quantite"):Number.isInteger(v.quantite)&&v.quantite>0)&&
  Number.isFinite(v.capaciteGo)&&v.capaciteGo>0&&
  (kind==="disk"?(typeof v.type==="string"&&typeof v.interface==="string"&&typeof v.numeroSerie==="string"):
   (typeof v.type==="string"&&(v.frequenceMHz===null||Number.isFinite(v.frequenceMHz)&&v.frequenceMHz>0)));
}

/* Conversion des inventaires antérieurs à V2, uniquement à la restauration.
 * Le nouveau registre contient des disques autonomes, jamais des groupes.
 * Identifiants uniques à l'échelle du registre ; compteur persistant.
 */
function restorePhysicalDisks(s){
 const seen=new Set();
 s.detachedDisks??=[];
 if(!Array.isArray(s.detachedDisks))throw Error("Inventaire des disques non installés invalide");
 const assets=[...s.assets,{disks:s.detachedDisks}].filter(a=>Array.isArray(a.disks)&&a.disks.length);
 if(s.nextPhysicalDisk!==undefined&&(!Number.isSafeInteger(s.nextPhysicalDisk)||s.nextPhysicalDisk<1))throw Error("Compteur disque invalide");
 const modern=s.nextPhysicalDisk!==undefined;
 if(!modern&&!assets.length)return;
 let next=s.nextPhysicalDisk??1;
 if(modern){
  for(const a of assets)for(const d of a.disks){
   if(!componentValid("disk",d)||!/^disk-[1-9][0-9]*$/.test(d.id)||!Number.isSafeInteger(Number(d.id.slice(5)))||Number(d.id.slice(5))>=next||seen.has(d.id))throw Error("Identité physique invalide");
   seen.add(d.id);
  }
  return;
 }
 for(const a of assets){
  const legacyIds=new Set(),individual=[];
  for(const d of a.disks){
   if(!d||typeof d.id!=="string"||!d.id||legacyIds.has(d.id)||!Number.isSafeInteger(d.quantite)||d.quantite<1||d.quantite>10000||!Number.isFinite(d.capaciteGo)||d.capaciteGo<=0)throw Error("Ancien inventaire disque invalide");
   legacyIds.add(d.id);
   for(let i=0;i<d.quantite;i++){
    const disk=componentData("disk",{...d,numeroSerie:d.quantite===1?d.numeroSerie:""},"disk-"+next++);
    if(!componentValid("disk",disk))throw Error("Ancien disque invalide");
    individual.push(disk);
   }
  }
  a.disks=individual;
 }
 s.nextPhysicalDisk=next;
}

/* L'écran intégré reste un composant unique de l'ordinateur, sans actif, port ou câble. */
const integratedScreenTypes=["IPS","TN","VA","OLED","Autre"];
function integratedScreenData(raw={}){
 return {id:"screen-1",
  diagonale:raw.diagonale===""||raw.diagonale==null?null:Number(raw.diagonale),
  resolution:trim(raw.resolution),
  tactile:raw.tactile===""||raw.tactile==null?null:raw.tactile,
  typeDalle:trim(raw.typeDalle)};
}
function validIntegratedScreen(v){
 return !!v&&v.id==="screen-1"&&
  (v.diagonale===null||(typeof v.diagonale==="number"&&Number.isFinite(v.diagonale)&&v.diagonale>0))&&
  screenFieldValueValid("resolution",v.resolution)&&
  (v.tactile===null||typeof v.tactile==="boolean")&&
  (v.typeDalle===""||integratedScreenTypes.includes(v.typeDalle));
}
/* Le module caméra est partagé par conception, mais seul l'ordinateur l'utilise dans ce lot. */
const cameraResolutions=["720p","1080p","2K","4K","Autre"];
function cameraComponentData(raw={}){
 return {id:"camera-1",resolution:trim(raw.resolution),
  microphone:raw.microphone===""||raw.microphone==null?null:raw.microphone};
}
function validCameraComponent(v){
 return !!v&&v.id==="camera-1"&&
  (v.resolution===""||cameraResolutions.includes(v.resolution))&&
  (v.microphone===null||typeof v.microphone==="boolean");
}
/* Scanner : composant descriptif unique, destiné au futur module Impression/MFC.
   Aucun réseau, port, moteur de numérisation ou destination propre au composant. */
const scannerTypes=["À plat","Défilement","Mixte"];
const scannerResolutions=["300 dpi","600 dpi","1200 dpi"];
const scannerFormats=["A4","A3","A4 et A3"];
function scannerComponentData(raw={}){
 const adf=raw.adfFeuilles===null||raw.adfFeuilles===undefined||raw.adfFeuilles===""?null:Number(raw.adfFeuilles);
 return {id:"scanner-1",type:trim(raw.type),adfFeuilles:adf,
  rectoVerso:raw.rectoVerso===null||raw.rectoVerso===undefined||raw.rectoVerso===""?null:raw.rectoVerso,
  resolution:trim(raw.resolution),format:trim(raw.format)};
}
function validScannerComponent(v){
 return !!v&&v.id==="scanner-1"&&
  (v.type===""||scannerTypes.includes(v.type))&&
  (v.adfFeuilles===null||Number.isInteger(v.adfFeuilles)&&v.adfFeuilles>=0)&&
  (v.rectoVerso===null||typeof v.rectoVerso==="boolean")&&
  (v.resolution===""||scannerResolutions.includes(v.resolution))&&
  (v.format===""||scannerFormats.includes(v.format));
}
const defaultWarrantyTypes=["Retour atelier vendeur","Retour atelier constructeur","Sur site J+1","Sur site 4 h (5j/7)","Sur site 4 h (7j/7)","Sur site 24h/24, 7j/7","Extension de garantie","Sans garantie"];
const validPurchaseDate=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&v.slice(0,4)!=="0000"&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export function warrantyEndDate(date,months){
 if(!validPurchaseDate(date)||!Number.isSafeInteger(months)||months<0)return null;
 const [y,m,d]=date.split("-").map(Number),total=y*12+m-1+months,year=Math.floor(total/12),month=total%12;
 if(year>9999)return null;
 const last=new Date(0);last.setUTCFullYear(year,month+1,0);
 return String(year).padStart(4,"0")+"-"+String(month+1).padStart(2,"0")+"-"+String(Math.min(d,last.getUTCDate())).padStart(2,"0");
}
export function createAssetRegistry(saved,{explicitInternet=false,seedInternet=false}={}){
 // Ephemeral lifecycle counters: never exported or restored.
 const vpnEpochs=new Map();
 const bumpVpn=id=>vpnEpochs.set(id,(vpnEpochs.get(id)??0)+1);
 const vpnPortEpochs=new Map();
 const portEpochKey=(id,port)=>JSON.stringify([id,port]);
 const bumpVpnPort=(id,port)=>{const k=portEpochKey(id,port);vpnPortEpochs.set(k,(vpnPortEpochs.get(k)??0)+1);};
 const vpnAccountEpochs=new Map();
 const accountKey=(id,user)=>JSON.stringify([id,user]);
 const bumpAccount=(id,user)=>{const k=accountKey(id,user);vpnAccountEpochs.set(k,(vpnAccountEpochs.get(k)??0)+1);};
 const vpnAccounts=c=>c?.accounts??(c?.username?[{username:c.username,password:c.password,enabled:true}]:[]);
 const s=saved?clone(saved):{revision:0,nextProfile:1,nextAsset:1,nextPortGroup:1,nextPort:1,nextCable:1,cables:[],nextInfrastructure:1,nextInfrastructurePort:1,wallOutlets:[],panels:[],places:[],nextPlace:1,profiles:[],assets:[]};
 if(explicitInternet)s.explicitInternet=true;
 // Park builders replay the original WAN allocation sequence before the
 // assembly opens the completed registry and provisions its reserves.
 const automaticInternet=s.explicitInternet===true&&!seedInternet;
 const internetUnavailable=new Map();
 if(!Array.isArray(s.profiles)||!Array.isArray(s.assets)||!Number.isInteger(s.revision)||!Number.isInteger(s.nextProfile)||!Number.isInteger(s.nextAsset))throw Error("État R2 invalide");
 s.warrantyTypes??=defaultWarrantyTypes.map((name,i)=>({id:"warranty-"+(i+1),name}));
 if(!Array.isArray(s.warrantyTypes))throw Error("Types de garantie invalides");
 s.nextWarrantyType??=Math.max(0,...s.warrantyTypes.map(t=>Number(t?.id?.split("-")[1])||0))+1;
 if(!Array.isArray(s.warrantyTypes)||!Number.isSafeInteger(s.nextWarrantyType)||s.nextWarrantyType<1||
 s.warrantyTypes.some(t=>!t||typeof t.id!=="string"||!/^warranty-[1-9]\d*$/.test(t.id)||!Number.isSafeInteger(Number(t.id.slice(9)))||Number(t.id.slice(9))>=s.nextWarrantyType||typeof t.name!=="string"||!t.name.trim())||
 new Set(s.warrantyTypes.map(t=>t.id)).size!==s.warrantyTypes.length||new Set(s.warrantyTypes.map(t=>t.name.trim().toLowerCase())).size!==s.warrantyTypes.length)throw Error("Types de garantie invalides");
 function warrantyData(raw,previous={}){
  const purchaseDate=raw.purchaseDate===undefined?previous.purchaseDate??null:raw.purchaseDate,
   warrantyMonths=raw.warrantyMonths===undefined?previous.warrantyMonths??null:raw.warrantyMonths,
   warrantyTypeId=raw.warrantyTypeId===undefined?previous.warrantyTypeId??null:raw.warrantyTypeId;
  if((purchaseDate!==null&&!validPurchaseDate(purchaseDate))||(warrantyMonths!==null&&(!Number.isSafeInteger(warrantyMonths)||warrantyMonths<0))||
   (warrantyTypeId!==null&&!s.warrantyTypes.some(t=>t.id===warrantyTypeId)))return null;
  if(purchaseDate!==null&&warrantyMonths!==null&&!warrantyEndDate(purchaseDate,warrantyMonths))return null;
  return {purchaseDate,warrantyMonths,warrantyTypeId};
 }
 for(const a of s.assets){
   if(Object.hasOwn(a,'poweredOn')&&typeof a.poweredOn!=='boolean')throw Error('État alimentation invalide');
   const data=warrantyData(a);if(!data)throw Error("Garantie d'équipement invalide");
  if(["purchaseDate","warrantyMonths","warrantyTypeId"].some(k=>Object.hasOwn(a,k)))Object.assign(a,data);
  if(Object.hasOwn(a,"warrantyEndDate"))throw Error("Fin de garantie calculée, non stockée");
 }
 function changeWarrantyType(id,name,action){
  const t=s.warrantyTypes.find(t=>t.id===id);
  if(action!=="create"&&!t)return result(false,"not_found","Type de garantie introuvable.");
  if(action==="remove"){
   if(s.assets.some(a=>a.warrantyTypeId===id))return result(false,"warranty_type_in_use","Type de garantie utilisé dans ce parc.");
   s.warrantyTypes.splice(s.warrantyTypes.indexOf(t),1);s.revision++;return result(true,"warranty_type_removed","Type supprimé.");
  }
  if(typeof name!=="string"||!name.trim()||s.warrantyTypes.some(x=>x.id!==id&&x.name.toLowerCase()===name.trim().toLowerCase()))return result(false,"invalid_warranty_type","Nom de garantie vide ou déjà utilisé.");
  if(action==="create"){
   if(!Number.isSafeInteger(s.nextWarrantyType+1))return result(false,"id_exhausted","Identifiants épuisés.");
   const type={id:"warranty-"+s.nextWarrantyType++,name:name.trim()};s.warrantyTypes.push(type);s.revision++;return result(true,"warranty_type_created","Type ajouté.",{warrantyType:clone(type)});
  }
  t.name=name.trim();s.revision++;return result(true,"warranty_type_updated","Type renommé.",{warrantyType:clone(t)});
 }
 function setAssetWarranty(id,raw){
  const a=s.assets.find(a=>a.id===id);if(!a)return result(false,"not_found","Matériel introuvable.");
  if(!raw||typeof raw!=="object"||Object.keys(raw).some(k=>!["purchaseDate","warrantyMonths","warrantyTypeId"].includes(k)))return result(false,"invalid_warranty","Données de garantie invalides.");
  const data=warrantyData(raw,a);if(!data)return result(false,"invalid_warranty","Données de garantie invalides.");
  Object.assign(a,data);s.revision++;return result(true,"warranty_updated","Garantie enregistrée.");
 }
 s.nextPortGroup??=1;s.nextPort??=1;s.nextCable??=1;s.cables??=[];
 const internet=s.internet??{nextPort:1,ports:[]};
 if(!Number.isSafeInteger(internet.nextPort)||internet.nextPort<1||!Array.isArray(internet.ports)||
    internet.ports.some(p=>!p||!validInternetDomain(p)||!Object.hasOwn(internetPlug,p.type)||!/^internet-port-[1-9]\d*$/.test(p.id)||
     !Number.isSafeInteger(Number(p.id.slice(14)))||Number(p.id.slice(14))>=internet.nextPort)||
    new Set(internet.ports.map(p=>p.id)).size!==internet.ports.length)
  throw Error("Points de raccordement Internet invalides");
 const internetPortIds=new Map(internet.ports.map(p=>[p.id,p]));
 const usedInternetPorts=new Set();
 for(const c of s.cables)for(const e of c.ends??[]){
  if(!e?.portId?.startsWith("internet-port-"))continue;
  const port=internetPortIds.get(e.portId);
  if(!port||usedInternetPorts.has(e.portId)||c.internalBoxId||
     !c.connectors?.every(plug=>plug===internetPlug[port.type])||
     c.ends.some(other=>other!==e&&other?.portId?.startsWith("internet-port-")))
   throw Error("Câble Internet invalide");
  usedInternetPorts.add(e.portId);
 }
 s.nextInfrastructure??=1;s.nextInfrastructurePort??=1;s.wallOutlets??=[];s.panels??=[];
 if(!Array.isArray(s.panels))throw Error("Panneaux invalides");
 s.places??=[];s.nextPlace??=1;
 if(!Array.isArray(s.places)||!Number.isInteger(s.nextPlace)||s.nextPlace<1)throw Error("État des lieux R2 invalide");
 const placeIds=new Set();
 for(const place of s.places){
  if(!place||typeof place.id!=="string"||!trim(place.name)||placeIds.has(place.id))throw Error("Lieu R2 invalide");
  placeIds.add(place.id);
 }
 for(const place of s.places){
  if(place.parentId!=null&&!placeIds.has(place.parentId))throw Error("Parent de lieu inconnu");
  const seen=new Set([place.id]);let current=place;
  while(current.parentId!=null){if(seen.has(current.parentId))throw Error("Cycle dans les lieux");seen.add(current.parentId);current=s.places.find(p=>p.id===current.parentId)}
 }
 for(const asset of s.assets){asset.placeId??=null;if(asset.placeId!==null&&!placeIds.has(asset.placeId))throw Error("Localisation d'équipement inconnue");}
 // Le WAN des anciennes sauvegardes conserve son adresse. Seules les box
 // enregistrées avant l'existence d'une attribution reçoivent un nouveau domaine.
 for(const asset of s.assets.filter(a=>a.boxConfig)){
  const box=asset.boxConfig;
  box.mode??="router";
  if(box.wanDomain&&!validInternetDomain(box.wanDomain))throw Error("Domaine WAN Box invalide");
  if(!s.explicitInternet&&!box.wanDomain&&!box.wanDhcpLease){
   const domain=newInternetDomain();
   if(!domain)throw Error("Espace IPv4 Internet épuisé.");
   box.wanDomain=domain;
   internet.nextPort++;s.internet=internet;
   box.wanDhcpLease=initialBoxWan(domain);
  }
 }
 for(const p of s.profiles){
   // L'inventaire détaillé est une option de profil, non une propriété universelle.
   // Les anciennes sauvegardes contiennent parfois un « false » ajouté partout.
   if(p.processorInventory===false)delete p.processorInventory;
   if(p.processorInventory!==undefined&&p.processorInventory!==true)throw Error("Option d'inventaire processeurs invalide");
   if(p.netcamProfile!==undefined&&p.netcamProfile!==true)throw Error("Profil NetCam invalide");
   p.poe??=false;
   if(typeof p.poe!=="boolean")throw Error("Propriété PoE du profil invalide");
   p.portGroups??=[];
   // Anciennes entrées 4G / 5G / 6G des profils regroupées en un type unique.
   for(const group of p.portGroups)if(["4g","5g","6g"].includes(group.type))group.type="cellular";
  p.networkCapabilities??=[];
  if(!Array.isArray(p.networkCapabilities)||new Set(p.networkCapabilities).size!==p.networkCapabilities.length||
      p.networkCapabilities.some(x=>!supportedNetworkCapabilities.includes(x)))throw Error("Capacités réseau de profil invalides");
   if(p.poe&&!p.networkCapabilities.includes("ethernet-switching"))throw Error("PoE réservé à un profil switch");
    if(p.networkCapabilities.includes("wifi-ap")&&(!p.portGroups.some(g=>g.type==="wifi")||!p.portGroups.some(g=>["ethernet-rj45","ethernet-fibre"].includes(g.type))))throw Error("Profil Wi-Fi sans port Ethernet ou radio");
    if(p.networkCapabilities.includes("ipv4-router")&&(p.networkCapabilities.includes("ethernet-switching")||p.portGroups.filter(g=>g.type==="ethernet-rj45"||g.type==="ethernet-fibre").reduce((n,g)=>n+g.count,0)<2))throw Error("Profil routeur invalide");
    if(p.networkCapabilities.includes("box-internet")&&
       (p.networkCapabilities.length!==1||
        !p.portGroups.some(g=>g.type==="wifi")||
        p.portGroups.filter(g=>g.type==="ethernet-rj45").reduce((n,g)=>n+g.count,0)!==9))
     throw Error("Profil composite de box invalide");
 }
 restorePhysicalDisks(s);
 // Migration of the previous spatial prototype: ownership moves from asset to support.
 s.raids??=[];s.nextRaid??=1;
 if(!Array.isArray(s.raids)||!Number.isSafeInteger(s.nextRaid)||s.nextRaid<1)throw Error("Inventaire RAID invalide");
 const physical=()=>[...s.assets.flatMap(a=>(a.disks??[]).map(d=>({...d,assetId:a.id}))),...s.detachedDisks.map(d=>({...d,assetId:null}))];
 const raidMember=id=>s.raids.find(g=>g.members.some(m=>m.diskId===id));
 function raidInfo(g){
  const ds=physical(),actual=g.members.map(m=>({id:m.diskId,capacityTB:ds.find(d=>d.id===m.diskId)?.capaciteGo/1000,role:m.role}));
  const members=actual.map(m=>m.role==="active"&&g.memberCapacityTB!==undefined?{...m,capacityTB:Math.min(m.capacityTB,g.memberCapacityTB)}:m);
  const excess=actual.reduce((sum,m,i)=>sum+m.capacityTB-members[i].capacityTB,0);
  const missing=g.members.filter(m=>ds.find(d=>d.id===m.diskId)?.assetId!==g.assetId).map(m=>m.diskId);
  const r=inspectAssetRaid(g.assetId,{format:"raid-configuration",schemaVersion:1,level:g.level,disks:members},missing);
  if(r.ok&&excess>0){const c=r.value.calculated.capacitiesTB;for(const k of ["rawTotal","rawActive","unused"])c[k]=Math.round((c[k]+excess)*1e9)/1e9;}
  if(r.ok&&g.failed===true)r.value.failures={...r.value.failures,available:false,degraded:false};
  return r;
 }
 function replacement(g,target,spare){
  return {...g,members:g.members.filter(m=>m.diskId!==spare).map(m=>m.diskId===target?{diskId:spare,role:"active"}:m)};
 }
 function refreshRebuild(g){
  const info=raidInfo(g);
  if(!info.ok||!info.value.failures.available){g.failed=true;delete g.rebuild;return;}
  const f=info.value.failures;
  if(g.rebuild&&f.activeFailures.includes(g.rebuild.target)&&!f.spareFailures.includes(g.rebuild.spare))return;
  delete g.rebuild;
  for(const target of f.activeFailures)for(const spare of info.value.calculated.spareDiskIds){
   if(f.spareFailures.includes(spare))continue;
   const next=raidInfo(replacement(g,target,spare));
   if(next.ok&&next.value.calculated.capacitiesTB.usable===info.value.calculated.capacitiesTB.usable){
    g.rebuild={target,spare,progress:0};return;
   }
  }
 }
 const allSupports=()=>{
  const disks=physical().filter(d=>!raidMember(d.id)).map(d=>({id:d.id,capacityMB:capacityMB(d.capaciteGo),type:d.type}));
  return [...disks,...s.raids.map(g=>{const r=raidInfo(g);return {id:g.id,type:"RAID "+g.level,capacityMB:r.ok?capacityMB(r.value.calculated.capacitiesTB.usable,"To"):null,available:r.ok&&r.value.failures.available,degraded:r.ok&&r.value.failures.degraded};})];
 };
 const raidIds=new Set(),memberIds=new Set();
 for(const g of s.raids){
  if(!g||!/^raid-[1-9]\d*$/.test(g.id)||Number(g.id.slice(5))>=s.nextRaid||raidIds.has(g.id)||!s.assets.some(a=>a.id===g.assetId)||!Array.isArray(g.members)||!g.members.every(m=>m&&typeof m.diskId==="string"&&["active","spare"].includes(m.role)))throw Error("Grappe RAID invalide");
  raidIds.add(g.id);
  for(const m of g.members){const d=physical().find(d=>d.id===m.diskId);if(memberIds.has(m.diskId)||!d||(d.assetId!==null&&d.assetId!==g.assetId))throw Error("Appartenance RAID invalide");memberIds.add(m.diskId);}
  if(g.failed!==undefined&&typeof g.failed!=="boolean")throw Error("État RAID invalide");
  if(g.memberCapacityTB!==undefined&&(!Number.isFinite(g.memberCapacityTB)||g.memberCapacityTB<=0||g.members.some(m=>m.role==="active"&&physical().find(d=>d.id===m.diskId).capaciteGo/1000<g.memberCapacityTB)))throw Error("Capacité RAID invalide");
  const info=raidInfo(g);if(!info.ok)throw Error("Configuration RAID invalide");
  g.memberCapacityTB??=Math.min(...info.value.configuration.disks.filter(d=>d.role==="active").map(d=>d.capacityTB));
  g.failed=g.failed===true||!info.value.failures.available;
  if(g.rebuild!==undefined){const b=g.rebuild;if(!b||g.failed||!Number.isInteger(b.progress)||b.progress<0||b.progress>=100||!info.value.failures.activeFailures.includes(b.target)||!info.value.calculated.spareDiskIds.includes(b.spare)||info.value.failures.spareFailures.includes(b.spare)||!raidInfo(replacement(g,b.target,b.spare)).ok||raidInfo(replacement(g,b.target,b.spare)).value.calculated.capacitiesTB.usable!==info.value.calculated.capacitiesTB.usable)throw Error("Reconstruction RAID invalide");}
 }
 if(s.storageLayout===undefined){
  const volumes=[];let nextId=1;
  for(const a of s.assets)if(a.storageLayout!==undefined){
   if(!validateDiskLayout(a).success)throw Error("Disposition des volumes invalide");
   for(const v of a.storageLayout.volumes)volumes.push({...v,id:"volume-"+nextId++});
   delete a.storageLayout;
  }
  s.storageLayout={version:1,nextId,volumes};
 }else if(s.assets.some(a=>a.storageLayout!==undefined))throw Error("Deux sources de volumes interdites");
 if(!analyzeLayout(allSupports(),s.storageLayout).success)throw Error("Disposition globale des volumes invalide");
 const volumeOwner=v=>s.raids.find(g=>g.id===v.supportId)?.assetId??physical().find(d=>d.id===v.supportId)?.assetId??null;
 s.volumeReaders??=[];
 if(!Array.isArray(s.volumeReaders))throw Error("Affectations de lecteurs invalides");
 const readerKeys=new Set(),readerVolumes=new Set();
 for(const x of s.volumeReaders){
  const v=s.storageLayout.volumes.find(v=>v.id===x?.volumeId),key=x?.assetId+":"+x?.letter;
  if(!x||!v||!s.assets.some(a=>a.id===x.assetId)||volumeOwner(v)!==x.assetId||typeof x.letter!=="string"||! /^[A-Z]$/.test(x.letter)||readerKeys.has(key)||readerVolumes.has(x.volumeId))throw Error("Affectation de lecteur invalide");
  readerKeys.add(key);readerVolumes.add(x.volumeId);
 }
 function clearReaders(predicate){s.volumeReaders=s.volumeReaders.filter(x=>!predicate(x));}
 const validFileName=n=>typeof n==="string"&&n===n.trim()&&n.length>0&&n.length<=120&&n!=="."&&n!==".."&&!/[\\/\x00-\x1f\x7f]/.test(n);
 s.volumeFiles??=[];
 if(!Array.isArray(s.volumeFiles)||new Set(s.volumeFiles.map(x=>x?.volumeId)).size!==s.volumeFiles.length||s.volumeFiles.some(x=>!x||!s.storageLayout.volumes.some(v=>v.id===x.volumeId)||!Array.isArray(x.files)||!x.files.every(validFileName)||new Set(x.files.map(f=>f.toLowerCase())).size!==x.files.length))throw Error("Fichiers de volumes invalides");
 function clearVolumeFiles(ids){s.volumeFiles=s.volumeFiles.filter(x=>!ids.includes(x.volumeId));}
 function listVolumeFiles(assetId,letter){
  const reader=listVolumeReaders(assetId).find(x=>x.letter===letter&&x.available);
  if(!reader)return result(false,"reader_unavailable","Lecteur inaccessible.");
  return result(true,"files","Fichiers disponibles.",{files:clone(s.volumeFiles.find(x=>x.volumeId===reader.volumeId)?.files??[])});
 }
 function writeVolumeFile(assetId,letter,file){
  const reader=listVolumeReaders(assetId).find(x=>x.letter===letter&&x.available);
  if(!reader)return result(false,"reader_unavailable","Lecteur inaccessible.");
  if(!validFileName(file))return result(false,"invalid_file","Nom de fichier invalide.");
  let entry=s.volumeFiles.find(x=>x.volumeId===reader.volumeId);
  if(entry?.files.some(x=>x.toLowerCase()===file.toLowerCase()))return result(false,"file_exists","Fichier déjà présent.");
  if(!entry){entry={volumeId:reader.volumeId,files:[]};s.volumeFiles.push(entry);}
  entry.files.push(file);s.revision++;return result(true,"written","Fichier enregistré.");
 }
 for(const a of s.assets){
   const printerType=nativeProfileName(s.profiles.find(p=>p.id===a.profileId));
   const isPrinter=printerProfiles.includes(printerType);
   if(isPrinter)a.printerConsumables??=printerType==="Imprimante laser couleur"?{toner:100,cyan:100,magenta:100,yellow:100,drum:100}:{toner:100,drum:100};
   if(a.printerConsumables!==undefined&&(!isPrinter||!validPrinterConsumables(a.printerConsumables,printerType==="Imprimante laser couleur")))throw Error("Consommables d’imprimante invalides");
   // Compatibilité des trois anciennes entrées cellulaires désormais regroupées.
  for(const port of a.ports||[])if(["4g","5g","6g"].includes(port.type))
   port.type="cellular";
  const inventoryEnabled=s.profiles.find(p=>p.id===a.profileId)?.processorInventory===true;
   if(inventoryEnabled){
    a.processors??=[];a.ramModules??=[];a.disks??=[];
    if(!Array.isArray(a.processors)||!Array.isArray(a.ramModules)||!Array.isArray(a.disks))
     throw Error("Inventaire informatique invalide");
    for(const cpu of a.processors){if(cpu.quantite===undefined)cpu.quantite=1;}
    for(const [kind,key] of [["ram","ramModules"],["disk","disks"]]){
     if(a[key].some(c=>!componentValid(kind,c))||new Set(a[key].map(c=>c.id)).size!==a[key].length)
      throw Error("Inventaire de composants invalide");
    }
    if(a.processors.some(cpu=>!validProcessor(cpu))||new Set(a.processors.map(cpu=>cpu.id)).size!==a.processors.length)
     throw Error("Inventaire processeurs invalide");
   }else{
    // Nettoyer les listes vides issues de l'ancienne erreur, jamais les données remplies.
    for(const key of ["processors","ramModules","disks"]){
     if(a[key]===undefined)continue;
     if(!Array.isArray(a[key])||a[key].length)throw Error("Inventaire informatique sur un profil non habilité");
     delete a[key];
    }
   }
   if(a.integratedScreen!==undefined&&(!inventoryEnabled||!validIntegratedScreen(a.integratedScreen)))
    throw Error("Écran intégré invalide ou interdit sur ce profil");
   if(a.netCamera!==undefined&&(!s.profiles.find(p=>p.id===a.profileId)?.netcamProfile||!validCameraComponent(a.netCamera)))
    throw Error("Caméra NetCam invalide ou interdite sur ce profil");
   if(s.profiles.find(p=>p.id===a.profileId)?.netcamProfile&&!a.netCamera)
    throw Error("NetCam sans composant caméra");
   if(a.integratedCamera!==undefined&&(!inventoryEnabled||!validCameraComponent(a.integratedCamera)))
    throw Error("Caméra intégrée invalide ou interdite sur ce profil");
   if(a.scanner!==undefined&&(!validScannerComponent(a.scanner)||a.boxConfig||s.profiles.find(p=>p.id===a.profileId)?.netcamProfile))
    throw Error("Composant Scanner invalide ou incompatible");
   if(a.clientWifi!==undefined&&!validClientWifi(a.clientWifi,a.ports||[]))
    throw Error("Configuration cliente Wi-Fi invalide");
   if(a.interfaceIpv4!==undefined&&
      !ipv4InterfaceValid(a.interfaceIpv4,a.ports||[]))
    throw Error("Adressage IPv4 par interface invalide ou interdit pour ce profil");
   const model=s.profiles.find(p=>p.id===a.profileId);
   for(const role of ["dhcp","dns"]){
    const stamp=a[role+"RestartAt"],cfg=a[role+"ServerConfig"];
    if(stamp!==undefined&&(!Number.isSafeInteger(stamp)||stamp<=0||!cfg||cfg.enabled||
      !hostedServer(a,model)))throw Error("Redémarrage invalide");
    if(a.networkCapabilities?.includes(role+"-server")&&!model?.networkCapabilities?.includes(role+"-server")&&
       (!hostedServer(a,model)||!cfg||!a.ports.some(isEthernetPort)))throw Error("Service hébergé incompatible");
   }
   if(a.networkCapabilities?.includes("dhcp-server")&&a.dhcpServerConfig===undefined)
    a.dhcpServerConfig={assetId:a.id,enabled:false,pools:[]};
   if(a.networkCapabilities?.includes("dhcp-server")&&!validAssetDhcpServer(a,a.dhcpServerConfig))
    throw Error("Configuration du service DHCP invalide");
   if(!a.networkCapabilities?.includes("dhcp-server")&&a.dhcpServerConfig!==undefined)
    throw Error("Service DHCP sur un équipement incompatible");
   if(a.networkCapabilities?.includes("dns-server")&&a.dnsServerConfig===undefined)
    a.dnsServerConfig={assetId:a.id,enabled:false,zones:[]};
   if(a.networkCapabilities?.includes("dns-server")&&!validAssetDnsServer(a,a.dnsServerConfig))
    throw Error("Configuration du service DNS invalide");
   if(!a.networkCapabilities?.includes("dns-server")&&a.dnsServerConfig!==undefined)
    throw Error("Service DNS sur un équipement incompatible");
   a.poe??=false;
   if(typeof a.poe!=="boolean")throw Error("Propriété PoE de l'équipement invalide");
   if(a.poe&&!a.networkCapabilities?.includes("ethernet-switching"))
    throw Error("PoE réservé à un switch Ethernet");
   a.networkCapabilities??=[]; // Compatibilité avec les inventaires précédents.
   if(a.networkCapabilities.includes("box-internet")){
    if(a.networkCapabilities.length!==1||!a.boxConfig||
       a.boxConfig.assetId!==a.id||a.boxConfig.version!==1||
        !["router","bridge"].includes(a.boxConfig.mode)||
       !Array.isArray(a.boxConfig.internalCableIds)||a.boxConfig.internalCableIds.length!==2||
       !a.boxConfig.internalCableIds.every(id=>s.cables.some(c=>c.id===id&&c.internalBoxId===a.id&&c.ends.every(e=>e?.portId)))||
       !a.boxConfig.ports||a.ports.length!==10||!validBoxLan(a,a.boxConfig.lan)||!validBoxWifi(a,a.boxConfig.wifi))
      throw Error("Structure composite de box invalide");
   }else if(a.boxConfig!==undefined)throw Error("Configuration de box sans capacité");
   if(a.boxConfig?.dhcpState!==undefined&&!validBoxDhcpState(a.boxConfig.dhcpState))
    throw Error("Baux DHCP persistés de la box invalides");

    if(a.networkCapabilities.includes("wifi-ap")&&a.wifiConfig===undefined)a.wifiConfig=wifiDefault(a);
    if(a.networkCapabilities.includes("wifi-ap")&&!validWifiConfig(a,a.wifiConfig))throw Error("Configuration de borne Wi-Fi invalide");
    if(!a.networkCapabilities.includes("wifi-ap")&&a.wifiConfig!==undefined)throw Error("Configuration Wi-Fi sans capacité");
    if(a.networkCapabilities.includes("ipv4-router")&&!routerValid(a,a.routerConfig))throw Error("Configuration routeur invalide");
    if(!a.networkCapabilities.includes("ipv4-router")&&a.routerConfig!==undefined)throw Error("Configuration routeur sans capacité");
  if(a.cellularConfig!==undefined&&(!a.cellularConfig||typeof a.cellularConfig!=="object"||Array.isArray(a.cellularConfig)||
     Object.entries(a.cellularConfig).some(([port,c])=>!a.ports.some(p=>p.id===port&&p.type==="cellular")||
      !validInternetDomain(c)||![null,"4G","5G","6G"].includes(c.sim)||typeof c.active!=="boolean"||c.active&&c.sim===null)))
   throw Error("Configuration cellulaire invalide");
  if(!Array.isArray(a.networkCapabilities)||new Set(a.networkCapabilities).size!==a.networkCapabilities.length||
     a.networkCapabilities.some(x=>!supportedNetworkCapabilities.includes(x)))throw Error("Capacités réseau d’équipement invalides");
  // Migration des anciens inventaires : seuls les ports fibre auparavant ignorés sont initialisés.
  if(a.networkCapabilities.includes("vlan")&&a.vlanConfig?.ports&&Array.isArray(a.vlanConfig.vlans)){
   const defaultVlan=a.vlanConfig.vlans.find(v=>v.number===1);
   if(defaultVlan)for(const p of a.ports.filter(p=>p.type==="ethernet-fibre"))if(!Object.hasOwn(a.vlanConfig.ports,p.id))a.vlanConfig.ports[p.id]={mode:"access",vlanId:defaultVlan.id};
  }
  if(a.networkCapabilities.includes("vlan")&&(!a.networkCapabilities.includes("ethernet-switching")||!validVlanConfiguration(a,a.vlanConfig)))throw Error("Configuration VLAN d’équipement invalide");
  if(!a.networkCapabilities.includes("vlan")&&a.vlanConfig!==undefined)throw Error("VLAN présent sans capacité");
  if(a.networkCapabilities.includes("inter-vlan-routing")&&!validRoutingConfiguration(a,a.routingConfig))
   throw Error("Configuration de routage inter-VLAN invalide");
  if(!a.networkCapabilities.includes("inter-vlan-routing")&&a.routingConfig!==undefined)
   throw Error("Routage inter-VLAN présent sans capacité");
  if(a.networkCapabilities.includes("ip-helper")&&!validIpHelperConfiguration(a,a.ipHelperConfig))
   throw Error("Configuration IP Helper invalide");
  if(!a.networkCapabilities.includes("ip-helper")&&a.ipHelperConfig!==undefined)
   throw Error("IP Helper présent sans capacité");
  // Les anciens inventaires VLAN restent rechargeables après l'ajout de cette fonction.
  if((a.networkCapabilities.includes("vlan")||a.networkCapabilities.includes("wifi-ap"))&&a.managementConfig===undefined)
   a.managementConfig=managementDefault(a);
  if((a.networkCapabilities.includes("vlan")||a.networkCapabilities.includes("wifi-ap"))&&!validManagement(a,a.managementConfig))
   throw Error("Adresse IPv4 de gestion invalide");
  if(!a.networkCapabilities.includes("vlan")&&!a.networkCapabilities.includes("wifi-ap")&&a.managementConfig!==undefined)
   throw Error("Gestion IP interdite sur équipement non administrable");
 }
 const domains=[...internet.ports,...s.assets.flatMap(a=>[a.boxConfig?.wanDomain,...Object.values(a.cellularConfig??{})].filter(Boolean))];
 if(new Set(domains.map(d=>d.network)).size!==domains.length)throw Error("Domaines WAN en doublon");
 for(const panel of s.panels){
  if(!panel||typeof panel.id!=="string"||!trim(panel.name)||!placeIds.has(panel.placeId)||
     !Array.isArray(panel.ports)||!panel.ports.every(slot=>slot&&slot.front&&slot.back&&
       typeof slot.front.id==="string"&&typeof slot.back.id==="string"))
   throw Error("Panneau de brassage invalide");
 }
 if(new Set(s.panels.map(p=>p.id)).size!==s.panels.length)throw Error("Identifiants de panneaux en doublon");
 for(const a of s.assets)a.ports??=[];
 // Les identités attribuées appartiennent au registre et restent persistantes.
 function registeredMacs(){
  const identities=new Set();
  const reserve=(value,label)=>{
   const key=normalizeInterfaceMac(value);
   if(!key)throw Error("Adresse MAC invalide : "+label);
   if(identities.has(key))throw Error("Collision MAC : "+label+" ("+value+")");
   identities.add(key);
  };
  for(const a of s.assets){
   for(const p of a.ports)if(Object.hasOwn(p,"macAddress")){
    if(!macEligible(p))throw Error("MAC sur port non réseau : "+p.id);
    reserve(p.macAddress,a.id+"/"+p.id);
   }
   if(Object.hasOwn(a,"managementMacAddress")){
    if(!a.managementConfig||a.boxConfig)throw Error("MAC de gestion sans interface de gestion : "+a.id);
    reserve(a.managementMacAddress,a.id+"/management");
   }
   if(Object.hasOwn(a,"sviMacAddress")){
    if(!a.networkCapabilities.includes("inter-vlan-routing"))throw Error("MAC SVI sans capacité L3 : "+a.id);
    reserve(a.sviMacAddress,a.id+"/svi-base");
   }
  }
  return identities;
 }
 registeredMacs();
 function assignNewMacs(asset,ports,{management=false}={}){
  const occupied=registeredMacs();
  // Réserver aussi les identités de clients dont le bail subsiste dans une box.
  for(const a of s.assets)for(const client of a.boxConfig?.dhcpState?.clients??[]){
   const key=normalizeInterfaceMac(client.mac);
   if(key)occupied.add(key);
  }
  const allocate=interfaceId=>{
   const mac=allocateInterfaceMac({manufacturer:asset.manufacturer,assetId:asset.id,interfaceId,occupied});
   occupied.add(mac);return mac;
  };
  for(const p of ports)if(macEligible(p))p.macAddress=allocate(p.id);
  if(management&&asset.managementConfig&&!asset.boxConfig)
   asset.managementMacAddress=allocate("management");
  if(management&&asset.networkCapabilities?.includes("inter-vlan-routing"))
   asset.sviMacAddress=allocate("svi-base");
 }
 // Les fiches de scénario sans identité reçoivent une MAC avant toute projection.
 // Les identités déjà attribuées par le nouveau registre restent inchangées.
 const occupiedMacs=registeredMacs();
 for(const a of s.assets){
  const allocate=interfaceId=>{
   const value=allocateInterfaceMac({manufacturer:a.manufacturer,assetId:a.id,interfaceId,occupied:occupiedMacs});
   occupiedMacs.add(value);return value;
  };
  for(const p of a.ports)if(macEligible(p)&&!Object.hasOwn(p,"macAddress"))p.macAddress=allocate(p.id);
  if(a.managementConfig&&!a.boxConfig&&!Object.hasOwn(a,"managementMacAddress"))
   a.managementMacAddress=allocate("management");
  if(a.networkCapabilities.includes("inter-vlan-routing")&&!Object.hasOwn(a,"sviMacAddress"))
   a.sviMacAddress=allocate("svi-base");
 }
 // Les occupations sont déduites de la liste canonique des câbles, jamais d’une seconde source de vérité.
 for(const a of s.assets)for(const p of a.ports)p.connectedCableIds=s.cables.flatMap(c=>c.ends.some(e=>e?.portId===p.id)?[c.id]:[]);
 for(const infra of [...s.wallOutlets,...s.panels])for(const slot of infra.ports)for(const p of [slot.front,slot.back])p.connectedCableIds=s.cables.flatMap(c=>c.ends.some(e=>e?.portId===p.id)?[c.id]:[]);
 const getP=id=>s.profiles.find(x=>x.id===id),getA=id=>s.assets.find(x=>x.id===id);
 const placePath=id=>{
  const names=[],seen=new Set();let p=s.places.find(x=>x.id===id);
  while(p&&!seen.has(p.id)){names.unshift(p.name);seen.add(p.id);p=s.places.find(x=>x.id===p.parentId);}
  return names.join(" / ");
 };
 function createPlace(raw={}){
  const name=trim(raw.name),parentId=raw.parentId||null;
  if(!name)return result(false,"invalid_name","Nom du lieu obligatoire.");
  if(parentId!==null&&!s.places.some(p=>p.id===parentId))return result(false,"not_found","Lieu parent introuvable.");
  if(s.places.some(p=>p.parentId===parentId&&p.name===name))return result(false,"duplicate_name","Un lieu de ce nom existe déjà à cet emplacement.");
  const place={id:"place-"+s.nextPlace++,name,parentId};s.places.push(place);s.revision++;
  return result(true,"place_created","Lieu créé.",{place:clone(place)});
 }
 function moveAssetToPlace(assetId,placeId=null){
  const asset=getA(assetId);if(!asset)return result(false,"not_found","Équipement introuvable.");
  if(placeId!==null&&!s.places.some(p=>p.id===placeId))return result(false,"not_found","Lieu introuvable.");
  if((asset.placeId??null)===placeId)return result(true,"unchanged","L'équipement est déjà à cet emplacement.",{asset:clone(asset)});
  const ports=new Set(asset.ports.map(p=>p.id));
  if(s.cables.some(c=>!c.internalBoxId&&c.ends.some(end=>end&&ports.has(end.portId))))
   return result(false,"asset_connected","Débrancher tous les câbles externes de l'équipement avant de changer son lieu.");
  asset.placeId=placeId;s.revision++;
  return result(true,"asset_moved","Localisation de l'équipement modifiée.",{asset:clone(asset)});
 }
 const occupied=(id,key)=>s.assets.some(a=>a.profileId===id&&!empty(a.values[key]));
 function createProfile(name){
  name=trim(name);if(!name)return result(false,"invalid_name","Nom de profil obligatoire.");
  const p={id:"profile-"+s.nextProfile++,name,fields:[],portGroups:[],networkCapabilities:[],poe:false};s.profiles.push(p);s.revision++;
  return result(true,"created","Profil créé.",{profile:clone(p)});
 }
 function duplicateProfile(id,name){
  const p=getP(id);if(!p)return result(false,"not_found","Profil introuvable.");
  if(p.networkCapabilities.includes("box-internet"))return result(false,"composite_fixed","La box utilise un profil matériel fixe.");
  const r=createProfile(name||p.name+" (copie)");if(!r.success)return r;
  const target=getP(r.profile.id);retainFamily(p,target);target.fields=clone(p.fields);target.portGroups=clone(p.portGroups).map(g=>({...g,id:"portgroup-"+s.nextPortGroup++}));target.networkCapabilities=clone(p.networkCapabilities);target.poe=p.poe;if(p.processorInventory===true)target.processorInventory=true;if(p.netcamProfile===true)target.netcamProfile=true;s.revision++;
  return result(true,"duplicated","Profil dupliqué.",{profile:clone(target)});
 }

 function setProfileNetCam(id,enabled){
  const p=getP(id);if(!p)return result(false,"not_found","Profil introuvable.");
  if(typeof enabled!=="boolean")return result(false,"invalid_option","Valeur invalide.");
  if(enabled&&s.assets.some(a=>a.profileId===id))return result(false,"profile_in_use","Actifs existants : impossible de convertir ce profil en NetCam.");
  if(!enabled&&s.assets.some(a=>a.profileId===id))return result(false,"profile_in_use","Profil NetCam utilisé.");
  if(enabled){if(p.processorInventory)return result(false,"incompatible_profile","Inventaires incompatibles.");p.netcamProfile=true;}
  else delete p.netcamProfile;
  s.revision++;return result(true,"netcam_profile_updated","Profil NetCam mis à jour.");
 }
 function setProfileProcessorInventory(id,enabled){
  const p=getP(id);
  if(!p)return result(false,"not_found","Profil introuvable.");
  if(typeof enabled!=="boolean")return result(false,"invalid_option","Valeur invalide.");
  if(!enabled&&s.assets.some(a=>a.profileId===id&&(a.processors?.length||a.ramModules?.length||a.disks?.length||s.raids.some(g=>g.assetId===a.id)||a.integratedScreen||a.integratedCamera)))
   return result(false,"processors_in_use","Retirer les processeurs des équipements avant de désactiver l'inventaire.");
  if(enabled){
   if(p.netcamProfile)return result(false,"incompatible_profile","Inventaire informatique interdit sur une NetCam.");
   p.processorInventory=true;
   for(const a of s.assets.filter(a=>a.profileId===id)){
    a.processors??=[];a.ramModules??=[];a.disks??=[];
   }
  }else{
   delete p.processorInventory;
   for(const a of s.assets.filter(a=>a.profileId===id)){
    delete a.processors;delete a.ramModules;delete a.disks;delete a.integratedScreen;delete a.integratedCamera;delete a.storageLayout;
   }
  }
  s.revision++;
  return result(true,"processor_inventory_updated","Inventaire détaillé des processeurs mis à jour.");
 }
 function addAssetProcessor(assetId,raw={}){
  const a=getA(assetId);
  if(!a||!getP(a.profileId)?.processorInventory)return result(false,"not_supported","Inventaire de processeurs non activé pour ce profil.");
  a.processors??=[];
  const id="cpu-"+(a.processors.reduce((n,c)=>Math.max(n,Number(c.id.slice(4))||0),0)+1);
  const cpu=processorData(raw,id);
  if(!validProcessor(cpu))return result(false,"invalid_processor","Quantité obligatoire (entier positif), autres valeurs numériques positives.");
  if(!a.processors.length){if(a.values){a.values.processeur_marque=null;a.values.processeur_modele=null;}}
  a.processors.push(cpu);s.revision++;
  return result(true,"processor_added","Processeur ajouté.",{processor:clone(cpu)});
 }
 function updateAssetProcessor(assetId,processorId,raw={}){
  const a=getA(assetId);
  const cpu=a?.processors?.find(x=>x.id===processorId);
  if(!cpu||!getP(a.profileId)?.processorInventory)return result(false,"not_found","Processeur introuvable.");
  const revised=processorData(raw,processorId);
  if(!validProcessor(revised))return result(false,"invalid_processor","Quantité obligatoire (entier positif), autres valeurs numériques positives.");
  Object.assign(cpu,revised);s.revision++;
  return result(true,"processor_updated","Processeur modifié.",{processor:clone(cpu)});
 }
 function removeAssetProcessor(assetId,processorId){
  const a=getA(assetId);
  const i=a?.processors?.findIndex(x=>x.id===processorId)??-1;
  if(i<0||!getP(a.profileId)?.processorInventory)return result(false,"not_found","Processeur introuvable.");
  a.processors.splice(i,1);s.revision++;
  return result(true,"processor_removed","Processeur retiré.");
 }

 function addAssetIntegratedScreen(assetId,raw={}){
  const a=getA(assetId);
  if(!a||!getP(a.profileId)?.processorInventory)return result(false,"not_supported","Écran intégré indisponible pour ce profil.");
  if(a.integratedScreen)return result(false,"screen_exists","Un écran intégré existe déjà.");
  const v=integratedScreenData(raw);
  if(!validIntegratedScreen(v))return result(false,"invalid_screen","Caractéristiques de l'écran intégré invalides.");
  a.integratedScreen=v;s.revision++;
  return result(true,"screen_added","Écran intégré ajouté.",{component:clone(v)});
 }
 function updateAssetIntegratedScreen(assetId,componentId,raw={}){
  const a=getA(assetId);
  if(!a?.integratedScreen||a.integratedScreen.id!==componentId||!getP(a.profileId)?.processorInventory)
   return result(false,"not_found","Écran intégré introuvable.");
  const v=integratedScreenData(raw);
  if(!validIntegratedScreen(v))return result(false,"invalid_screen","Caractéristiques de l'écran intégré invalides.");
  a.integratedScreen=v;s.revision++;
  return result(true,"screen_updated","Écran intégré modifié.",{component:clone(v)});
 }
 function removeAssetIntegratedScreen(assetId,componentId){
  const a=getA(assetId);
  if(!a?.integratedScreen||a.integratedScreen.id!==componentId||!getP(a.profileId)?.processorInventory)
   return result(false,"not_found","Écran intégré introuvable.");
  delete a.integratedScreen;s.revision++;
  return result(true,"screen_removed","Écran intégré supprimé.");
 }
 function cameraLocation(a){const p=getP(a?.profileId);return p?.netcamProfile?"netCamera":p?.processorInventory?"integratedCamera":null;}
 function addAssetIntegratedCamera(assetId,raw={}){
  const a=getA(assetId);
  const key=cameraLocation(a);
  if(!a||!key)return result(false,"not_supported","Caméra indisponible pour ce profil.");
  if(a[key])return result(false,"camera_exists","Une caméra existe déjà.");
  const camera=cameraComponentData(raw);
  if(!validCameraComponent(camera))return result(false,"invalid_camera","Caractéristiques de la caméra invalides.");
  a[key]=camera;s.revision++;
  return result(true,"camera_added","Caméra intégrée ajoutée.",{component:clone(camera)});
 }
 function updateAssetIntegratedCamera(assetId,componentId,raw={}){
  const a=getA(assetId);
  const key=cameraLocation(a);
  if(!key||!a[key]||a[key].id!==componentId)return result(false,"not_found","Caméra introuvable.");
  const camera=cameraComponentData(raw);
  if(!validCameraComponent(camera))return result(false,"invalid_camera","Caractéristiques de la caméra invalides.");
  a[key]=camera;s.revision++;
  return result(true,"camera_updated","Caméra intégrée modifiée.",{component:clone(camera)});
 }
 function removeAssetIntegratedCamera(assetId,componentId){
  const a=getA(assetId);
  const key=cameraLocation(a);
  if(!key||!a[key]||a[key].id!==componentId)return result(false,"not_found","Caméra introuvable.");
  if(key==="netCamera")return result(false,"camera_required","Une NetCam possède toujours une caméra.");
  delete a[key];s.revision++;
  return result(true,"camera_removed","Caméra intégrée supprimée.");
 }
 function scannerEligible(a){return !!a&&!a.boxConfig&&!getP(a.profileId)?.netcamProfile;}
 function addAssetScanner(assetId,raw={}){
  const a=getA(assetId);
  if(!scannerEligible(a))return result(false,"not_supported","Composant Scanner incompatible avec cet équipement.");
  if(a.scanner)return result(false,"scanner_exists","Un scanner est déjà présent.");
  const scanner=scannerComponentData(raw);
  if(!validScannerComponent(scanner))return result(false,"invalid_scanner","Caractéristiques du Scanner invalides.");
  a.scanner=scanner;s.revision++;
  return result(true,"scanner_added","Scanner ajouté.",{component:clone(scanner)});
 }
 function updateAssetScanner(assetId,componentId,raw={}){
  const a=getA(assetId);
  if(!scannerEligible(a)||!a.scanner||a.scanner.id!==componentId)
   return result(false,"not_found","Composant Scanner introuvable.");
  const scanner=scannerComponentData(raw);
  if(!validScannerComponent(scanner))return result(false,"invalid_scanner","Caractéristiques du Scanner invalides.");
  a.scanner=scanner;s.revision++;
  return result(true,"scanner_updated","Scanner modifié.",{component:clone(scanner)});
 }
 function removeAssetScanner(assetId,componentId){
  const a=getA(assetId);
  if(!scannerEligible(a)||!a.scanner||a.scanner.id!==componentId)
   return result(false,"not_found","Composant Scanner introuvable.");
  delete a.scanner;s.revision++;
  return result(true,"scanner_removed","Scanner retiré.");
 }
 function componentCollection(kind){return kind==="ram"?"ramModules":kind==="disk"?"disks":null;}
 function addAssetComponent(assetId,kind,raw={}){
  if(kind==="screen")return addAssetIntegratedScreen(assetId,raw);
  if(kind==="camera")return addAssetIntegratedCamera(assetId,raw);
  if(kind==="scanner")return addAssetScanner(assetId,raw);
  const a=getA(assetId),key=componentCollection(kind);
  if(!a||!key||!getP(a.profileId)?.processorInventory)return result(false,"not_supported","Inventaire non disponible pour ce profil.");
  a[key]??=[];
  if(kind==="disk"&&raw.quantite!==undefined&&Number(raw.quantite)!==1)return result(false,"invalid_quantity","Ajouter un disque physique à la fois.");
  const id=kind==="disk"?"disk-"+(s.nextPhysicalDisk??1):computerComponentSchema[kind].prefix+"-"+(a[key].reduce((n,c)=>Math.max(n,Number(c.id.split("-").at(-1))||0),0)+1);
  const v=componentData(kind,raw,id);
  if(!componentValid(kind,v)||(kind==="disk"&&capacityMB(v.capaciteGo)===null))return result(false,"invalid_component",kind==="ram"?"Mémoire RAM invalide : capacité et quantité obligatoires, valeurs positives.":"Disque invalide : capacité strictement positive obligatoire.");
  if(!a[key].length&&a.values)a.values[kind==="ram"?"ram_go":"stockage_go"]=null;
  if(kind==="disk"){const next=(s.nextPhysicalDisk??1)+1;if(!Number.isSafeInteger(next))return result(false,"id_exhausted","Identifiants épuisés.");s.nextPhysicalDisk=next;}
  a[key].push(v);s.revision++;return result(true,"component_added","Composant ajouté.",{component:clone(v)});
 }
 function updateAssetComponent(assetId,kind,componentId,raw={}){
  if(kind==="screen")return updateAssetIntegratedScreen(assetId,componentId,raw);
  if(kind==="camera")return updateAssetIntegratedCamera(assetId,componentId,raw);
  if(kind==="scanner")return updateAssetScanner(assetId,componentId,raw);
  const a=getA(assetId),key=componentCollection(kind),v=a?.[key]?.find(c=>c.id===componentId);
  if(!v||!getP(a.profileId)?.processorInventory)return result(false,"not_found","Composant introuvable.");
  if(kind==="disk"&&raw.quantite!==undefined&&Number(raw.quantite)!==1)return result(false,"invalid_quantity","Modifier uniquement le disque sélectionné.");
  const revised=componentData(kind,kind==="disk"?{...v,...raw}:raw,componentId);
  if(!componentValid(kind,revised)||(kind==="disk"&&capacityMB(revised.capaciteGo)===null))return result(false,"invalid_component","Composant invalide : vérifier les valeurs.");
  if(kind==="disk"&&raidMember(componentId)&&revised.capaciteGo!==v.capaciteGo)return result(false,"raid_member","Capacité d’un membre RAID non modifiable.");
  if(kind==="disk"){const check=analyzeLayout(allSupports().map(d=>d.id===componentId?{...d,capacityMB:capacityMB(revised.capaciteGo)}:d),s.storageLayout);if(!check.success)return check;}
  Object.assign(v,revised);s.revision++;return result(true,"component_updated","Composant modifié.",{component:clone(v)});
 }
 function removeAssetComponent(assetId,kind,componentId){
  if(kind==="screen")return removeAssetIntegratedScreen(assetId,componentId);
  if(kind==="camera")return removeAssetIntegratedCamera(assetId,componentId);
  if(kind==="scanner")return removeAssetScanner(assetId,componentId);
  const a=getA(assetId),key=componentCollection(kind),i=a?.[key]?.findIndex(c=>c.id===componentId)??-1;
  if(i<0||!getP(a.profileId)?.processorInventory)return result(false,"not_found","Composant introuvable.");
  if(kind==="disk"){
   // Compatibility: removeAssetComponent detaches; permanent disposal is a separate operation.
   return detachPhysicalDisk(assetId,componentId);
  }
  a[key].splice(i,1);s.revision++;return result(true,"component_removed","Composant supprimé.");
 }
 function detachPhysicalDisk(assetId,diskId){
  const a=getA(assetId),i=a?.disks?.findIndex(d=>d.id===diskId)??-1;
  if(i<0)return result(false,"not_found","Disque introuvable dans cet équipement.");
  const [disk]=a.disks.splice(i,1);s.detachedDisks.push(disk);const g=raidMember(diskId);if(g)refreshRebuild(g);else clearReaders(x=>s.storageLayout.volumes.some(v=>v.id===x.volumeId&&v.supportId===diskId));s.revision++;
  return result(true,"disk_detached",g?.failed?"Disque retiré. Grappe RAID HS.":g?"Disque RAID retiré.":"Disque retiré. Volumes conservés.",{component:clone(disk)});
 }
 function attachPhysicalDisk(assetId,diskId){
  const a=getA(assetId),i=s.detachedDisks.findIndex(d=>d.id===diskId);
  if(!a||!getP(a.profileId)?.processorInventory)return result(false,"not_supported","Inventaire non disponible.");
  if(i<0)return result(false,"not_found","Disque non installé introuvable.");
  const member=raidMember(diskId);if(member&&member.assetId!==assetId)return result(false,"raid_member","Ce disque appartient à une grappe RAID d’un autre équipement.");
  const [disk]=s.detachedDisks.splice(i,1);a.disks??=[];a.disks.push(disk);
  if(a.values)a.values.stockage_go=null;
  if(member)refreshRebuild(member);
  s.revision++;return result(true,"disk_attached",member?.failed?"Disque installé. Grappe RAID toujours HS.":member?"Disque RAID installé.":"Disque installé. Volumes conservés.",{component:clone(disk)});
 }
 function inspectStorageLayout(assetId){
  const a=getA(assetId);if(!a||!getP(a.profileId)?.processorInventory)return result(false,"not_supported","Inventaire non disponible.");
  const r=analyzeLayout(allSupports(),s.storageLayout);
  if(!r.success)return r;
  const ids=new Set([...(a.disks??[]).map(d=>d.id),...s.raids.filter(g=>g.assetId===assetId).map(g=>g.id)]);
  return {...r,supports:r.supports.filter(d=>ids.has(d.id))};
 }
 function applyStorageLayout(assetId,action,raw){
  const a=getA(assetId);if(!a||!getP(a.profileId)?.processorInventory)return result(false,"not_supported","Inventaire non disponible.");
  const supportId=action==="create"?raw?.supportId:s.storageLayout.volumes.find(v=>v.id===raw?.volumeId)?.supportId;
  const support=inspectStorageLayout(assetId).supports?.find(d=>d.id===supportId);
  if(!support||support.available===false)return result(false,"support_not_accessible","Support indisponible dans cet équipement.");
  const r=changeLayout(allSupports(),s.storageLayout,action,raw);
  if(!r.success)return r;
  s.storageLayout=r.state;if(action==="remove"){clearReaders(x=>x.volumeId===r.volume.id);clearVolumeFiles([r.volume.id]);}s.revision++;
  return result(true,r.code,({create:"Volume créé.",modify:"Volume modifié.",remove:"Volume supprimé."})[action],{volume:r.volume});
 }
 function listVolumeReaders(assetId){
  return s.volumeReaders.filter(x=>x.assetId===assetId).map(x=>{
   const v=s.storageLayout.volumes.find(v=>v.id===x.volumeId),g=s.raids.find(g=>g.id===v.supportId);
   return {...clone(x),name:v.name,available:!g||raidInfo(g).value.failures.available};
  }).sort((a,b)=>a.letter.localeCompare(b.letter));
 }
 function setVolumeReader(assetId,volumeId,letter){
  const v=s.storageLayout.volumes.find(v=>v.id===volumeId);
  if(!v||volumeOwner(v)!==assetId||!s.assets.some(a=>a.id===assetId))return result(false,"volume_not_accessible","Volume absent de cet équipement.");
  const g=s.raids.find(g=>g.id===v.supportId);
  if(g&&!raidInfo(g).value.failures.available)return result(false,"support_not_accessible","Grappe HS.");
  if(letter!==null&&(typeof letter!=="string"||! /^[A-Z]$/.test(letter)))return result(false,"invalid_letter","Choisir une lettre de A à Z.");
  if(s.volumeReaders.some(x=>x.assetId===assetId&&x.letter===letter&&x.volumeId!==volumeId))return result(false,"letter_in_use","Cette lettre est déjà utilisée.");
  const old=s.volumeReaders.find(x=>x.volumeId===volumeId);
  if((old?.letter??null)===letter)return result(true,"reader_unchanged","Affectation inchangée.");
  clearReaders(x=>x.volumeId===volumeId);
  if(letter!==null)s.volumeReaders.push({assetId,volumeId,letter});
  s.revision++;return result(true,"reader_updated",letter===null?"Lettre retirée. Volume conservé.":"Lettre "+letter+": affectée.");
 }
 function createAssetRaid(assetId,level,members){
  const a=getA(assetId);
  if(!a||!getP(a.profileId)?.processorInventory||!Array.isArray(members))return result(false,"invalid_raid","Configuration RAID invalide.");
  if(members.some(m=>!m||!a.disks?.some(d=>d.id===m.diskId)||raidMember(m.diskId)||s.storageLayout.volumes.some(v=>v.supportId===m.diskId)))return result(false,"disk_in_use","Sélectionner des disques autonomes installés, sans volume.");
  if(!Number.isSafeInteger(s.nextRaid+1))return result(false,"id_exhausted","Identifiants épuisés.");
  const g={id:"raid-"+s.nextRaid,assetId,level,failed:false,members:members.map(m=>({diskId:m.diskId,role:m.role}))};
  const r=raidInfo(g);if(!r.ok)return result(false,"invalid_raid",r.errors[0].message);
  g.memberCapacityTB=Math.min(...r.value.configuration.disks.filter(d=>d.role==="active").map(d=>d.capacityTB));
  s.raids.push(g);s.nextRaid++;s.revision++;return result(true,"raid_created","Grappe RAID créée.",{raid:clone(g)});
 }
 function advanceRaidRebuild(assetId,raidId,step){
  const g=s.raids.find(x=>x.assetId===assetId&&x.id===raidId);
  if(!g||g.failed||!g.rebuild)return result(false,"not_rebuilding","Aucune reconstruction en cours.");
  if(!Number.isInteger(step)||step<1||step>100)return result(false,"invalid_progress","Progression invalide.");
  const b=g.rebuild;
  b.progress=Math.min(100,b.progress+step);
  if(b.progress===100){g.members=replacement(g,b.target,b.spare).members;delete g.rebuild;refreshRebuild(g);}
  s.revision++;return result(true,"rebuild_advanced",g.rebuild?"Reconstruction en cours.":"Reconstruction terminée.");
 }
 function addRaidSpare(assetId,raidId,diskId){
  const g=s.raids.find(x=>x.assetId===assetId&&x.id===raidId),a=getA(assetId);
  if(!g||g.failed||!a?.disks?.some(d=>d.id===diskId)||raidMember(diskId)||s.storageLayout.volumes.some(v=>v.supportId===diskId))return result(false,"invalid_spare","Disque autonome installé sans volume requis.");
  const next={...g,members:[...g.members,{diskId,role:"spare"}]};
  const info=raidInfo(next);if(!info.ok)return result(false,"invalid_spare",info.errors[0].message);
  g.members=next.members;refreshRebuild(g);s.revision++;return result(true,"spare_added","Spare configuré.");
 }
 function listAssetRaids(assetId){return s.raids.filter(g=>g.assetId===assetId).map(g=>({...clone(g),...raidInfo(g).value}));}
 function removeAssetRaid(assetId,raidId,{confirmLoss=false}={}){
  const i=s.raids.findIndex(g=>g.id===raidId&&g.assetId===assetId);
  if(i<0)return result(false,"not_found","Grappe introuvable.");
  const g=s.raids[i],volumes=s.storageLayout.volumes.filter(v=>v.supportId===raidId);
  if(!g.failed&&volumes.length)return result(false,"raid_in_use","Supprimer les volumes avant de dissoudre la grappe.");
  if(g.failed&&confirmLoss!==true)return result(false,"confirmation_required","Confirmer la dissolution de la grappe HS et la perte définitive de ses volumes.",{volumeCount:volumes.length});
  if(g.failed){clearVolumeFiles(volumes.map(v=>v.id));clearReaders(x=>volumes.some(v=>v.id===x.volumeId));s.storageLayout.volumes=s.storageLayout.volumes.filter(v=>v.supportId!==raidId);}
  s.raids.splice(i,1);s.revision++;return result(true,"raid_removed",g.failed?"Grappe HS dissoute. Volumes supprimés.":"Grappe dissoute.",{removedVolumeCount:volumes.length});
 }
 function renameProfile(id,name){
  const p=getP(id);if(!p)return result(false,"not_found","Profil introuvable.");
  if(!trim(name))return result(false,"invalid_name","Nom de profil obligatoire.");
  if(p.name!==trim(name))retainFamily(p,p);
  p.name=trim(name);s.revision++;return result(true,"renamed","Profil renommé.");
 }
 function setProfileNetworkCapability(id,capability,enabled){
  const p=getP(id);
  if(!p)return result(false,"not_found","Profil introuvable.");
  if(!supportedNetworkCapabilities.includes(capability)||typeof enabled!=="boolean")
   return result(false,"invalid_network_capability","Capacité ou état réseau invalide.");
  if(!enabled&&capability==="vlan"&&p.networkCapabilities.includes("inter-vlan-routing"))
   return result(false,"capability_dependency","Désactiver d’abord la capacité de routage inter-VLAN.");
  if(enabled&&capability==="wifi-ap"&&(!p.portGroups.some(g=>g.type==="wifi")||!p.portGroups.some(g=>["ethernet-rj45","ethernet-fibre"].includes(g.type))))return result(false,"wifi_requires_ports","Un point d’accès exige un port Wi-Fi et un port Ethernet.");
  if(capability==="box-internet"||p.networkCapabilities.includes("box-internet"))
   return result(false,"reserved_composite","La capacité box est réservée à la création de la composition dédiée.");
   if(enabled&&capability==="ipv4-router"&&(p.networkCapabilities.includes("ethernet-switching")||p.portGroups.filter(g=>g.type==="ethernet-rj45"||g.type==="ethernet-fibre").reduce((n,g)=>n+g.count,0)<2))return result(false,"router_dependency","Un routeur exige deux ports Ethernet et ne contient pas de switch LAN intégré.");
   if(enabled&&capability==="ethernet-switching"&&p.networkCapabilities.includes("ipv4-router"))return result(false,"router_dependency","Routeur et commutation incompatibles.");
   if(enabled&&capability==="dhcp-server"&&!p.networkCapabilities.includes("inter-vlan-routing")&&
     !p.networkCapabilities.includes("ipv4-router")&&
     !(standaloneDhcp(p.networkCapabilities)&&p.portGroups.some(g=>["ethernet-rj45","ethernet-fibre"].includes(g.type))))
   return result(false,"capability_dependency","Serveur DHCP nécessite un serveur Ethernet, un switch L3 ou un routeur.");
  if(enabled&&["ethernet-switching","wifi-ap"].includes(capability)&&p.networkCapabilities.includes("dhcp-server")&&standaloneDhcp(p.networkCapabilities))
   return result(false,"capability_dependency","Retirer d’abord la capacité DHCP autonome.");
  if(!enabled&&capability==="ipv4-router"&&p.networkCapabilities.includes("dhcp-server"))
   return result(false,"capability_dependency","Retirer d'abord le serveur DHCP du routeur.");
  if(!enabled&&capability==="inter-vlan-routing"&&p.networkCapabilities.includes("dhcp-server"))
   return result(false,"capability_dependency","Retirer d'abord la capacité serveur DHCP.");
  if(enabled&&capability==="inter-vlan-routing"&&!p.networkCapabilities.includes("vlan"))
   return result(false,"capability_dependency","Le routage inter-VLAN nécessite la capacité VLAN.");
  if(!enabled&&capability==="ethernet-switching"&&p.poe)
   return result(false,"capability_dependency","Désactiver d'abord PoE sur le modèle de switch.");
  if(!enabled&&capability==="ethernet-switching"&&p.networkCapabilities.includes("vlan"))
   return result(false,"capability_dependency","Désactiver d’abord la capacité VLAN.");
  if(enabled&&capability==="vlan"&&!p.networkCapabilities.includes("ethernet-switching"))
   return result(false,"capability_dependency","La capacité VLAN nécessite la commutation Ethernet.");
  // Un switch ne peut relayer DHCP que s'il possède le routage L3.
  // Les profils non-switch conservent IP Helper pour les futurs routeurs.
  if(enabled&&capability==="ethernet-switching"&&p.networkCapabilities.includes("ip-helper")&&
     !p.networkCapabilities.includes("inter-vlan-routing"))
   return result(false,"capability_dependency","Retirer IP Helper avant de créer un switch sans capacité L3.");
  if(enabled&&capability==="ip-helper"&&p.networkCapabilities.includes("ethernet-switching")&&
     !p.networkCapabilities.includes("inter-vlan-routing"))
   return result(false,"capability_dependency","IP Helper sur un switch nécessite un modèle L3.");
  if(!enabled&&capability==="inter-vlan-routing"&&p.networkCapabilities.includes("ethernet-switching")&&
     p.networkCapabilities.includes("ip-helper"))
   return result(false,"capability_dependency","Retirer d'abord IP Helper avant de supprimer le routage L3.");
  if(enabled&&capability==="ip-helper"&&
     p.portGroups.filter(g=>g.type==="ethernet-rj45"||g.type==="ethernet-fibre").reduce((n,g)=>n+g.count,0)<1)
   return result(false,"insufficient_ethernet_ports","IP Helper nécessite une interface Ethernet.");
  if(enabled && (capability==="ethernet-switching"||capability==="vlan") &&
     p.portGroups.filter(g=>["ethernet-rj45","ethernet-fibre"].includes(g.type)).reduce((n,g)=>n+g.count,0)<2)
   return result(false,"insufficient_ethernet_ports","Deux ports Ethernet au minimum sont nécessaires.");
  const active=p.networkCapabilities.includes(capability);
  if(active===enabled)return result(true,"unchanged","Capacité déjà dans cet état.");
  p.networkCapabilities=enabled?[...p.networkCapabilities,capability]:p.networkCapabilities.filter(x=>x!==capability);
  s.revision++;
  return result(true,"capability_updated","Capacité du profil modifiée pour les futurs équipements.",{profile:clone(p)});
 }
 // Caractéristique matérielle du switch, jamais un réglage de port.
 function setProfilePoe(id,enabled){
  const p=getP(id);
  if(!p)return result(false,"not_found","Profil introuvable.");
  if(typeof enabled!=="boolean")return result(false,"invalid_poe","PoE doit être oui ou non.");
  if(!p.networkCapabilities.includes("ethernet-switching"))
   return result(false,"not_switch","PoE réservé aux profils de switch.");
  if(p.poe===enabled)return result(true,"unchanged","PoE déjà dans cet état.",{profile:clone(p)});
  p.poe=enabled;s.revision++;
  return result(true,"poe_updated","Propriété matérielle PoE du modèle enregistrée.",{profile:clone(p)});
 }
 function addField(id,raw){
  const p=getP(id);if(!p)return result(false,"not_found","Profil introuvable.");
  const label=trim(raw?.label);
  let key=trim(raw?.key);
  if(!key){
   const base=label.normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_+|_+$/g,"")
    .replace(/^[^a-z]+/,"")||"champ";
   key=base;
   let suffix=2;
   while(common.includes(key)||p.fields.some(f=>f.key===key))key=base+"_"+suffix++;
  }
  const f={key,label,type:raw?.type,unit:trim(raw?.unit)};
  if(raw?.type==="select")f.options=clone(raw.options||[]);
  if(!fieldValid(f)||common.includes(f.key)||p.fields.some(x=>x.key===f.key))return result(false,"invalid_field","Champ invalide ou déjà présent.");
  p.fields.push(f);for(const a of s.assets.filter(a=>a.profileId===id))a.values[f.key]=null;
  s.revision++;return result(true,"field_added","Champ ajouté aux équipements existants.",{field:clone(f)});
 }
 function editField(id,key,patch){
  const p=getP(id),index=p?.fields.findIndex(f=>f.key===key)??-1;
  if(index<0)return result(false,"not_found","Champ introuvable.");
  const changes=patch||{};
  const old=p.fields[index],f={...old,label:changes.label===undefined?old.label:trim(changes.label),type:changes.type??old.type,unit:changes.unit===undefined?old.unit:trim(changes.unit)};
  if(f.type==="select")f.options=changes.options===undefined?old.options:clone(changes.options);
  else delete f.options;
  if(!fieldValid(f))return result(false,"invalid_field","Champ invalide.");
  if(occupied(id,key)&&f.type!==old.type)return result(false,"field_in_use","Vider toutes les valeurs avant de changer le type.");
  if(s.assets.some(a=>a.profileId===id&&!valueValid(f,a.values[key])))return result(false,"field_in_use","Les valeurs existantes sont incompatibles.");
  p.fields[index]=f;s.revision++;return result(true,"field_updated","Champ modifié.");
 }
 function removeField(id,key){
  const p=getP(id),i=p?.fields.findIndex(f=>f.key===key)??-1;
  if(i<0)return result(false,"not_found","Champ introuvable.");
  if(occupied(id,key))return result(false,"field_in_use","Vider toutes les valeurs avant suppression.");
  p.fields.splice(i,1);for(const a of s.assets.filter(x=>x.profileId===id))delete a.values[key];
  s.revision++;return result(true,"field_removed","Champ supprimé.");
 }
 function moveField(id,key,position){
  const p=getP(id),i=p?.fields.findIndex(f=>f.key===key)??-1;
  if(i<0||!Number.isInteger(position)||position<0||position>=p.fields.length)return result(false,"invalid_position","Position incorrecte.");
  const [f]=p.fields.splice(i,1);p.fields.splice(position,0,f);s.revision++;return result(true,"field_moved","Champ déplacé.");
 }

 function addPortGroup(profileId,raw){
  const p=getP(profileId);
  if(!p)return result(false,"not_found","Profil introuvable.");
  if(p.networkCapabilities.includes("box-internet"))return result(false,"composite_fixed","Ports matériels de la box figés.");
  const g={type:raw?.type,prefix:trim(raw?.prefix),start:Number(raw?.start),count:Number(raw?.count),digits:Number(raw?.digits??2)};
  if(!portGroupValid(g)||!Number.isInteger(g.digits)||g.digits<1||g.digits>5)return result(false,"invalid_port_group","Type, préfixe ou quantité de ports invalide.");
  const taken=new Set(p.portGroups.flatMap(portNames));
  if(portNames(g).some(name=>taken.has(name)))return result(false,"port_name_exists","Un port porte déjà ce nom dans ce profil.");
  const group={id:"portgroup-"+s.nextPortGroup++,...g};
  p.portGroups.push(group);s.revision++;
  return result(true,"port_group_added","Groupe de ports ajouté au profil pour les futurs équipements.",{group:clone(group)});
 }
 function removePortGroup(profileId,groupId){
  const p=getP(profileId),i=p?.portGroups.findIndex(g=>g.id===groupId)??-1;
  if(p?.networkCapabilities.includes("box-internet"))return result(false,"composite_fixed","Ports matériels de la box figés.");
  if(i<0)return result(false,"not_found","Groupe de ports introuvable.");
   if(p.networkCapabilities.includes("ipv4-router")&&p.portGroups.filter((g,j)=>j!==i&&(g.type==="ethernet-rj45"||g.type==="ethernet-fibre")).reduce((n,g)=>n+g.count,0)<2)return result(false,"router_requires_ports","Il faut conserver deux ports Ethernet au minimum.");
  if(p.networkCapabilities.includes("dhcp-server")&&standaloneDhcp(p.networkCapabilities)&&!p.portGroups.some((g,j)=>j!==i&&["ethernet-rj45","ethernet-fibre"].includes(g.type)))
   return result(false,"capability_requires_ports","Conserver une interface Ethernet pour le serveur DHCP.");
  if(p.networkCapabilities.includes("ethernet-switching") &&
     p.portGroups.filter((g,j)=>j!==i&&["ethernet-rj45","ethernet-fibre"].includes(g.type)).reduce((n,g)=>n+g.count,0)<2)
   return result(false,"capability_requires_ports","Désactiver la commutation avant de retirer ces ports.");
  p.portGroups.splice(i,1);s.revision++;
  return result(true,"port_group_removed","Groupe retiré du profil. Les ports des actifs existants restent inchangés.");
 }
 // Atomic change of a model's integrated ports, never of installed assets.
 function replaceProfilePortGroups(profileId,raw){
  const p=getP(profileId);
  if(!p)return result(false,"not_found","Profil introuvable.");
  if(p.networkCapabilities.includes("box-internet"))return result(false,"composite_fixed","Ports matériels de la box figés.");
  if(!Array.isArray(raw))return result(false,"invalid_port_group","Groupes de ports invalides.");
  const groups=[],names=new Set(),ids=new Set();let nextId=s.nextPortGroup;
  for(const entry of raw){
   const g={type:entry?.type,prefix:trim(entry?.prefix),start:Number(entry?.start),count:Number(entry?.count),digits:Number(entry?.digits??2)};
   if(!portGroupValid(g)||!Number.isInteger(g.digits)||g.digits<1||g.digits>5)return result(false,"invalid_port_group","Type, préfixe ou quantité de ports invalide.");
   if(entry.id!==undefined&&(!p.portGroups.some(old=>old.id===entry.id&&old.type===g.type)||ids.has(entry.id)))return result(false,"invalid_port_group","Groupe de ports inconnu ou dupliqué.");
   const group={id:entry.id??"portgroup-"+nextId++,...g};
   for(const name of portNames(g)){if(names.has(name))return result(false,"port_name_exists","Un port porte déjà ce nom dans ce profil.");names.add(name);}
   groups.push(group);ids.add(group.id);
  }
  const caps=p.networkCapabilities,ethernet=groups.filter(g=>["ethernet-rj45","ethernet-fibre"].includes(g.type)).reduce((n,g)=>n+g.count,0);
  if((caps.includes("ipv4-router")||caps.includes("ethernet-switching"))&&ethernet<2)return result(false,"capability_requires_ports","Deux ports Ethernet au minimum sont nécessaires.");
  if(caps.includes("wifi-ap")&&(!ethernet||!groups.some(g=>g.type==="wifi")))return result(false,"wifi_requires_ports","Un point d’accès exige un port Wi-Fi et un port Ethernet.");
  if((caps.includes("ip-helper")||caps.includes("dhcp-server")&&standaloneDhcp(caps))&&!ethernet)return result(false,"capability_requires_ports","Conserver une interface Ethernet.");
  if(JSON.stringify(groups)===JSON.stringify(p.portGroups))return result(true,"unchanged","Ports inchangés.",{profile:clone(p)});
  p.portGroups=groups;s.nextPortGroup=nextId;s.revision++;
  return result(true,"profile_ports_updated","Ports du modèle enregistrés. Les équipements existants restent inchangés.",{profile:clone(p)});
 }
 function buildPorts(groups,origin){
  return groups.flatMap(g=>portNames(g).map(name=>({
   id:"port-"+s.nextPort++,groupId:g.id,name,type:g.type,
   medium:portTypes[g.type].medium,connector:portTypes[g.type].connector,
   origin,connectedCableIds:[]
  })));
 }
 function addExtension(assetId,raw){
  const a=getA(assetId);
  if(!a)return result(false,"not_found","Équipement introuvable.");
  if(a.boxConfig)return result(false,"composite_fixed","Ports matériels de la box figés.");
  const g={type:raw?.type,prefix:trim(raw?.prefix),start:Number(raw?.start),count:Number(raw?.count),digits:Number(raw?.digits??2)};
  if(!portGroupValid(g)||!Number.isInteger(g.digits)||g.digits<1||g.digits>5)return result(false,"invalid_port_group","Type, préfixe ou quantité invalides.");
  const names=portNames(g),used=new Set(a.ports.map(p=>p.name));
  if(names.some(n=>used.has(n)))return result(false,"port_name_exists","Un port de cet équipement porte déjà ce nom.");
  if(a.networkCapabilities.includes("ipv4-router")&&(g.type==="ethernet-rj45"||g.type==="ethernet-fibre"))return result(false,"router_ports_fixed","Nombre de ports Ethernet du routeur figé.");
  const beforeGroup=s.nextPortGroup,beforePort=s.nextPort;
  const extensionId="extension-"+s.nextPortGroup++;
  const ports=buildPorts([{...g,id:extensionId}],"extension");
  try{assignNewMacs(a,ports);}catch(e){
   s.nextPortGroup=beforeGroup;s.nextPort=beforePort;
   return result(false,"mac_allocation_failed",e.message);
  }
  a.ports.push(...ports);
  if(a.vlanConfig){
   const defaultVlan=a.vlanConfig.vlans.find(v=>v.number===1);
   for(const p of ports.filter(isEthernetPort))a.vlanConfig.ports[p.id]={mode:"access",vlanId:defaultVlan.id};
  }
  s.revision++;
  return result(true,"extension_added","Carte ou interface d’extension ajoutée.",{extensionId,ports:clone(ports)});
 }
 function removeExtension(assetId,extensionId){
  const a=getA(assetId);
  if(!a)return result(false,"not_found","Équipement introuvable.");
  if(a.boxConfig)return result(false,"composite_fixed","Ports matériels de la box figés.");
  const ports=a.ports.filter(p=>p.origin==="extension"&&p.groupId===extensionId);
  if(!ports.length)return result(false,"not_found","Extension introuvable.");
  if((a.dhcpServerConfig||a.dnsServerConfig)&&!a.ports.some(p=>p.groupId!==extensionId&&isEthernetPort(p)))
   return result(false,"service_installed","Conserver une interface Ethernet pour les services.");
  if(ports.some(p=>p.connectedCableIds?.length))return result(false,"extension_connected","Débrancher les câbles avant de retirer l’extension.");
  for(const p of ports)bumpVpnPort(assetId,p.id);
  a.ports=a.ports.filter(p=>p.groupId!==extensionId);
  if(a.interfaceIpv4){for(const p of ports)delete a.interfaceIpv4[p.id];if(!Object.keys(a.interfaceIpv4).length)delete a.interfaceIpv4;}
  if(a.clientWifi){for(const p of ports)delete a.clientWifi[p.id];if(!Object.keys(a.clientWifi).length)delete a.clientWifi;}
  if(a.cellularConfig){for(const p of ports)delete a.cellularConfig[p.id];if(!Object.keys(a.cellularConfig).length)delete a.cellularConfig;}
  if(a.vlanConfig)for(const p of ports.filter(isEthernetPort))delete a.vlanConfig.ports[p.id];
  s.revision++;
  return result(true,"extension_removed","Extension retirée.");
 }

 const isInternalPort=portId=>s.assets.some(a=>a.boxConfig?.internalPortIds?.includes(portId));
 const findPort=portId=>{
  const access=internetPortIds.get(portId);
  if(access)return {port:{...access,connectedCableIds:[]},internet:true};
  for(const asset of s.assets){
   const port=asset.ports.find(p=>p.id===portId);
   if(port)return {asset,port};
  }
  for(const infrastructure of [...s.wallOutlets,...s.panels])
   for(const slot of infrastructure.ports)
    for(const side of ["front","back"])
     if(slot[side].id===portId)return {infrastructure,slot,side,port:slot[side]};
  return null;
 };
 function makeTermination(name){
  return {id:"termination-"+s.nextInfrastructurePort++,name,type:"ethernet-rj45",connectedCableIds:[]};
 }
 function makeSlot(label){
  return {id:"slot-"+s.nextInfrastructurePort++,label,front:makeTermination("avant"),back:makeTermination("arrière")};
 }
 function createWallOutlet(raw={}){
  const name=trim(raw.name),placeId=raw.placeId??null;
  if(placeId!==null&&!s.places.some(p=>p.id===placeId))return result(false,"not_found","Lieu introuvable.");
  const names=[],seen=new Set();let parent=placeId;while(parent&&!seen.has(parent)){seen.add(parent);const p=s.places.find(x=>x.id===parent);if(!p)break;names.unshift(p.name);parent=p.parentId;}
  const location=placeId?names.join(" / "):trim(raw.location);
  if(!name||!location)return result(false,"invalid_infrastructure","Nom et lieu obligatoires.");
  if(s.wallOutlets.some(p=>(p.location===location||placeId!==null&&p.placeId===placeId)&&p.name===name))return result(false,"duplicate_name","Cette prise existe déjà dans ce lieu.");
  const outlet={id:"outlet-"+s.nextInfrastructure++,name,location,...(placeId?{placeId}:{}),ports:[makeSlot(name)]};
  s.wallOutlets.push(outlet);s.revision++;
  return result(true,"outlet_created","Prise murale créée avec terminaison avant et arrière.",{outlet:clone(outlet)});
 }
 function createPanel(raw={}){
  const name=trim(raw.name),placeId=raw.placeId,count=Number(raw.count),start=Number(raw.start),prefix=trim(raw.prefix??"");
  if(!name||typeof placeId!=="string"||!s.places.some(p=>p.id===placeId)||
     !Number.isInteger(count)||count<1||count>512||!Number.isInteger(start)||start<0||start>9999||
     !/^[A-Za-z0-9_-]{0,20}$/.test(prefix)||start+count>10000)
   return result(false,"invalid_panel","Nom, lieu, numérotation ou capacité du panneau incorrects.");
  if(s.panels.some(p=>p.placeId===placeId&&p.name===name))
   return result(false,"duplicate_name","Un panneau de ce nom existe déjà dans ce lieu.");
  const labels=Array.from({length:count},(_,i)=>prefix+String(start+i));
  const panel={id:"panel-"+s.nextInfrastructure++,name,placeId,ports:labels.map(makeSlot)};
  s.panels.push(panel);s.revision++;
  return result(true,"panel_created","Panneau de brassage créé.",{panel:clone(panel)});
 }
 function movePanelToPlace(panelId,placeId){
  const panel=s.panels.find(p=>p.id===panelId);
  if(!panel)return result(false,"not_found","Panneau introuvable.");
  if(typeof placeId!=="string"||!s.places.some(p=>p.id===placeId))
   return result(false,"not_found","Lieu introuvable.");
  if(panel.placeId===placeId)return result(true,"unchanged","Le panneau est déjà dans ce lieu.",{panel:clone(panel)});
  const ports=new Set(panel.ports.flatMap(slot=>[slot.front.id,slot.back.id]));
  if(s.cables.some(c=>c.ends.some(e=>e&&ports.has(e.portId))))
   return result(false,"panel_connected","Débrancher les câbles du panneau avant de le déplacer.");
  panel.placeId=placeId;s.revision++;
  return result(true,"panel_moved","Panneau déplacé.",{panel:clone(panel)});
 }
 function removePanel(panelId){
  const index=s.panels.findIndex(p=>p.id===panelId);
  if(index<0)return result(false,"not_found","Panneau introuvable.");
  const panel=s.panels[index],ports=new Set(panel.ports.flatMap(slot=>[slot.front.id,slot.back.id]));
  if(s.cables.some(c=>c.ends.some(e=>e&&ports.has(e.portId))))
   return result(false,"panel_connected","Débrancher les câbles du panneau avant de le supprimer.");
  s.panels.splice(index,1);s.revision++;
  return result(true,"panel_removed","Panneau supprimé.",{panelId});
 }

 function internetReservedAddresses(){
  return s.assets.flatMap(a=>[
   !s.explicitInternet&&!a.boxConfig?.wanDomain?a.boxConfig?.wanDhcpLease?.address:null,
   a.boxConfig?.wan?.mode==="static"?a.boxConfig.wan.address:null,
   ...Object.values(a.routerConfig?.interfaces??{}).filter(i=>i.mode==="static").map(i=>i.address),
   ...Object.values(a.interfaceIpv4??{}).filter(i=>i.mode==="static").map(i=>i.address)
  ]).filter(Boolean);
 }
 function newInternetDomain(){
  const domains=[...internet.ports,...s.assets.flatMap(a=>[a.boxConfig?.wanDomain,...Object.values(a.cellularConfig??{})].filter(Boolean))];
  const retained=s.assets.flatMap(a=>[a.boxConfig?.wanDhcpLease?.address,...Object.values(a.interfaceIpv4??{}).filter(i=>i.mode==="dhcp").map(i=>i.address)].filter(Boolean));
  return allocateInternetDomain(internet.nextPort,domains,[...internetReservedAddresses(),...retained]);
 }
 function addInternetPort(type){
  if(!Object.hasOwn(internetPlug,type))return result(false,"invalid_connector","Choisir un raccordement Ethernet cuivre ou LC.");
  if(!Number.isSafeInteger(internet.nextPort+1))return result(false,"id_exhausted","Identifiants épuisés.");
  const domain=newInternetDomain();
  if(!domain)return result(false,"wan_pool_exhausted","Espace IPv4 Internet épuisé.");
  const port={id:"internet-port-"+internet.nextPort++,type,...domain};
  internet.ports.push(port);internetPortIds.set(port.id,port);s.internet=internet;s.revision++;
  internetUnavailable.delete(type);
  return result(true,"internet_port_created","Point de raccordement Internet disponible.",{port:clone(port)});
 }
 function replenishInternet(types){
  if(!automaticInternet)return [];
  const occupied=new Set(s.cables.flatMap(c=>c.ends.map(end=>end?.portId)));
  const failures=[];
  for(const type of types){
   if(internet.ports.some(p=>p.type===type&&!occupied.has(p.id))){
    internetUnavailable.delete(type);
    continue;
   }
   const added=addInternetPort(type);
   if(!added.success){
    const failure={type,code:added.code,message:internetMedium(type)+" : "+added.message};
    internetUnavailable.set(type,failure);
    failures.push(failure);
   }
  }
  return failures;
 }
 function removeInternetPort(portId){
  if(!internetPortIds.has(portId))return result(false,"not_found","Point Internet introuvable.");
  if(occupiedBy(portId))return result(false,"port_occupied","Débrancher le câble avant de retirer ce point Internet.");
  const {type}=internetPortIds.get(portId);
  if(automaticInternet&&!internet.ports.some(p=>p.id!==portId&&p.type===type&&!occupiedBy(p.id))){
   const replacement=addInternetPort(type);
   if(!replacement.success)return replacement;
  }
  internet.ports.splice(internet.ports.findIndex(p=>p.id===portId),1);
  internetPortIds.delete(portId);s.revision++;
  return result(true,"internet_port_removed","Point de raccordement Internet retiré.");
 }
 const internetMedium=type=>type==="ethernet-fibre"?"LC":"RJ45";
 const getInternet=()=>({id:internetId,name:"Internet",ports:internet.ports.map(p=>({...p,plan:internetAddressPlan(p)})),
  ...(automaticInternet?{unavailable:clone([...internetUnavailable.values()])}: {})});
 const cablePoint=(cableId,end)=>s.cables.find(c=>c.id===cableId)?.ends[end]??null;
 const occupiedBy=portId=>s.cables.find(c=>c.ends.some(x=>x?.portId===portId));
 function createCable(raw={}){
  const ends=raw.connectors??["rj45-male","rj45-male"];
  if(!Array.isArray(ends)||ends.length!==2||ends.some(x=>!cableConnectors.includes(x)))
   return result(false,"invalid_connector","Connecteur inconnu. Choisir un connecteur pour chaque extrémité.");
  const c={id:"cable-"+s.nextCable++,connectors:[...ends],ends:[null,null]};
  s.cables.push(c);s.revision++;
  return result(true,"cable_created","Câble créé, ses deux extrémités sont libres.",{cable:clone(c)});
 }
 function validateCableEnd(c,end,portId){
  const found=findPort(portId);
  if(!c)return result(false,"not_found","Câble introuvable.");
  if(end!==0&&end!==1)return result(false,"invalid_end","Extrémité A ou B attendue.");
  if(!found)return result(false,"not_found","Port introuvable.");
  if(c.ends[end]?.portId===portId)return result(true,"already_connected","Extrémité déjà raccordée.");
  if(c.ends[end])return result(false,"end_connected","Débrancher cette extrémité avant de la raccorder ailleurs.");
  if(c.ends[1-end]?.portId===portId)return result(false,"same_port","Un câble ne peut pas relier un port à lui-même.");
  if(isInternalPort(portId)||c.internalBoxId)return result(false,"internal_connection","Liaison interne de box protégée.");
  if(!s.explicitInternet&&s.assets.some(a=>a.boxConfig?.ports?.wanPortId===portId))
   return result(false,"box_wan_virtual","Le WAN de la box est relié directement à Internet simulé : aucun câble à raccorder.");
  if(occupiedBy(portId))return result(false,"port_occupied","Ce port possède déjà un câble.");
  if(found.internet&&internetPortIds.has(c.ends[1-end]?.portId))
   return result(false,"internet_loop","Un câble ne peut pas relier deux points Internet.");
  if(found.internet&&!c.connectors.every(plug=>plug===internetPlug[found.port.type]))
   return result(false,"incompatible_connector","Le raccordement Internet exige deux connecteurs du même média.");
  const socket=found.infrastructure?"rj45-female":physicalPortConnector[found.port.type];
  if(!socket)return result(false,"unsupported_port","Ce type de port n'a pas encore de connecteur physique défini pour le raccordement.");
  if(!isCompatible(c.connectors[end],socket))
   return result(false,"incompatible_connector","Le connecteur du câble est incompatible avec ce port.");
  return result(true,"connectable","Raccordement possible.");
 }
 function connectedCable(cable,portId,message,details){
  const access=internetPortIds.get(portId);
  const warnings=access?replenishInternet([access.type]):[];
  return result(true,"connected",[message,...warnings.map(w=>w.message)].join(" "),
   {cable:clone(cable),...details,...(warnings.length?{warnings}:{})});
 }
 function connectCableEnd(cableId,end,portId){
  const c=s.cables.find(x=>x.id===cableId),check=validateCableEnd(c,end,portId);
  if(!check.success||check.code==="already_connected")return check;
  c.ends[end]={portId};findPort(portId).port.connectedCableIds=[c.id];s.revision++;
  return connectedCable(c,portId,"Extrémité raccordée.");
 }
 // Branchement rapide : aucune mutation avant validation des deux extrémités.
 function connectNewCable(fromPortId,toPortId,connectors){
  if(fromPortId===toPortId)return result(false,"same_port","Un câble ne peut pas relier un port à lui-même.");
  if(!Array.isArray(connectors)||connectors.length!==2||connectors.some(x=>!cableConnectors.includes(x)))
   return result(false,"invalid_connector","Connecteur inconnu.");
  const candidate={id:"cable-"+s.nextCable,connectors:[...connectors],ends:[null,null]};
  const first=validateCableEnd(candidate,0,fromPortId);if(!first.success)return first;
  candidate.ends[0]={portId:fromPortId};
  const second=validateCableEnd(candidate,1,toPortId);if(!second.success)return second;
  candidate.ends[1]={portId:toPortId};
  s.nextCable++;s.cables.push(candidate);
  for(const end of candidate.ends)findPort(end.portId).port.connectedCableIds=[candidate.id];
  s.revision++;
  const internetEnd=candidate.ends.find(end=>internetPortIds.has(end.portId));
  return connectedCable(candidate,internetEnd?.portId,"Câble "+candidate.id+" raccordé.",{cableId:candidate.id});
 }
 function disconnectCableEnd(cableId,end){
  const c=s.cables.find(x=>x.id===cableId);
  if(!c)return result(false,"not_found","Câble introuvable.");
  if(end!==0&&end!==1)return result(false,"invalid_end","Extrémité A ou B attendue.");
  if(!c.ends[end])return result(false,"end_free","Extrémité déjà libre.");
  if(c.internalBoxId)return result(false,"internal_connection","Liaison interne de box protégée.");
  const portId=c.ends[end].portId;
  const type=internetPortIds.get(portId)?.type;
  if(type)internetUnavailable.delete(type);
  const p=findPort(portId)?.port;
  if(p)p.connectedCableIds=p.connectedCableIds.filter(x=>x!==c.id);
  c.ends[end]=null;s.revision++;
  return result(true,"disconnected","Extrémité débranchée. Le câble reste inventorié.",{cable:clone(c)});
 }
 function updateCableConnectors(cableId,connectors){
  const c=s.cables.find(x=>x.id===cableId);
  if(!c)return result(false,"not_found","Câble introuvable.");
  if(c.internalBoxId)return result(false,"internal_connection","Liaison interne de box protégée.");
  if(!Array.isArray(connectors)||connectors.length!==2||connectors.some(x=>!cableConnectors.includes(x)))return result(false,"invalid_connector","Connecteur inconnu.");
  for(let i=0;i<2;i++)if(c.ends[i]){
   const found=findPort(c.ends[i].portId),socket=found?.infrastructure?"rj45-female":physicalPortConnector[found?.port?.type];
   if(!socket||!isCompatible(connectors[i],socket))
    return result(false,"incompatible_connector","Débrancher ou choisir un connecteur compatible avec le port raccordé.");
  }
  const access=c.ends.map(e=>internetPortIds.get(e?.portId)).find(Boolean);
  if(access&&!connectors.every(plug=>plug===internetPlug[access.type]))
   return result(false,"incompatible_connector","Le raccordement Internet exige deux connecteurs du même média.");
  c.connectors=[...connectors];s.revision++;
  return result(true,"cable_updated","Connecteurs modifiés.",{cable:clone(c)});
 }
 function deleteCable(cableId){
  const i=s.cables.findIndex(x=>x.id===cableId);
  if(i<0)return result(false,"not_found","Câble introuvable.");
  const c=s.cables[i];if(c.internalBoxId)return result(false,"internal_connection","Liaison interne de box protégée.");
  for(const end of c.ends){
   if(!end)continue;
   const type=internetPortIds.get(end.portId)?.type;
   if(type)internetUnavailable.delete(type);
   const p=findPort(end.portId)?.port;
   if(p)p.connectedCableIds=p.connectedCableIds.filter(x=>x!==c.id);
  }
  s.cables.splice(i,1);s.revision++;
  return result(true,"cable_deleted","Câble supprimé de l’inventaire.");
 }
 function listCablePoints(){
  const cablesByPort=new Map();
  for(const cable of s.cables)for(const end of cable.ends)
   if(end)cablesByPort.set(end.portId,cable);
  const otherPoints=[
   ...s.assets.flatMap(a=>a.ports.filter(p=>p.connector!==null&&!isInternalPort(p.id)&&(s.explicitInternet||p.id!==a.boxConfig?.ports?.wanPortId)).map(p=>({
    portId:p.id,assetId:a.id,assetName:a.name,portName:p.name,portType:p.type,
    socket:physicalPortConnector[p.type]||null,occupied:cablesByPort.has(p.id)
   }))),
   ...[...s.wallOutlets,...s.panels].flatMap(obj=>obj.ports.flatMap(slot=>
    ["front","back"].map(side=>({
     portId:slot[side].id,infrastructureId:obj.id,assetName:obj.name+" ("+(obj.placeId?placePath(obj.placeId):obj.location)+")",
     portName:slot.label+" / "+(side==="front"?"avant":"arrière"),
     portType:"ethernet-rj45",socket:"rj45-female",occupied:cablesByPort.has(slot[side].id),
     side,slotId:slot.id
    }))
   ))
  ];
  const byId=new Map(otherPoints.map(p=>[p.portId,p]));
  const internetPoints=internet.ports.map(p=>{
   const cable=cablesByPort.get(p.id);
   const peer=byId.get(cable?.ends.find(end=>end&&end.portId!==p.id)?.portId);
   const medium=internetMedium(p.type),portName=medium+"_"+p.id.slice(14);
   const description=peer?peer.assetName+" / "+peer.portName:cable?"Câble raccordé à une seule extrémité":"Libre";
   return {portId:p.id,internetId,assetName:"Internet",portName,portType:p.type,
    socket:physicalPortConnector[p.type],occupied:!!cable,
    displayLabel:"Internet / "+(cable?portName:medium)+" ("+description+")"};
  });
  return clone([...internetPoints,...otherPoints]);
 }
 // Graphe de continuité strictement physique. Une prise et un port de panneau
 // relient leurs deux faces, mais un switch ne crée aucun lien automatique entre ports.
 function explorePhysicalPath(fromPortId,toPortId){
  const points=clone([
   ...s.assets.flatMap(a=>a.ports.filter(p=>p.connector!==null).map(p=>({
    portId:p.id,assetId:a.id,assetName:a.name,portName:p.name,portType:p.type,
    socket:physicalPortConnector[p.type]||null,occupied:!!occupiedBy(p.id)
   }))),
   ...listCablePoints().filter(x=>x.infrastructureId||x.internetId)
  ]),byId=new Map(points.map(p=>[p.portId,p]));
  if(!byId.has(fromPortId)||!byId.has(toPortId))
   return result(false,"not_found","Point de raccordement introuvable.");
  const neighbors=new Map(points.map(p=>[p.portId,[]]));
  const link=(a,b,kind,id)=>{
   if(!neighbors.has(a)||!neighbors.has(b))return;
   neighbors.get(a).push({to:b,kind,id});
   neighbors.get(b).push({to:a,kind,id});
  };
  // Continuité interne passive de la prise ou du connecteur du panneau.
  for(const obj of [...s.wallOutlets,...s.panels])
   for(const slot of obj.ports)link(slot.front.id,slot.back.id,"passage",slot.id);
  if(s.explicitInternet)for(const a of s.assets){
   const c=a.boxConfig;
   if(c?.mode==="bridge"&&a.status==="En service"&&a.poweredOn!==false)link(c.ports.lanPortIds[0],c.ports.wanPortId,"passage",a.id);
  }
  // Les deux bouts doivent être raccordés : câble à bout libre = pas de liaison.
  for(const cable of s.cables)
   if(cable.ends[0]?.portId&&cable.ends[1]?.portId)
    link(cable.ends[0].portId,cable.ends[1].portId,"cable",cable.id);
  const scan=start=>{
   const queue=[start],previous=new Map([[start,null]]),links=new Map();
   for(let index=0;index<queue.length;index++){
    const current=queue[index];
    for(const edge of neighbors.get(current)){
     if(previous.has(edge.to))continue;
     previous.set(edge.to,current);links.set(edge.to,edge);queue.push(edge.to);
    }
   }
   return {queue,previous,links};
  };
  const left=scan(fromPortId),right=scan(toPortId);
  const describe=id=>({
   ...byId.get(id),
   // Le statut de terminaison libre/occupée est celui du point de câble,
   // non la disponibilité de passage interne avant/arrière.
  });
  let path=[],segments=[];
  if(left.previous.has(toPortId)){
   const reverse=[];let cursor=toPortId;
   while(cursor!==null){reverse.push(cursor);cursor=left.previous.get(cursor);}
   const ids=reverse.reverse();
   path=ids.map(describe);
   segments=ids.slice(1).map((id,i)=>({
    fromPortId:ids[i],toPortId:id,
    kind:left.links.get(id).kind,id:left.links.get(id).id
   }));
  }
  const terminalPoints=scanResult=>scanResult.queue.filter(id=>
   !(neighbors.get(id)||[]).some(edge=>!scanResult.previous.has(edge.to))
   && (neighbors.get(id)||[]).filter(edge=>scanResult.previous.has(edge.to)).length<=1
  );
  return result(true,"explored",path.length?"Chemin physique continu trouvé.":"Aucun chemin physique continu entre ces deux points.",{
   connected:path.length>0,path,segments,
   fromReachable:left.queue.map(describe),
   toReachable:right.queue.map(describe),
   // Ces bornes décrivent les parcours observés ; elles ne suggèrent aucun câble à ajouter.
   fromEnds:terminalPoints(left).map(describe),
   toEnds:terminalPoints(right).map(describe)
  });
 }
 function createAsset(profileId,info,hardware=null){
  const p=getP(profileId);if(!p)return result(false,"not_found","Profil introuvable.");
  if(p.networkCapabilities.includes("box-internet"))
   return createBoxComposite(info?.name,profileId,info?.manufacturer);
  const name=trim(info?.name);if(!name)return result(false,"invalid_name","Nom de matériel obligatoire.");
  const status=info.status||"En service";
  if(!["En service","Hors service","En stock"].includes(status))return result(false,"invalid_status","Statut incorrect.");
  const beforeAsset=s.nextAsset,beforePort=s.nextPort,beforeGroup=s.nextPortGroup;
  let groups=p.portGroups,poe=p.poe;
  // La définition descriptive reste commune ; les ports intégrés et le PoE appartiennent à chaque actif.
  if(hardware!==null){
   if(!Array.isArray(hardware.portGroups)||typeof hardware.poe!=="boolean"||p.networkCapabilities.includes("wifi-ap")||hardware.poe&&!p.networkCapabilities.includes("ethernet-switching"))return result(false,"invalid_hardware","Composition matérielle incompatible.");
   const names=new Set(),validated=[];
   for(const raw of hardware.portGroups){
    const g={type:raw?.type,prefix:trim(raw?.prefix),start:Number(raw?.start),count:Number(raw?.count),digits:Number(raw?.digits??2)};
    if(!portGroupValid(g)||!Number.isInteger(g.digits)||g.digits<1||g.digits>5)return result(false,"invalid_port_group","Groupe de ports invalide.");
    for(const n of portNames(g)){if(names.has(n))return result(false,"port_name_exists","Nom de port en double.");names.add(n);}
    validated.push(g);
   }
   if((p.networkCapabilities.includes("ethernet-switching")||p.networkCapabilities.includes("ipv4-router"))&&validated.filter(g=>["ethernet-rj45","ethernet-fibre"].includes(g.type)).reduce((n,g)=>n+g.count,0)<2)return result(false,"capability_requires_ports","Deux ports Ethernet au minimum sont nécessaires.");
   groups=validated.map(g=>p.portGroups.find(q=>["type","prefix","start","count","digits"].every(k=>q[k]===g[k]))??{...g,id:"portgroup-"+s.nextPortGroup++});poe=hardware.poe;
  }
  const a={id:"asset-"+s.nextAsset++,profileId,name,manufacturer:trim(info.manufacturer),model:trim(info.model),serialNumber:trim(info.serialNumber),status,location:trim(info.location),placeId:null,reservable:!!info.reservable,values:Object.fromEntries(p.fields.map(f=>[f.key,null])),ports:buildPorts(groups,"integrated"),networkCapabilities:clone(p.networkCapabilities),poe};
  if(p.processorInventory===true){a.processors=[];a.ramModules=[];a.disks=[];}
  if(p.netcamProfile===true)a.netCamera=cameraComponentData();
  if(nativeProfileName(p)==="Imprimante laser monochrome")a.printerConsumables={toner:100,drum:100};
  if(["Imprimante laser couleur","Photocopieur multifonction laser couleur"].includes(nativeProfileName(p)))a.printerConsumables={toner:100,cyan:100,magenta:100,yellow:100,drum:100};
  if(nativeProfileName(p)==="Photocopieur multifonction laser couleur")a.scanner=scannerComponentData();
  if(a.networkCapabilities.includes("vlan")){
   a.vlanConfig=vlanDefault(a);
   a.managementConfig=managementDefault(a);
  }
  if(a.networkCapabilities.includes("inter-vlan-routing"))
   a.routingConfig={assetId:a.id,routingEnabled:false,interfaces:{}};
  if(a.networkCapabilities.includes("ip-helper"))
   a.ipHelperConfig={assetId:a.id,helpers:{}};
  if(a.networkCapabilities.includes("dhcp-server"))
   a.dhcpServerConfig={assetId:a.id,enabled:false,pools:[]};
  if(a.networkCapabilities.includes("dns-server"))
   a.dnsServerConfig={assetId:a.id,enabled:false,zones:[]};
  if(a.networkCapabilities.includes("ipv4-router"))a.routerConfig=routerDefaults(a);
   if(a.networkCapabilities.includes("wifi-ap")){a.wifiConfig=wifiDefault(a);a.managementConfig??=managementDefault(a);}
   try{assignNewMacs(a,a.ports,{management:true});}catch(e){
    s.nextAsset=beforeAsset;s.nextPort=beforePort;s.nextPortGroup=beforeGroup;
    return result(false,"mac_allocation_failed",e.message);
   }
   s.assets.push(a);s.revision++;return result(true,"asset_created","Matériel créé.",{asset:clone(a)});
 }
 function setBoxMode(id,mode){
   const a=getA(id);if(!a?.boxConfig)return result(false,"box_missing","Box introuvable.");
   if(!["router","bridge"].includes(mode))return result(false,"invalid_box_mode","Mode de box invalide.");
   if(a.boxConfig.mode===mode)return result(true,"unchanged","Mode déjà sélectionné.",{mode});
   a.boxConfig.mode=mode;s.revision++;
   return result(true,"box_mode_updated","Mode de fonctionnement enregistré.",{mode});
  }
  function setBoxDhcpState(id,dhcpState){
   const a=getA(id);if(!a?.boxConfig)return result(false,"box_missing","Box introuvable.");
   if(!validBoxDhcpState(dhcpState))return result(false,"invalid_dhcp_state","État DHCP invalide.");
   a.boxConfig.dhcpState=clone(dhcpState);s.revision++;
   return result(true,"box_dhcp_state_updated","Baux DHCP sauvegardés.");
  }
  function setBoxLanConfig(id,lan){
  const a=getA(id);if(!a?.boxConfig)return result(false,"box_missing","Box introuvable.");
  if(!validBoxLan(a,lan))return result(false,"invalid_box_lan","Réseau LAN ou DHCP de la box invalide.");
  a.boxConfig.lan=clone(lan);s.revision++;
  return result(true,"box_lan_updated","LAN et DHCP de la box enregistrés.",{lan:clone(lan)});
 }
 function setBoxWanConfig(id,wan){
  const a=getA(id);if(!a?.boxConfig)return result(false,"box_missing","Box introuvable.");
  if(!validBoxWan(wan))return result(false,"invalid_box_wan","Configuration IPv4 WAN invalide.");
  a.boxConfig.wan=clone(wan);
  s.revision++;
  return result(true,"box_wan_updated","Configuration WAN IPv4 enregistrée.",{wan:clone(wan),effective:effectiveBoxWan(a.boxConfig)});
 }
 function setBoxPatRules(id,rules){
  const a=getA(id);if(!a?.boxConfig)return result(false,"box_missing","Box introuvable.");
  if(!Array.isArray(rules))return result(false,"invalid_box_pat","Liste PAT invalide.");
  const port=n=>Number.isInteger(n)&&n>=1&&n<=65535;
  const ip=address=>routerIpv4(address);
  const lan=a.boxConfig.lan,parts=x=>x.split(".").reduce((n,o)=>(n*256+Number(o))>>>0,0);
  const mask=(0xffffffff<<(32-lan.prefix))>>>0,net=parts(lan.address)&mask;
  const keys=new Set(),ids=new Set();
  for(const r of rules){
   if(!r||typeof r.id!=="string"||!/^pat-[1-9][0-9]*$/.test(r.id)||ids.has(r.id)||
      r.wanPortId!==a.boxConfig.ports.wanPortId||
      !["tcp","udp"].includes(r.protocol)||!port(r.externalPort)||!port(r.internalPort)||
      !ip(r.internalAddress)||r.internalAddress===lan.address||
      (parts(r.internalAddress)&mask)!==net||typeof r.enabled!=="boolean")
    return result(false,"invalid_box_pat","Règle PAT invalide ou adresse hors LAN.");
   const key=r.protocol+":"+r.externalPort;
   if(keys.has(key))return result(false,"pat_conflict","Port WAN déjà redirigé.");
   keys.add(key);ids.add(r.id);
  }
  a.boxConfig.patRules=clone(rules);s.revision++;
  return result(true,"box_pat_updated","Règles PAT entrantes enregistrées.",{rules:clone(rules)});
 }
 function setBoxWifiConfig(id,wifi){
  const a=getA(id);if(!a?.boxConfig)return result(false,"box_missing","Box introuvable.");
  if(!validBoxWifi(a,wifi))return result(false,"invalid_box_wifi","Wi-Fi de la box invalide.");
  a.boxConfig.wifi=clone(wifi);s.revision++;
  return result(true,"box_wifi_updated","Wi-Fi de la box enregistré.",{wifi:clone(wifi)});
 }
 function setAssetWifiConfig(id,config){
  const a=getA(id);if(!a?.networkCapabilities.includes("wifi-ap"))return result(false,"capability_missing","Point d’accès Wi-Fi introuvable.");
  if(!validWifiConfig(a,config))return result(false,"invalid_wifi_config","Configuration Wi-Fi refusée sans modification.");
  a.wifiConfig=clone(config);s.revision++;return result(true,"wifi_config_updated","Configuration Wi-Fi enregistrée.",{config:clone(config)});
 }
 function setAssetRouterConfig(id,config){
  const a=getA(id);if(!a?.networkCapabilities.includes("ipv4-router"))return result(false,"capability_missing","Routeur introuvable.");
  if(!routerValid(a,config)||!validSiteVpnMutation(a.routerConfig,config)||Object.values(config.interfaces).some(i=>i.mode==="static"&&(i.prefix<1||i.prefix>30)))return result(false,"invalid_router_config","Configuration des interfaces refusée.");
  const candidate={...a,routerConfig:config};
  if(a.dhcpServerConfig&&!validAssetDhcpServer(candidate,a.dhcpServerConfig))
   return result(false,"dhcp_pool_references_interface","Plage DHCP liée à une interface : corriger la plage avant de modifier le port.");
  if(a.ipHelperConfig&&!validIpHelperConfiguration(candidate,a.ipHelperConfig))
   return result(false,"helper_references_interface","IP Helper incompatible avec la nouvelle interface.");
  const before=a.routerConfig?.remoteVpn,after=config.remoteVpn;
  if(before?.enabled&&(!after?.enabled||["wanPortId","lanPortId","vpnNetwork","vpnPrefix"].some(k=>before[k]!==after[k])||JSON.stringify(a.routerConfig.interfaces?.[before.wanPortId])!==JSON.stringify(config.interfaces?.[after.wanPortId])||before.transport?.protocol!==after.transport?.protocol||before.transport?.port!==after.transport?.port||
   config.interfaces?.[after.lanPortId]?.role!=="lan"||config.interfaces?.[after.lanPortId]?.mode!=="static"))bumpVpn(id);
  for(const old of vpnAccounts(before)){const next=vpnAccounts(after).find(x=>x.username===old.username);if(old.enabled!==false&&(!next||next.enabled===false||next.password!==old.password))bumpAccount(id,old.username);}
  for(const [portId,iface] of Object.entries(config.interfaces)){
   const old=a.routerConfig.interfaces[portId];
   if(a.interfaceIpv4?.[portId]&&(old.role!==iface.role||old.mode!==iface.mode)){
    delete a.interfaceIpv4[portId];
    if(!Object.keys(a.interfaceIpv4).length)delete a.interfaceIpv4;
   }
  }
  a.routerConfig=clone(config);s.revision++;return result(true,"router_updated","Interfaces enregistrées.",{config:clone(a.routerConfig)});
 }
 function hostedService(id,{service,action,confirmed}){
  const a=getA(id);
  const fail=message=>result(false,"invalid_hosted_service",message);
  if(!["dns","dhcp"].includes(service)||!hostedServer(a,getP(a?.profileId)))
   return fail("Un matériel de type Serveur est requis.");
  const key=service+"ServerConfig",cap=service+"-server",timer=service+"RestartAt";
  const config=a[key];
  if(a[timer]!==undefined&&action!=="resume")return fail("Redémarrage en cours.");
  if(action==="install"){
   if(config)return fail("Service déjà installé.");
   if(!a.ports.some(isEthernetPort))return fail("Interface Ethernet requise.");
   a.networkCapabilities.push(cap);
   a[key]={assetId:id,enabled:false,...(service==="dns"?{zones:[]}:{pools:[]})};
  }else if(!config)return fail("Service absent.");
  else if(action==="uninstall"){
   if(confirmed!==true)return fail("Confirmer la désinstallation.");
   delete a[key];
   a.networkCapabilities=a.networkCapabilities.filter(c=>c!==cap);
  }else if(action==="stop")config.enabled=false;
  else if(["start","restart","resume"].includes(action)){
   if(action==="restart"){
    if(!config.enabled)return fail("Démarrer le service avant de le redémarrer.");
    config.enabled=false;
    a[timer]=Date.now()+3000;
   }else{
    if(action==="resume"&&!(a[timer]<=Date.now()))return fail("Échéance invalide.");
    delete a[timer];
    config.enabled=true;
   }
  }else return fail("Action inconnue.");
  s.revision++;
  return result(true,"hosted_service_updated","Service mis à jour.");
 }
 function setAssetDnsServerConfig(id,config){
  const a=getA(id);
  if(!a)return result(false,"not_found","Équipement introuvable.");
  if(a.dnsRestartAt||!validAssetDnsServer(a,config))
   return result(false,"invalid_dns_config","Configuration du serveur DNS refusée.");
  a.dnsServerConfig=clone(config);s.revision++;
  return result(true,"dns_config_updated","Configuration DNS enregistrée.",{config:clone(config)});
 }
 function setAssetDhcpServerConfig(id,config){
  const a=getA(id);
  if(!a)return result(false,"not_found","Équipement introuvable.");
  if(a.dhcpRestartAt||!validAssetDhcpServer(a,config))
   return result(false,"invalid_dhcp_config","Configuration du serveur DHCP refusée.");
  a.dhcpServerConfig=clone(config);s.revision++;
  return result(true,"dhcp_config_updated","Configuration DHCP enregistrée.",{config:clone(config)});
 }
 function setAssetManagementConfig(id,config){
  const a=getA(id);
  if(!a)return result(false,"not_found","Équipement introuvable.");
  if(!validManagement(a,config))
   return result(false,"invalid_management","Configuration IP de gestion refusée.");
  a.managementConfig=clone(config);s.revision++;
  return result(true,"management_updated","Adresse IP de gestion enregistrée.",{config:clone(a.managementConfig)});
 }
 function setAssetVlanConfig(id,config){
  const a=getA(id);if(!a)return result(false,"not_found","Équipement introuvable.");
  if(!validVlanConfiguration(a,config))return result(false,"invalid_vlan_config","Configuration VLAN refusée sans modification.");
  const candidate={...a,vlanConfig:config};
  if(a.dhcpServerConfig&&!validAssetDhcpServer(candidate,a.dhcpServerConfig))
   return result(false,"dhcp_pool_references_vlan","Configuration DHCP liée au VLAN.");
  if(a.routingConfig&&!validRoutingConfiguration(candidate,a.routingConfig))
   return result(false,"routing_references_vlan","Interface L3 liée au VLAN : utiliser la renumérotation avec report.");
  if(a.ipHelperConfig&&!validIpHelperConfiguration(candidate,a.ipHelperConfig))
   return result(false,"helper_references_vlan","IP Helper lié au VLAN : utiliser la renumérotation avec report.");
  a.vlanConfig=clone(config);s.revision++;
  return result(true,"vlan_config_updated","Configuration VLAN enregistrée.",{config:clone(a.vlanConfig)});
 }
 // Modifier un VLAN et ses références métier ensemble, ou ne rien changer.
 function updateAssetVlanDefinition(id,vlanId,number,name){
  const a=getA(id);
  if(!a?.vlanConfig)return result(false,"not_found","Switch administrable introuvable.");
  const current=a.vlanConfig.vlans.find(v=>v.id===vlanId);
  if(!current)return result(false,"vlan_missing","VLAN introuvable.");
  if(!Number.isInteger(number)||number<1||number>4094||
     typeof name!=="string"||!trim(name))
   return result(false,"invalid_vlan","Numéro ou nom de VLAN invalide.");
  if(current.number===1&&number!==1)
   return result(false,"default_vlan","Le VLAN 1 ne peut pas être renuméroté.");
  if(a.vlanConfig.vlans.some(v=>v.id!==vlanId&&v.number===number))
   return result(false,"vlan_number_exists","Ce numéro de VLAN est déjà utilisé.");
  const oldNumber=current.number,draft=clone(a);
  const selected=draft.vlanConfig.vlans.find(v=>v.id===vlanId);
  selected.number=number;selected.name=trim(name);
  if(oldNumber!==number){
   const from=String(oldNumber),to=String(number),oldHelper="vlan:"+from,newHelper="vlan:"+to;
   if(draft.routingConfig&&Object.hasOwn(draft.routingConfig.interfaces,from)){
    if(Object.hasOwn(draft.routingConfig.interfaces,to))
     return result(false,"routing_conflict","Une interface utilise déjà le nouveau numéro de VLAN.");
    draft.routingConfig.interfaces[to]=draft.routingConfig.interfaces[from];
    delete draft.routingConfig.interfaces[from];
   }
   if(draft.ipHelperConfig&&Object.hasOwn(draft.ipHelperConfig.helpers,oldHelper)){
    if(Object.hasOwn(draft.ipHelperConfig.helpers,newHelper))
     return result(false,"helper_conflict","Un IP Helper utilise déjà le nouveau numéro de VLAN.");
    draft.ipHelperConfig.helpers[newHelper]=draft.ipHelperConfig.helpers[oldHelper];
    delete draft.ipHelperConfig.helpers[oldHelper];
   }
   for(const pool of draft.dhcpServerConfig?.pools??[])
    if(pool.vlanNumber===oldNumber)pool.vlanNumber=number;
  }
  if(!validVlanConfiguration(draft,draft.vlanConfig)||
     draft.routingConfig&&!validRoutingConfiguration(draft,draft.routingConfig)||
     draft.ipHelperConfig&&!validIpHelperConfiguration(draft,draft.ipHelperConfig)||
     draft.dhcpServerConfig&&!validAssetDhcpServer(draft,draft.dhcpServerConfig))
   return result(false,"vlan_update_invalid","Modification VLAN refusée sans changement.");
  a.vlanConfig=draft.vlanConfig;
  if(draft.routingConfig)a.routingConfig=draft.routingConfig;
  if(draft.ipHelperConfig)a.ipHelperConfig=draft.ipHelperConfig;
  if(draft.dhcpServerConfig)a.dhcpServerConfig=draft.dhcpServerConfig;
  s.revision++;
  return result(true,"vlan_updated","VLAN mis à jour et références associées conservées.",{vlan:clone(selected)});
 }
 function removeAssetVlanDefinition(id,vlanId){
  const a=getA(id);
  if(!a?.vlanConfig)return result(false,"not_found","Switch administrable introuvable.");
  const v=a.vlanConfig.vlans.find(x=>x.id===vlanId);
  if(!v)return result(false,"vlan_missing","VLAN introuvable.");
  if(v.number===1)return result(false,"default_vlan","Le VLAN 1 ne peut pas être supprimé.");
  if(Object.values(a.vlanConfig.ports).some(p=>
    p.mode==="access"?p.vlanId===v.id:p.allowedVlanIds?.includes(v.id)))
   return result(false,"vlan_used_by_ports","VLAN utilisé par un port : modifier d’abord son affectation.");
  if(a.routingConfig&&Object.hasOwn(a.routingConfig.interfaces,String(v.number)))
   return result(false,"vlan_used_by_routing","VLAN utilisé par une interface IPv4 L3.");
  if(a.ipHelperConfig&&Object.hasOwn(a.ipHelperConfig.helpers,"vlan:"+v.number))
   return result(false,"vlan_used_by_helper","VLAN utilisé par IP Helper.");
  if(a.dhcpServerConfig?.pools.some(pool=>pool.vlanNumber===v.number))
   return result(false,"vlan_used_by_dhcp","VLAN utilisé par une plage DHCP.");
  const next=clone(a.vlanConfig);
  next.vlans=next.vlans.filter(x=>x.id!==v.id);
  if(!validVlanConfiguration({...a,vlanConfig:next},next))
   return result(false,"invalid_vlan_config","Suppression VLAN refusée.");
  a.vlanConfig=next;s.revision++;
  return result(true,"vlan_removed","VLAN supprimé.",{vlanId});
 }
 function setAssetRoutingConfig(id,config){
  const asset=getA(id);
  if(!asset)return result(false,"not_found","Équipement introuvable.");
  if(!validRoutingConfiguration(asset,config))
   return result(false,"invalid_routing_config","Configuration du routage refusée sans modification.");
  asset.routingConfig=clone(config);s.revision++;
  return result(true,"routing_config_updated","Configuration du routage enregistrée.",{config:clone(asset.routingConfig)});
 }
 function setAssetIpHelperConfig(id,config){
  const a=getA(id);
  if(!a)return result(false,"not_found","Équipement introuvable.");
  if(!validIpHelperConfiguration(a,config))
   return result(false,"invalid_ip_helper_config","Configuration IP Helper refusée sans modification.");
  a.ipHelperConfig=clone(config);s.revision++;
  return result(true,"ip_helper_config_updated","Configuration IP Helper enregistrée.",{config:clone(a.ipHelperConfig)});
 }
 // L’assemblage peut refuser la projection après un retrait pourtant valide
 // dans le registre. Revenir sur place préserve les sessions liées au registre.
 function checkpointAssetRemoval(before){
  const assetEpochs=new Map(vpnEpochs), portEpochs=new Map(vpnPortEpochs);
  return ()=>{
   for(const key of ["assets","cables","detachedDisks","volumeReaders","revision"])s[key]=before[key];
   vpnEpochs.clear();
   vpnPortEpochs.clear();
   for(const [id,value] of assetEpochs)vpnEpochs.set(id,value);
   for(const [id,value] of portEpochs)vpnPortEpochs.set(id,value);
  };
 }
 function removeAsset(id){
  const index=s.assets.findIndex(a=>a.id===id);
  if(index<0)return result(false,"not_found","Équipement introuvable.");
  const asset=s.assets[index];
  if(s.raids.some(g=>g.assetId===id))return result(false,"raid_in_use","Dissoudre les grappes RAID avant de supprimer cet équipement.");
  const ports=new Set(asset.ports.map(p=>p.id));
  const connected=s.cables.some(c=>c.internalBoxId!==id&&c.ends.some(e=>e&&ports.has(e.portId)));
  if(connected)return result(false,"asset_connected",asset.boxConfig
   ?"Débrancher les câbles externes avant de supprimer la box."
   :"Débrancher tous les câbles des ports de cet équipement avant de le supprimer.");
  const wifiDisconnected=[];
  for(const client of s.assets){
   if(client.id===id)continue;
   for(const [portId,config] of Object.entries(client.clientWifi??{})){
    if(config.association?.apId!==id)continue;
    delete config.association;
    bumpVpnPort(client.id,portId);
    wifiDisconnected.push({assetId:client.id,portId});
   }
  }
  bumpVpn(id);
  if(asset.boxConfig)s.cables=s.cables.filter(c=>c.internalBoxId!==id);
  else{
   clearReaders(x=>x.assetId===id);
   s.detachedDisks.push(...(asset.disks??[]));
  }
  s.assets.splice(index,1);s.revision++;
  return result(true,"asset_removed",asset.boxConfig?"Box composite supprimée.":"Équipement supprimé. Les câbles et disques restent dans l’inventaire.",{assetId:id,wifiDisconnected});
 }

 // Création atomique de la structure d'une box : un actif, deux câbles internes
 // canoniques, visibles par le moteur mais protégés du brassage utilisateur.
 function createBoxComposite(name="BOX-01",existingProfileId=null,manufacturer=""){
  const domain=s.explicitInternet?null:newInternetDomain();
  if(!s.explicitInternet&&(!domain||!Number.isSafeInteger(internet.nextPort+1)))return result(false,"wan_pool_exhausted","Espace IPv4 Internet épuisé.");

  name=trim(name);
  if(!name)return result(false,"invalid_name","Nom de box obligatoire.");
  const old=existingProfileId?s.profiles.find(p=>p.id===existingProfileId):
   s.profiles.find(p=>p.networkCapabilities.includes("box-internet"));
  if(existingProfileId&&!old?.networkCapabilities.includes("box-internet"))
   return result(false,"invalid_profile","Profil de box invalide.");
  const beforeCounters={nextProfile:s.nextProfile,nextPortGroup:s.nextPortGroup,nextAsset:s.nextAsset,nextPort:s.nextPort};
  const profileId=old?.id??"profile-"+s.nextProfile++;
  const groups=old?.portGroups??[
   {id:"group-"+s.nextPortGroup++,type:"ethernet-rj45",prefix:"WAN",start:1,count:1,digits:1},
   {id:"group-"+s.nextPortGroup++,type:"ethernet-rj45",prefix:"LAN",start:1,count:6,digits:1},
   {id:"group-"+s.nextPortGroup++,type:"ethernet-rj45",prefix:"RTLAN",start:1,count:1,digits:1},
   {id:"group-"+s.nextPortGroup++,type:"ethernet-rj45",prefix:"APETH",start:1,count:1,digits:1},
   {id:"group-"+s.nextPortGroup++,type:"wifi",prefix:"RADIO",start:1,count:1,digits:1}
  ];
  const profile={id:profileId,name:"Box Internet (composition interne)",fields:[],portGroups:groups,
   networkCapabilities:["box-internet"],poe:false};
  const id="asset-"+s.nextAsset++;
  const ports=buildPorts(groups,"integrated");
  try{assignNewMacs({id,manufacturer:trim(manufacturer)},ports);}catch(e){
   Object.assign(s,beforeCounters);return result(false,"mac_allocation_failed",e.message);
  }
  const byName=key=>ports.find(p=>p.name===key).id;
  const internalPortIds=[byName("LAN5"),byName("LAN6"),byName("RTLAN1"),byName("APETH1")];
  const links=[
   [byName("LAN5"),byName("APETH1")],
   [byName("LAN6"),byName("RTLAN1")]
  ];
  const internalCableIds=[];
  for(const [from,to] of links){
   const cableId="cable-"+s.nextCable++;
   s.cables.push({id:cableId,connectors:["rj45-male","rj45-male"],
    ends:[{portId:from},{portId:to}],internalBoxId:id});
   ports.find(p=>p.id===from).connectedCableIds=[cableId];
   ports.find(p=>p.id===to).connectedCableIds=[cableId];
   internalCableIds.push(cableId);
  }
  const config={assetId:id,version:1,mode:"router",
   components:{router:{wanPortId:byName("WAN1"),lanPortId:byName("RTLAN1")},
    switch:{lanPortIds:[1,2,3,4,5,6].map(i=>byName("LAN"+i))},
    wifi:{ethernetPortId:byName("APETH1"),radioPortId:byName("RADIO1")}},
   ports:{wanPortId:byName("WAN1"),lanPortIds:[1,2,3,4].map(i=>byName("LAN"+i))},
   internalPortIds,internalCableIds,
   wan:defaultBoxWan(),
   wanDhcpLease:null,
   patRules:[],
   lan:{address:"192.168.1.1",prefix:24,dhcpEnabled:true,
    pools:[{id:"box-lan",portId:byName("RTLAN1"),
     start:"192.168.1.100",end:"192.168.1.200",prefix:24,
     gateway:"192.168.1.1",dns:["192.168.1.1"],leaseSeconds:3600}]},
   wifi:{enabled:true,radios:defaultWifiRadios(),
    ssids:[{id:"ssid-1",name:"BOX-WIFI",enabled:true,security:"wpa2-personal",password:"12345678",
      bands:["2.4","5"],clientIsolation:false}]}};
  if(domain){
   config.wanDomain=domain;
   config.wanDhcpLease=initialBoxWan(domain);
   internet.nextPort++;s.internet=internet;
  }
  const asset={id,profileId,name,manufacturer:trim(manufacturer),model:"",serialNumber:"",
   status:"En service",location:"",placeId:null,reservable:false,values:{},
   ports,networkCapabilities:["box-internet"],poe:false,boxConfig:config};
  if(!old)s.profiles.push(profile);
  s.assets.push(asset);s.revision++;
  return result(true,"box_created","Box composite créée avec ses deux liaisons internes.",{
   asset:clone(asset),config:clone(config)});
 }

 function setAssetCellular(assetId,portId,{sim,active}){
  const a=getA(assetId);
  if(!a?.ports.some(p=>p.id===portId&&p.type==="cellular"))
   return result(false,"unsupported_interface","Interface cellulaire introuvable.");
  if(![null,"4G","5G","6G"].includes(sim)||typeof active!=="boolean"||active&&sim===null)
   return result(false,"invalid_cellular_config","Une SIM valide est requise pour activer la connexion.");
  const domain=a.cellularConfig?.[portId]??newInternetDomain();
  if(!domain)return result(false,"wan_pool_exhausted","Espace IPv4 Internet épuisé.");
  a.cellularConfig??={};
  if(!a.cellularConfig[portId]){
   if(!Number.isSafeInteger(internet.nextPort+1))return result(false,"id_exhausted","Identifiants épuisés.");
   internet.nextPort++;s.internet=internet;
  }
  a.cellularConfig[portId]={network:domain.network,prefix:domain.prefix,sim,active};
  s.revision++;
  return result(true,"cellular_updated","Connexion mobile enregistrée.");
 }
 function getAssetInterfaceMac(assetId,interfaceId){
  const a=getA(assetId);
  if(!a)return null;
  if(interfaceId==="management")return a.managementMacAddress??null;
  if(typeof interfaceId==="string"&&interfaceId.startsWith("svi:")){
   const vlan=a.vlanConfig?.vlans.find(v=>v.id===interfaceId.slice(4));
   return vlan&&a.routingConfig?.interfaces?.[String(vlan.number)]?a.sviMacAddress??null:null;
  }
  return a.ports.find(p=>p.id===interfaceId&&macEligible(p))?.macAddress??null;
 }
 function listAssetNetworkInterfaces(assetId){
  const a=getA(assetId);
  if(!a)return [];
  return clone(a.ports.filter(p=>p.type==="cellular"?a.cellularConfig?.[p.id]:clientNetworkTypes.includes(p.type)).map(p=>({
   ...p,ipv4:a.boxConfig&&(s.explicitInternet||a.boxConfig.wanDomain)&&a.boxConfig.mode==="router"&&p.id===a.boxConfig.ports.wanPortId&&a.boxConfig.wan.mode==="dhcp"?
    (a.boxConfig.wanDhcpLease?.address?{...blankDhcp(),...a.boxConfig.wanDhcpLease,status:"connected"}:blankDhcp()):
    a.routerConfig?.interfaces?.[p.id]?
    (a.routerConfig.interfaces[p.id].mode==="dhcp"?(a.interfaceIpv4?.[p.id]??blankDhcp()):a.routerConfig.interfaces[p.id].role==="wan"?a.routerConfig.interfaces[p.id]:(a.interfaceIpv4?.[p.id]??null)):
    a.interfaceIpv4?.[p.id]??(p.type==="cellular"?blankDhcp():null),clientWifi:p.type==="wifi"?(a.clientWifi?.[p.id]??null):null
  })));
 }
 function setAssetClientWifi(assetId,portId,configuration){
  const a=getA(assetId);
  if(!a)return result(false,"not_found","Équipement introuvable.");
  if(!a.ports.some(p=>p.id===portId&&p.type==="wifi"))
   return result(false,"unsupported_interface","Interface Wi-Fi introuvable.");
  if(configuration===null){
   if(a.clientWifi&&Object.hasOwn(a.clientWifi,portId)){
    delete a.clientWifi[portId];if(!Object.keys(a.clientWifi).length)delete a.clientWifi;
    s.revision++;
   }
   return result(true,"wifi_client_cleared","Association Wi-Fi retirée.");
  }
  if(!validClientWifi({[portId]:configuration},a.ports))
   return result(false,"invalid_wifi_client","SSID, sécurité ou mot de passe Wi-Fi invalide.");
  a.clientWifi??={};a.clientWifi[portId]=clone(configuration);s.revision++;
  return result(true,"wifi_client_updated","Paramètres client Wi-Fi enregistrés.");
 }
 function syncBoxWanLease(assetId,portId,configuration){
  const a=getA(assetId);
  if(!a?.boxConfig||(!s.explicitInternet&&!a.boxConfig.wanDomain)||a.boxConfig.mode!=="router"||a.boxConfig.wan.mode!=="dhcp"||portId!==a.boxConfig.ports.wanPortId||
     configuration?.mode!=="dhcp"||!ipv4InterfaceValid({[portId]:configuration},a.ports))
   return result(false,"unsupported_interface","Client DHCP WAN de la box indisponible.");
  const {address,prefix,gateway,dns}=configuration;
  a.boxConfig.wanDhcpLease=address?{address,prefix,gateway,dns:[...dns],source:"internet-simule"}:null;
  s.revision++;
  return result(true,"interface_ipv4_updated","Adressage WAN synchronisé.");
 }
 function setAssetInterfaceIpv4(assetId,portId,configuration){
  const a=getA(assetId);
  if(!a)return result(false,"not_found","Équipement introuvable.");
  // La box composite utilise ses configurations dédiées LAN et WAN.
  if(a.networkCapabilities?.includes("box-internet"))
   return result(false,"unsupported_interface","Utiliser les paramètres LAN ou WAN de la box.");
  if(!a.ports.some(p=>p.id===portId&&clientNetworkTypes.includes(p.type)))
   return result(false,"unsupported_interface","Interface IPv4 introuvable.");
  if(configuration===null){
   if(a.interfaceIpv4&&Object.hasOwn(a.interfaceIpv4,portId)){
    delete a.interfaceIpv4[portId];if(!Object.keys(a.interfaceIpv4).length)delete a.interfaceIpv4;
    s.revision++;
   }
   return result(true,"interface_ipv4_cleared","Adressage de l'interface retiré.");
  }
  if(!ipv4InterfaceValid({[portId]:configuration},a.ports)||configuration.prefix!==null&&(configuration.prefix<1||configuration.prefix>30))
   return result(false,"invalid_ipv4","Configuration IPv4 de l'interface invalide.");
  // Les conflits IPv4 relèvent du moteur réseau, pas de la saisie.
  a.interfaceIpv4??={};
  a.interfaceIpv4[portId]=clone(configuration);s.revision++;
  return result(true,"interface_ipv4_updated","Configuration IPv4 de l'interface enregistrée.");
 }
 function setAssetField(id,key,value){
  const a=getA(id),f=a&&getP(a.profileId)?.fields.find(f=>f.key===key);
  if(!f)return result(false,"not_found","Matériel ou champ introuvable.");
  if(key==="type_ordinateur"&&value!=="Serveur"&&(a.dhcpServerConfig||a.dnsServerConfig)&&standaloneDhcp(a.networkCapabilities))
   return result(false,"service_installed","Désinstaller DHCP et DNS avant de changer de type.");
  if(!valueValid(f,value))return result(false,"invalid_value","Type de valeur incorrect.");
  if(getP(a.profileId)?.name==="Scanner"&&key==="scanner_adf_capacite"&&!empty(value)&&(!Number.isInteger(value)||value<0))
   return result(false,"invalid_value","ADF : capacité entière positive ou zéro attendue.");
  if(nativeProfileName(getP(a.profileId))==="Imprimante laser monochrome"&&!empty(value)){
   if(key==="printer_bac1"&&(!Number.isInteger(value)||value<=0))
    return result(false,"invalid_value","Bac 1 : capacité entière strictement positive attendue.");
   if(key==="printer_vitesse"&&!(typeof value==="number"&&Number.isFinite(value)&&value>0))
    return result(false,"invalid_value","Vitesse : nombre strictement positif attendu.");
  }
  if(getP(a.profileId)?.name==="Écran"&&!screenFieldValueValid(key,value))
   return result(false,"invalid_value","Format incorrect pour ce champ.");
  a.values[key]=empty(value)?null:value;s.revision++;return result(true,"value_updated","Valeur enregistrée.");
 }
 function setAssetPrinterConsumables(id,levels){
  const a=getA(id);if(!a)return result(false,"not_found","Imprimante introuvable.");
  const color=["Imprimante laser couleur","Photocopieur multifonction laser couleur"].includes(nativeProfileName(getP(a.profileId)));
  if(!printerProfiles.includes(nativeProfileName(getP(a.profileId))))return result(false,"invalid_profile","Ce matériel n’est pas une imprimante laser.");
  if(!validPrinterConsumables(levels,color))return result(false,"invalid_consumables","Pourcentages entiers de 0 à 100 requis.");
  a.printerConsumables=color?{toner:levels.toner,cyan:levels.cyan,magenta:levels.magenta,yellow:levels.yellow,drum:levels.drum}:{toner:levels.toner,drum:levels.drum};s.revision++;
  return result(true,"consumables_updated","Consommables enregistrés.",{consumables:clone(a.printerConsumables)});
 }
 function setAssetPower(id,poweredOn){
  const a=getA(id);if(!a)return result(false,"not_found","Matériel introuvable.");
  if(typeof poweredOn!=="boolean")return result(false,"invalid_power","État alimentation invalide.");
  if((a.poweredOn!==false)===poweredOn)return result(true,"unchanged","État inchangé.",{poweredOn});
  a.poweredOn=poweredOn;bumpVpn(id);s.revision++;
  return result(true,"power_updated",poweredOn?"Équipement allumé.":"Équipement éteint.",{poweredOn});
 }
 function updateAsset(id,info){
  const a=getA(id);if(!a)return result(false,"not_found","Matériel introuvable.");
  if(!info||typeof info!=="object")return result(false,"invalid_asset","Données de matériel invalides.");
  if(info.name!==undefined&&!trim(info.name))return result(false,"invalid_name","Nom obligatoire.");
  if(info.status!==undefined&&!["En service","Hors service","En stock"].includes(info.status))return result(false,"invalid_status","Statut incorrect.");
  if(a.status==="En service"&&info.status!==undefined&&info.status!=="En service")bumpVpn(id);
  for(const key of common)if(info[key]!==undefined)a[key]=key==="reservable"?!!info[key]:trim(info[key]);
  s.revision++;return result(true,"asset_updated","Matériel modifié.");
 }
 replenishInternet(Object.keys(internetPlug));
 return {hostedService,listWarrantyTypes:()=>clone(s.warrantyTypes),createWarrantyType:name=>changeWarrantyType(null,name,"create"),renameWarrantyType:(id,name)=>changeWarrantyType(id,name,"rename"),removeWarrantyType:id=>changeWarrantyType(id,null,"remove"),setAssetWarranty,getVpnEpoch:id=>vpnEpochs.get(id)??0,getVpnPortEpoch:(id,port)=>vpnPortEpochs.get(portEpochKey(id,port))??0,getVpnAccountEpoch:(id,user)=>vpnAccountEpochs.get(accountKey(id,user))??0,createPlace,moveAssetToPlace,listPlaces:()=>clone(s.places),getPlace:id=>clone(s.places.find(p=>p.id===id)||null),createProfile,duplicateProfile,renameProfile,setProfileProcessorInventory,setProfileNetCam,inspectStorageLayout,applyStorageLayout,createAssetRaid,listAssetRaids,listVolumeReaders,setVolumeReader,listVolumeFiles,writeVolumeFile,removeAssetRaid,advanceRaidRebuild,addRaidSpare,detachPhysicalDisk,attachPhysicalDisk,listDetachedDisks:()=>clone(s.detachedDisks),addAssetComponent,updateAssetComponent,removeAssetComponent,addAssetProcessor,updateAssetProcessor,removeAssetProcessor,setProfileNetworkCapability,setProfilePoe,addField,editField,removeField,moveField,addPortGroup,removePortGroup,replaceProfilePortGroups,addExtension,removeExtension,createWallOutlet,createPanel,movePanelToPlace,removePanel,createCable,connectNewCable,connectCableEnd,disconnectCableEnd,updateCableConnectors,deleteCable,listCablePoints,explorePhysicalPath,createAsset,createBoxComposite,setBoxMode,setBoxLanConfig,setBoxDhcpState,setBoxWanConfig,setBoxPatRules,getBoxWanEffective:id=>{const a=getA(id);return a?.boxConfig?effectiveBoxWan(a.boxConfig):null;},getBoxWanRuntime:id=>{const a=getA(id);if(!a?.boxConfig)return null;const config=effectiveBoxWan(a.boxConfig);return {mode:a.boxConfig.mode,owner:a.boxConfig.mode==="bridge"?"lan1-client":"box",boxOwnsAddress:a.boxConfig.mode!=="bridge",config};},setBoxWifiConfig,setAssetWifiConfig,setAssetRouterConfig,setAssetDhcpServerConfig,setAssetDnsServerConfig,setAssetManagementConfig,setAssetVlanConfig,updateAssetVlanDefinition,removeAssetVlanDefinition,setAssetRoutingConfig,setAssetIpHelperConfig,checkpointAssetRemoval,removeAsset,setAssetField,getAssetInterfaceMac,listAssetNetworkInterfaces,setAssetClientWifi,setAssetInterfaceIpv4,setAssetPrinterConsumables,updateAsset,setAssetPower,
 usesExplicitInternet:()=>s.explicitInternet===true,getInternet,addInternetPort,removeInternetPort,internetReservedAddresses,setAssetCellular,syncBoxWanLease,listWallOutlets:()=>clone(s.wallOutlets),listPanels:()=>clone(s.panels),getPanel:id=>clone(s.panels.find(p=>p.id===id)||null),listCables:()=>clone(s.cables.filter(c=>!c.internalBoxId)),getCable:id=>clone(s.cables.find(x=>x.id===id&&!x.internalBoxId)||null),cableConnectors:()=>[...cableConnectors],listProfiles:()=>clone(s.profiles),listAssets:()=>clone(s.assets),getProfile:id=>clone(getP(id)||null),getAsset:id=>clone(getA(id)||null),exportState:()=>clone(s)};
}

/* Champs descriptifs partagés par l'affichage intégré ou autonome.
   Les ports appartiennent toujours à l'actif et ne figurent pas dans ces champs. */
/* Les formats d'inventaire ne changent pas les types de champs du registre. */
export function screenFieldValueValid(key,value){
 if(value===null||value===undefined||value==="")return true;
 if(typeof value!=="string")return true;
 const raw=value.trim();
 if(key==="resolution")return /^[1-9]\d*\s*[xX×]\s*[1-9]\d*$/.test(raw);
 if(key==="haut_parleurs")return /^non$/i.test(raw)||/^\d+\s*[xX×]\s*\d+(?:[.,]\d+)?\s*W$/i.test(raw);
 if(key==="pied_reglable")return /^non$/i.test(raw)||/^[1-9]\d*(?:[.,]\d+)?\s*mm$/i.test(raw);
 if(key==="vesa")return /^non$/i.test(raw)||/^[1-9]\d*\s*[xX×]\s*[1-9]\d*\s*mm$/i.test(raw);
 return true;
}
export const displayFieldDefinitions=[
 {key:"diagonale",label:"Diagonale",type:"number",unit:"pouces"},
 {key:"resolution",label:"Résolution",type:"text"},
 {key:"format_image",label:"Ratio",type:"select",options:["4:3","5:4","16:9","16:10","21:9","32:9","Autre"]},
 {key:"type_dalle",label:"Type de dalle",type:"select",options:["IPS","TN","VA","OLED","Autre"]},
 {key:"forme",label:"Forme",type:"select",options:["Plat","Incurvé"]},
 {key:"tactile",label:"Tactile",type:"boolean"}
];
export const screenSpecificFieldDefinitions=[
 {key:"type_ecran",label:"Type d'écran",type:"select",options:["Moniteur","Téléviseur"]},
 {key:"haut_parleurs",label:"Haut-parleurs intégrés",type:"text"},
 {key:"vesa",label:"Fixation VESA",type:"text"},
 {key:"pied_reglable",label:"Pied réglable en hauteur",type:"text"}
];

/* Profil prêt à l'emploi créé via les API existantes, sans changer la
   structure du registre, les ports ni les inventaires déjà sauvegardés. */
export function installScreenProfile(registry){
 const existing=registry.listProfiles().find(p=>p.name==="Écran");
 if(existing)return {success:true,code:"already_present",profile:existing};
 const created=registry.createProfile("Écran");
 if(!created.success)return created;
 for(const field of [...displayFieldDefinitions,...screenSpecificFieldDefinitions]){
  const added=registry.addField(created.profile.id,field);
  if(!added.success)throw Error("Impossible de préparer le champ Écran : "+field.key);
 }
 return {success:true,code:"created",profile:registry.getProfile(created.profile.id)};
}


/* Socle informatique simple partagé par PC, serveurs et terminaux mobiles.
   Il reste distinct du noyau universel des actifs R2D3. */
export const computingFieldDefinitions=[
 {key:"processeur_marque",label:"Marque du processeur",type:"text"},
 {key:"processeur_modele",label:"Modèle du processeur",type:"text"},
 {key:"ram_go",label:"Mémoire RAM",type:"number",unit:"Go"},
 {key:"stockage_go",label:"Capacité de stockage",type:"number",unit:"Go"}
];
export const computerTypeFieldDefinition={
 key:"type_ordinateur",label:"Type d'ordinateur",type:"select",
 options:["PC fixe","Serveur","Smartphone","PC portable","Tout-en-un","Tablette"]
};
export const desktopFieldDefinitions=[
 {key:"systeme_exploitation",label:"Système d'exploitation",type:"text"},
 {key:"version_os",label:"Version",type:"text"}
];
/* Profil Ordinateur : conserver les identifiants des anciens PC fixes.
   Le renommage ne recrée ni équipement ni composants, ports ou câbles. */
export function installDesktopProfile(registry){
 const profiles=registry.listProfiles();
 const existing=profiles.find(p=>p.name==="Ordinateur");
 const legacy=existing?null:profiles.find(p=>p.name==="PC fixe");
 if(legacy){
  const renamed=registry.renameProfile(legacy.id,"Ordinateur");
  if(!renamed.success)return renamed;
 }
 const profile=existing||legacy;
 if(profile){
  // Enrichir le profil actuel, en conservant ses identifiants et ses équipements.
  const current=registry.getProfile(profile.id);
  if(!current.fields.some(f=>f.key===computerTypeFieldDefinition.key)){
   const added=registry.addField(profile.id,computerTypeFieldDefinition);
   if(!added.success)throw Error("Impossible d'ajouter le type d'ordinateur");
   const moved=registry.moveField(profile.id,computerTypeFieldDefinition.key,0);
   if(!moved.success)throw Error("Impossible de placer le type d'ordinateur");
  }else{
   const field=current.fields.find(f=>f.key===computerTypeFieldDefinition.key);
   if(JSON.stringify(field.options)!==JSON.stringify(computerTypeFieldDefinition.options)){
    // Ne jamais écraser silencieusement un ancien choix déjà renseigné.
    const updated=registry.editField(profile.id,field.key,{options:computerTypeFieldDefinition.options});
    if(!updated.success)return updated;
   }
  }
  // Convertir les valeurs saisies dans l'ancienne V1 en composant unique.
  const oldFields=registry.getProfile(profile.id).fields.filter(f=>f.key==="ecran_integre"||f.key.startsWith("ecran_integre_"));
  if(oldFields.length){
   for(const asset of registry.listAssets().filter(a=>a.profileId===profile.id)){
    const v=asset.values||{};
    const details=["diagonale","resolution","tactile","type_dalle"];
    const hasDetails=details.some(key=>v["ecran_integre_"+key]!==null&&v["ecran_integre_"+key]!==undefined&&v["ecran_integre_"+key]!=="");
    if(!asset.integratedScreen&&(v.ecran_integre===true||hasDetails)){
     const migrated=registry.addAssetComponent(asset.id,"screen",{
      diagonale:v.ecran_integre_diagonale,resolution:v.ecran_integre_resolution,
      tactile:v.ecran_integre_tactile,typeDalle:v.ecran_integre_type_dalle
     });
     if(!migrated.success)return migrated;
    }
    for(const field of oldFields){
     const cleared=registry.setAssetField(asset.id,field.key,null);
     if(!cleared.success)return cleared;
    }
   }
   for(const field of oldFields){
    const removed=registry.removeField(profile.id,field.key);
    if(!removed.success)return removed;
   }
  }
  return {success:true,code:legacy?"renamed":"already_present",profile:registry.getProfile(profile.id)};
 }
 const created=registry.createProfile("Ordinateur");
 if(!created.success)return created;
 for(const field of [computerTypeFieldDefinition,...computingFieldDefinitions,...desktopFieldDefinitions]){
  const added=registry.addField(created.profile.id,field);
  if(!added.success)throw Error("Impossible de préparer le champ Ordinateur : "+field.key);
 }
 const enabled=registry.setProfileProcessorInventory(created.profile.id,true);
 if(!enabled.success)throw Error("Impossible d’activer les composants de l'ordinateur");
 return {success:true,code:"created",profile:registry.getProfile(created.profile.id)};
}

/* NetCam : la caméra est obligatoire, les propriétés réseau restent dans les ports communs. */
export const netCamFieldDefinitions=[
 {key:"usage_netcam",label:"Installation",type:"select",options:["Intérieur","Extérieur","Mixte"]},
 {key:"vision_nocturne",label:"Vision nocturne",type:"boolean"},
 {key:"vue_panoramique",label:"Vue panoramique",type:"boolean"},
 {key:"protection_ip",label:"Protection IPxx",type:"select",options:["IP54","IP65","IP66","IP67","IP68"]},
 {key:"alimentation_netcam",label:"Alimentation",type:"select",options:["PoE","Externe","Les deux"]}
];
export function installNetCamProfile(registry){
 const existing=registry.listProfiles().find(p=>p.name==="NetCam");
 if(existing)return {success:true,code:"already_present",profile:existing};
 const created=registry.createProfile("NetCam");
 if(!created.success)return created;
 const profileId=created.profile.id;
 const marked=registry.setProfileNetCam(profileId,true);
 if(!marked.success)return marked;
 for(const field of netCamFieldDefinitions){
  const added=registry.addField(profileId,field);
  if(!added.success)throw Error("Impossible d'ajouter le champ NetCam : "+field.key);
 }
 return {success:true,code:"created",profile:registry.getProfile(profileId)};
}
/* Premier socle Scanner V1 : profil descriptif autonome, sans moteur de numérisation.
   Les cinq destinations restent un chantier fonctionnel distinct. */
export const scannerFieldDefinitions=[
 {key:"scanner_type",label:"Type",type:"select",options:["À plat","Défilement","Mixte"]},
 {key:"scanner_adf_capacite",label:"ADF",type:"number",unit:"feuilles"},
 {key:"scanner_recto_verso",label:"Recto verso",type:"boolean"},
 {key:"scanner_resolution",label:"Résolution",type:"select",options:["300 dpi","600 dpi","1200 dpi"]},
 {key:"scanner_format",label:"Format",type:"select",options:["A4","A3","A4 et A3"]}
];
export function installScannerProfile(registry){
 const existing=registry.listProfiles().find(p=>p.name==="Scanner");
 if(existing){
  // Actualiser les libellés sans effacer d'anciennes données d'actifs.
  for(const field of scannerFieldDefinitions){
   const older=existing.fields.find(f=>f.key===field.key);
   if(!older)continue;
   if(older.label!==field.label||older.unit!==(field.unit||"")){
    const updated=registry.editField(existing.id,field.key,{label:field.label,unit:field.unit||""});
    if(!updated.success)return updated;
   }
  }
  if(existing.fields.some(f=>f.key==="scanner_adf")){
   // Une valeur Oui/Non historique encore saisie reste préservée dans ce profil.
   const removed=registry.removeField(existing.id,"scanner_adf");
   if(!removed.success&&removed.code!=="field_in_use")return removed;
  }
  return {success:true,code:"already_present",profile:registry.getProfile(existing.id)};
 }
 const created=registry.createProfile("Scanner");
 if(!created.success)return created;
 for(const field of scannerFieldDefinitions){
  const added=registry.addField(created.profile.id,field);
  if(!added.success)throw Error("Impossible d'ajouter le champ Scanner : "+field.key);
 }
 return {success:true,code:"created",profile:registry.getProfile(created.profile.id)};
}
/* Profil minimal de l'imprimante réseau : descriptif, sans moteur d'impression. */
export const printerFieldDefinitions=[
 {key:"printer_bac1",label:"Bac 1",type:"number",unit:"feuilles"},
 {key:"printer_recto_verso",label:"Recto verso",type:"boolean"},
 {key:"printer_vitesse",label:"Vitesse",type:"number",unit:"ppm"}
];
export function installMonochromePrinterProfile(registry){
 const existing=registry.listProfiles().find(p=>p.name==="Imprimante laser monochrome");
 if(existing)return {success:true,code:"already_present",profile:existing};
 const created=registry.createProfile("Imprimante laser monochrome");
 if(!created.success)return created;
 for(const f of printerFieldDefinitions){
  const added=registry.addField(created.profile.id,f);
  if(!added.success)throw Error("Champ Imprimante impossible : "+f.key);
 }
 const port=registry.addPortGroup(created.profile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1,digits:2});
 if(!port.success)throw Error("Port Ethernet Imprimante impossible.");
 return {success:true,code:"created",profile:registry.getProfile(created.profile.id)};
}
export function installColorPrinterProfile(registry){
 const existing=registry.listProfiles().find(p=>p.name==="Imprimante laser couleur");
 if(existing)return {success:true,code:"already_present",profile:existing};
 const created=registry.createProfile("Imprimante laser couleur");
 if(!created.success)return created;
 for(const f of printerFieldDefinitions){
  const added=registry.addField(created.profile.id,f);
  if(!added.success)throw Error("Champ Imprimante couleur impossible : "+f.key);
 }
 const port=registry.addPortGroup(created.profile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1,digits:2});
 if(!port.success)throw Error("Port Ethernet Imprimante couleur impossible.");
 return {success:true,code:"created",profile:registry.getProfile(created.profile.id)};
}
/* Multifonction : une imprimante couleur et un composant Scanner dans un même actif.
 * Le Scanner ne crée ni port ni adresse réseau.
 */
export function installColorMfcProfile(registry){
 const name="Photocopieur multifonction laser couleur";
 const existing=registry.listProfiles().find(p=>p.name===name);
 if(existing)return {success:true,code:"already_present",profile:existing};
 const created=registry.createProfile(name);
 if(!created.success)return created;
 for(const f of printerFieldDefinitions){
  const added=registry.addField(created.profile.id,f);
  if(!added.success)throw Error("Champ MFC impossible : "+f.key);
 }
 const port=registry.addPortGroup(created.profile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1,digits:2});
 if(!port.success)throw Error("Port Ethernet MFC impossible.");
 return {success:true,code:"created",profile:registry.getProfile(created.profile.id)};
}
export const restoreAssetRegistry=saved=>createAssetRegistry(saved);
