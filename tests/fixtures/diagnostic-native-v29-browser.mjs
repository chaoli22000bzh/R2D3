/* Uniquement recette : aucun faux résultat technique ni TP de production. */
import {createDiagnosticFixture} from "./diagnostic-native-v29.mjs";
import {mountDiagnosticWorkspace} from "../../src/diagnostic-ui-v29.js";
const root=document.getElementById("workspace"),status=document.getElementById("status");
document.documentElement.dataset.ctpTheme=new URLSearchParams(location.search).get("theme")==="dark"?"dark":"pure";
const response=await fetch(new URL("../../vendor/identity-access-v1/cybernet.json",import.meta.url));
if(!response.ok)throw Error("Fixture Identity indisponible");
const template=await response.json();let fixture,view;
function mount(saved){
 const next=createDiagnosticFixture({template,...saved});
 view?.destroy();fixture?.destroy();fixture=next;
 view=mountDiagnosticWorkspace({root,session:fixture.session,controller:fixture.controller,commandId:fixture.commandId,getContext:fixture.getContext,onError:e=>{status.textContent=e.message;throw e;}});
 status.textContent="Prêt";
}
mount();
window.diagnosticRecette=Object.freeze({
 observe:()=>fixture.session.observe(),remote:()=>fixture.controller.observe(),
 capture:()=>JSON.parse(JSON.stringify({savedAssembly:fixture.assembly.exportState(),savedDiagnostic:fixture.host.exportState()})),
 restore:saved=>mount(saved)
});
