import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,installMonochromePrinterProfile,installColorPrinterProfile,restoreAssetRegistry} from "../src/asset-profiles.js";
import {createPrintServiceV1} from "../src/print-service-v1.js";
const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
function fixture(){
 const registry=createAssetRegistry();
 const printerProfile=installMonochromePrinterProfile(registry).profile;
 const pcProfile=registry.createProfile("PC test Ethernet").profile;
 ok(registry.addPortGroup(pcProfile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1,digits:2}));
 const printer=registry.createAsset(printerProfile.id,{name:"IMP-ETH-01"}).asset;
 const pc=registry.createAsset(pcProfile.id,{name:"PC-01"}).asset;
 const wire=registry.createCable().cable;
 const cable=()=>{
  ok(registry.connectCableEnd(wire.id,0,pc.ports[0].id));
  ok(registry.connectCableEnd(wire.id,1,printer.ports[0].id));
 };
 const ip=(asset,address,prefix=24)=>{
  ok(registry.setAssetInterfaceIpv4(asset.id,asset.ports[0].id,{
   mode:"static",status:"connected",address,prefix,gateway:null,dns:[]
  }));
 };
 const service=()=>createPrintServiceV1({registry,printerAssetId:printer.id});
 return {registry,printer,pc,wire,cable,ip,service};
}
test("Impression 9100 : PC et imprimante reliés, travaux FIFO et état imprimé",()=>{
 const f=fixture();f.cable();f.ip(f.pc,"192.168.10.10");f.ip(f.printer,"192.168.10.20");
 const spool=f.service();
 const a=spool.submit({sourceAssetId:f.pc.id,document:"rapport.pdf",pages:3});ok(a);
 const b=spool.submit({sourceAssetId:f.pc.id,document:"courrier.pdf",pages:1});ok(b);
 assert.equal(a.job.status,"en_attente");assert.equal(a.job.id,"job-1");
 assert.equal(b.job.id,"job-2");assert.equal(spool.getStatus().port,9100);
 let processed=spool.advance();ok(processed);assert.equal(processed.job.status,"en_cours");assert.equal(processed.job.id,"job-1");
 processed=spool.advance();ok(processed);assert.equal(processed.job.status,"imprime");
 processed=spool.advance();ok(processed);assert.equal(processed.job.id,"job-2");
 assert.equal(spool.getJobs()[0].status,"imprime");
 ok(spool.advance());
 assert.equal(spool.getJobs()[1].status,"imprime");
 assert.equal(spool.advance().code,"queue_empty");
});
test("Impression 9100 : refus sans câble, mauvaise IPv4 et service désactivé",()=>{
 const f=fixture();f.ip(f.pc,"192.168.10.10");f.ip(f.printer,"192.168.10.20");
 const spool=f.service();
 assert.equal(spool.submit({sourceAssetId:f.pc.id,document:"a.pdf",pages:1}).code,"no_ethernet_path");
 assert.equal(spool.getJobs().length,0);
 f.cable();
 ok(f.registry.setAssetInterfaceIpv4(f.pc.id,f.pc.ports[0].id,{
  mode:"static",status:"connected",address:"192.168.20.10",prefix:24,gateway:null,dns:[]
 }));
 assert.equal(spool.submit({sourceAssetId:f.pc.id,document:"a.pdf",pages:1}).code,"ipv4_unreachable");
 ok(spool.setEnabled(false));
 assert.equal(spool.submit({sourceAssetId:f.pc.id,document:"a.pdf",pages:1}).code,"service_disabled");
 assert.equal(spool.getJobs().length,0);
});
test("Impression 9100 : refus adresse manquante ou document invalide",()=>{
 const f=fixture();f.cable();const spool=f.service();
 assert.equal(spool.submit({sourceAssetId:f.pc.id,document:"a.pdf",pages:1}).code,"ipv4_missing");
 assert.equal(spool.submit({sourceAssetId:f.pc.id,document:" ",pages:1}).code,"invalid_document");
 assert.equal(spool.submit({sourceAssetId:f.pc.id,document:"a.pdf",pages:0}).code,"invalid_document");
});
test("Impression 9100 : erreur après réception si imprimante hors service, reprise",()=>{
 const f=fixture();f.cable();f.ip(f.pc,"192.168.10.10");f.ip(f.printer,"192.168.10.20");
 const spool=f.service();const job=spool.submit({sourceAssetId:f.pc.id,document:"plan.pdf",pages:2});ok(job);
 ok(spool.advance());
 ok(f.registry.updateAsset(f.printer.id,{status:"Hors service"}));
 const fail=spool.syncPrinterState();assert.equal(fail.code,"printer_offline");assert.equal(fail.job.status,"erreur");
 assert.equal(spool.retry(job.job.id).code,"printer_unavailable");
 ok(f.registry.updateAsset(f.printer.id,{status:"En service"}));
 ok(spool.retry(job.job.id));ok(spool.advance());ok(spool.advance());
 assert.equal(spool.getJobs()[0].status,"imprime");
});
test("Impression 9100 : conservation de la file après export et restauration",()=>{
 const f=fixture();f.cable();f.ip(f.pc,"192.168.10.10");f.ip(f.printer,"192.168.10.20");
 const spool=f.service();ok(spool.submit({sourceAssetId:f.pc.id,document:"rapport.pdf",pages:1}));
 ok(spool.advance());
 const saved=spool.exportState();
 const restoreRegistry=restoreAssetRegistry(f.registry.exportState());
 const restored=createPrintServiceV1({registry:restoreRegistry,printerAssetId:f.printer.id,saved});
 assert.deepEqual(restored.exportState(),saved);
 ok(restored.advance());assert.equal(restored.getJobs()[0].status,"imprime");
 assert.equal(spool.getJobs()[0].status,"en_cours");
 const wrong=structuredClone(saved);wrong.jobs.push({...wrong.jobs[0]});
 assert.throws(()=>createPrintServiceV1({registry:f.registry,printerAssetId:f.printer.id,saved:wrong}));
});

