import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {createHash} from "node:crypto";
import {syncIdentity, testNegativeControls} from "../scripts/sync-identity-v1.mjs";
// Les octets de distribution sont contrôlés, pas uniquement leur sémantique.
const mode=process.argv[2],root=process.argv[3];
if(mode==="native"){
 assert.equal(process.argv.length,3,"Usage : node tests/convergence-a34.mjs native");
 syncIdentity({check:true});
 testNegativeControls();
 console.log("PASS convergence A3.4 (native locale)");
 process.exit(0);
}
assert.ok(["native","lab"].includes(mode)&&root,"Usage : node tests/convergence-a34.mjs native|lab chemin-source");
const vendors=[
 ["identity-access-core.js","src/identity-access-core.js","ad55d72e02b2ec3258e55543314fc77a853c9dc1"],
 ["cybernet.json","scenarios/cybernet.json","e6984be988f6c1af24e64b2621112ed26745f197"],
 ["identity-login-ui-v1.js","src/identity-login-ui-v1.js","ff6af844d530715782684306450b6515eac5b056"],
 ["identity-login-ui-v1.css","src/identity-login-ui-v1.css","3fd5279d27b46dbf332243557f2f2c18fe4d91d3"]
];
const blob=bytes=>createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
function equalBytes(a,b,label){assert.ok(a.equals(b),"Divergence binaire : "+label);}
for(const [name,path,sha] of vendors){
 const local=readFileSync("vendor/identity-access-v1/"+name);
 assert.equal(blob(local),sha,"Empreinte de distribution : "+name);
 if(mode==="lab"||name==="identity-access-core.js"||name==="cybernet.json")equalBytes(local,readFileSync(resolve(root,"identity-access-v1",path)),name);
}
if(mode==="lab"){
 for(const name of ["identity-access-host.js","smb-scan-client-v1.js","scan-service-v1.js","scan-progress-ui-v1.js","mfc-admin-ui-v1.js","mfc-admin-ui-v1.css","storage-core-v1.js","storage-explorer-adapter-v2.js","device-journal-v1.js","asset-profiles.js","r2d3-core.js","mac-address-v1.js","mac-oui-registry-v1.js"]){
  equalBytes(readFileSync("src/"+name),readFileSync(resolve(root,"r2d3-v1",name)),name);
 }
 equalBytes(readFileSync("src/cloud-scan-client-v1.js"),readFileSync(resolve(root,"r2d3-v1/cloud-scan-client-v1.js")),"cloud-scan-client-v1.js");
 equalBytes(readFileSync("src/cloud-core-v1.js"),readFileSync(resolve(root,"r2d3-v1/cloud-core-v1/cloud-core-v1.js")),"cloud-core-v1.js");
}
assert.throws(()=>equalBytes(Buffer.from("a"),Buffer.from("b"),"témoin négatif"),/Divergence binaire/);
console.log("PASS convergence A3.4 ("+mode+")");

// MAC.7 : recette groupée sur la fusion de la PR avec main.
