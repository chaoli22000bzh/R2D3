import assert from "node:assert/strict";
import {join} from "node:path";
import {chromium} from "playwright";
import {mesh} from "./archir-mesh-fixture.mjs";
import {readGeometry,verifyGeometry} from "./archir-geometry-verifier.mjs";

const root=process.env.ARCHIR_BASE_URL??"http://127.0.0.1:8766/";
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE});
const screenshots=process.env.ARCHIR_SCREENSHOTS;
const zooms=[50,60,75,80,95,100,120,150];
const sizes=[[390,844],[768,1024],[1366,900],[2560,1440]];

async function exposeFixture(page, extra=""){
 await page.route(/\/assembly-park-demo\/main\.js\?/,async route=>{
  const response=await route.fetch();
  let body=await response.text();
  if(extra)body=body.replace("const scenario=",extra+"\nconst scenario=");
  body+=`\nimport {projectActivePark,projectSemanticZoom} from "../src/archir-core-v1.js";
   window.archirFixture=()=>projectActivePark(assembly);
   window.archirView=level=>projectSemanticZoom(window.archirFixture(),level);
   window.archirDispatch=command=>assembly.dispatch(command);
   window.archirAsset=id=>assembly.query({type:"asset.get",targetId:id}).asset;`;
  await route.fulfill({response,body});
 });
}

async function check(page,label,values=zooms){
 const graph=page.locator("#archir svg[data-zoom-level]");
 const zoom=page.getByLabel("Zoom graphique");
 const byLevel=new Map(),evidence=[];
 for(const z of values){
  await zoom.fill(String(z));
  const level=await graph.getAttribute("data-zoom-level");
  const actual=await graph.evaluate(readGeometry);
  const view=await page.evaluate(level=>window.archirView(level),level);
  assert.deepEqual(actual.cards.map(c=>c.id).sort(),view.nodes.map(n=>n.id).sort());
  const {errors,crossings}=verifyGeometry(actual,view.edges);
  assert.deepEqual(errors,[],label+" · "+z+" %");
  if(byLevel.has(level))assert.deepEqual(actual,byLevel.get(level),"Géométrie modifiée à niveau constant");
  byLevel.set(level,actual);
  evidence.push([z,actual.cards.length,actual.paths.length,crossings.length]);
  if(screenshots&&[60,100,150].includes(z)){
   await page.locator("#archir").screenshot({path:join(screenshots,label+"-"+z+".png"),animations:"disabled"});
  }
 }
 console.log(JSON.stringify({label,measurements:evidence}));
 return {graph,zoom,byLevel};
}

