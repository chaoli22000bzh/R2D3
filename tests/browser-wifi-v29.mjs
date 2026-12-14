// Recette isolée : serveur statique du dépôt requis, aucun workflow ajouté.
import assert from "node:assert/strict";
import {chromium} from "playwright";
const browser=await chromium.launch();
const url=process.env.WIFI_V29_URL??"http://127.0.0.1:8766/recette-wifi-v29/";
try{
 for(const colorScheme of ["light","dark"])for(const viewport of [{width:1280,height:850},{width:390,height:844}]){
  const page=await browser.newPage({colorScheme,viewport}),errors=[],external=[];
  page.on("pageerror",e=>errors.push(e.message));
  const origin=new URL(url).origin;
  await page.route("**/*",route=>{if(new URL(route.request().url()).origin!==origin){external.push(route.request().url());return route.abort();}return route.continue();});
  await page.goto(url);
  const proof=page.locator("#proof"),panel=page.locator("#plan");
  await panel.locator("canvas").waitFor();
  assert.match(await proof.innerText(),/AP-A \| 192\.168\.10\.100 \| Ping : OK/);
  const select=page.locator("[data-equipment]");
  await select.selectOption({label:"PC"});
  const info=page.locator("[data-diagnostic]");
  assert.match(await info.innerText(),/Borne associée : AP-A · BSSID : /);
  const first=(await info.innerText()).match(/BSSID : ([\da-f:]+)/i)?.[1];assert.ok(first);
  await page.getByRole("button",{name:"Déplacer l’équipement",exact:true}).click();
  const bounds=await panel.boundingBox();assert.ok(bounds?.width>0&&bounds.height>0);
  // Déplacement vers B, en évitant le symbole de la borne.
  await panel.click({position:{x:bounds.width*95/120,y:bounds.height*28/65}});
  assert.match(await proof.innerText(),/AP-B \| 192\.168\.10\.100 \| Ping : OK/);
  const second=(await info.innerText()).match(/BSSID : ([\da-f:]+)/i)?.[1];assert.ok(second&&second!==first);
  await select.selectOption({label:"AP-B"});
  await page.getByRole("button",{name:"Déplacer l’équipement",exact:true}).click();
  await panel.click({position:{x:bounds.width*80/120,y:bounds.height*30/65}});
  assert.match(await page.locator("[data-status]").innerText(),/Débrancher/);
  await page.getByRole("button",{name:"Exporter / restaurer (recette)"}).click();
  assert.match(await proof.innerText(),/AP-B \| 192\.168\.10\.100 \| Ping : OK/);
  await select.selectOption({label:"PC"});
  assert.match(await info.innerText(),new RegExp("BSSID : "+second));
  assert.equal(await panel.locator("[data-asset-id]").count(),3);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),"Débordement horizontal");
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  await page.close();
 }
}finally{await browser.close();}
