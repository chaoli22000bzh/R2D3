import {createUsers} from "./users-core-v1.js";
import {createUsersAdapters} from "./users-adapters-v1.js";
import {createD3} from "./d3-core-v1.js";
import {createFunctionalAdapters} from "./functional-adapters-v26.js";
import {createParc} from "./parc-core-v1.js";
import {createAssembly} from "./assembly-v1.js";
const copy=structuredClone;
export function createFunctionalHost({scenario,scope,usersInitial,d3Options,can=()=>false,commandId,openAgdlp}){
 if(typeof scope?.studentId!=="string"||!scope.studentId||typeof scope?.tpId!=="string"||!scope.tpId)throw Error("Contexte élève/TP obligatoire");
 const identity=copy(scope),definition=copy(scenario),initialUsers=copy(usersInitial);
 function candidate(raw){
  const legacy=raw?.format==="r2d3-assembly-state";
  if(raw&&!legacy&&(raw.format!=="r2d3-functional-state"||raw.version!==1||raw.scope?.studentId!==identity.studentId||raw.scope?.tpId!==identity.tpId||!raw.assembly||!raw.users||!raw.d3))throw Error("Sauvegarde incompatible");
  const assembly=createAssembly({scenario:copy(definition),savedState:legacy?raw:raw?.assembly});
  const users=createUsers({initialState:initialUsers,savedState:legacy?undefined:raw?.users,adapters:createUsersAdapters({assembly,openAgdlp})});
  const d3=createD3({...d3Options,scope:identity});
  if(raw&&!legacy)d3.restore(raw.d3);
  const adapters=createFunctionalAdapters({assembly,users,openAgdlp});
  const parc=createParc({assembly,users:adapters.parc,can,commandId});
  return {assembly,users,d3,adapters,parc};
 }
 let current=candidate();
 return {get current(){return current},exportState(){return {format:"r2d3-functional-state",version:1,scope:copy(identity),assembly:current.assembly.exportState(),users:current.users.exportState(),d3:current.d3.export()}},restore(raw){const next=candidate(raw);current=next;return next},reset(){current=candidate();return current}};
}
