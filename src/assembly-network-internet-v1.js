/* A2.5.2a : observation Internet en lecture seule.
 * Aucune acquisition DHCP, aucune table PAT sortant, aucun accès réel.
 */
import {validBoxInternetWan,validBoxInternetLanClient,validBoxInternetService} from "./box-internet-v1.js?v=1.3.0";
import {observeAssemblyLayer2} from "./assembly-network-ethernet-v1.js?v=1.3.0";
import {observeWifiAttachment} from "./assembly-network-wifi-v1.js?v=1.3.0";
import {checkAssemblyConflicts,conflictFailure} from "./assembly-network-conflicts-v1.js?v=1.3.0";
const unknown=reason=>({status:"unavailable",success:false,reason});
const fail=reason=>({status:"ok",success:false,reason});
export function observeAssemblyInternet(registry,source,request,services){
 if(!source||source.configurationDeferred||!["ethernet-rj45","wifi"].includes(source.medium))return unknown("Interface cliente explicite requise");
 const client=registry.getAsset(source.assetId);
 if(client?.status!=="En service")return fail("Client hors service");
 const port=registry.listAssetNetworkInterfaces(client.id).find(p=>p.id===source.portId);
 const ip=port?.ipv4;
 if(!ip?.address||ip.address.startsWith("169.254."))return fail("Adresse IPv4 non attribuée ou APIPA");
 if(!Array.isArray(services)||!services.every(validBoxInternetService)||new Set(services.map(s=>s.address+":"+s.kind)).size!==services.length)return unknown("Catalogue Internet simulé absent ou invalide");
 const service=services.find(s=>s.address===request.targetAddress&&s.kind===request.service);
 if(!service)return unknown("Service Internet simulé non déclaré");
 const path=source.medium==="wifi"?observeWifiAttachment(registry,client.id,port.id):{success:true,endpoint:port.id};
 if(!path.success)return {status:path.status,success:false,reason:path.reason};
 const domain=observeAssemblyLayer2(registry,path.endpoint,path.endpoint);
 if(!domain.success)return domain;
 const candidates=registry.listAssets().filter(a=>a.boxConfig&&a.status==="En service"&&(
 a.boxConfig.mode==="router"?domain.sourceBoxes.includes(a.id):
 source.medium==="ethernet-rj45"&&registry.explorePhysicalPath(port.id,a.boxConfig.ports.lanPortIds[0]).connected));
 if(candidates.length!==1)return candidates.length?unknown("Plusieurs accès Internet candidats"):fail("Aucun accès Internet raccordé");
 const box=candidates[0],config=box.boxConfig,wan=registry.getBoxWanEffective(box.id);
 if(!validBoxInternetWan(wan))return fail("WAN sans IPv4 ou passerelle valide");
 if(config.mode==="router"){
  if(!validBoxInternetLanClient(ip,config.lan))return fail("Adresse LAN ou passerelle incorrecte");
  if(checkAssemblyConflicts(registry,[source,{assetId:box.id,portId:config.components.router.lanPortId}]))return conflictFailure();
 }else{
  if(ip.address!==wan.address||ip.prefix!==wan.prefix||ip.gateway!==wan.gateway||
    ip.mode!==config.wan.mode||JSON.stringify(ip.dns)!==JSON.stringify(wan.dns))return fail("Configuration IPv4 du client incompatible avec le WAN Bridge");
  if(checkAssemblyConflicts(registry,[source]))return conflictFailure();
 }
 if(!service.available)return fail("Service Internet simulé arrêté");
 return {status:"ok",success:true,reason:"Service Internet simulé accessible",service:service.kind,targetAddress:service.address,boxId:box.id,mode:config.mode};
}
