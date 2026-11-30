import test from "node:test";
import assert from "node:assert/strict";
import {createScanProgress,scanProgressMarkup,updateScanProgress} from "../src/scan-progress-ui-v1.js";
function fixture(){
 let time=0,next=0;const pending=new Map(),states=[];
 const controller=createScanProgress({now:()=>time,schedule:(fn,ms)=>{const id=++next;pending.set(id,fn);return id;},cancel:id=>pending.delete(id),onChange:s=>states.push(s)});
 function at(ms){time=ms;const callbacks=[...pending.values()];pending.clear();for(const fn of callbacks)fn();}
 return {controller,states,at,pending};
}
test("Progression : 0 à 100 en trois secondes, une seule validation à la fin",()=>{
 const {controller,at,states}=fixture();let calls=0;
 assert.equal(controller.start(()=>{calls++;return {success:true};}),true);
 assert.equal(controller.start(()=>{calls+=100;}),false);
 assert.deepEqual(controller.getState(),{phase:"running",percent:0});
 at(1500);assert.equal(controller.getState().percent,50);assert.equal(calls,0);
 at(2999);assert.equal(controller.getState().percent,99);assert.equal(calls,0);
 at(3000);assert.deepEqual(controller.getState(),{phase:"success",percent:100});
 at(4000);assert.equal(calls,1);assert.equal(states.at(-1).phase,"success");
});
test("Progression : échec à la fin puis nouvelle numérisation",()=>{
 const {controller,at}=fixture();
 controller.start(()=>({success:false}));at(3000);
 assert.deepEqual(controller.getState(),{phase:"error",percent:100});
 controller.start(()=>({success:true}));assert.deepEqual(controller.getState(),{phase:"running",percent:0});
 at(6000);assert.deepEqual(controller.getState(),{phase:"success",percent:100});
});
test("Progression : destruction annule toute écriture différée",()=>{
 const {controller,at,pending}=fixture();let calls=0;
 controller.start(()=>{calls++;return {success:true};});
 controller.dispose();assert.equal(pending.size,0);at(4000);assert.equal(calls,0);
 assert.deepEqual(controller.getState(),{phase:"idle",percent:0});
});
test("Progression : exception de la commande traitée comme échec",()=>{
 const {controller,at}=fixture();controller.start(()=>{throw Error("test");});at(3000);
 assert.deepEqual(controller.getState(),{phase:"error",percent:100});
});
test("Progression : rendu SVG et barre réelle, balayage et état de fin",()=>{
 const nodes=new Map();
 function node(){return {textContent:"",value:0,attributes:{},setAttribute(k,v){this.attributes[k]=v;}};}
 for(const key of ["label","percent","bar","light"])nodes.set("[data-scan-"+key+"]",node());
 const element={hidden:true,dataset:{},querySelector:k=>nodes.get(k)};
 const root={querySelector:()=>element};
 assert.match(scanProgressMarkup(),/<svg /);assert.match(scanProgressMarkup(),/<progress /);
 updateScanProgress(root,{phase:"running",percent:0});
 assert.equal(nodes.get("[data-scan-light]").attributes.x,"317");
 updateScanProgress(root,{phase:"running",percent:50});
 assert.equal(element.hidden,false);assert.equal(nodes.get("[data-scan-bar]").value,50);
 assert.equal(nodes.get("[data-scan-light]").attributes.x,"107");
 assert.equal(nodes.get("[data-scan-light]").attributes.opacity,"1");
 updateScanProgress(root,{phase:"running",percent:66});
 assert.ok(Number(nodes.get("[data-scan-light]").attributes.x)<40);
 updateScanProgress(root,{phase:"running",percent:67});
 assert.ok(Number(nodes.get("[data-scan-light]").attributes.x)<40);
 updateScanProgress(root,{phase:"running",percent:80});
 assert.ok(Math.abs(Number(nodes.get("[data-scan-light]").attributes.x)-149)<0.001);
 assert.equal(nodes.get("[data-scan-light]").attributes.opacity,"1");
 updateScanProgress(root,{phase:"success",percent:100});
 assert.equal(nodes.get("[data-scan-percent]").textContent,"100 %");
 assert.equal(nodes.get("[data-scan-light]").attributes.x,"317");
 assert.equal(nodes.get("[data-scan-light]").attributes.opacity,"0");
 assert.equal(element.dataset.phase,"success");
});

test("Vitre A3 : feuille A4 paysage alignée sur le coin supérieur droit",()=>{
 const svg=scanProgressMarkup();
 assert.match(svg,/x="37" y="21" width="284" height="198"/);
 assert.match(svg,/translate\(123 21\)/);
 assert.match(svg,/width="198" height="140" fill="#ffffff"/);
 assert.match(svg,/translate\(198 0\) rotate\(90\)" data-scan-content/);
 assert.match(svg,/data-scan-light x="317" y="21" width="4" height="198"/);
});
