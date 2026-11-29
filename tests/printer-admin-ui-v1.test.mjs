import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,installMonochromePrinterProfile,installColorPrinterProfile} from "../src/asset-profiles.js";
import {mountPrinterAdmin} from "../src/printer-admin-ui-v1.js";

function fixture(color){
 const registry=createAssetRegistry();
 const profile=(color?installColorPrinterProfile:installMonochromePrinterProfile)(registry).profile;
 const pcProfile=registry.createProfile("PC de test interface").profile;
 assert.equal(registry.addPortGroup(pcProfile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1,digits:2}).success,true);
 const printer=registry.createAsset(profile.id,{name:"IMP-01"}).asset;
 const pc=registry.createAsset(pcProfile.id,{name:"PC-01"}).asset;
 const handlers={};
 const root={innerHTML:"",handlers,addEventListener(k,cb){handlers[k]=cb;},removeEventListener(k){delete handlers[k];},replaceChildren(){this.innerHTML="";},contains(){return true;}};
 return {registry,printer,pc,root};
}
test("Intégration V1.9 : montage interface couleur depuis registre R2D3",()=>{
 const f=fixture(true);
 const ui=mountPrinterAdmin({root:f.root,registry:f.registry,printerAssetId:f.printer.id,sourceAssetId:f.pc.id});
 assert.match(f.root.innerHTML,/Imprimante laser couleur/);
 for(const label of ["Noir","Cyan","Magenta","Jaune","Tambour"])
  assert.match(f.root.innerHTML,new RegExp(label));
 assert.match(f.root.innerHTML,/option value="color"/);
 assert.match(f.root.innerHTML,/100/);
 assert.equal(ui.getStatus().colorPrinter,true);
 assert.deepEqual(ui.getJobs(),[]);
 ui.destroy();
 assert.equal(f.root.innerHTML,"");
 assert.equal(f.root.handlers.click,undefined);
});
test("Intégration V1.9 : montage profil monochrome sans champ couleur",()=>{
 const f=fixture(false);
 const ui=mountPrinterAdmin({root:f.root,registry:f.registry,printerAssetId:f.printer.id,sourceAssetId:f.pc.id});
 assert.match(f.root.innerHTML,/Imprimante laser monochrome/);
 assert.doesNotMatch(f.root.innerHTML,/name="cyan"/);
 assert.doesNotMatch(f.root.innerHTML,/option value="color"/);
 assert.equal(ui.getStatus().colorPrinter,false);
 ui.destroy();
});
test("Intégration V1.9 : commandes de service et d'état de l'imprimante",()=>{
 const f=fixture(true);
 const ui=mountPrinterAdmin({root:f.root,registry:f.registry,printerAssetId:f.printer.id,sourceAssetId:f.pc.id});
 function click(action){
  const button={dataset:{printAction:action},closest(){return this;}};
  f.root.handlers.click({target:button});
 }
 click("service");
 assert.equal(ui.getStatus().enabled,false);
 assert.match(f.root.innerHTML,/Service TCP 9100 : inactif/);
 click("service");
 assert.equal(ui.getStatus().enabled,true);
 click("printer");
 assert.equal(f.registry.getAsset(f.printer.id).status,"Hors service");
 click("printer");
 assert.equal(f.registry.getAsset(f.printer.id).status,"En service");
 ui.destroy();
});
test("Intégration V1.9 : changement d'actif, vue et état sans contamination",()=>{
 const f=fixture(true);
 const mono=installMonochromePrinterProfile(f.registry).profile;
 const second=f.registry.createAsset(mono.id,{name:"IMP-MONO-02"}).asset;
 const ui=mountPrinterAdmin({root:f.root,registry:f.registry,printerAssetId:f.printer.id,sourceAssetId:f.pc.id});
 ui.setAssetId(second.id);
 assert.equal(ui.getStatus().colorPrinter,false);
 assert.match(f.root.innerHTML,/IMP-MONO-02/);
 assert.equal(ui.exportQueue().printerAssetId,second.id);
 ui.destroy();
});
