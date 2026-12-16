// G7 ordered manifest. Each original test is executed once unless coverage differs.
import {join} from "node:path";
import {fixturePaths} from "./fixtures.mjs";
const v30="tests/recette-v30/";
const hist="tests/";
const p30="http://127.0.0.1:3000/";
const p66="http://127.0.0.1:8766/";
export function makeJobs(root,out,chromiumPath){
 const f=fixturePaths(out),migration=join(out,"bk-migration");
 const env={PRODUCT_URL:p30+"index.html",PRODUCT_PATH:"index.html",RUNNER_TEMP:out,
  R2D3_URL:p66,CONVERGENCE_GENERALE_URL:p30+"recette-convergence-generale-v27/",
  CONVERGENCE_URL:p30+"recette-convergence-fonctionnelle-v26/banc.html",
  NETWORK_LIBRARY_URL:p66+"recette-bibliotheque-profils-v27/",R2D3_R210_EXPORT:f.r210,
  NETWORK_TOOLS_URL:p66+"assembly-park-demo/",ARCHIR_BASE_URL:p66,ARCHIR_URL:p66+"assembly-park-demo/",
  RECETTE_URL:p30.slice(0,-1),WIFI_V29_URL:p66+"recette-wifi-v29/",
  DIAGNOSTIC_URL:p66+"tests/fixtures/diagnostic-native-v29.html",DIAGNOSTIC_PRODUCT_URL:p30+"index.html",
  CHROMIUM:chromiumPath,CHROMIUM_PATH:chromiumPath,CHROMIUM_EXECUTABLE:chromiumPath,
  BK_URL:p30+"recette-convergence-generale-v27/",BK_COMPLEMENTARY_DIR:f.complementary,
  BANK_URL:p66+"recette-r2-10-burger-king/",M04_BROWSER_CASE:"all",M04_BROWSER_THEME:"both",
  STORAGE_OUTLOOK_JSON:join(migration,"light-migration-finale.json"),
  STORAGE_OUTLOOK_PC:"BK-PC-Republique",STORAGE_OUTLOOK_MFC:"BK-MFC-Republique",STORAGE_OUTLOOK_MAIL:"republique@bk.test",
  G7_NETCAM_FIXTURE:join(f.complementary,"05-Wifi-NetCam.json"),G7_NETCAM_REPORT:join(out,"netcam.json"),
  PRODUCT_FINAL_SERVICES:"1",PRODUCT_EVIDENCE:join(out,"product-v28"),
  ARCHIR_BENCHMARK:"candidate",ARCHIR_NETWORK_FINALIZATION:"1",ARCHIR_SCREENSHOTS:join(out,"archir")};
 const jobs=[];
 const add=(id,label,args,options={})=>jobs.push({id,label,args,cwd:root,env:{...env},...options});
 const test=(id,label,...paths)=>add(id,label,["--test",...paths],{tap:true});
 const guarded=(id,label,path,args=[],options={})=>add(id,label,[path,...args],{browser:"preload",...options});
 const own=(id,label,path)=>guarded(id,label,path,[],{browser:"own"});
 add("G5-AUDIT","Audit strict des references et workflows",["scripts/prevalidate-g5-v30.mjs","--g7-audit"],{audit:true});
 add("N-ROOT","Tests Node complets (npm test)",[],{npm:true,tap:true});
 add("N-ID-NATIVE","Identity : 42 tests canoniques",["--test","tests/core.test.mjs","tests/adapter.test.mjs","tests/login-ui.test.mjs"],{cwd:join(root,"identity-access-v1"),tap:true});
 add("N-ID-DEMO","Identity : generation de la demonstration",["scripts/build-demo.mjs"],{cwd:join(root,"identity-access-v1"),clean:true});
 add("N-ID-DIST","Identity : A3.4 native, distribution et negatifs",["tests/convergence-a34.mjs","native"]);
 test("N-ID-REAL","Identity : integrations reciproques et reelles","identity-access-v1/tests/integration-real.mjs","identity-access-v1/tests/r2d3-real-integration.test.mjs","tests-integration/identity-access.test.mjs");
 test("N-ARCHIR-REF","Archir : oracles natifs historiques","recette-archir-reference-v26/recette.test.mjs","recette-archir-reference-v26-convergence/recette.test.mjs");
 add("N-R210","R2-10 : scenario natif",["recette-r2-10-burger-king/scenario.test.mjs"]);
 add("N-FORMAT","Formateurs Windows historiques",[v30+"windows-formatters-v30.mjs"]);
 test("N-PARITY","Substitutions Node hors npm test",v30+"legacy-windows-complements-v30.test.mjs",v30+"cabling-profile-parity-v30.test.mjs",v30+"storage-mail-parity-v30.test.mjs",v30+"vpn-services-parity-v30.test.mjs");
 add("D-AUDIT","Distribution : fermeture statique",["scripts/audit-portals-distribution-v30.mjs","--output",join(out,"g6-static.json")],{artifacts:[join(out,"g6-static.json")]});
 add("D-BUILD","Distribution : generation immuable",["scripts/build-portals-distribution.mjs"]);
 add("D-CHECK","Distribution : controle des octets",["scripts/build-portals-distribution.mjs","--check"]);
 add("G5-PAIRS","24 paires et provenance de distribution",["scripts/prevalidate-g5-v30.mjs","--g7-pairs"]);
 test("D-NODE","Distribution : integrite et API consommateurs",v30+"distribution-integrity-v30.test.mjs",v30+"portals-distribution-v30.test.mjs");
 add("F-PREPARE","Preparation des temoins et fixtures historiques",["scripts/recette-g7/fixtures.mjs","prepare",out],{fixtures:true});
 add("N-BK","BK : 41 oracles natifs",["recette-bk-independent/recette-native.mjs",f.accepted,join(out,"bk-native")],{output:join(out,"bk-native")});
 add("N-BK-C","BK : six oracles natifs complementaires",["recette-bk-independent/non-regression/native.mjs",f.accepted,join(out,"bk-native-complement")],{output:join(out,"bk-native-complement")});
 add("B-NEGATIVE","Garde M02 : cinq tentatives interdites",[v30+"no-lab-network-negative.mjs"]);
 own("B-NETWORK","Reseau : temoins historiques",v30+"browser-network-witness-v30.mjs");
 own("B-NETWORK-LOCAL","Reseau : bancs locaux",v30+"browser-network-local-v30.mjs");
 own("B-WIFI-RUNTIME","Wi-Fi : 16 parcours autonomes",v30+"browser-wifi-runtime-v30.mjs");
 own("B-MAIL","Messagerie : temoins historiques",v30+"browser-mail-witness-v30.mjs");
 own("B-MAIL-API","Messagerie : adaptateur",v30+"browser-mail-adapter-v30.mjs");
 guarded("B-STORAGE-PARITY","Stockage : ST-01 et ST-02",v30+"browser-storage-parity-v30.mjs");
 guarded("B-CLOUD-OUTLOOK","Cloud et Outlook : LAB-12 et LAB-13",v30+"browser-cloud-outlook-parity-v30.mjs");
 own("B-DISTRIBUTION","Distribution : consommateur et demarrage",v30+"browser-portals-distribution-v30.mjs");
 guarded("B-NETCAM-DIST","NetCam distribue : 4 configurations, WebP et SVG",v30+"browser-netcam-distribution-v30.mjs",[],{browser:"own",artifacts:[join(out,"netcam.json")]});
 const historic=[
 ["GENERAL","browser-general-convergence-v27.mjs"],["MATERIALS","browser-materials-v27.mjs"],
 ["SERVICES","browser-services-v27.mjs"],["CONVERGENCE26","browser-convergence-v26.mjs"],
 ["LIBRARY","browser-network-library-v27.mjs"],["NETWORK-TOOLS","browser-network-tools-v26.mjs"],
 ["ASSEMBLY","browser-assembly-park.mjs"],["ARCHIR-VIEWS","browser-archir-four-views.mjs"],
 ["ARCHIR-GEOMETRY","browser-archir-geometry.mjs"],["ARCHIR-LAYOUT","browser-archir-layout-comparison.mjs"],
 ["ARCHIR-PHYSICAL","browser-archir-physical.mjs"],["INTERNET","browser-internet-final.mjs"],["MULTI-VPN","browser-multi-vpn.mjs"]];
 for(const [id,path] of historic)guarded("H-"+id,"Historique : "+path,hist+path);
 guarded("H-INTERNET-C","Internet : corrections Chromium","tests-integration/recette-internet-corrections.chromium.cjs");
 guarded("H-PRODUCT-ENTRY","Produit : entree, import et restauration (4 contextes)","scripts/recette-g7/product-entry.mjs");
 guarded("H-PRODUCT-FINAL","Produit : C04, V08, V09 et services finaux","tests/recette-v28-product-independent.mjs",[],{output:join(out,"product-v28")});
 const bk="recette-bk-independent/";
 for(const [id,path,dir] of [["BK-CHROMIUM","recette-chromium.mjs","bk-ui"],["BK-CORRECTIONS","non-regression/corrections.mjs","bk-corrections"],["BK-MIGRATION","non-regression/migration.mjs","bk-migration"],["BK-PROFILES","non-regression/profiles-netcam.mjs","bk-profiles"]]){
  const target=join(out,dir);
  guarded("H-"+id,"BK : "+id,bk+path,[f.accepted,target],{output:target,migration:id==="BK-MIGRATION"});
 }
 for(const [id,path] of [["STORAGE","browser-storage-v29.mjs"],["STORAGE-OUTLOOK","browser-storage-v29-outlook.mjs"],["WIFI","browser-wifi-v29.mjs"],["WIFI-PRODUCT","browser-wifi-product-v29.mjs"],["DIAGNOSTIC","browser-diagnostic-v29.mjs"],["DIAGNOSTIC-PRODUCT","browser-diagnostic-product-v29.mjs"],["RDS","browser-rds-directory-v29.mjs"],["TRACE","browser-pedagogical-trace-v29.mjs"],["CONVERGENCE","browser-convergence-v29.mjs"],["PROTOTYPE","prototype-v29.mjs"]])
  guarded("V29-"+id,"V29 : "+path,hist+path,[],{needsMigration:id==="STORAGE-OUTLOOK"});
 guarded("H-R210","R2-10 : banc graphique","recette-r2-10-burger-king/browser.mjs");
 for(const [id,dir] of [["REF","recette-archir-reference-v26/"],["REF-CONVERGED","recette-archir-reference-v26-convergence/"]]){
  guarded("H-ARCHIR-"+id,"Archir : "+dir+"browser",dir+"browser.mjs");
  guarded("H-ARCHIR-"+id+"-ZOOM","Archir : "+dir+"zoom (trois parcs)",dir+"browser-zoom.mjs");
 }
 add("D-FINAL","Distribution : controle final inchange",["scripts/build-portals-distribution.mjs","--check"],{clean:true});
 return jobs;
}
