// Distribution Identity Access V30 : la source canonique est identity-access-v1/.
// Aucune empreinte n'est recalculée pour accepter une nouvelle provenance.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";

const defaultRoot=fileURLToPath(new URL("../",import.meta.url));
const manifestBlob="dcf76a564fa53fea05128d3a0de588b4f5592ede";
const gitBlob=bytes=>createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");

function pinnedSources(root){
 const source=join(root,"identity-access-v1");
 const raw=readFileSync(join(source,"PROVENANCE.json"));
 assert.equal(gitBlob(raw),manifestBlob,"Manifeste Identity non autorisé");
 const manifest=JSON.parse(raw.toString("utf8"));
 for(const f of manifest.files){
  const bytes=readFileSync(join(source,f.path));
  assert.equal(gitBlob(bytes),f.localBlob,"Source Identity non autorisée : "+f.path);
 }
 return manifest.distribution.map(f=>{
  const bytes=readFileSync(join(source,f.source));
  assert.equal(gitBlob(bytes),f.gitBlob,"Provenance distribution Identity : "+f.source);
  return {name:f.target,bytes};
 });
}

export function syncIdentity({root=defaultRoot,check=false}={}){
 const entries=pinnedSources(root); // avant toute écriture
 const vendor=join(root,"vendor","identity-access-v1");
 const allowed=new Set(entries.map(f=>f.name));
 if(existsSync(vendor)){
  for(const entry of readdirSync(vendor,{withFileTypes:true}))
   assert.ok(entry.isFile()&&allowed.has(entry.name),"Fichier vendor Identity non prévu : "+entry.name);
 }else if(!check)mkdirSync(vendor,{recursive:true});
 for(const {name,bytes} of entries){
  const path=join(vendor,name);
  if(!check&&(!existsSync(path)||!readFileSync(path).equals(bytes)))writeFileSync(path,bytes);
  assert.ok(readFileSync(path).equals(bytes),"Divergence binaire Identity : "+name);
 }
 return entries.length;
}

export function testNegativeControls(root=defaultRoot){
 const tmp=mkdtempSync(join(tmpdir(),"r2d3-identity-v30-"));
 try{
  cpSync(join(root,"identity-access-v1"),join(tmp,"identity-access-v1"),{recursive:true});
  mkdirSync(join(tmp,"vendor"));
  cpSync(join(root,"vendor","identity-access-v1"),join(tmp,"vendor","identity-access-v1"),{recursive:true});
  assert.equal(syncIdentity({root:tmp,check:true}),4);
  const target=join(tmp,"vendor","identity-access-v1","identity-access-core.js");
  const source=join(tmp,"identity-access-v1","src","identity-access-core.js");
  const original=readFileSync(target);
  const corrupt=Buffer.from(original);corrupt[0]^=1;
  writeFileSync(target,corrupt);
  assert.throws(()=>syncIdentity({root:tmp,check:true}),/Divergence binaire Identity/);
  assert.ok(readFileSync(target).equals(corrupt),"Le mode --check ne doit pas écrire");
  assert.equal(syncIdentity({root:tmp}),4);
  assert.ok(readFileSync(target).equals(original),"Régénération exacte");
  assert.equal(syncIdentity({root:tmp,check:true}),4);
  writeFileSync(source,corrupt);
  assert.throws(()=>syncIdentity({root:tmp}),/Source Identity non autorisée/);
  assert.ok(readFileSync(target).equals(original),"Aucune écriture avec une source non autorisée");
  writeFileSync(source,original);
  const manifest=join(tmp,"identity-access-v1","PROVENANCE.json");
  const altered=JSON.parse(readFileSync(manifest,"utf8"));
  altered.files[0].localBlob="0".repeat(40);
  writeFileSync(manifest,JSON.stringify(altered));
  assert.throws(()=>syncIdentity({root:tmp}),/Manifeste Identity non autorisé/);
  assert.ok(readFileSync(target).equals(original),"Aucune écriture avec un manifeste non autorisé");
 }finally{rmSync(tmp,{recursive:true,force:true});}
 console.log("PASS témoins négatifs Identity : vendor, source, manifeste ; check non mutateur, régénération exacte");
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const args=process.argv.slice(2);
 assert.ok(args.length===0||(args.length===1&&args[0]==="--check"),"Usage : node scripts/sync-identity-v1.mjs [--check]");
 console.log("PASS distribution Identity ("+syncIdentity({check:args[0]==="--check"})+" fichiers)");
}
