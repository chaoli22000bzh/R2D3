import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,installMonochromePrinterProfile,restoreAssetRegistry} from "../src/asset-profiles.js";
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
