// G6: the generated version is never modified. Negative tests work on a temp copy.
import test from "node:test";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdtempSync,cpSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {collectGraph,resolveDependency,references,spec} from "../../scripts/build-portals-distribution.mjs";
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

test("G6 : CSS Android local et SVG original conserve a l'identique",()=>{
 const cssPath="src/android-c2.css", asset="src/assets/sophie-tour-eiffel.svg";
 const css=readFileSync(join(original,cssPath),"utf8");
 assert.ok(css.includes('url("./assets/sophie-tour-eiffel.svg") center/contain no-repeat!important'));
 assert.ok(!css.includes("../../tps/D3-01/"));
 const manifest=JSON.parse(readFileSync(join(original,"manifest.json"),"utf8"));
 assert.ok(manifest.imports.some(edge=>edge.from===cssPath&&edge.to===asset));
 const entry=manifest.files.find(file=>file.path===asset);
 assert.ok(entry,"SVG present dans le manifeste");
 assert.equal(entry.sourceBlob,"420bf1a8a65d06b8811aaf60e0f96003e98473b6");
 const bytes=readFileSync(join(original,asset));
 const blob=createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
 assert.equal(blob,entry.sourceBlob,"octets SVG historiques");
});
test("G6 : HTML separe JavaScript URL et CSS url sans perdre les dependances",()=>{
 const html='<!doctype html><style>.photo{background:URL("./photo.svg")}</style>'+
 '<script>const parentOrigin=new URL(document.referrer).origin;</script>'+
 '<script type="module">import "./local.js"; fetch("./data.json");</script>'+
 '<img src="./logo.svg">';
 const found=references("nested/page.html",html).map(([v,o])=>resolveDependency("nested/page.html",v,o));
 assert.ok(!found.includes("nested/document.referrer"));
 for(const p of ["photo.svg","local.js","data.json","logo.svg"])assert.ok(found.includes("nested/"+p),p);
 assert.throws(()=>collectGraph(["entry.html"],p=>p==="entry.html"?{bytes:Buffer.from('<style>x{background:url("https://example.invalid/x.svg")}</style>'),blob:"fixture"}:null),/External/);
 assert.throws(()=>collectGraph(["entry.html"],p=>p==="entry.html"?{bytes:Buffer.from('<script type="module">import("https://example.invalid/x.js");</script>'),blob:"fixture"}:null),/External/);
 assert.throws(()=>collectGraph(["entry.html"],p=>p==="entry.html"?{bytes:Buffer.from('<script type="module">import(variable);</script>'),blob:"fixture"}:null),/Non-literal/);
 const teamviewer=readFileSync(join(original,"vendor/teamviewer-v1/teamviewer.html"),"utf8");
 assert.ok(teamviewer.includes("new URL(document.referrer)"));
 assert.ok(!references("vendor/teamviewer-v1/teamviewer.html",teamviewer).some(([v])=>v==="document.referrer"));
});

test("G6 : appels de methode import distincts des imports ESM",()=>{
 const source=[
  'import "./side-effect.js";',
  'import {x} from "./static.js";',
  'export {x} from "./reexport.js";',
  'const Delta = Quill.import("delta");',
  'other.import(name); other?.import("https://example.invalid/method");',
  'other. import("./not-a-module.js"); other./* comment */import(name);',
  'other.\nimport(name);',
  'const url="https://example.invalid"; other.import(name);',
  'const modules = [...import("./spread.js")];',
  '// A comment ending with a dot.\nimport("./after-comment.js");',
  '1.\nimport("./after-number.js");',
  'import("./dynamic.js");'
 ].join("\n");
 const expected=["./side-effect.js","./static.js","./reexport.js","./spread.js","./after-comment.js","./after-number.js","./dynamic.js"];
 assert.deepEqual(references("src/fixture.js",source).map(([v])=>v),expected);
 const files=new Map([["src/fixture.js",source],...expected.map(v=>["src/"+v.slice(2),""])]);
 const graph=collectGraph(["src/fixture.js"],p=>files.has(p)?{bytes:Buffer.from(files.get(p)),blob:"fixture"}:null);
 assert.deepEqual([...graph.bytes.keys()].sort(),[...files.keys()].sort());
 assert.equal(graph.edges.length,expected.length);
 const entry=code=>p=>p==="entry.js"?{bytes:Buffer.from(code),blob:"fixture"}:null;
 for(const [code,error] of [
  ['import("./absent.js");',/Missing source\/import/],
  ['import("https://example.invalid/module.js");',/External/],
  ['import("delta");',/Bare module specifier/],
  ['import(variable);',/Non-literal/]
 ])assert.throws(()=>collectGraph(["entry.js"],entry('Quill.import("delta"); other.import(variable); '+code)),error);
 const inline='<script type="module">Quill.import("delta"); other.import(variable); import("./real.js");</script>';
 assert.deepEqual(references("nested/page.html",inline).map(([v])=>v),["./real.js"]);
});
test("G6 : le vrai c2-editor conserve ses imports ESM mais pas Quill.import",()=>{
 const path="src/c2-editor-v1.js";
 const source=readFileSync(join(original,path),"utf8");
 assert.ok(source.includes('Quill.import("delta")'));
 const found=references(path,source).map(([v])=>v);
 assert.ok(found.includes("./c2-modal-v1.js?v=1.0.0"));
 assert.ok(found.includes("./c2-editor-delta-v1.js"));
 assert.ok(!found.includes("delta"));
 const manifest=JSON.parse(readFileSync(join(original,"manifest.json"),"utf8"));
 assert.ok(!manifest.imports.some(edge=>edge.from===path&&edge.reference==="delta"));
 for(const to of ["src/c2-modal-v1.js","src/c2-editor-delta-v1.js"])assert.ok(manifest.imports.some(edge=>edge.from===path&&edge.to===to),to);
});
