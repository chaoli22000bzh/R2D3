import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {join} from "node:path";
import {chromium} from "playwright";
import {readGeometry,verifyGeometry} from "./archir-geometry-verifier.mjs";

const base=process.env.ARCHIR_BASE_URL??"http://127.0.0.1:8766/";
const screenshots=process.env.ARCHIR_SCREENSHOTS;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE});
const viewNames=["Physique","Géographique","VLAN","IPv4"];
const parks=process.env.ARCHIR_SCENARIO?.split(",")??["v26","international","petite-entreprise","pme","multisite","lycee","infrastructure","internet"];

function load(page,path){
 return page.goto(new URL(path,base).href,{waitUntil:"domcontentloaded",timeout:300000});
}
async function inspectPhysical(page){
 const root=page.locator("#archir"),graph=root.locator('svg[data-zoom-level]');
 const physical=await page.evaluate(level=>window.archirPhysical(level),await graph.getAttribute("data-zoom-level"));
 const {errors}=verifyGeometry(await graph.evaluate(readGeometry),physical.edges);
 assert.deepEqual(errors,[]);
 return graph;
}
async function fixture(page){
 await page.route(/\/assembly-park-demo\/main\.js\?/,async route=>{
  const response=await route.fetch();
  const body=(await response.text())+`
   import {projectActivePark,projectSemanticZoom} from "../src/archir-core-v1.js";
   window.archirPhysical=level=>projectSemanticZoom(projectActivePark(assembly),level);`;
  await route.fulfill({response,body});
 });
}
async function inspectReference(){
 const page=await browser.newPage({viewport:{width:1366,height:900}});
 const errors=[];
 page.on("pageerror",error=>errors.push(String(error)));
 await fixture(page);
 await load(page,"recette-internet-v1/assembly-park-demo/?archir=v26");
 const root=page.locator("#archir"),zoom=root.getByLabel("Zoom graphique");
 const view=name=>root.getByRole("navigation",{name:"Vues ArchirCore"}).getByRole("button",{name,exact:true});
 const graph=await inspectPhysical(page);
 await zoom.fill("150");
 await graph.scrollIntoViewIfNeeded();
 const canvas=graph.locator(".."),before=await canvas.evaluate(node=>{
  node.scrollTo(0,0);
  const {left,top}=node.getBoundingClientRect();
  const x=left+12,y=top+100;
  return {x,y,background:document.elementFromPoint(x,y)===node.querySelector("svg")};
 });
 assert.equal(before.background,true);
 await page.mouse.move(before.x,before.y);
 await page.mouse.down();
 await page.mouse.move(before.x-160,before.y-70,{steps:10});
 await page.mouse.up();
 assert.ok(await canvas.evaluate(node=>node.scrollLeft>0||node.scrollTop>0));
 await root.getByRole("button",{name:"Vue complète"}).click();
 assert.equal(await canvas.evaluate(node=>node.scrollLeft+node.scrollTop),0);
 await view("VLAN").click();
 assert.ok(await root.locator(".archir-vlan-line[data-trunk]").count()>0);
 if(screenshots)await root.screenshot({path:join(screenshots,"v26-vlan.png"),animations:"disabled"});
 await view("IPv4").click();
 assert.equal(await root.locator('path[data-ipv4-edge="vpn"]').count(),7);
 const bar=root.locator('[data-ipv4-node="internet"][data-internet-bar]');
 assert.equal(await bar.count(),1);
 assert.ok(await bar.evaluate(node=>{
  const x=node.transform.baseVal.getItem(0).matrix.e;
  return Math.abs(2*x+Number(node.querySelector("rect").getAttribute("width"))-node.ownerSVGElement.viewBox.baseVal.width)<1;
 }));
 const cidr=root.locator('[data-ipv4-node="network"]').filter({hasText:"94.81.0.0/29"});
 assert.ok(await cidr.evaluate(node=>Number(node.querySelector("rect").getAttribute("width"))<=160));
 assert.match(await root.innerText(),/VPN nomade · 10\.66\.0\.10 · opérationnel/);
 assert.match(await root.innerText(),/VPN nomade · 10\.66\.0\.11 · opérationnel/);
 assert.match(await root.innerText(),/VPN site à site · désactivé/);
 assert.match(await root.innerText(),/Terminaison nomade/);
 if(screenshots){
  await root.getByRole("button",{name:"Vue complète"}).click();
  await root.screenshot({path:join(screenshots,"v26-ipv4.png"),animations:"disabled"});
 }
 assert.deepEqual(errors,[]);
 console.log("V26 : panoramique, Trunk, 5 tunnels site à site et 2 sessions nomades");
 await page.close();
}
try{
 if(screenshots)await mkdir(screenshots,{recursive:true});
 if(parks.includes("v26"))await inspectReference();
 if(parks.includes("international"))for(const [label,width,height] of [["bureau",1366,900],["tablette",768,1024],["mobile",390,844]]){
  for(const colorScheme of ["light","dark"]){
   const page=await browser.newPage({viewport:{width,height},colorScheme,hasTouch:label!=="bureau"});
   const errors=[];
   page.on("pageerror",error=>errors.push(String(error)));
   await fixture(page);
   // Les deux entrées utilisent le même assemblage et les mêmes vues.
   const route=(label==="bureau"&&colorScheme==="light"?"":"recette-internet-v1/")+"assembly-park-demo/?archir=international";
   await load(page,route);
   const root=page.locator("#archir"),zoom=root.getByLabel("Zoom graphique");
   const button=name=>root.getByRole("navigation",{name:"Vues ArchirCore"}).getByRole("button",{name,exact:true});
   const graph=await inspectPhysical(page);
   const bar=graph.locator("[data-internet-bar]");
   assert.equal(await bar.count(),1);
   const dimensions=await bar.evaluate(g=>({width:Number(g.querySelector("rect").getAttribute("width")),
    canvas:g.ownerSVGElement.viewBox.baseVal.width,x:g.transform.baseVal.getItem(0).matrix.e}));
   assert.ok(Math.abs(dimensions.width+dimensions.x*2-dimensions.canvas)<=1);
   if(label==="bureau"){
    const before=Number(await zoom.inputValue());
    await graph.hover({position:{x:130,y:60}});
    await page.mouse.wheel(0,-120);
    await page.waitForFunction(value=>Number(document.querySelector('[aria-label="Zoom graphique"]').value)>value,before);
    await page.mouse.wheel(0,120);
    await page.waitForFunction(value=>Number(document.querySelector('[aria-label="Zoom graphique"]').value)===value,before);
   }
   // Le banc canonique 1.0.15 dispose d'une vue VPN dédiée.
   // Le snapshot Internet 1.0.12 conserve ses quatre vues historiques.
   const modern=!route.startsWith("recette-internet-v1/");
   const expectedViews=modern?[...viewNames,"VPN"]:viewNames;
   assert.deepEqual(await root.getByRole("navigation",{name:"Vues ArchirCore"}).getByRole("button").allTextContents(),expectedViews);
   for(const name of expectedViews){
    await button(name).click();
    assert.equal(await button(name).getAttribute("aria-pressed"),"true");
    if(name==="Géographique"){
     assert.equal(await root.locator('.archir-zones > [data-place-id]:not([data-place-id=""])').count(),4);
     assert.equal(await root.getByText("Extension",{exact:true}).count(),4);
     assert.equal(await root.getByText("Sans localisation",{exact:true}).count(),1);
     assert.equal(await root.locator("path[data-edge-id]").count(),0);
     assert.equal(await root.locator(".archir-vpn-relation[data-vpn-state=active]").count(),0);
     await root.getByRole("button",{name:"Vue complète"}).click();
     assert.ok(await root.locator(".archir-geography [data-asset-id]").count()>0);
     const belgium=root.locator(".archir-geography > details").filter({has:page.getByText("Belgique",{exact:true})});
     const namur=root.getByRole("button",{name:"SW Namur",exact:true});
     assert.equal(await namur.count(),1);
     await belgium.locator(":scope > summary").click();
     await namur.waitFor({state:"hidden"});
     await belgium.locator(":scope > summary").click();
     await namur.waitFor({state:"visible"});
     await root.getByRole("button",{name:"SW Namur",exact:true}).click();
     assert.equal(await page.locator("#inventory").getByText("SW Namur",{exact:true}).count()>0,true);
    }
    if(name==="VLAN"){
     await root.getByRole("combobox",{name:"Filtrer les VLAN"}).selectOption("10");
     assert.equal(await root.locator("[data-ethernet-domain]").count(),4);
     await root.getByRole("combobox",{name:"Filtrer les VLAN"}).selectOption("");
     assert.equal(await root.getByText(/VPN site à site/).count(),0);
    }
    if(name==="IPv4"){
     assert.equal(await root.locator('[data-ipv4-node="network"]').filter({hasText:"10.90.0.0/30"}).count(),1);
     assert.equal(await root.locator('[data-ipv4-node="asset"]').filter({hasText:"Poste "}).count(),0);
     assert.equal(await root.locator('path[data-ipv4-edge="vpn"]').count(),3);
     assert.equal(await root.locator('path[data-ipv4-edge="vpn"][stroke-dasharray="9 4"]').count(),3);
     assert.match(await root.innerText(),/VPN site à site · opérationnel/);
     assert.doesNotMatch(await root.innerText(),/94\.81\.0\.5/);
    }
    if(name==="VPN"){
     const vpn=root.getByRole("group",{name:"Cartographie VPN du parc"});
     await vpn.waitFor();
     assert.equal(await vpn.locator('path[data-vpn-id]').count(),3);
     assert.equal(await vpn.locator('path[data-vpn-state="active"]').count(),3);
     assert.equal(await vpn.locator('[data-ipv4-node="network"],[data-ipv4-node="internet"]').count(),0);
    }
    const viewportFits=await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
    assert.ok(viewportFits,label+" "+colorScheme+" "+name);
    if(screenshots&&label==="bureau"&&colorScheme==="light"){
     if(name==="Physique"||name==="IPv4")await root.getByRole("button",{name:"Vue complète"}).click();
     if(name==="VLAN")await root.getByRole("combobox",{name:"Filtrer les VLAN"}).selectOption("10");
     await page.locator("#archir").screenshot({path:join(screenshots,name.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase()+".png"),animations:"disabled"});
    }
   }
   assert.deepEqual(errors,[]);
   console.log(label+" "+colorScheme+" : "+expectedViews.length+" vues");
   await page.close();
  }
 }
 const page=await browser.newPage({viewport:{width:1366,height:900}});
 await fixture(page);
 for(const park of parks.filter(key=>!["v26","international"].includes(key))){
  const suffix=park==="internet"?"internet=1&parc=C&enrichi=1":"archir="+park;
  await load(page,"recette-internet-v1/assembly-park-demo/?"+suffix);
  await page.waitForFunction(()=>window.archirPhysical);
  for(const level of ["50","85","100"]){
   await page.locator("#archir").getByLabel("Zoom graphique").fill(level);
   await inspectPhysical(page);
  }
  console.log(park+" : 3 niveaux de géométrie physique");
 }
}finally{
 await browser.close();
}
