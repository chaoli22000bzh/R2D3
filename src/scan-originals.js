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
  return {plate,capacity,adfReadSide:adf?readSide:null,sizes,duplex:hardware.rectoVerso===true};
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
    fields(d,["scanner","sheets","initial","settings"],["adfReadSide"]);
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
    fields(current,["scanner","revision","positions"]);
    requireValue(Number.isSafeInteger(current.revision)&&current.revision>=0,"révision");
    checkPositions(current.positions,d,capabilities(d,assets.find(a=>a.id===d.scanner)));
  }
  return structuredClone(saved);
}
export function describeOriginals(device,current,asset){
  return structuredClone({status:"ok",...current,capabilities:capabilities(device,asset),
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

// Seule une réussite limitée rend les faces et l'ordre inconnus. La révision
// reste vérifiable, chaque commande réussie l'incrémente exactement une fois.
export function checkOriginalsHistory(config,saved,trace){
  if(!Array.isArray(trace?.entries))return;
  const last=new Map();
  function check(actual,expected){
    if(!expected)return;
    requireValue(actual?.revision===expected.revision &&
      (!expected.faces || zones.every(k=>{
        const a=actual[k],b=expected.faces[k];
        return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>v===b[i]);
      })),"continuité des originaux");
  }
  for(const entry of trace.entries){
    if(entry?.source!=="assembly"||entry.action!=="winprint.originals")continue;
    const id=entry.targetId, prior=last.get(id), d=entry.r2?.detail033;
    const success=entry.outcome?.status==="reussie";
    if(success||d?.changed)requireValue(saved,"état physique manquant");
    if(entry.r2?.limite===true){
      if(success&&prior)last.set(id,{revision:prior.revision+1});
      continue;
    }
    if(!success&&!d?.before&&!d?.after)continue; // refus avant exécution
    requireValue(d?.version===2&&d.operation==="originals"&&d.scanner===id&&
      d.success===success&&d.changed===success&&Number.isSafeInteger(d.before?.revision)&&
      d.before.revision>=0&&d.after?.revision===d.before.revision+Number(success),"continuité du geste");
    check(d.before,prior);
    if(!success)check(d.after,{revision:d.before.revision,faces:d.before});
    last.set(id,{revision:d.after.revision,faces:d.after});
  }
  for(const [id,expected] of last){
    const device=config?.devices.find(d=>d.scanner===id);
    const current=saved?.devices.find(d=>d.scanner===id);
    requireValue(device&&current,"continuité de l’appareil");
    check(snapshot(current,device),expected);
  }
}
