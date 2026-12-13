/* Redirections explicites, trajet WAN et retour LAN observés séparément. */
import {observeInboundPat} from "./router-pat-v1.js";
import {observeAssemblyLayer2} from "./assembly-network-ethernet-v1.js?v=1.3.0";
import {checkAssemblyConflicts,conflictFailure} from "./assembly-network-conflicts-v1.js?v=1.3.0";
import {validBoxInternetLanClient} from "./box-internet-v1.js?v=1.3.0";
import {assemblyInterfaceIp,observePublicTransport,overlappingNetworks} from "./assembly-internet-transport-v1.js";
import {interfaceObjectId} from "./assembly-network-projection-v1.js?v=1.3.0";
import {observeWifiAttachment} from "./assembly-network-wifi-v1.js?v=1.3.0";
const fail=reason=>({status:"ok",success:false,reason});
const unknown=reason=>({status:"unavailable",success:false,reason});
const servicePorts={http:80,https:443};

export function observePatPath(registry,source,request,acceptTarget){
 const gateway=registry.getAsset(request.gatewayId);
 if(!gateway?.boxConfig&&!gateway?.routerConfig)return unknown("Passerelle inconnue");
 if(gateway.status!=="En service")return fail("Passerelle hors service");
 if(gateway.boxConfig?.mode==="bridge")return fail("PAT désactivé en mode Bridge");
 if(!source||source.assetId===gateway.id)return unknown("Interface WAN cliente explicite requise");
 const rules=gateway.boxConfig?.patRules??gateway.routerConfig?.patRules??[];
 const matches=rules.filter(r=>r.enabled&&r.protocol===request.protocol&&r.externalPort===Number(request.port)&&
  assemblyInterfaceIp(registry,{assetId:gateway.id,portId:r.wanPortId})?.address===request.wanAddress);
 if(matches.length!==1)return fail("Aucune redirection PAT active et unique");
 const rule=matches[0],wan={assetId:gateway.id,portId:rule.wanPortId};
 const external=observePublicTransport(registry,source,wan);
 if(!external.success)return external;
 const lan=gateway.boxConfig?
  [{id:gateway.boxConfig.components.router.lanPortId,iface:gateway.boxConfig.lan,endpoint:{asset:gateway,vlanId:"box-lan"}}]:
  Object.entries(gateway.routerConfig.interfaces).filter(([,iface])=>iface.mode==="static"&&["lan","dmz"].includes(iface.role))
   .map(([id,iface])=>({id,iface,endpoint:id}));
 const wanIp=assemblyInterfaceIp(registry,wan),candidates=[];
 for(const a of registry.listAssets()){
  if(a.status!=="En service"||[gateway.id,source.assetId].includes(a.id))continue;
  for(const p of registry.listAssetNetworkInterfaces(a.id)){
   const target={assetId:a.id,portId:p.id,medium:p.type};
   if(p.ipv4?.address!==rule.internalAddress)continue;
   const path=p.type==="wifi"?observeWifiAttachment(registry,a.id,p.id):{success:true,endpoint:p.id};
   if(!path.success)continue;
   for(const l of lan){
    if(!overlappingNetworks(l.iface,wanIp)&&validBoxInternetLanClient(p.ipv4,l.iface)&&observeAssemblyLayer2(registry,path.endpoint,l.endpoint).success)
     candidates.push({target,interfaceId:l.id});
   }
  }
 }
 if(candidates.length!==1)return fail("Destination publiée absente, inaccessible ou ambiguë");
 const {target,interfaceId}=candidates[0];
 if(!acceptTarget(target,rule))return fail("Protocole, port ou service interne incompatible");
 if(checkAssemblyConflicts(registry,[target,{assetId:gateway.id,portId:interfaceId},wan]))return conflictFailure();
 return {status:"ok",success:true,target,rule,external};
}

export function observeAssemblyPat(registry,projection,request,engine){
 const source=projection.mapping.find(x=>x.assetId===request.sourceId&&x.portId===request.sourcePortId&&!x.configurationDeferred);
 const status=target=>engine.query({type:"network.applicationService",targetId:interfaceObjectId(target.assetId,target.portId),service:request.service});
 const gateway=registry.getAsset(request.gatewayId);
 // L'ancien laboratoire routeur peut placer un client sur le même segment WAN.
 // Utiliser son moteur historique seulement quand cette liaison est démontrée.
 if(source&&gateway?.routerConfig){
  const wan=Object.entries(gateway.routerConfig.interfaces).find(([port,iface])=>iface.role==="wan"&&iface.address===request.wanAddress&&
   observeAssemblyLayer2(registry,source.portId,port).success);
  if(wan){
   const rule=gateway.routerConfig.patRules?.find(r=>r.enabled&&r.wanPortId===wan[0]&&r.protocol===request.protocol&&r.externalPort===Number(request.port));
   const candidates=rule?projection.mapping.filter(m=>!m.configurationDeferred&&m.assetId!==source.assetId&&m.administrativeStatus==="En service"&&
    assemblyInterfaceIp(registry,m)?.address===rule.internalAddress&&
    Object.entries(gateway.routerConfig.interfaces).some(([port,iface])=>["lan","dmz"].includes(iface.role)&&observeAssemblyLayer2(registry,m.portId,port).success)):[];
   if(candidates.length!==1)return fail("Destination publiée absente, inaccessible ou ambiguë");
   const target=candidates[0];
   if(checkAssemblyConflicts(registry,[source,target,{assetId:gateway.id,portId:wan[0]}]))return conflictFailure();
   const selected=new Map([[source.assetId,source.portId],[target.assetId,target.portId]]);
   const view={getAsset(id){const a=registry.getAsset(id);return a&&selected.has(id)?{...a,ports:a.ports.filter(p=>p.id===selected.get(id))}:a;},
    explorePhysicalPath:(from,to)=>({connected:observeAssemblyLayer2(registry,from,to).success})};
   return observeInboundPat(view,gateway.id,source.assetId,target.assetId,
    {[source.assetId]:assemblyInterfaceIp(registry,source),[target.assetId]:assemblyInterfaceIp(registry,target)},request,{query:()=>status(target)});
  }
 }
 const path=observePatPath(registry,source,request,(_target,rule)=>rule.protocol==="tcp"&&rule.internalPort===servicePorts[request.service]);
 if(!path.success)return path;
 if(status(path.target).status!=="available")return fail("Service interne absent ou arrêté");
 return {status:"ok",success:true,reason:"Service publié joignable",ruleId:path.rule.id,
  destination:{assetId:path.target.assetId,address:path.rule.internalAddress,port:path.rule.internalPort},
  public:{address:request.wanAddress,port:path.rule.externalPort,protocol:path.rule.protocol}};
}
