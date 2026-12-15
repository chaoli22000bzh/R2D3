// V30 M02 - témoin négatif autonome du garde, sans serveur Lab ni DNS externe.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {chromium} from "playwright";
import {newNoLabContext,isLabURL} from "./no-lab-network.mjs";

assert.equal(isLabURL("https://chaoli22000bzh.github.io/C2-Lab/shared-ui/v1/buttons.css"),true);
assert.equal(isLabURL("http://127.0.0.1:8766/%43%32-%4cab/shared.js"),true);
assert.equal(isLabURL("https://raw.githubusercontent.com/chaoli22000bzh/C2-Lab/main/a.js"),true);
assert.equal(isLabURL("http://127.0.0.1:8766/R2D3/index.html"),false);
let hits=0;
const server=createServer((req,res)=>{hits++;res.writeHead(200,{"Content-Type":"text/html"});res.end("<!doctype html><title>Local</title>");});
await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
let browser;
try {
 browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox"]}:{});
 const origin="http://127.0.0.1:"+server.address().port;
 const g=await newNoLabContext(browser,{allowedOrigins:[origin]});
 try {
  const page=await g.context.newPage();
  assert.equal((await page.goto(origin)).status(),200);
  g.assertClean();
  const urls=[
   "https://chaoli22000bzh.github.io/C2-Lab/synthetic-fetch",
   "https://chaoli22000bzh.github.io/C2-Lab/synthetic-frame",
   "https://chaoli22000bzh.github.io/C2-Lab/synthetic-popup",
   origin+"/c2-lab/synthetic-relative",
   "https://example.invalid/synthetic-external"
  ];
  await page.evaluate(async urls=>{
   await Promise.all([urls[0],urls[3],urls[4]].map(url=>fetch(url).catch(()=>{})));
   const iframe=document.createElement("iframe");iframe.src=urls[1];document.body.append(iframe);
  },urls);
  const popupRequest=g.context.waitForEvent("request",{predicate:r=>r.url()===urls[2]});
  await page.evaluate(url=>{window.open(url,"_blank");},urls[2]);
  await popupRequest;
  const deadline=Date.now()+10000;
  while(urls.some(url=>!g.attempts.some(a=>a.url===url&&a.blocked))&&Date.now()<deadline)
   await new Promise(resolve=>setTimeout(resolve,25));
  for(const url of urls)assert.ok(g.attempts.some(a=>a.url===url&&a.blocked),"Tentative non bloquée : "+url);
  assert.throws(()=>g.assertClean(),/Tentatives réseau interdites/);
  assert.ok(hits>0,"Le serveur local doit être accessible");
  console.log("PASS garde réseau : local autorisé, fetch/iframe/popup/chemin Lab et origine externe refusés",g.attempts);
 }finally{await g.context.close();}
}finally{try{await browser?.close();}finally{await new Promise(resolve=>server.close(resolve));}}
