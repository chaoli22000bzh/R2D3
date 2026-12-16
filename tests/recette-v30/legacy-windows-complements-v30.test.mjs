// M03A - assertions historiques LAB-01, LAB-14 et LAB-15, sans dépendance C2-Lab.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createEngine,restoreEngine} from "../../src/r2d3-core.js";
import {formatArpTable,formatArpClear} from "../../src/shared-ui/v1/arp.js";
import {formatIpconfig} from "../../src/shared-ui/v1/ipconfig.js";
import {formatDisplayDns,formatFlushDns} from "../../src/shared-ui/v1/dns-cache-commands.js";
import {formatNslookup} from "../../src/shared-ui/v1/nslookup.js";

// LAB-01 - tests/arp-windows-network.test.mjs @ d001721c3e978ac700d2d0130af32a31a8a29e05
test("Console ARP du laboratoire : MAC du scénario, affichage IPv4 et purge du poste sélectionné",()=>{
 const scenario=JSON.parse(readFileSync(new URL("../../scenarios/atelier-arp-windows-v1.json",import.meta.url),"utf8"));
 let engine=createEngine(scenario);
 const printer=engine.getSnapshot().objectsById["printer-dhcp"],peerId=printer.id;
 const first="pc-dhcp-01",second="pc-dhcp-02";
 const cmd=(id,type,targetId,params)=>engine.dispatch({commandVersion:1,id,type,targetId,params});
 for(const pc of [first,second]){
  assert.equal(engine.query({type:"network.ping",sourceId:pc,targetId:peerId}).success,true);
  assert.equal(cmd("learn-"+pc,"network.arpLearn",pc,{peerId}).status,"applied");
 }
 const saved=engine.exportState();engine=restoreEngine(scenario,saved);assert.deepEqual(engine.exportState(),saved);
 const cache=pc=>engine.query({type:"network.arpTable",sourceId:pc}).entries;
 const config=engine.getSnapshot().objectsById[first].config;
 const entries=cache(first),output=formatArpTable({interfaceAddress:config.ipv4.address,entries});
 assert.deepEqual(entries,[{address:printer.config.ipv4.address,mac:printer.config.macAddress.toLowerCase(),type:"dynamique"}]);
 assert.ok(output.includes(config.ipv4.address));assert.ok(output.includes(entries[0].mac));
 assert.ok(formatIpconfig({ipv4:config.ipv4,gateway:config.networkOptions?.gateway}).includes(config.ipv4.address));
 assert.equal(cmd("clear","network.arpClear",first,{}).status,"applied");
 assert.ok(formatArpClear().includes("arp -d *"));assert.deepEqual(cache(first),[]);assert.deepEqual(cache(second),entries);
});

