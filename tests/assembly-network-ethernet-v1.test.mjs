import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {addSwitchVlan,setSwitchAccessPort,setSwitchTrunkPort,updateSwitchVlan} from "../src/vlan-v1.js";
import {createAssembly} from "../src/assembly-v1.js";
import {createAssemblyAdminRegistry} from "../src/assembly-network-admin-v1.js";
import {setSwitchInterVlanRouting,setSwitchVlanInterface} from "../src/inter-vlan-routing-v1.js";
import {setSwitchAccessRule} from "../src/inter-vlan-access-policy-v1.js";
import {createRouter,configureRouterPort} from "../src/router-interfaces-v1.js";
const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
function fixture(){
 const reg=createAssetRegistry();
 const profile=(name,count,capabilities=[])=>{
  const p=reg.createProfile(name).profile;
  ok(reg.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count}));
  for(const cap of capabilities)ok(reg.setProfileNetworkCapability(p.id,cap,true));
  return p;
 };
 const host=profile("PC",2),sw=profile("Switch simple",4,["ethernet-switching"]),
  managed=profile("Switch VLAN",4,["ethernet-switching","vlan"]);
 const a=reg.createAsset(host.id,{name:"PC01"}).asset,b=reg.createAsset(host.id,{name:"PC02"}).asset,
  c=reg.createAsset(host.id,{name:"PC03"}).asset,s1=reg.createAsset(sw.id,{name:"SW01"}).asset,
  s2=reg.createAsset(sw.id,{name:"SW02"}).asset,v=reg.createAsset(managed.id,{name:"SW-VLAN"}).asset;
 for(const [x,n] of [[a,10],[b,20],[c,30]])for(const [i,p] of x.ports.entries())
  ok(reg.setAssetInterfaceIpv4(x.id,p.id,{mode:"static",status:"connected",address:"192.168."+ (10+i*10)+"."+n,prefix:24,gateway:null,dns:[]}));
 const wire=(p,q)=>{const cable=reg.createCable().cable;ok(reg.connectCableEnd(cable.id,0,p.id));ok(reg.connectCableEnd(cable.id,1,q.id));return cable;};
 const scenario=()=>({format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a241",scenarioVersion:"1",registry:reg.exportState()});
 const ping=(h,x,y,i=0,j=0)=>h.query({type:"network.ping",sourceId:x.id,sourcePortId:x.ports[i].id,targetId:y.id,targetPortId:y.ports[j].id});
 return {reg,a,b,c,s1,s2,v,wire,scenario,ping};
}
test("A2.4.1 : Ethernet simple multi-switch, coupure, restauration, VLAN étranger et lecture seule",()=>{
 const f=fixture();f.wire(f.a.ports[0],f.s1.ports[0]);f.wire(f.b.ports[0],f.s2.ports[0]);
 const cable=f.wire(f.s1.ports[1],f.s2.ports[1]);f.wire(f.c.ports[0],f.v.ports[0]);
 const scenario=f.scenario(),h=createAssembly({scenario});
 const before=h.exportState();assert.equal(f.ping(h,f.a,f.b).success,true);assert.deepEqual(h.exportState(),before);
 assert.equal(h.query({type:"network.ping",sourceId:f.a.id,targetId:f.b.id}).status,"unavailable");
 assert.equal(f.ping(h,f.a,f.b,1,0).success,false);
 assert.equal(f.ping(h,f.a,f.c).status,"ok");assert.equal(f.ping(h,f.a,f.c).success,false);
 const cmd=(id,type,params)=>assert.equal(h.dispatch({commandVersion:1,id,type,targetId:cable.id,params}).status,"applied");
 cmd("cut","cable.detach",{end:1});assert.equal(f.ping(h,f.a,f.b).success,false);
 cmd("restore","cable.attach",{end:1,portId:f.s2.ports[1].id});assert.equal(f.ping(h,f.a,f.b).success,true);
 const saved=h.exportState();assert.equal(f.ping(createAssembly({scenario,savedState:saved}),f.a,f.b).success,true);
});
test("A2.4.1 : aucun pont entre cartes, tempête dans une boucle non administrable",()=>{
 const f=fixture();f.wire(f.a.ports[0],f.b.ports[0]);f.wire(f.b.ports[1],f.c.ports[0]);
 let h=createAssembly({scenario:f.scenario()});
 assert.equal(f.ping(h,f.a,f.c).success,false);
 assert.equal(f.ping(h,f.a,f.b).success,true);
 const g=fixture();g.wire(g.a.ports[0],g.s1.ports[0]);g.wire(g.b.ports[0],g.s1.ports[1]);g.wire(g.s1.ports[2],g.s1.ports[3]);
 h=createAssembly({scenario:g.scenario()});
 assert.equal(g.ping(h,g.a,g.b).status,"ok");assert.equal(g.ping(h,g.a,g.b).storm,true);
});

test("A2.4.2 : Access de numéros locaux différents et switch non administrable",()=>{
 const f=fixture(),w=f.reg.createAsset(f.v.profileId,{name:"SW-VLAN2"}).asset;
 ok(addSwitchVlan(f.reg,f.v.id,10,"VLAN10"));ok(addSwitchVlan(f.reg,w.id,20,"VLAN20"));
 for(const p of [0,1]){ok(setSwitchAccessPort(f.reg,f.v.id,f.v.ports[p].id,10));ok(setSwitchAccessPort(f.reg,w.id,w.ports[p].id,20));}
 f.wire(f.a.ports[0],f.v.ports[0]);f.wire(f.b.ports[0],w.ports[0]);
 f.wire(f.v.ports[1],f.s1.ports[0]);f.wire(w.ports[1],f.s1.ports[1]);
 f.wire(f.c.ports[0],w.ports[2]);
 const h=createAssembly({scenario:f.scenario()});
 assert.equal(f.ping(h,f.a,f.b).success,true);assert.equal(f.ping(h,f.a,f.c).success,false);
});
test("A2.4.2 : Trunks, VLAN distincts, STP et basculement",()=>{
 const f=fixture(),w=f.reg.createAsset(f.v.profileId,{name:"SW-VLAN2"}).asset;
 for(const x of [f.v,w]){
  for(const n of [10,20])ok(addSwitchVlan(f.reg,x.id,n,"VLAN"+n));
  ok(setSwitchAccessPort(f.reg,x.id,x.ports[0].id,10));
  for(const p of [1,2])ok(setSwitchTrunkPort(f.reg,x.id,x.ports[p].id,[10,20]));
 }
 ok(setSwitchAccessPort(f.reg,w.id,w.ports[3].id,20));
 f.wire(f.a.ports[0],f.v.ports[0]);f.wire(f.b.ports[0],w.ports[0]);f.wire(f.c.ports[0],w.ports[3]);
 const first=f.wire(f.v.ports[1],w.ports[1]),second=f.wire(f.v.ports[2],w.ports[2]);
 const scenario=f.scenario(),h=createAssembly({scenario});
 const before=h.exportState(),o=f.ping(h,f.a,f.b);
 assert.equal(o.success,true);assert.equal(o.loop,true);assert.equal(o.blockedLinks.length,1);assert.equal(o.storm,false);
 assert.equal(f.ping(h,f.a,f.c).success,false);assert.deepEqual(h.exportState(),before);
 assert.equal(h.dispatch({commandVersion:1,id:"cut",type:"cable.detach",targetId:first.id,params:{end:1}}).status,"applied");
 assert.equal(f.ping(h,f.a,f.b).success,true);assert.equal(f.ping(h,f.a,f.b).loop,false);
 const saved=h.exportState();assert.equal(f.ping(createAssembly({scenario,savedState:saved}),f.a,f.b).success,true);
 assert.equal(h.dispatch({commandVersion:1,id:"cut2",type:"cable.detach",targetId:second.id,params:{end:1}}).status,"applied");
 assert.equal(f.ping(h,f.a,f.b).success,false);
});
test("A2.4.2 : Trunks incompatibles et Access/Trunk non garanti",()=>{
 const f=fixture(),w=f.reg.createAsset(f.v.profileId,{name:"SW-VLAN2"}).asset;
 for(const x of [f.v,w])for(const n of [10,20])ok(addSwitchVlan(f.reg,x.id,n,"VLAN"+n));
 ok(setSwitchAccessPort(f.reg,f.v.id,f.v.ports[0].id,10));ok(setSwitchAccessPort(f.reg,w.id,w.ports[0].id,20));
 ok(setSwitchTrunkPort(f.reg,f.v.id,f.v.ports[1].id,[10]));ok(setSwitchTrunkPort(f.reg,w.id,w.ports[1].id,[20]));
 f.wire(f.a.ports[0],f.v.ports[0]);f.wire(f.b.ports[0],w.ports[0]);f.wire(f.v.ports[1],w.ports[1]);
 let h=createAssembly({scenario:f.scenario()});assert.equal(f.ping(h,f.a,f.b).status,"ok");assert.equal(f.ping(h,f.a,f.b).success,false);
 ok(setSwitchAccessPort(f.reg,w.id,w.ports[1].id,20));h=createAssembly({scenario:f.scenario()});
 assert.equal(f.ping(h,f.a,f.b).status,"unavailable");
});

test("A2.4.3 : SVI via Trunk, passerelles, routage et filtrage directionnel",()=>{
 const f=fixture(),r=f.reg;
 const p=r.createProfile("Switch L3").profile;ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"P",start:1,count:4}));
 for(const cap of ["ethernet-switching","vlan","inter-vlan-routing"])ok(r.setProfileNetworkCapability(p.id,cap,true));
 const l3=r.createAsset(p.id,{name:"SW-L3"}).asset;
 for(const x of [f.v,l3]){
  for(const n of [10,20])ok(addSwitchVlan(r,x.id,n,"VLAN"+n));
  ok(setSwitchTrunkPort(r,x.id,x.ports[2].id,[10,20]));
 }
 ok(setSwitchAccessPort(r,f.v.id,f.v.ports[0].id,10));ok(setSwitchAccessPort(r,f.v.id,f.v.ports[1].id,20));
 ok(setSwitchAccessPort(r,l3.id,l3.ports[0].id,10));
 f.wire(f.a.ports[0],f.v.ports[0]);f.wire(f.b.ports[0],f.v.ports[1]);f.wire(f.c.ports[0],l3.ports[0]);
 f.wire(f.v.ports[2],l3.ports[2]);
 const ip=(a,address,gateway)=>ok(r.setAssetInterfaceIpv4(a.id,a.ports[0].id,{mode:"static",status:"connected",address,prefix:24,gateway,dns:[]}));
 ip(f.a,"192.168.10.10","192.168.10.1");ip(f.b,"192.168.20.20","192.168.20.1");ip(f.c,"192.168.10.30","192.168.10.254");
 ok(setSwitchVlanInterface(r,l3.id,10,"192.168.10.1",24));ok(setSwitchVlanInterface(r,l3.id,20,"192.168.20.1",24));
 const h=()=>createAssembly({scenario:f.scenario()});
 assert.equal(f.ping(h(),f.a,f.b).success,false);
 assert.equal(f.ping(h(),f.a,f.c).success,true);
 ok(setSwitchInterVlanRouting(r,l3.id,true));assert.equal(f.ping(h(),f.a,f.b).success,true);
 ip(f.b,"192.168.20.20","192.168.20.254");assert.equal(f.ping(h(),f.a,f.b).success,false);
 ip(f.b,"192.168.20.20","192.168.20.1");
 ok(setSwitchAccessRule(r,l3.id,{id:"deny20",sourceVlan:20,targetVlan:10,enabled:true}));
 const scenario=f.scenario(),a=h(),before=a.exportState();
 assert.equal(f.ping(a,f.a,f.b).success,true);assert.equal(f.ping(a,f.b,f.a).code,"access_denied");
 assert.deepEqual(a.exportState(),before);assert.equal(f.ping(createAssembly({scenario,savedState:before}),f.b,f.a).success,false);
 ok(setSwitchTrunkPort(r,l3.id,l3.ports[2].id,[10]));assert.equal(f.ping(h(),f.a,f.b).success,false);
});
test("A2.4.3 : routeur LAN/DMZ via commutation, interfaces choisies et absence de repli",()=>{
 const f=fixture(),r=f.reg,router=createRouter(r,{name:"RTR"}).asset;
 const configure=(i,role,address)=>ok(configureRouterPort(r,router.id,router.ports[i].id,{role,mode:"static",address,prefix:24,gateway:""}));
 configure(1,"lan","192.168.10.1");configure(2,"lan","192.168.20.1");
 const ip=(a,address,gateway)=>ok(r.setAssetInterfaceIpv4(a.id,a.ports[0].id,{mode:"static",status:"connected",address,prefix:24,gateway,dns:[]}));
 ip(f.a,"192.168.10.10","192.168.10.1");ip(f.b,"192.168.20.20","192.168.20.1");
 f.wire(f.a.ports[0],f.s1.ports[0]);f.wire(f.s1.ports[1],router.ports[1]);f.wire(f.b.ports[0],router.ports[2]);
 const h=()=>createAssembly({scenario:f.scenario()});
 assert.equal(f.ping(h(),f.a,f.b).success,true);assert.equal(f.ping(h(),f.b,f.a).success,true);
 configure(2,"dmz","192.168.20.1");assert.equal(f.ping(h(),f.a,f.b).success,true);assert.equal(f.ping(h(),f.b,f.a).success,false);
 ip(f.b,"192.168.20.20","192.168.20.254");assert.equal(f.ping(h(),f.a,f.b).success,false);
 configure(2,"wan","192.168.20.1");assert.equal(f.ping(h(),f.b,f.a).status,"unavailable");
});

