// G7: versioned distribution only, using the real historical NetCam fixture.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolve,extname} from "node:path";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";
import {newNoLabContext} from "./no-lab-network.mjs";

const dist=fileURLToPath(new URL("../../distribution/portails/30.0.0/",import.meta.url));
const bytes=readFileSync(resolve(dist,"manifest.json"));
assert.equal(createHash("sha256").update(bytes).digest("hex"),"aa069630b3cb6d74086fc7aa5c68f5b648892b27386074f7ea11dd235b5d34c1");
const manifest=JSON.parse(bytes);
assert.equal(manifest.version,"30.0.0");
assert.equal(manifest.sourceSha,"686addde327f92bbcd7418b1ae0fe940b7c3b04d");
const paths=new Set(["manifest.json",...manifest.files.map(f=>f.path)]);
const prefix="/distribution/portails/30.0.0/";
const primary=prefix+"src/netcam-live-jour-optimise.webp?live-v3=1";
const fallback=prefix+"src/netcam-live-scene-v1.svg?live-v1=1";
assert.ok(paths.has("src/netcam-live-jour-optimise.webp")&&paths.has("src/netcam-live-scene-v1.svg"));
const fixture=process.env.G7_NETCAM_FIXTURE;
assert.ok(fixture,"Historical 05-Wifi-NetCam fixture required");
const raw=JSON.parse(readFileSync(fixture,"utf8"));
const cam=raw.assembly.modules.registry.assets.find(a=>a.name==="CAM01");
assert.ok(cam,"CAM01 required");
assert.equal(cam.status,"En service");
const ethernet=cam.ports.find(p=>p.name==="LAN1"&&p.type==="ethernet-rj45");
assert.ok(ethernet&&cam.interfaceIpv4?.[ethernet.id]?.address,"CAM01 Ethernet lease required");
const mime={".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".ico":"image/x-icon",".woff":"font/woff",".woff2":"font/woff2",".txt":"text/plain"};
const server=createServer((req,res)=>{
 try{
  assert.ok(["GET","HEAD"].includes(req.method));
  const path=decodeURIComponent(new URL(req.url,"http://127.0.0.1").pathname);
  assert.ok(path.startsWith(prefix));
  const rel=path.slice(prefix.length);
  assert.ok(paths.has(rel));
  const data=readFileSync(resolve(dist,rel));
  res.writeHead(200,{"content-type":mime[extname(rel)]??"application/octet-stream","cache-control":"no-store"});
  res.end(req.method==="HEAD"?undefined:data);
 }catch{res.writeHead(404);res.end("Not found");}
});
await new Promise((ok,fail)=>{server.once("error",fail);server.listen(0,"127.0.0.1",ok);});
const origin="http://127.0.0.1:"+server.address().port;
const records=[];let browser;
try{
 browser=await chromium.launch();
 for(const viewport of [{width:1440,height:900},{width:390,height:844}])for(const colorScheme of ["light","dark"])for(const broken of [false,true]){
  const g=await newNoLabContext(browser,{allowedOrigins:[origin],viewport,colorScheme,acceptDownloads:true});
  const page=await g.context.newPage();
  const responses=[],bad=[],synthetic=[],failed=[];
  page.on("response",r=>{responses.push({url:r.url(),method:r.request().method(),status:r.status(),mime:r.headers()["content-type"]});if(r.status()>=400)bad.push(r.url());});
  page.on("requestfailed",r=>failed.push({url:r.url(),error:r.failure()?.errorText}));
  try{
   if(broken)await page.route(origin+primary,async route=>{synthetic.push(route.request().url());await route.abort("failed");});
   assert.equal((await page.goto(origin+prefix+"index.html")).status(),200);
   await page.getByRole("navigation",{name:"Navigation principale"}).getByRole("button",{name:"Sauvegardes",exact:true}).click();
   await page.locator('input[type="file"]').setInputFiles(fixture);
   const dialog=page.getByRole("dialog");
   await dialog.getByRole("button",{name:"Restaurer",exact:true}).click();
   await dialog.waitFor({state:"detached"});
   await page.getByRole("navigation",{name:"Navigation principale"}).getByRole("button",{name:"Parc",exact:true}).click();
   await page.getByRole("link",{name:"CAM01",exact:true}).click();
   await page.locator(".r2-detail-header").getByRole("button",{name:"Administration",exact:true}).click();
   const panel=page.locator(".r2-admin-window:visible");
   await panel.getByText("Administration NetCam",{exact:true}).waitFor();
   const expected=origin+(broken?fallback:primary);
   const response=page.waitForResponse(r=>r.url()===expected);
   await panel.getByRole("button",{name:"Live",exact:true}).click();
   const r=await response;
   assert.equal(r.status(),200);
   assert.equal(r.request().method(),"GET");
   assert.equal(r.headers()["content-type"],broken?"image/svg+xml":"image/webp");
   const img=panel.locator("img.nc-live-scene");
   await img.waitFor();
   await page.waitForFunction(({expected})=>{const el=document.querySelector("img.nc-live-scene");return el?.currentSrc===expected&&el.complete&&el.naturalWidth>0&&el.naturalHeight>0;},{expected});
   const dimensions=await img.evaluate(async el=>{await el.decode();return [el.naturalWidth,el.naturalHeight];});
   assert.ok(dimensions.every(n=>n>0));
   assert.deepEqual(synthetic,broken?[origin+primary]:[]);
   assert.deepEqual(failed.map(x=>x.url),broken?[origin+primary]:[],"Unexpected failed request");
   assert.equal(g.requests.includes(origin+fallback),broken,"SVG must only be requested on fallback");
   assert.deepEqual(bad,[]);
   for(const url of g.requests)if(/^https?:/.test(url))assert.ok(url.startsWith(origin+prefix),"Request outside versioned prefix: "+url);
   g.assertClean();
   records.push({viewport,colorScheme,broken,expected,dimensions,responses,synthetic,failed,status:"OK"});
   console.log("PASS NetCam distribue",viewport.width,colorScheme,broken?"SVG":"WebP");
  }finally{await g.context.close();}
 }
 assert.equal(records.length,8);
}finally{
 if(browser)await browser.close();
 await new Promise(ok=>server.close(ok));
 if(process.env.G7_NETCAM_REPORT)writeFileSync(process.env.G7_NETCAM_REPORT,JSON.stringify(records,null,2));
}
