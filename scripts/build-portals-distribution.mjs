// V30 M06 - immutable, deterministic candidate from an exact Git source commit.
// No npm dependency, no network, no writes into canonical sources.
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {existsSync,readFileSync,readdirSync,lstatSync,mkdirSync,writeFileSync,mkdtempSync,renameSync,rmSync} from "node:fs";
import {resolve,dirname,join,posix} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
const root=fileURLToPath(new URL("../",import.meta.url));
const specPath=process.env.R2D3_DISTRIBUTION_SPEC;
export const spec=JSON.parse(readFileSync(specPath?resolve(root,specPath):new URL("./portals-distribution-v30.json",import.meta.url),"utf8"));
const sha256=bytes=>createHash("sha256").update(bytes).digest("hex");
const git=(...args)=>execFileSync("git",args,{cwd:root,maxBuffer:64*1024*1024});
const sorted=a=>[...a].sort((a,b)=>a<b?-1:a>b?1:0);
const serial=obj=>Buffer.from(JSON.stringify(obj,null,2)+"\n","utf8");
const check=(condition,message)=>{if(!condition)throw Error(message);};
const versionOK=v=>/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(v);
function safePath(p){
 check(typeof p==="string"&&p.length>0&&p.split("/").every(x=>x&&x!=="."&&x!==".."&&!x.includes("\\")&&!/[\0?#]/.test(x)),"Invalid path: "+p);
 return p;
}
export function resolveDependency(from,reference,{bare=false,document=false}={}){
 const raw=reference.trim();
 if(!raw||raw.startsWith("#")||raw.startsWith("data:")||raw.startsWith("blob:"))return null;
 check(!/^(?:[a-z][a-z0-9+.-]*:|\/)/i.test(raw),"External/rooted dependency in "+from+": "+raw);
 check(bare||raw.startsWith("./")||raw.startsWith("../"),"Bare module specifier in "+from+": "+raw);
 const clean=raw.split(/[?#]/,1)[0];
 check(clean&&!clean.includes("%"),"Unsupported dependency path: "+raw);
 return safePath(posix.normalize(posix.join(document?"":posix.dirname(from),clean)));
}
// A member call (including optional chaining) is not an ESM import.
// Inspect the accessor before the keyword, not its argument or receiver name.
function isMemberImport(source,index){
 const prefix=source.slice(0,index);
 const accessor=/(?<!\.\.)\.(?:\s|\/\*(?:[^*]|\*(?!\/))*\*\/)*$/.exec(prefix);
 if(!accessor)return false;
 const line=prefix.slice(Math.max(prefix.lastIndexOf("\n",accessor.index-1),prefix.lastIndexOf("\r",accessor.index-1))+1,accessor.index);
 // A dot in a preceding line comment or a decimal literal followed by
 // an ASI boundary is not a property accessor. Stay conservative.
 if(/[\r\n]/.test(accessor[0])&&line.includes("//"))return false;
 if(/[\r\n]/.test(accessor[0])&&/(?:^|[^\w$.])\d[\d_]*$/.test(line))return false;
 return true;
}
export function references(path,source){
 const refs=[];
 const add=(value,options)=>{if(value)refs.push([value,options]);};
 const js=/\.(?:m?js)$/.test(path),html=/\.html$/.test(path),css=/\.css$/.test(path);
 if(js&&path!=="vendor/quill/quill.js"){
  // Static ESM declarations, literal dynamic imports and module-relative resources.
  for(const m of source.matchAll(/(?:^|[\n;])\s*import\s+(?:(?:[\w$*,{}\s]+?)\s+from\s*)?(['"])([^'"\r\n]+)\1/gm))add(m[2]);
  for(const m of source.matchAll(/(?:^|[\n;])\s*export\s+(?:\*\s*(?:as\s+\w+\s*)?|\{[^}]*\})\s+from\s*(['"])([^'"\r\n]+)\1/gm))add(m[2]);
  for(const m of source.matchAll(/\bimport\s*\(\s*(['"])([^'"\r\n]+)\1\s*\)/g))if(!isMemberImport(source,m.index))add(m[2]);
  for(const m of source.matchAll(/\bnew\s+URL\s*\(\s*(['"])([^'"\r\n]+)\1\s*,\s*import\.meta\.url\s*\)/g))add(m[2],{bare:true});
  // Classic worker or fetch with a literal document-relative URL.
  // Browser actions using simulated user-entered network names are not imports.
  for(const m of source.matchAll(/\b(?:fetch|Worker|SharedWorker|importScripts)\s*\(\s*(['"])([^'"\r\n]+)\1/g))add(m[2],{bare:true,document:true});
  // No hidden dynamic ESM graph: require a literal specifier.
  for(const m of source.matchAll(/\bimport\s*\(\s*([^'"\s][^\r\n)]*)/g))if(!isMemberImport(source,m.index))throw Error("Non-literal dynamic import in "+path+": "+m[1]);
 }
 if(html){
  for(const m of source.matchAll(/<(script|link|iframe|img|source|video|audio)\b[^>]*?\b(?:src|href)\s*=\s*(['"])([^'"]+)\2/gi))add(m[3],{bare:true});
  for(const m of source.matchAll(/<script\b[^>]*\btype\s*=\s*['"]importmap['"][^>]*>([\s\S]*?)<\/script>/gi)){
   const map=JSON.parse(m[1]);
   check(!map.scopes||Object.keys(map.scopes).length===0,"Unreviewed scoped import map in "+path);
   for(const v of Object.values(map.imports??{}))add(v,{bare:true});
  }
 }
 if(html){
  // JavaScript URL() is not the CSS url() function. Scan inline executable
  // scripts using JS rules (including literal imports and resource loads).
  for(const m of source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
   const type=m[1].match(/\btype\s*=\s*(['"])(.*?)\1/i)?.[2]?.toLowerCase();
   if(type&&type!=="module"&&!/^(?:text|application)\/(?:java|ecma)script$/.test(type))continue;
   for(const [value,options] of references(path+".js",m[2])){
    // The base for a document-relative call inside an inline script is
    // the containing HTML document, not the distribution root.
    add(value,options?.document?{...options,document:false}:options);
   }
  }
 }
 if(css||html){
  const cssSource=html?source.replace(/(<script\b[^>]*>)[\s\S]*?(<\/script\s*>)/gi,"$1$2"):source;
  for(const m of cssSource.matchAll(/url\(\s*(?:['"]([^'"]+)['"]|([^)\s]+))\s*\)/gi))add(m[1]??m[2],{bare:true});
  for(const m of cssSource.matchAll(/@import\s+['"]([^'"]+)['"]/gi))add(m[1],{bare:true});
 }
 return refs;
}
export function collectGraph(roots,read){
 const bytes=new Map(),edges=[];
 const queue=sorted(new Set(roots));
 for(let i=0;i<queue.length;i++){
  const path=safePath(queue[i]);if(bytes.has(path))continue;
  const entry=read(path);
  check(entry&&Buffer.isBuffer(entry.bytes),"Missing source/import: "+path);
  bytes.set(path,entry);
  if(!/\.(?:m?js|html|css)$/.test(path))continue;
  for(const [reference,options] of references(path,entry.bytes.toString("utf8"))){
   const dep=resolveDependency(path,reference,options);
   if(dep===null)continue;
   edges.push({from:path,reference,to:dep});
   if(!bytes.has(dep))queue.push(dep);
  }
 }
 return {bytes,edges:edges.sort((a,b)=>{const x=a.from+"\0"+a.reference+"\0"+a.to,y=b.from+"\0"+b.reference+"\0"+b.to;return x<y?-1:x>y?1:0;})};
}
function sourceReader(sourceSha){
 check(/^[0-9a-f]{40}$/.test(sourceSha),"Exact source SHA required");
 check(git("rev-parse","--verify",sourceSha+"^{commit}").toString().trim()===sourceSha,"Source commit not available");
 const tree=new Map();
 for(const entry of git("ls-tree","-r","-z",sourceSha).toString("utf8").split("\0").filter(Boolean)){
  const [meta,path]=entry.split("\t"),[mode,type,blob]=meta.split(" ");
  if(type==="blob")tree.set(path,{mode,blob});
 }
 return path=>{
  const e=tree.get(path);if(!e)return null;
  check(e.mode==="100644"||e.mode==="100755","Non-regular source "+path);
  return {blob:e.blob,bytes:git("cat-file","blob",e.blob)};
 };
}
// Expose the reviewed UI through the same module URLs for direct imports and HTML.
function publicSources(read){
 if(!spec.sources)return read;
 return path=>{
  const sourcePath=spec.sources[path]??path;
  const entry=read(sourcePath);
  if(!entry)return null;
  let bytes=entry.bytes;
  if(path==="index.html"){
   let html=bytes.toString("utf8");
   for(const extra of Object.values(spec.appendStyles??{})){
    html=html.split("\n").filter(line=>!line.includes('href="./'+extra+'?')).join("\n");
   }
   for(const [from,to] of Object.entries(spec.entryAliases??{}))html=html.replaceAll("./"+safePath(from),"./"+safePath(to));
   for(const [to,from] of Object.entries(spec.sources))html=html.replaceAll("./"+from,"./"+to);
   html=html.replace('title="Essai des prises de câblage">V29.13 RC4','title="Distribution publique">V'+spec.version);
   check(!html.includes("./essai-")&&html.includes(">V"+spec.version+"<"),"Unresolved release entry");
   bytes=Buffer.from(html);
  }else if(sourcePath!==path&&path.endsWith(".js")){
   const html=bytes.toString("utf8").replaceAll("../src/","./").replaceAll("../assembly-park-demo/shared/","./");
   bytes=Buffer.from(html);
  }
  const extra=spec.appendStyles?.[path];
  if(extra){
   const style=read(extra);
   check(style && !references(extra,style.bytes.toString("utf8")).length,"Unsafe CSS relocation "+extra);
   bytes=Buffer.concat([bytes,Buffer.from("\n"),style.bytes]);
   return {...entry,bytes,sourcePath,appended:{path:extra,blob:style.blob}};
  }
  return {...entry,bytes,sourcePath};
 };
}
export function expectedDistribution(){
 check(versionOK(spec.version),"Invalid distribution version");
 const read=publicSources(sourceReader(spec.sourceSha));
 const roots=[...Object.values(spec.entrypoints).map(x=>x.path),...Object.keys(spec.api),...spec.resources,...Object.values(spec.mapping),...Object.values(spec.mappingR2D3??{})];
 const {bytes,edges}=collectGraph(roots,read);
 const result=new Map(),files=[];
 for(const path of sorted(bytes.keys())){
  const entry=bytes.get(path);result.set(path,entry.bytes);
  files.push({path,sourcePath:entry.sourcePath??path,sourceBlob:entry.blob,appended:entry.appended,sha256:sha256(entry.bytes),size:entry.bytes.length});
 }
 // ESM metadata is generated, not a second runtime source.
 const pkg=serial({name:"r2d3-portals-distribution",version:spec.version,private:true,type:"module"});
 result.set("package.json",pkg);files.push({path:"package.json",generated:true,sha256:sha256(pkg),size:pkg.length});
 files.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
 const manifest=serial({schema:spec.schema,version:spec.version,sourceSha:spec.sourceSha,
  sourceDate:spec.sources?new Date(git("show","-s","--format=%cI",spec.sourceSha).toString().trim()).toISOString():git("show","-s","--format=%cI",spec.sourceSha).toString().trim(),
  entrypoints:spec.entrypoints,api:spec.api,resources:spec.resources,licenses:spec.licenses,
  compatibility:spec.compatibility,legacyBase:spec.legacyBase,proposedBase:spec.proposedBase,mapping:spec.mapping,legacyR2D3Base:spec.legacyR2D3Base,mappingR2D3:spec.mappingR2D3,files,imports:edges});
 result.set("manifest.json",manifest);
 return result;
}
function walk(dir,base=""){
 const found=[];
 for(const name of sorted(readdirSync(dir))){
  const path=base?base+"/"+name:name,absolute=join(dir,name),s=lstatSync(absolute);
  check(!s.isSymbolicLink(),"Symlink in distribution: "+path);
  if(s.isDirectory())found.push(...walk(absolute,path));else{
   check(s.isFile(),"Non-regular output: "+path);found.push(path);
  }
 }
 return found;
}
export function checkDistribution(output,expected){
 check(existsSync(output)&&lstatSync(output).isDirectory()&&!lstatSync(output).isSymbolicLink(),"Missing distribution directory");
 const actual=sorted(walk(output)),wanted=sorted(expected.keys());
 check(JSON.stringify(actual)===JSON.stringify(wanted),"Missing or extra output files: "+JSON.stringify({missing:wanted.filter(p=>!actual.includes(p)),extra:actual.filter(p=>!wanted.includes(p))}));
 for(const path of wanted)check(readFileSync(join(output,path)).equals(expected.get(path)),"Content/integrity mismatch: "+path);
 return sha256(expected.get("manifest.json"));
}
function main(){
 let checkOnly=false,output=resolve(root,"distribution/portails",spec.version);
 for(let i=2;i<process.argv.length;i++){
  const arg=process.argv[i];
  if(arg==="--check")checkOnly=true;
  else if(arg==="--output"){check(process.argv[i+1],"--output requires a path");output=resolve(process.argv[++i]);}
  else throw Error("Unknown argument "+arg);
 }
 check(output.endsWith("/"+spec.version)||output.endsWith("\\"+spec.version),"Output directory must end with exact version "+spec.version);
 const expected=expectedDistribution();
 if(!checkOnly&&!existsSync(output)){
  mkdirSync(dirname(output),{recursive:true});
  const tmp=mkdtempSync(join(dirname(output),".r2d3-build-"));
  try{
   for(const [path,bytes] of expected){const target=join(tmp,path);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,bytes);}
   checkDistribution(tmp,expected);
   renameSync(tmp,output);
  }finally{if(existsSync(tmp))rmSync(tmp,{recursive:true,force:true});}
 }
 // No replacement of an existing release; if different, choose a new version.
 const digest=checkDistribution(output,expected);
 console.log(JSON.stringify({version:spec.version,sourceSha:spec.sourceSha,files:expected.size-1,manifestSha256:digest,output,check:checkOnly}));
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main();
