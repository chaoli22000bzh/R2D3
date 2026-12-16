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
 if(negative){
  await p.evaluate(async()=>{try{await fetch("https://example.invalid/g7-probe");}catch{}});
 }
 await c.close();await page.close();
 console.log("Chromium",browser.version());
}finally{await browser.close();}
