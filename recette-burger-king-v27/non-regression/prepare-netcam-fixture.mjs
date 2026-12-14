/* Génération de la fixture complémentaire 05 avec le moteur historique gelé.
 * Exécuter depuis recette-convergence-generale-v27/ au SHA 4ad454fb.
 * Aucune donnée du candidat et aucune modification du moteur. */
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {resolve} from "node:path";
import {randomUUID as commandId} from "node:crypto";
import * as identityModule from "../vendor/identity-access-v1/identity-access-core.js";
import {createFunctionalHost} from "../src/functional-host-v26.js";
import {makeGeneralReference,initializeGeneralReference,prepareGeneralPark,resolveSmbCredential} from "./scenario.js";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {configureWifiAp} from "../src/wifi-ap-v1.js";
import {addSwitchVlan,setSwitchAccessPort,setSwitchTrunkPort} from "../src/vlan-v1.js";
import {setSwitchInterVlanRouting,setSwitchVlanInterface} from "../src/inter-vlan-routing-v1.js";
import {setSwitchAccessRule} from "../src/inter-vlan-access-policy-v1.js";
import {configureSwitchDhcp} from "../src/switch-dhcp-service-v1.js";
const template=JSON.parse(readFileSync(new URL("../vendor/identity-access-v1/cybernet.json",import.meta.url)));
const must=r=>{assert.equal(r?.success,true,JSON.stringify(r));return r;};
const scenario=makeGeneralReference(template),r=createAssetRegistry(scenario.registry);
const asset=n=>{const a=r.listAssets().find(a=>a.name===n);assert.ok(a,n);return a;};
const port=(a,t="ethernet-rj45")=>{const p=a.ports.find(p=>p.type===t);assert.ok(p,a.name);return p.id;};
const unplug=p=>{const c=r.listCables().find(c=>c.ends.some(e=>e?.portId===p));assert.ok(c,p);const end=c.ends.findIndex(e=>e?.portId===p);must(r.disconnectCableEnd(c.id,end));return {c,end};};
const replug=(p,q)=>{const {c,end}=unplug(p);must(r.connectCableEnd(c.id,end,q));};
const dynamic=(a,p)=>must(r.setAssetInterfaceIpv4(a.id,p,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
const sw=asset("SW-L3"),ap=asset("AP01"),cam=asset("CAM01"),mobile=asset("MOBILE01"),tablet=asset("TABLETTE01"),portable=asset("PORTABLE01"),base=asset("SW-SMB");
unplug(sw.ports[0].id);replug(base.ports[14].id,sw.ports[0].id);replug(base.ports[15].id,sw.ports[1].id);
const ap2=must(r.createAsset(ap.profileId,{name:"AP02"})).asset;must(r.connectNewCable(port(ap2),sw.ports[2].id,["rj45-male","rj45-male"]));
for(const [n,label] of [[10,"PRO"],[20,"VISITEURS"]]){must(addSwitchVlan(r,sw.id,n,label));must(setSwitchVlanInterface(r,sw.id,n,"192.168."+(100+n)+".1",24));}
must(setSwitchInterVlanRouting(r,sw.id,true));must(setSwitchAccessRule(r,sw.id,{id:"guest-deny",sourceVlan:20,targetVlan:10,enabled:true}));
for(const i of [0,2])must(setSwitchTrunkPort(r,sw.id,sw.ports[i].id,[1,10,20]));must(setSwitchAccessPort(r,sw.id,sw.ports[1].id,10));
const dns=asset("SRV-DNS"),old=r.listCables().find(c=>c.ends.some(e=>e?.portId===port(dns)));replug(old.ends.find(e=>e?.portId!==port(dns)).portId,sw.ports[3].id);
must(setSwitchAccessPort(r,sw.id,sw.ports[3].id,10));must(r.setAssetInterfaceIpv4(dns.id,port(dns),{mode:"static",status:"connected",address:"192.168.110.53",prefix:24,gateway:"192.168.110.1",dns:[]}));
must(r.setAssetDnsServerConfig(dns.id,{assetId:dns.id,enabled:true,zones:[{domain:"wifi.test",records:[{name:"srv-dns.wifi.test",type:"A",value:"192.168.110.53",ttl:120}]}]}));
const ssids=[{id:"pro",name:"PRO",enabled:true,security:"wpa2-personal",password:"Recette-Pro-2026",clientIsolation:false,vlanNumber:10,bands:["2.4","5"]},{id:"guest",name:"VISITEURS",enabled:true,security:"wpa2-personal",password:"Recette-Invites-2026",clientIsolation:true,vlanNumber:20,bands:["2.4","5"]}];
for(const [i,a] of [ap,ap2].entries()){must(configureWifiAp(r,a.id,{enabled:true,ssids}));must(r.setAssetManagementConfig(a.id,{assetId:a.id,mode:"static",address:"192.168.1."+(11+i),prefix:24,gateway:null,dns:[],lease:null}));}
must(configureSwitchDhcp(r,sw.id,{enabled:true,pools:[10,20].map(n=>({id:"v"+n,vlanNumber:n,start:"192.168."+(100+n)+".100",end:"192.168."+(100+n)+".110",prefix:24,gateway:"192.168."+(100+n)+".1",dns:n===10?["192.168.110.53"]:[],leaseSeconds:3600}))}));
dynamic(cam,port(cam));const cam2=must(r.createAsset(cam.profileId,{name:"CAM02"})).asset;
const associations=[[mobile,ap,ssids[0]],[tablet,ap,ssids[1]],[portable,ap,ssids[1]],[cam2,ap2,ssids[0]]];
for(const [a,,s] of associations){const p=port(a,"wifi");dynamic(a,p);must(r.setAssetClientWifi(a.id,p,{ssid:s.name,security:s.security,password:s.password}));}
scenario.registry=r.exportState();const native=createAssembly({scenario,identityModule,resolveSmbCredential});initializeGeneralReference(native,scenario,commandId);
const initialUsers={format:"r2d3-users",version:1,nextId:8,services:[{id:"service-1",name:"Support"}],users:[{id:"user-2",firstName:"Julie",lastName:"Bernard",email:"julie@example.test",active:true,serviceIds:["service-1"],assetIds:[asset("PC01").id],accountRefs:[{engine:"identity-access",context:"domain-1",id:"account-2"}]},{id:"user-3",firstName:"Julie",lastName:"Bernard",email:"julie.accueil@example.test",active:true,serviceIds:[],assetIds:[mobile.id],accountRefs:[]},...[[4,"Camille","Martin",1],[5,"Noa","Leroy",2],[6,"Lina","Petit",2],[7,"Alex","Durand",0]].map(([id,firstName,lastName,supportLevel])=>({id:"user-"+id,firstName,lastName,supportLevel,active:true,serviceIds:id===7?[]:["service-1"],assetIds:[],accountRefs:[]}))]};
function host(s,n){return createFunctionalHost({scenario:s,initialAssembly:n.exportState(),identityModule,resolveSmbCredential,scope:{studentId:"eleve-recette",tpId:"convergence-generale-v27"},initialUsers,authoring:true,commandId,clock:()=>new Date().toISOString(),getContext:()=>({actorId:"user-7",provenance:"student",identitySessionId:"session-1"}),can:()=>true,d3:{prioritySort:true,allowImpossible:true,initialTickets:[]}});}
const b=host(scenario,native);
function send(type,a,params){const q=b.assembly.dispatch({commandVersion:1,id:commandId(),type,targetId:a.id,params});assert.equal(q.status,"applied",JSON.stringify(q));assert.notEqual(q.result?.success,false);return q.result;}
for(const [a,x,s] of associations){const p=port(a,"wifi");send("network.wifi.connect",a,{portId:p,apId:x.id,ssidId:s.id});assert.equal(send("network.dhcp.request",a,{portId:p}).dhcpStatus,"lease");}
assert.equal(send("network.dhcp.request",cam,{portId:port(cam)}).dhcpStatus,"lease");
const raw=b.exportState(),prep=prepareGeneralPark({mode:"import",raw,identityTemplate:template,identityModule,commandId}),restored=host(prep.scenario,prep.native);restored.restore(raw);
assert.equal(restored.assembly.query({type:"asset.list"}).assets.length,28);
const out=resolve(process.argv[2]??"exports-complementaires");mkdirSync(out,{recursive:true});writeFileSync(resolve(out,"05-Wifi-NetCam.json"),JSON.stringify(raw,null,2)+"\n");
