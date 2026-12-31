// Lecture pure d’une chronologie individuelle. Aucun barème ni identifiant de TP.
// Les références sont les numéros de séquence de la copie, jamais des dates murales.
export function readPrintEvidence(trace,{pc,id,printerId,actorId,from=1,steps=[],requireNetwork=false,requireFailure=false,requireRetest=requireFailure||requireNetwork,requirePreview=false,initialJobId=null}){
 const absent={coverage:"missing",procedure:null,test:null,afterCorrection:null,initialPrinted:null};
 if(!pc||!printerId||!Number.isSafeInteger(id)||!Array.isArray(trace?.entries))return absent;
 let correction=null,attempt=null,printed=null,initial=null,read=null,priorRead=null,failed=null,priorFailure=null,preview=null;
 const matches=[];
 let evidenceSeen=false;
 for(const e of trace.entries){
  if(e.sequence<from||e.source!=="assembly"||e.action.startsWith("winprint.cc")||!e.action.startsWith("winprint."))continue;
  const d=e.r2?.detail033;
  if(!d){if(e.targetId===pc||e.targetId===printerId)return absent;continue}
  const seq=e.sequence,ok=e.outcome.status==="reussie",mine=!actorId||e.context.actorId===actorId;
  const physical=e.targetId===printerId,local=e.targetId===pc;
  // Un changement embarqué invalide aussi les tests antérieurs du lot B.
  if(ok&&d.changed&&d.operation==="webSave"&&d.printerId===printerId){
   correction=seq;attempt=printed=preview=null;
   priorRead=mine&&read?.addresses?.includes(d.before?.address)?read.seq:null;
   priorFailure=mine?failed:null;read=failed=null;
   continue;
  }
  if(!physical&&!local)continue;
  if(local&&ok&&mine&&d.operation==="webView"&&d.page==="tcp"&&d.printerId===printerId&&d.before?.address)
   read={seq,addresses:[d.before.address]};
  if(physical&&ok&&mine&&d.operation==="network")read={seq,addresses:d.addresses};
  if(physical&&ok&&mine&&d.operation==="preview"&&d.pc===pc&&d.id===id&&printed&&d.jobId===printed.jobId&&d.nativeId===printed.nativeId)preview=seq;
  const installation=d.after?.installation;
  const old=d.before?.installation;
  const route=local&&d.operation==="properties"&&installation?.id===id&&(!old||old.driver!==installation.driver||
    JSON.stringify(old.endpoint)!==JSON.stringify(installation.endpoint));
  const shared=local&&d.operation==="properties"&&d.after?.ports?.length&&d.affectedIds?.includes(id);
  const scope=local&&(d.id===id||d.operation==="service"||route||shared);
  if(!scope&&!(physical&&d.operation==="paper"))continue;
  evidenceSeen=true;
  if(scope&&d.operation==="test"){
   if(!ok){if(mine&&e.outcome.status==="echouee")failed=seq;attempt=null;printed=null;preview=null}
   else if(mine&&d.changed){attempt={seq,jobId:d.jobId};printed=null;preview=null}
  }
  if(scope&&d.operation==="advance"&&d.after?.status==="blocked"&&attempt?.jobId===d.jobId)failed=seq;
  if(ok&&d.changed&&(d.operation==="service"||d.operation==="pause"||d.operation==="paper"||route||shared)){
   correction=seq;attempt=null;printed=null;preview=null;
   if(d.operation==="properties"&&(!old||JSON.stringify(old.endpoint)!==JSON.stringify(installation.endpoint))){
    const address=d.identification?.address;
    priorRead=read&&read.addresses.includes(address)&&d.identification?.device?.assetId===printerId?read.seq:null;
    if(d.identification?.success&&d.identification.device.assetId===printerId)read=null;
   }
   if(d.operation!=="service"||["start","restart"].includes(d.action)){
    priorFailure=mine?failed:null;failed=null;
   }else if(d.action==="stop"){failed=null;priorFailure=null}
  }
  if(!ok||!d.changed)continue;
  if(scope&&d.operation==="advance"&&d.automatic&&d.after?.status==="printed"&&d.device?.assetId===printerId&&d.nativeId){
   if(d.jobId===initialJobId)initial=seq;
   if(d.test&&attempt?.jobId===d.jobId&&attempt.seq<seq)printed={seq,jobId:d.jobId,nativeId:d.nativeId};
  }
  const step=steps[matches.length];
  if(mine&&!d.automatic&&step&&step.operation===d.operation&&(!step.scope||d.scope===step.scope)&&(!step.action||step.action===d.action)&&
    (step.jobId==null||Array.isArray(d.after)&&d.after.some(j=>j.jobId===step.jobId)))matches.push(seq);
 }
 if(!evidenceSeen)return absent;
 const afterCorrection=!!(correction&&printed&&attempt.seq>correction);
 return {coverage:"observed",correction,attempt,test:printed,afterCorrection,initialPrinted:initial,preview,priorRead,priorFailure,matches,
  procedure:steps.length||requireNetwork||requireFailure||requireRetest||requirePreview||initialJobId!=null?
   matches.length===steps.length&&(!requireNetwork||!!priorRead)&&(!requireFailure||!!priorFailure)&&
   (!requireRetest||afterCorrection)&&(!requirePreview||!!preview)&&(initialJobId==null||!!initial):null};
}