test("A2.6.1 / V03 A : corriger le VLAN ne corrige pas la passerelle",()=>{
 const f=fixture(),r=f.reg;
 const p=r.createProfile("L3").profile;ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"P",start:1,count:4}));
 for(const cap of ["ethernet-switching","vlan","inter-vlan-routing"])ok(r.setProfileNetworkCapability(p.id,cap,true));
 const l3=r.createAsset(p.id,{name:"SW-L3"}).asset;
 for(const n of [10,20,30])ok(addSwitchVlan(r,l3.id,n,"VLAN"+n));
 ok(setSwitchAccessPort(r,l3.id,l3.ports[0].id,30));ok(setSwitchAccessPort(r,l3.id,l3.ports[1].id,20));
 ok(setSwitchVlanInterface(r,l3.id,10,"192.168.10.1",24));ok(setSwitchVlanInterface(r,l3.id,20,"192.168.20.1",24));ok(setSwitchInterVlanRouting(r,l3.id,true));
 const config=(address,gateway)=>({mode:"static",status:"connected",address,prefix:24,gateway,dns:[]});
 ok(r.setAssetInterfaceIpv4(f.a.id,f.a.ports[0].id,config("192.168.10.10","192.168.10.254")));
 ok(r.setAssetInterfaceIpv4(f.b.id,f.b.ports[0].id,config("192.168.20.20","192.168.20.1")));
 f.wire(f.a.ports[0],l3.ports[0]);f.wire(f.b.ports[0],l3.ports[1]);
 const scenario=f.scenario(),h=createAssembly({scenario});
 let seq=0;const facade=createAssemblyAdminRegistry({assembly:h,commandId:()=>"a261-admin-"+(++seq)});
 const ping=()=>f.ping(h,f.a,f.b);
 assert.equal(ping().success,false);
 ok(setSwitchAccessPort(facade,l3.id,l3.ports[0].id,10));
 assert.equal(ping().success,false);
 assert.equal(h.dispatch({commandVersion:1,id:"fix-gw",type:"network.ipv4.set",targetId:f.a.id,params:{portId:f.a.ports[0].id,configuration:config("192.168.10.10","192.168.10.1")}}).status,"applied");
 const before=h.exportState();assert.equal(ping().success,true);assert.deepEqual(h.exportState(),before);
 assert.equal(f.ping(createAssembly({scenario,savedState:before}),f.a,f.b).success,true);
});

