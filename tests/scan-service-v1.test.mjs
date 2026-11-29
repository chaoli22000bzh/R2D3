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
const request={document:"scan001.pdf",destination:"pc_usb"};
test("Scan V1 : les cinq destinations sont reconnues mais aucun transfert n'est annoncé",()=>{
 const {scan}=fixture();
 assert.deepEqual(SCAN_DESTINATION_TYPES,["pc_usb","smb","smtp","usb_key","cloud"]);
 for(const destination of SCAN_DESTINATION_TYPES){
  const r=scan.submit({...request,destination});
  assert.equal(r.success,false);assert.equal(r.code,"destination_not_implemented");
  assert.equal(r.attempt.status,"erreur");
 }
 assert.equal(scan.getAttempts().length,5);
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
 assert.equal(scan.submit(request).code,"destination_not_implemented");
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
 for(const patch of [{nextScanId:7},{mfcAssetId:"other"},{version:2},{attempts:[{...saved.attempts[0],status:"termine"}]}]){
  assert.throws(()=>createScanServiceV1({registry,mfcAssetId:mfc.id,saved:{...saved,...patch}}),/invalide/);
 }
});
test("Scan V1 : isolation des instances et copies d'état",()=>{
 const {registry,mfc,scan}=fixture();
 const second=createScanServiceV1({registry,mfcAssetId:mfc.id});
 const r=scan.submit(request);r.attempt.code="fake";
 const history=scan.getAttempts();history[0].document="changed.pdf";
 assert.equal(scan.getAttempts()[0].document,request.document);
 assert.equal(scan.getAttempts()[0].code,"destination_not_implemented");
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
 // Etat de fonctionnement canonique du registre, pas un état propre au Scanner.
 const offline={...registry.getAsset(mfc.id),status:"Hors service"};
 const service=createScanServiceV1({registry:{
  getProfile:id=>registry.getProfile(id),getAsset:id=>id===mfc.id?offline:registry.getAsset(id)
 },mfcAssetId:mfc.id});
 assert.equal(service.submit(request).code,"asset_offline");
 assert.equal(scan.submit(request).code,"destination_not_implemented");
});
