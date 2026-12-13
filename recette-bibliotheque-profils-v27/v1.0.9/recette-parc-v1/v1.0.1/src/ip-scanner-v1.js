/* Découverte IPv4 simulée : aucun accès au réseau réel. */
export function ipv4Number(value){
 if(typeof value!=="string"||!/^\d{1,3}(\.\d{1,3}){3}$/.test(value))return null;
 const bytes=value.split(".").map(Number);return bytes.some(n=>n>255)?null:bytes.reduce((n,b)=>n*256+b,0);
}
export function ipv4Text(n){return [24,16,8,0].map(b=>(n>>>b)&255).join(".");}
export function parseScanRange(raw){
 const value=String(raw??"").trim();let first,last;
 if(value.includes("/")){
  const parts=value.split("/");if(parts.length!==2||!/^\d{1,2}$/.test(parts[1]))return null;
  const ip=ipv4Number(parts[0]),prefix=Number(parts[1]);if(ip===null||prefix>32)return null;
  const size=2**(32-prefix);first=Math.floor(ip/size)*size;last=first+size-1;
 }else if(value.includes("-")){
  const parts=value.split("-").map(x=>x.trim());if(parts.length!==2)return null;
  first=ipv4Number(parts[0]);last=/^\d{1,3}$/.test(parts[1])?ipv4Number(parts[0].split(".").slice(0,3).join(".")+"."+parts[1]):ipv4Number(parts[1]);
 }else first=last=ipv4Number(value);
 return first===null||last===null||first>last?null:{first,last,count:last-first+1};
}
export function scanInterfaces(assembly,assetId){
 const mapping=assembly.query({type:"network.projection"}).mapping??[],state=assembly.query({type:"network.snapshot"}).state;
 return mapping.filter(m=>m.assetId===assetId&&!m.configurationDeferred&&["ethernet-rj45","ethernet-fibre","wifi"].includes(m.medium)).map(m=>({portId:m.portId,...state.objectsById[m.objectId]?.config?.ipv4})).filter(m=>ipv4Number(m.address)!==null&&Number.isInteger(m.prefix));
}
export function scanNetwork({assembly,assetId,portId,range}){
 const parsed=parseScanRange(range),source=scanInterfaces(assembly,assetId).find(p=>p.portId===portId);
 if(!parsed)return {success:false,code:"invalid_range",message:"Plage IPv4 invalide."};
 if(!source)return {success:false,code:"source_unavailable",message:"Interface IPv4 non configurée."};
 const {mapping}=assembly.query({type:"network.projection"}),state=assembly.query({type:"network.snapshot"}).state;
 const assets=assembly.query({type:"asset.list"}).assets;
 if(assets.find(a=>a.id===assetId)?.status!=="En service")return {success:false,code:"source_unavailable",message:"Poste hors service."};
 const rows=[];
 for(const m of mapping){
  const config=state.objectsById[m.objectId]?.config,ip=config?.ipv4?.address,n=ipv4Number(ip);
  if(n===null||n<parsed.first||n>parsed.last||m.configurationDeferred)continue;
  const a=assets.find(a=>a.id===m.assetId);if(!a||a.status!=="En service")continue;
  const local=m.assetId===assetId&&m.portId===portId;
  const observation=local?{success:true}:assembly.query({type:"network.ping",sourceId:assetId,sourcePortId:portId,targetId:m.assetId,targetPortId:m.portId});
  if(!observation.success)continue;
  // Une MAC distante n'est pas observable par une réponse ICMP routée.
  const l2=local?{success:true}:assembly.query({type:"network.layer2",sourceId:assetId,sourcePortId:portId,targetId:m.assetId,targetPortId:m.portId});
  rows.push({ip,status:"Actif",name:a.name,manufacturer:a.manufacturer??"",mac:l2?.success?config.macAddress??"":"",assetId:m.assetId,portId:m.portId});
 }
 rows.sort((a,b)=>ipv4Number(a.ip)-ipv4Number(b.ip)||a.portId.localeCompare(b.portId));
 return {success:true,range:parsed,rows,revision:assembly.getSnapshot().revision};
}
