// Qualification O4, sur les événements natifs d'une copie préalablement validée.
// La consigne appartient au concepteur, jamais au poste élève ou au document reçu.
const zones = ["plate", "adf", "output", "desk"];
const signed = n => Number.isSafeInteger(n) && n !== 0;
const same = (a,b) => Array.isArray(a) && a.length === b.length && a.every((v,i)=>v===b[i]);
const succeeded = e => e.outcome?.status === "reussie";
const eligible = (e,actor) => e.context?.actorId === actor && ["student","actor"].includes(e.context.provenance);
const ref = d => JSON.stringify([d.id,d.scanId,d.acquisition]);
const signAt = (state,n) => zones.flatMap(z=>state?.[z]??[]).find(v=>Math.abs(v)===Math.abs(n));
const has = (state,zone,n) => state?.[zone]?.some(v=>Math.abs(v)===Math.abs(n));

/**
 * Les indices signés proviennent du catalogue O1, pas du nom de fichier.
 * expectedPages décrit les faces lisibles attendues, dans l'ordre (ou non).
 * Le scénario peut omettre la démarche d'incident pour un TP de numérisation simple.
 * Aucun score, aucune mutation et aucune conclusion tirée de l'état seul.
 */
export function readOriginalsEvidence(trace, {
  scanner, pc, actorId, expectedPages, incidentPages,
  ordered = true, requireIncident = true, requireComparison = true,
  requireRecovery = true, requireFlip = true, requireAllPages = true,
  from = 1, through = Infinity, confidentiality = "strict"
} = {}) {
  const missing = {coverage:"missing",technical:null,documentary:null,procedure:null,
    verified:null,disclosures:[],confidentialityError:null,confidentiality,
    technicalSequence:null,documentSequence:null,sequence:null};
  if (!scanner || !pc || !actorId || !Array.isArray(expectedPages) || !expectedPages.length ||
      !expectedPages.every(signed) || new Set(expectedPages).size!==expectedPages.length ||
      !Number.isSafeInteger(from) || from<1 || !(through===Infinity||Number.isSafeInteger(through)&&through>=from) ||
      !["strict","report"].includes(confidentiality) || !Array.isArray(trace?.entries)) return missing;
  incidentPages ??= expectedPages.map(n=>-n);
  if (!Array.isArray(incidentPages)||!incidentPages.length||!incidentPages.every(signed) ||
      !incidentPages.every(n=>expectedPages.some(p=>Math.abs(p)===Math.abs(n)))) return missing;
  const match = (a,b) => ordered ? same(a,b) : same(a?.slice().sort((x,y)=>x-y),b.slice().sort((x,y)=>x-y));
  const acquisitions=new Map(), starts=new Map(), jobs=new Map(), deliveries=[], moves=[], disclosures=[], gaps=[];
  let latest=null, current=null, observed=false, limited=false, unknownReceipt=false, unknownDisclosure=false;
  let lastSequence=0;
  for (const e of trace.entries) {
    if (!Number.isSafeInteger(e.sequence)||e.sequence<=lastSequence) return missing;
    lastSequence=e.sequence;
    if(e.sequence<from||e.sequence>through||e.source!=="assembly") continue;
    const d=e.r2?.detail033, mine=eligible(e,actorId), ok=succeeded(e);
    const selected=e.targetId===scanner || e.action==="winprint.canonView" && e.targetId===pc;
    if(!selected || !mine && e.action!=="winprint.originals") continue;
    const relevant=["winprint.originals","winprint.acquire","winprint.canonStart","winprint.canonView","scan.submit"].includes(e.action);
    if(!relevant) continue;
    if(e.r2?.limite || !d){
      if(e.r2?.limite||ok){limited=true;gaps.push(e.sequence);}
      if(e.action==="scan.submit"){latest=null;if(ok){unknownReceipt=unknownDisclosure=true;}}
      continue;
    }
    if(d.scanner!==scanner) continue;
    // Les envois historiques ne constituent pas une lecture prouvée O1-O3.
    if(d.version!==2){
      if(e.action==="scan.submit"&&d.disclosed&&ok&&d.success) disclosures.push({sequence:e.sequence,scanId:d.scanId});
      if(e.action==="scan.submit"&&ok&&d.success){unknownReceipt=unknownDisclosure=true;latest=null;}
      continue;
    }
    if(e.action==="winprint.originals"&&d.operation==="originals"&&ok&&d.success&&d.changed){
      moves.push({...d,sequence:e.sequence,mine:mine&&d.actorId===actorId});
      if(!mine) continue;
    }
    if(d.actorId!==actorId) {limited=true;gaps.push(e.sequence);continue;}
    observed=true;
    const item={...d,sequence:e.sequence};
    if(e.action==="winprint.acquire"&&d.operation==="acquire"&&ok&&d.success&&d.changed) acquisitions.set(d.after?.revision,item);
    if(e.action==="winprint.canonStart"&&d.operation==="canonStart"&&ok&&d.success) starts.set(d.id,item);
    if(e.action==="scan.submit"&&d.operation==="canonSend"){
      latest=item;
      if(!ok||!d.success||!d.received||!d.scanId) continue;
      if(d.disclosed) disclosures.push({sequence:e.sequence,scanId:d.scanId});
      const a=acquisitions.get(d.acquisition), s=starts.get(d.id);
      const linked=!!(a&&s&&a.sequence<s.sequence&&s.sequence<e.sequence&&s.acquisition===d.acquisition&&
        s.destination===d.destination&&d.pageCount===a.pages?.length&&same(d.quality,a.quality??[]));
      const job={...item,acquire:linked?a:null,views:[],documentary:null};
      if(linked) job.documentary=!!(d.right&&d.correct&&match(a.pages,expectedPages)&&a.quality.every(q=>q==="readable"));
      jobs.set(ref(d),job);deliveries.push(job);
      // Une nouvelle réception à la destination demandée remplace le verdict documentaire courant.
      // Une erreur de transfert ou une fuite distincte ne réécrit pas le document déjà livré.
      if(d.right&&d.pc===pc){current=job;unknownReceipt=false;}
      if(!linked&&d.right&&d.pc===pc) limited=true;
    }
    if(e.action==="winprint.canonView"&&d.operation==="canonView"&&ok&&d.success&&d.pc===pc&&["open","page"].includes(d.event)){
      const job=jobs.get(ref(d));
      if(job&&d.destination===job.destination&&d.pageCount===job.pageCount&&Number.isSafeInteger(d.page)&&
        d.page>=1&&d.page<=job.pageCount&&d.quality===job.quality?.[d.page-1]&&(!job.spaceId||d.safe)) job.views.push(item);
    }
  }
  const opened = (job,after=job.sequence,before=Infinity,all=false) => {
    const views=job.views.filter(v=>v.sequence>after&&v.sequence<before);
    const first=views.find(v=>v.event==="open");
    if(!first) return null;
    const seen=new Set();
    for(const v of views.filter(v=>v.sequence>=first.sequence)){
      seen.add(v.page);
      if(!all||seen.size===job.pageCount) return v.sequence;
    }
    return null;
  };
  const initial = deliveries.filter(j=>j.right&&j.pc===pc&&j.acquire?.settings?.source==="adf"&&
    match(j.acquire.pages,incidentPages)&&j.quality.every(q=>q==="showThrough"));
  const comparisons=deliveries.filter(j=>j.right&&j.pc===pc&&j.acquire?.settings?.source==="plate"&&
    j.acquire.pages.length===1&&expectedPages.includes(j.acquire.pages[0])&&same(j.quality,["readable"]));
  const finals=deliveries.filter(j=>j.right&&j.pc===pc&&j.documentary&&(!requireIncident||j.acquire?.settings?.source==="adf"));
  let sequence=null;
  const sheets=[...new Set(incidentPages.map(Math.abs))];
  // Chercher une séquence complète, sans retenir arbitrairement le premier essai sur vitre.
  for(const fin of finals){
    const verified=opened(fin,fin.sequence,Infinity,requireAllPages);
    if(!verified) continue;
    if(!requireIncident){sequence={final:fin.sequence,verified};break;}
    for(const bad of initial){
      const badOpen=opened(bad,bad.sequence,fin.acquire.sequence);
      if(!badOpen||finals.some(j=>j.sequence<badOpen))continue;
      const candidates=requireComparison?comparisons.filter(c=>c.acquire.sequence>badOpen && c.sequence<fin.acquire.sequence):[null];
      for(const cmp of candidates){
        const cmpOpen=cmp?opened(cmp,cmp.sequence,fin.acquire.sequence):badOpen;
        if(!cmpOpen||gaps.some(n=>n>bad.acquire.sequence&&n<verified))continue;
        const ownMoves=moves.filter(m=>m.sequence>bad.acquire.sequence&&m.sequence<fin.acquire.sequence);
        const recovered=!requireRecovery||sheets.every(n=>ownMoves.find(m=>m.action==="move"&&m.source==="output"&&has(m.before,"output",n)&&!has(m.after,"output",n))?.mine);
        const flipped=!requireFlip||sheets.every(n=>{
          const last=ownMoves.filter(m=>m.action==="flip"&&signAt(m.before,n)!==signAt(m.after,n)).at(-1);
          return last?.mine&&last.sequence>cmpOpen&&signAt(last.before,n)===-signAt(fin.acquire.before,n)&&signAt(last.after,n)===signAt(fin.acquire.before,n);
        });
        if(recovered&&flipped){sequence={incident:bad.sequence,incidentViewed:badOpen,comparison:cmp?.sequence??null,
          comparisonViewed:cmp?cmpOpen:null,final:fin.sequence,verified};break;}
      }
      if(sequence)break;
    }
    if(sequence)break;
  }
  if(!observed&&!limited&&!disclosures.length&&!unknownReceipt)return missing;
  const confidentialityError=disclosures.length>0;
  const coverage=limited||unknownReceipt||trace.coverage==="since-import"?"partial":"observed";
  const uncertain=coverage==="partial";
  return {coverage,technical:latest?!!(latest.success&&latest.received&&latest.scanId):null,
    // Un document reçu mais non déterminable ne doit pas hériter du verdict d’une fuite antérieure.
    documentary:unknownReceipt?null:current?current.documentary:deliveries.some(j=>j.right===false)?false:null,
    procedure:confidentiality==="strict"&&confidentialityError?false:sequence&&!(confidentiality==="strict"&&unknownDisclosure)?true:uncertain?null:false,
    verified:unknownReceipt||!current?null:!!opened(current,current.sequence,Infinity,requireAllPages),disclosures,
    confidentialityError:confidentialityError?true:uncertain?null:false,confidentiality,
    technicalSequence:latest?.sequence??null,documentSequence:unknownReceipt?null:current?.sequence??null,sequence};
}