// LAB-14 - r2d3-v1/displaydns-format.test.mjs @ b7514b72b6d83613d68f10497314ba975aab02e7
test("DISPLAYDNS-01 : enregistrement A avec rubriques Windows françaises",()=>{
 const text=formatDisplayDns({entries:[{name:"atelier.test",found:true,address:"192.168.10.50",remainingTtl:300,chain:[{name:"atelier.test",type:"A",value:"192.168.10.50"}]}]});
 assert.match(text,/Configuration IP de Windows/);
 assert.match(text,/Nom d'enregistrement\./);
 assert.match(text,/Type d'enregistrement : 1/);
 assert.match(text,/Enregistrement \(hôte\) : 192\.168\.10\.50/);
 assert.match(text,/Durée de vie  \. \. \. \. : 300/);
});
test("DISPLAYDNS-02 : CNAME et A affichés comme deux enregistrements distincts",()=>{
 const text=formatDisplayDns({entries:[{name:"www.atelier.test",found:true,address:"192.168.10.50",remainingTtl:250,chain:[{name:"www.atelier.test",type:"CNAME",value:"atelier.test"},{name:"atelier.test",type:"A",value:"192.168.10.50"}]}]});
 assert.match(text,/Type d'enregistrement : 5/);
 assert.match(text,/Enregistrement CNAME\s+: atelier\.test/);
 assert.match(text,/Type d'enregistrement : 1/);
 assert.match(text,/Enregistrement \(hôte\) : 192\.168\.10\.50/);
});
test("DISPLAYDNS-03 : pas de doublon des enregistrements déjà affichés",()=>{
 const entry={name:"atelier.test",found:true,address:"192.168.10.50",remainingTtl:200,chain:[{name:"atelier.test",type:"A",value:"192.168.10.50"}]};
 const text=formatDisplayDns({entries:[entry,entry]});
 assert.equal(text.split("Enregistrement (hôte)").length-1,1);
});
test("DISPLAYDNS-04 : entrée expirée non affichée",()=>{
 const text=formatDisplayDns({entries:[{name:"atelier.test",found:true,remainingTtl:0,chain:[]}]});
 assert.doesNotMatch(text,/Enregistrement \(hôte\)/);
});
test("DISPLAYDNS-05 : réponse négative sans faux A",()=>{
 const text=formatDisplayDns({entries:[{name:"inconnu.atelier.test",found:false,remainingTtl:60}]});
 assert.match(text,/Réponse négative/);
 assert.doesNotMatch(text,/Enregistrement \(hôte\)/);
});
test("DISPLAYDNS-06 : purge Windows toujours disponible",()=>{
 const text=formatFlushDns();
 assert.match(text,/ipconfig \/flushdns/);
 assert.match(text,/Cache de résolution DNS vidé\./);
});

// LAB-15 - r2d3-v1/nslookup-display.test.mjs @ 3a84792a525bfd8fc6780f41021ae78c3d901e62
const base={status:"ok",serverAddress:"192.168.10.10",serverId:"srv-dns"};
test("NSLOOKUP-01 : resolution A en sortie Windows",()=>{
 const output=formatNslookup({name:"atelier.test",result:{...base,found:true,address:"192.168.10.50",chain:[{name:"atelier.test",type:"A",value:"192.168.10.50"}]}});
 assert.match(output,/C:\\>nslookup atelier\.test/);
 assert.match(output,/Serveur :  UnKnown/);
 assert.match(output,/Address:  192\.168\.10\.10/);
 assert.match(output,/Nom :    atelier\.test/);
 assert.match(output,/Address:  192\.168\.10\.50/);
 assert.doesNotMatch(output,/CNAME|Adresse résolue/);
});
test("NSLOOKUP-02 : CNAME affiche le nom canonique et l'alias",()=>{
 const output=formatNslookup({name:"www.atelier.test",result:{...base,found:true,address:"192.168.10.50",chain:[{name:"www.atelier.test",type:"CNAME",value:"atelier.test"},{name:"atelier.test",type:"A",value:"192.168.10.50"}]}});
 assert.match(output,/Nom :    atelier\.test/);
 assert.match(output,/Aliases:  www\.atelier\.test/);
 assert.doesNotMatch(output,/CNAME  atelier\.test|Adresse résolue/);
});
test("NSLOOKUP-03 : nom inconnu renvoie Non-existent domain",()=>{
 const output=formatNslookup({name:"inconnu.atelier.test",result:{...base,found:false,reason:"name_not_found",chain:[]}});
 assert.match(output,/Serveur :  UnKnown/);
 assert.match(output,/\*\*\* UnKnown ne parvient pas à trouver inconnu\.atelier\.test : Non-existent domain/);
 assert.doesNotMatch(output,/Aucune réponse DNS|Adresse résolue/);
});
test("NSLOOKUP-04 : boucle CNAME est un Server failed",()=>{
 const output=formatNslookup({name:"alias.atelier.test",result:{...base,found:false,reason:"alias_loop",chain:[]}});
 assert.match(output,/Server failed/);
});
test("NSLOOKUP-05 : serveur inaccessible n'est pas un NXDOMAIN",()=>{
 const output=formatNslookup({name:"atelier.test",result:{status:"unavailable",reason:"Serveur DNS inaccessible"}});
 assert.match(output,/timed-out/);
 assert.doesNotMatch(output,/Non-existent domain/);
});
test("NSLOOKUP-06 : nom serveur non invente, PTR connu fourni explicitement",()=>{
 const output=formatNslookup({name:"absent.atelier.test",serverName:"dns.atelier.test",result:{...base,found:false,reason:"name_not_found"}});
 assert.match(output,/Serveur :  dns\.atelier\.test/);
 assert.match(output,/\*\*\* dns\.atelier\.test ne parvient pas à trouver absent\.atelier\.test/);
});
