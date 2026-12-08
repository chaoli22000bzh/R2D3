/* Adaptateur A3.5a : aucun état réseau, compte ou message dupliqué. */
import {createSmtpScanClient} from "./smtp-scan-client-v1.js";
export function createAssemblySmtpClient({assembly,mailEngine,source,target,hostNames,requireDns=false}={}){
 if(typeof assembly?.query!=="function"||!source?.assetId||!source.portId||!target?.assetId||!target.portId||!Array.isArray(hostNames)||!hostNames.length||hostNames.some(n=>typeof n!=="string"||!n.trim()))throw Error("Correspondance SMTP invalide.");
 const mapping=(end)=>assembly.query({type:"network.projection"}).mapping.find(m=>m.assetId===end.assetId&&m.portId===end.portId);
 const sourceMapping=mapping(source),targetMapping=mapping(target);
 const valid=m=>m&&!m.configurationDeferred&&["ethernet-rj45","ethernet-fibre","wifi","cellular"].includes(m.medium);
 if(!valid(sourceMapping)||!valid(targetMapping))throw Error("Interface SMTP inconnue.");
 const sourceId=sourceMapping.objectId,targetId=targetMapping.objectId;
 const networkEngine={
  query(q){
   if(q.type==="network.applicationService"&&q.targetId===targetId)return assembly.query({type:q.type,targetId:target.assetId,portId:target.portId,service:q.service});
   if(q.type==="network.applicationReachability"&&q.sourceId===sourceId&&q.targetId===targetId)return assembly.query({type:q.type,sourceId:source.assetId,sourcePortId:source.portId,targetId:target.assetId,targetPortId:target.portId,service:q.service,...(q.targetAddress===undefined?{}:{targetAddress:q.targetAddress})});
   if(q.type==="dns.resolve"&&q.sourceId===sourceId)return assembly.query({type:"network.dns.resolve",targetId:source.assetId,portId:source.portId,name:q.name,recordType:q.recordType});
   return {status:"unknown"};
  },
  getSnapshot(){return assembly.query({type:"network.snapshot"}).state;}
 };
 return createSmtpScanClient({mailEngine,networkEngine,sourceId,targetId,hostNames,requireDns,
  verifyResolvedAddress:address=>assembly.query({type:"network.ping",sourceId:source.assetId,sourcePortId:source.portId,
   targetId:target.assetId,targetPortId:target.portId,targetAddress:address}).success===true});
}