test("A2.6.1 / V03 B : liaison de secours sans VLAN requis",()=>{
 const f=fixture(),w=f.reg.createAsset(f.v.profileId,{name:"SW-VLAN2"}).asset;
 for(const x of [f.v,w]){
  for(const n of [10,20])ok(addSwitchVlan(f.reg,x.id,n,"VLAN"+n));
  ok(setSwitchAccessPort(f.reg,x.id,x.ports[0].id,10));
  for(const p of [1,2])ok(setSwitchTrunkPort(f.reg,x.id,x.ports[p].id,[10,20]));
 }
 f.wire(f.a.ports[0],f.v.ports[0]);f.wire(f.b.ports[0],w.ports[0]);
 const first=f.wire(f.v.ports[1],w.ports[1]),second=f.wire(f.v.ports[2],w.ports[2]);
 const h=createAssembly({scenario:f.scenario()});
 let seq=0;const facade=createAssemblyAdminRegistry({assembly:h,commandId:()=>"a261-stp-"+(++seq)});
 assert.equal(f.ping(h,f.a,f.b).success,true);assert.equal(f.ping(h,f.a,f.b).blockedLinks.length,1);
 ok(setSwitchTrunkPort(facade,w.id,w.ports[2].id,[20]));
 assert.equal(f.ping(h,f.a,f.b).success,true);
 assert.equal(h.dispatch({commandVersion:1,id:"cut-active",type:"cable.detach",targetId:first.id,params:{end:1}}).status,"applied");
 assert.equal(f.ping(h,f.a,f.b).success,false);
 ok(setSwitchTrunkPort(facade,w.id,w.ports[2].id,[10,20]));
 assert.equal(f.ping(h,f.a,f.b).success,true);
});

