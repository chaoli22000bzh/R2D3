import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {extractPedagogicalEvidence} from "../src/pedagogical-trace-v29.js";

// Option de recette locale uniquement. Les fichiers contiennent le parc complet.
export function verifierPreuves(raw,nom){
 const proof=extractPedagogicalEvidence(raw),t=proof.timeline;
 assert.equal(proof.identityAuthority,"not-authenticated-by-json");
 assert.equal(proof.workspaceId,raw.pedagogicalTrace.workspaceId);
 assert.equal(t.length,raw.pedagogicalTrace.entries.length);
 assert.ok(t.every((e,i)=>e.sequence===i+1&&!e.referenceMissing));
 assert.deepEqual(t.map(e=>e.completionSequence).sort((a,b)=>a-b),t.map(e=>e.sequence));
 const ids=t.flatMap(e=>[e.operationId,...e.effects.map(f=>f.operationId).filter(Boolean)]);
 assert.equal(new Set(ids).size,ids.length);
 const dir=process.env.RECETTE_PREUVES;
 if(dir){
  mkdirSync(dir,{recursive:true,mode:0o700});
  for(const [suffix,body] of [["final",raw],["preuves",proof]]){
   writeFileSync(join(dir,nom+"-"+suffix+".json"),JSON.stringify(body),{mode:0o600});
  }
 }
 return proof;
}
