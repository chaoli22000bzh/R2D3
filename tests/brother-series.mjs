import {park} from "./brother-park.mjs";
import {open} from "./canon-fixture.mjs";
import assert from "node:assert/strict";
export const cases=["driver-mono","driver-color","job-auto","unknown","explicit-color","test","protected-held","protected-released","protected-printed","r19"];
export function series(key,timers){
 const {raw,pc,mfc}=park(key==="r19");
 let h=open({raw,pc,mfc});
 const win=(action,p={})=>h.send("winprint."+action,{id:1,...p},pc);
 const mode=key==="job-auto"?"Noir et blanc":"Auto";
 win("preferences",{prefs:{format:"A4",orientation:"Portrait",duplex:"Recto simple",mode}});
 const initial=h.save();
 const secure=key.startsWith("protected"),pin="0376";
 const document=(name,params)=>win("document",{name,pages:1,source:{letter:"E:",spaceId:"usb-1",version:1},...params});
 const step=()=>timers.tick(2200);
 const state=()=>h.bank.assembly.query({type:"winprint.state",targetId:pc.id}).spool.jobs;
 if(key==="test")win("test");
 else document(key==="unknown"?"C.bin":key==="driver-mono"?"A.bin":"B.bin",
   secure?{secure,pin}:key==="job-auto"?{mode:"auto"}:["explicit-color","r19"].includes(key)?{mode:"color"}:{});
 h=open({raw:h.save(),pc,mfc});
 if(key==="r19")win("test");
 if(key==="unknown"||key==="r19"){
  if(key==="r19")step(1);
  step();
  assert.equal(state()[0].reason,key==="unknown"?"content_mode_unknown":"color_toner_empty",JSON.stringify(state()));
  if(key==="r19"){
   assert.equal(state()[1].status,"queued");
   win("job",{action:"cancel",jobId:1});
   step(2);step(2);
  }
 }else{
  step(1);step(1);
  if(secure&&key!=="protected-held"){
   h=open({raw:h.save(),pc,mfc});
   h.send("print.release",{jobId:state()[0].receipt.nativeId,pin});
   if(key==="protected-printed"){step();step()}
  }
 }
 const final=h.save(),trace=final.pedagogicalTrace;
 assert.doesNotMatch(JSON.stringify(final),/"0376"|"pin":/);
 open({raw:final,pc,mfc});
 return {initial,final,trace};
}
