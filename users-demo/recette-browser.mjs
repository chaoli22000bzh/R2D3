// À lancer uniquement sur décision du coordinateur, avec Playwright disponible.
import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch();
try{
 for(const [width,height,colorScheme] of [[1280,800,"light"],[390,844,"dark"]]){
  const page=await browser.newPage({viewport:{width,height},colorScheme,acceptDownloads:true});
  await page.goto(process.env.USERS_DEMO_URL??"http://localhost:8000/users-demo/");
  await page.getByRole("button",{name:"Martin Julie"}).waitFor();
  await page.getByRole("button",{name:"Ajouter un utilisateur"}).click();
  await page.getByLabel("Nom",{exact:true}).fill("Test");
  await page.getByLabel("Prénom",{exact:true}).fill("Camille");
  await page.getByRole("button",{name:"Enregistrer"}).click();
  await page.getByRole("button",{name:"Test Camille"}).waitFor();
  await page.getByRole("button",{name:"Désactiver",exact:true}).click();
  await page.getByLabel("Statut",{exact:true}).selectOption("inactive");
  await page.getByRole("button",{name:"Test Camille"}).waitFor();
  await page.getByRole("button",{name:"Réactiver",exact:true}).click();
  await page.getByLabel("Statut",{exact:true}).selectOption("all");
  await page.getByRole("button",{name:"Martin Julie"}).click();
  await page.getByRole("button",{name:/Consulter AGDLP/}).click();
  await page.getByText(/droits NTFS calculés/).waitFor();
  const download=page.waitForEvent("download");await page.getByRole("button",{name:"Exporter JSON"}).click();
  const d=await download;await page.locator("#restore").setInputFiles(await d.path());
  await page.getByText("Population restaurée.").waitFor();
  page.once("dialog",d=>d.accept());await page.getByRole("button",{name:"Réinitialiser la population"}).click();
  await page.getByText("Population réinitialisée.").waitFor();
  assert.equal(await page.getByRole("button",{name:"Test Camille"}).count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.close();
 }
}finally{await browser.close()}
