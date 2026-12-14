/* Recette indépendante. Aucune écriture dans src/. Les entrées sont les exports acceptés. */
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {resolve} from "node:path";
import {randomUUID as commandId} from "node:crypto";
import * as identityModule from "../../vendor/identity-access-v1/identity-access-core.js";
import {createFunctionalHost} from "../../src/functional-host-v26.js";
import {createAssemblyAdminRegistry} from "../../src/assembly-network-admin-v1.js";
import {executeWindowsNetworkCommand} from "../../src/assembly-windows-network-v1.js";
import {projectVpn} from "../../src/archir-ipv4-v1.js";
import {prepareBurgerKing,finishBurgerKing,resolveSmbCredential,sites,centralDns} from "../scenario.js";
const dir=process.argv[2],out=process.argv[3]??dir;
mkdirSync(out,{recursive:true});
const {Avant,Apres}=bothReferences(dir);
const before=Avant.raw,after=Apres.raw;
const identityTemplate=JSON.parse(readFileSync(new URL("../../vendor/identity-access-v1/cybernet.json",import.meta.url)));
const rows=[];
const record=async(id,fn)=>{try{const evidence=await fn();rows.push({id,status:"OK",evidence});console.log("OK "+id+" "+JSON.stringify(evidence??""));}catch(e){rows.push({id,status:"ECHEC",evidence:e.message});console.error("ECHEC "+id+" "+e.message);}};
function load(raw){
 const prepared=prepareBurgerKing({mode:"import",raw,identityTemplate,identityModule,commandId});
 const bank=createFunctionalHost({scenario:prepared.scenario,initialAssembly:prepared.initialAssembly,identityModule,resolveSmbCredential,scope:raw.scope,initialUsers:raw.users,authoring:true,commandId,clock:()=>new Date().toISOString(),getContext:()=>({actorId:"user-7",provenance:"student"}),can:()=>true});
 bank.restore(raw);return bank;
}
const eth=a=>a.ports.find(p=>p.type==="ethernet-rj45").id;
const port=(a,n)=>a.ports.find(p=>p.name===n).id;
const get=(b,name)=>{const a=b.assembly.query({type:"asset.list"}).assets.find(a=>a.name===name);assert.ok(a,name);return a;};
const ip=(b,a)=>b.assembly.query({type:"network.interfaces",targetId:a.id}).interfaces.find(p=>p.id===eth(a)).ipv4;
const raw=(b,type,targetId,params={})=>b.assembly.dispatch({commandVersion:1,id:commandId(),type,targetId,params});
const send=(b,type,targetId,params={})=>{const r=raw(b,type,targetId,params);assert.equal(r.status,"applied",JSON.stringify(r));assert.notEqual(r.result?.success,false,JSON.stringify(r));return r.result;};
const win=(b,a,command)=>executeWindowsNetworkCommand({assembly:b.assembly,assetId:a.id,portId:eth(a),commandId,command});
const ping=(b,a,addr,expected=true)=>{const r=win(b,a,"ping "+addr);assert.equal(r.success,expected,r.output);return r.output;};
const dns=(b,a,name,address)=>{const r=b.assembly.query({type:"network.dns.resolve",targetId:a.id,portId:eth(a),name,recordType:"A"});assert.equal(r.address,address,JSON.stringify(r));return r.address;};

