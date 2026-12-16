import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {readFileSync,readdirSync,lstatSync,existsSync,readlinkSync,realpathSync} from "node:fs";
import {join,resolve,relative,isAbsolute,sep} from "node:path";
import {chromium} from "playwright";
import {checkFixtureInputs,digest} from "./fixtures.mjs";
const git=(root,...args)=>execFileSync("git",args,{cwd:root,maxBuffer:64*1024*1024});
export function trackedClean(root){
 assert.equal(git(root,"status","--porcelain","--untracked-files=no").toString().trim(),"","Tracked checkout must be clean");
}
export function binaryTree(root){
 const entries=git(root,"ls-files","--stage","-z").toString("utf8").split("\0").filter(Boolean);
 for(const entry of entries){
  const m=/^(\d+) ([0-9a-f]{40}) 0\t([\s\S]+)$/.exec(entry);
  assert.ok(m,"Unmerged or unexpected index entry: "+entry);
  const [,mode,sha,path]=m,full=join(root,path);
  assert.ok(["100644","100755","120000"].includes(mode),"Unexpected tracked mode: "+mode);
  const st=lstatSync(full);
  const data=mode==="120000"?Buffer.from(readlinkSync(full)):readFileSync(full);
  assert.ok(mode==="120000"?st.isSymbolicLink():st.isFile(),"Tracked file type: "+path);
  const actual=createHash("sha1").update("blob "+data.length+"\0").update(data).digest("hex");
  assert.equal(actual,sha,"Binary mismatch (checkout/CRLF): "+path);
 }
 return entries.length;
}
export function distributionIntegrity(root){
 const dir=join(root,"distribution","portails","30.0.0"),bytes=readFileSync(join(dir,"manifest.json"));
 const sha=digest(bytes);
 assert.equal(sha,"aa069630b3cb6d74086fc7aa5c68f5b648892b27386074f7ea11dd235b5d34c1");
 const manifest=JSON.parse(bytes);
 assert.equal(manifest.sourceSha,"686addde327f92bbcd7418b1ae0fe940b7c3b04d");
 assert.equal(manifest.version,"30.0.0");assert.equal(manifest.files.length,236);
 const actual=[];
 function walk(d){for(const item of readdirSync(d,{withFileTypes:true})){
  const p=join(d,item.name);
  if(item.isDirectory())walk(p);else{assert.ok(item.isFile(),"Unexpected distribution entry: "+p);actual.push(relative(dir,p).split(sep).join("/"));}
 }}
 walk(dir);
 assert.deepEqual(actual.sort(),["manifest.json",...manifest.files.map(f=>f.path)].sort());
 for(const file of manifest.files){
  const data=readFileSync(join(dir,file.path));assert.equal(data.length,file.size,file.path);assert.equal(digest(data),file.sha256,file.path);
 }
 return sha;
}
export function environment(root,expected){
 assert.match(expected,/^[0-9a-f]{40}$/,"Exact candidate SHA required");
 assert.equal(git(root,"rev-parse","HEAD").toString().trim(),expected);
 git(root,"merge-base","--is-ancestor","a087177214885aac40ba61a96e96317efab67995",expected);
 assert.equal(git(root,"config","--local","--get","core.autocrlf").toString().trim(),"false","Local core.autocrlf=false required");
 assert.equal(git(root,"config","--get","core.autocrlf").toString().trim(),"false","Effective core.autocrlf=false required");
 assert.equal(process.versions.node.split(".")[0],"22");
 for(const key of ["C2_LAB_ROOT","IDENTITY_ACCESS_SOURCE_ROOT","R2D3_SOURCE_ROOT","CLOUD_TEST_TLS"])assert.ok(!process.env[key],"Forbidden override: "+key);
 assert.notEqual(process.env.NODE_TLS_REJECT_UNAUTHORIZED,"0");
 assert.ok(!process.env.NODE_OPTIONS,"External NODE_OPTIONS forbidden");
 trackedClean(root);
 const files=binaryTree(root);
 const pw=JSON.parse(readFileSync(join(root,"node_modules","playwright","package.json"),"utf8"));
 assert.equal(pw.version,"1.58.2");
 const executable=realpathSync(chromium.executablePath());assert.ok(lstatSync(executable).isFile());
 const spec=JSON.parse(readFileSync(join(root,"package.json"),"utf8"));
 assert.equal(spec.scripts.test,"node --test tests/*.test.mjs");
 const staged=checkFixtureInputs();
 return {head:expected,node:process.version,playwright:pw.version,chromiumPath:executable,chromiumSha256:digest(readFileSync(executable)),files,staged};
}
export function checkCommands(root,jobs,staged){
 const generated=new Set(staged.map(p=>resolve(root,p)));
 const paths=new Set(readdirSync(join(root,"tests")).filter(n=>n.endsWith(".test.mjs")).map(n=>join(root,"tests",n)));
 for(const job of jobs)for(const arg of job.args){
  if(typeof arg!=="string"||! /\.(?:mjs|cjs|js)$/.test(arg))continue;
  const path=resolve(job.cwd,arg);
  if(!generated.has(path)||existsSync(path))paths.add(path);
 }
 for(const name of ["guard-preload.mjs","guard-probe.mjs","fixtures.mjs","jobs.mjs","preflight.mjs","run.mjs","product-entry.mjs"])
  paths.add(join(root,"scripts","recette-g7",name));
 for(const path of paths){
  assert.ok(existsSync(path),"Missing command: "+path);
  execFileSync(process.execPath,["--check",path],{cwd:root,stdio:"pipe"});
 }
 return paths.size;
}
