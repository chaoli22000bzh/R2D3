// G7 preload for historical Chromium scripts only. The existing guarded V30
// scripts run directly. Both ESM and CommonJS consumers share Playwright's singleton.
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {newNoLabContext} from "../../tests/recette-v30/no-lab-network.mjs";
const origins=["http://127.0.0.1:3000","http://127.0.0.1:8766"];
assert.ok(process.env.G7_GUARD_REPORT,"Guard evidence path required");
const launch=chromium.launch.bind(chromium);
const contexts=new WeakSet();
let launches=0;
chromium.launch=async (...args)=>{
 const browser=await launch(...args);launches++;
 const original=browser.newContext.bind(browser);
 const originalPage=browser.newPage.bind(browser);
 browser.newContext=async (options={})=>{
  assert.notEqual(options.ignoreHTTPSErrors,true,"Permissive TLS forbidden");
  const guard=await newNoLabContext({newContext:original},{...options,allowedOrigins:origins});
  contexts.add(guard.context);
  return guard.context;
 };
 // Keep Playwright's owned-context semantics for browser.newPage().
 browser.newPage=async (...args)=>{
  const page=await originalPage(...args);
  assert.ok(contexts.has(page.context()),"Implicit page bypassed the guarded context");
  return page;
 };
 return browser;
};
process.on("exit",()=>{if(!launches){console.error("No instrumented Chromium launch");process.exitCode=1;}});
