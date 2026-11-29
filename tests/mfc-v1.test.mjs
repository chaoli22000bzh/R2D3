import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,restoreAssetRegistry,installColorMfcProfile,installColorPrinterProfile,installMonochromePrinterProfile,installScannerProfile} from "../src/asset-profiles.js";
import {createPrintServiceV1} from "../src/print-service-v1.js";
const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
function fixture(){
 const registry=createAssetRegistry();
 const profile=installColorMfcProfile(registry).profile;
 const pcProfile=registry.createProfile("PC MFC test").profile;
 ok(registry.addPortGroup(pcProfile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1,digits:2}));
 const mfc=registry.createAsset(profile.id,{name:"MFC-COULEUR"}).asset;
 const pc=registry.createAsset(pcProfile.id,{name:"PC-01"}).asset;
 const cable=registry.createCable().cable;
 ok(registry.connectCableEnd(cable.id,0,pc.ports[0].id));
 ok(registry.connectCableEnd(cable.id,1,mfc.ports[0].id));
 for(const [asset,address] of [[pc,"192.168.10.10"],[mfc,"192.168.10.20"]])
  ok(registry.setAssetInterfaceIpv4(asset.id,asset.ports[0].id,{mode:"static",status:"connected",address,prefix:24,gateway:null,dns:[]}));
 return {registry,profile,mfc,pc,service:()=>createPrintServiceV1({registry,printerAssetId:mfc.id})};
}
test("MFC V1 : profil idempotent, actif unique, RJ45 et Scanner préinstallé",()=>{
 const registry=createAssetRegistry();
 const first=installColorMfcProfile(registry),second=installColorMfcProfile(registry);
 ok(first);ok(second);
 assert.equal(first.profile.id,second.profile.id);
 assert.equal(registry.listProfiles().filter(p=>p.name==="Photocopieur multifonction laser couleur").length,1);
 const mfc=registry.createAsset(first.profile.id,{name:"MFC-01"}).asset;
 assert.equal(registry.listAssets().length,1);
 assert.equal(mfc.ports.length,1);
 assert.equal(mfc.ports[0].type,"ethernet-rj45");
 assert.deepEqual(mfc.printerConsumables,{toner:100,cyan:100,magenta:100,yellow:100,drum:100});
 assert.deepEqual(mfc.scanner,{id:"scanner-1",type:"",adfFeuilles:null,rectoVerso:null,resolution:"",format:""});
 assert.equal(mfc.interfaceIpv4,undefined);
});
test("MFC V1 : modifier cinq propriétés Scanner sans effet sur consommables",()=>{
 const f=fixture(),component=f.registry.getAsset(f.mfc.id).scanner;
 const levels={toner:70,cyan:60,magenta:50,yellow:40,drum:90};
 ok(f.registry.setAssetPrinterConsumables(f.mfc.id,levels));
 ok(f.registry.updateAssetComponent(f.mfc.id,"scanner",component.id,{type:"Mixte",adfFeuilles:25,rectoVerso:true,resolution:"600 dpi",format:"A4 et A3"}));
 assert.deepEqual(f.registry.getAsset(f.mfc.id).scanner,{id:"scanner-1",type:"Mixte",adfFeuilles:25,rectoVerso:true,resolution:"600 dpi",format:"A4 et A3"});
 assert.deepEqual(f.registry.getAsset(f.mfc.id).printerConsumables,levels);
 assert.equal(f.registry.updateAssetComponent(f.mfc.id,"scanner",component.id,{type:"Mixte",adfFeuilles:-1}).success,false);
});
test("MFC V1 : suppression et ajout du Scanner préservent imprimante et réseau",()=>{
 const f=fixture(),id=f.mfc.id,port=f.mfc.ports[0].id;
 ok(f.registry.removeAssetComponent(id,"scanner","scanner-1"));
 assert.equal(f.registry.getAsset(id).scanner,undefined);
 assert.equal(f.registry.getAsset(id).interfaceIpv4[port].address,"192.168.10.20");
 ok(f.registry.addAssetComponent(id,"scanner",{type:"À plat",adfFeuilles:0,rectoVerso:false,resolution:"300 dpi",format:"A4"}));
 assert.equal(f.registry.getAsset(id).scanner.adfFeuilles,0);
 assert.equal(f.registry.getAsset(id).printerConsumables.cyan,100);
 assert.equal(f.registry.addAssetComponent(id,"scanner").code,"scanner_exists");
});
test("MFC V1 : travaux mono et couleur, code PIN et compatibilité service partagé",()=>{
 const f=fixture(),spool=f.service();
 ok(spool.submit({sourceAssetId:f.pc.id,document:"rapport.pdf",pages:1,printMode:"mono"}));
 ok(spool.submit({sourceAssetId:f.pc.id,document:"photo.pdf",pages:2,printMode:"color",secure:true,pin:"0427"}));
 assert.equal(spool.advance().job.status,"en_cours");
 assert.equal(spool.advance().job.status,"imprime");
 assert.equal(spool.advance().code,"pin_required");
 ok(spool.release("job-2","0427"));
 assert.equal(spool.advance().job.status,"en_cours");
 assert.equal(spool.advance().job.status,"imprime");
 assert.deepEqual(spool.getJobs().map(j=>j.status),["imprime","imprime"]);
});
test("MFC V1 : sauvegarde registre, consommables, Scanner et file",()=>{
 const f=fixture(),spool=f.service();
 ok(f.registry.setAssetPrinterConsumables(f.mfc.id,{toner:80,cyan:70,magenta:60,yellow:50,drum:40}));
 ok(f.registry.updateAssetComponent(f.mfc.id,"scanner","scanner-1",{type:"Défilement",adfFeuilles:50,rectoVerso:true,resolution:"1200 dpi",format:"A3"}));
 ok(spool.submit({sourceAssetId:f.pc.id,document:"scan-admin.pdf",pages:2,printMode:"color"}));
 const saved=f.registry.exportState(),queue=spool.exportState(),restored=restoreAssetRegistry(saved);
 assert.deepEqual(restored.exportState(),saved);
 assert.deepEqual(restored.getAsset(f.mfc.id).scanner,f.registry.getAsset(f.mfc.id).scanner);
 assert.deepEqual(restored.getAsset(f.mfc.id).printerConsumables,f.registry.getAsset(f.mfc.id).printerConsumables);
 const copy=createPrintServiceV1({registry:restored,printerAssetId:f.mfc.id,saved:queue});
 assert.deepEqual(copy.exportState(),queue);
 ok(copy.advance());ok(copy.advance());
});
test("MFC V1 : profils mono/couleur et Scanner historiques non modifiés",()=>{
 const registry=createAssetRegistry();
 const m=installMonochromePrinterProfile(registry).profile;
 const c=installColorPrinterProfile(registry).profile;
 const scanner=installScannerProfile(registry).profile;
 const mono=registry.createAsset(m.id,{name:"MONO"}).asset;
 const color=registry.createAsset(c.id,{name:"COULEUR"}).asset;
 const old=registry.createAsset(scanner.id,{name:"SCANNER HISTORIQUE"}).asset;
 installColorMfcProfile(registry);
 assert.equal(registry.getAsset(mono.id).scanner,undefined);
 assert.equal(registry.getAsset(color.id).scanner,undefined);
 assert.equal(registry.getAsset(old.id).name,"SCANNER HISTORIQUE");
 assert.deepEqual(registry.getAsset(mono.id).printerConsumables,{toner:100,drum:100});
 assert.equal(registry.getAsset(color.id).printerConsumables.cyan,100);
});
