/* A2.4.6a : collisions IPv4 effectives, sans mutation ni alerte globale.
 * Les interfaces d'un même actif restent indépendantes.
 */
import {observeAssemblyLayer2} from "./assembly-network-ethernet-v1.js?v=1.3.0";
import {observeWifiAttachment} from "./assembly-network-wifi-v1.js?v=1.3.0";
const valid=address=>typeof address==="string"&&address!=="";
const key=(assetId,portId)=>assetId+"/"+portId;
function entries(registry){
 const out=[];
 for(const a of registry.listAssets()){
  if(a.status!=="En service")continue;
  if(a.boxConfig){if(a.boxConfig.mode==="router"&&valid(a.boxConfig.lan.address))out.push({assetId:a.id,portId:a.boxConfig.components.router.lanPortId,address:a.boxConfig.lan.address,endpoint:{asset:a,vlanId:"box-lan"}});continue;}
  const caps=a.networkCapabilities??[];
  const infrastructure=caps.some(c=>/switch|router|routeur|routing|vlan|access-point|wifi-ap|box|stp/i.test(c));
  if(!infrastructure)for(const p of registry.listAssetNetworkInterfaces(a.id)){
   if(!valid(p.ipv4?.address))continue;
   out.push({assetId:a.id,portId:p.id,address:p.ipv4.address,endpoint:p.id,wifi:p.type==="wifi"});
  }
  if(a.vlanConfig&&valid(a.managementConfig?.address)){
   const v=a.vlanConfig.vlans.find(v=>v.number===1);
   if(v)out.push({assetId:a.id,portId:"management",address:a.managementConfig.address,endpoint:{asset:a,vlanId:v.id}});
  }
  if(caps.includes("wifi-ap")&&valid(a.managementConfig?.address)&&a.ports.filter(p=>["ethernet-rj45","ethernet-fibre"].includes(p.type)).length===1)
   out.push({assetId:a.id,portId:"management",address:a.managementConfig.address,endpoint:{asset:a,vlanId:"management"}});
  if(caps.includes("ipv4-router"))for(const p of a.ports.filter(p=>["ethernet-rj45","ethernet-fibre"].includes(p.type))){
   const i=a.routerConfig?.interfaces?.[p.id];
   if(i?.mode==="static"&&valid(i.address))out.push({assetId:a.id,portId:p.id,address:i.address,endpoint:p.id});
  }
  if(caps.includes("inter-vlan-routing"))for(const v of a.vlanConfig?.vlans??[]){
   const i=a.routingConfig?.interfaces?.[String(v.number)];
   if(i?.enabled&&valid(i.address))out.push({assetId:a.id,portId:"svi:"+v.id,address:i.address,endpoint:{asset:a,vlanId:v.id}});
  }
 }
 return out;
}
export function observeAssemblyConflicts(registry){
 const groups=new Map(),conflicts=[];
 // C2 Perf01 : aucune collision possible sans deux candidats de même IPv4.
 // Recalcul local à chaque lecture, sans cache des liaisons ni des VLAN.
 const candidates=entries(registry),seen=new Set(),repeated=new Set();
 for(const e of candidates){
  if(seen.has(e.address))repeated.add(e.address);
  seen.add(e.address);
 }
 for(const e of candidates){
  if(!repeated.has(e.address))continue;
  if(e.wifi){
   const path=observeWifiAttachment(registry,e.assetId,e.portId);
   if(!path.success)continue;
   e.endpoint=path.endpoint;
   e.association=path.association;
  }
  if(!groups.has(e.address))groups.set(e.address,[]);
  groups.get(e.address).push(e);
 }
 for(const [address,list] of groups)for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
  const a=list[i],b=list[j];
  if(a.association&&b.association&&a.association.apId===b.association.apId&&a.association.ssidId===b.association.ssidId&&a.association.clientIsolation)continue;
  const proof=observeAssemblyLayer2(registry,a.endpoint,b.endpoint);
  if(proof.status==="ok"&&proof.success)conflicts.push({address,interfaces:[a,b].map(e=>({assetId:e.assetId,portId:e.portId}))});
 }
 return conflicts;
}
export function checkAssemblyConflicts(registry,interfaces){
 const selected=new Set(interfaces.map(e=>key(e.assetId,e.portId)));
 return observeAssemblyConflicts(registry).some(c=>c.interfaces.some(e=>selected.has(key(e.assetId,e.portId))));
}
export const conflictFailure=()=>({status:"ok",success:false,conflict:true,reason:"Conflit d'adresse IPv4 détecté, communication non fiable dans cette simulation"});

/* Notification locale approuvée : aucun détail sur le correspondant en conflit.
 * L'OS est renseigné dans la fiche Ordinateur, jamais déduit du nom de l'actif.
 */
export function observeWindowsConflictNotice(registry,assetId){
 const asset=registry.getAsset(assetId);
 if(!asset)return {status:"unavailable",code:"not_found"};
 const profile=registry.getProfile(asset.profileId);
 const os=asset.values?.systeme_exploitation;
 const windows=profile?.fields.some(f=>f.key==="type_ordinateur")&&typeof os==="string"&&/^(?:Microsoft\s+)?Windows(?:\s|$)/i.test(os.trim());
 if(!windows)return {status:"ok",notifications:[]};
 const affected=observeAssemblyConflicts(registry).some(c=>c.interfaces.some(i=>i.assetId===assetId));
 return {status:"ok",notifications:affected?[{code:"ipv4_conflict",message:"Windows a détecté un conflit d'adresses IP."}]:[]};
}
