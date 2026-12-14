/* Frontières natives, pas de simulation concurrente. */
import {executeWindowsNetworkCommand} from "./assembly-windows-network-v1.js";
export function diagnosticAssembly({assembly,session,assetId,getContext,onError=()=>{}}){
 return Object.freeze({...assembly,dispatch(command){
  const actor=getContext(),target=typeof assetId==="function"?assetId(command,assembly):assetId,result=assembly.dispatch(command);
  if(target)try{session.recordNative({operationId:command.id,assetId:target,kind:"dispatch",request:command,result,actor:{actorId:actor.actorId,provenance:actor.provenance}}).catch(onError);}catch(e){onError(e);}
  return result;
 }});
}
export function recordWindowsResult({session,assetId,command,portId,result,context,revision=session.getRevision(),onError=()=>{}}){
 try{return session.recordNative({operationId:session.nextOperationId(),assetId,kind:"windows.command",request:{command,portId},result,actor:{actorId:context.actorId,provenance:context.provenance},revision}).catch(e=>{onError(e);return false;});}catch(e){onError(e);return Promise.resolve(false);}
}
// Utilisable par l'hôte ou les tests. La commande native est exécutée une
// seule fois sur la façade autorisée ; le résultat est ensuite transmis.
export function executeDiagnosticWindowsCommand({assembly,assetId,portId,commandId,command,session,getContext,onError}){
 const context=getContext(),result=executeWindowsNetworkCommand({assembly,assetId,portId,commandId,command});
 const recorded=recordWindowsResult({session,assetId,command,portId,result,context,revision:session.getRevision(),onError});
 return {result,recorded};
}
