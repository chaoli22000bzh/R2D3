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
 return mapping.filter(m=>m.assetId===assetId&&!m.configurationDeferred&&(!m.administrativeStatus||m.administrativeStatus==="En service")&&["ethernet-rj45","ethernet-fibre","wifi"].includes(m.medium)).map(m=>({portId:m.portId,...state.objectsById[m.objectId]?.config?.ipv4})).filter(m=>ipv4Number(m.address)!==null&&Number.isInteger(m.prefix)&&m.prefix>=0&&m.prefix<=32);
}
// Préparation pure : aucune observation ICMP ni mutation du cache avant step().
export function createIpScan(options){
 const {assembly,assetId,portId,range}=options;
 if(!assembly.beginTrace)return createIpScanNative(options);
 const op=assembly.beginTrace({source:"scanner.ip",action:"scanner.ip.scan",targetId:assetId,request:{portId,range},guardActor:true});
 if(!op)return {success:false,code:"trace_context_obsolete",message:"Contexte de travail indisponible."};
 let scan;
 try{scan=createIpScanNative(options);}catch(error){op.finish({success:false,code:"exception"},{status:"echouee"});throw error;}
 if(!scan.success){op.finish(scan,{status:scan.code==="source_unavailable"?"impossible":"refusee"});return scan;}
 let finished=false,processed=0,refused=0;
 const finish=(status,code)=>{
  if(finished)return;finished=true;
  op.finish({success:status==="reussie",code,processed,refused,total:scan.total,rangeCount:scan.range.count,rows:scan.rows,revision:scan.revision},{status});
 };
 return {...scan,get revision(){return scan.revision;},
  cancel(){scan.cancel();finish("annulee","scan_cancelled");},
  step(){
   if(!op.valid()){scan.cancel();finish("annulee","trace_context_obsolete");return {done:true,stale:true};}
   let result;
   try{result=op.within(()=>scan.step());}catch(error){finish("echouee","exception");throw error;}
   if(result.processed!==undefined)processed=result.processed;
   if(result.learning&&result.learning.status!=="applied")refused++;
   if(result.stale||result.cancelled)finish("annulee",result.stale?"scan_stale":"scan_cancelled");
   else if(result.done)finish("reussie","scan_completed");
   return result;
  }
 };
}
function createIpScanNative({assembly,assetId,portId,range,commandId}){
 const parsed=parseScanRange(range),source=scanInterfaces(assembly,assetId).find(p=>p.portId===portId);
 if(!parsed)return {success:false,code:"invalid_range",message:"Plage IPv4 invalide."};
 if(!source)return {success:false,code:"source_unavailable",message:"Interface IPv4 non configurée."};
 const {mapping}=assembly.query({type:"network.projection"}),state=assembly.query({type:"network.snapshot"}).state;
 const assets=assembly.query({type:"asset.list"}).assets;
 if(assets.find(a=>a.id===assetId)?.status!=="En service")return {success:false,code:"source_unavailable",message:"Poste hors service."};
 const candidates=mapping.filter(m=>{
  const n=ipv4Number(state.objectsById[m.objectId]?.config?.ipv4?.address);
  return n!==null&&n>=parsed.first&&n<=parsed.last&&!m.configurationDeferred&&assets.some(a=>a.id===m.assetId&&a.status==="En service");
 }).sort((a,b)=>ipv4Number(state.objectsById[a.objectId].config.ipv4.address)-ipv4Number(state.objectsById[b.objectId].config.ipv4.address)||a.portId.localeCompare(b.portId));
 let index=0,revision=assembly.getSnapshot().revision,cancelled=false;
 const rows=[];
 const sameSubnet=ip=>{
  const size=2**(32-source.prefix);
  return Math.floor(ipv4Number(ip)/size)===Math.floor(ipv4Number(source.address)/size);
 };
 return {success:true,range:parsed,total:candidates.length,rows,get revision(){return revision;},
  cancel(){cancelled=true;},
  step(){
   if(cancelled)return {done:true,cancelled:true};
   if(assembly.getSnapshot().revision!==revision){cancelled=true;return {done:true,stale:true};}
   if(index===candidates.length)return {done:true};
   const m=candidates[index++],config=state.objectsById[m.objectId].config,ip=config.ipv4.address,a=assets.find(a=>a.id===m.assetId);
   const local=m.assetId===assetId&&m.portId===portId;
   const observation=local?{success:true}:assembly.query({type:"network.ping",sourceId:assetId,sourcePortId:portId,targetId:m.assetId,targetPortId:m.portId});
   let row=null,learning=null;
   if(observation.success&&(!commandId||local||assembly.query({type:"network.pingAddress",sourceId:assetId,sourcePortId:portId,address:ip}).success)){
    const l2=local?{success:true}:sameSubnet(ip)?assembly.query({type:"network.layer2",sourceId:assetId,sourcePortId:portId,targetId:m.assetId,targetPortId:m.portId}):null;
    row={ip,status:"Actif",name:a.name,manufacturer:a.manufacturer??"",mac:l2?.success?config.macAddress??"":"",assetId:m.assetId,portId:m.portId};
    if(!local&&commandId){
     learning=assembly.dispatch({commandVersion:1,id:commandId(),type:"network.arpLearn",targetId:assetId,params:{portId,peerAddress:ip}});
     revision=assembly.getSnapshot().revision;
    }
    rows.push(row);
   }
   return {done:false,row,learning,processed:index};
  }
 };
}
// API historique synchrone, pure en l'absence de commandId.
export function scanNetwork(options){
 const scan=createIpScan(options);if(!scan.success)return scan;
 for(;;){const result=scan.step();if(result.stale)return {success:false,code:"scan_stale",message:"Le parc a changé."};if(result.done)break;}
 return {success:true,range:scan.range,rows:scan.rows,revision:scan.revision};
}
