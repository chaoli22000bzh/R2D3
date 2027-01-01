// Le parc fixe les capacités. Les positions courantes ne modifient jamais la définition du TP.
import { options } from "./canon-scan.js";

const zones = ["plate", "adf", "output", "desk"];
const record = x => x !== null && typeof x === "object" && !Array.isArray(x);
const key = s => typeof s === "string" && /^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,95}$/.test(s);
function requireValue(ok, field) {
  if (!ok) throw Error("Originaux de numérisation incompatibles : " + field);
}
function fields(x, names, optional = []) {
  requireValue(record(x) && names.every(k => Object.hasOwn(x,k)) &&
    Object.keys(x).every(k => names.includes(k) || optional.includes(k)), names.join(", "));
}
function capabilities(device, asset) {
  const hardware = asset?.scanner;
  requireValue(hardware && ["À plat","Défilement","Mixte"].includes(hardware.type), "scanner");
  const plate = hardware.type !== "Défilement";
  const adf = hardware.type !== "À plat";
  const capacity = adf ? hardware.adfFeuilles : 0;
  requireValue(!adf || (Number.isSafeInteger(capacity) && capacity > 0), "capacité du chargeur");
  const canon = /C3826i\b/i.test(asset.model) && /canon/i.test(asset.manufacturer);
  const readSide = device.adfReadSide ?? (canon ? "up" : undefined);
  requireValue(adf ? ["up","down"].includes(readSide) && (!canon || readSide==="up")
    : device.adfReadSide===undefined, "sens de lecture du chargeur");
  const sizes = hardware.format?.split(" et ") ?? [];
  const s = device.settings;
  fields(s, ["source", ...Object.keys(options)]);
  requireValue((s.source==="adf" && adf || s.source==="plate" && plate) &&
    Object.entries(options).every(([k, choices])=>choices.includes(s[k])) &&
    sizes.includes(s.size) && s.dpi <= parseInt(hardware.resolution,10) &&
    (s.sides==="Recto" || s.source==="adf" && hardware.rectoVerso===true), "réglages");
  return {plate,capacity,adfReadSide:adf?readSide:null,sizes,maxDpi:parseInt(hardware.resolution,10),duplex:hardware.rectoVerso===true};
}
function checkPositions(state, device, caps) {
  fields(state,zones);
  requireValue((state.plate===null || caps.plate) && ["adf","output","desk"].every(k=>Array.isArray(state[k])) &&
    state.adf.length<=caps.capacity && (!state.output.length || caps.capacity), "support ou capacité");
  const available = new Set(device.sheets.map(f=>f.id));
  for (const k of zones) {
    for(const f of stack(state,k)){
      fields(f,["sheet","up"]);
      requireValue(available.delete(f.sheet) && ["front","back"].includes(f.up), "feuille inconnue, répétée ou face invalide");
    }
  }
  requireValue(!available.size,"feuille manquante");
}
function stack(state,k) {
  return k==="plate" ? (state.plate===null ? [] : [state.plate]) : state[k];
}
function put(state,k,items) {
  state[k]=k==="plate" ? items[0]??null : items;
}
export function originalsConfig(raw, assets) {
  fields(raw,["version","devices"]);
  requireValue(raw.version===1 && Array.isArray(raw.devices),"version");
  const used=new Set();
  for(const d of raw.devices){
    fields(d,["scanner","sheets","initial","settings"],["adfReadSide","documents"]);
    if(d.documents!==undefined){
      const ids=new Set();
      requireValue(Array.isArray(d.documents),"catalogue");
      const text=x=>typeof x==="string"&&x.length<=100;
      for(const doc of d.documents){
        fields(doc,["id","title","issuer","recipient","date","rows"]);
        requireValue(key(doc.id)&&!ids.has(doc.id)&&[doc.title,doc.issuer,doc.recipient,doc.date].every(text)&&
          doc.title.trim()&&Array.isArray(doc.rows)&&doc.rows.length<=10&&
          doc.rows.every(r=>Array.isArray(r)&&r.length===3&&r.every(text)),"document");
        ids.add(doc.id);
      }
    }
    requireValue(key(d.scanner) && !used.has(d.scanner) && Array.isArray(d.sheets),"appareil");
    used.add(d.scanner);
    const caps=capabilities(d,assets.find(a=>a.id===d.scanner));
    const unique=new Set();
    for(const f of d.sheets){
      fields(f,["id","front","back","size"],["opacity"]);
      requireValue(key(f.id) && !unique.has(f.id) && caps.sizes.includes(f.size) &&
        [f.front,f.back].every(side=>side===null||key(side)) &&
        (f.opacity===undefined || Number.isFinite(f.opacity)&&f.opacity>=0&&f.opacity<=1),"description de feuille");
      unique.add(f.id);
    }
    checkPositions(d.initial,d,caps);
  }
  return structuredClone(raw);
}
export function restoreOriginals(config,saved,assets) {
  if(config===undefined){
    requireValue(saved===undefined,"définition absente");
    return;
  }
  const {devices}=originalsConfig(config,assets);
  if(saved===undefined)return {version:1,devices:devices.map(d=>({
    scanner:d.scanner,revision:0,positions:structuredClone(d.initial)
  }))};
  fields(saved,["version","devices"]);
  requireValue(saved.version===1 && Array.isArray(saved.devices) && saved.devices.length===devices.length,"sauvegarde");
  for(const d of devices) {
    const current=saved.devices.find(x=>x?.scanner===d.scanner);
    fields(current,["scanner","revision","positions"],["last"]);
    requireValue(Number.isSafeInteger(current.revision)&&current.revision>=0,"révision");
    const asset=assets.find(a=>a.id===d.scanner);
    checkPositions(current.positions,d,capabilities(d,asset));
    if(current.last!==undefined){
      validateAcquisition(d,current.last,asset,current.revision);
    }
  }
  return structuredClone(saved);
}
export function describeOriginals(device,current,asset){
  const caps=capabilities(device,asset);
  return structuredClone({status:"ok",...current,capabilities:caps,
    ...(current.last?{document:documentFor(device,current.last,caps)}:{}),
    sheets:device.sheets,settings:device.settings});
}
// Indices signés dans la définition, à partir de 1. Aucun contenu de document dans la preuve.
function snapshot(current,device){
  const indices=new Map(device.sheets.map((f,i)=>[f.id,i+1]));
  const state={revision:current.revision};
  for(const k of zones)state[k]=stack(current.positions,k).map(f=>indices.get(f.sheet)*(f.up==="front"?1:-1));
  return state;
}
export function handleOriginals(device,current,asset,p,actorId) {
  const {action,source,sheet,to}=p;
  const before=snapshot(current,device);
  const valid=["move","flip","reverse","earlier","later"].includes(action);
  const detail={version:2,operation:"originals",scanner:device.scanner,actorId:actorId??null,
    action:valid?action:null,source:zones.includes(source)?source:null,scope:sheet===null?"stack":"sheet",
    to:zones.includes(to)?to:null,sheet:key(sheet)?sheet:null,before,after:before};
  const fail=(code,message)=>({success:false,code,message,detail033:{...detail,code,success:false,changed:false}});
  const invalid=()=>fail("original_invalid","Manipulation indisponible.");
  if(!valid||!detail.source||!(sheet===null||key(sheet))||
    Object.keys(p).some(k=>!["action","source","sheet","revision"].includes(k)&&!(action==="move"&&k==="to")))return invalid();
  if(p.revision!==current.revision)return fail("original_stale","Les originaux ont changé. Actualisez la sélection.");
  const positions=structuredClone(current.positions), items=stack(positions,source);
  const index=items.findIndex(f=>f.sheet===sheet);
  if(!items.length||sheet!==null&&index<0)return invalid();
  const selected=sheet===null?items.slice():[items[index]];
  if(action==="move"){
    if(!["plate","adf","desk"].includes(to)||to===source)return invalid();
    const caps=capabilities(device,asset);
    const dest=stack(positions,to);
    if(to==="plate"&&(!caps.plate||dest.length||selected.length>1)||
       to==="adf"&&dest.length+selected.length>caps.capacity)
      return fail("original_capacity","Place insuffisante sur ce support.");
    put(positions,source,items.filter(f=>!selected.includes(f)));
    put(positions,to,[...dest,...selected]);
  }else if(action==="flip"){
    for(const f of selected)f.up=f.up==="front"?"back":"front";
    if(sheet===null)items.reverse();
  }else if(action==="reverse"){
    if(sheet!==null||items.length<2)return invalid();
    items.reverse();
  }else{
    const j=index+(action==="earlier"?-1:1);
    if(index<0||!items[j])return invalid();
    [items[index],items[j]]=[items[j],items[index]];
  }
  current.positions=positions;
  current.revision++;
  return {success:true,code:"original_updated",detail033:{...detail,after:snapshot(current,device),success:true,changed:true}};
}

