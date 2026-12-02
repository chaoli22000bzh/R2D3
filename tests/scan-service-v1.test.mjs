import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,restoreAssetRegistry,installColorMfcProfile,installColorPrinterProfile} from "../src/asset-profiles.js";
import {createScanServiceV1,SCAN_DESTINATION_TYPES} from "../src/scan-service-v1.js";
import {createPrintServiceV1} from "../src/print-service-v1.js";
function fixture(){
 const registry=createAssetRegistry();
 const profile=installColorMfcProfile(registry).profile;
 const mfc=registry.createAsset(profile.id,{name:"MFC-01"}).asset;
 return {registry,mfc,scan:createScanServiceV1({registry,mfcAssetId:mfc.id})};
}
const request={document:"scan001.pdf",destination:"usb_key"};
test("Scan V1 : les quatre destinations sont reconnues mais aucun transfert n'est annoncé",()=>{
 const {scan}=fixture();
 assert.deepEqual(SCAN_DESTINATION_TYPES,["usb_key","smb","smtp","cloud"]);
 for(const destination of SCAN_DESTINATION_TYPES){
  const r=scan.submit({...request,destination});
  assert.equal(r.success,false);assert.equal(r.code,destination==="usb_key"?"usb_absent":"destination_not_implemented");
  assert.equal(r.attempt.status,"erreur");
 }
 assert.equal(scan.getAttempts().length,4);
});
test("Scan V1 : requêtes invalides refusées sans mutation",()=>{
 const {scan}=fixture(),before=scan.exportState();
 for(const document of ["","scan.exe","../scan.pdf","a/b.pdf","a\\b.pdf",".pdf","a\n.pdf",null]){
  assert.equal(scan.submit({...request,document}).code,"invalid_document");
 }
 assert.equal(scan.submit({...request,destination:"ftp"}).code,"invalid_destination");
 assert.equal(scan.submit(null).code,"invalid_request");
 assert.deepEqual(scan.exportState(),before);
});
test("Scan V1 : absence du composant Scanner et réinstallation",()=>{
 const {registry,mfc,scan}=fixture();
 assert.equal(registry.removeAssetComponent(mfc.id,"scanner","scanner-1").success,true);
 assert.equal(scan.submit(request).code,"scanner_missing");
 assert.equal(registry.addAssetComponent(mfc.id,"scanner").success,true);
 assert.equal(scan.submit(request).code,"usb_absent");
});
test("Scan V1 : état matériel lu à chaque tentative",()=>{
 const {registry,mfc,scan}=fixture();
 // Le service doit lire le registre et non conserver une copie de l'actif.
 assert.equal(registry.removeAsset(mfc.id).success,true);
 assert.equal(scan.submit(request).code,"asset_missing");
});
test("Scan V1 : refus d'une imprimante autonome",()=>{
 const registry=createAssetRegistry(),p=installColorPrinterProfile(registry).profile;
 const a=registry.createAsset(p.id,{name:"PRINTER"}).asset;
 assert.throws(()=>createScanServiceV1({registry,mfcAssetId:a.id}),/multifonction/);
});
test("Scan V1 : export/restauration sans rejouer les tentatives",()=>{
 const {registry,mfc,scan}=fixture();
 scan.submit(request);scan.submit({...request,destination:"smb"});
 const saved=scan.exportState();
 const restored=createScanServiceV1({registry:restoreAssetRegistry(registry.exportState()),mfcAssetId:mfc.id,saved});
 assert.deepEqual(restored.exportState(),saved);
 assert.equal(restored.submit(request).attempt.id,"scan-3");
 assert.equal(scan.getAttempts().length,2);
});
test("Scan V1 : sauvegardes incohérentes et succès fictifs refusés",()=>{
 const {registry,mfc,scan}=fixture();scan.submit(request);
 const saved=scan.exportState();
 for(const patch of [{nextScanId:7},{mfcAssetId:"other"},{version:99},{attempts:[{...saved.attempts[0],status:"termine"}]}]){
  assert.throws(()=>createScanServiceV1({registry,mfcAssetId:mfc.id,saved:{...saved,...patch}}),/invalide/);
 }
});
test("Scan V1 : isolation des instances et copies d'état",()=>{
 const {registry,mfc,scan}=fixture();
 const second=createScanServiceV1({registry,mfcAssetId:mfc.id});
 const r=scan.submit(request);r.attempt.code="fake";
 const history=scan.getAttempts();history[0].document="changed.pdf";
 assert.equal(scan.getAttempts()[0].document,request.document);
 assert.equal(scan.getAttempts()[0].code,"usb_absent");
 assert.equal(second.getAttempts().length,0);
});
test("Scan V1 : aucune mutation de l'impression ni du registre",()=>{
 const {registry,mfc,scan}=fixture();
 const print=createPrintServiceV1({registry,printerAssetId:mfc.id});
 const hardware=registry.exportState(),queue=print.exportState();
 scan.submit(request);
 assert.deepEqual(registry.exportState(),hardware);
 assert.deepEqual(print.exportState(),queue);
});
test("Scan V1 : multifonction hors service",()=>{
 const {registry,mfc,scan}=fixture();
 assert.equal(registry.updateAsset(mfc.id,{status:"Hors service"}).success,true);
 assert.equal(scan.submit(request).code,"asset_offline");
 assert.equal(registry.updateAsset(mfc.id,{status:"En service"}).success,true);
 assert.equal(scan.submit(request).code,"usb_absent");
});

