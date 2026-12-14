import test from "node:test";
import assert from "node:assert/strict";
import {tickStorageRaidRebuilds,startStorageRaidClock,RAID_REBUILD_INTERVAL_MS} from "../src/storage-raid-clock-v29.js";
test("cadence historique 50 ticks, révision à jour pour deux grappes",()=>{
 let revision=0;
 const raids=["raid-1","raid-2"].map(id=>({id,assetId:"pc",failed:false,rebuild:{target:"a",spare:"b",progress:0}}));
 const commands=[];
 const assembly={getSnapshot:()=>({revision,registry:{raids:structuredClone(raids)}}),dispatch:c=>{
  assert.equal(c.expectedRevision,revision);commands.push(c);
  const g=raids.find(x=>x.id===c.params.raidId);
  g.rebuild.progress+=c.params.step;if(g.rebuild.progress===100)delete g.rebuild;
  revision++;return {status:"applied"};
 }};
 for(let i=0;i<50;i++)tickStorageRaidRebuilds(assembly);
 assert.equal(commands.length,100);
 assert.equal(new Set(commands.map(c=>c.id)).size,100);
 assert.ok(raids.every(g=>!g.rebuild));
 assert.deepEqual(tickStorageRaidRebuilds(assembly),[]);
 assert.equal(RAID_REBUILD_INTERVAL_MS,1000);
});
test("horloge unique : changement d'instance et arrêt",()=>{
 let callback,cleared=false,native=null;
 const stop=startStorageRaidClock({getAssembly:()=>native,setTimer:(fn,ms)=>{assert.equal(ms,1000);callback=fn;return 7;},clearTimer:t=>{assert.equal(t,7);cleared=true;}});
 callback();let calls=0;
 native={getSnapshot:()=>{calls++;return {registry:{raids:[]}};}};
 callback();assert.equal(calls,1);
 stop();assert.equal(cleared,true);callback();assert.equal(calls,1);
});
