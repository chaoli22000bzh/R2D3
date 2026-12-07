import assert from "node:assert/strict";
import {createRequire} from "node:module";
const require = createRequire(import.meta.url);
const {chromium} = require("playwright");

const url = process.argv[2] ?? "http://127.0.0.1:8766/recette-archir-reference-v26-convergence/?archir=reference-v26";
const browser = await chromium.launch({executablePath:process.env.CHROMIUM ?? "/usr/bin/chromium", args:["--no-sandbox"]});
try {
 const page = await browser.newPage({viewport:{width:1440,height:1000}, ignoreHTTPSErrors:process.env.CLOUD_TEST_TLS === "1"});
 page.setDefaultTimeout(45000);
 const errors = [];
 page.on("pageerror", error => errors.push(error.message));
 const start = performance.now();
 const response = await page.goto(url, {waitUntil:"domcontentloaded"});
 assert.equal(response.status(), 200);
 const nav = page.getByRole("navigation", {name:"Vues ArchirCore"});
 await page.getByText("VPN nomades actifs au chargement · 192.168.200.10 et 192.168.200.11").waitFor();
 console.log("Chargement jusqu’au parc actif, ms", Math.round(performance.now()-start));
 assert.ok(await page.locator("#archir [data-edge-id]").count());
 assert.equal(await page.locator("#archir [data-ipv4-edge]").count(), 0);
 for (const [view, selector, text] of [
  ["Géographique",".archir-zones","Lyon"], ["VLAN","#archir","Comptabilité"], ["IPv4","[data-ipv4-node]",null]
 ]) {
  const started = performance.now();
  const button = nav.getByRole("button", {name:view,exact:true});
  await button.click();
  assert.equal(await button.getAttribute("aria-pressed"), "true");
  if (text) await page.locator(selector).getByText(text, {exact:false}).first().waitFor();
  else await page.locator(selector).first().waitFor();
  console.log(view, "ms", Math.round(performance.now()-started));
 }
 page.once("dialog", dialog => dialog.accept());
 await page.getByRole("button", {name:"Rétablir le parc de référence"}).click();
 await page.getByText("VPN nomades actifs au chargement · 192.168.200.10 et 192.168.200.11").waitFor();
 assert.equal(await nav.getByRole("button",{name:"Physique",exact:true}).getAttribute("aria-pressed"), "true");
 assert.deepEqual(errors, []);
} finally {
 await browser.close();
}
