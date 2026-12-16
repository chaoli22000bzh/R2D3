// Rapid global guard probe; never runs a product suite.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {chromium} from "playwright";
const require=createRequire(import.meta.url);
assert.equal(require("playwright").chromium,chromium,"CJS/ESM Playwright instance mismatch");
const negative=process.argv[2]==="negative";
const browser=await chromium.launch();
try{
 const page=await browser.newPage();
 assert.equal((await page.goto("http://127.0.0.1:3000/package.json")).status(),200);
 const c=await browser.newContext(),p=await c.newPage();
 assert.equal((await p.goto("http://127.0.0.1:8766/package.json")).status(),200);
 // Later local handlers must still run normally.
 let localHandled=0;
 await page.route("**/package.json?g7=page",async route=>{localHandled++;await route.continue();});
 await c.route("**/package.json?g7=context",async route=>{localHandled++;await route.continue();});
 assert.equal((await page.goto("http://127.0.0.1:3000/package.json?g7=page")).status(),200);
 assert.equal((await p.goto("http://127.0.0.1:8766/package.json?g7=context")).status(),200);
 assert.equal(localHandled,2);
 if(negative){
  let forbiddenHandled=0;
  await page.route("**/g7-page-override",async route=>{forbiddenHandled++;await route.fulfill({body:"bypass"});});
  await c.route("**/g7-context-override",async route=>{forbiddenHandled++;await route.fulfill({body:"bypass"});});
  await p.evaluate(async()=>{try{await fetch("https://example.invalid/g7-probe");}catch{}});
  await page.evaluate(async()=>{try{await fetch("https://example.invalid/g7-page-override");}catch{}});
  await p.evaluate(async()=>{try{await fetch("https://example.invalid/g7-context-override");}catch{}});
  assert.equal(forbiddenHandled,0,"Later routes must not bypass the guard");
 }
 await c.close();await page.close();
 console.log("Chromium",browser.version());
}finally{await browser.close();}