test("Scan V1 : PC USB exclu, même avec un identifiant de PC",()=>{
 const {scan}=fixture(),before=scan.exportState();
 const r=scan.submit({document:"scan001.pdf",destination:"pc_usb",targetAssetId:"pc-1"});
 assert.equal(r.success,false);
 assert.equal(r.code,"invalid_destination");
 assert.deepEqual(scan.exportState(),before);
});
test("Scan V1 : ancienne sauvegarde PC USB refusée sans perte silencieuse",()=>{
 const {registry,mfc,scan}=fixture();
 scan.submit(request);
 const saved=scan.exportState();
 saved.attempts[0]={id:"scan-1",document:"scan001.pdf",destination:"pc_usb",status:"termine",code:"scan_completed",message:"Document numérisé vers le PC USB.",targetAssetId:"pc-1"};
 assert.throws(()=>createScanServiceV1({registry,mfcAssetId:mfc.id,saved}),/Historique de numérisation invalide/);
});

function usbFixture(){
 const f=fixture();
 const r=f.registry.addExtension(f.mfc.id,{type:"usb-a",prefix:"USB",start:1,count:1,digits:2});
 assert.equal(r.success,true);
 return {...f,port:r.ports[0]};
}
test("Clé USB : port requis, insertion directe, retrait et documents",()=>{
 const {registry,mfc,scan}=fixture();
 assert.equal(scan.insertUsbKey().code,"usb_port_missing");
 const ext=registry.addExtension(mfc.id,{type:"usb-a",prefix:"USB",start:1,count:1,digits:2});
 assert.equal(ext.success,true);
 assert.equal(scan.submit(request).code,"usb_absent");
 assert.equal(scan.insertUsbKey().code,"usb_inserted");
 assert.equal(scan.insertUsbKey().code,"usb_already_inserted");
 assert.equal(scan.submit(request).code,"scan_completed");
 assert.deepEqual(scan.getUsbKey().documents,[{document:"scan001.pdf"}]);
 assert.equal(scan.removeUsbKey().code,"usb_removed");
 assert.equal(scan.submit(request).code,"usb_absent");
 assert.equal(scan.getUsbKey().documents.length,0);
 assert.equal(scan.insertUsbKey().success,true);
 assert.equal(scan.getUsbKey().documents.length,1);
});
test("Clé USB : port occupé par un câble, aucun transfert",()=>{
 const {registry,port,scan}=usbFixture();
 const cable=registry.createCable({connectors:["usb-a-plug","usb-b-plug"]}).cable;
 assert.equal(registry.connectCableEnd(cable.id,0,port.id).success,true);
 assert.equal(scan.insertUsbKey().code,"usb_port_occupied");
 assert.equal(registry.disconnectCableEnd(cable.id,0).success,true);
 assert.equal(scan.insertUsbKey().success,true);
 assert.equal(registry.connectCableEnd(cable.id,0,port.id).success,true);
 assert.equal(scan.submit(request).code,"usb_port_occupied");
 assert.equal(scan.getUsbKey().documents.length,0);
});
test("Clé USB : état du MFC et présence du Scanner contrôlés",()=>{
 const {registry,mfc,scan}=usbFixture();
 assert.equal(scan.insertUsbKey().success,true);
 registry.updateAsset(mfc.id,{status:"Hors service"});
 assert.equal(scan.submit(request).code,"asset_offline");
 registry.updateAsset(mfc.id,{status:"En service"});
 registry.removeAssetComponent(mfc.id,"scanner","scanner-1");
 assert.equal(scan.submit(request).code,"scanner_missing");
 assert.equal(scan.getUsbKey().documents.length,0);
});
test("Clé USB : sauvegarde et restauration, aucun rejeu",()=>{
 const {registry,mfc,scan}=usbFixture();
 scan.insertUsbKey();scan.submit(request);
 const saved=scan.exportState();
 const restored=createScanServiceV1({registry:restoreAssetRegistry(registry.exportState()),mfcAssetId:mfc.id,saved});
 assert.deepEqual(restored.exportState(),saved);
 assert.deepEqual(restored.getUsbKey(),scan.getUsbKey());
 assert.equal(restored.submit({...request,document:"scan002.pdf"}).success,true);
 assert.equal(restored.getUsbKey().documents.length,2);
 assert.equal(scan.getUsbKey().documents.length,1);
});
test("Clé USB : reprise du socle V1 sans travaux ni support inventés",()=>{
 const {registry,mfc,scan}=fixture();
 const saved=scan.exportState();saved.version=1;delete saved.storage;
 const restored=createScanServiceV1({registry,mfcAssetId:mfc.id,saved});
 assert.equal(restored.getUsbKey().inserted,false);
 assert.equal(restored.exportState().version,3);
});

