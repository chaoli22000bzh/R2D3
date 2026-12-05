import test from "node:test";
import assert from "node:assert/strict";
import {parseScanRange,scanNetwork,ipv4Number} from "../src/ip-scanner-v1.js";
test("Scanner : plages IPv4 libres et bornes",()=>{
 for(const [range,count] of [["10.0.0.1",1],["10.0.1.1-254",254],["172.16.0.250-172.16.1.5",12],["10.1.0.0/16",65536],["0.0.0.0/0",4294967296]])assert.equal(parseScanRange(range).count,count);
 for(const range of ["10.0.0.256","10.0.0.2-1","10.0.0.1/33","10.0.0.1/",""])assert.equal(parseScanRange(range),null);
});
test("Scanner : seules les réponses observées sont affichées, MAC distante masquée",()=>{
 const assets=[{id:"a",name:"PC",status:"En service"},{id:"b",name:"Serveur",status:"En service"},{id:"c",name:"Imprimante",status:"En service"}];
 const mapping=assets.map(a=>({assetId:a.id,portId:a.id+"p",objectId:a.id,medium:"ethernet-rj45"}));
 const state={objectsById:Object.fromEntries(assets.map((a,i)=>[a.id,{config:{ipv4:{address:"10.0.0."+(i+1),prefix:24},macAddress:"02-00-00-00-00-0"+i}}]))};
 const assembly={getSnapshot:()=>({revision:0}),query:q=>q.type==="network.projection"?{mapping}:q.type==="network.snapshot"?{state}:q.type==="asset.list"?{assets}:q.type==="network.ping"?{success:q.targetId==="b"}:{success:false}};
 const r=scanNetwork({assembly,assetId:"a",portId:"ap",range:"10.0.0.0/24"});
 assert.equal(r.success,true);assert.deepEqual(r.rows.map(x=>x.assetId),["a","b"]);assert.equal(r.rows[1].mac,"");
});
