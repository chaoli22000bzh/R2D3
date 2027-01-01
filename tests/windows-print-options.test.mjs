import test from "node:test";
import assert from "node:assert/strict";
import {fresh,operate,restoreSpool} from "../src/windows-spool-v1.js";
import {drivers} from "../src/windows-printers-v1.js";
import {matches} from "../src/print-kdf.js?v=1";

function fixture(driver=drivers[1]){
 const prefs={mode:"Couleur",duplex:"Recto simple"};
 const local={devices:[{id:1,driver,prefs}],ports:[]};
 const send=(params,op="document")=>operate({state:fresh(),local,pc:"asset-1",op,
  p:{id:1,name:"image.png",pages:1,...params},identify:()=>({code:"offline"}),now:new Date().toISOString()});
 const reload=s=>restoreSpool({version:1,pcs:{"asset-1":s},emptyTrays:[]},{"asset-1":local},{getAsset:()=>true},{}).pcs["asset-1"].jobs[0];
 return {prefs,send,reload};
}
test("R16 • le code fictif reste vérifiable après reprise sans être exporté en clair",()=>{
 const {send,reload}=fixture();
 const r=send({secure:true,pin:"0427"});
 assert.equal(r.success,true);
 assert.doesNotMatch(JSON.stringify(r),/"pin"|"0427"/);
 assert.doesNotMatch(JSON.stringify(r.detail033),/verifier/);
 const j=reload(r.state);
 assert.equal(matches("0427",j.verifier),true);
 assert.equal(matches("0428",j.verifier),false);
 delete r.state.jobs[0].verifier;
 assert.throws(()=>reload(r.state));
 assert.equal(send({secure:true,pin:"123"}).success,false);
 assert.equal(fixture(drivers[3]).send({secure:true,pin:"0427"}).success,false);
});
test("R17 et R18 • préférences, choix ponctuel et page de test indépendants",()=>{
 const {send,reload,prefs}=fixture();
 const a=send({mode:"mono"}),b=send({}),c=send({},"test");
 assert.equal(prefs.mode,"Couleur");
 prefs.mode="Monochrome";
 for(const [r,mode,origin] of [[a,"mono","job"],[b,"color","driver"],[c,"mono","test"]]){
  const j=reload(r.state);
  assert.equal(j.options.mode,mode);
  assert.equal(j.options.origin,origin);
  assert.equal(r.detail033.requestedMode,mode);
  assert.equal(Object.hasOwn(r.detail033,"actualMode"),false);
 }
 assert.equal(fixture(drivers[0]).send({mode:"color"}).success,false);
});
