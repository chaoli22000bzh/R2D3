/* Bloc optionnel de l'enveloppe fonctionnelle. Le contrôleur du TP possède
 * le contexte, les définitions de confiance, les droits et la résolution D3.
 * Aucune copie de parc ou deuxième stockage persistant. */
import {createDiagnosticSession} from "./diagnostic-session-v29.js";
const copy=v=>JSON.parse(JSON.stringify(v));
const str=v=>typeof v==="string"&&v.trim().length>0;
const identity=v=>[v.scenarioId,v.scenarioVersion,v.ticketId??null];
const id=v=>JSON.stringify(identity(v));
const valid=v=>v&&str(v.scenarioId)&&str(v.scenarioVersion)&&(v.ticketId==null||str(v.ticketId));
export function createDiagnosticHost({assembly,scope,resolveDefinition,getContext,clock,canInteract,engines=globalThis,saved,onError,trace}){
 if(!str(scope?.studentId)||!str(scope?.tpId)||typeof resolveDefinition!=="function")throw Error("Hôte diagnostic invalide.");
 const sessions=new Map(),fixedScope={studentId:scope.studentId,tpId:scope.tpId};
 let disposed=false;
 const definitionFor=key=>{
  if(!valid(key))throw Error("Référence de séance invalide.");
  const d=resolveDefinition(copy({scenarioId:key.scenarioId,scenarioVersion:key.scenarioVersion,ticketId:key.ticketId??null}));
  if(!d||d.id!==key.scenarioId||d.version!==key.scenarioVersion||(d.ticketId??null)!==(key.ticketId??null))throw Error("Définition de diagnostic introuvable.");
  return d;
 };
 function build(key,state){
  const definition=definitionFor(key);
  return createDiagnosticSession({assembly,scope:fixedScope,definition,getContext,clock,canInteract,engines,saved:state,onError,trace});
 }
 if(saved!==undefined){
  if(!saved||saved.format!=="r2d3-diagnostic-state"||saved.schemaVersion!==1||saved.scope?.studentId!==fixedScope.studentId||saved.scope?.tpId!==fixedScope.tpId||!Array.isArray(saved.sessions))throw Error("Bloc diagnostic incompatible.");
  try{for(const state of saved.sessions){
   if(!valid(state)||sessions.has(id(state)))throw Error("Séance diagnostic dupliquée ou invalide.");
   sessions.set(id(state),build(state,state));
  }}catch(e){for(const s of sessions.values())s.destroy();throw e;}
 }
 function open(key){
  if(disposed||!valid(key)||canInteract?.({action:"diagnostic.open",scope:copy(fixedScope),scenarioId:key.scenarioId,scenarioVersion:key.scenarioVersion,ticketId:key.ticketId??null,context:getContext()})!==true)throw Error("Ouverture du diagnostic non autorisée.");
  const normalized={scenarioId:key.scenarioId,scenarioVersion:key.scenarioVersion,ticketId:key.ticketId??null};
  const k=id(normalized);if(!sessions.has(k))sessions.set(k,build(normalized));const s=sessions.get(k);s.refreshActor();return s;
 }
 return Object.freeze({open,observe(key){return !disposed&&valid(key)?sessions.get(id(key))?.observe()??null:null;},refreshContext(){for(const s of sessions.values())s.refreshActor();},
  exportState(){if(disposed)throw Error("Hôte diagnostic détruit.");return {format:"r2d3-diagnostic-state",schemaVersion:1,scope:copy(fixedScope),sessions:[...sessions.values()].map(s=>s.exportState())};},
  destroy(){if(disposed)return;disposed=true;for(const s of sessions.values())s.destroy();sessions.clear();}
 });
}
