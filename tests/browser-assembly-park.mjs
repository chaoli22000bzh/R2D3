import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright";
const browser=await chromium.launch();
try{
 for(const colorScheme of ["light","dark"]){
  const page=await browser.newPage({colorScheme});const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto("http://127.0.0.1:8766/assembly-park-demo/");
  const inventory=page.locator("#inventory"),places=page.locator("#places");
  await inventory.getByRole("button",{name:"PC01 · En service",exact:true}).waitFor();
  await inventory.locator('[name="asset-name"]').fill("PC02");await inventory.getByRole("button",{name:"Enregistrer",exact:true}).click();
  await places.getByRole("button",{name:"PC02 · En service",exact:true}).waitFor();
  await places.locator('[name="asset-place"]').selectOption({label:"Réserve"});await places.getByRole("button",{name:"Déplacer",exact:true}).click();
  assert.equal(await inventory.locator('[name="asset-place"]').locator("option:checked").innerText(),"Réserve");
  await inventory.locator('[name="quantite"]').fill("2");await inventory.locator('[name="capaciteGo"]').fill("8");await inventory.getByRole("button",{name:"Ajouter le composant",exact:true}).click();
  await inventory.getByRole("button",{name:"Modifier le composant",exact:true}).waitFor();
  await inventory.locator('[name="capaciteGo"]').fill("16");await inventory.getByRole("button",{name:"Modifier le composant",exact:true}).click();
  assert.equal(await inventory.locator('[name="capaciteGo"]').inputValue(),"16");
  await inventory.getByRole("button",{name:"Retirer le composant",exact:true}).click();
  await inventory.getByRole("button",{name:"Ajouter le composant",exact:true}).waitFor();
  await inventory.locator('[name="new-name"]').fill("PC03");await inventory.getByRole("button",{name:"Ajouter un équipement",exact:true}).click();
  await places.getByRole("button",{name:"PC03 · En service",exact:true}).waitFor();
  page.once("dialog",d=>d.accept());await inventory.getByRole("button",{name:"Supprimer",exact:true}).click();
  await places.getByRole("button",{name:"PC03 · En service",exact:true}).waitFor({state:"detached"});
  await inventory.locator('[name="quantite"]').fill("1");await inventory.locator('[name="capaciteGo"]').fill("16");await inventory.getByRole("button",{name:"Ajouter le composant",exact:true}).click();
  const download=page.waitForEvent("download");await page.locator("#save").click();const saved=await readFile(await (await download).path());
  await inventory.locator('[name="asset-name"]').fill("TEMP");await inventory.getByRole("button",{name:"Enregistrer",exact:true}).click();
  const invalid=JSON.parse(saved);invalid.schemaVersion=99;
  await page.locator("#restore-file").setInputFiles({name:"invalid.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(invalid))});
  await page.locator("#save-status").getByText(/Restauration refusée/).waitFor();
  await places.getByRole("button",{name:"TEMP · En service",exact:true}).waitFor();
  page.once("dialog",d=>d.accept());await page.locator("#restore-file").setInputFiles({name:"parc-a1.json",mimeType:"application/json",buffer:saved});
  await page.locator("#save-status").getByText("Restauration réussie.").waitFor();
  await places.getByRole("button",{name:"PC02 · En service",exact:true}).waitFor();
  assert.equal(await inventory.locator('[name="asset-place"]').locator("option:checked").innerText(),"Réserve");
  const ram=inventory.locator('[name="component-id"]');await ram.selectOption({index:1});
  assert.equal(await inventory.locator('[name="capaciteGo"]').inputValue(),"16");
  await inventory.locator('[name="asset-name"]').fill("PC04");await inventory.getByRole("button",{name:"Enregistrer",exact:true}).click();
  await places.getByRole("button",{name:"PC04 · En service",exact:true}).waitFor();
  // Créer un deuxième poste puis utiliser les véritables vues partagées.
  await inventory.locator('[name="new-name"]').fill("PC05");await inventory.getByRole("button",{name:"Ajouter un équipement",exact:true}).click();
  const cab=page.locator("#cabling"),front=cab.locator("#cabling-frontpanel"),visual=cab.locator("#cabling-visual");
  await visual.locator(".cv-device").filter({hasText:"PC04"}).waitFor();
  await visual.locator(".cv-device").filter({hasText:"PC05"}).waitFor();
  // Le modèle de ports est lu dans le registre du scénario, jamais déduit du libellé.
  const ports=await page.evaluate(async()=>{
   const {createAssetRegistry,installDesktopProfile}=await import("/src/asset-profiles.js");
   const r=createAssetRegistry();installDesktopProfile(r);
   const p=r.listProfiles().find(x=>x.name==="Ordinateur");
   const a=r.createAsset(p.id,{name:"Test"}).asset;
   return a.ports.filter(x=>x.type==="ethernet-rj45").map(x=>x.name);
  });
  assert.ok(ports.length);
  const p1=visual.locator(".cv-device").filter({hasText:"PC04"}).getByRole("button",{name:ports[0],exact:true});
  const p2=visual.locator(".cv-device").filter({hasText:"PC05"}).getByRole("button",{name:ports[0],exact:true});
  await p1.click();await p2.click();
  await visual.locator(".cv-wire-complete").waitFor();
  assert.equal(await visual.locator(".cv-wire-complete").count(),1);
  await front.locator(".cf-port.cf-occupied").first().waitFor();
  await visual.getByRole("button",{name:"cable-1",exact:true}).click();
  await visual.getByRole("button",{name:"Débrancher B",exact:true}).click();
  await visual.locator(".cv-wire-incomplete").waitFor();
  await visual.getByRole("button",{name:"Raccorder B",exact:true}).click();await p2.click();
  await visual.locator(".cv-wire-complete").waitFor();
  const cableDownload=page.waitForEvent("download");await page.locator("#save").click();
  const cableSaved=await readFile(await (await cableDownload).path());
  assert.equal(JSON.parse(cableSaved).modules.registry.cables.length,1);
  await visual.getByRole("button",{name:"cable-1",exact:true}).click();
  page.once("dialog",d=>d.accept());await visual.getByRole("button",{name:"Supprimer",exact:true}).click();
  await visual.locator(".cv-connection").waitFor({state:"detached"});
  page.once("dialog",d=>d.accept());await page.locator("#restore-file").setInputFiles({name:"parc-a2.json",mimeType:"application/json",buffer:cableSaved});
  await page.locator("#save-status").getByText("Restauration réussie.").waitFor();
  await visual.locator(".cv-wire-complete").waitFor();
  await cab.getByRole("button",{name:"Créer un câble libre",exact:true}).click();
  assert.equal(await visual.locator(".cv-wire-incomplete").count(),1);
  assert.deepEqual(errors,[]);await page.close();console.log("PASS parc partagé et composants, thème "+colorScheme);
 }
}finally{await browser.close();}