test("A2.6.1 / V03 E : suppression de la boucle, erreur IPv4 restante",()=>{
 const f=fixture();f.wire(f.a.ports[0],f.s1.ports[0]);f.wire(f.b.ports[0],f.s1.ports[1]);
 const loop=f.wire(f.s1.ports[2],f.s1.ports[3]);
 const config=address=>({mode:"static",status:"connected",address,prefix:24,gateway:null,dns:[]});
 ok(f.reg.setAssetInterfaceIpv4(f.b.id,f.b.ports[0].id,config("192.168.99.20")));
 const h=createAssembly({scenario:f.scenario()});
 assert.equal(f.ping(h,f.a,f.b).success,false);
 assert.equal(h.dispatch({commandVersion:1,id:"cut-loop",type:"cable.detach",targetId:loop.id,params:{end:1}}).status,"applied");
 assert.equal(f.ping(h,f.a,f.b).success,false);
 assert.equal(h.dispatch({commandVersion:1,id:"fix-ip",type:"network.ipv4.set",targetId:f.b.id,params:{portId:f.b.ports[0].id,configuration:config("192.168.10.20")}}).status,"applied");
 assert.equal(f.ping(h,f.a,f.b).success,true);
});

test("A2.6.1 / V03 F : renumérotation locale et correspondance Trunk",()=>{
 const f=fixture(),w=f.reg.createAsset(f.v.profileId,{name:"SW-VLAN2"}).asset;
 for(const x of [f.v,w]){
  ok(addSwitchVlan(f.reg,x.id,10,"PRO"));ok(setSwitchAccessPort(f.reg,x.id,x.ports[0].id,10));ok(setSwitchTrunkPort(f.reg,x.id,x.ports[1].id,[10]));
 }
 f.wire(f.a.ports[0],f.v.ports[0]);f.wire(f.b.ports[0],w.ports[0]);f.wire(f.v.ports[1],w.ports[1]);
 const h=createAssembly({scenario:f.scenario()});let seq=0;
 const facade=createAssemblyAdminRegistry({assembly:h,commandId:()=>"a261-vlan-"+(++seq)});
 const vlanId=id=>facade.getAsset(id).vlanConfig.vlans.find(v=>v.number===10).id;
 assert.equal(f.ping(h,f.a,f.b).success,true);
 ok(updateSwitchVlan(facade,f.v.id,vlanId(f.v.id),20,"PRO"));
 assert.equal(f.ping(h,f.a,f.b).success,false);
 ok(updateSwitchVlan(facade,w.id,vlanId(w.id),20,"PRO"));
 assert.equal(f.ping(h,f.a,f.b).success,true);
});

