import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {join} from "node:path";
import {chromium} from "playwright";
import {readGeometry,verifyGeometry} from "./archir-geometry-verifier.mjs";

const base=process.env.ARCHIR_BASE_URL??"http://127.0.0.1:8766/";
const screenshots=process.env.ARCHIR_SCREENSHOTS;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE});
const viewNames=["Physique","Géographique","VLAN","IPv4"];
const parks=process.env.ARCHIR_SCENARIO?.split(",")??["international","petite-entreprise","pme","multisite","lycee","infrastructure","internet"];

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
try{
 if(screenshots)await mkdir(screenshots,{recursive:true});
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
   for(const name of viewNames){
    await button(name).click();
    assert.equal(await button(name).getAttribute("aria-pressed"),"true");
    if(name==="Géographique"){
     assert.equal(await root.locator('.archir-zones > [data-place-id]:not([data-place-id=""])').count(),4);
     assert.equal(await root.getByText("Extension",{exact:true}).count(),4);
     assert.equal(await root.getByText("Sans localisation",{exact:true}).count(),1);
     assert.equal(await root.locator("path[data-edge-id]").count(),0);
     await root.getByRole("button",{name:"Vue complète"}).click();
     assert.equal(await root.locator("[data-asset-id]").count(),0);
     await root.getByRole("button",{name:"Voir le détail"}).first().click();
     assert.equal(await root.getByRole("button",{name:"SW Namur",exact:true}).count(),1);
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
     assert.match(await root.innerText(),/VPN site à site · opérationnel/);
     assert.doesNotMatch(await root.innerText(),/94\.81\.0\.5/);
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
   console.log(label+" "+colorScheme+" : 4 vues");
   await page.close();
  }
 }
 const page=await browser.newPage({viewport:{width:1366,height:900}});
 await fixture(page);
 for(const park of parks.filter(key=>key!=="international")){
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
