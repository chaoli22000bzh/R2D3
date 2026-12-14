/* Génération de témoins natifs par le code historique figé.
 * Exécuté uniquement dans le checkout historique, jamais dans le candidat. */
import assert from "node:assert/strict";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {createAssembly} from "../src/assembly-v1.js";
import * as identityModule from "../vendor/identity-access-v1/identity-access-core.js";
import {prepareGeneralPark,resolveSmbCredential} from "../recette-convergence-generale-v27/scenario.js";
import {makeConvergenceScenario,makeParcAssembly} from "../recette-convergence-fonctionnelle-v26/scenario.js";
import {createRemoteBank} from "../recette-acces-distant-v27/scenario.js";
const out=resolve(process.argv[2]);await mkdir(out,{recursive:true});
const template=JSON.parse(await readFile(new URL("../vendor/identity-access-v1/cybernet.json",import.meta.url),"utf8"));
let seq=0;const commandId=()=>"legacy-v28-recipe-"+(++seq);
const general=prepareGeneralPark({mode:"reference",identityTemplate:template,identityModule,commandId}).initialAssembly;
const v26=makeConvergenceScenario(template),convergence=createAssembly({scenario:v26,identityModule,resolveSmbCredential}).exportState();
const parc=makeParcAssembly().exportState();
const remote=createRemoteBank(template);
try{
 for(const [name,state] of [["general-v27",general],["convergence-v26",convergence],["parc-v26",parc],["remote-v27",remote.assembly.exportState()]]){
  assert.equal(state.format,"r2d3-assembly-state");assert.ok(state.modules.registry.assets.length);
  await writeFile(resolve(out,name+".json"),JSON.stringify(state,null,2));console.log(name,state.scenarioId,state.modules.registry.assets.length);
 }
}finally{remote.destroy();}
