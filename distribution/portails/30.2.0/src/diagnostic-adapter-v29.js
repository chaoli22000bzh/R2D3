/* Frontières natives, pas de simulation concurrente. */
import {executeWindowsNetworkCommand} from "./assembly-windows-network-v1.js";
import {traceOperationId} from "./pedagogical-trace-v29.js";
export function diagnosticAssembly({assembly,session,assetId,getContext,onError=()=>{}}){
 return Object.freeze({...assembly,...(session.traceOperation?{traceOperation:session.traceOperation,beginTrace:session.beginTrace}:{}),dispatch(command){
  const actor=getContext(),target=typeof assetId==="function"?assetId(command,assembly):assetId;
  const perform=()=>assembly.dispatch(command);
  const result=session.traceOperation?session.traceOperation({source:"assembly",action:command?.type??"assembly.invalid",targetId:target??command?.targetId,operationId:command?.id,request:command},perform):perform();
  if(target)try{session.recordNative({operationId:command.id,assetId:target,kind:"dispatch",request:command,result,actor:{actorId:actor.actorId,provenance:actor.provenance}}).catch(onError);}catch(e){onError(e);}
  return result;
 }});
}
export function recordWindowsResult({session,assetId,command,portId,result,context,revision=session.getRevision(),onError=()=>{}}){
 try{return session.recordNative({operationId:traceOperationId(result)??session.nextOperationId(),assetId,kind:"windows.command",request:{command,portId},result,actor:{actorId:context.actorId,provenance:context.provenance},revision}).catch(e=>{onError(e);return false;});}catch(e){onError(e);return Promise.resolve(false);}
}
// Utilisable par l'hôte ou les tests. La commande native est exécutée une
// seule fois sur la façade autorisée ; le résultat est ensuite transmis.
export function executeDiagnosticWindowsCommand({assembly,assetId,portId,commandId,command,session,getContext,onError}){
 const context=getContext(),scoped=session.traceOperation?{...assembly,traceOperation:session.traceOperation,beginTrace:session.beginTrace}:assembly;
 const result=executeWindowsNetworkCommand({assembly:scoped,assetId,portId,commandId,command});
 const recorded=recordWindowsResult({session,assetId,command,portId,result,context,revision:session.getRevision(),onError});
 return {result,recorded};
}
