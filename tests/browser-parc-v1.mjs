import assert from "node:assert/strict";
import {chromium} from "playwright";
const browser=await chromium.launch({headless:true});
const url=process.env.PARC_URL??"http://127.0.0.1:8766/parc-demo/";
try{
 for(const colorScheme of ["light","dark"]){
  const page=await browser.newPage({colorScheme,viewport:{width:colorScheme==="dark"?390:1280,height:850}});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(url);await page.getByRole("button",{name:"PC01",exact:true}).waitFor();
  const main=page.locator(".parc-main");
  await main.getByRole("button",{name:"Nom ↑",exact:true}).click();
  assert.equal(await main.locator("th[aria-sort=descending]").count(),1);
  await main.getByLabel("Rechercher").fill("DEMO-001");
  assert.equal(await main.locator("tbody tr").count(),1);
  await main.getByRole("button",{name:"PC01",exact:true}).click();
  const id=main.locator(".parc-block").first();
  await id.getByLabel("Nom",{exact:true}).fill("À annuler");
  await id.getByRole("button",{name:"Annuler",exact:true}).first().click();
  assert.equal(await id.getByLabel("Nom",{exact:true}).inputValue(),"PC01");
  await id.getByLabel("Nom",{exact:true}).fill("PC modifié");
  await id.getByRole("button",{name:"Enregistrer",exact:true}).first().click();
  await main.getByRole("heading",{name:"PC modifié",exact:true}).waitFor();
  await main.getByRole("button",{name:"Retour au parc"}).click();
  await main.getByRole("button",{name:"Ajouter",exact:true}).click();
  await main.locator("form").getByLabel("Profil").selectOption({label:"Ordinateur"});
  await main.locator("form").getByLabel("Nom").fill("PC99");
  await main.getByRole("button",{name:"Créer",exact:true}).click();
  await main.getByRole("heading",{name:"PC99",exact:true}).waitFor();
  await page.getByRole("button",{name:"Matériels réseau",exact:true}).click();
  await main.getByRole("button",{name:"SW01",exact:true}).click();
  const admin=main.getByRole("button",{name:"Administration",exact:true});
  await admin.click();assert.equal(await admin.getAttribute("aria-expanded"),"true");
  await admin.click();assert.equal(await admin.getAttribute("aria-expanded"),"false");
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"débordement horizontal global");
  assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{await browser.close();}