test("AUD-006 : interfaces explicites, brassage passif et redondance STP cuivre/LC",()=>{
 const f=fixture(),r=f.reg;
 const checked=result=>{ok(result);return result;};
 const p=checked(r.createProfile("Switch VLAN mixte AUD-006")).profile;
 checked(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"GE",start:1,count:2}));
 checked(r.addPortGroup(p.id,{type:"ethernet-fibre",prefix:"SFP",start:1,count:1}));
 for(const cap of ["ethernet-switching","vlan"])checked(r.setProfileNetworkCapability(p.id,cap,true));
 const a=checked(r.createAsset(p.id,{name:"SW-A"})).asset,b=checked(r.createAsset(p.id,{name:"SW-B"})).asset;
 const copper=x=>x.ports.filter(q=>q.type==="ethernet-rj45"),lc=x=>x.ports.find(q=>q.type==="ethernet-fibre");
 for(const sw of [a,b]){
  ok(addSwitchVlan(r,sw.id,10,"VLAN10"));
  ok(setSwitchAccessPort(r,sw.id,copper(sw)[0].id,10));
  ok(setSwitchTrunkPort(r,sw.id,copper(sw)[1].id,[10]));
  ok(setSwitchTrunkPort(r,sw.id,lc(sw).id,[10]));
 }
 const place=checked(r.createPlace({name:"Baie AUD-006"})).place;
 const panel=checked(r.createPanel({name:"BRASSAGE",placeId:place.id,prefix:"P",start:1,count:1})).panel.ports[0];
 const outlet=checked(r.createWallOutlet({name:"PRISE",location:"Salle AUD-006"})).outlet.ports[0];
 f.wire(f.a.ports[0],copper(a)[0]);f.wire(f.b.ports[0],copper(b)[0]);
 f.wire(f.a.ports[1],f.b.ports[1]);
 f.wire(copper(a)[1],panel.front);
 const permanent=f.wire(panel.back,outlet.back);
 f.wire(outlet.front,copper(b)[1]);
 const fiber=checked(r.connectNewCable(lc(a).id,lc(b).id,["lc-plug","lc-plug"])).cable;
 const scenario=f.scenario();let h=createAssembly({scenario});
 const ping=(i=0,j=0)=>f.ping(h,f.a,f.b,i,j);
 const command=(id,type,cable,params)=>assert.equal(h.dispatch({commandVersion:1,id,type,targetId:cable.id,params}).status,"applied");
 const before=h.exportState(),initial=ping();
 assert.equal(initial.success,true,JSON.stringify(initial));assert.equal(initial.loop,true);assert.equal(initial.storm,false);assert.equal(initial.blockedLinks.length,1);
 assert.equal(ping(1,1).success,true);assert.equal(ping(0,1).success,false);assert.equal(ping(1,0).success,false);
 assert.equal(h.query({type:"network.ping",sourceId:f.a.id,targetId:f.b.id}).status,"unavailable");
 assert.deepEqual(h.exportState(),before);
 command("cut-lc","cable.detach",fiber,{end:1});
 assert.equal(ping().success,true);assert.equal(ping().loop,false);
 command("restore-lc","cable.attach",fiber,{end:1,portId:lc(b).id});
 command("cut-passive","cable.detach",permanent,{end:1});
 assert.equal(ping().success,true);assert.equal(ping().loop,false);
 command("cut-both","cable.detach",fiber,{end:1});
 assert.equal(ping().success,false);assert.equal(ping(1,1).success,true);
 command("restore-passive","cable.attach",permanent,{end:1,portId:outlet.back.id});
 assert.equal(ping().success,true);
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});
 assert.deepEqual(h.exportState(),saved);assert.equal(ping().success,true);assert.equal(ping(1,1).success,true);
});

