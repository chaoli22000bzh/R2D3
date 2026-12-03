import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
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
 assert.equal(f.ping(h,f.a,f.c).status,"unavailable");
 const cmd=(id,type,params)=>assert.equal(h.dispatch({commandVersion:1,id,type,targetId:cable.id,params}).status,"applied");
 cmd("cut","cable.detach",{end:1});assert.equal(f.ping(h,f.a,f.b).success,false);
 cmd("restore","cable.attach",{end:1,portId:f.s2.ports[1].id});assert.equal(f.ping(h,f.a,f.b).success,true);
 const saved=h.exportState();assert.equal(f.ping(createAssembly({scenario,savedState:saved}),f.a,f.b).success,true);
});
test("A2.4.1 : aucun pont entre cartes, aucun succès dans une boucle non recettée",()=>{
 const f=fixture();f.wire(f.a.ports[0],f.b.ports[0]);f.wire(f.b.ports[1],f.c.ports[0]);
 let h=createAssembly({scenario:f.scenario()});
 assert.equal(f.ping(h,f.a,f.c).success,false);
 assert.equal(f.ping(h,f.a,f.b).success,true);
 const g=fixture();g.wire(g.a.ports[0],g.s1.ports[0]);g.wire(g.b.ports[0],g.s1.ports[1]);g.wire(g.s1.ports[2],g.s1.ports[3]);
 h=createAssembly({scenario:g.scenario()});
 assert.equal(g.ping(h,g.a,g.b).status,"unavailable");
});
