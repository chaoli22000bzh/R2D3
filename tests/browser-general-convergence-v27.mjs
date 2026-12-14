/* A lancer uniquement lors de la campagne Chromium autorisée. */
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFile} from "node:fs/promises";
const {chromium}=createRequire(import.meta.url)("playwright");
const base=process.env.CONVERGENCE_GENERALE_URL??"http://127.0.0.1:3000/recette-convergence-generale-v27/";
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:["--no-sandbox"]});
try{
 for(const [colorScheme,viewport] of [["light",{width:1440,height:900}],["dark",{width:390,height:844}]]){
  const page=await browser.newPage({colorScheme,viewport,acceptDownloads:true});
  const errors=[],failures=[];
  page.on("pageerror",error=>errors.push(error.message));
  page.on("requestfailed",request=>failures.push(request.url()));
  page.on("response",response=>{if(response.status()>=400)failures.push(response.url());});
  const nav=name=>page.getByRole("navigation",{name:"Navigation principale"}).getByRole("button",{name,exact:true}).click();
  const confirm=async name=>{const dialog=page.getByRole("dialog");await dialog.getByRole("button",{name,exact:true}).click();await dialog.waitFor({state:"detached"});};
  assert.equal((await page.goto(base)).status(),200);
  await page.getByRole("link",{name:"PC01",exact:true}).waitFor();
  assert.equal(await page.locator("html").getAttribute("data-ctp-theme"),colorScheme==="dark"?"dark":"pure");
  for(const name of ["Bibliothèque de profils","Écrans","Caméras IP","Imprimantes","Ordinateurs","Architecture","Utilisateurs","Tickets","Techniciens","Câblage","Services réseau","Stockage","Messagerie","Cloud","Sauvegardes"])await nav(name);
  assert.equal(await page.getByRole("navigation",{name:"Navigation principale"}).getByRole("button",{name:"Smartphones",exact:true}).count(),0);
  const download=page.waitForEvent("download");
  await page.getByRole("button",{name:"Exporter la sauvegarde",exact:true}).click();
  const data=await readFile(await (await download).path());
  const state=JSON.parse(data.toString());assert.equal(state.format,"r2d3-functional-state");
  await page.getByRole("button",{name:"Nouveau parc vide",exact:true}).click();await confirm("Charger");
  await nav("Bibliothèque de profils");await nav("Sauvegardes");
  await page.locator('input[type="file"]').setInputFiles({name:"reference.json",mimeType:"application/json",buffer:data});await confirm("Restaurer");
  await page.getByRole("link",{name:"PC01",exact:true}).waitFor();
  await nav("Sauvegardes");await page.getByRole("button",{name:"Parc Burger King",exact:true}).click();await confirm("Charger");
  await page.getByRole("link",{name:"BK-RTR-Republique",exact:true}).waitFor();
  await nav("Techniciens");await nav("Architecture");
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Débordement horizontal global");
  assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);
  await page.close();
 }
}finally{await browser.close();}
