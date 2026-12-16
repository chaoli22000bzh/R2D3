// G7 campaign controller. Prevalidation is the default PowerShell mode.
import assert from "node:assert/strict";
import {spawn,execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {existsSync,mkdirSync,readFileSync,writeFileSync,renameSync,openSync,closeSync,unlinkSync,readdirSync,realpathSync,statSync} from "node:fs";
import {join,resolve,relative,isAbsolute,sep,dirname} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {makeJobs} from "./jobs.mjs";
import {environment,checkCommands,trackedClean,binaryTree,distributionIntegrity} from "./preflight.mjs";
import {verifyFixtures,verifyMigration,digest} from "./fixtures.mjs";
import {server,close} from "./server.mjs";

const root=realpathSync(fileURLToPath(new URL("../../",import.meta.url)));
const [mode,expected,report]=process.argv.slice(2);
assert.ok(["Prevalidation","Run","Resume"].includes(mode)&&expected&&report&&process.argv.length===5,"Usage: run.mjs Prevalidation|Run|Resume SHA reportDir");
const out=resolve(report);
mkdirSync(out,{recursive:true});
const rel=relative(root,realpathSync(out));
assert.ok(rel===".."||rel.startsWith(".."+sep)||isAbsolute(rel),"Report directory must be outside checkout");
const statePath=join(out,"etat-g7.json"),lock=join(out,"g7.lock");
const preload=fileURLToPath(new URL("./guard-preload.mjs",import.meta.url));
const guardArg=["--import",pathToFileURL(preload).href];
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
const hashFile=path=>digest(readFileSync(path));
function atomicJson(path,data){
 const temp=path+".tmp-"+process.pid;
 writeFileSync(temp,JSON.stringify(data,null,2)+"\n");
 renameSync(temp,path);
}
function native(file,args,cwd,env,log){
 return new Promise((ok,fail)=>{
  const fd=openSync(log,"wx");
  let child;
  try{child=spawn(file,args,{cwd,env,stdio:["ignore",fd,fd],windowsHide:true});}
  catch(error){closeSync(fd);fail(error);return;}
  let settled=false;
  child.once("error",error=>{if(!settled){settled=true;closeSync(fd);fail(error);}});
  child.once("close",(code,signal)=>{if(!settled){settled=true;closeSync(fd);ok({code,signal});}});
 });
}
function verifyGuard(path,negative=false){
 const records=JSON.parse(readFileSync(path,"utf8"));
 assert.ok(Array.isArray(records)&&records.length>0,"No guarded context recorded");
 if(negative){
  const attempts=records.flatMap(r=>r.attempts);
  assert.deepEqual(attempts.map(a=>a.url).sort(),[
   "https://example.invalid/g7-context-override",
   "https://example.invalid/g7-page-override",
   "https://example.invalid/g7-probe"
  ]);
  assert.ok(attempts.every(a=>a.blocked),"Every synthetic request must be blocked");
  assert.ok(records.every(r=>r.errors.length===0));
 }else for(const r of records){assert.deepEqual(r.attempts,[]);assert.deepEqual(r.errors,[]);}
 return records.length;
}
function tap(log){
 const s=readFileSync(log,"utf8");
 const last=k=>Number([...s.matchAll(new RegExp("^# "+k+" (\\d+)\\r?$","gm"))].at(-1)?.[1]??NaN);
 const result={tests:last("tests"),pass:last("pass"),fail:last("fail"),skip:last("skipped"),todo:last("todo"),cancelled:last("cancelled")};
 assert.ok(Number.isInteger(result.tests)&&result.tests>0,"Missing TAP summary");
 assert.equal(result.fail,0);assert.equal(result.skip,0);assert.equal(result.todo,0);assert.equal(result.cancelled,0);assert.equal(result.pass,result.tests);
 return result;
}
function filesUnder(dir){
 const found=[];
 for(const item of readdirSync(dir,{withFileTypes:true})){
  const p=join(dir,item.name);
  if(item.isDirectory())found.push(...filesUnder(p));
  else{assert.ok(item.isFile(),"Unexpected evidence entry: "+p);found.push(p);}
 }
 return found;
}
function remember(paths){return Object.fromEntries([...new Set(paths)].map(p=>[relative(out,p),hashFile(p)]));}
function validateFiles(files){
 for(const [path,sha] of Object.entries(files)){
  const p=resolve(out,path),r=relative(out,p);
  assert.ok(r!==".."&&!r.startsWith(".."+sep)&&!isAbsolute(r),"Evidence path outside report");
  assert.equal(hashFile(p),sha,"Evidence changed: "+path);
 }
}
function summary(state,jobs){
 const done=state.attempts.filter(x=>x.status==="PASS");
 const lines=["# Recette generale G7","", "SHA : "+state.head,"", "Etat : "+state.status,"", "Commandes validees : "+done.length+"/"+jobs.length,"", "| Etape | Resultat | Duree (s) | Journal |","|---|---|---:|---|"];
 for(const job of jobs){
  const a=state.attempts.filter(x=>x.id===job.id).at(-1);
  lines.push("| "+job.id+" | "+(a?.status??"A FAIRE")+" | "+(a?.seconds??"")+" | "+(a?.log??"")+" |");
 }
 lines.push("","Duree cumulee des tentatives : "+state.attempts.reduce((sum,a)=>sum+(a.seconds??0),0).toFixed(1)+" s.","","Les compteurs TAP et les preuves par suite figurent dans etat-g7.json. Aucun verdict G7 sans decision du coordinateur.");
 writeFileSync(join(out,"SYNTHESE-G7.md"),lines.join("\n")+"\n");
 atomicJson(statePath,state);
}
function validatedPrefix(state,jobs){
 const pass=state.attempts.filter(a=>a.status==="PASS");
 assert.deepEqual(pass.map(a=>a.id),jobs.slice(0,pass.length).map(j=>j.id),"Non-contiguous validated prefix");
 for(const a of pass){assert.ok(a.files&&Object.hasOwn(a.files,a.log),"Missing evidence");validateFiles(a.files);}
 return pass.length;
}
function resetOutput(job){
 if(job.output&&existsSync(job.output))renameSync(job.output,job.output+".previous-"+Date.now());
 if(job.output)mkdirSync(job.output,{recursive:true});
}
let a,b,locked=false,state,jobs;
try{
 writeFileSync(lock,JSON.stringify({pid:process.pid,head:expected,mode}),{flag:"wx"});locked=true;
 console.log("Prevalidation : SHA, octets Git, outils et preconditions...");
 const envInfo=environment(root,expected);
 jobs=makeJobs(root,out,envInfo.chromiumPath);
 assert.equal(new Set(jobs.map(j=>j.id)).size,jobs.length);
 const planHash=digest(Buffer.from(JSON.stringify(jobs)));
 const checked=checkCommands(root,jobs,envInfo.staged);
 const pre=join(out,"prevalidation-"+Date.now());mkdirSync(pre);
 const distPath=join(root,"distribution","portails","30.0.0");
 if(existsSync(distPath))distributionIntegrity(root);
 a=await server(root,3000,join(pre,"http-3000.jsonl"));
 b=await server(root,8766,join(pre,"http-8766.jsonl"));
 for(const negative of [false,true]){
  const guard=join(pre,negative?"guard-negative.json":"guard-positive.json"),log=join(pre,negative?"negative.log":"positive.log");
  const probe=fileURLToPath(new URL("./guard-probe.mjs",import.meta.url));
  const result=await native(process.execPath,[...guardArg,probe,...(negative?["negative"]:[])],root,{...process.env,G7_GUARD_REPORT:guard},log);
  assert.equal(result.code,negative?1:0,"Global guard probe: "+log);
  assert.equal(verifyGuard(guard,negative),2,"Both implicit and explicit contexts required");
 }
 const chromiumVersion=readFileSync(join(pre,"positive.log"),"utf8").match(/^Chromium (.+)\r?$/m)?.[1]?.trim();
 assert.ok(chromiumVersion,"Chromium version missing");
 const tools={node:envInfo.node,playwright:envInfo.playwright,chromiumVersion,chromiumPath:envInfo.chromiumPath,chromiumSha256:envInfo.chromiumSha256};
 const npmCmd=process.platform==="win32"?(process.env.ComSpec||"cmd.exe"):"npm";
 const npmArgs=process.platform==="win32"?["/d","/s","/c","npm --version"]:["--version"];
 const npmProbe=await native(npmCmd,npmArgs,root,process.env,join(pre,"npm.log"));
 assert.equal(npmProbe.code,0,"npm unavailable");tools.npm=readFileSync(join(pre,"npm.log"),"utf8").trim();
 if(mode!=="Run"){
  const auditLog=join(pre,"audit.log");
  const audit=await native(process.execPath,["scripts/prevalidate-g5-v30.mjs","--g7-audit"],root,{...process.env,G7_STEP_REPORT_DIR:pre},auditLog);
  assert.equal(audit.code,0,"Static G5 audit failed: "+auditLog);
 }
 atomicJson(join(pre,"prevalidation.json"),{head:expected,tools,trackedFiles:envInfo.files,checkedCommands:checked,planHash,jobs:jobs.map(j=>({id:j.id,label:j.label,args:j.args,cwd:j.cwd})),status:"PASS"});
 console.log("PASS prevalidation : "+checked+" fichiers de commandes ; "+envInfo.files+" fichiers Git ; "+jobs.length+" etapes.");
 console.log("Dossier : "+out);
 if(mode==="Prevalidation"){console.log("Aucune suite generale lancee.");}
 else{
  if(mode==="Run"){
   assert.ok(!existsSync(statePath),"Existing state: use Resume or a new report directory");
   state={head:expected,planHash,tools,created:new Date().toISOString(),status:"EN COURS",attempts:[]};
   summary(state,jobs);
  }else{
   state=JSON.parse(readFileSync(statePath,"utf8"));
   assert.equal(state.head,expected);assert.equal(state.planHash,planHash);assert.deepEqual(state.tools,tools);
  }
  let start=validatedPrefix(state,jobs);
  if(jobs.slice(0,start).some(j=>j.id==="D-BUILD"))distributionIntegrity(root);
  if(jobs.slice(0,start).some(j=>j.fixtures))verifyFixtures(out);
  if(jobs.slice(0,start).some(j=>j.migration)){
   const records=await verifyMigration(out,join(out,"bk-migration"));
   const old=state.attempts.find(a=>a.id==="H-BK-MIGRATION"&&a.status==="PASS");
   assert.deepEqual(records,old.migrationHashes);
  }
  state.status="EN COURS";summary(state,jobs);
  for(let i=start;i<jobs.length;i++){
   const job=jobs[i],attempt=1+state.attempts.filter(x=>x.id===job.id).length;
   const step=join(out,"etapes",String(i+1).padStart(2,"0")+"-"+job.id+"-"+attempt);
   mkdirSync(step,{recursive:true});const log=join(step,"console.log");
   const result={id:job.id,attempt,status:"EN COURS",log:relative(out,log),started:new Date().toISOString()};
   state.attempts.push(result);summary(state,jobs);
   const started=Date.now();
   console.log("["+String(i+1).padStart(2,"0")+"/"+jobs.length+"] "+job.label);
   try{
    assert.equal(git("rev-parse","HEAD"),expected);trackedClean(root);
    if(job.needsMigration){
     const hashes=await verifyMigration(out,join(out,"bk-migration"));
     assert.deepEqual(hashes,state.attempts.find(x=>x.id==="H-BK-MIGRATION"&&x.status==="PASS").migrationHashes);
    }
    resetOutput(job);
    for(const artifact of job.artifacts??[])if(existsSync(artifact))renameSync(artifact,artifact+".previous-"+Date.now());
    const env={...process.env,...job.env,ARCHIR_SCREENSHOTS:join(step,"archir"),RECETTE_PREUVES:join(step,"preuves"),G7_STEP_REPORT_DIR:step};
    delete env.G7_GUARD_REPORT;
    delete env.ARCHIR_SCENARIO;delete env.ARCHIR_AUTO_ONLY;
    mkdirSync(env.ARCHIR_SCREENSHOTS,{recursive:true});
    const guard=join(step,"garde.json");
    if(job.browser)env.G7_GUARD_REPORT=guard;
    let file=process.execPath,args=job.browser==="preload"?[...guardArg,...job.args]:job.args;
    if(job.npm){file=npmCmd;args=process.platform==="win32"?["/d","/s","/c","npm test"]:["test"];}
    result.command=[file,...args];result.cwd=job.cwd;
    const heartbeat=setInterval(()=>console.log("  En cours - "+Math.round((Date.now()-started)/1000)+" s - "+log),60000);
    heartbeat.unref();
    let run;
    try{run=await native(file,args,job.cwd,env,log);}finally{clearInterval(heartbeat);}
    result.code=run.code;result.signal=run.signal;
    assert.equal(run.code,0,"Suite en echec : "+job.id);
    assert.equal(run.signal,null);
    if(job.tap)result.tap=tap(log);
    if(job.browser)result.contexts=verifyGuard(guard);
    if(job.clean)trackedClean(root);
    if(job.id==="D-BUILD"||job.id==="D-CHECK"||job.id==="D-FINAL"||job.id==="G5-PAIRS")result.manifestSha256=distributionIntegrity(root);
    if(job.fixtures)verifyFixtures(out);
    if(job.id==="H-ARCHIR-LAYOUT"){
     const metrics=JSON.parse(readFileSync(join(env.ARCHIR_SCREENSHOTS,"candidate.json"),"utf8"));
     assert.equal(metrics.length,90,"V29: 90 placement measures");
     assert.equal(new Set(metrics.map(m=>[m.key,m.level,m.strategy].join("|"))).size,90);
     assert.deepEqual([...new Set(metrics.map(m=>m.key))].sort(),["parc-c","petite-entreprise","pme","multisite","lycee","infrastructure"].sort());
     assert.equal(new Set(metrics.map(m=>m.level)).size,3);
     assert.deepEqual([...new Set(metrics.map(m=>m.strategy))].sort(),["hierarchical","cloud-top","cloud-center","radial","auto"].sort());
     result.placementMeasures=90;
    }
    if(job.migration)result.migrationHashes=await verifyMigration(out,job.output);
    if(job.id==="N-BK"||job.id==="N-BK-C"){
     const name=job.id==="N-BK"?"recette-native.json":"recette-nr-native.json";
     const records=JSON.parse(readFileSync(join(job.output,name),"utf8"));
     assert.equal(records.length,job.id==="N-BK"?41:6);assert.ok(records.every(r=>r.status==="OK"));
     result.cases=records.length;
    }
    const paths=[...filesUnder(step),...(job.artifacts??[]),...(job.output?filesUnder(job.output):[])];
    if(job.fixtures)paths.push(join(out,"fixture-provenance.json"));
    result.files=remember(paths);
    result.status="PASS";
   }catch(error){
    result.status="ECHEC";result.error=String(error.stack??error);
    console.error(result.error);console.error("Journal : "+log);
    throw error;
   }finally{
    result.seconds=Math.round((Date.now()-started)/100)/10;
    state.status=result.status==="ECHEC"?"INTERROMPUE":"EN COURS";
    summary(state,jobs);
    console.log("  "+result.status+" - "+result.seconds+" s");
   }
  }
  assert.equal(validatedPrefix(state,jobs),jobs.length);
  trackedClean(root);binaryTree(root);distributionIntegrity(root);
  state.status="PASS TECHNIQUE - DECISION COORDINATEUR REQUISE";summary(state,jobs);
  console.log("PASS technique G7. Synthese : "+join(out,"SYNTHESE-G7.md"));
 }
}catch(error){
 console.error("ARRET : "+String(error.stack??error));
 if(state&&jobs){state.status="INTERROMPUE";summary(state,jobs);}
 process.exitCode=1;
}finally{
 try{await close(b);await close(a);}finally{if(locked)unlinkSync(lock);}
}
