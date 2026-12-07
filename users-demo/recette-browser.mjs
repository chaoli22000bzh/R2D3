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
  const portrait=async color=>Buffer.from(await page.evaluate(color=>{const c=document.createElement("canvas");c.width=640;c.height=480;const x=c.getContext("2d");x.fillStyle=color;x.fillRect(0,0,640,480);return c.toDataURL("image/png").split(",")[1]},color),"base64");
  const file=page.getByLabel("Importer ou remplacer la photo"),preview=page.getByRole("img",{name:"Aperçu de la photo"});
  const row=page.locator(".users-row").filter({has:page.getByRole("button",{name:"Martin Julie"})});
  await row.getByRole("img",{name:"Sans photo : Julie Martin"}).waitFor();
  await page.getByRole("img",{name:"Sans photo",exact:true}).waitFor();
  await file.setInputFiles({name:"portrait.png",mimeType:"image/png",buffer:await portrait("red")});
  await preview.waitFor();
  const first=await preview.getAttribute("src");assert.ok(first.startsWith("data:image/webp;base64,"));
  assert.ok(Buffer.from(first.split(",")[1],"base64").length<=30720);
  assert.deepEqual(await preview.evaluate(async img=>{await img.decode();return [img.naturalWidth,img.naturalHeight]}),[256,192]);
  await page.getByRole("button",{name:"Enregistrer"}).click();
  assert.equal(await row.getByRole("img",{name:"Photo de Julie Martin"}).getAttribute("src"),first);
  assert.equal(await row.locator(":scope > :nth-child(2)").getAttribute("class"),"users-row-photo");
  await file.setInputFiles({name:"bad.png",mimeType:"image/png",buffer:Buffer.from("not an image")});
  await page.getByText(/Format non pris en charge/).waitFor();assert.equal(await preview.getAttribute("src"),first);
  await file.setInputFiles({name:"second.png",mimeType:"image/png",buffer:await portrait("blue")});
  await page.getByText("Photo prête. Enregistrez la fiche.").waitFor();
  const second=await preview.getAttribute("src");assert.notEqual(first,second);
  await page.getByRole("button",{name:"Enregistrer"}).click();
  const download=page.waitForEvent("download");await page.getByRole("button",{name:"Exporter JSON"}).click();
  const d=await download;await page.locator("#restore").setInputFiles(await d.path());
  await page.getByText("Population restaurée.").waitFor();
  await page.getByRole("button",{name:"Martin Julie"}).click();
  assert.equal(await preview.getAttribute("src"),second);
  assert.equal(await row.getByRole("img",{name:"Photo de Julie Martin"}).getAttribute("src"),second);
  await page.getByRole("button",{name:"Retirer la photo"}).click();
  await page.getByRole("button",{name:"Enregistrer"}).click();
  await page.getByRole("img",{name:"Sans photo",exact:true}).waitFor();
  await row.getByRole("img",{name:"Sans photo : Julie Martin"}).waitFor();
  page.once("dialog",d=>d.accept());await page.getByRole("button",{name:"Réinitialiser la population"}).click();
  await page.getByText("Population réinitialisée.").waitFor();
  assert.equal(await page.getByRole("button",{name:"Test Camille"}).count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.close();
 }
}finally{await browser.close()}