// Le contexte de l'hôte fait autorité. Une lecture automatique ou simulée
// ne doit jamais être attribuée à l'utilisateur dont la session est ouverte.
function traceActor(entry){
  const c=entry.context;
  return c?.provenance==="student"||c?.provenance==="actor"?c.actorId:null;
}

// Le reçu du service est conservé dans le résultat générique, y compris
// quand le budget du détail pédagogique a été épuisé.
function checkReceipt(entry,job){
  const result=entry.outcome?.result?.result;
  requireValue(job.status==="done"&&job.id===entry.request?.params?.id&&job.scanId===result?.scanId&&
    job.destination===entry.request?.params?.destination&&job.startedBy===traceActor(entry),
    "continuité de la remise");
  const actual=job.delivery, receipt=result.delivery;
  if(job.destination==="smtp"){
    requireValue(actual?.serverId===receipt?.serverId&&Array.isArray(receipt?.messageIds)&&
      actual.messageIds.length===receipt.messageIds.length&&
      actual.messageIds.every((id,i)=>id===receipt.messageIds[i]),"continuité de la remise SMTP");
  }else if(job.destination==="smb"){
    requireValue(["shareId","folderId","fileId"].every(k=>actual?.[k]===receipt?.[k]),
      "continuité de la remise SMB");
  }
}

