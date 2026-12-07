import {createAssemblyLayer2Observer} from "./assembly-network-ethernet-v1.js?v=archir-four-views";
import {observeWifiAssociation,observeWifiAttachment} from "./assembly-network-wifi-v1.js?v=1.3.0";

export function observeArchirEthernet(registry){
 const ethernet=createAssemblyLayer2Observer(registry,{describe:true}).describe();
 const assets=registry.listAssets();
 const wifi=[];
 for(const a of assets)for(const p of a.ports){
  if(p.type!=="wifi")continue;
  const result=observeWifiAttachment(registry,a.id,p.id);
  const association=result.association??observeWifiAssociation(registry,a.id,p.id);
  if(!association.success)continue;
  const domainId=result.success?ethernet.endpointDomains.get(ethernet.resolve(result.endpoint)):null;
  if(domainId)ethernet.endpointDomains.set(p.id,domainId);
  wifi.push({assetId:a.id,apId:association.apId,ssid:association.ssid,
   number:result.vlanNumber,domainId,reason:result.reason});
 }
 const ssids=assets.flatMap(a=>(a.wifiConfig?.ssids??[]).map(s=>({assetId:a.id,name:s.name,number:s.vlanNumber,enabled:s.enabled})));
 return {...ethernet,wifi,ssids};
}

export function projectVlans(assembly){
 const {domains,links,wifi,ssids}=assembly.query({type:"archir.ethernet"});
 const declared=assembly.query({type:"asset.list"}).assets.flatMap(a=>
  (a.vlanConfig?.vlans??[]).map(v=>({assetId:a.id,number:v.number,name:v.name})));
 const assets=new Set(assembly.query({type:"asset.list"}).assets.map(a=>a.id));
 const localLinks=links.filter(link=>link.ends.every(end=>assets.has(end.assetId)));
 const numbers=[...new Set([...declared,...ssids].map(v=>v.number).filter(Number.isInteger))].sort((a,b)=>a-b);
 const byDomain=new Map(domains.map(domain=>[domain.id,{...domain,links:[],wifi:[]}]));
 for(const link of localLinks)for(const entry of link.observed)byDomain.get(entry.domainId).links.push({...link,entry});
 for(const association of wifi)if(association.domainId)byDomain.get(association.domainId)?.wifi.push(association);
 return {numbers,declared,ssids,links:localLinks,wifi,domains:[...byDomain.values()].filter(domain=>
  domain.members.some(m=>Number.isInteger(m.number)&&!m.internet)||domain.links.length||domain.wifi.length)};
}
