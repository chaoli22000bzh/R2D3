/* Recette : assemblage natif V27, pas de modèle de panne parallèle. */
import {createRemoteBank,teamviewer} from "../../recette-acces-distant-v27/scenario.js";
import {createDiagnosticHost} from "../../src/diagnostic-host-v29.js";
export const scope={studentId:"eleve-recette",tpId:"diagnostic-v29"};
export const key={scenarioId:"diagnostic-native-v29",scenarioVersion:"1",ticketId:null};
export function createDiagnosticFixture({template,engines=globalThis,savedAssembly,savedDiagnostic,definitionTransform=d=>d}){
 const bank=createRemoteBank(template,savedAssembly);
 const {assembly,pc,srv}=bank;
 let actor={actorId:"technicien-n1",provenance:"student"};
 const getContext=()=>({...actor});
 const ip="192.168.10.22";
 const reachable=()=>assembly.query({type:"network.transportReachability",sourceId:pc.assetId,sourcePortId:pc.portId,targetId:srv.assetId,targetPortId:srv.portId}).success===true;
 const current=()=>assembly.getSnapshot().revision;
 const cable=()=>bank.cableFor(pc.assetId),cableId=cable().id;
 const definition=definitionTransform({id:key.scenarioId,version:key.scenarioVersion,ticketId:null,
  chat:{clientName:"Sophie",greeting:"Je rencontre un problème de réseau.",typingSpeed:"fast",
   facts:{networkRestored:false,networkConfirmed:false},messages:[
    {id:"access",text:"Puis-je prendre la main ?",answer:"Oui, voici mon identifiant "+teamviewer.partnerId+" et mon mot de passe fictif "+teamviewer.password+".",once:false},
    {id:"check",text:"Le réseau fonctionne-t-il ?",answer:"Je ne peux pas le confirmer.",fact:"networkConfirmed",answers:{true:"Oui, il fonctionne à nouveau.",false:"Je ne peux pas le confirmer."},once:false}
   ]},
  diagnostic:{groups:[{title:"PC",checks:[{id:"ip",label:"Lire IPv4"},{id:"ping",label:"Tester le réseau"}]}],
   minimumChecks:1,hypotheses:[{label:"Liaison indisponible",correct:true},{label:"Défaut d’impression",correct:false}],
   interventions:[{id:"link",label:"Rétablir la liaison"}],
   canClose:({verifications,revision})=>({allowed:reachable()&&verifications.some(v=>v.id==="ping"&&v.passed&&v.revision===revision),feedback:"Le test actuel doit confirmer le réseau."})},
  projectFacts:({observations})=>({networkRestored:reachable(),networkConfirmed:reachable()&&observations.some(o=>o.id==="ping"&&o.result.passed===true&&o.result.revision===current())}),
  chatAuthorization:({messageId})=>messageId==="access"?{assetId:pc.assetId,allowed:true}:null,
  projectEvidence:({kind,assetId,request,result,revision})=>{
   if(assetId!==pc.assetId)return null;
   if(kind==="windows.command"){
    const cmd=request.command.trim().toLowerCase();
    const id=cmd==="ipconfig /all"?"ip":cmd==="ping "+ip?"ping":null;
    if(id)return {id,kind:"verification",result:{executed:true,changed:false,passed:result.success===true,revision,observation:{type:"command",text:result.output}}};
   }
   if(kind==="dispatch"&&request.targetId===cableId&&["cable.attach","cable.detach"].includes(request.type)){
    return {id:"link",kind:"intervention",result:{executed:result.status==="applied",changed:result.changed===true&&result.status==="applied",revision,observation:result.status==="applied"?"Commande native appliquée.":result.message??result.code??"Refus"}};
   }
   return null;
  }});
 const host=createDiagnosticHost({assembly,scope,engines,getContext,saved:savedDiagnostic,
  resolveDefinition:k=>k.scenarioId===key.scenarioId&&k.scenarioVersion===key.scenarioVersion&&k.ticketId===null?definition:null,
  canInteract:({action,context})=>context.actorId==="technicien-n1"||context.actorId==="technicien-n2"&&action!=="chat.send"});
 const session=host.open(key);
 return {...bank,host,session,getContext,ip,reachable,cable,setActor(id){actor={actorId:id,provenance:"student"};host.refreshContext();},
  destroy(){host.destroy();bank.destroy();}};
}
