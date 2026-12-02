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
  assert.deepEqual(errors,[]);await page.close();console.log("PASS parc partagé et composants, thème "+colorScheme);
 }
}finally{await browser.close();}
