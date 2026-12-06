import {mkdir, writeFile} from "node:fs/promises";
import {join} from "node:path";
import assert from "node:assert/strict";
import {readGeometry,verifyGeometry} from "./archir-geometry-verifier.mjs";
import {chromium} from "playwright";
import {countAvoidableBends} from "../src/archir-layout-v1.js";
import {professionalParks} from "../assembly-park-demo/archir-professional-fixture.js";

const base=process.env.ARCHIR_BASE_URL??"http://127.0.0.1:8766/";
const output=process.env.ARCHIR_SCREENSHOTS;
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
    window.archirBench=(level,mode)=>{
     const view=projectSemanticZoom(projectActivePark(assembly),level);
     const strategies=mode==="reference"?["reference"]:["hierarchical","cloud-top","cloud-center","radial","auto"];
     return strategies.map(strategy=>{
      const start=performance.now(),g=layout.layoutPhysicalPark(view,{strategy,measure:name=>ruler.measureText(name).width}),ms=performance.now()-start;
      let bends=0,direct=0,length=0,chord=0,crossings=0;
      for(const link of g.links){
       const points=link.points, distances=points.slice(1).map((b,i)=>Math.hypot(b[0]-points[i][0],b[1]-points[i][1]));
       const first=points[0],last=points.at(-1);
       length+=distances.reduce((a,b)=>a+b,0);chord+=Math.hypot(last[0]-first[0],last[1]-first[1]);
       bends+=points.length-2;direct+=Number(points.length===2);
       crossings+=link.segments.reduce((count,segment)=>count+(segment.bridges??segment.gaps??[]).length,0);
      }
      return {strategy,selected:g.strategy??strategy,nodes:view.nodes.length,edges:view.edges.length,shown:g.links.length,
       width:g.width,height:g.height,bends,direct,crossings,length:Math.round(length),ratio:chord?Number((length/chord).toFixed(3)):null,ms:Number(ms.toFixed(2)),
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
  for(const [level,zoom] of [["overview",60],["intermediate",85],["detail",100]]){
   await page.getByLabel("Zoom graphique").fill(String(zoom));
   const metrics=await page.evaluate(([level,mode])=>window.archirBench(level,mode),[level,mode]);
   if(mode==="candidate"){
    const actual=await graph.evaluate(readGeometry);
    const view=await page.evaluate(level=>window.archirView(level),level);
    const checked=verifyGeometry(actual,view.edges);
    assert.deepEqual(checked.errors,[],key+" · "+level);
    assert.equal(checked.crossings.length,metrics.at(-1).crossings,key+" · "+level+" · croisements");
    if(key==="parc-c"){
     assert.equal(checked.crossings.length,0,key+" · "+level);
     assert.equal(metrics.at(-1).direct,view.edges.length,key+" · "+level+" · liaisons droites");
    }
   }
   const paintedLength=await graph.locator("path[data-edge-id]").evaluateAll(paths=>
    Math.round(paths.reduce((length,path)=>length+path.getTotalLength(),0)));
   for(const {cards,geometry,...record} of metrics){
    if(mode==="reference"){
     const links=geometry.map(({id,ends,points})=>({edge:{id,ends},points}));
     record.avoidable=countAvoidableBends({cards:new Map(cards),links},{checkBridges:false});
    }
    const summary={key,level,...record,paintedLength:record.strategy==="auto"||mode==="reference"?paintedLength:null};
    records.push(summary);
    console.log(JSON.stringify(summary));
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
  await page.close();
 }
 if(output)await writeFile(join(output,mode+".json"),JSON.stringify(records,null,2)+"\n");
}finally{await browser.close();}
