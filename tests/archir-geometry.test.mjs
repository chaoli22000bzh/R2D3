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

test("Arbre et cycle planaire · tracés directs, ancrages distincts et zéro croisement",()=>{
 const nodes=Array.from({length:26},(_,i)=>({id:String(i),name:"Équipement "+i,kind:"asset",switchLevel:i===0?"L2":null}));
 const edge=(a,b)=>({id:a+"-"+b,ends:[{node:String(a)},{node:String(b)}],cableIds:[]});
 const tree=nodes.slice(1).map((_,i)=>edge(i<20?0:i-18,i+1));
 for(const edges of [tree,[...tree,edge(1,2),edge(2,3)]]){
  const model={nodes,edges,groups:[nodes.map(n=>n.id)]};
  for(const level of ["overview","intermediate","detail"]){
   const view=projectSemanticZoom(model,level),layout=layoutPhysicalPark(view);
   const report=verifyGeometry(geometry(layout),view.edges);
   assert.deepEqual(report.errors,[]);
   assert.equal(report.crossings.length,0);
   if(edges===tree)assert.ok(layout.links.every(link=>link.points.length===2));
  }
 }
});

test("Diagonales · arc rendu, interruption associée et refus d’un croisement muet",()=>{
 const cards=[[0,0],[90,90],[90,0],[0,90]].map(([x,y],i)=>({id:String(i),x,y,width:10,height:10}));
 const edges=[{id:"diagonale",ends:[{node:"0"},{node:"1"}]},
  {id:"transverse",ends:[{node:"2"},{node:"3"}]}];
 const r=Math.SQRT1_2*7,a=50-r,b=50+r;
 const paths=[
  {id:"diagonale",d:`M 10 5 L ${a} ${a} Q ${50+2*r} ${50-2*r} ${b} ${b} L 90 95`},
  {id:"transverse",d:`M 90 10 L 50 50 M ${50-2*r} ${50+2*r} L 10 90`},
 ];
 // The straight sections must be collinear with the underlying diagonal.
 paths[0].d=paths[0].d.replace("10 5","10 10").replace("90 95","90 90");
 paths[1].d=`M 90 10 L ${50+2*r} ${50-2*r} M 50 50 L 10 90`;
 assert.deepEqual(verifyGeometry({cards,paths},edges),{errors:[],crossings:[["diagonale","transverse"]]});
 paths[1].d="M 90 10 L 10 90";
 assert.ok(verifyGeometry({cards,paths},edges).errors.some(e=>e.startsWith("croisement sans arc")));
});

test("Géométrie indépendante des identifiants de création et du sens d'un cordon",()=>{
 const source=projectActivePark(createAssembly({scenario:{format:"r2d3-assembly-scenario",schemaVersion:1,
  scenarioId:"archir-identites",scenarioVersion:"1.0.0",registry:mesh(34)}}));
 const renamed=new Map(source.nodes.map(({id},index)=>[id,"nouvel-id-"+(source.nodes.length-index)]));
 const reversed={
  nodes:source.nodes.map(n=>({...n,id:renamed.get(n.id)})).reverse(),
  groups:source.groups.map(group=>group.map(id=>renamed.get(id)).reverse()).reverse(),
  edges:source.edges.map((edge,index)=>({...edge,id:"autre-cordon-"+index,
   ends:edge.ends.map(end=>({...end,port:null,node:renamed.get(end.node)})).reverse()})).reverse()
 };
 const before=layoutPhysicalPark(source),after=layoutPhysicalPark(reversed);
 assert.deepEqual(verifyGeometry(geometry(after),reversed.edges).errors,[]);
 assert.equal(after.crossings,before.crossings);
 for(const [id,card] of before.cards)assert.deepEqual(after.cards.get(renamed.get(id)),card);
 for(const link of before.links){
  const index=source.edges.findIndex(edge=>edge.id===link.edge.id);
  const corresponding=after.links.find(item=>item.edge.id==="autre-cordon-"+index);
  assert.deepEqual([...corresponding.points].reverse(),link.points,link.edge.id);
 }
});