test("StorageCore : même clé transférée vers un vrai actif PC et historique indépendant",()=>{
 const {registry,mfc,scan}=usbFixture();
 const p=registry.createProfile("PC stockage test").profile;
 assert.equal(registry.addPortGroup(p.id,{type:"usb-a",prefix:"USB",start:1,count:1,digits:2}).success,true);
 const pc=registry.createAsset(p.id,{name:"PC-USB"}).asset;
 scan.insertUsbKey();assert.equal(scan.submit(request).success,true);
 assert.equal(scan.submit(request).code,"usb_file_exists");
 assert.equal(scan.removeUsbKey().success,true);
 const storage=scan.getStorage(),spaceId=scan.getUsbSpaceId();
 assert.equal(storage.mountUsb({spaceId,assetId:pc.id,portId:pc.ports[0].id,letter:"D:"}).success,true);
 assert.deepEqual(storage.listFiles({assetId:pc.id,letter:"D:"}).files,["scan001.pdf"]);
 assert.deepEqual(scan.getUsbKey().documents,[]);
 assert.equal(scan.getAttempts().length,2);
 assert.equal(scan.insertUsbKey().code,"usb_already_inserted");
});
test("StorageCore : migration V2 ponctuelle puis stockage autonome",()=>{
 const {registry,mfc,scan,port}=usbFixture();scan.insertUsbKey();scan.submit(request);
 const saved=scan.exportState();saved.version=2;saved.usbPortId=port.id;delete saved.storage;
 const r=createScanServiceV1({registry,mfcAssetId:mfc.id,saved});
 assert.deepEqual(r.getUsbKey().documents,[{document:"scan001.pdf"}]);
 assert.equal(r.exportState().version,3);
});

test("Scan SMB : dépôt, journal et restauration indépendants de la clé",()=>{const {registry,mfc}=fixture();let calls=0;const smbClient={deposit(config,name){calls++;assert.equal(name,"scan001.pdf");return calls===1?{success:true,code:"smb_file_created"}:{success:false,code:"server_unreachable"};}};const scan=createScanServiceV1({registry,mfcAssetId:mfc.id,smbClient});const req={destination:"smb",document:"scan001.pdf",config:{password:"secret fictif"}};assert.equal(scan.submit(req).code,"scan_completed");assert.equal(scan.submit(req).code,"smb_server_unreachable");assert.equal(scan.getUsbKey().documents.length,0);const saved=scan.exportState();assert.equal(JSON.stringify(saved).includes("secret fictif"),false);assert.deepEqual(createScanServiceV1({registry,mfcAssetId:mfc.id,saved}).exportState(),saved);assert.equal(calls,2);});

