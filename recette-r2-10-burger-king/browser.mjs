import assert from "node:assert/strict";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)("playwright");
const browser=await chromium.launch();
try{
 for(const [colorScheme,viewport] of [["light",{width:1440,height:950}],["dark",{width:390,height:844}]]){
 const page=await browser.newPage({colorScheme,viewport}),errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto(process.env.BANK_URL??"http://127.0.0.1:8766/recette-r2-10-burger-king/");
 const surface=page.locator(".parc-main");
 await surface.getByRole("link",{name:"BK-SW-Republique",exact:true}).waitFor();assert.equal(await surface.locator(".parc-inventory-table tbody tr").count(),9);
 await page.locator(".parc-nav").getByRole("button",{name:"Ordinateurs",exact:true}).click();
 await surface.getByRole("link",{name:"BK-SRV-Republique",exact:true}).waitFor();assert.equal(await surface.locator(".parc-inventory-table tbody tr").count(),3);
 await page.locator(".parc-nav").getByRole("button",{name:"Architecture",exact:true}).click();
 await surface.locator('svg[aria-label="Cartographie physique du parc"]').waitFor();await surface.getByRole("button",{name:"Géographique",exact:true}).click();
 await surface.getByText("République",{exact:true}).first().waitFor();
 await page.locator(".parc-nav").getByRole("button",{name:"Câblage",exact:true}).click();await surface.locator("#cabling-frontpanel").waitFor();
 assert.deepEqual(errors,[]);await page.close();
 }
}finally{await browser.close();}
