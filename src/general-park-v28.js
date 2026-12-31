import {originalsConfig,checkOriginalsHistory} from "./scan-originals.js";
import {canonConfig} from "./canon-scan.js";
import {centerConfig} from "./controlcenter4-v1.js";
import {emptyGeneralScenario} from "./general-profiles-v27.js";
import {createAssembly} from "./assembly-v1.js";
import {withServiceDefinitions} from "./service-authoring-v27.js";
import {normalizeDiagnosticDefinitions} from "./diagnostic-definitions-v29.js";
import {bkStorage} from "../recette-bibliotheque-profils-v27/park-restore.js";

export const resolveSmbCredential=({login,password,account})=>{
 const slash=String.fromCharCode(92);
 if(login==="CYBERNET"+slash+"julie"&&password==="demo-julie")return {accountId:"account-2",credentialRevision:0};
 if(login==="SRV-FICHIERS"+slash+"Administrateur"&&password==="demo-local")return {accountId:"account-5",credentialRevision:0};
 // Le code fictif correspond à la révision du secret native Identity Access.
 if(account&&password===String(account.credentialRevision))return {accountId:account.id,credentialRevision:account.credentialRevision};
 return null;
};

export function preparePark({mode,raw,identityModule,storageV29=false},reference){
 const saved=raw?.format==="r2d3-functional-state"?raw.assembly:raw;
 if(mode==="import"&&saved?.format!=="r2d3-assembly-state")throw Error("Format de sauvegarde inconnu.");
 const id=saved?.scenarioId;
 let scenario,initialize,sessions=[];
 if(!reference&&mode==="import"&&raw?.autonomous!==undefined)reference={scenario:autonomousDefinition(raw)};
 if(reference){
  ({scenario,initialize,sessions=[]}=reference);
 }else if(mode==="empty"||id==="v27-convergence-generale-vide"){
  scenario=emptyGeneralScenario();
 }else if(["v27-network-library","tp-r2-10-burger-king"].includes(id)){
  scenario={...emptyGeneralScenario(),scenarioId:id};
  if(saved.modules?.storage){const spaces=saved.modules.storage.spaces;scenario.storage=Array.isArray(spaces)&&(spaces.length===1&&spaces[0].id==="usb-bk"||storageV29&&Object.hasOwn(saved.modules.storage,"usbReserveId")&&spaces.some(s=>s.id==="usb-bk"))?bkStorage:{spaces:[]};}
  else delete scenario.storage;
 }else throw Error("Scénario inconnu : "+(id??mode));
 if(raw?.format==="r2d3-functional-state"&&raw.version===2){scenario=withServiceDefinitions(scenario,raw.serviceDefinitions);scenario.registry=structuredClone(saved.modules.registry);}
 if(storageV29&&!scenario.storage)scenario={...scenario,storage:{spaces:[]}};
 const native=createAssembly({scenario,savedState:saved,identityModule,resolveSmbCredential,storageV29});
 checkOriginalsHistory(scenario.scanOriginals,saved?.modules?.scanOriginals,raw?.pedagogicalTrace,raw?.assembly?.modules?.canonScan);
 if(!saved)initialize?.(native);
 return {scenario,native,initialAssembly:native.exportState(),sessions};
}

// Extension de l'enveloppe v2, réservée à l'ouverture d'un fichier autonome.
// Le registre et les services restent dans leurs emplacements natifs.
export function exportAutonomousPark(bank,scenario){
 return withAutonomousParkDefinition(bank.exportState(),scenario);
}

// Assemblage pur de la définition autonome à partir d’un état déjà autorisé.
// Ne donne aucun droit de lire ou d’exporter le moteur.
export function withAutonomousParkDefinition(state,scenario){
 const {format,schemaVersion,scenarioId,scenarioVersion,storage,internetServices,diagnosticDefinitions}=scenario;
 const definition={format,schemaVersion,scenarioId,scenarioVersion};
 const currentStorage=state.assembly.modules.storage;
 // La définition exportée est une projection d'identités ; fichiers et montages
 // appartiennent exclusivement à modules.storage. Le scénario initial reste intact.
 if(currentStorage?.usbReserveId)definition.storage={spaces:currentStorage.spaces.map(({id,name,type})=>({id,name,type,files:[]}))};
 else if(storage)definition.storage=structuredClone(storage);
 if(scenario.scanOriginals!==undefined)definition.scanOriginals=originalsConfig(scenario.scanOriginals,state.assembly.modules.registry.assets);
 if(scenario.canonScan!==undefined)definition.canonScan=canonConfig(scenario.canonScan);
 if(scenario.controlCenter4!==undefined)definition.controlCenter4=structuredClone(centerConfig(scenario.controlCenter4));
 if(internetServices!==undefined)definition.internetServices=structuredClone(internetServices);
 if(diagnosticDefinitions!==undefined)definition.diagnosticDefinitions=normalizeDiagnosticDefinitions(diagnosticDefinitions);
 return {...state,autonomous:{version:1,definition}};
}

export function autonomousDefinition(raw){
 const functional=raw?.format==="r2d3-functional-state";
 const saved=functional?raw.assembly:raw;
 if(saved?.format!=="r2d3-assembly-state"||!saved.modules?.registry)throw Error("Fichier de parc R2D3 invalide.");
 if(functional&&(![1,2].includes(raw.version)||!raw.scope))throw Error("Sauvegarde fonctionnelle incomplète.");
 if(Object.hasOwn(raw,"autonomous")){
  const def=raw.autonomous?.definition;
  if(!functional||raw.version!==2||!raw.users||!raw.d3||raw.autonomous?.version!==1||!def||
     Object.keys(def).some(k=>!["format","schemaVersion","scenarioId","scenarioVersion","storage","internetServices","diagnosticDefinitions","controlCenter4","canonScan","scanOriginals"].includes(k))||
     !!def.storage!==!!saved.modules.storage)throw Error("Définition de parc autonome incompatible.");
  if(saved.modules.storage?.usbReserveId){
   const current=saved.modules.storage.spaces,declared=def.storage?.spaces;
   if(!Array.isArray(current)||!Array.isArray(declared)||current.length!==declared.length||
      declared.some(s=>!s||!Array.isArray(s.files)||s.files.length!==0||!current.some(c=>c.id===s.id&&c.name===s.name&&c.type===s.type))||
      new Set(declared.map(s=>s.id)).size!==declared.length||def.storage.mounts!==undefined)throw Error("Définition USB V29 incohérente.");
  }
  return {...def,...(Object.hasOwn(def,"scanOriginals")?{scanOriginals:originalsConfig(def.scanOriginals,saved.modules.registry.assets)}:{}),
   ...(Object.hasOwn(def,"canonScan")?{canonScan:canonConfig(def.canonScan)}:{}),...(Object.hasOwn(def,"controlCenter4")?{controlCenter4:structuredClone(centerConfig(def.controlCenter4))}:{}),
   ...(Object.hasOwn(def,"diagnosticDefinitions")?{diagnosticDefinitions:normalizeDiagnosticDefinitions(def.diagnosticDefinitions)}:{}),registry:saved.modules.registry};
 }
 // Anciens fichiers sans définition. Les services applicatifs nécessitent
 // leurs définitions v2 ou la fabrique historique du scénario.
 if(raw.version!==2&&["identity","mail","cloud"].some(k=>saved.modules[k]))return null;
 const {scenarioId,scenarioVersion,modules}=saved;
 const definition={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId,scenarioVersion,registry:modules.registry};
 if(modules.storage)definition.storage={spaces:modules.storage.spaces.map(({id,name,type})=>({id,name,type,files:[]}))};
 return definition;
}
