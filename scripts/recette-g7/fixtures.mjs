// G7 fixture preparation and integrity.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {existsSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {dirname,join,resolve,relative} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
const root=fileURLToPath(new URL("../../",import.meta.url));
export const oracle="30e382cb76207c97228ae6d54006d6f174640cf9";
export const reference="4ad454fb256a5aeddbf0bc65217732f4ebdb4fa2";
const bk="recette-burger-king-v27/";
const independent="recette-bk-independent/";
const adaptations="tests/recette-v28/";
const accepted={
 "R2-10-BurgerKing-Avant.json":"10951942bf3d322829232dc99be893f76ad4e678c53bf881be2c1d2266b27a77",
 "R2-10-BurgerKing-Apres.json":"f705d481096fce61f2576818ae2844e37121550e289aaf1d1ebeca01edfb007b"
};
export const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
const git=(args,cwd=root)=>execFileSync("git",args,{cwd,maxBuffer:64*1024*1024});
const read=(ref,path)=>git(["show",ref+":"+path]);
function exactWrite(path,bytes){
 mkdirSync(dirname(path),{recursive:true});
 if(existsSync(path))assert.ok(readFileSync(path).equals(bytes),"Refusing to overwrite differing file: "+path);
 else writeFileSync(path,bytes,{flag:"wx"});
}
const list=(ref,prefix)=>git(["ls-tree","-r","--name-only",ref,"--",prefix]).toString("utf8").trim().split(/\r?\n/).filter(Boolean);
function candidateCopies(){
 const map=new Map();
 for(const path of [bk+"recette-native.mjs",bk+"scenario.js",...list(oracle,bk+"non-regression/")]){
  map.set(independent+path.slice(bk.length),read(oracle,path));
 }
 map.set(independent+"recette-chromium.mjs",read("HEAD",adaptations+"bk/recette-chromium.mjs"));
 for(const name of ["ui-driver","corrections","migration","profiles-netcam"])
  map.set(independent+"non-regression/"+name+".mjs",read("HEAD",adaptations+"bk/"+name+".mjs"));
 for(const name of ["product-autonomous","final-service-cases"])
  map.set("tests/recette-v28-"+(name==="product-autonomous"?"product-independent":name)+".mjs",read("HEAD",adaptations+name+".mjs"));
 return map;
}
export function checkFixtureInputs(){
 for(const pin of [oracle,reference])assert.equal(git(["cat-file","-t",pin]).toString().trim(),"commit");
 for(const [name,sha] of Object.entries(accepted))assert.equal(digest(read("HEAD","tests/fixtures/v28/"+name)),sha,name);
 const copies=candidateCopies();
 for(const [path,bytes] of copies){
  assert.ok(bytes.length,path);
  const target=join(root,path);
  if(existsSync(target))assert.ok(readFileSync(target).equals(bytes),"Staged witness differs: "+path);
 }
 for(const path of ["recette-convergence-generale-v27/scenario.js","src/assembly-v1.js","vendor/identity-access-v1/cybernet.json"])assert.ok(read(reference,path).length);
 assert.ok(read(oracle,bk+"non-regression/prepare-netcam-fixture.mjs").length);
 assert.ok(read("HEAD",adaptations+"generate-legacy.mjs").length);
 return [...copies.keys()];
}
export function fixturePaths(out){
 return {accepted:join(out,"bk-accepted"),legacy:join(out,"legacy-v28"),complementary:join(out,"bk-complementaires"),
  r210:join(out,"r2-10.json"),reference:join(out,"reference-v28"),provenance:join(out,"fixture-provenance.json")};
}
function node(script,args,cwd){
 execFileSync(process.execPath,[script,...args],{cwd,stdio:"inherit"});
}
