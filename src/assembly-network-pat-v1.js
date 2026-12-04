/* A2.5.2 : publication HTTP/HTTPS, topologie assemblée en lecture seule. */
import {observeBoxInboundPat} from "./box-pat-v1.js";
import {observeInboundPat} from "./router-pat-v1.js";
import {observeAssemblyLayer2} from "./assembly-network-ethernet-v1.js?v=1.3.0";
import {checkAssemblyConflicts,conflictFailure} from "./assembly-network-conflicts-v1.js?v=1.3.0";
import {validBoxInternetLanClient,validBoxInternetWan} from "./box-internet-v1.js?v=1.3.0";
const fail=reason=>({status:"ok",success:false,reason});
const unknown=reason=>({status:"unavailable",success:false,reason});
export function observeAssemblyPat(registry,projection,request,engine){
 const gateway=registry.getAsset(request.gatewayId);
 if(!gateway?.boxConfig&&!gateway?.routerConfig)return unknown("Passerelle inconnue");
 if(gateway.status!=="En service")return fail("Passerelle hors service");
 const isBox=!!gateway.boxConfig;
 if(isBox&&gateway.boxConfig.mode==="bridge")return fail("PAT désactivé en mode Bridge");
 const rules=isBox?gateway.boxConfig.patRules:gateway.routerConfig.patRules;
 const matched=(rules??[]).filter(r=>r.enabled&&r.protocol===request.protocol&&r.externalPort===Number(request.port)&&
  (isBox?registry.getBoxWanEffective(gateway.id)?.address===request.wanAddress:
   gateway.routerConfig.interfaces[r.wanPortId]?.address===request.wanAddress));
 if(matched.length!==1)return fail("Aucune redirection PAT active et unique");
 const rule=matched[0];
 const candidates=projection.mapping.filter(m=>!m.configurationDeferred&&m.medium==="ethernet-rj45"&&m.administrativeStatus==="En service").map(m=>({m,ip:registry.listAssetNetworkInterfaces(m.assetId).find(p=>p.id===m.portId)?.ipv4})).filter(x=>x.ip?.address===rule.internalAddress);
 const internal=isBox?gateway.boxConfig.ports.lanPortIds:gateway.ports.filter(p=>["lan","dmz"].includes(gateway.routerConfig.interfaces[p.id]?.role)).map(p=>p.id);
 const reachable=candidates.flatMap(x=>internal.filter(p=>observeAssemblyLayer2(registry,x.m.portId,isBox?{asset:gateway,vlanId:"box-lan"}:p).success).map(p=>({...x,gatewayPort:p})));
 // Le LAN composite est un domaine unique : les prises ne sont pas des routes distinctes.
 const targets=isBox?[...new Map(reachable.map(x=>[x.m.objectId,x])).values()]:reachable;
 if(targets.length!==1)return fail("Destination publiée absente, inaccessible ou ambiguë");
 const {m,ip,gatewayPort}=targets[0];
 const serviceEngine={query:q=>engine.query({...q,targetId:m.objectId})};
 const selected=new Map([[m.assetId,m.portId]]);
 const view={getAsset:id=>{const a=registry.getAsset(id);return a&&selected.has(id)?{...a,ports:a.ports.filter(p=>p.id===selected.get(id))}:a;},
  getBoxWanEffective:id=>registry.getBoxWanEffective(id),
  setBoxPatRules:()=>{throw Error("Observation en lecture seule");},
  explorePhysicalPath:(from,to)=>({connected:from===m.portId&&to===gatewayPort})};
 if(isBox){
  if(!validBoxInternetWan(registry.getBoxWanEffective(gateway.id))||!validBoxInternetLanClient(ip,gateway.boxConfig.lan))return fail("Adressage ou passerelle invalide");
  if(checkAssemblyConflicts(registry,[m,{assetId:gateway.id,portId:gateway.boxConfig.components.router.lanPortId}]))return conflictFailure();
  const result=observeBoxInboundPat(view,gateway.id,{...request,targetId:m.assetId,targetAddress:ip.address,targetGateway:ip.gateway},serviceEngine);
  return {status:"ok",...result};
 }
 const source=projection.mapping.find(x=>x.assetId===request.sourceId&&x.portId===request.sourcePortId&&!x.configurationDeferred&&x.medium==="ethernet-rj45");
 if(!source||source.assetId===m.assetId||source.administrativeStatus!=="En service")return unknown("Interface WAN cliente explicite requise");
 const sourceIp=registry.listAssetNetworkInterfaces(source.assetId).find(p=>p.id===source.portId)?.ipv4;
 if(!sourceIp?.address||!observeAssemblyLayer2(registry,source.portId,rule.wanPortId).success)return fail("Source non raccordée au WAN");
 if(checkAssemblyConflicts(registry,[source,m,{assetId:gateway.id,portId:rule.wanPortId},{assetId:gateway.id,portId:gatewayPort}]))return conflictFailure();
 selected.set(source.assetId,source.portId);
 view.explorePhysicalPath=(from,to)=>({connected:from===m.portId&&to===gatewayPort||from===source.portId&&to===rule.wanPortId});
 return observeInboundPat(view,gateway.id,source.assetId,m.assetId,{[source.assetId]:sourceIp,[m.assetId]:ip},request,serviceEngine);
}
