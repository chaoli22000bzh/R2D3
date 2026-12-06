import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";

export function mesh(size) {
 const registry=createAssetRegistry();
 const must=result=>{assert.equal(result.success,true,result.message);return result;};
 const profile=must(registry.createProfile("Switch maillé")).profile;
 must(registry.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"GE",start:1,count:16}));
 must(registry.setProfileNetworkCapability(profile.id,"ethernet-switching",true));
 const assets=Array.from({length:size},(_,i)=>must(registry.createAsset(profile.id,{name:"SW-"+i})).asset);
 const cursor=assets.map(()=>0);
 const wire=(a,b)=>must(registry.connectNewCable(assets[a].ports[cursor[a]++].id,assets[b].ports[cursor[b]++].id,
  ["rj45-male","rj45-male"]));
 for(let i=1;i<size;i++)wire(i-1,i);
 if(size>4){
  wire(0,1);wire(0,0);
  for(let i=0;i<size-4;i+=2)wire(i,i+4);
  for(let i=1;i<size-7;i+=3)wire(i,i+7);
  for(let i=2;i<Math.min(size,12);i++)wire(0,i);
 }
 return registry.exportState();
}