test("Impression V1.4 : panne avant traitement conserve tous les travaux en attente et reprise FIFO",()=>{
 const f=fixture();f.cable();f.ip(f.pc,"192.168.10.10");f.ip(f.printer,"192.168.10.20");
 const spool=f.service();
 ok(spool.submit({sourceAssetId:f.pc.id,document:"premier.pdf",pages:2}));
 ok(spool.submit({sourceAssetId:f.pc.id,document:"second.pdf",pages:4}));
 ok(f.registry.updateAsset(f.printer.id,{status:"Hors service"}));
 assert.equal(spool.syncPrinterState().code,"queue_paused");
 assert.equal(spool.advance().code,"queue_paused");
 assert.deepEqual(spool.getJobs().map(j=>j.status),["en_attente","en_attente"]);
 ok(f.registry.updateAsset(f.printer.id,{status:"En service"}));
 assert.equal(spool.syncPrinterState().code,"printer_ready");
 assert.equal(spool.advance().job.id,"job-1");
 assert.equal(spool.advance().job.status,"imprime");
 assert.equal(spool.advance().job.id,"job-2");
 assert.equal(spool.advance().job.status,"imprime");
});
test("Impression V1.4 : travail en cours échoue, le suivant reste en attente",()=>{
 const f=fixture();f.cable();f.ip(f.pc,"192.168.10.10");f.ip(f.printer,"192.168.10.20");
 const spool=f.service();
 ok(spool.submit({sourceAssetId:f.pc.id,document:"premier.pdf",pages:2}));
 ok(spool.submit({sourceAssetId:f.pc.id,document:"second.pdf",pages:4}));
 assert.equal(spool.advance().job.status,"en_cours");
 ok(f.registry.updateAsset(f.printer.id,{status:"Hors service"}));
 const stopped=spool.syncPrinterState();
 assert.equal(stopped.code,"printer_offline");
 assert.deepEqual(spool.getJobs().map(j=>j.status),["erreur","en_attente"]);
 assert.equal(spool.advance().code,"queue_paused");
 assert.deepEqual(spool.getJobs().map(j=>j.status),["erreur","en_attente"]);
 ok(f.registry.updateAsset(f.printer.id,{status:"En service"}));
 assert.equal(spool.advance().job.id,"job-2");
 assert.equal(spool.advance().job.status,"imprime");
 ok(spool.retry("job-1"));
 assert.equal(spool.advance().job.id,"job-1");
 assert.equal(spool.advance().job.status,"imprime");
});


