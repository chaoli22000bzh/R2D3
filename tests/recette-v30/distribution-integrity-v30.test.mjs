// G6: the generated version is never modified. Negative tests work on a temp copy.
import test from "node:test";
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdtempSync,cpSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {collectGraph,resolveDependency,spec} from "../../scripts/build-portals-distribution.mjs";
const script=fileURLToPath(new URL("../../scripts/build-portals-distribution.mjs",import.meta.url));
const original=fileURLToPath(new URL("../../distribution/portails/"+spec.version+"/",import.meta.url));
const run=(output,...args)=>spawnSync(process.execPath,[script,"--output",output,...args],{encoding:"utf8"});
test("G6 : reproduction octet par octet et refus des altérations",()=>{
 const dir=mkdtempSync(join(tmpdir(),"r2d3-g6-"));
 const output=join(dir,spec.version),path=join(output,"src/r2d3-core.js"),manifest=join(output,"manifest.json");
 try{
  execFileSync(process.execPath,[script,"--output",output],{stdio:"pipe"});
  assert.deepEqual(readFileSync(manifest),readFileSync(join(original,"manifest.json")));
  assert.equal(run(output,"--check").status,0);
  const bytes=readFileSync(path),before=readFileSync(manifest);
  const mutated=Buffer.from(bytes);mutated[0]^=1;writeFileSync(path,mutated);
  assert.notEqual(run(output,"--check").status,0,"octet modifié");
  assert.notEqual(run(output).status,0,"une version existante ne doit pas être écrasée");
  assert.deepEqual(readFileSync(path),mutated);
  writeFileSync(path,bytes);
  rmSync(path);assert.notEqual(run(output,"--check").status,0,"import absent");writeFileSync(path,bytes);
  const m=JSON.parse(before);m.version="99.0.0";writeFileSync(manifest,JSON.stringify(m));
  assert.notEqual(run(output,"--check").status,0,"version incohérente");writeFileSync(manifest,before);
  writeFileSync(join(output,"unexpected.js"),"");assert.notEqual(run(output,"--check").status,0,"fichier étranger");rmSync(join(output,"unexpected.js"));
  assert.equal(run(output,"--check").status,0);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test("G6 : graphe non résolu, dynamique non littéral ou externe refusés",()=>{
 const fixture=source=>p=>p==="entry.js"?{bytes:Buffer.from(source),blob:"fixture"}:null;
 assert.throws(()=>collectGraph(["entry.js"],fixture('import {x} from "./absent.js";')),/Missing source\/import/);
 assert.throws(()=>collectGraph(["entry.js"],fixture('export {x} from "./absent.js";')),/Missing source\/import/);
 assert.throws(()=>collectGraph(["entry.js"],fixture('import("./absent.js");')),/Missing source\/import/);
 assert.throws(()=>collectGraph(["entry.js"],fixture('import(variable);')),/Non-literal/);
 assert.throws(()=>resolveDependency("src/x.js","https://example.invalid/x.js"),/External/);
 assert.throws(()=>resolveDependency("src/x.js","../../escape.js"),/Invalid path/);
 assert.equal(resolveDependency("src/x.js","./a.js?v=1"),"src/a.js");
});
