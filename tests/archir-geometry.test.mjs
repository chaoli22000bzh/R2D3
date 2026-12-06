import test from "node:test";
import assert from "node:assert/strict";
import {mesh} from "./archir-mesh-fixture.mjs";
import {createAssembly} from "../src/assembly-v1.js";
import {projectActivePark,projectSemanticZoom} from "../src/archir-core-v1.js";
import {layoutPhysicalPark} from "../src/archir-layout-v1.js";
import {verifyGeometry} from "./archir-geometry-verifier.mjs";

function geometry(layout) {
 return {
  cards:[...layout.cards].map(([id,card])=>({id,...card})),
  paths:layout.links.map(({edge,path})=>({id:edge.id,d:path})),
 };
}

for(const count of [2,34,240]){
 test("Géométrie assemblée · "+count+" actifs",t=>{
  const assembly=createAssembly({scenario:{format:"r2d3-assembly-scenario",schemaVersion:1,
   scenarioId:"archir-maillage",scenarioVersion:"1.0.0",registry:mesh(count)}});
  const model=projectActivePark(assembly);
  const start=performance.now(),layout=layoutPhysicalPark(model);
  const elapsed=performance.now()-start;
  const {errors,crossings}=verifyGeometry(geometry(layout),model.edges);
  assert.deepEqual(errors,[]);
  assert.equal(model.nodes.length,count);
  if(count>4)assert.ok(crossings.length>0);
  t.diagnostic(Math.round(elapsed)+" ms · "+model.edges.length+" liaisons · "+crossings.length+" croisements");
  const reversed={...model,nodes:[...model.nodes].reverse(),edges:[...model.edges].reverse(),
   groups:[...model.groups].reverse().map(g=>[...g].reverse())};
  assert.deepEqual(geometry(layoutPhysicalPark(reversed)),geometry(layout));
 });
}

test("Vérificateur négatif · bus, jonction, carte traversée et extrémité incorrecte",()=>{
 const cards=[["A",0,20],["B",80,20],["C",30,90],["D",50,90],["T",40,50]]
  .map(([id,x,y])=>({id,x,y,width:10,height:10}));
 const edge=(id,...nodes)=>({id,ends:nodes.map(node=>({node}))});
 const paths=[{id:"a",d:"M 5 30 L 5 50 L 85 50 L 85 30"}];
 const edgeA=edge("a","A","B");
 let result=verifyGeometry({cards,paths},[edgeA]);
 assert.ok(result.errors.some(e=>e.startsWith("carte traversée")));
 paths.push({id:"b",d:"M 35 90 L 35 50 L 55 50 L 55 90"});
 result=verifyGeometry({cards,paths},[edgeA,edge("b","C","D")]);
 assert.ok(result.errors.some(e=>e.startsWith("segment superposé")));
 assert.ok(result.errors.some(e=>e.includes("fausse jonction")));
 paths[1].d="M 35 89 L 35 40 L 55 40 L 55 90";
 result=verifyGeometry({cards,paths},[edgeA,edge("b","C","D"),edge("perdu","C","D")]);
 assert.ok(result.errors.some(e=>e.startsWith("extrémité incorrecte")));
 assert.ok(result.errors.some(e=>e.startsWith("liaison perdue")));
 const overlap=[...cards,{...cards[0],id:"doublon"}];
 const brokenHit=[{...paths[0],hit:"M 5 30 L 5 31"}];
 result=verifyGeometry({cards:overlap,paths:brokenHit},[edgeA]);
 assert.ok(result.errors.some(e=>e.startsWith("cartes superposées")));
 assert.ok(result.errors.some(e=>e.startsWith("zone de clic différente")));
});

test("Zoom sémantique · partition exacte des identités et des supports",()=>{
 const nodes=["A","B","C","D","E","F","I"].map(id=>({id,name:id,kind:id==="I"?"internet":"asset",
  switchLevel:id==="A"?"L2":null}));
 const edge=(id,a,b,medium="cuivre")=>({id,medium,ends:[{node:a,port:id+"-a"},{node:b,port:id+"-b"}],cableIds:[id]});
 const edges=[edge("A-B","A","B"),edge("A-C","A","C"),edge("A-I","A","I"),edge("D-E","D","E","fibre")];
 const model={nodes,edges,groups:[["A","B","C","I"],["D","E"],["F"]]};
 for(const level of ["overview","intermediate","detail"]){
  const view=projectSemanticZoom(model,level);
  const represented=[...view.edges.flatMap(e=>e.sourceEdges??[e]),...view.nodes.flatMap(n=>n.internalEdges??[])];
  assert.deepEqual(represented.map(e=>e.id).sort(),edges.map(e=>e.id).sort());
  for(const e of view.edges.filter(e=>e.aggregate)){
   assert.equal(e.count,e.sourceEdges.length);
   assert.ok(e.sourceEdges.every(s=>s.medium===e.medium));
  }
  assert.deepEqual(verifyGeometry(geometry(layoutPhysicalPark(view)),view.edges).errors,[]);
 }
});