test("Impression V1.7 : pourcentages, alertes et traitement sans usure automatique",()=>{
 const f=fixture();f.cable();f.ip(f.pc,"192.168.10.10");f.ip(f.printer,"192.168.10.20");
 const spool=f.service();
 for(const level of [100,11,10,1]){
  ok(f.registry.setAssetPrinterConsumables(f.printer.id,{toner:level,drum:level}));
  ok(spool.submit({sourceAssetId:f.pc.id,document:"niveau-"+level+".pdf",pages:3}));
  assert.equal(spool.advance().code,"job_processing");
  assert.equal(spool.advance().code,"job_printed");
  assert.deepEqual(f.registry.getAsset(f.printer.id).printerConsumables,{toner:level,drum:level});
 }
 const before=f.registry.getAsset(f.printer.id).printerConsumables;
 for(const invalid of [-1,101,2.5,NaN]){
  assert.equal(f.registry.setAssetPrinterConsumables(f.printer.id,{toner:invalid,drum:50}).success,false);
 }
 assert.deepEqual(f.registry.getAsset(f.printer.id).printerConsumables,before);
});
test("Impression V1.7 : toner vide puis tambour vide suspendent sans perdre les travaux",()=>{
 const f=fixture();f.cable();f.ip(f.pc,"192.168.10.10");f.ip(f.printer,"192.168.10.20");
 const spool=f.service();
 ok(spool.submit({sourceAssetId:f.pc.id,document:"un.pdf",pages:1}));
 ok(spool.submit({sourceAssetId:f.pc.id,document:"deux.pdf",pages:2}));
 ok(f.registry.setAssetPrinterConsumables(f.printer.id,{toner:0,drum:80}));
 assert.equal(spool.advance().code,"consumable_empty");
 assert.deepEqual(spool.getJobs().map(j=>j.status),["en_attente","en_attente"]);
 ok(f.registry.setAssetPrinterConsumables(f.printer.id,{toner:50,drum:0}));
 assert.equal(spool.advance().code,"consumable_empty");
 assert.deepEqual(spool.getJobs().map(j=>j.status),["en_attente","en_attente"]);
 ok(f.registry.setAssetPrinterConsumables(f.printer.id,{toner:50,drum:40}));
 assert.equal(spool.advance().job.id,"job-1");
 assert.equal(spool.advance().job.status,"imprime");
 assert.equal(spool.advance().job.id,"job-2");
 assert.equal(spool.advance().job.status,"imprime");
});
test("Impression V1.7 : restauration des niveaux et compatibilité des anciennes sauvegardes",()=>{
 const f=fixture();
 ok(f.registry.setAssetPrinterConsumables(f.printer.id,{toner:7,drum:0}));
 const saved=f.registry.exportState(),spool=f.service(),queue=spool.exportState();
 const restored=restoreAssetRegistry(saved);
 assert.deepEqual(restored.getAsset(f.printer.id).printerConsumables,{toner:7,drum:0});
 assert.deepEqual(createPrintServiceV1({registry:restored,printerAssetId:f.printer.id,saved:queue}).exportState(),queue);
 const invalid=structuredClone(saved);invalid.assets.find(a=>a.id===f.printer.id).printerConsumables.toner=101;
 assert.throws(()=>restoreAssetRegistry(invalid));
 const legacy=structuredClone(saved);delete legacy.assets.find(a=>a.id===f.printer.id).printerConsumables;
 assert.deepEqual(restoreAssetRegistry(legacy).getAsset(f.printer.id).printerConsumables,{toner:100,drum:100});
});