test("Scan SMB : auteur historique stable et aucun secret, USB sans auteur",()=>{const {registry,mfc}=fixture();let actor={accountId:"a1",label:"CYBERNET\\jmartin",password:"secret"};const smbClient={getIdentity:()=>actor,deposit:()=>({success:true,code:"smb_file_created"})};const scan=createScanServiceV1({registry,mfcAssetId:mfc.id,smbClient});scan.submit({destination:"smb",document:"julie.pdf"});actor={accountId:"a2",label:"CYBERNET\\pdupont"};scan.submit({destination:"smb",document:"pierre.pdf"});scan.submit(request);const saved=scan.exportState();assert.deepEqual(saved.attempts.map(a=>a.author),[{accountId:"a1",label:"CYBERNET\\jmartin"},{accountId:"a2",label:"CYBERNET\\pdupont"},undefined]);assert.equal(JSON.stringify(saved).includes("secret"),false);assert.deepEqual(createScanServiceV1({registry,mfcAssetId:mfc.id,saved}).exportState(),saved);});

test("Scan SMB : incidents journalisés avec auteur et restaurés sans rejeu",()=>{const {registry,mfc}=fixture();let code="server_unreachable",calls=0;const smbClient={getIdentity:()=>({accountId:"a1",label:"CYBERNET\\jmartin"}),deposit:()=>{calls++;return {success:false,code};}};const scan=createScanServiceV1({registry,mfcAssetId:mfc.id,smbClient});for(const value of ["server_unreachable","service_unavailable","network_status_unknown","service_status_unknown","domain_controller_unavailable","domain_status_unknown"]){code=value;const r=scan.submit({destination:"smb",document:"scan.pdf"});assert.equal(r.code,"smb_"+value);assert.equal(r.attempt.status,"erreur");assert.equal(r.attempt.author.label,"CYBERNET\\jmartin");}const saved=scan.exportState();assert.deepEqual(createScanServiceV1({registry,mfcAssetId:mfc.id,saved}).exportState(),saved);assert.equal(calls,6);});

test("SMTP scan : journal final, erreur réseau, reprise et restauration sans rejeu",()=>{
 const {registry,mfc}=fixture();let calls=0,reachable=false;
 const smtpClient={send(config,to,document){calls++;assert.equal(to,"technicien@cybernet.fr");assert.equal(document,"scan001.pdf");return reachable?{success:true}:{success:false,code:"smtp_unreachable"};}};
 const scan=createScanServiceV1({registry,mfcAssetId:mfc.id,smtpClient});
 const req={destination:"smtp",document:"scan001.pdf",to:"technicien@cybernet.fr",config:{password:"secret"}};
 assert.equal(scan.submit(req).code,"smtp_unreachable");
 reachable=true;assert.equal(scan.submit(req).success,true);
 const saved=scan.exportState();assert.equal(saved.attempts.length,2);
 assert.equal(saved.attempts[1].message,"Document envoyé par e-mail.");
 assert.ok(!JSON.stringify(saved).includes("secret"));
 const restored=createScanServiceV1({registry,mfcAssetId:mfc.id,smtpClient,saved});
 assert.deepEqual(restored.exportState(),saved);assert.equal(calls,2);
});

test("Cloud scan : auteur, panne pendant dépôt, succès, restauration sans rejeu",()=>{
 const {registry,mfc}=fixture();let calls=0,reachable=false;
 const cloudClient={getIdentity:()=>({accountId:"julie",label:"Julie Martin"}),deposit(config,document){calls++;assert.equal(config.folderId,"scan-j");assert.equal(document,"scan001.pdf");return reachable?{success:true,code:"deposited"}:{success:false,code:"network_unreachable",networkCode:"dns_failed"};}};
 const scan=createScanServiceV1({registry,mfcAssetId:mfc.id,cloudClient});
 const req={destination:"cloud",document:"scan001.pdf",config:{folderId:"scan-j"}};
 assert.equal(scan.submit(req).code,"cloud_dns_failed");
 reachable=true;assert.equal(scan.submit(req).success,true);
 const saved=scan.exportState();assert.equal(saved.attempts.length,2);
 assert.deepEqual(saved.attempts[1].author,{accountId:"julie",label:"Julie Martin"});
 assert.equal(saved.attempts[1].message,"Document enregistré dans le Cloud.");
 assert.deepEqual(createScanServiceV1({registry,mfcAssetId:mfc.id,cloudClient,saved}).exportState(),saved);assert.equal(calls,2);
});
