import assert from "node:assert/strict";

// Seules les intentions refusées peuvent s'ajouter, sans mutation du préfixe.
export function assertRefus(before, after, ...actions){
 const state=structuredClone(after);
 const added=state.pedagogicalTrace.entries.splice(before.pedagogicalTrace.entries.length);
 assert.deepEqual(state,before,"Un refus doit rester atomique");
 assert.deepEqual(added.map(e=>[e.action,e.outcome.status]),actions.map(a=>[a,"refusee"]));
 for(const [i,e] of added.entries()){
  assert.equal(e.sequence,before.pedagogicalTrace.entries.length+i+1);
  assert.equal(e.revisionAfter,e.revisionBefore);
 }
}
