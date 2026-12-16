import {legacyServer} from "./asset-profiles.js";
/* V27: portable hardware definitions. No network state, MACs, cables or asset IDs. */
import {createAssetRegistry} from "./asset-profiles.js?v=1.3.0";
const copy=v=>JSON.parse(JSON.stringify(v));
const ok=(data={})=>({success:true,...data});
const bad=(message,code="invalid_library")=>({success:false,code,message});
const obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const str=v=>typeof v==="string";
const need=r=>{if(!r?.success)throw Error(r?.message??"Opération refusée.");return r;};
const group=(type,prefix,count,start=1,digits=2)=>({type,prefix,count,start,digits});
export const networkCapabilityChoices=[
 ["ethernet-switching","Commutation Ethernet"],["vlan","VLAN"],["inter-vlan-routing","Routage inter-VLAN"],
 ["ipv4-router","Routeur IPv4"],["ip-helper","IP Helper"],["dhcp-server","Serveur DHCP"],["wifi-ap","Point d’accès Wi-Fi"]
];
export const portChoices=[
 ["ethernet-rj45","Ethernet RJ45"],["ethernet-fibre","Ethernet fibre (LC)"],["wifi","Wi-Fi"],
 ["bluetooth","Bluetooth"],["cellular","4G/5G/6G"],["usb-a","USB-A"],["usb-b","USB-B"],["usb-c","USB-C"],
 ["hdmi","HDMI"],["vga","VGA"],["dvi","DVI"],["displayport","DisplayPort"],["mini-displayport","Mini DisplayPort"],["db9","DB9 (série)"]
];
export function networkFamily(p){
 const c=new Set(p?.networkCapabilities??[]);
 if(c.has("box-internet"))return c.size===1?"box":null;
 if(c.has("wifi-ap"))return c.size===1?"wifi":null;
 if(c.has("ipv4-router"))return [...c].every(x=>["ipv4-router","ip-helper","dhcp-server"].includes(x))?"router":null;
 if(c.has("ethernet-switching")){
  if(c.has("inter-vlan-routing")&&c.has("vlan"))return [...c].every(x=>["ethernet-switching","vlan","inter-vlan-routing","ip-helper","dhcp-server"].includes(x))?"switch-l3":null;
  if(c.has("vlan")&&c.size===2)return "switch-l2";
  if(c.size===1)return "switch-simple";
 }
 return null;
}
export const familyNames={"switch-simple":"Switch non administrable","switch-l2":"Switch L2","switch-l3":"Switch L3","router":"Routeur","box":"Box Internet","wifi":"Borne Wi-Fi"};
export function profileDisplayName(p){
 if(networkFamily(p)==="box"||p?.name==="Box Internet (composition interne)")return "Box Internet";
 return networkFamily(p)==="switch-l2"&&p.name==="Switch L2 administrable"?"Switch L2":p?.name??"";
}
export function profileDefinition(p){
 return {name:p.name,fields:copy(p.fields??[]),portGroups:(p.portGroups??[]).map(({type,prefix,start,count,digits})=>({type,prefix,start,count,digits:digits??2})),
 networkCapabilities:networkCapabilityChoices.map(([c])=>c).filter(c=>p.networkCapabilities?.includes(c)).concat(p.networkCapabilities?.includes("box-internet")?["box-internet"]:[]),poe:p.poe===true};
}
const def=(name,portGroups,networkCapabilities,poe=false)=>({name,fields:[],portGroups,networkCapabilities,poe});
const boxDefinition=()=>def("Box Internet",[],["box-internet"]);
export function defaultNetworkProfiles(){
 return [
  def(familyNames["switch-simple"],[group("ethernet-rj45","LAN",5)],["ethernet-switching"]),
  def(familyNames["switch-l2"],[group("ethernet-rj45","LAN",8)],["ethernet-switching","vlan"],true),
  def(familyNames["switch-l3"],[group("ethernet-rj45","GE",24),group("ethernet-fibre","SFP",12)],["ethernet-switching","vlan","inter-vlan-routing","ip-helper","dhcp-server"]),
  def(familyNames.router,[group("ethernet-rj45","GE",4)],["ipv4-router","ip-helper","dhcp-server"]),
  boxDefinition(),
  def(familyNames.wifi,[group("ethernet-rj45","ETH",1),group("wifi","RADIO",1)],["wifi-ap"])
 ];
}
function checkDefinition(p,{draft=false}={}){
 if(!obj(p)||!str(p.name)||!p.name.trim()||!Array.isArray(p.fields)||!Array.isArray(p.portGroups)||
 !Array.isArray(p.networkCapabilities)||new Set(p.networkCapabilities).size!==p.networkCapabilities.length||typeof p.poe!=="boolean")throw Error("Définition de profil invalide.");
 if(p.networkCapabilities.includes("box-internet")){
  if(networkFamily(p)!=="box"||JSON.stringify(profileDefinition(p))!==JSON.stringify(boxDefinition()))throw Error("La composition native de la box est fixe.");
  return;
 }
 if(p.networkCapabilities.some(c=>!networkCapabilityChoices.some(([id])=>id===c)))throw Error("Capacité hors lot réseau.");
 if(!draft&&!networkFamily(p))throw Error("Choisir une famille réseau compatible avant l’enregistrement.");
 // Ces noms ont des comportements spécifiques dans le registre historique.
 if(/^(Ordinateur|PC fixe|Imprimante laser monochrome|Imprimante laser couleur|Photocopieur multifonction laser couleur)$/i.test(p.name.trim()))throw Error("Nom réservé à une autre famille.");
}
function install(registry,p,name=p.name,{draft=false}={}){
 checkDefinition(p,{draft});
 if(networkFamily(p)==="box")throw Error("La box utilise son constructeur natif.");
 const id=need(registry.createProfile(name)).profile.id;
 for(const f of p.fields)need(registry.addField(id,f));
 for(const g of p.portGroups)need(registry.addPortGroup(id,g));
 for(const [c] of networkCapabilityChoices)if(p.networkCapabilities.includes(c))need(registry.setProfileNetworkCapability(id,c,true));
 if(p.poe)need(registry.setProfilePoe(id,true));
 return registry.getProfile(id);
}
export function normalizeNetworkProfile(p,{draft=false}={}){
 checkDefinition(p,{draft});
 if(networkFamily(p)==="box")return boxDefinition();
 return profileDefinition(install(createAssetRegistry(),p,p.name,{draft}));
}
// Edit through the native API; drafts may temporarily have no network capability.
export function editNetworkProfile(p,operation,params={}){
 const registry=createAssetRegistry();
 const current=install(registry,p,p.name,{draft:true}),id=current.id;
 const methods={
  rename:()=>registry.renameProfile(id,params.name),
  "field.add":()=>registry.addField(id,params.field),
  "field.edit":()=>registry.editField(id,params.key,params.patch),
  "field.remove":()=>registry.removeField(id,params.key),
  "field.move":()=>registry.moveField(id,params.key,params.position),
  "port.add":()=>registry.addPortGroup(id,params.group),
  "port.remove":()=>registry.removePortGroup(id,params.groupId),
  capability:()=>registry.setProfileNetworkCapability(id,params.capability,params.enabled),
  poe:()=>registry.setProfilePoe(id,params.enabled)
 };
 if(!Object.hasOwn(methods,operation))throw Error("Commande de profil inconnue.");
 need(methods[operation]());
 return normalizeNetworkProfile(profileDefinition(registry.getProfile(id)),{draft:true});
}
// Model editor policy: family capabilities are assigned, never selected by the teacher.
export function modelPortChoices(profile){
 const family=networkFamily(profile);
 if(family==="box"||family==="wifi")return [];
 return portChoices.filter(([type])=>["ethernet-rj45","ethernet-fibre","usb-a","usb-b","usb-c","db9"].includes(type));
}
export function canonicalModelProfile(profile){
 const family=networkFamily(profile),base=defaultNetworkProfiles().find(p=>networkFamily(p)===family);
 if(!base)throw Error("Choisir une famille réseau.");
 if(family==="box")return boxDefinition();
 const p=profileDefinition(profile);
 p.networkCapabilities=base.networkCapabilities;
 if(family==="wifi"){
  p.portGroups=base.portGroups;
  p.poe=false;
 }
 return normalizeNetworkProfile(p);
}
export function modelNeedsConformity(profile){
 if(!networkFamily(profile))return false;
 // Une Box native contient ses ports internes, sa définition portable reste fixe.
 if(networkFamily(profile)==="box")return false;
 return JSON.stringify(normalizeNetworkProfile(profile))!==JSON.stringify(canonicalModelProfile(profile));
}
// UI operation accepts final counts in one transaction, including replacement of
// the last RJ45 group by fibre. Native validation owns names and constraints.
export function updateModelHardware(registry,id,{groups,poe}={}){
 const current=registry.getProfile(id),family=networkFamily(current);
 if(!family||["box","wifi"].includes(family))return bad("Composition fixe ou profil hors lot réseau.");
 if(!Array.isArray(groups)||family.startsWith("switch-")&&typeof poe!=="boolean"||
    !family.startsWith("switch-")&&poe!==undefined)return bad("Caractéristiques matérielles invalides.");
 const allowed=new Set(modelPortChoices(current).map(([type])=>type));
 if(groups.some(g=>!allowed.has(g?.type)&&!current.portGroups.some(old=>old.id===g?.id&&old.type===g.type)))return bad("Connectique non proposée pour cette famille.");
 // The old registry remains a generic API, including previously saved definitions.
 // When editing a family model, required functions are always restored for future assets.
 function apply(target){
  const result=target.replaceProfilePortGroups(id,groups);if(!result.success)return result;
  if(poe!==undefined){const checked=target.setProfilePoe(id,poe);if(!checked.success)return checked;}
  if(["switch-l3","router"].includes(family))for(const capability of ["ip-helper","dhcp-server"]){
   const checked=target.setProfileNetworkCapability(id,capability,true);if(!checked.success)return checked;
  }
  return result;
 }
 const preview=createAssetRegistry(registry.exportState());
 const checked=apply(preview);if(!checked.success)return checked;
 const updated=apply(registry);if(!updated.success)return updated;
 return ok({code:"hardware_updated",message:"Caractéristiques du modèle enregistrées.",profile:registry.getProfile(id)});
}
export function editModelHardware(profile,params){
 const {registry,profile:p}=draftRegistry(canonicalModelProfile(profile));
 need(updateModelHardware(registry,p.id,params));
 return profileDefinition(registry.getProfile(p.id));
}
export function draftRegistry(p){
 const registry=createAssetRegistry(),profile=install(registry,p,p.name,{draft:true});
 return {registry,profile};
}
function normalizedInfo(info){
 if(!obj(info)||!str(info.name)||!info.name.trim())throw Error("Nom de matériel obligatoire.");
 const out={name:info.name.trim()};
 for(const k of ["manufacturer","model","serialNumber","status","location"]){
  if(info[k]!==undefined){if(!str(info[k]))throw Error("Caractéristique invalide : "+k);out[k]=info[k];}
 }
 if(info.reservable!==undefined){if(typeof info.reservable!=="boolean")throw Error("Réservable invalide.");out.reservable=info.reservable;}
 return out;
}
function applyAsset(registry,p,info,values,extensions,base=null,sourceId=null){
 let created;
 if(networkFamily(p)==="box"){
  created=need(registry.createBoxComposite(info.name,sourceId,info.manufacturer));
  need(registry.updateAsset(created.asset.id,info));
 }else{
  const comparable=registry.listProfiles().filter(q=>!q.processorInventory&&!q.netcamProfile&&networkFamily(q)===networkFamily(p));
  // Pour la création directe, le profil définit les champs communs ; le matériel est individuel.
  // Les anciennes API d’import et de modèles conservent leur réutilisation exacte.
  const definition=base??p;
  const individual=!!base&&["switch-simple","switch-l2","switch-l3","router"].includes(networkFamily(p));
  let profile=sourceId?registry.getProfile(sourceId):comparable.find(q=>{
   const d=profileDefinition(q),suffix=d.name.slice(definition.name.length);
   const ordinal=suffix.startsWith(" (")&&suffix.endsWith(")")?suffix.slice(2,-1):"";
   const disambiguated=d.name.startsWith(definition.name)&&/^[1-9][0-9]*$/.test(ordinal)&&Number(ordinal)>=2;
   if(d.name!==definition.name&&!disambiguated)return false;
   if(individual)return JSON.stringify(d.fields)===JSON.stringify(definition.fields)&&JSON.stringify(d.networkCapabilities)===JSON.stringify(definition.networkCapabilities);
   return JSON.stringify({...d,name:definition.name})===JSON.stringify(definition);
  });
  if(!profile){
   const names=new Set(registry.listProfiles().map(q=>q.name));let name=definition.name,n=2;
   while(names.has(name))name=definition.name+" ("+n++ +")";
   profile=install(registry,definition,name);
  }
  created=need(registry.createAsset(profile.id,info,individual?{portGroups:p.portGroups,poe:p.poe}:null));
 }
 const id=created.asset.id;
 for(const [key,value] of Object.entries(values))need(registry.setAssetField(id,key,value));
 for(const g of extensions)need(registry.addExtension(id,g));
 return registry.getAsset(id);
}
// Called only within the assembly transaction. Validate in isolation first so bad
// definitions never allocate identities or mutate the live registry.
export function instantiateLibraryAsset(registry,{profile,baseProfile=null,baseProfileId=null,info,values={},extensions=[],placeId=null}={}){
 try{
  const p=normalizeNetworkProfile(profile),metadata=normalizedInfo(info),base=baseProfile===null?null:normalizeNetworkProfile(baseProfile);
  if(base&&(base.name!==p.name||JSON.stringify(base.fields)!==JSON.stringify(p.fields)||JSON.stringify(base.networkCapabilities)!==JSON.stringify(p.networkCapabilities)))throw Error("La personnalisation matérielle ne change pas la définition descriptive du profil.");
  if(base&&["box","wifi"].includes(networkFamily(base))&&JSON.stringify(base)!==JSON.stringify(p))throw Error("Composition matérielle fixe.");
  if(!obj(values)||!Array.isArray(extensions))throw Error("Caractéristiques du modèle invalides.");
  if(placeId!==null&&(!str(placeId)||!registry.getPlace(placeId)))throw Error("Lieu introuvable.");
  if(baseProfileId!==null){const source=registry.getProfile(baseProfileId);if(!base||!source||JSON.stringify(canonicalModelProfile(source))!==JSON.stringify(base))throw Error("Profil source introuvable ou modifié.");}
  applyAsset(createAssetRegistry(undefined,{explicitInternet:true}),p,metadata,values,extensions,base);
  const asset=applyAsset(registry,p,metadata,values,extensions,base,baseProfileId);
  if(placeId!==null)need(registry.moveAssetToPlace(asset.id,placeId));
  return ok({code:"library_asset_created",message:"Équipement créé depuis la bibliothèque.",asset:registry.getAsset(asset.id)});
 }catch(e){return bad(e.message);}
}
const FORMAT="r2d3-network-library";
function emptyLibrary(){return {format:FORMAT,version:1,nextId:1,profiles:[],assets:[]};}
function validateLibrary(raw){
 if(!obj(raw)||raw.format!==FORMAT||raw.version!==1||!Number.isSafeInteger(raw.nextId)||raw.nextId<1||
 !Array.isArray(raw.profiles)||!Array.isArray(raw.assets))throw Error("Bibliothèque incompatible.");
 const used=new Set();
 const entry=e=>{
  if(!obj(e)||!str(e.id)||!/^model-[1-9][0-9]*$/.test(e.id)||Number(e.id.slice(6))>=raw.nextId||used.has(e.id))throw Error("Identifiant de bibliothèque invalide.");
  used.add(e.id);
  return {id:e.id,profile:normalizeNetworkProfile(e.profile)};
 };
 return {format:FORMAT,version:1,nextId:raw.nextId,
 profiles:raw.profiles.map(entry),
 assets:raw.assets.map(e=>{
  const base=entry(e),info=normalizedInfo(e.info);
  // A library model never carries the serial number or location of an installed asset.
  delete info.serialNumber;delete info.location;
  const values=copy(e.values??{}),extensions=copy(e.extensions??[]);
  need(instantiateLibraryAsset(createAssetRegistry(undefined,{explicitInternet:true}),{profile:base.profile,info,values,extensions}));
  return {...base,info,values,extensions};
 })};
}
export function createNetworkLibrary({saved,storage,key="r2d3-library-v1"}={}){
 let raw=saved;
 if(raw===undefined&&storage){const stored=storage.getItem(key);if(stored!==null)raw=JSON.parse(stored);}
 let state=raw===undefined?emptyLibrary():validateLibrary(raw);
 const listeners=new Set();
 function commit(next){
  const valid=validateLibrary(next);
  if(storage)storage.setItem(key,JSON.stringify(valid));
  state=valid;for(const listener of listeners)try{listener();}catch{}
 }
 function change(fn){const next=copy(state),result=fn(next);commit(next);return copy(result);}
 function putProfile(profile,id){
  const p=normalizeNetworkProfile(profile);
  return change(s=>{
   if(id){const e=s.profiles.find(e=>e.id===id);if(!e)throw Error("Profil inconnu.");e.profile=p;return e;}
   // Un réenregistrement identique ne crée pas un nouveau profil de bibliothèque.
   const equivalent=s.profiles.find(e=>JSON.stringify(e.profile)===JSON.stringify(p));
   if(equivalent)return equivalent;
   const e={id:"model-"+s.nextId++,profile:p};s.profiles.push(e);return e;
  });
 }
 function putAsset({profile,info,values={},extensions=[]},id){
  return change(s=>{
   const metadata=normalizedInfo(info);delete metadata.serialNumber;delete metadata.location;
   const e={id:id??"model-"+s.nextId++,profile:normalizeNetworkProfile(profile),info:metadata,values:copy(values),extensions:copy(extensions)};
   if(id){const i=s.assets.findIndex(x=>x.id===id);if(i<0)throw Error("Modèle d’actif inconnu.");s.assets[i]=e;}else s.assets.push(e);
   return e;
  });
 }
 function remove(kind,id){return change(s=>{if(!["profiles","assets"].includes(kind)||!s[kind].some(e=>e.id===id))throw Error("Modèle inconnu.");s[kind]=s[kind].filter(e=>e.id!==id);return true;});}
 return {listProfiles:()=>copy([...defaultNetworkProfiles().map(p=>({id:"builtin:"+networkFamily(p),profile:p,builtin:true})),...state.profiles]),
 listAssets:()=>copy(state.assets),putProfile,putAsset,remove,
 exportState:()=>copy(state),restore:raw=>commit(raw),
 subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);}};
}
// Capture physical definitions only. Live network configuration, MACs, cables,
// serial number, location and accounts remain in the source park.
export function captureNetworkProfile(profile){
 if(!networkFamily(profile)||profile.processorInventory||profile.netcamProfile)throw Error("Profil hors lot réseau.");
 if(networkFamily(profile)==="box")return boxDefinition();
 return normalizeNetworkProfile(profileDefinition(profile));
}
function capturedGroups(ports,known=[]){
 const groups=new Map();
 for(const p of ports){if(!groups.has(p.groupId))groups.set(p.groupId,[]);groups.get(p.groupId).push(p);}
 const matches=(g,ps)=>g&&g.count===ps.length&&ps.every((p,i)=>p.type===g.type&&p.name===g.prefix+String(g.start+i).padStart(g.digits,"0"));
 return [...groups].map(([id,ps])=>{
  const g=known.find(q=>q.id===id);
  if(g&&matches(g,ps))return {type:g.type,prefix:g.prefix,start:g.start,count:g.count,digits:g.digits};
  const first=ps[0].name;
  // Recover a lossless numbering group from actual ports, not a possibly
  // modified source profile. Native validation still owns the new definition.
  for(let cut=1;cut<first.length;cut++){
   const prefix=first.slice(0,cut),suffix=first.slice(cut);
   if(!/^[A-Za-z][A-Za-z0-9_-]{0,19}$/.test(prefix)||!/^[0-9]+$/.test(suffix))continue;
   const start=Number(suffix);
   if(start>9999)continue;
   for(let digits=1;digits<=5;digits++){
    const candidate={type:ps[0].type,prefix,start,count:ps.length,digits};
    if(matches(candidate,ps))return candidate;
   }
  }
  throw Error("Numérotation de ports non reproductible : "+first);
 });
}
export function captureNetworkAsset(asset,profile){
 if(!networkFamily(asset)||!profile)throw Error("Actif hors lot réseau.");
 const info={name:asset.name,manufacturer:asset.manufacturer??"",model:asset.model??"",status:asset.status,reservable:!!asset.reservable};
 if(networkFamily(asset)==="box"){
  if(profile.fields?.length)throw Error("La composition Box est fixe ; les champs spécifiques du parc ne sont pas transférables.");
  return {profile:boxDefinition(),info,values:{},extensions:[]};
 }
 const p=profileDefinition({...profile,networkCapabilities:asset.networkCapabilities,poe:asset.poe});
 p.portGroups=capturedGroups(asset.ports.filter(q=>q.origin==="integrated"),profile.portGroups);
 const values=Object.fromEntries(p.fields.map(f=>[f.key,asset.values?.[f.key]??null]));
 const extensions=capturedGroups(asset.ports.filter(q=>q.origin==="extension"));
 return {profile:normalizeNetworkProfile(p),info,values,extensions};
}
export function libraryChoices(library){
 return [...library.listProfiles().map(e=>({id:"library:profile:"+e.id,name:e.profile.name,label:e.profile.name+" · Bibliothèque",networkCapabilities:e.profile.networkCapabilities,fields:e.profile.fields,entry:e})),
 ...library.listAssets().map(e=>({id:"library:asset:"+e.id,name:e.info.name+" · "+e.profile.name,label:e.info.name+" · "+e.profile.name+" · Bibliothèque",networkCapabilities:e.profile.networkCapabilities,fields:e.profile.fields,entry:e}))];
}
// Façade de choix imprimante : les trois compositions historiques gardent
// leurs identifiants, champs et moteurs. Aucun renommage des sauvegardes.
export const printerFamilyId="family:printer";
export const historicalPrinterVariants=Object.freeze({
 "mono:false":"Imprimante laser monochrome",
 "color:false":"Imprimante laser couleur",
 "color:true":"Photocopieur multifonction laser couleur"
});
export function isHistoricalPrinterProfile(profile){return Object.values(historicalPrinterVariants).includes(profile?.name);}
export function printerVariantProfile(profiles,color,scanner){return profiles.find(p=>p.name===historicalPrinterVariants[color+":"+String(scanner)])??null;}
export function createLibraryParc({parc,assembly,library,commandId=()=>crypto.randomUUID(),enforceModelPolicy=false,singleLibrary=false}){
 const send=(type,targetId,params)=>{
  if(parc.can(type,targetId))return assembly.dispatch({commandVersion:1,id:commandId(),type,targetId,params,expectedRevision:assembly.getSnapshot().revision});
  const refuse=()=>({status:"rejected",code:"forbidden",message:"Action non autorisée."});
  return assembly.traceOperation?assembly.traceOperation({source:"assembly",action:type,targetId,request:{params}},refuse):refuse();
 };
 const choices=()=>libraryChoices(library).filter(p=>!singleLibrary||p.id.startsWith("library:profile:"));
 const availableProfiles=()=>[...parc.profiles(),...(parc.can("asset.library.create","registry")?choices():[])];
 const sameIdentity=(a,b)=>networkFamily(a)&&networkFamily(a)===networkFamily(b)&&profileDisplayName(a)===profileDisplayName(b);
 const visibleProfiles=()=>{
  const all=availableProfiles().filter(p=>!legacyServer(p.entry?.profile??p));if(!singleLibrary)return all;
  const local=all.filter(p=>!p.entry);
  const candidates=all.filter(p=>!p.entry||!local.some(q=>sameIdentity(q,p.entry.profile)));
  const box=candidates.find(p=>networkFamily(p.entry?.profile??p)==="box");
  return candidates.filter(p=>networkFamily(p.entry?.profile??p)!=="box"||p===box).map(p=>p.entry?{...p,name:profileDisplayName(p.entry.profile),label:profileDisplayName(p.entry.profile)+" · Bibliothèque"}:{...p,name:profileDisplayName(p),label:profileDisplayName(p)});
 };
 function creationDefinition(profileId){
  if(!parc.can("asset.library.create","registry")||!parc.can("asset.create","registry"))return null;
  const entry=availableProfiles().find(p=>p.id===profileId);
  const p=singleLibrary&&entry?.entry?parc.profiles().find(q=>sameIdentity(q,entry.entry.profile))??entry.entry.profile:entry?.entry?.profile??entry;
  if(!networkFamily(p)||p.processorInventory||p.netcamProfile)return null;
  return canonicalModelProfile(p);
 }
 function createFromProfile(profileId,{hardware=null,info,values={},placeId=null}={}){
  if(!parc.can("asset.create","registry")||!parc.can("asset.library.create","registry"))return {status:"rejected",code:"forbidden",message:"Action non autorisée."};
  try{
   const base=creationDefinition(profileId);
   if(!base)throw Error("Profil réseau introuvable.");
   if(placeId!==null&&!parc.places().some(p=>p.id===placeId))throw Error("Lieu introuvable.");
   const family=networkFamily(base);
   if(hardware&&["box","wifi"].includes(family))throw Error("Composition matérielle fixe.");
   const profile=hardware?editModelHardware(base,hardware):base;
   const selected=availableProfiles().find(p=>p.id===profileId),local=selected?.entry?singleLibrary?parc.profiles().find(q=>sameIdentity(q,selected.entry.profile)):null:selected;
   return send("asset.library.create","registry",{profile,baseProfile:base,baseProfileId:local&&(networkFamily(local)==="box"||!modelNeedsConformity(local))?local.id:null,info,values,placeId});
  }catch(e){return {status:"rejected",code:"invalid_library",message:e.message};}
 }
 return {...parc,
 creationProfiles:visibleProfiles,creationDefinition,createFromProfile,
 unifiedPrinterChoice:singleLibrary,
 createPrinterVariant({name,color,scanner}){
  if(!["mono","color"].includes(color)||typeof scanner!=="boolean")return {status:"rejected",code:"invalid_variant",message:"Caractéristiques imprimante invalides."};
  const p=printerVariantProfile(parc.profiles(),color,scanner);
  if(!p)return {status:"rejected",code:"printer_variant_unavailable",message:color==="mono"&&scanner?"Multifonction monochrome : raccordement natif à valider avant disponibilité. Aucun équipement créé.":"Composition historique indisponible dans ce parc."};
  return parc.create(p.id,name);
 },
 create(profileId,name){
  if(!profileId.startsWith("library:"))return parc.create(profileId,name);
  const e=choices().find(x=>x.id===profileId)?.entry;
  if(!e)return {status:"rejected",code:"not_found",message:"Modèle introuvable."};
  if(enforceModelPolicy&&(modelNeedsConformity(e.profile)||networkFamily(e.profile)==="wifi"&&e.extensions?.length))return {status:"rejected",code:"legacy_model",message:"Ancien modèle : enregistrez un modèle conforme dans la bibliothèque avant de l’utiliser."};
  return send("asset.library.create","registry",{profile:e.profile,info:{...e.info,name},values:e.values??{},extensions:e.extensions??[]});
 },
 addExtension:(id,group)=>send("asset.extension.add",id,{group}),
 removeExtension:(id,extensionId)=>send("asset.extension.remove",id,{extensionId}),
 ...(singleLibrary?{}:{saveAssetModel(id){
  if(!parc.can("asset.library.create","registry"))return {status:"rejected",code:"forbidden",message:"Action non autorisée."};
  try{const d=parc.detail(id);if(!d)throw Error("Actif introuvable.");const entry=library.putAsset(captureNetworkAsset(d.asset,d.profile));return {status:"applied",result:{entry,message:"Modèle matériel enregistré dans la bibliothèque d’actifs."}};}
  catch(e){return {status:"rejected",code:"invalid_library",message:e.message};}
 }})
 };
}
