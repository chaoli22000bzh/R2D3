// G7 local servers; no remote fallback, no permissive TLS.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {createReadStream,statSync,realpathSync,appendFileSync} from "node:fs";
import {resolve,relative,isAbsolute,sep,extname,join} from "node:path";
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".jpg":"image/jpeg",".jpeg":"image/jpeg",".ico":"image/x-icon",".woff":"font/woff",".woff2":"font/woff2",".txt":"text/plain; charset=utf-8"};
export async function server(root,port,log){
 const inside=p=>{const r=relative(root,p);return !isAbsolute(r)&&r!==".."&&!r.startsWith(".."+sep);};
 const s=createServer((req,res)=>{
  let status=404;
  res.once("finish",()=>appendFileSync(log,JSON.stringify({time:new Date().toISOString(),port,url:req.url,status})+"\n"));
  try{
   assert.ok(["GET","HEAD"].includes(req.method));
   const path=decodeURIComponent(new URL(req.url,"http://127.0.0.1").pathname);
   assert.ok(!path.split("/").some(part=>part===".."||part.startsWith("."))&&!path.includes("\\"));
   let target=realpathSync(resolve(root,"."+path));assert.ok(inside(target));
   if(statSync(target).isDirectory())target=realpathSync(join(target,"index.html"));
   assert.ok(inside(target)&&statSync(target).isFile());
   status=200;
   res.writeHead(200,{"content-type":mime[extname(target).toLowerCase()]??"application/octet-stream","cache-control":"no-store","content-length":statSync(target).size});
   if(req.method==="HEAD")return res.end();
   const stream=createReadStream(target);stream.on("error",()=>res.destroy());stream.pipe(res);
  }catch{res.writeHead(404);res.end("Not found");}
 });
 await new Promise((ok,fail)=>{s.once("error",fail);s.listen(port,"127.0.0.1",ok);});
 return s;
}
export async function close(s){if(s){s.closeAllConnections();await new Promise(ok=>s.close(ok));}}