test("AUD-018 : ARP des passerelles SVI, MAC de base commune, domaines et persistance",()=>{
 const f=fixture(),r=f.reg;
 const checked=result=>{ok(result);return result;};
 const p=checked(r.createProfile("Switch L3 AUD-018")).profile;
 checked(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:4}));
 for(const cap of ["ethernet-switching","vlan","inter-vlan-routing"])ok(r.setProfileNetworkCapability(p.id,cap,true));
 const sw=checked(r.createAsset(p.id,{name:"SW-L3-A",manufacturer:"Cisco"})).asset;
 const other=checked(r.createAsset(p.id,{name:"SW-L3-B",manufacturer:"Cisco"})).asset;
 for(const device of [sw,other]){
  for(const n of [10,20]){
   ok(addSwitchVlan(r,device.id,n,"VLAN"+n));
   ok(setSwitchVlanInterface(r,device.id,n,"192.168."+n+".1",24,true));
  }
  ok(setSwitchInterVlanRouting(r,device.id,true));
 }
 const svi=(device,n)=>"svi:"+r.getAsset(device.id).vlanConfig.vlans.find(v=>v.number===n).id;
 const base=r.getAssetInterfaceMac(sw.id,svi(sw,10));
 assert.match(base,/^E8-0A-B9-(?:[0-9A-F]{2}-){2}[0-9A-F]{2}$/);
 assert.equal(r.getAssetInterfaceMac(sw.id,svi(sw,20)),base);
 assert.notEqual(r.getAssetInterfaceMac(other.id,svi(other,10)),base);
 assert.equal(r.getAssetInterfaceMac(other.id,svi(other,10)),r.getAssetInterfaceMac(other.id,svi(other,20)));
 assert.ok(!sw.ports.some(port=>port.macAddress===base));
 assert.notEqual(r.getAssetInterfaceMac(sw.id,"management"),base);
 assert.equal(r.getAssetInterfaceMac(sw.id,"svi:inconnue"),null);
 const original=r.exportState(),legacy=structuredClone(original);
 for(const a of legacy.assets)delete a.sviMacAddress;
 const migrated=createAssetRegistry(legacy);
 assert.equal(migrated.getAssetInterfaceMac(sw.id,svi(sw,10)),base);
 assert.deepEqual(migrated.exportState(),original);
 ok(updateSwitchVlan(r,sw.id,r.getAsset(sw.id).vlanConfig.vlans.find(v=>v.number===20).id,30,"VLAN30"));
 // L'identité ne dépend pas du numéro du VLAN ni de son adresse.
 assert.equal(r.getAssetInterfaceMac(sw.id,svi(sw,30)),base);
 ok(setSwitchVlanInterface(r,sw.id,30,"192.168.20.1",24,true));
 ok(setSwitchAccessPort(r,sw.id,sw.ports[0].id,10));ok(setSwitchAccessPort(r,sw.id,sw.ports[1].id,30));
 const ip=(a,address,gateway)=>ok(r.setAssetInterfaceIpv4(a.id,a.ports[0].id,{mode:"static",status:"connected",address,prefix:24,gateway,dns:[]}));
 ip(f.a,"192.168.10.10","192.168.10.1");ip(f.b,"192.168.20.20","192.168.20.1");
 f.wire(f.a.ports[0],sw.ports[0]);const cable=f.wire(f.b.ports[0],sw.ports[1]);
 const scenario=f.scenario();let h=createAssembly({scenario});
 let seq=0;const cmd=(type,targetId,params)=>h.dispatch({commandVersion:1,id:"audit-svi-"+(++seq),type,targetId,params});
 const table=(a,i=0)=>h.query({type:"network.arpTable",sourceId:a.id,sourcePortId:a.ports[i].id}).entries;
 const learn=(a,b)=>cmd("network.arpLearn",a.id,{portId:a.ports[0].id,peerId:b.id,peerPortId:b.ports[0].id});
 const applied=(type,target,params)=>assert.equal(cmd(type,target,params).status,"applied");
 assert.equal(h.query({type:"network.layer2",sourceId:f.a.id,sourcePortId:f.a.ports[0].id,targetId:f.b.id,targetPortId:f.b.ports[0].id}).success,false);
 assert.equal(f.ping(h,f.a,f.b).success,true);assert.equal(f.ping(h,f.b,f.a).success,true);
 assert.equal(learn(f.a,f.b).status,"applied");assert.equal(learn(f.b,f.a).status,"applied");
 const mac=base.toLowerCase(),entry=address=>[{address,mac,type:"dynamique"}];
 assert.deepEqual(table(f.a),entry("192.168.10.1"));assert.deepEqual(table(f.b),entry("192.168.20.1"));assert.deepEqual(table(f.a,1),[]);
 assert.notEqual(mac,r.getAssetInterfaceMac(f.b.id,f.b.ports[0].id).toLowerCase());
 const saved=h.exportState();h=createAssembly({scenario,savedState:saved});assert.deepEqual(h.exportState(),saved);
 assert.deepEqual(table(f.a),entry("192.168.10.1"));
 applied("network.arpClear",f.a.id,{portId:f.a.ports[0].id});
 assert.deepEqual(table(f.a),[]);assert.deepEqual(table(f.b),entry("192.168.20.1"));
 applied("cable.detach",cable.id,{end:1});assert.equal(f.ping(h,f.a,f.b).success,false);
 assert.equal(learn(f.a,f.b).status,"rejected");assert.deepEqual(table(f.a),[]);
 applied("cable.attach",cable.id,{end:1,portId:sw.ports[1].id});
 const facade=createAssemblyAdminRegistry({assembly:h,commandId:()=> "audit-svi-admin-"+(++seq)});
 ok(setSwitchInterVlanRouting(facade,sw.id,false));assert.equal(learn(f.a,f.b).status,"rejected");
 ok(setSwitchInterVlanRouting(facade,sw.id,true));assert.equal(learn(f.a,f.b).status,"applied");
 assert.deepEqual(table(f.a),entry("192.168.10.1"));
 assert.equal(h.query({type:"asset.get",targetId:sw.id}).asset.sviMacAddress,base);
 assert.deepEqual(h.query({type:"asset.get",targetId:sw.id}).asset.ports.map(p=>p.macAddress),sw.ports.map(p=>p.macAddress));
});
