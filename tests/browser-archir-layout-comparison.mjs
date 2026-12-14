import {mkdir, writeFile} from "node:fs/promises";
import {join} from "node:path";
import assert from "node:assert/strict";
import {readGeometry,verifyGeometry} from "./archir-geometry-verifier.mjs";
import {chromium} from "playwright";
import {countAvoidableBends} from "../src/archir-layout-v1.js";
import {professionalParks} from "../assembly-park-demo/archir-professional-fixture.js";

const base=process.env.ARCHIR_BASE_URL??"http://127.0.0.1:8766/";
const output=process.env.ARCHIR_SCREENSHOTS;
const autoOnly=process.env.ARCHIR_AUTO_ONLY==="1";
const mode=process.env.ARCHIR_BENCHMARK??"candidate";
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE});
const scenarios=[["parc-c","?internet=1&parc=C&enrichi=1"],...Object.keys(professionalParks).map(key=>[key,"?archir="+key])];
const records=[];
try{
 if(output)await mkdir(output,{recursive:true});
 for(const [key,query] of scenarios){
  if(process.env.ARCHIR_SCENARIO&&!process.env.ARCHIR_SCENARIO.split(",").includes(key))continue;
  const page=await browser.newPage({viewport:{width:1366,height:900}});
  await page.route(/\/assembly-park-demo\/main\.js\?/,async route=>{
   const response=await route.fetch();
   const body=(await response.text())+`
    import {projectActivePark,projectSemanticZoom} from "../src/archir-core-v1.js";
    import * as layout from "../src/archir-layout-v1.js";
    window.archirView=level=>projectSemanticZoom(projectActivePark(assembly),level);
    const ruler=document.createElement("canvas").getContext("2d");
    ruler.font="600 16px Arial";
    window.archirBench=(level,mode,autoOnly)=>{
     const view=projectSemanticZoom(projectActivePark(assembly),level);
     const strategies=mode==="reference"?["reference"]:autoOnly?["auto"]:["hierarchical","cloud-top","cloud-center","radial","auto"];
     return strategies.map(strategy=>{
      const start=performance.now(),g=layout.layoutPhysicalPark(view,{strategy,measure:name=>ruler.measureText(name).width}),ms=performance.now()-start;
      let bends=0,direct=0,length=0,chord=0,crossings=0;
      const orientation={vertical:0,horizontal:0,diagonal:0},lengths=[];
      const neighbors=[];
      for(const {ends:[a,b]} of view.edges){
       const left=g.cards.get(a.node),right=g.cards.get(b.node);
       neighbors.push(Math.hypot(
        Math.max(0,left.x-right.x-right.width,right.x-left.x-left.width),
        Math.max(0,left.y-right.y-right.height,right.y-left.y-left.height)));
      }
      const spread=values=>{
       values.sort((a,b)=>a-b);
       return values.length?[values[0],values[Math.floor(values.length/2)],values.at(-1)].map(n=>Math.round(n)):null;
      };
      for(const link of g.links){
       const points=link.points, distances=points.slice(1).map((b,i)=>Math.hypot(b[0]-points[i][0],b[1]-points[i][1]));
       const first=points[0],last=points.at(-1);
       const span=distances.reduce((a,b)=>a+b,0);
       lengths.push(span);length+=span;chord+=Math.hypot(last[0]-first[0],last[1]-first[1]);
       if(points.length===2){
        const direction=Math.abs(last[0]-first[0])<1e-5?"vertical":Math.abs(last[1]-first[1])<1e-5?"horizontal":"diagonal";
        orientation[direction]++;
       }
       bends+=points.length-2;direct+=Number(points.length===2);
       crossings+=link.segments.reduce((count,segment)=>count+(segment.bridges??segment.gaps??[]).length,0);
      }
      return {strategy,selected:g.strategy??strategy,nodes:view.nodes.length,edges:view.edges.length,shown:g.links.length,
       width:g.width,height:g.height,area:g.width*g.height,bends,direct,crossings,orientation,
       linkLengths:spread(lengths),neighborGaps:spread(neighbors),length:Math.round(length),ratio:chord?Number((length/chord).toFixed(3)):null,ms:Number(ms.toFixed(2)),
       avoidable:layout.countAvoidableBends?.(g)??null,
       geometry:mode==="reference"?g.links.map(link=>({id:link.edge.id,points:link.points,ends:link.edge.ends})):null,
       cards:mode==="reference"?[...g.cards]:null};
     });
    };`;
   await route.fulfill({response,body});
  });
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto(new URL("recette-internet-v1/assembly-park-demo/"+query,base).href,{timeout:300000});
  await page.waitForFunction(()=>window.archirBench,undefined,{timeout:300000});
  if(errors.length)throw Error(errors.join("\n"));
  const graph=page.locator("#archir svg[data-zoom-level]");
  for(const [level,zoom] of [["overview",50],["intermediate",85],["detail",100]]){
   await page.getByLabel("Zoom graphique").fill(String(zoom));
   const metrics=await page.evaluate(([level,mode,auto])=>window.archirBench(level,mode,auto),[level,mode,autoOnly]);
   if(mode!=="reference"){
    const actual=await graph.evaluate(readGeometry);
    const view=await page.evaluate(level=>window.archirView(level),level);
    const dashed=await graph.locator("path[data-edge-id][stroke-dasharray]").evaluateAll(paths=>
     paths.map(path=>path.dataset.edgeId).sort());
    assert.deepEqual(dashed,view.edges.filter(edge=>["wifi","cellular"].includes(edge.kind)).map(edge=>edge.id).sort(),
     key+" · "+level+" · pointillés radio");
    const checked=verifyGeometry(actual,view.edges);
    assert.deepEqual(checked.errors,[],key+" · "+level);
    assert.equal(checked.crossings.length,metrics.at(-1).crossings,key+" · "+level+" · croisements");
    if(key==="parc-c"){
     assert.equal(checked.crossings.length,0,key+" · "+level);
     assert.equal(metrics.at(-1).direct,view.edges.length,key+" · "+level+" · liaisons droites");
    }
   }
   const viewport=await graph.evaluate(svg=>{
    const panel=svg.parentElement;
    return {width:panel.clientWidth,height:panel.clientHeight,
     scrollWidth:panel.scrollWidth,scrollHeight:panel.scrollHeight};
   });
   const paintedLength=await graph.locator("path[data-edge-id]").evaluateAll(paths=>
    Math.round(paths.reduce((length,path)=>length+path.getTotalLength(),0)));
   for(const {cards,geometry,...record} of metrics){
    if(mode==="reference"){
     const links=geometry.map(({id,ends,points})=>({edge:{id,ends},points}));
     record.avoidable=countAvoidableBends({cards:new Map(cards),links},{checkBridges:false});
    }
    const summary={key,level,...record,viewport,paintedLength:record.strategy==="auto"||mode==="reference"?paintedLength:null};
    records.push(summary);
    console.log(JSON.stringify(summary));
   }
   if(output&&level==="overview"){
    await page.screenshot({path:join(output,mode+"-"+key+"-50.png"),animations:"disabled",timeout:60000});
   }
   if(output&&level==="detail"){
    if(mode==="candidate"&&key==="parc-c"){
     await page.locator("#archir").screenshot({path:join(output,"detail-parc-c.png"),animations:"disabled",timeout:60000});
    }
    const markup=await graph.evaluate(svg=>{
     const {width,height}=svg.viewBox.baseVal;
     const scale=Math.min(1,4400/Math.max(width,height));
     const snapshot=svg.cloneNode(true);
     snapshot.style.width=width*scale+"px";
     snapshot.style.height=height*scale+"px";
     return snapshot.outerHTML;
    });
    const snapshot=await browser.newPage({viewport:{width:1366,height:900}});
    await snapshot.setContent('<!doctype html><meta charset="utf-8"><style>body{margin:0;font:16px system-ui}</style>'+markup);
    await snapshot.locator("svg").screenshot({path:join(output,mode+"-"+key+".png"),animations:"disabled",timeout:60000});
    await snapshot.close();
   }
  }
  if(["parc-c","pme"].includes(key)&&mode!=="reference"){
   const archir=page.locator("#archir"),zoom=archir.getByLabel("Zoom graphique");
   const fit=archir.getByRole("button",{name:"Vue complète",exact:true});
   const search=archir.getByLabel("Rechercher un équipement");
   const state=()=>graph.evaluate(svg=>{
    // En mode Vue complète, physicalContent enveloppe le SVG et porte le zoom.
    // Mesurer le véritable conteneur défilant, pas son contenu intrinsèque.
    let viewport=svg.parentElement;
    while(viewport&&viewport.id!=="archir"&&getComputedStyle(viewport).overflowX!=="auto")viewport=viewport.parentElement;
    if(!viewport||viewport.id==="archir")throw Error("Zone défilante ArchirCore introuvable");
    return {
     level:svg.dataset.zoomLevel,cards:svg.querySelectorAll("g[data-node-id]").length,
     painted:svg.querySelectorAll("path[data-edge-id]").length,
     viewport:[viewport.clientWidth,viewport.clientHeight],
     extent:[viewport.scrollWidth,viewport.scrollHeight],
     scroll:[viewport.scrollLeft,viewport.scrollTop],
    };
   });
   await fit.click();
   const initial=await state();
   if(key==="parc-c"&&mode==="candidate")assert.deepEqual(initial.extent,initial.viewport);
   await zoom.fill("150");
   await fit.click();
   assert.deepEqual(await state(),initial);
   const group=graph.getByRole("button",{name:/équipements (Groupe physique|Terminaux regroupés)/}).first();
   const hasGroup=await group.count()>0;
   if(hasGroup){
    await group.click();
    assert.equal(await zoom.inputValue(),"100");
    await fit.click();
    assert.deepEqual(await state(),initial);
   }
   await search.fill(key==="pme"?"Distribution":"BOX01");
   await fit.click();
   assert.equal(await search.inputValue(),"");
   assert.deepEqual(await state(),initial);
   const from=archir.getByLabel("Port de départ"),to=archir.getByLabel("Port d'arrivée");
   await from.selectOption({index:1});await to.selectOption({index:2});
   await archir.getByRole("button",{name:"Vérifier la continuité",exact:true}).click();
   await fit.click();
   assert.equal(await archir.getByRole("status").textContent(),"");
   assert.deepEqual(await state(),initial);
   await page.setViewportSize({width:768,height:900});
   await fit.click();
   const resized=await state();
   assert.deepEqual(resized.scroll,[0,0]);
   assert.ok(resized.viewport[0]<initial.viewport[0],JSON.stringify({initial,resized}));
   assert.ok(resized.viewport[0]<=768,"La zone défilante doit tenir dans la largeur de la tablette");
   if(key==="parc-c"&&mode==="candidate")assert.deepEqual(resized.extent,resized.viewport);
   const view=await page.evaluate(level=>window.archirView(level),resized.level);
   assert.deepEqual(verifyGeometry(await graph.evaluate(readGeometry),view.edges).errors,[]);
   console.log(JSON.stringify({key,fit:{initial,resized,group:hasGroup}}));
  }
  await page.close();
 }
 if(output)await writeFile(join(output,mode+".json"),JSON.stringify(records,null,2)+"\n");
}finally{await browser.close();}
