import assert from "node:assert/strict";
import {createRequire} from "node:module";
const {chromium} = createRequire(import.meta.url)("playwright");

const url = new URL(process.argv[2] ?? "http://127.0.0.1:3000/recette-archir-reference-v26/?archir=reference-v26");
const browser = await chromium.launch({executablePath:process.env.CHROMIUM ?? "/usr/bin/chromium", args:["--no-sandbox"]});
const sizes = [
 {width:1920,height:1080,theme:"dark"},
 {width:1440,height:1000,theme:"light"},
 {width:1024,height:690,theme:"dark"},
 {width:390,height:844,theme:"light"},
];
try {
 for (const park of process.argv[2] ? ["nova"] : ["nova","petite-entreprise","international"]) {
  const page = await browser.newPage({ignoreHTTPSErrors:process.env.CLOUD_TEST_TLS === "1"});
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const harness = new URL("__zoom-test__",url);
  await page.route(harness.href, route => route.fulfill({contentType:"text/html",body:`<!doctype html>
   <meta name="viewport" content="width=device-width, initial-scale=1">
   <style>html{color-scheme:light dark}.park-fields{display:flex;flex-wrap:wrap;gap:8px}main{min-width:0}</style>
   <main id="archir"></main>
   <script type="module">
    import {professionalScenario} from "../recette-archir-v26/assembly-park-demo/archir-professional-fixture.js";
    import {internationalScenario} from "../recette-archir-v26/assembly-park-demo/archir-international-fixture.js";
    import {createAssembly} from "../recette-archir-v26/src/assembly-v1.js";
    import {mountArchirCore} from "./archir-1.0.11/archir-ui-v1.js";
    mountArchirCore({root:document.getElementById("archir"),assembly:createAssembly({scenario:${park === "international" ? "internationalScenario()" : `professionalScenario(${JSON.stringify(park)})`}})});
   </script>`}));
  await page.goto(park === "nova" ? url.href : harness.href);
  const root = page.locator("#archir");
  const nav = root.getByRole("navigation",{name:"Vues ArchirCore"});
  const slider = root.getByRole("slider",{name:"Zoom graphique"});
  const fit = root.getByRole("button",{name:"Vue complète",exact:true});
  await nav.waitFor();
  assert.match(await root.getByRole("heading",{level:2}).textContent(),/1\.0\.11/);
  const measured = [];
  for (const {width,height,theme} of sizes) {
   await page.setViewportSize({width,height});
   await page.emulateMedia({colorScheme:theme});
   const results = [];
   for (const [view,selector] of [
    ["Physique","svg[data-zoom-level=detail]"],
    ["Géographique","details[data-place-id]"],
    ["VLAN",park === "petite-entreprise" ? ".archir-zones" : "[data-ethernet-domain]"],
    ["IPv4","[data-ipv4-node]"]
   ]) {
    await nav.getByRole("button",{name:view,exact:true}).click();
    await fit.click();
    await root.locator(selector).first().waitFor({state:"attached"});
    const frames = await root.locator(selector).first().evaluate(element => {
     const canvas = element.closest("#archir > div[style*='overflow']");
     const content = canvas.firstElementChild;
     const fits = () => canvas.scrollWidth <= canvas.clientWidth && canvas.scrollHeight <= canvas.clientHeight;
     const current = fits();
     const scale = Number(content.style.zoom);
     const original = content.style.zoom;
     content.style.zoom = String(scale + 0.01);
     const larger = fits();
     content.style.zoom = original;
     return {current,larger,scale};
    });
    const label = park+" / "+width+"×"+height+" / "+theme+" / "+view;
    assert.equal(frames.current,true,label+" doit tenir");
    if (frames.scale < 1.5) assert.equal(frames.larger,false,label+" doit maximiser le zoom");
    results.push(Math.round(100*frames.scale));
    if (view === "Géographique") {
     assert.equal(await root.locator("details[data-place-id]:not([open])").count(),0);
     const place = root.locator("details[data-place-id]").first();
     const value = await slider.inputValue();
     await place.locator(":scope > summary").click();
     await page.waitForFunction(() => document.querySelector("#archir details[data-place-id]")?.open === false);
     assert.equal(await slider.inputValue(),value);
     await slider.focus();
     await slider.press(value === "150" ? "ArrowLeft" : "ArrowRight");
     assert.equal(await place.getAttribute("open"),null);
     await place.locator(":scope > summary").click();
     assert.notEqual(await place.getAttribute("open"),null);
     await place.locator(":scope > summary").click();
     await fit.click();
     assert.equal(await root.locator("details[data-place-id]:not([open])").count(),0);
    }
    if (view === "VLAN" && park === "nova") {
     const filter = root.getByRole("combobox",{name:"Filtrer les VLAN"});
     await filter.selectOption("20");
     await fit.click();
     assert.equal(await filter.inputValue(),"");
    }
   }
   measured.push(results);
   console.log(park,width,height,theme,results.join(" / "));
  }
  assert.notDeepEqual(measured[0],measured[1]);
  assert.deepEqual(errors,[]);
  await page.close();
 }
} finally {
 await browser.close();
}