// Seule une réussite limitée rend les faces et l'ordre inconnus. La révision
// reste vérifiable, chaque commande réussie l'incrémente exactement une fois.
export function checkOriginalsHistory(config,saved,trace,panels=[]){
  if(!Array.isArray(trace?.entries))return;
  const last=new Map(), acquisitions=new Map(), readings=new Map(), movements=new Set();
  function readingFor(scanner,revision){
    const key=JSON.stringify([scanner,revision]);
    requireValue(!movements.has(key),"un déplacement ne constitue pas une lecture");
    return readings.get(key);
  }
  function check(actual,expected){
    if(!expected)return;
    requireValue(actual?.revision===expected.revision &&
      (!expected.faces || zones.every(k=>{
        const a=actual[k],b=expected.faces[k];
        return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>v===b[i]);
      })),"continuité des originaux");
  }
  for(const entry of trace.entries){
    if(entry?.source!=="assembly"||!["winprint.originals","winprint.acquire"].includes(entry.action))continue;
    const reading=entry.action==="winprint.acquire";
    const id=entry.targetId, prior=last.get(id), d=entry.r2?.detail033;
    const success=entry.outcome?.status==="reussie";
    if(success||d?.changed)requireValue(saved,"état physique manquant");
    if(entry.r2?.limite===true){
      if(success&&reading)acquisitions.delete(id);
      if(success&&prior){
        if(!reading)movements.add(JSON.stringify([id,prior.revision+1]));
        last.set(id,{revision:prior.revision+1});
      }
      continue;
    }
    if(!success&&!d?.before&&!d?.after)continue; // refus avant exécution
    requireValue(d?.version===2&&d.operation===(reading?"acquire":"originals")&&d.scanner===id&&
      d.success===success&&d.changed===success&&Number.isSafeInteger(d.before?.revision)&&
      d.before.revision>=0&&d.after?.revision===d.before.revision+Number(success),"continuité du geste");
    requireValue(d.actorId===traceActor(entry),"continuité de l’auteur du geste");
    check(d.before,prior);
    if(success&&!reading)movements.add(JSON.stringify([id,d.after.revision]));
    if(reading&&success){
      // Valider chaque lecture avant de retenir la dernière pour la reprise.
      const device=config?.devices.find(x=>x.scanner===id);
      const positions=verifyAcquisition(device,d);
      check(d.after,{revision:d.before.revision+1,faces:positions});
      acquisitions.set(id,d);
      readings.set(JSON.stringify([id,d.after.revision]),d);
    }
    if(!success)check(d.after,{revision:d.before.revision,faces:d.before});
    last.set(id,{revision:d.after.revision,faces:d.after});
  }
  const preceding=new Map(),previous=new Map();
  for(const proof of readings.values()){
    preceding.set(proof,previous.get(proof.scanner));
    previous.set(proof.scanner,proof.after.revision);
  }
  function checkSeries(scanner,series,actor){
    for(const [i,job] of series.entries()){
      const proof=readingFor(scanner,job.revision);
      if(i&&proof&&preceding.get(proof)!==undefined)
        requireValue(preceding.get(proof)<=series[i-1].revision,"lecture intermédiaire dans la série");
      if(proof)requireValue(proof.actorId===(actor??null)&&Object.keys(job.settings).every(k=>proof.settings[k]===job.settings[k])&&
        JSON.stringify(job.input)===JSON.stringify(proof.before.plate),"continuité des lectures sur vitre");
    }
  }
  for(const panel of panels)if(panel.series)checkSeries(panel.scanner,panel.series,panel.seriesActor);
  for(const panel of panels)for(const j of panel.jobs){
    if(j.prior)checkSeries(panel.scanner,[...j.prior,j.acquisition],j.startedBy);
    if(!j.acquisition)continue;
    const job=j.acquisition, proof=readingFor(panel.scanner,job.revision);
    if(proof)requireValue(Object.keys(job.settings).every(k=>proof.settings[k]===job.settings[k])&&
      JSON.stringify(job.input)===JSON.stringify(proof.before[job.settings.source]),"continuité du fichier");
  }
  // L'absence de détail (plafond ou reprise historique) ne prouve rien.
  // Une liste présente doit en revanche décrire exactement le travail archivé.
  const starts=new Map(),sends=new Set(),latestReading=new Map();
  for(const entry of trace.entries){
    const d=entry?.r2?.detail033;
    if(entry.source==="assembly"&&entry.action==="winprint.acquire"&&entry.outcome?.status==="reussie")
      latestReading.set(entry.targetId,d?.after?.revision);
    if(entry.source==="assembly"&&entry.action==="scan.submit"&&entry.outcome?.status==="reussie"){
      const panel=panels.find(x=>x.scanner===entry.targetId);
      const sent=panel?.jobs[entry.request?.params?.id-1]??
        panel?.jobs.find(j=>j.status==="done"&&j.scanId===entry.outcome?.result?.result?.scanId);
      if(sent?.acquisition)checkReceipt(entry,sent);
    }
    if(d?.version!==2||!["canonStart","canonSend","canonView"].includes(d.operation))continue;
    const job=panels.find(x=>x.scanner===d.scanner)?.jobs[d.id-1];
    requireValue(job?.acquisition&&job.acquisition.revision===d.acquisition&&job.destination===d.destination&&
      (d.operation==="canonStart"||job.scanId===d.scanId)&&d.success===(entry.outcome?.status==="reussie"),
      "continuité du transfert");
    const viewing=d.operation==="canonView",sending=d.operation==="canonSend";
    requireValue(entry.source==="assembly"&&entry.action===(sending?"scan.submit":"winprint."+d.operation)&&
      d.actorId===traceActor(entry)&&
      (viewing?d.pc===entry.targetId&&d.id===entry.request?.params?.id:
        d.scanner===entry.targetId&&job.startedBy===d.actorId),"continuité de l’auteur ou du poste");
    const listed=Object.hasOwn(d,"acquisitions");
    if(listed){
      const ids=acquisitionRefs(job).acquisitions;
      requireValue(!viewing&&ids&&Array.isArray(d.acquisitions)&&d.acquisitions.length===ids.length&&
        ids.every((id,i)=>d.acquisitions[i]===id),"continuité des références de la série");
    }
    if(!viewing&&job.prior){
      if(sending){
        requireValue(!sends.has(job)&&(!starts.has(job)||starts.get(job)===listed),"concordance de la série");
        sends.add(job);
      }else{
        if(job.status==="pending")requireValue(listed===(job.seriesListed===true),"références de la tâche en attente");
        const latest=latestReading.get(d.scanner);
        requireValue(!starts.has(job)&&!sends.has(job)&&(!listed||latest===undefined||latest===d.acquisition),
          "ordre de la série");
        starts.set(job,listed);
      }
    }
    if(sending)requireValue(entry.request?.params?.id===job.id,"continuité de la référence du transfert");
    if(viewing&&!d.success)continue;
    const pages=jobDocument(config.devices.find(x=>x.scanner===d.scanner),job).pages;
    requireValue(d.pageCount===pages.length,"continuité de la pagination");
    if(d.operation==="canonView"){
      requireValue(job.status==="done"&&Number.isSafeInteger(d.page)&&d.page>0&&d.page<=pages.length&&
        d.quality===pages[d.page-1].quality&&["open","page"].includes(d.event),"continuité de la consultation");
    }else{
      requireValue(Object.keys(options).every(k=>d.settings?.[k]===job.settings[k])&&
        d.original===job.original,"continuité des réglages du fichier");
      if(d.operation==="canonSend"){
        requireValue(d.received===(job.status==="done")&&d.received===d.success&&
          JSON.stringify(d.quality)===JSON.stringify(pages.map(p=>p.quality)),"continuité de la réception");
      }
    }
  }
  for(const [id,expected] of last){
    const device=config?.devices.find(d=>d.scanner===id);
    const current=saved?.devices.find(d=>d.scanner===id);
    requireValue(device&&current,"continuité de l’appareil");
    check(snapshot(current,device),expected);
    const proof=acquisitions.get(id);
    if(proof){
      const job=current.last;
      requireValue(job?.revision===proof.after.revision&&
        Object.keys(job.settings).every(k=>proof.settings?.[k]===job.settings[k])&&
        JSON.stringify(job.input)===JSON.stringify(proof.before[job.settings.source]),"continuité de l’acquisition");
    }
  }
}

