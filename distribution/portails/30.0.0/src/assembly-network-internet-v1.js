/* Accès aux destinations Internet du parc et au catalogue pédagogique. */
import {validBoxInternetService} from "./box-internet-v1.js?v=1.3.0";
import {observeInternetEgress,observePublicTransport,publicDestination,transportFailure} from "./assembly-internet-transport-v1.js";

const webPorts={http:80,https:443};
export function observeAssemblyInternet(registry,source,request,services,serviceStatus,published){
 if(!source)return {status:"unavailable",success:false,reason:"Interface cliente explicite requise"};
 const assets=publicDestination(registry,request.targetAddress);
 const catalog=Array.isArray(services)&&services.every(validBoxInternetService)&&new Set(services.map(s=>s.address+":"+s.kind)).size===services.length;
 const catalogAddress=catalog&&services.some(s=>s.address===request.targetAddress);
 if(assets.length>1||assets.length&&catalogAddress)return transportFailure("Destination Internet publique ambiguë");
 if(assets.length){
  const gateway=registry.getAsset(assets[0].assetId);
  const externalPort=request.port??webPorts[request.service],protocol=request.protocol??"tcp";
  if(externalPort&&(gateway.boxConfig||gateway.routerConfig)&&published)
   return published(assets[0],externalPort,protocol);
  if(webPorts[request.service]&&(Number(externalPort)!==webPorts[request.service]||protocol!=="tcp"))
   return transportFailure("Port ou protocole du service incorrect");
  const route=observePublicTransport(registry,source,assets[0]);
  if(!route.success)return route;
  if(serviceStatus(assets[0],request.service)?.status!=="available")return transportFailure("Service du parc absent ou arrêté");
  return {...route,service:request.service,targetAddress:request.targetAddress};
 }
 const service=catalog&&services.find(s=>s.address===request.targetAddress&&s.kind===request.service);
 if(!service)return {status:"unavailable",success:false,reason:"Service Internet simulé non déclaré"};
 if(webPorts[request.service]&&(Number(request.port??webPorts[request.service])!==webPorts[request.service]||(request.protocol??"tcp")!=="tcp"))
  return transportFailure("Port ou protocole du service incorrect");
 const route=observeInternetEgress(registry,source,request.targetAddress);
 if(!route.success)return route;
 if(!service.available)return transportFailure("Service Internet simulé arrêté");
 return {status:"ok",success:true,reason:"Service Internet simulé accessible",service:service.kind,targetAddress:service.address,boxId:route.boxId,mode:route.mode};
}
