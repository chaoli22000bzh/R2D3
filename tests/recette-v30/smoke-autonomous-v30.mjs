// V30 G3 : smoke autonome intégral, sur un unique checkout et serveur local 8766.
// Démarrer python3 -m http.server 8766 --bind 127.0.0.1 à la racine avant exécution.
// Pas de serveur Lab, ni lancement CI, ni installation de dépendances.
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
const root=fileURLToPath(new URL("../../",import.meta.url));
const jobs=[
 ["tests/recette-v30/windows-formatters-v30.mjs"],
 ["--test","tests/recette-v30/legacy-windows-complements-v30.test.mjs","tests/core.test.mjs","tests/dhcp.test.mjs","tests/dhcp-multi.test.mjs","tests/dhcp-admin.test.mjs","tests/dhcp-consolidation.test.mjs","tests/ipv4-conflict.test.mjs","tests/arp-windows.test.mjs","tests/dns-record-types.test.mjs","tests/dns-cache-ttl.test.mjs","tests/assembly-network-dhcp-v1.test.mjs","tests/assembly-network-dns-v1.test.mjs","tests/mail-core.test.mjs","tests/mail-server-admin.test.mjs","tests/mail-archive-a4.test.mjs"],
 ["tests/recette-v30/browser-network-witness-v30.mjs"],
 ["tests/recette-v30/browser-network-local-v30.mjs"],
 ["tests/recette-v30/browser-wifi-runtime-v30.mjs"],
 ["tests/recette-v30/browser-mail-witness-v30.mjs"],
 ["tests/recette-v30/browser-mail-adapter-v30.mjs"]
];
for(const args of jobs){
 console.log("G3 >",process.execPath,...args);
 const result=spawnSync(process.execPath,args,{cwd:root,env:{...process.env,R2D3_URL:"http://127.0.0.1:8766/"},stdio:"inherit"});
 if(result.error)throw result.error;
 assert.equal(result.status,0,"Échec G3 : "+args.join(" ")+" (signal "+result.signal+")");
}
console.log("SUCCÈS G3 : toutes les suites du smoke autonome et compléments ont terminé sans échec.");