// Reconstituer la lecture à partir de l’état antérieur, indépendamment
// des valeurs annoncées dans after, automatic et la sauvegarde courante.
function verifyAcquisition(device,proof){
  const {before,settings}=proof;
  const adf=settings?.source==="adf";
  requireValue(device&&record(settings)&&(adf||settings.source==="plate")&&
    Object.entries(options).every(([k,choices])=>choices.includes(settings[k]))&&
    (adf||settings.sides==="Recto"),"continuité des réglages");
  requireValue(zones.every(k=>Array.isArray(before[k]))&&before.plate.length<=1&&
    (!adf||before.adf.length>0),"continuité des supports");
  const remaining=new Set(device.sheets.map((_,i)=>i+1));
  for(const k of zones)for(const n of before[k]){
    requireValue(Number.isSafeInteger(n)&&remaining.delete(Math.abs(n)),"continuité des feuilles");
  }
  requireValue(!remaining.size,"continuité des feuilles");
  const input=before[settings.source],feed=adf?input:[];
  const pages=documentFor(device,{settings,input},{adfReadSide:device.adfReadSide??"up"}).pages;
  const same=(values,expected)=>Array.isArray(values)&&values.length===expected.length&&
    expected.every((value,i)=>value===values[i]);
  requireValue(same(proof.pages,pages.map(p=>p.face))&&
    same(proof.quality,pages.map(p=>p.quality))&&same(proof.automatic?.feed,feed),
    "continuité du document");
  return adf?{...before,adf:[],output:[...before.output,...feed]}:before;
}