test("Impression V1.8 : un PIN non libéré ne bloque pas les documents normaux",()=>{
 const f=fixture();f.cable();f.ip(f.pc,"192.168.10.10");f.ip(f.printer,"192.168.10.20");
 const spool=f.service();
 const a=spool.submit({sourceAssetId:f.pc.id,document:"prive.pdf",pages:1,secure:true,pin:"0427"});ok(a);
 ok(spool.submit({sourceAssetId:f.pc.id,document:"public2.pdf",pages:1}));
 ok(spool.submit({sourceAssetId:f.pc.id,document:"public3.pdf",pages:1}));
 assert.equal(a.job.security.pin,undefined);
 assert.equal(spool.getJobs()[0].security.released,false);
 assert.equal(spool.advance().job.id,"job-2");ok(spool.advance());
 assert.equal(spool.advance().job.id,"job-3");ok(spool.advance());
 assert.equal(spool.advance().code,"pin_required");
 assert.deepEqual(spool.getJobs().map(j=>j.status),["en_attente","imprime","imprime"]);
 assert.equal(spool.release("job-1","1111").code,"incorrect_pin");
 assert.equal(spool.getJobs()[0].security.released,false);
 ok(spool.release("job-1","0427"));
 assert.equal(spool.advance().job.id,"job-1");
 assert.equal(spool.advance().job.status,"imprime");
});
test("Impression V1.8 : libération du PIN rejoint la fin de la file prête",()=>{
 const f=fixture();f.cable();f.ip(f.pc,"192.168.10.10");f.ip(f.printer,"192.168.10.20");
 const spool=f.service();
 ok(spool.submit({sourceAssetId:f.pc.id,document:"prive.pdf",pages:1,secure:true,pin:"0427"}));
 ok(spool.submit({sourceAssetId:f.pc.id,document:"normal2.pdf",pages:1}));
 ok(spool.submit({sourceAssetId:f.pc.id,document:"normal3.pdf",pages:1}));
 assert.equal(spool.release("job-1","0427").code,"job_released");
 assert.equal(spool.advance().job.id,"job-2");ok(spool.advance());
 assert.equal(spool.advance().job.id,"job-3");ok(spool.advance());
 assert.equal(spool.advance().job.id,"job-1");ok(spool.advance());
 assert.deepEqual(spool.getJobs().map(j=>j.status),["imprime","imprime","imprime"]);
});
test("Impression V1.8 : contrôle du PIN, zéros initiaux et confidentialité de la liste",()=>{
 const f=fixture();f.cable();f.ip(f.pc,"192.168.10.10");f.ip(f.printer,"192.168.10.20");
 const spool=f.service();
 for(const pin of ["427","12345","1abc",427,""])assert.equal(spool.submit({sourceAssetId:f.pc.id,document:"test.pdf",pages:1,secure:true,pin}).code,"invalid_pin");
 assert.equal(spool.getJobs().length,0);
 ok(spool.submit({sourceAssetId:f.pc.id,document:"secret.pdf",pages:1,secure:true,pin:"0001"}));
 assert.equal(JSON.stringify(spool.getJobs()).includes("0001"),false);
 assert.equal(spool.release("job-1","001").code,"incorrect_pin");
 assert.equal(spool.release("job-1","0001").success,true);
 assert.equal(spool.release("job-1","0001").code,"not_protected");
});
test("Impression V1.8 : export/restauration avant et après libération, ancienne file V1.7",()=>{
 const f=fixture();f.cable();f.ip(f.pc,"192.168.10.10");f.ip(f.printer,"192.168.10.20");
 const spool=f.service();
 ok(spool.submit({sourceAssetId:f.pc.id,document:"secret.pdf",pages:1,secure:true,pin:"0427"}));
 ok(spool.submit({sourceAssetId:f.pc.id,document:"normal.pdf",pages:1}));
 const copyOfRegistry=restoreAssetRegistry(f.registry.exportState());
 const before=spool.exportState();
 const restored=createPrintServiceV1({registry:copyOfRegistry,printerAssetId:f.printer.id,saved:before});
 assert.deepEqual(restored.exportState(),before);
 assert.equal(restored.getJobs()[0].security.pin,undefined);
 assert.equal(restored.release("job-1","0427").success,true);
 const after=restored.exportState();
 const restoredAgain=createPrintServiceV1({registry:copyOfRegistry,printerAssetId:f.printer.id,saved:after});
 assert.deepEqual(restoredAgain.exportState(),after);
 assert.equal(restoredAgain.advance().job.id,"job-2");
 ok(restoredAgain.advance());
 assert.equal(restoredAgain.advance().job.id,"job-1");
 const legacy={version:1,printerAssetId:f.printer.id,enabled:true,nextJobId:3,jobs:[
  {id:"job-1",sourceAssetId:f.pc.id,document:"ancien1",pages:1,status:"en_attente",error:null},
  {id:"job-2",sourceAssetId:f.pc.id,document:"ancien2",pages:1,status:"en_attente",error:null}
 ]};
 const old=createPrintServiceV1({registry:copyOfRegistry,printerAssetId:f.printer.id,saved:legacy});
 assert.deepEqual(old.exportState(),legacy);
 ok(old.submit({sourceAssetId:f.pc.id,document:"nouveau",pages:1,secure:true,pin:"9876"}));
 ok(old.release("job-3","9876"));
 assert.equal(old.advance().job.id,"job-1");ok(old.advance());
 assert.equal(old.advance().job.id,"job-2");ok(old.advance());
 assert.equal(old.advance().job.id,"job-3");
});
test("Impression V1.8 : suspension pour consommable vide, PIN et reprise",()=>{
 const f=fixture();f.cable();f.ip(f.pc,"192.168.10.10");f.ip(f.printer,"192.168.10.20");
 const spool=f.service();
 ok(spool.submit({sourceAssetId:f.pc.id,document:"protege.pdf",pages:1,secure:true,pin:"0427"}));
 ok(spool.submit({sourceAssetId:f.pc.id,document:"normal.pdf",pages:1}));
 ok(f.registry.setAssetPrinterConsumables(f.printer.id,{toner:0,drum:90}));
 assert.equal(spool.advance().code,"consumable_empty");
 assert.equal(spool.release("job-1","0427").success,true);
 assert.deepEqual(spool.getJobs().map(j=>j.status),["en_attente","en_attente"]);
 ok(f.registry.setAssetPrinterConsumables(f.printer.id,{toner:100,drum:90}));
 assert.equal(spool.advance().job.id,"job-2");ok(spool.advance());
 assert.equal(spool.advance().job.id,"job-1");
});

