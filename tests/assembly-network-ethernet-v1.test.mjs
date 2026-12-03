import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {addSwitchVlan,setSwitchAccessPort,setSwitchTrunkPort} from "../src/vlan-v1.js";
import {createAssembly} from "../src/assembly-v1.js";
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