// Les indices signés du document désignent cette fois la face lue.
// Le moteur conserve une entrée immuable et reconstruit les pages à la demande.
function documentFor(device,job,caps){
  const first=job.settings.source==="plate"||caps.adfReadSide==="down"?-1:1;
  const faces=job.input.flatMap(n=>job.settings.sides==="Recto"?[first*n]:[first*n,-first*n]);
  if(!faces.length)faces.push(0);
  const documents=new Map((device.documents??[]).map(d=>[d.id,d]));
  const pages=faces.map(face=>{
    const f=device.sheets[Math.abs(face)-1];
    const visible=f?.[face>0?"front":"back"];
    const reverse=f?.[face>0?"back":"front"];
    const ref=visible||reverse||null;
    return {face,ref,quality:visible?"readable":reverse?"showThrough":"blank",
      opacity:f?.opacity??0.86,content:documents.get(ref)??null};
  });
  return {revision:job.revision,settings:job.settings,pages};
}

export function acquireOriginals(device,current,asset,p,actorId){
  const before=snapshot(current,device);
  const detail={version:2,operation:"acquire",scanner:device.scanner,actorId:actorId??null,
    before,after:before,success:false,changed:false};
  const fail=(code,message)=>({success:false,code,message,detail033:{...detail,code}});
  let caps;
  try{
    fields(p,["revision","settings"]);
    caps=capabilities({...device,settings:p.settings},asset);
  }catch{
    return fail("scan_settings","Paramètres de lecture indisponibles.");
  }
  const settings=structuredClone(p.settings);
  detail.settings=settings;
  if(p.revision!==current.revision)return fail("original_stale","Les originaux ont changé. Actualisez la sélection.");
  if(asset.poweredOn===false||asset.status!=="En service")return fail("scanner_offline","Appareil indisponible.");
  const adf=settings.source==="adf",input=before[settings.source];
  if(adf&&!input.length)return fail("adf_empty","Placez des originaux dans le chargeur.");
  const job={revision:current.revision+1,settings,input};
  const doc=documentFor(device,job,caps);
  if(adf){
    current.positions.output.push(...current.positions.adf);
    current.positions.adf=[];
  }
  current.revision=job.revision;
  current.last=job;
  return {success:true,code:"scan_acquired",detail033:{...detail,success:true,changed:true,
    after:snapshot(current,device),automatic:{feed:adf?input:[]},
    pages:doc.pages.map(page=>page.face),quality:doc.pages.map(page=>page.quality)}};
}


