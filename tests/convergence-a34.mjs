import assert from "node:assert/strict";
import {readFileSync,readdirSync,existsSync} from "node:fs";
import {resolve} from "node:path";
import {createHash} from "node:crypto";
// Les octets de distribution sont contrôlés, pas uniquement leur sémantique.
const mode=process.argv[2],root=process.argv[3];
assert.ok(["native","lab"].includes(mode)&&root,"Usage : node tests/convergence-a34.mjs native|lab chemin-source");
const vendors=[
 ["identity-access-core.js","src/identity-access-core.js","0f3fbdf8eeeef5a00ae2bcef5a4c3c9a6582623e"],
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
 // Registre : identité binaire obligatoire après convergence INT-C13.
 // Ne pas assouplir le contrôle pour accepter une divergence provisoire.
 const labPath=name=>resolve(root,"r2d3-v1",name);
 const stripCache=text=>text.replace(/(from "\.\/[^"\n?]+\.js)\?v=1\.3\.0"/g,'$1"');
 const cacheVariants=new Set(["inter-vlan-routing-v01.js","router-routing-v01.js","vlan-v01.js","vlan-v1.js"]);
 const switchVariant=name=>{
  const source=readFileSync("src/"+name,"utf8");
  const rules=[
   ['export function mountSwitchAdmin({root,registry,assetId,requestManagementDhcp}){','export function mountSwitchAdmin({root,registry,assetId}){'],
   ['   response=d.get("mode")==="dhcp"?(requestManagementDhcp&&a.managementConfig.mode==="dhcp"?{success:true}:configureSwitchManagementDhcp(registry,a.id)):','   response=d.get("mode")==="dhcp"?configureSwitchManagementDhcp(registry,a.id):'],
   ['   if(response?.success&&d.get("mode")==="dhcp"&&requestManagementDhcp)response=requestManagementDhcp(a.id);\n','']
  ];
  let out=source;
  for(const [from,to] of rules){assert.equal(out.split(from).length,2,"Adaptation switch à réexaminer");out=out.replace(from,to);}
  assert.equal(out,readFileSync(labPath(name),"utf8"),"Divergence variante switch autonome");
 };
 for(const name of readdirSync("src").filter(n=>/\.(js|css)$/.test(n)&&existsSync(labPath(n)))){
  if(cacheVariants.has(name)){
   assert.equal(stripCache(readFileSync("src/"+name,"utf8")),readFileSync(labPath(name),"utf8"),"Divergence hors anti-cache : "+name);
  }else if(name==="switch-admin-ui-v1.js")switchVariant(name);
  else equalBytes(readFileSync("src/"+name),readFileSync(labPath(name)),name);
 }
 // Maintenir les obligations explicites historiques (un fichier absent échoue).
 for(const name of ["identity-access-host.js","smb-scan-client-v1.js","scan-service-v1.js","scan-progress-ui-v1.js","mfc-admin-ui-v1.js","mfc-admin-ui-v1.css","storage-core-v1.js","storage-explorer-adapter-v2.js","device-journal-v1.js","asset-profiles.js","r2d3-core.js","mac-address-v1.js","mac-oui-registry-v1.js"]){
  equalBytes(readFileSync("src/"+name),readFileSync(resolve(root,"r2d3-v1",name)),name);
 }
 equalBytes(readFileSync("src/cloud-scan-client-v1.js"),readFileSync(resolve(root,"r2d3-v1/cloud-scan-client-v1.js")),"cloud-scan-client-v1.js");
 equalBytes(readFileSync("src/cloud-core-v1.js"),readFileSync(resolve(root,"r2d3-v1/cloud-core-v1/cloud-core-v1.js")),"cloud-core-v1.js");
}
assert.throws(()=>equalBytes(Buffer.from("a"),Buffer.from("b"),"témoin négatif"),/Divergence binaire/);
console.log("PASS convergence A3.4 ("+mode+")");

// MAC.7 : recette groupée sur la fusion de la PR avec main.
