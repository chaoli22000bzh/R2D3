// M03A - assertions textuelles historiques, sans DOM ni checkout externe.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {formatNslookup,formatTypedNslookup} from "../../src/shared-ui/v1/nslookup.js";
import {formatDisplayDns,formatFlushDns} from "../../src/shared-ui/v1/dns-cache-commands.js";
import * as canonicalDns from "../../src/windows-dns-format-v27.js";
const root=new URL("../../",import.meta.url);
const fixture=JSON.parse(readFileSync(new URL("scenarios/atelier-arp-windows-v1.json",root),"utf8"));
const arpPrinterMac=fixture.objects.find(o=>o.id==="printer-dhcp").config.macAddress;
let passed=0;
  const sharedIpconfig=await (async()=>{
    const {formatIpconfig}=await import("../../src/shared-ui/v1/ipconfig.js");
    return {
      standard:formatIpconfig({ipv4:{address:"192.168.10.20",prefix:24},gateway:"192.168.10.1"}),
      apipa:formatIpconfig({ipv4:{address:"169.254.10.20",prefix:16}}),
      absent:formatIpconfig({ipv4:{address:null,prefix:null}}),
      cable:formatIpconfig({ipv4:{address:"192.168.10.20",prefix:24},connected:false})
    };
  })();
  assert.ok(sharedIpconfig.standard.startsWith("C:\\Users\\technicien>ipconfig"));
  assert.match(sharedIpconfig.standard,/Adresse IPv4\.+ : 192\.168\.10\.20/);
  assert.match(sharedIpconfig.standard,/Masque de sous-réseau : 255\.255\.255\.0/);
  assert.doesNotMatch(sharedIpconfig.standard,/Masque de sous-réseau\.+/);
  assert.match(sharedIpconfig.standard,/Passerelle par défaut : 192\.168\.10\.1/);
  assert.match(sharedIpconfig.apipa,/169\.254\.10\.20/);
  assert.match(sharedIpconfig.apipa,/255\.255\.0\.0/);
  assert.doesNotMatch(sharedIpconfig.absent,/null|undefined/);
  assert.match(sharedIpconfig.cable,/Média déconnecté/);
  assert.doesNotMatch(sharedIpconfig.standard,/DHCP activé|Bail obtenu|Nom de l'hôte/);
  console.log("PASS IPCONFIG-PARTAGE : même sortie Windows, IP fixe, APIPA, sans bail et câble débranché");passed++;

  const sharedAll=await (async()=>{
    const {formatIpconfigAll}=await import("../../src/shared-ui/v1/ipconfig-all.js");
    const base={ipv4:{address:"192.168.10.20",prefix:24},hostname:"PC1",gateway:"192.168.10.1",dns:["192.168.10.10","1.1.1.1"]};
    return {
      staticIp:formatIpconfigAll(base),
      dhcp:formatIpconfigAll({...base,dhcp:true,ipv4:{...base.ipv4,lease:{serverId:"server-1"}},dhcpServer:"192.168.10.2",leaseStart:"06/11/2026 09:15",leaseEnd:"07/11/2026 09:15"}),
      apipa:formatIpconfigAll({...base,dhcp:true,ipv4:{address:"169.254.10.20",prefix:16}}),
      released:formatIpconfigAll({...base,dhcp:true,ipv4:{address:null,prefix:null}}),
      disconnected:formatIpconfigAll({...base,connected:false})
    };
  })();
  assert.match(sharedAll.staticIp,/DHCP activé\.+ : Non/);
  assert.match(sharedAll.staticIp,/Adresse IPv4\.+ : 192\.168\.10\.20/);
  assert.doesNotMatch(sharedAll.staticIp,/Bail obtenu|Serveur DHCP/);
  assert.match(sharedAll.dhcp,/Serveur DHCP\.+ : 192\.168\.10\.2/);
  assert.match(sharedAll.dhcp,/Bail obtenu\.+ : 06\/11\/2026/);
  assert.match(sharedAll.apipa,/Adresse d'autoconfiguration IPv4\.* : 169\.254\.10\.20/);
  assert.doesNotMatch(sharedAll.apipa,/Bail obtenu|Serveur DHCP/);
  assert.match(sharedAll.released,/Non attribuée/);
  assert.match(sharedAll.disconnected,/Média déconnecté/);
  assert.doesNotMatch(sharedAll.staticIp,/Carte Ethernet Ethernet|Type de nœud|Routage IP|Proxy WINS/);
  console.log("PASS IPCONFIG-ALL-PARTAGE : fixe, DHCP, APIPA, bail libéré et média déconnecté");passed++;


  const sharedDhcp=await (async()=>{
    const {formatIpconfigRelease,formatIpconfigRenew}=await import("../../src/shared-ui/v1/dhcp-commands.js");
    return {
      release:formatIpconfigRelease({ipv4:{address:null,prefix:null,lease:null}}),
      renew:formatIpconfigRenew({status:"lease",ipv4:{address:"192.168.10.100",prefix:24,lease:{serverId:"srv"}},gateway:"192.168.10.1"}),
      retained:formatIpconfigRenew({status:"lease-retained",ipv4:{address:"192.168.10.100",prefix:24},gateway:"192.168.10.1"}),
      apipa:formatIpconfigRenew({status:"apipa",ipv4:{address:"169.254.10.20",prefix:16}}),
      invalid:(()=>{try{formatIpconfigRenew({status:"bogus",ipv4:{address:null,prefix:null}});return false}catch{return true}})()
    };
  })();
  assert.ok(sharedDhcp.release.includes("ipconfig /release"));
  assert.ok(sharedDhcp.release.includes("0.0.0.0"));
  assert.ok(sharedDhcp.renew.includes("ipconfig /renew"));
  assert.ok(sharedDhcp.renew.includes("192.168.10.100"));
  assert.match(sharedDhcp.retained,/aucune nouvelle configuration DHCP/);
   assert.doesNotMatch(sharedDhcp.retained,/192\.168\.10\.100/);
  assert.match(sharedDhcp.apipa,/aucune nouvelle configuration DHCP/);
   assert.doesNotMatch(sharedDhcp.apipa,/169\.254\.10\.20/);
  assert.doesNotMatch(sharedDhcp.apipa,/255\.255\.0\.0/);
  assert.ok(sharedDhcp.invalid);
  console.log("PASS DHCP-COMMANDES : composants release renew autonomes et états vérifiés");passed++;
  const sharedArp=await (async(arpPrinterMac)=>{
    const {formatArpTable,formatArpClear}=await import("../../src/shared-ui/v1/arp.js");
    return {
      empty:formatArpTable({interfaceAddress:"192.168.10.20",entries:[]}),
      filled:formatArpTable({interfaceAddress:"192.168.10.20",entries:[{address:"192.168.10.50",mac:arpPrinterMac,type:"dynamique"}]}),
      clear:formatArpClear(),
    };
  })(arpPrinterMac);
  assert.ok(sharedArp.empty.includes("Interface : 192.168.10.20"));
  assert.doesNotMatch(sharedArp.empty,new RegExp(`0x2|${arpPrinterMac}`,"i"));
  assert.match(sharedArp.filled,new RegExp(`192\\.168\\.10\\.50\\s+${arpPrinterMac}\\s+dynamique`,"i"));
  assert.equal(sharedArp.clear,["C:\\Users\\technicien>arp -d *","","C:\\Users\\technicien>"].join("\n"));
  assert.doesNotMatch(sharedArp.clear,/succès|effacé|vidé|simulation/i);
  console.log("PASS ARP-PARTAGE : table vide/remplie et purge Windows sans message ajouté");passed++;
const provenance={
  "src/r2d3-core.js": "d555887e26761836deabd91def8a44c549fd21c5",
  "src/windows-dns-format-v27.js": "cc7e5d28d56c52b1992e90749dbaa5000f25e00e",
  "src/shared-ui/v1/ipconfig.js": "4ff88a881152791b2602e0d3cfb687ca7f85a411",
  "src/shared-ui/v1/ipconfig-all.js": "b9acada95a350397294dcab987019eac9b755d7f",
  "src/shared-ui/v1/dhcp-commands.js": "5271c7fd654d8b22808213fbc93b38113810f8da",
  "src/shared-ui/v1/windows-fields.js": "eb2967a3c13fab6a165185ba6701b0d8feb79af0",
  "src/shared-ui/v1/arp.js": "22aacbd83b01abccf7b70cab58fe60a89a5ad71d",
  "scenarios/atelier-ipv4-v1.json": "fdc08f30e41ea6c4d9be95ae978324994f57277f",
  "scenarios/atelier-2pc-imprimante-exp.json": "a24aff7dca2e85682b22867d49deed37b6a6330d",
  "scenarios/atelier-dhcp-v1.json": "ab7d969a576838d26e189d581473dcdada7b5537",
  "scenarios/atelier-dhcp-deux-pc-v1.json": "a183f3e4ef53ec84455d1231c5ef5849ec11b746",
  "scenarios/atelier-dhcp-admin-v1.json": "4df41260111a376a25e5abe224ec7e734b0a9986",
  "scenarios/atelier-conflit-ipv4-v1.json": "7156adc2001edf764ab16e187f6d49194dc60448",
  "scenarios/atelier-arp-windows-v1.json": "e07dd12154197f84183b048e69557383a243b9ec",
  "scenarios/atelier-dns-enregistrements-v1.json": "a54b87bb6ab75fe15e5864051479c8d8dc4de800"
};
for(const [path,expected] of Object.entries(provenance)){
 const bytes=readFileSync(new URL(path,root));
 const hash=createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
 assert.equal(hash,expected,path);
}
for(const [name,fn] of Object.entries({formatNslookup,formatTypedNslookup,formatDisplayDns,formatFlushDns}))
 assert.equal(fn,canonicalDns[name],"Façade DNS sans duplication : "+name);
const result={status:"ok",found:true,serverAddress:"192.168.10.10",address:"192.168.10.50",chain:[{type:"A",name:"atelier.test",value:"192.168.10.50"}]};
assert.match(formatNslookup({name:"atelier.test",result}),/192\.168\.10\.50/);
for(const [recordType,record,expected] of [
 ["MX",{priority:10,value:"mail.atelier.test"},/mail exchanger = 10 mail\.atelier\.test/],
 ["TXT",{value:"v=spf1 mx -all"},/v=spf1 mx -all/],
 ["AAAA",{value:"2001:db8::50"},/2001:db8::50/],
 ["PTR",{value:"atelier.test"},/name = atelier\.test/],
 ["CNAME",{value:"atelier.test"},/canonical name = atelier\.test/]
]){
 const text=formatTypedNslookup({name:"atelier.test",recordType,result:{...result,records:[{name:"atelier.test",type:recordType,...record}]}});
 assert.match(text,expected);
}
assert.match(formatDisplayDns({entries:[{name:"atelier.test",found:true,address:"192.168.10.50",remainingTtl:30}]}),/192\.168\.10\.50/);
assert.doesNotMatch(formatDisplayDns({entries:[{name:"atelier.test",found:true,address:"192.168.10.50",remainingTtl:0}]}),/192\.168\.10\.50/);
assert.match(formatFlushDns(),/Cache de résolution DNS vidé/);
console.log("PASS provenance des 8 fixtures, Core, 5 formateurs et DNS canonique ; 4 blocs historiques et sorties DNS",passed);

// SM-PRE : un seul appelant local des composants, et dépendances graphiques transitives.
const read=path=>readFileSync(new URL(path,root),"utf8");
const ui=read("recette-autonomie-v30/network.js"),html=read("recette-autonomie-v30/network.html");
for(const [file,exports] of [
 ["ipconfig.js",["formatIpconfig"]],["ipconfig-all.js",["formatIpconfigAll"]],
 ["dhcp-commands.js",["formatIpconfigRelease","formatIpconfigRenew"]],
 ["arp.js",["formatArpTable","formatArpClear"]],["nslookup.js",["formatTypedNslookup"]],
 ["dns-cache-commands.js",["formatDisplayDns","formatFlushDns"]]
]){
 assert.ok(ui.includes('from "../src/shared-ui/v1/'+file+'"'),file);
 for(const name of exports)assert.ok(ui.includes(name+"("),name);
}
for(const file of ["ipconfig.js","ipconfig-all.js","dhcp-commands.js"]){
 const s=read("src/shared-ui/v1/"+file);
 assert.match(s,/import \{createWindowsFieldFormatter\} from "\.\/windows-fields\.js"/,file);
 assert.match(s,/createWindowsFieldFormatter\(/,file);
}
assert.ok(ui.includes('from "../src/r2d3-core.js"'));
assert.ok(ui.includes('from "../src/ping-animation-v29.js"'));
assert.ok(ui.includes("createEngine(scenario)"));
assert.doesNotMatch(ui,/https?:\/\/|c2[-_]?lab|localStorage|sessionStorage|indexedDB/i);
assert.equal((html.match(/src\/shared-ui\/v1\/buttons\.css/g)??[]).length,1);
assert.equal((html.match(/src\/shared-ui\/v1\/button-feedback\.js/g)??[]).length,1);

const historicalBytes=readFileSync(new URL("tests/browser-smoke.mjs",root));
assert.equal(createHash("sha1").update("blob "+historicalBytes.length+"\0").update(historicalBytes).digest("hex"),"0c642cfb864a06a54b75f064baa53a40df06a311","Smoke historique intact jusqu'à M05");
console.log("PASS SM-PRE : imports/appels canoniques et smoke historique intact.");

// SM-PRE : pas de calcul APIPA concurrent dans le témoin.
assert.doesNotMatch(ui, /const\s+apipa\s*=/);