function colorFixture(){
 const registry=createAssetRegistry();
 const printerProfile=installColorPrinterProfile(registry).profile;
 const pcProfile=registry.createProfile("PC test couleur").profile;
 ok(registry.addPortGroup(pcProfile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1,digits:2}));
 const printer=registry.createAsset(printerProfile.id,{name:"IMP-COLOR"}).asset;
 const pc=registry.createAsset(pcProfile.id,{name:"PC-COULEUR"}).asset;
 const wire=registry.createCable().cable;
 ok(registry.connectCableEnd(wire.id,0,pc.ports[0].id));
 ok(registry.connectCableEnd(wire.id,1,printer.ports[0].id));
 for(const [asset,address] of [[pc,"192.168.10.10"],[printer,"192.168.10.20"]]){
  ok(registry.setAssetInterfaceIpv4(asset.id,asset.ports[0].id,{mode:"static",status:"connected",address,prefix:24,gateway:null,dns:[]}));
 }
 return {registry,printer,pc,service:()=>createPrintServiceV1({registry,printerAssetId:printer.id})};
}
test("Impression V1.9 : profil couleur, quatre toners et tambour indépendants",()=>{
 const f=colorFixture(),a=f.registry.getAsset(f.printer.id);
 assert.deepEqual(a.printerConsumables,{toner:100,cyan:100,magenta:100,yellow:100,drum:100});
 ok(f.registry.setAssetPrinterConsumables(f.printer.id,{toner:80,cyan:5,magenta:35,yellow:0,drum:75}));
 assert.deepEqual(f.service().getStatus().consumables,{toner:80,cyan:5,magenta:35,yellow:0,drum:75});
 const invalid={toner:80,cyan:101,magenta:35,yellow:0,drum:75};
 assert.equal(f.registry.setAssetPrinterConsumables(f.printer.id,invalid).success,false);
});
test("Impression V1.9 : toner couleur vide ne bloque pas noir et blanc",()=>{
 const f=colorFixture(),spool=f.service();
 ok(f.registry.setAssetPrinterConsumables(f.printer.id,{toner:70,cyan:0,magenta:20,yellow:35,drum:90}));
 ok(spool.submit({sourceAssetId:f.pc.id,document:"photo.pdf",pages:2,printMode:"color"}));
 ok(spool.submit({sourceAssetId:f.pc.id,document:"lettre.pdf",pages:1,printMode:"mono"}));
 assert.equal(spool.advance().job.id,"job-2");
 assert.equal(spool.advance().job.status,"imprime");
 assert.equal(spool.advance().code,"color_toner_empty");
 assert.deepEqual(spool.getJobs().map(j=>j.status),["en_attente","imprime"]);
 ok(f.registry.setAssetPrinterConsumables(f.printer.id,{toner:70,cyan:1,magenta:20,yellow:35,drum:90}));
 assert.equal(spool.advance().job.id,"job-1");ok(spool.advance());
 assert.deepEqual(spool.getJobs().map(j=>j.status),["imprime","imprime"]);
});
test("Impression V1.9 : toner noir et tambour vides bloquent les deux modes",()=>{
 const f=colorFixture(),spool=f.service();
 ok(spool.submit({sourceAssetId:f.pc.id,document:"photo.pdf",pages:1,printMode:"color",secure:true,pin:"0427"}));
 ok(spool.submit({sourceAssetId:f.pc.id,document:"texte.pdf",pages:1,printMode:"mono"}));
 assert.equal(spool.release("job-1","0427").success,true);
 ok(f.registry.setAssetPrinterConsumables(f.printer.id,{toner:0,cyan:100,magenta:100,yellow:100,drum:80}));
 assert.equal(spool.advance().code,"consumable_empty");
 ok(f.registry.setAssetPrinterConsumables(f.printer.id,{toner:60,cyan:100,magenta:100,yellow:100,drum:0}));
 assert.equal(spool.advance().code,"consumable_empty");
 ok(f.registry.setAssetPrinterConsumables(f.printer.id,{toner:60,cyan:100,magenta:100,yellow:100,drum:80}));
 assert.equal(spool.advance().job.id,"job-2");ok(spool.advance());
 assert.equal(spool.advance().job.id,"job-1");ok(spool.advance());
});
test("Impression V1.9 : sauvegardes couleur, PIN et sauvegardes monochromes V1.8",()=>{
 const f=colorFixture(),spool=f.service();
 ok(f.registry.setAssetPrinterConsumables(f.printer.id,{toner:55,cyan:4,magenta:0,yellow:30,drum:77}));
 ok(spool.submit({sourceAssetId:f.pc.id,document:"confidentiel.pdf",pages:1,printMode:"color",secure:true,pin:"0427"}));
 ok(spool.submit({sourceAssetId:f.pc.id,document:"normal.pdf",pages:1}));
 const reg=restoreAssetRegistry(f.registry.exportState());
 const saved=spool.exportState();
 const copy=createPrintServiceV1({registry:reg,printerAssetId:f.printer.id,saved});
 assert.deepEqual(copy.exportState(),saved);
 assert.deepEqual(reg.getAsset(f.printer.id).printerConsumables,{toner:55,cyan:4,magenta:0,yellow:30,drum:77});
 assert.equal(copy.advance().job.id,"job-2");
 assert.equal(copy.release("job-1","0427").success,true);
 const mono=fixture();mono.cable();mono.ip(mono.pc,"192.168.10.10");mono.ip(mono.printer,"192.168.10.20");
 assert.equal(mono.service().submit({sourceAssetId:mono.pc.id,document:"photo.pdf",pages:1,printMode:"color"}).code,"color_unavailable");
 ok(mono.service().submit({sourceAssetId:mono.pc.id,document:"texte.pdf",pages:1}));
});
