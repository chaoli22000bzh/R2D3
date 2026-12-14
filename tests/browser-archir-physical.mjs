import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright";
import {ARCHIR_UI_VERSION} from "../src/archir-ui-v1.js";

const url=process.env.ARCHIR_URL??"http://127.0.0.1:8766/assembly-park-demo/";
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE});
const sizes=[["ordinateur",1366,900,"detail"],["tablette",768,1024,"intermediate"],["smartphone",390,844,"overview"]];
const wiredLinks=canvas=>canvas.locator('path[data-medium="cuivre"] > title, path[data-medium="fibre"] > title').allTextContents();
try{
 for(const [device,width,height,initialLevel] of sizes)for(const colorScheme of ["light","dark"]){
  const page=await browser.newPage({viewport:{width,height},colorScheme,hasTouch:device!=="ordinateur",acceptDownloads:true});
  page.setDefaultTimeout(10000);
  const errors=[],modules=[];
  page.on("pageerror",error=>errors.push(error.message));
  page.on("request",request=>{if(request.resourceType()==="script")modules.push(request.url());});
  await page.goto(url+"?multicable=1");
  const archir=page.locator("#archir"),canvas=archir.locator("svg[data-zoom-level]");
  await archir.getByRole("heading",{name:"ArchirCore "+ARCHIR_UI_VERSION+" • Vue physique",exact:true}).waitFor();
  for(const name of ["archir-core","archir-ui","assembly-network-ui","assembly-network-admin-ui"]){
   const requests=modules.filter(url=>url.includes("/"+name+"-v1.js"));
   assert.equal(requests.length,1,JSON.stringify(requests));
   assert.equal(new URL(requests[0]).searchParams.get("archir"),name==="archir-ui"?ARCHIR_UI_VERSION:"1.0.10");
  }
  const zoom=archir.getByLabel("Zoom graphique",{exact:true});
  const fit=archir.getByRole("button",{name:"Vue complète",exact:true});
  const search=archir.getByLabel("Rechercher un équipement",{exact:true});
  const fibre=canvas.locator('path[data-medium="fibre"]');
  const initialZoom=await zoom.inputValue();
  assert.equal(await canvas.getAttribute("data-zoom-level"),initialLevel);
  if(device==="smartphone"){
   const group=canvas.getByRole("button",{name:"2 équipements Groupe physique",exact:true});
   assert.match(await group.locator("title").textContent(),/PC01[\s\S]*SRV-LC/);
   assert.equal(await fibre.count(),0);
   await group.click();
   assert.equal(await canvas.getAttribute("data-zoom-level"),"detail");
   for(const resizedWidth of [width+20,width]){
    const graph=await canvas.elementHandle();
    await page.setViewportSize({width:resizedWidth,height});
    await page.waitForFunction(previous=>!previous.isConnected,graph);
    await graph.dispose();
    assert.equal(await zoom.inputValue(),"100","Le détail ouvert depuis un groupe doit rester affiché après redimensionnement");
    assert.equal(await canvas.getAttribute("data-zoom-level"),"detail");
   }
  }
  const initialLinks=await wiredLinks(canvas);
  assert.equal(initialLinks.length,4);
  assert.equal(await fibre.count(),1);
  assert.equal(await fibre.getAttribute("stroke-dasharray"),null);
  const from=archir.getByLabel("Port de départ",{exact:true}),to=archir.getByLabel("Port d'arrivée",{exact:true});
  const destination=label=>to.selectOption({label});
  const continuity=()=>archir.getByRole("button",{name:"Vérifier la continuité",exact:true}).click();
  await from.selectOption({label:"PC01 / LAN1"});
  await destination("SW-L3 / GE01");
  await continuity();
  await archir.getByText("Continuité physique établie.",{exact:true}).waitFor();
  const physical=archir.getByRole("status");
  assert.match(await physical.innerText(),/Prise PC01/);
  assert.match(await physical.innerText(),/Panneau/);
  await destination("SRV-LC / LC01");await continuity();
  await archir.getByText("Aucun chemin physique continu.",{exact:true}).waitFor();
  await from.selectOption({label:"PC01 / LC01"});await continuity();
  await archir.getByText("Continuité physique établie.",{exact:true}).waitFor();
  if(device==="ordinateur"&&colorScheme==="light"){
   await from.selectOption({label:"PC01 / LAN1"});await destination("SW-L3 / GE01");await continuity();
   const cabling=page.locator("#cabling");
   await cabling.getByRole("button",{name:"cable-3",exact:true}).click();
   await cabling.getByRole("button",{name:"Débrancher B",exact:true}).click();
   await archir.getByText("Aucun chemin physique continu.",{exact:true}).waitFor();
   await archir.getByRole("button",{name:"Ouvrir cable-3",exact:true}).click();
   await cabling.getByRole("button",{name:"Raccorder B",exact:true}).click();
   await cabling.locator(".cv-device").filter({hasText:"SW-L3"}).getByRole("button",{name:"GE01",exact:true}).click();
   await archir.getByText("Continuité physique établie.",{exact:true}).waitFor();
  }
  const network=page.locator("#network");
  await network.locator("[name=network-asset]").selectOption({label:"PC01"});
  const summary=network.locator("[data-interface-summary]");
  assert.equal(await summary.count(),3);
  assert.match(await summary.filter({hasText:"LC01"}).innerText(),/Port occupé par un cordon/);
  await network.locator("[name=network-port]").selectOption({label:"LAN1 (Ethernet)"});
  await network.getByRole("button",{name:"Demander / renouveler le bail"}).click();
  await network.getByText(/LAN1 : .*192.168.10.100\/24 \(DHCP\)/).waitFor();
  if(device==="smartphone")assert.equal(await zoom.inputValue(),"100","Le détail ouvert depuis un groupe doit survivre à une mise à jour du parc");
  if(process.env.ARCHIR_NETWORK_FINALIZATION==="1"){
   await network.locator("[name=network-port]").selectOption({label:"LC01 (Ethernet fibre)"});
   await network.locator("[name=network-mode]").selectOption("static");
   await network.locator("[name=network-address]").fill("192.168.50.10");
   await network.locator("[name=network-prefix]").fill("24");
   await network.getByRole("button",{name:"Enregistrer IPv4",exact:true}).click();
   await network.getByText(/LC01 : .*192\.168\.50\.10\/24 \(STATIC\)/).waitFor();
  }
  await network.locator("[name=network-port]").selectOption({label:"WIFI1 (Wi-Fi)"});
  await network.locator("[name=network-ap]").selectOption({label:"AP01 / RECETTE"});
  await network.getByRole("button",{name:"Connecter",exact:true}).click();
  await network.getByText("Wi-Fi associé avec succès.",{exact:true}).waitFor();
  await network.getByText(/WIFI1 : Associé · RECETTE · AP01 · 5 GHz .*aucune adresse/).waitFor();
  const radio=canvas.locator('path[data-medium="wifi"]');
  assert.equal(await radio.getAttribute("stroke-dasharray"),"6 4");
  assert.ok(await radio.evaluate(path=>{
   const rects=[...path.ownerSVGElement.querySelectorAll("g[data-asset-id] > rect")].map(r=>r.getBoundingClientRect());
   return Array.from({length:19},(_,i)=>path.getPointAtLength(path.getTotalLength()*(i+1)/20).matrixTransform(path.getScreenCTM()))
    .some(p=>rects.every(r=>p.x<r.left||p.x>r.right||p.y<r.top||p.y>r.bottom));
  }),device+" "+colorScheme+" : liaison Wi-Fi entièrement masquée");
  const admin=page.locator("#admin");
  await admin.locator("[name=admin-asset]").selectOption({label:"AP01"});
  await admin.getByText("PC01 · RECETTE · 5 GHz",{exact:true}).waitFor();
  if(process.env.ARCHIR_SCREENSHOTS&&colorScheme===(device==="tablette"?"light":"dark")){
   await archir.screenshot({path:process.env.ARCHIR_SCREENSHOTS+"/"+device+".png",animations:"disabled"});
  }

  if(device==="ordinateur"&&colorScheme==="light"){
   const [download]=await Promise.all([page.waitForEvent("download"),page.locator("#save").click()]);
   const state=JSON.parse(await readFile(await download.path(),"utf8"));
   page.once("dialog",dialog=>dialog.accept());
   await page.locator("#restore-file").setInputFiles({name:"archir.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(state))});
   await page.getByText("Restauration réussie.",{exact:true}).waitFor();
   await radio.waitFor({state:"attached"});
   await network.locator("[name=network-asset]").selectOption({label:"PC01"});
   await network.getByText(/LAN1 : .*192.168.10.100\/24 \(DHCP\)/).waitFor();
   await network.locator("[name=network-port]").selectOption({label:"WIFI1 (Wi-Fi)"});
   await admin.locator("[name=admin-asset]").selectOption({label:"AP01"});
  }
  await network.getByRole("button",{name:"Déconnecter",exact:true}).click();
  await radio.waitFor({state:"detached"});
  await admin.getByText("Aucun client associé.",{exact:true}).waitFor();
  await from.selectOption({label:"PC01 / LC01"});
  await destination("SRV-LC / LC01");
  await continuity();
  await archir.getByText("Continuité physique établie.",{exact:true}).waitFor();
  await search.fill("SRV-LC");
  await zoom.fill("125");
  const scroller=canvas.locator("xpath=ancestor::div[contains(@style, 'overflow')][1]");
  if(device==="smartphone"){
   assert.ok(await scroller.evaluate(el=>{el.scrollLeft=el.scrollWidth;return el.scrollLeft>0;}));
  }
  await fit.click();
  const fitted=Number(await zoom.inputValue());
  assert.equal(await canvas.getAttribute("data-zoom-level"),"detail");
  assert.ok(await scroller.evaluate(el=>
   el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1));
  assert.equal(await search.inputValue(),"");
  assert.equal(await physical.textContent(),"");
  assert.equal(await canvas.locator('path[stroke="#16a34a"]').count(),0);
  assert.deepEqual(await scroller.evaluate(el=>[el.scrollLeft,el.scrollTop]),[0,0]);
  if(device==="smartphone"){
   await page.setViewportSize({width:768,height});
   await page.waitForFunction(previous=>Number(document.querySelector('#archir input[type="range"]').value)>previous,fitted);
   await page.setViewportSize({width,height});
   await page.waitForFunction(value=>Number(document.querySelector('#archir input[type="range"]').value)===value,fitted);
  }
  // Les ports restent sélectionnés et le même chemin reste vérifiable après le retour automatique.
  await continuity();
  await archir.getByText("Continuité physique établie.",{exact:true}).waitFor();
  await from.selectOption("");
  for(const [value,level] of [[50,"overview"],[80,"intermediate"],[100,"detail"]]){
   await zoom.fill(String(value));
   await archir.locator('svg[data-zoom-level="'+level+'"]').waitFor();
  }
  assert.deepEqual(await wiredLinks(canvas),initialLinks);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),device+" "+colorScheme);
  const unique=await canvas.locator("g[data-asset-id]").evaluateAll(nodes=>new Set(nodes.map(n=>n.getAttribute("transform"))).size===nodes.length);
  assert.equal(unique,true);
  assert.deepEqual(errors,[]);
  console.log("PASS "+device+" / "+colorScheme+" — cuivre, fibre, DHCP, Wi-Fi, zoom et largeur");
  await page.close();
 }
 const dense=await browser.newPage({viewport:{width:1366,height:900}});
 await dense.goto(url+"?multicable=1&dense=1");
 const archir=dense.locator("#archir"),canvas=archir.locator("svg[data-zoom-level]");
 const zoom=archir.getByLabel("Zoom graphique",{exact:true}),nodes=canvas.locator("g[data-asset-id]");
 const groups=canvas.getByRole("button",{name:"6 équipements Terminaux regroupés",exact:true});
 const layout=()=>nodes.evaluateAll(nodes=>nodes.map(n=>[n.dataset.assetId,n.getAttribute("transform")]));
 await canvas.waitFor();
 const automatic=await zoom.inputValue();
 assert.equal(await canvas.getAttribute("data-zoom-level"),"intermediate");
 assert.equal(await nodes.count(),10);
 assert.equal(await groups.count(),4);
 const grouped=await layout();
 const aggregates=canvas.locator('path[data-medium="cuivre"][data-aggregate-count]');
 assert.deepEqual(await aggregates.evaluateAll(paths=>paths.map(p=>Number(p.dataset.aggregateCount))),[6,6,6,6]);
 await groups.first().click();
 assert.equal(await canvas.getAttribute("data-zoom-level"),"detail");
 const original=await layout(),links=await wiredLinks(canvas);
 assert.equal(original.length,34);
 assert.equal(new Set(original.map(([,transform])=>transform)).size,34);
 assert.equal(links.length,32);
 await archir.getByRole("button",{name:"Vue complète",exact:true}).click();
 assert.equal(await canvas.getAttribute("data-zoom-level"),"detail");
 assert.deepEqual(await layout(),original);
 await zoom.fill(automatic);
 assert.deepEqual(await layout(),grouped);
 await zoom.fill("100");
 assert.equal(await canvas.getAttribute("data-zoom-level"),"detail");
 assert.deepEqual(await layout(),original);
 assert.deepEqual(await wiredLinks(canvas),links);
 console.log("PASS parc dense — 34 équipements, placement déterministe sans superposition des cartes");
}finally{
 await browser.close();
}
