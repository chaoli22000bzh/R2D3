import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createEngine,restoreEngine,ipv4ToInt,selectApipaAddress} from "../src/r2d3-core.js";
const scenario=JSON.parse(readFileSync(new URL("../scenarios/atelier-dns-cache-v1.json",import.meta.url),"utf8"));
let sequence=0;
function send(e,type,targetId,params={}){
 const result=e.dispatch({id:"dhcp-apipa-"+(++sequence),commandVersion:1,type,targetId,params});
 assert.equal(result.status,"applied",JSON.stringify(result));
}
function setup(){
 const e=createEngine(scenario);
 send(e,"dhcp.request","pc-dhcp-01");
 return e;
}
const pc=e=>e.getSnapshot().objectsById["pc-dhcp-01"].config;
test("EXPIRY-01 : bail encore valide apres echec T1 T2",()=>{
 const e=setup();
 send(e,"dhcp.setServerEnabled","srv-dhcp",{enabled:false});
 send(e,"simulation.advanceTime","simulation-clock",{seconds:75600});
 assert.equal(pc(e).ipv4.address,"192.168.10.100");
 assert.equal(pc(e).ipv4.lease.expires,86400);
 assert.equal(e.getSnapshot().runtime["pc-dhcp-01"].dhcpLeasePhase,"t2-failed");
});
test("EXPIRY-02 : expiration sans serveur donne APIPA et efface DNS/passerelle",()=>{
 const e=setup();
 send(e,"dhcp.setServerEnabled","srv-dhcp",{enabled:false});
 send(e,"simulation.advanceTime","simulation-clock",{seconds:86400});
 const c=pc(e);
 assert.match(c.ipv4.address,/^169\.254\./);
 assert.equal(c.ipv4.prefix,16);
 assert.equal(c.ipv4.lease,null);
 assert.deepEqual(c.networkOptions,{gateway:null,dns:[]});
 assert.equal(e.getSnapshot().runtime["pc-dhcp-01"].dhcpLeasePhase,"expired-apipa");
});
test("EXPIRY-03 : apres redemarrage DHCP, demande obtient IPv4 normale",()=>{
 const e=setup();
 send(e,"dhcp.setServerEnabled","srv-dhcp",{enabled:false});
 send(e,"simulation.advanceTime","simulation-clock",{seconds:86400});
 send(e,"dhcp.setServerEnabled","srv-dhcp",{enabled:true});
 send(e,"dhcp.request","pc-dhcp-01");
 assert.equal(pc(e).ipv4.address,"192.168.10.100");
 assert.deepEqual(pc(e).networkOptions.dns,["192.168.10.10","1.1.1.1"]);
});
test("EXPIRY-04 : serveur actif renouvelle T1 et ne passe pas en APIPA",()=>{
 const e=setup();
 send(e,"simulation.advanceTime","simulation-clock",{seconds:86400});
 assert.equal(pc(e).ipv4.address,"192.168.10.100");
 assert.ok(pc(e).ipv4.lease);
 assert.ok(pc(e).ipv4.lease.expires>86400);
});
test("EXPIRY-05 : commande historique DHCP garde même comportement",()=>{
 const e=setup();
 send(e,"dhcp.setServerEnabled","srv-dhcp",{enabled:false});
 send(e,"dhcp.advanceTime","srv-dhcp",{seconds:86400});
 assert.match(pc(e).ipv4.address,/^169\.254\./);
});

test("APIPA : 237 clients du même domaine, stabilité, sauvegarde et isolation",()=>{
 const s=structuredClone(scenario);
 s.objects.find(o=>o.id==="srv-dhcp").config.dhcpEnabled=false;
 const sw=s.objects.find(o=>o.id==="sw-dhcp");
 const ids=[];
 for(let i=0;i<237;i++){
  const id="apipa-client-"+i,port="extra-"+i;
  ids.push(id);sw.ports.push({id:port,type:"rj45"});
  s.objects.push({id,kind:"pc-windows",ports:[{id:"eth0",type:"rj45"}],config:{ipv4:{mode:"dhcp",interfaceId:"eth0",address:null,prefix:null,lease:null},networkOptions:{gateway:null,dns:[]}}});
  s.links.push({id:"apipa-wire-"+i,connected:true,endpoints:[{objectId:id,portId:"eth0"},{objectId:sw.id,portId:port}]});
 }
 let e=createEngine(s);
 for(const id of ids)send(e,"dhcp.request",id);
 const addresses=()=>ids.map(id=>e.getSnapshot().objectsById[id].config.ipv4.address);
 const before=addresses();assert.equal(new Set(before).size,237);
 for(const id of ids){
  const c=e.getSnapshot().objectsById[id].config;
  const octets=c.ipv4.address.split(".").map(Number);
  assert.equal(octets.length,4);assert.deepEqual(octets.slice(0,2),[169,254]);
  assert.ok(octets[2]>=1&&octets[2]<=254&&octets[3]>=0&&octets[3]<=255);
  assert.equal(c.ipv4.prefix,16);assert.equal(c.ipv4.lease,null);assert.deepEqual(c.networkOptions,{gateway:null,dns:[]});
 }
 e=restoreEngine(s,e.exportState());assert.deepEqual(addresses(),before);
 send(e,"dhcp.release",ids[0]);send(e,"dhcp.request",ids[1]);assert.equal(addresses()[1],before[1]);
 send(e,"network.setLinkConnected","apipa-wire-0",{connected:false});send(e,"dhcp.request",ids[0]);
 assert.equal(addresses()[0],before[0]);
 send(e,"network.setLinkConnected","apipa-wire-2",{connected:false});
 // Deux réseaux indépendants peuvent être restaurés avec la même APIPA.
 const isolated=e.exportState();
 isolated.objectsById[ids[2]].config.ipv4.address=addresses()[0];
 e=restoreEngine(s,isolated);send(e,"dhcp.request",ids[2]);
 assert.equal(addresses()[2],addresses()[0]);assert.deepEqual(e.query({type:"network.ipv4Conflicts"}).conflicts,[]);
 send(e,"network.setLinkConnected","apipa-wire-0",{connected:true});send(e,"network.setLinkConnected","apipa-wire-2",{connected:true});
 assert.equal(e.query({type:"network.ipv4Conflicts"}).conflicts.length,1);
 send(e,"dhcp.request",ids[2]);assert.equal(e.query({type:"network.ipv4Conflicts"}).conflicts.length,0);
});

test("APIPA : épuisement de la plage entière sans simuler 65 024 postes",()=>{
 const first=ipv4ToInt("169.254.1.0"),last=ipv4ToInt("169.254.254.255");
 const occupied=new Set();
 for(let n=first;n<=last;n++)occupied.add(n);
 assert.equal(occupied.size,65024);
 assert.equal(selectApipaAddress(occupied,"169.254.10.20",0),null);
 occupied.delete(first);
 assert.equal(selectApipaAddress(occupied,null,237),"169.254.1.0");
 occupied.add(first);occupied.delete(last);
 assert.equal(selectApipaAddress(occupied,"169.254.0.255",0),"169.254.254.255");
});
