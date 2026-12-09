import assert from "node:assert/strict";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)("playwright");
const base=process.env.REMOTE_ACCESS_URL??"http://127.0.0.1:8766/recette-acces-distant-v27/";
const browser=await chromium.launch();
try{
 for(const [colorScheme,viewport] of [["light",{width:1440,height:950}],["dark",{width:390,height:844}]]){
  const page=await browser.newPage({colorScheme,viewport}),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base);await page.locator("#startup").waitFor({state:"hidden"});
  const pc=page.locator("#pc"),srv=page.locator("#srv");
  await pc.getByRole("button",{name:"TeamViewer",exact:true}).click();
  let tv=pc.frameLocator("iframe");
  assert.equal(await tv.locator("#partner").isDisabled(),true);
  await page.locator("#authorize").check();tv=pc.frameLocator("iframe");await tv.locator("#partner:enabled").waitFor();
  await tv.locator("#partner").fill("000");await tv.getByRole("button",{name:"Connect",exact:true}).click();assert.equal(await tv.locator(".remote-password").isHidden(),true);
  await tv.locator("#partner").fill("847 216 390");await tv.getByRole("button",{name:"Connect",exact:true}).click();
  await tv.locator("#remote-pass").fill("000");await tv.locator("#remote-confirm").click();await tv.locator(".status[role=alert]").waitFor();
  assert.equal(await pc.locator(".c2win").count(),0);
  await tv.locator("#remote-pass").fill("683512");await tv.locator("#remote-confirm").click();await pc.locator(".c2win").waitFor();
  assert.equal(await pc.getByText("Session Windows",{exact:true}).count(),0);
  await srv.getByRole("button",{name:"Bureau à distance",exact:true}).click();
  await srv.locator("[name=rds-account]").selectOption({label:"Domaine : technicien"});await srv.locator("[name=rds-password]").fill("0");await srv.getByRole("button",{name:"Connexion",exact:true}).click();
  await srv.getByRole("status").filter({hasText:"credential_rejected"}).or(srv.getByText("Informations d’identification incorrectes.",{exact:true})).waitFor();
  await srv.locator("[name=rds-password]").fill("1");await srv.getByRole("button",{name:"Connexion",exact:true}).click();await srv.locator(".c2win").waitFor();
  assert.equal(await pc.locator(".c2win").count(),1);assert.equal(await srv.locator("iframe").count(),0);
  await page.locator("#cut").click();await pc.getByText("Connexion suspendue",{exact:true}).waitFor();assert.equal(await pc.locator(".c2win").count(),0);assert.equal(await srv.locator(".c2win").count(),1);
  await page.locator("#join").click();await pc.locator(".c2win").waitFor();
  await pc.getByRole("button",{name:"Redémarrer",exact:true}).click();await pc.locator(".c2win").waitFor();
  await pc.getByRole("button",{name:"Déconnecter",exact:true}).click();await page.locator("#cut").click();await pc.getByRole("button",{name:"Sur place",exact:true}).click();await pc.locator(".c2win").waitFor();
  await page.getByText("Intervention physique sur place (technicien)",{exact:true}).click();await page.locator("#local-join").click();assert.equal(await pc.locator(".c2win").count(),1);
  assert.deepEqual(errors,[]);await page.close();
 }
}finally{await browser.close();}