import {bothReferences} from "./reference.mjs";
const nomad=b=>get(b,"BK-PC-Dirigeant");
const router=(b,s)=>get(b,"BK-RTR-"+s.suffix);
const pc=(b,s)=>get(b,"BK-PC-"+s.suffix);
const addr=(s,h)=>"192.168."+s.n+"."+h;
const table=(b,a)=>b.assembly.query({type:"network.arpTable",sourceId:a.id,sourcePortId:eth(a)});
function connect(b){
 const a=nomad(b),r=send(b,"network.vpn.remote.connect",a.id,{routerId:router(b,sites[2]).id,clientPortId:eth(a),serverAddress:"94.81.22.5",protocol:"udp",port:1194,username:"dirigeant",password:"BK-recette"});
 return r;
}
for(const s of sites)await record("BK-R04-NATIVE-"+s.suffix,()=>{
 const b=load(after),a=pc(b,s),gw=router(b,s),other=sites.find(x=>x.n!==s.n);
 win(b,a,"arp -d *");
 assert.doesNotMatch(ping(b,a,addr(other,10)),/Cache ARP non actualisé|non confirmée/);
 const t=table(b,a);assert.equal(t.status,"ok");
 const entry=t.entries.find(e=>e.address===addr(s,1));assert.ok(entry,"Passerelle LAN absente du cache");
 const expected=gw.ports.find(p=>p.name==="GE02").macAddress;
 if(expected)assert.equal(entry.mac.toUpperCase().replaceAll(":","-"),expected.toUpperCase().replaceAll(":","-"));
 assert.ok(!t.entries.some(e=>e.address===addr(other,10)),"Aucune MAC distante ne doit être apprise");
 ping(b,a,addr(s,10));assert.ok(table(b,a).entries.some(e=>e.address===addr(s,10)));
 return {gateway:entry.address,remote:addr(other,10)};
});
await record("BK-R04-NATIVE-NOMADE",()=>{
 const b=load(after),a=nomad(b);connect(b);win(b,a,"arp -d *");
 for(const s of sites)assert.doesNotMatch(ping(b,a,addr(s,10)),/Cache ARP non actualisé|non confirmée/);
 const t=table(b,a);assert.equal(t.status,"ok");for(const s of sites)assert.ok(!t.entries.some(e=>e.address===addr(s,10)));
 return "Aucune MAC de serveur privé dans le cache Ethernet du nomade";
});
await record("BK-R05-NATIVE-DNS",()=>{
 const b=load(after),a=nomad(b);connect(b);
 const status=b.assembly.query({type:"network.vpn.remote.status",clientId:a.id});assert.deepEqual(status.session.dnsServers,[centralDns]);
 const out=win(b,a,"ipconfig /all").output;const [lan,vpn]=out.split("Carte VPN nomade");assert.ok(vpn);assert.match(vpn,/DNS[\s\S]*192\.168\.30\.10/i);assert.match(lan,/94\.81\.23\.5/);assert.match(lan,/80\.10\.246\.2/);assert.match(lan,/80\.10\.246\.129/);
 dns(b,a,"srv-republique.bk.test",centralDns);send(b,"network.vpn.remote.disconnect",a.id);
 assert.doesNotMatch(win(b,a,"ipconfig /all").output,/192\.168\.50\.10/);assert.deepEqual(ip(b,a).dns,["80.10.246.2","80.10.246.129"]);
});
await record("BK-R08-NATIVE-WEB",()=>{
 const b=load(after),a=pc(b,sites[0]),web=get(b,"SRV-WEB-PUBLIC");
 const reachable=service=>b.assembly.query({type:"network.applicationReachability",sourceId:a.id,sourcePortId:eth(a),targetId:web.id,targetPortId:eth(web),service}).status;
 assert.equal(reachable("http"),"reachable");assert.notEqual(reachable("https"),"reachable");
 send(b,"network.setApplicationService",web.id,{portId:eth(web),service:"http",enabled:false});assert.notEqual(reachable("http"),"reachable");
 send(b,"network.setApplicationService",web.id,{portId:eth(web),service:"http",enabled:true});assert.equal(reachable("http"),"reachable");
 send(b,"network.setApplicationService",web.id,{portId:eth(web),service:"https",enabled:true});assert.equal(reachable("https"),"reachable");
});
writeFileSync(resolve(out,"recette-nr-native.json"),JSON.stringify(rows,null,2));
if(rows.length!==6||rows.some(r=>r.status!=="OK"))process.exitCode=1;