try{
 for(const [index,[width,height]] of sizes.entries()){
  const parc=index%2?"C":"A";
  const page=await browser.newPage({viewport:{width,height},colorScheme:index%2?"dark":"light"});
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  // Real fixture plus the additional box LAN cable used in the regression.
  const extra=parc==="C"?`
   for(const [a,b] of [
    [dns.ports[0].id,box.boxConfig.ports.lanPortIds[1]],
    [physicalSwitch.ports[0].id,box.boxConfig.ports.lanPortIds[2]],
    [physicalSwitch.ports[1].id,pc.ports[0].id],
    [physicalSwitch.ports[2].id,physicalAp.ports.find(p=>p.type==="ethernet-rj45").id],
   ])must(registry.connectNewCable(a,b,["rj45-male","rj45-male"]));
  `:"";
  await exposeFixture(page,extra);
  await page.goto(new URL("recette-internet-v1/assembly-park-demo/?internet=1&parc="+parc,root).href);
  await page.waitForFunction(()=>window.archirView);
  const {graph,zoom,byLevel}=await check(page,"parc-"+parc+"-"+width);
  await page.setViewportSize({width:width+40,height:height+60});
  assert.equal(await zoom.inputValue(),"150");
  assert.deepEqual(await graph.evaluate(readGeometry),byLevel.get("detail"));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  const {nodes,edges}=await page.evaluate(()=>window.archirFixture());
  const internet=nodes.find(n=>n.kind==="internet");
  const pc=nodes.find(n=>n.name==="PC01");
  const box=nodes.find(n=>n.name==="BOX01");
  assert.ok(edges.some(e=>e.ends.some(p=>p.node===box.id)&&e.ends.some(p=>p.node===internet.id)));
  assert.ok(!edges.some(e=>e.ends.some(p=>p.node===pc.id)&&e.ends.some(p=>p.node===internet.id)));
  const from=page.getByLabel("Port de départ");
  const port=internet.ports.find(p=>p.displayLabel?.includes("BOX01 / WAN1"));
  const initial=await from.locator("option").filter({hasText:"Internet / "+port.label}).first().textContent();
  assert.match(initial,/\(BOX01 \/ WAN1\)$/);
  await from.selectOption(port.id);
  const add=await page.evaluate(()=>window.archirDispatch({commandVersion:1,id:"add-internet-geometry",type:"cable.internet.add",targetId:"registry",params:{type:"ethernet-rj45"}}));
  assert.equal(add.status,"applied",JSON.stringify(add));
  assert.match(await from.locator("option").allTextContents().then(x=>x.join(" ")),/Internet \/ RJ45 \(Libre\)/);
  assert.equal(await from.inputValue(),port.id);
  const rename=await page.evaluate(({id})=>window.archirDispatch({commandVersion:1,id:"rename-neighbor",type:"asset.update",targetId:id,params:{info:{name:"BOX-RENOMMÉE"}}}),box);
  assert.equal(rename.status,"applied",JSON.stringify(rename));
  assert.match(await from.locator("option:checked").textContent(),/BOX-RENOMMÉE \/ WAN1/);
  const wire=edges.find(e=>e.ends.some(p=>p.port===port.id));
  const detached=await page.evaluate(({id,end})=>window.archirDispatch({commandVersion:1,id:"detach-neighbor",type:"cable.detach",targetId:id,params:{end}}),
   {id:wire.id,end:wire.ends.findIndex(p=>p.port===port.id)});
  assert.equal(detached.status,"applied",JSON.stringify(detached));
  assert.match(await from.locator("option:checked").textContent(),/\(Libre\)$/);
  const mobile=nodes.find(n=>n.name==="SMARTPHONE");
  const sim=await page.evaluate(({id})=>window.archirDispatch({commandVersion:1,id:"cellular-geometry",type:"network.cellular.configure",targetId:id,params:{portId:window.archirAsset(id).ports.find(p=>p.type==="cellular").id,sim:"5G",active:true}}),mobile);
  assert.equal(sim.status,"applied",JSON.stringify(sim));
  assert.equal(await graph.locator('[data-medium="cellular"]').getAttribute("stroke-dasharray"),"6 4");
  const radioView=await page.evaluate(()=>window.archirView("detail"));
  assert.deepEqual(verifyGeometry(await graph.evaluate(readGeometry),radioView.edges).errors,[]);
  await graph.getByRole("button",{name:"Internet Réseau étendu",exact:true}).click();
  assert.ok(await page.locator("#archir").getByRole("button",{name:/Mobile_.+SMARTPHONE/}).isVisible());

  assert.deepEqual(errors,[]);
  await page.close();
 }
 {
  const page=await browser.newPage({viewport:{width:1366,height:900}});
  await exposeFixture(page,`
   for(let i=0;i<16;i++){
    const type=i%2?"ethernet-rj45":"ethernet-fibre";
    const p=must(registry.createProfile("Serveur Internet "+i)).profile;
    must(registry.addPortGroup(p.id,{type,prefix:i%2?"RJ":"LC",start:1,count:1}));
    const device=must(registry.createAsset(p.id,{name:"SRV-WAN-"+i})).asset;
    const port=must(registry.addInternetPort(type)).port;
    const connector=i%2?"rj45-male":"lc-plug";
    must(registry.connectNewCable(device.ports[0].id,port.id,[connector,connector]));
   }
  `);
  await page.goto(new URL("recette-internet-v1/assembly-park-demo/?internet=1&parc=A",root).href);
  await page.waitForFunction(()=>window.archirView);
  const {nodes,edges}=await page.evaluate(()=>window.archirFixture());
  const internet=nodes.find(n=>n.kind==="internet");
  const attached=edges.filter(edge=>edge.ends.some(end=>end.node===internet.id));
  assert.equal(attached.length,21);
  assert.equal(attached.filter(edge=>edge.medium==="fibre").length,9);
  await check(page,"internet-21-wan",[60,95,100,150]);
  await page.close();
 }
 for(const count of [34,240]){
  const page=await browser.newPage({viewport:{width:1366,height:900}});
  await page.goto(new URL("assembly-park-demo/",root).href);
  await page.evaluate(async registry=>{
   const {createAssembly}=await import("/src/assembly-v1.js");
   const {mountArchirCore}=await import("/src/archir-ui-v1.js");
   const {projectActivePark,projectSemanticZoom}=await import("/src/archir-core-v1.js");
   const assembly=createAssembly({scenario:{format:"r2d3-assembly-scenario",schemaVersion:1,
    scenarioId:"archir-maillage-navigateur",scenarioVersion:"1.0.0",registry}});
   const model=projectActivePark(assembly);
   window.archirView=level=>projectSemanticZoom(model,level);
   const root=document.createElement("article");
   root.id="archir";document.body.replaceChildren(root);
   mountArchirCore({root,assembly});
  },mesh(count));
  await check(page,"maillage-"+count);
  await page.close();
 }
}finally{await browser.close();}
