/* ARP: observation du prochain saut, sans nouveau cache ni générateur MAC. */
import {observeAssemblyIp} from "./assembly-network-routing-v1.js?v=1.3.0";
import {observeAssemblyLayer2} from "./assembly-network-ethernet-v1.js?v=1.3.0";
import {observeWifiAttachment} from "./assembly-network-wifi-v1.js?v=1.3.0";
import {checkAssemblyConflicts} from "./assembly-network-conflicts-v1.js?v=1.3.0";
import {assemblyLinkLocalDomain} from "./assembly-network-dhcp-v1.js?v=1.3.0";
export function assemblyArpNextHop(registry,projection,observeSiteVpn=()=>false){
 const local=assemblyLinkLocalDomain(registry,projection);
 const mapping=id=>projection.mapping.find(m=>m.objectId===id);
 const ip=m=>{
  const asset=registry.getAsset(m.assetId);
  if(m.medium==="management")return asset?.managementConfig;
  if(asset?.boxConfig){
   const box=asset.boxConfig;
   return box.mode==="router"&&m.portId===box.components.router.lanPortId?box.lan:null;
  }
  if(m.configurationDeferred){
   const iface=asset?.routerConfig?.interfaces?.[m.portId];
   return iface?.mode==="static"?iface:null;
  }
  return registry.listAssetNetworkInterfaces(m.assetId).find(p=>p.id===m.portId)?.ipv4;
 };
 const number=s=>typeof s==="string"&&/^\d{1,3}(\.\d{1,3}){3}$/.test(s)&&s.split(".").every(x=>Number(x)<=255)?s.split(".").reduce((n,x)=>(n*256+Number(x))>>>0,0):null;
 const same=(a,b,p)=>{const x=number(a),y=number(b);if(x===null||y===null||!Number.isInteger(p)||p<0||p>32)return false;const mask=p===0?0:(0xffffffff<<(32-p))>>>0;return (x&mask)===(y&mask);};
 return ({sourceId,targetId})=>{
  const source=mapping(sourceId),target=mapping(targetId);
  if(!source||!target||source.configurationDeferred||sourceId===targetId||source.administrativeStatus!=="En service"||target.administrativeStatus!=="En service")return null;
  const src=ip(source),dst=ip(target);
  if(!src?.address||!dst?.address||checkAssemblyConflicts(registry,[source,target]))return null;
  if(same(src.address,dst.address,src.prefix)){
   if(local({sourceId,targetId})!==true)return null;
   const mac=registry.getAssetInterfaceMac(target.assetId,target.portId);
   return mac?{address:dst.address,mac}:null;
  }
  // Le trajet routé doit être prouvé par le moteur IP ou le moteur VPN site à site.
  // Même dans ce dernier cas, seul le prochain saut Ethernet local est appris.
  if(!src.gateway||!same(src.address,src.gateway,src.prefix)||
     !(observeAssemblyIp(registry,source,target).success||observeSiteVpn(source,target)))return null;
  const path=source.medium==="wifi"?observeWifiAttachment(registry,source.assetId,source.portId):{success:true,endpoint:source.portId};
  if(!path.success)return null;
  const candidates=[];
  for(const a of registry.listAssets()){
   if(a.status!=="En service")continue;
   if(a.networkCapabilities?.includes("inter-vlan-routing")&&a.routingConfig?.routingEnabled){
    for(const vlan of a.vlanConfig?.vlans??[]){
     const v=a.routingConfig.interfaces?.[String(vlan.number)],portId="svi:"+vlan.id;
     if(!v?.enabled||v.address!==src.gateway)continue;
     const proof=observeAssemblyLayer2(registry,path.endpoint,{asset:a,vlanId:vlan.id});
     const mac=registry.getAssetInterfaceMac(a.id,portId);
     if(proof.status==="ok"&&proof.success&&!proof.storm&&mac&&!checkAssemblyConflicts(registry,[{assetId:a.id,portId}]))
      candidates.push({address:v.address,mac});
    }
   }
   const box=a.boxConfig;
   if(box?box.mode!=="router":!a.networkCapabilities?.includes("ipv4-router"))continue;
   for(const p of a.ports){
    const v=box?(p.id===box.components.router.lanPortId?box.lan:null):a.routerConfig?.interfaces?.[p.id];
    if(!v||(!box&&v.mode!=="static")||v.address!==src.gateway)continue;
    const proof=observeAssemblyLayer2(registry,path.endpoint,box?{asset:a,vlanId:"box-lan"}:p.id);
    const mac=registry.getAssetInterfaceMac(a.id,p.id);
    if(proof.status==="ok"&&proof.success&&!proof.storm&&mac&&!checkAssemblyConflicts(registry,[{assetId:a.id,portId:p.id}]))candidates.push({address:v.address,mac});
   }
  }
  return candidates.length===1?candidates[0]:null;
 };
}
