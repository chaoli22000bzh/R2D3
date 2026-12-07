import assert from "node:assert/strict";
import {chromium} from "playwright";
import {readFile} from "node:fs/promises";
import {resolve,relative} from "node:path";
const root=resolve("recette-parc-v1/v1.0.3"),base="http://127.0.0.1:8766/v1.0.3/";
const entry=new URL("parc-demo/index.html",base);
const html=await readFile(resolve(root,"parc-demo/index.html"),"utf8");
const imports=JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
const aliases=new Map(Object.entries(imports).map(([k,v])=>[new URL(k,entry).href,new URL(v,entry).href]));
const visited=new Set();
async function visit(url){
 const u=new URL(url);assert.ok(u.href.startsWith(base),"Import outside version: "+u.href);
 if(visited.has(u.href))return;visited.add(u.href);
 const file=resolve(root,decodeURIComponent(u.pathname.slice(new URL(base).pathname.length)));
 assert.ok(!relative(root,file).startsWith(".."));
 const response=await fetch(u);assert.equal(response.status,200,u.href);
 const body=await response.text();
 if(u.pathname.endsWith(".css")){for(const m of body.matchAll(/@import\s+url\(["\x27]?([^"\x27)]+)["\x27]?\)/g))await visit(new URL(m[1],u).href);return;}
 if(!/\.(?:m?js)$/.test(u.pathname))return;
 const re=/(?:\b(?:import|export)\s+(?:[^;]*?\s+from\s*)?|\bimport\s*\(\s*)["']((?:\.{1,2}\/)[^"']+)["']/g;
 for(const m of body.matchAll(re)){const raw=new URL(m[1],u).href;await visit(aliases.get(raw)??raw);}
}
for(const m of html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g)){const u=new URL(m[1].replaceAll("&amp;","&"),entry).href;await visit(aliases.get(u)??u);}
console.log("Verified transitive resources:",visited.size);
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage(),errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("requestfailed",r=>errors.push(r.url()+" "+r.failure()?.errorText));
 page.on("response",r=>{if(r.status()>=400)errors.push(r.status()+" "+r.url());});
 await page.goto(entry.href);await page.getByRole("link",{name:"PC01",exact:true}).waitFor();
 for(const name of ["Équipements passifs","Câbles","Architecture","Lieux","Bibliothèque de profils","Parc"]){
  await page.locator(".parc-nav").getByRole("button",{name,exact:true}).click();
  assert.ok(await page.locator(".parc-main").innerText(),name);
 }
 await page.getByRole("link",{name:"SW01",exact:true}).click();
 await page.locator(".parc-main").getByRole("button",{name:"Administration",exact:true}).click();
 assert.deepEqual(errors,[]);
 console.log("Published copy loaded; native views and administration opened without HTTP or JS errors.");
}finally{await browser.close();}
