// G6 read-only source audit. Report scanner closure and broader review candidates.
import {execFileSync} from "node:child_process";
import {writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
import {spec,references,resolveDependency} from "./build-portals-distribution.mjs";
const root=fileURLToPath(new URL("../",import.meta.url));
const git=(...args)=>execFileSync("git",args,{cwd:root,maxBuffer:64*1024*1024});
const sha=spec.sourceSha;
if(!/^[a-f0-9]{40}$/.test(sha)||git("rev-parse","--verify",sha+"^{commit}").toString().trim()!==sha)throw Error("Exact source SHA unavailable");
const tree=new Map();
for(const row of git("ls-tree","-r","-z",sha).toString("utf8").split("\0").filter(Boolean)){
 const i=row.indexOf("\t"),[mode,type,blob]=row.slice(0,i).split(" ");
 tree.set(row.slice(i+1),{mode,type,blob});
}
const roots=[...new Set([...Object.values(spec.entrypoints).map(x=>x.path),...Object.keys(spec.api),...spec.resources,...Object.values(spec.mapping),...Object.values(spec.mappingR2D3??{})])].sort();
const queue=[...roots],seen=new Set(),files=[],edges=[],errors=[],review=[];
for(let i=0;i<queue.length;i++){
 const path=queue[i];if(seen.has(path))continue;seen.add(path);
 const entry=tree.get(path);
 if(!entry||entry.type!=="blob"||!["100644","100755"].includes(entry.mode)){errors.push({path,kind:"missing-or-nonregular"});continue;}
 let bytes;try{bytes=git("cat-file","blob",entry.blob);}catch(e){errors.push({path,kind:"read",message:e.message});continue;}
 files.push({path,blob:entry.blob,size:bytes.length});
 if(!/\.(?:m?js|html|css|svg|json)$/i.test(path))continue;
 if(path==="vendor/quill/quill.js"){review.push({path,kind:"opaque-vendor-bundle",note:"Browser guard required; scanner treats Quill as opaque."});continue;}
 const source=bytes.toString("utf8");
 // Broad inventory for human review, not an automatic claim that all matches load files.
 // Include SVG, JSON and runtime-generated markup. Preserve line number and full match.
 const pattern=/\b(?:new\s+URL\s*\(|(?:fetch|import|Worker|SharedWorker|importScripts|open|setAttribute)\s*\(|(?:src|href|srcset|poster|action|data|backgroundImage|location)\s*[:=]|(?:url|image-set)\s*\(|@import\b|importmap\b|(?:import|export)\s+|(?:https?:\/\/|\.\.\/|\.\/)[^\s"'<>]*)/gi;
 for(const [index,line] of source.split(/\r?\n/).entries()){
  for(const m of line.matchAll(pattern))review.push({path,line:index+1,column:m.index+1,match:m[0],excerpt:line.slice(Math.max(0,m.index-50),m.index+180)});
 }
 if(!/\.(?:m?js|html|css)$/.test(path))continue;
 let refs;try{refs=references(path,source);}catch(e){errors.push({path,kind:"scanner",message:e.message});continue;}
 for(const [reference,options] of refs){
  try{
   const to=resolveDependency(path,reference,options);
   edges.push({from:path,reference,to});
   if(to!==null&&!seen.has(to))queue.push(to);
  }catch(e){errors.push({path,reference,kind:"resolution",message:e.message});}
 }
}
const report={schema:"r2d3-g6-static-audit-v1",sourceSha:sha,roots,counts:{roots:roots.length,files:files.length,edges:edges.length,review:review.length,errors:errors.length},scannerClosure:errors.length===0,limitations:["Scanner closure only; runtime-generated resources, inline markup, opaque vendor code, URL semantics and every review match require human/runtime verification.","When a scanner call throws, its file is inventoried but its outgoing edges are incomplete."],files,edges,errors,review};
const args=process.argv.slice(2);
if(args.length!==2||args[0]!=="--output"||!args[1])throw Error("Usage: node scripts/audit-portals-distribution-v30.mjs --output <report.json>");
const output=resolve(args[1]);writeFileSync(output,JSON.stringify(report,null,2)+"\n","utf8");
console.log(JSON.stringify({output,...report.counts,scannerClosure:report.scannerClosure}));
if(errors.length){for(const e of errors)console.error(JSON.stringify(e));process.exitCode=1;}
