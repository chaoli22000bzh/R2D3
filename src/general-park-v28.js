import {emptyGeneralScenario} from "./general-profiles-v27.js";
import {createAssembly} from "./assembly-v1.js";
import {withServiceDefinitions} from "./service-authoring-v27.js";
import {bkStorage} from "../recette-bibliotheque-profils-v27/park-restore.js";

export const resolveSmbCredential=({login,password,account})=>{
 const slash=String.fromCharCode(92);
 if(login==="CYBERNET"+slash+"julie"&&password==="demo-julie")return {accountId:"account-2",credentialRevision:0};
 if(login==="SRV-FICHIERS"+slash+"Administrateur"&&password==="demo-local")return {accountId:"account-5",credentialRevision:0};
 // Le code fictif correspond à la révision du secret native Identity Access.
 if(account&&password===String(account.credentialRevision))return {accountId:account.id,credentialRevision:account.credentialRevision};
 return null;
};

export function preparePark({mode,raw,identityModule},reference){
 const saved=raw?.format==="r2d3-functional-state"?raw.assembly:raw;
 if(mode==="import"&&saved?.format!=="r2d3-assembly-state")throw Error("Format de sauvegarde inconnu.");
 const id=saved?.scenarioId;
 let scenario,initialize,sessions=[];
 if(reference){
  ({scenario,initialize,sessions=[]}=reference);
 }else if(mode==="empty"||id==="v27-convergence-generale-vide"){
  scenario=emptyGeneralScenario();
 }else if(["v27-network-library","tp-r2-10-burger-king"].includes(id)){
  scenario={...emptyGeneralScenario(),scenarioId:id};
  if(saved.modules?.storage){const spaces=saved.modules.storage.spaces;scenario.storage=Array.isArray(spaces)&&spaces.length===1&&spaces[0].id==="usb-bk"?bkStorage:{spaces:[]};}
  else delete scenario.storage;
 }else throw Error("Scénario inconnu : "+(id??mode));
 if(raw?.format==="r2d3-functional-state"&&raw.version===2){scenario=withServiceDefinitions(scenario,raw.serviceDefinitions);scenario.registry=structuredClone(saved.modules.registry);}
 const native=createAssembly({scenario,savedState:saved,identityModule,resolveSmbCredential});
 if(!saved)initialize?.(native);
 return {scenario,native,initialAssembly:native.exportState(),sessions};
}