// Le travail mémorise uniquement la référence et les faces acquises.
// Ne jamais reconstruire un ancien fichier depuis la dernière lecture.
export function validateAcquisition(d,job,asset,revision){
  requireValue(d&&Number.isSafeInteger(revision),"scanner de la lecture");
  fields(job,["revision","settings","input"]);
  const caps=capabilities({...d,settings:job.settings},asset);
  requireValue(Number.isSafeInteger(job.revision)&&job.revision>0&&job.revision<=revision&&
    Array.isArray(job.input)&&(job.settings.source==="plate"?job.input.length<=1:
      job.input.length>0&&job.input.length<=caps.capacity)&&
    new Set(job.input.map(Math.abs)).size===job.input.length&&
    job.input.every(n=>Number.isSafeInteger(n)&&n!==0&&Math.abs(n)<=d.sheets.length),"acquisition");
}
export function archivedDocument(device,job){
  return documentFor(device,job,{adfReadSide:device.adfReadSide??"up"});
}

export function validateSeries(device,series,asset,revision){
 requireValue(Array.isArray(series)&&series.length>0,"série de lectures");
 let previous=0;
 for(const job of series){
  validateAcquisition(device,job,asset,revision);
  requireValue(job.settings.source==="plate"&&job.revision>previous&&
    Object.keys(options).every(k=>job.settings[k]===series[0].settings[k]),"ordre des lectures");
  previous=job.revision;
 }
}
export function jobDocument(device,job){
 const doc=archivedDocument(device,job.acquisition);
 if(job.prior)doc.pages=[...job.prior.flatMap(a=>archivedDocument(device,a).pages),...doc.pages];
 return doc;
}

// Index mécanique indépendant du fichier, y compris sans trace pédagogique.
// Chaque lecture sur vitre mémorise une face signée (0 si vide) et son prédécesseur.
export function checkGlassIndex(panel,device,current){
 const index=panel.glassIndex;
 if(index===undefined)return; // anciennes copies
 requireValue(Array.isArray(index)&&index.length&&device&&current,"index des lectures");
 const entries=new Map();
 let previous=0;
 for(const entry of index){
  fields(entry,["revision","face","previous"]);
  requireValue(Number.isSafeInteger(entry.revision)&&entry.revision>previous&&entry.revision<=current.revision&&
   Number.isSafeInteger(entry.face)&&Math.abs(entry.face)<=device.sheets.length&&
   (entry.previous===0||entry.previous===previous||(!previous&&Number.isSafeInteger(entry.previous)&&entry.previous>0&&entry.previous<entry.revision)),"index de la vitre");
  previous=entry.revision;
  entries.set(previous,entry);
 }
 function check(list,linked){
  for(const [i,job] of list.entries()){
   if(job.revision<index[0].revision)continue;
   const entry=entries.get(job.revision);
   if(job.settings.source!=="plate"){requireValue(!entry,"source de lecture");continue;}
   requireValue(entry&&entry.face===(job.input[0]??0)&&
    (!linked||entry.previous===(list[i-1]?.revision??0)),"référence de page sur vitre");
  }
 }
 if(current.last)check([current.last],false);
 if(panel.series)check(panel.series,true);
 for(const j of panel.jobs)if(j.acquisition)check([...(j.prior??[]),j.acquisition],!!j.prior);
}

// Les lectures sont celles du travail figé, jamais celles de la vitre courante.
export function acquisitionRefs(job){
 const acquisition=job.acquisition.revision;
 return job.prior?.length ? {acquisition,acquisitions:[...job.prior.map(r=>r.revision),acquisition]} : {acquisition};
}
