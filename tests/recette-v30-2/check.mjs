// Exécuter les tests sur une copie de la distribution, sans les sources de développement.
import {cpSync,readFileSync,mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const base=fileURLToPath(new URL('../../',import.meta.url));
const dir=join(base,'distribution/portails/30.2.0');
const manifest=JSON.parse(readFileSync(join(dir,'manifest.json')));
assert.equal(manifest.version,'30.2.0');
for(const f of manifest.files){
 const data=readFileSync(join(dir,f.path));
 assert.equal(createHash('sha256').update(data).digest('hex'),f.sha256,f.path);
}
for(const [path,names] of Object.entries(manifest.api)){
 const api=await import(pathToFileURL(join(dir,path)));
 for(const name of names)assert.ok(name in api,path+' → '+name);
}
console.log('PASS intégrité et API', manifest.files.length);
const work=mkdtempSync(join(tmpdir(),'r2d3-302-'));
try{
 cpSync(dir,work,{recursive:true});
 mkdirSync(join(work,'tests'));
 for(const f of ['fixtures','assembly-test-media.mjs'])
  cpSync(join(base,'tests',f),join(work,'tests',f),{recursive:true});
 const suites=['assembly-print-v1','cloud-scan-client-v1','d3-core-v1','d3-dialogues-v299','d3-versions-suivi',
 'ecrans-v2910','ip-scanner-v1','pedagogical-trace-v29','preuves-r2-v298','print-service-v1','printer-admin-ui-v1',
 'scan-progress-ui-v1','scan-service-v1','smb-scan-client-v1','smtp-scan-client-v1'];
 const paths=suites.map(s=>'tests/'+s+'.test.mjs');
 for(const p of paths)cpSync(join(base,p),join(work,p));
 execFileSync(process.execPath,['--test',...paths],{cwd:work,stdio:'inherit'});
}finally{rmSync(work,{recursive:true,force:true});}

// Projection d'événements simulés. Le contrôle de notation C² reste côté serveur.
const {createPedagogicalTrace}=await import('../../distribution/portails/30.2.0/src/pedagogical-trace-v29.js');
const trace=createPedagogicalTrace({scope:{studentId:'test',tpId:'tp',copyId:'c',generation:1},
 scenario:{scenarioId:'parc',scenarioVersion:'1'},clock:()=>new Date().toISOString(),
 getContext:()=>({actorId:'user-1',provenance:'student',step:'M1'}),getRevision:()=>1,read295:()=>null});
const job={id:'job-1',sourceAssetId:'asset-52',pages:2,printMode:'mono',status:'queued'};
trace.run({source:'assembly',action:'print.submit',targetId:'asset-3',request:{params:{sourceAssetId:job.sourceAssetId}}},
 ()=>({success:true,result:{job}}));
const delivery={shareId:'share-1',folderId:'folder-1',fileId:'file-1'};
trace.run({source:'assembly',action:'scan.submit',targetId:'asset-3',request:{params:{destination:'smb'}}},
 ()=>({success:true,result:{success:true,code:'scan_completed',attempt:{id:'scan-1'},delivery}}));
const [print,scan]=trace.exportState().entries;
assert.equal(print.r2.detail295.sourceAssetId,job.sourceAssetId);
assert.equal(scan.request.params.destination,'smb');
assert.equal(scan.outcome.result.result.code,'scan_completed');
assert.equal(scan.outcome.result.result.scanId,'scan-1');
assert.deepEqual(scan.outcome.result.result.delivery,delivery);
console.log('PASS traces impression et dépôt de numérisation');
