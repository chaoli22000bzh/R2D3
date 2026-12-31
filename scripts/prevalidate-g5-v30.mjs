// R2D3 V30 M05 — same fail-closed targeted G5 entry point on Windows and Linux.
import assert from "node:assert/strict";
import {spawn,spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {createReadStream,readFileSync,statSync,realpathSync,mkdtempSync,writeFileSync} from "node:fs";
import {resolve,relative,isAbsolute,sep,extname,join} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath} from "node:url";

const root=realpathSync(fileURLToPath(new URL("../",import.meta.url)));
const spec=JSON.parse(readFileSync(join(root,"tests/recette-v30/matrice-g5-paires.json"),"utf8"));
const reportDir=process.env.G7_STEP_REPORT_DIR||mkdtempSync(join(tmpdir(),"r2d3-g5-"));
const git=(...args)=>{
 const r=spawnSync("git",args,{cwd:root,encoding:"utf8",maxBuffer:64*1024*1024});
 if(r.error)throw r.error;
 assert.equal(r.status,0,"git "+args.join(" ")+"\n"+r.stderr);
 return r.stdout.trim();
};
const clean=()=>assert.equal(git("status","--porcelain","--untracked-files=no"),"","Tracked checkout must be clean");
const run=(args,{cwd=root,env={}}={})=>new Promise((resolve,reject)=>{
 console.log("G5 >",process.execPath,...args);
 const child=spawn(process.execPath,args,{cwd,env:{...process.env,...env},stdio:"inherit"});
 child.once("error",reject);
 child.once("close",(code,signal)=>code===0?resolve():reject(Error("G5 failure: "+args.join(" ")+" (code "+code+", signal "+signal+")")));
});
const historical=new Set(["tests/browser-smoke.mjs","tests/browser-storage-v2.mjs","tests/check-lab-v28.py","tests/convergence-a34.mjs",".github/workflows/recette-v28.yml"]);
const pattern="C2[-_]?Lab|identity-source|IDENTITY_ACCESS_SOURCE_ROOT|lab_ref|LAB_SHA|r2d3-source|R2D3_SOURCE_ROOT|CLOUD_TEST_TLS|:8765|http.server 8765";
// Exact, reviewed M00 references; no executable network exemption.
const pinnedComments={
  "src/assembly-app-service-admin-v27.js": "* C2-Lab mail-server (domaine actif, boîtes, paramètres) et CloudCore V1.",
  "src/storage-panel-v29.js": "/* Port du panneau C2-Lab validé le 1/12/2026, sans instance StorageCore locale. */",
  "src/windows-dns-format-v27.js": "/* Formatage historique C2-Lab/shared-ui/v1, sans moteur réseau. */",
  "recette-convergence-generale-v27/v0.1.0/src/assembly-app-service-admin-v27.js": "* C2-Lab mail-server (domaine actif, boîtes, paramètres) et CloudCore V1.",
  "recette-convergence-generale-v27/v0.1.0/src/windows-dns-format-v27.js": "/* Formatage historique C2-Lab/shared-ui/v1, sans moteur réseau. */"
};
// Only the packaged copies of the three reviewed provenance comments.
for(const version of ["30.0.0","30.1.0"]){
 for(const path of ["src/assembly-app-service-admin-v27.js","src/storage-panel-v29.js","src/windows-dns-format-v27.js"]){
  pinnedComments["distribution/portails/"+version+"/"+path]=pinnedComments[path];
 }
}
// 30.2.0 and 30.3.0 retain only these two exact historical comments.
for(const path of ["src/storage-panel-v29.js","src/windows-dns-format-v27.js"]){
 pinnedComments["distribution/portails/30.2.0/"+path]=pinnedComments[path];
 pinnedComments["distribution/portails/30.3.0/"+path]=pinnedComments[path];
}
const legacyManifests=new Set([
 "scripts/portals-distribution-v30-3.json",
 "distribution/portails/30.3.0/manifest.json",
 "scripts/portals-distribution-v30-2.json",
 "distribution/portails/30.2.0/manifest.json",
 "scripts/portals-distribution-v30-1.json",
 "distribution/portails/30.0.0/manifest.json",
 "distribution/portails/30.1.0/manifest.json",
 "adaptations/c2/r2-v1.5/sources/30.1.0/manifest.json"
]);
const historicalTLS={
  "recette-archir-reference-v26/browser.mjs": "const page = await browser.newPage({viewport:{width:1440,height:1000}, ignoreHTTPSErrors:process.env.CLOUD_TEST_TLS === \"1\"});",
  "recette-archir-reference-v26/browser-zoom.mjs": "const page = await browser.newPage({ignoreHTTPSErrors:process.env.CLOUD_TEST_TLS === \"1\"});",
  "recette-archir-reference-v26-convergence/browser.mjs": "const page = await browser.newPage({viewport:{width:1440,height:1000}, ignoreHTTPSErrors:process.env.CLOUD_TEST_TLS === \"1\"});",
  "recette-archir-reference-v26-convergence/browser-zoom.mjs": "const page = await browser.newPage({ignoreHTTPSErrors:process.env.CLOUD_TEST_TLS === \"1\"});"
};
function classify(path,line){
 if(historical.has(path))return "historical; native A3.4 only in required run";
 if(/\.md$/i.test(path))return "documentation";
 if(path==="tests-integration/recette-box-dhcp-persistant.html"&&line==="<p>Page de recette indépendante du laboratoire C2-Lab. Les opérations utilisent le registre R2D3 et le moteur DHCP commun. Chaque demande démarre une nouvelle session moteur sur la même box.</p>")return "reviewed documentary paragraph";
 if(Object.hasOwn(pinnedComments,path)&&line.trim()===pinnedComments[path])return "reviewed provenance comment";
 if(Object.hasOwn(historicalTLS,path)&&line.trim()===historicalTLS[path])return "historical optional TLS; forbidden by G5 environment";
 if(path==="scripts/prevalidate-g5-v30.mjs")return "audit rules";
 if(path==="scripts/recette-g7/preflight.mjs"&&line.trim()==="for(const key of [\"C2_LAB_ROOT\",\"IDENTITY_ACCESS_SOURCE_ROOT\",\"R2D3_SOURCE_ROOT\",\"CLOUD_TEST_TLS\"])assert.ok(!process.env[key],\"Forbidden override: \"+key);")return "G7 rejects forbidden environment overrides";
 if(path==="identity-access-v1/PROVENANCE.json"&&line.includes('"repository"'))return "pinned provenance";
 if(legacyManifests.has(path)&&line.trim()==='"legacyBase": "https://chaoli22000bzh.github.io/C2-Lab/",')return "historical URL mapping";
 if(path==="scripts/portals-distribution-v30.json"&&line.includes('"legacyBase"'))return "historical URL mapping";
 if(path==="tests/recette-v30/browser-network-local-v30.mjs"&&line.trim().startsWith("// Tester leurs styles"))return "comment";
 if(path==="tests/recette-v30/legacy-windows-complements-v30.test.mjs"&&line.trim().startsWith("// M03A"))return "comment";
 if(path==="tests/recette-v30/no-lab-network-negative.mjs")return "synthetic negative witness";
 if(path==="tests/recette-v30/no-lab-network.mjs")return "network guard";
 return "unclassified";
}
function audit(){
 const r=spawnSync("git",["grep","-n","-I","-i","-E",pattern,"--"],{cwd:root,encoding:"utf8",maxBuffer:64*1024*1024});
 if(r.error)throw r.error;
 assert.ok(r.status===0||r.status===1,"git grep: "+r.stderr);
 const hits=r.stdout.split(/\r?\n/).filter(Boolean).map(s=>{
  const m=/^([^:]+):(\d+):(.*)$/.exec(s);
  assert.ok(m,"Unparsed grep line");
  return {path:m[1],line:Number(m[2]),text:m[3],classification:classify(m[1],m[3])};
 });
 writeFileSync(join(reportDir,"g5-static.json"),JSON.stringify({head:git("rev-parse","HEAD"),pattern,hits},null,2)+"\n");
 const bad=hits.filter(h=>h.classification==="unclassified");
 console.log("G5 static reference inventory:",hits.length,"matches;",bad.length,"unclassified; report:",join(reportDir,"g5-static.json"));
 assert.deepEqual(bad,[],"Unclassified historical/external reference: review, do not bypass");
 for(const path of ["tests/browser-smoke.mjs","tests/browser-storage-v2.mjs","tests/check-lab-v28.py","tests/convergence-a34.mjs"])
  assert.equal(git("rev-parse","HEAD:"+path),git("rev-parse",spec.g6Candidate+":"+path),"Historical oracle changed: "+path);
 const workflows=["browser","identity-access-integration","test","mac-oui-node","techniciens-v27-node","techniciens-v27-chromium"];
 for(const name of workflows){
  const content=readFileSync(join(root,".github/workflows/"+name+".yml"),"utf8");
  assert.doesNotMatch(content,new RegExp(pattern,"i"),"Required workflow external reference: "+name);
  assert.doesNotMatch(content,/continue-on-error\s*:\s*true|tests\/(?:browser-smoke\.mjs|browser-storage-v2\.mjs|check-lab-v28\.py)|convergence-a34\.mjs\s+lab\b/,"Old mandatory oracle or ignored failure: "+name);
 }
}
function checkPairs(){
 assert.equal(spec.pairs.length,24);
 assert.equal(new Set(spec.pairs.map(x=>x.path)).size,24);
 assert.equal(spec.pairs.filter(x=>x.contracts.includes("A3.4")).length,19);
 assert.equal(spec.pairs.filter(x=>x.contracts.includes("Storage V2")).length,10);
 const bytes=readFileSync(join(root,"distribution/portails/30.0.0/manifest.json"));
 assert.equal(createHash("sha256").update(bytes).digest("hex"),spec.manifestSha256,"G6 manifest changed");
 const manifest=JSON.parse(bytes);
 assert.equal(manifest.sourceSha,spec.sourceSha);
 assert.equal(manifest.version,"30.0.0");
 const byPath=new Map(manifest.files.map(x=>[x.path,x]));
 // EVO-024 (fa74571c) adds delivery receipts to the live scanner. Keep the
 // immutable G6 source, manifest and distribution checks below for all pairs.
 // EVO-033 B adds optional printing from Explorer, E accepts JPEG and TIFF.
 // Match both ID and path, and require the exact reviewed live revision.
 const scanner=new Map([
  ["PAIR-02",["src/scan-service-v1.js","5553aa89f196e72a1b561ea170c118b05565172d"]],
  ["PAIR-07",["src/smb-scan-client-v1.js","f194168cb0d9d30e7258c2d25cd9e4ccc18fb618"]],
  ["PAIR-17",["src/storage-explorer-ui-v1.js","c99ab4c80c31d41c58feab430d7e53d5bd476a41"]]
 ]);
 for(const p of spec.pairs){
  const live=scanner.get(p.id);
  if(live)assert.equal(p.path,live[0],"EVO-024/033 path: "+p.id);
  assert.equal(git("rev-parse","HEAD:"+p.path),live?live[1]:p.blob,"Candidate source blob: "+p.id);
  scanner.delete(p.id);
  assert.equal(git("rev-parse",spec.sourceSha+":"+p.path),p.blob,"Pinned G6 source blob: "+p.id);
  const distributed=byPath.get(p.path);
  assert.ok(distributed,"Missing G6 pair from public graph: "+p.id);
  assert.equal(distributed.sourceBlob,p.blob,"Distribution provenance: "+p.id);
  if(p.identitySource)assert.equal(git("rev-parse","HEAD:"+p.identitySource),p.blob,"Canonical Identity source: "+p.id);
 }
 assert.equal(scanner.size,0,"Missing EVO-024/033 pairs");
 console.log("PASS G5: 24 distinct sources, 19 A3.4 and 10 Storage checks, pinned local distribution.");
}
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".jpg":"image/jpeg",".jpeg":"image/jpeg",".ico":"image/x-icon",".woff":"font/woff",".woff2":"font/woff2",".txt":"text/plain; charset=utf-8"};
function inside(path){const rel=relative(root,path);return !isAbsolute(rel)&&rel!==".."&&!rel.startsWith(".."+sep);}
function localServer(port){
 const server=createServer((req,res)=>{
  try{
   if(!["GET","HEAD"].includes(req.method))throw Error("method");
   const path=decodeURIComponent(new URL(req.url,"http://127.0.0.1").pathname);
   if(path.split("/").some(part=>part===".."||part.startsWith("."))||path.includes("\\"))throw Error("path");
   let target=realpathSync(resolve(root,"."+path));
   if(!inside(target))throw Error("outside");
   if(statSync(target).isDirectory())target=realpathSync(join(target,"index.html"));
   if(!inside(target)||!statSync(target).isFile())throw Error("file");
   res.writeHead(200,{"content-type":mime[extname(target).toLowerCase()]??"application/octet-stream","cache-control":"no-store","content-length":statSync(target).size});
   if(req.method==="HEAD")return res.end();
   const stream=createReadStream(target);stream.on("error",()=>res.destroy());stream.pipe(res);
  }catch{res.writeHead(404);res.end("Not found");}
 });
 return new Promise((resolve,reject)=>{server.once("error",reject);server.listen(port,"127.0.0.1",()=>resolve(server));});
}
async function close(server){if(!server)return;server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
const v30="tests/recette-v30/";
const nodeTests=async files=>{for(const path of files)await run(["--test",path]);};
let a,b;
try{
 assert.equal(process.versions.node.split(".")[0],"22","Node 22 required");
 for(const key of ["C2_LAB_ROOT","IDENTITY_ACCESS_SOURCE_ROOT","R2D3_SOURCE_ROOT","CLOUD_TEST_TLS"])assert.ok(!process.env[key],"External root/TLS override forbidden: "+key);
 assert.notEqual(process.env.NODE_TLS_REJECT_UNAUTHORIZED,"0","TLS bypass forbidden");
 clean();
 console.log("G5 candidate:",git("rev-parse","HEAD"),"Node",process.version,"reports",reportDir);
 git("merge-base","--is-ancestor",spec.g6Candidate,"HEAD");
 assert.equal(git("cat-file","-t",spec.sourceSha),"commit","Full source history required");
 const playwright=JSON.parse(readFileSync(join(root,"node_modules/playwright/package.json"),"utf8"));
 assert.equal(playwright.version,"1.58.2","Playwright 1.58.2 required");
 const mode=process.argv[2]??"all";
 assert.ok(process.argv.length<=3&&["all","--g7-audit","--g7-pairs"].includes(mode),"Unknown G5 mode");
 if(mode==="--g7-pairs"){checkPairs();}
 else if(mode==="--g7-audit"){audit();}
 else {
 audit();
 // M01: same canonical commands as the dedicated workflow.
 await run(["tests/convergence-a34.mjs","native"]);
 await run(["--test","tests/core.test.mjs","tests/adapter.test.mjs","tests/login-ui.test.mjs"],{cwd:join(root,"identity-access-v1")});
 await run(["scripts/build-demo.mjs"],{cwd:join(root,"identity-access-v1")});
 git("diff","--exit-code","--","identity-access-v1/demo/cybernet-scenario.js");
 await run(["scripts/sync-identity-v1.mjs","--check"]);
 await run(["--test","identity-access-v1/tests/integration-real.mjs","identity-access-v1/tests/r2d3-real-integration.test.mjs"]);
 await run(["--test","tests-integration/identity-access.test.mjs"]);
 // G6: build only from the already accepted immutable source.
 await run(["scripts/audit-portals-distribution-v30.mjs","--output",join(reportDir,"g6-static.json")]);
 await run(["scripts/build-portals-distribution.mjs"]);
 await run(["scripts/build-portals-distribution.mjs","--check"]);
 await run(["scripts/build-portals-distribution.mjs","--check"],{env:{R2D3_DISTRIBUTION_SPEC:"scripts/portals-distribution-v30-2.json"}});
 await run(["tests/recette-v30-2/check.mjs"]);
 await run(["tests/recette-v30-2/browser.mjs"]);
 checkPairs();
 await nodeTests(["tests/assembly-smtp-v1.test.mjs","tests/smb-scan-client-v1.test.mjs","tests/evo024-smb.test.mjs","tests/scan-service-v1.test.mjs","tests/canon.test.mjs","tests/storage-explorer-ui-v1.test.mjs"]);
 await nodeTests([v30+"distribution-integrity-v30.test.mjs",v30+"portals-distribution-v30.test.mjs"]);
 // Targeted pair witnesses only, not npm test / M07.
 const pairNode=[...new Set(spec.pairs.flatMap(p=>p.witnesses).filter(p=>p.startsWith("tests/")&&p.endsWith(".test.mjs")))].sort();
 const smoke=readFileSync(join(root,v30+"smoke-autonomous-v30.mjs"),"utf8");
 await nodeTests(pairNode.filter(p=>!smoke.includes(JSON.stringify(p)))); // already executed by the unchanged G3 launcher below
 await nodeTests([v30+"cabling-profile-parity-v30.test.mjs",v30+"storage-mail-parity-v30.test.mjs",v30+"vpn-services-parity-v30.test.mjs"]);
 // M02 negative, G3 smoke (including M02 Wi-Fi + M03A/B), M04, M06, former R-only oracle.
 await run([v30+"no-lab-network-negative.mjs"]);
 a=await localServer(8766);b=await localServer(3000);
 await run([v30+"smoke-autonomous-v30.mjs"]);
 const product={PRODUCT_URL:"http://127.0.0.1:3000/index.html"};
 await run([v30+"browser-storage-parity-v30.mjs"],{env:product});
 await run([v30+"browser-cloud-outlook-parity-v30.mjs"],{env:{...product,M04_BROWSER_CASE:"all",M04_BROWSER_THEME:"both"}});
 await run(["tests/browser-assembly-park.mjs"]);
 await run(["tests/browser-storage-v29.mjs"],{env:product});
 await run([v30+"browser-portals-distribution-v30.mjs"]);
 clean();
 console.log("PASS G5: all targeted autonomous commands passed; coordinator decision remains required. Reports:",reportDir);
 }
}catch(error){console.error(error);process.exitCode=1;}
finally{await close(b);await close(a);}
