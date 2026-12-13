/* H04: restauration native des parcs V27 et TP R2-10, sans réécriture de leur état. */
import {createAssembly} from "../src/assembly-v1.js";
export const bkStorage={spaces:[{id:"usb-bk",name:"Clé USB de recette BK",type:"usb",files:[]}]};
const compatibleIds=new Set(["v27-network-library","tp-r2-10-burger-king"]);
export function restoreLibraryPark(baseScenario,savedState){
 if(savedState===undefined)return createAssembly({scenario:baseScenario});
 if(!savedState||savedState.format!=="r2d3-assembly-state"||
    !compatibleIds.has(savedState.scenarioId)||savedState.scenarioVersion!==baseScenario.scenarioVersion)
  throw Error("Format ou scénario de sauvegarde non compatible avec ce banc.");
 // Le moteur réseau vérifie aussi scenarioId/version. Les conserver tels quels,
 // y compris dans le réseau sauvegardé, plutôt que modifier les identifiants.
 const scenario={...baseScenario,scenarioId:savedState.scenarioId,scenarioVersion:savedState.scenarioVersion};
 // Anciennes sauvegardes inchangées ; les nouvelles utilisent uniquement les
 // inventaires de supports connus du banc. Le moteur valide fichiers et montages.
 if(savedState.modules?.storage){
  const spaces=savedState.modules.storage.spaces;
  scenario.storage=Array.isArray(spaces)&&spaces.length===1&&spaces[0].id==="usb-bk"?bkStorage:{spaces:[]};
 }else delete scenario.storage;
 return createAssembly({scenario,savedState});
}
