// G7 fixture preparation and integrity.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {existsSync,mkdirSync,readFileSync,writeFileSync,lstatSync,readlinkSync} from "node:fs";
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
  if(/\.(?:mjs|js|cjs)$/.test(path))execFileSync(process.execPath,["--input-type="+(path.endsWith(".cjs")?"commonjs":"module"),"--check"],{input:bytes,stdio:["pipe","pipe","pipe"]});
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

function verifyReferenceBytes(path){
 const entries=git(["ls-files","--stage","-z"],path).toString("utf8").split("\0").filter(Boolean);
 for(const entry of entries){
  const m=/^(\d+) ([0-9a-f]{40}) 0\t([\s\S]+)$/.exec(entry);
  assert.ok(m,"Invalid pinned reference index entry");
  const [,mode,sha,name]=m,full=join(path,name);
  assert.ok(["100644","100755","120000"].includes(mode));
  const st=lstatSync(full);
  assert.ok(mode==="120000"?st.isSymbolicLink():st.isFile(),name);
  const bytes=mode==="120000"?Buffer.from(readlinkSync(full)):readFileSync(full);
  assert.equal(createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex"),sha,"Pinned reference bytes: "+name);
 }
 return entries.length;
}
function generatedPaths(p){
 return [...Object.keys(accepted).map(n=>join(p.accepted,n)),...["general-v27","convergence-v26","parc-v26","remote-v27"].map(n=>join(p.legacy,n+".json")),join(p.complementary,"05-Wifi-NetCam.json"),p.r210];
}
export async function prepareFixtures(out){
 const paths=fixturePaths(out);
 checkFixtureInputs();
 for(const [name,sha] of Object.entries(accepted)){
  const bytes=read("HEAD","tests/fixtures/v28/"+name);assert.equal(digest(bytes),sha);
  exactWrite(join(paths.accepted,name),bytes);
 }
 const copies=candidateCopies();
 for(const [path,bytes] of copies){exactWrite(join(root,path),bytes);if(/\.(?:mjs|js|cjs)$/.test(path))execFileSync(process.execPath,["--check",join(root,path)],{cwd:root,stdio:"pipe"});}
 if(!existsSync(paths.reference))git(["worktree","add","--detach",paths.reference,reference]);
 assert.equal(git(["rev-parse","HEAD"],paths.reference).toString().trim(),reference);
 assert.equal(git(["config","--get","core.autocrlf"],paths.reference).toString().trim(),"false");
 assert.equal(git(["status","--porcelain","--untracked-files=no"],paths.reference).toString().trim(),"");
 const referenceFiles=verifyReferenceBytes(paths.reference);console.log("Pinned historical files verified:",referenceFiles);
 const historicalNetcam="recette-convergence-generale-v27/prepare-netcam-fixture.mjs";
 const historicalLegacy="tests/generate-legacy-v28.mjs";
 exactWrite(join(paths.reference,historicalNetcam),read(oracle,bk+"non-regression/prepare-netcam-fixture.mjs"));
 exactWrite(join(paths.reference,historicalLegacy),read("HEAD",adaptations+"generate-legacy.mjs"));
 node(join(paths.reference,historicalNetcam),[paths.complementary],paths.reference);
 node(join(paths.reference,historicalLegacy),[paths.legacy],paths.reference);
 const {makeScenario}=await import(pathToFileURL(join(root,"recette-r2-10-burger-king/scenario.js")).href);
 const {createAssembly}=await import(pathToFileURL(join(root,"recette-bibliotheque-profils-v27/v1.0.4/src/assembly-v1.js")).href);
 writeFileSync(paths.r210,JSON.stringify(createAssembly({scenario:makeScenario()}).exportState()));
 const assets=JSON.parse(readFileSync(join(paths.complementary,"05-Wifi-NetCam.json"),"utf8")).assembly.modules.registry.assets;
 assert.ok(assets.some(a=>a.name==="CAM01")&&assets.some(a=>a.name==="CAM02"));
 const evidence={oracle,reference,referenceFiles,candidate:git(["rev-parse","HEAD"]).toString().trim(),
  generated:Object.fromEntries(generatedPaths(paths).map(p=>[relative(out,p),digest(readFileSync(p))])),
  staged:Object.fromEntries([...copies].map(([p,b])=>[p,digest(b)]))};
 writeFileSync(paths.provenance,JSON.stringify(evidence,null,2));
 verifyFixtures(out);
}
export function verifyFixtures(out){
 const p=fixturePaths(out),e=JSON.parse(readFileSync(p.provenance,"utf8"));
 assert.equal(e.oracle,oracle);assert.equal(e.reference,reference);assert.equal(e.candidate,git(["rev-parse","HEAD"]).toString().trim());
 assert.deepEqual(Object.keys(e.generated).sort(),generatedPaths(p).map(path=>relative(out,path)).sort());
 for(const [path,sha] of Object.entries(e.generated))assert.equal(digest(readFileSync(join(out,path))),sha,path);
 for(const [name,sha] of Object.entries(accepted))assert.equal(digest(readFileSync(join(p.accepted,name))),sha,name);
 const copies=candidateCopies();
 assert.deepEqual(Object.keys(e.staged).sort(),[...copies.keys()].sort());
 for(const [path,bytes] of copies){
  assert.equal(e.staged[path],digest(bytes));
  assert.ok(readFileSync(join(root,path)).equals(bytes),"Witness changed: "+path);
 }
 assert.equal(git(["rev-parse","HEAD"],p.reference).toString().trim(),reference);
}

export async function verifyMigration(out,migration){
 verifyFixtures(out);
 const before=JSON.parse(readFileSync(join(fixturePaths(out).accepted,"R2-10-BurgerKing-Avant.json"),"utf8"));
 const {verifyMigration:oracleCheck}=await import(pathToFileURL(join(root,independent,"non-regression/reference.mjs")).href);
 const cases=JSON.parse(readFileSync(join(migration,"recette-nr-migration.json"),"utf8"));
 assert.equal(cases.length,2);
 const expected=["M1-AVANT","M3-WEB-PREPARATION","M3-BASCULE-Saint-Gregoire","M3-BASCULE-Cesson","M3-BASCULE-Republique","M3-MAIL-SERVEUR","M3-VPN-SITES","M3-DHCP-RELAYS","M3-DNS","M3-OUTLOOK-SMTP","M3-PRINT","M3-NOMADE","M3-EXPORT","M3-RESTAURATION"];
 const records={};
 for(const theme of ["light","dark"]){
  const c=cases.find(x=>x.theme===theme);
  assert.equal(c?.id,"MIGRATION-GRAPHIQUE-INTEGRALE");
  assert.equal(c.status,"OK");
  assert.deepEqual(c.evidence.stages,expected);
  for(const name of ["migration-finale","migration-restauree"]){
   const path=join(migration,theme+"-"+name+".json"),bytes=readFileSync(path),raw=JSON.parse(bytes);
   oracleCheck(raw,before);
   const reg=raw.assembly.modules.registry,pc=reg.assets.find(a=>a.name==="BK-PC-Republique");
   assert.ok(pc&&reg.assets.some(a=>a.name==="BK-MFC-Republique"));
   assert.ok(raw.assembly.modules.outlook&&raw.serviceDefinitions.mail);
   assert.ok(raw.serviceDefinitions.mail.outlookClients.some(c=>c.assetId===pc.id),"Outlook client for PC required");
   assert.ok(Object.values(raw.assembly.modules.outlook).some(p=>p.accounts?.some(a=>a.email.toLowerCase()==="republique@bk.test")),"Configured Outlook mailbox required");
   records[theme+"-"+name+".json"]=digest(bytes);
  }
 }
 return records;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [mode,out,migration]=process.argv.slice(2);
 if(mode==="check"){console.log("PASS fixture inputs",checkFixtureInputs().length);}
 else if(mode==="prepare"){assert.ok(out);await prepareFixtures(resolve(out));console.log("PASS historical fixtures prepared");}
 else if(mode==="verify"){verifyFixtures(resolve(out));console.log("PASS fixture integrity");}
 else if(mode==="migration"){console.log(JSON.stringify(await verifyMigration(resolve(out),resolve(migration)),null,2));}
 else throw Error("Unknown fixture command");
}
