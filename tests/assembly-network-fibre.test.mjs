import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {addSwitchVlan,setSwitchAccessPort,setSwitchTrunkPort} from "../src/vlan-v1.js";
const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
function fixture(){
 const reg=createAssetRegistry();
 const asset=(name,types,caps=[])=>{
  const p=reg.createProfile(name).profile;
  types.forEach((type,i)=>ok(reg.addPortGroup(p.id,{type,prefix:"P"+i+"-",start:1,count:1})));
  caps.forEach(cap=>ok(reg.setProfileNetworkCapability(p.id,cap,true)));
  return reg.createAsset(p.id,{name}).asset;
 };
 const ip=(a,i,n)=>ok(reg.setAssetInterfaceIpv4(a.id,a.ports[i].id,{mode:"static",status:"connected",address:"192.168.10."+n,prefix:24,gateway:null,dns:[]}));
 const wire=(a,b)=>{const connector=a.type==="ethernet-fibre"?"lc-plug":"rj45-male";const c=reg.createCable({connectors:[connector,connector]}).cable;ok(reg.connectCableEnd(c.id,0,a.id));ok(reg.connectCableEnd(c.id,1,b.id));return c;};
 const scenario=()=>({format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"fibre",scenarioVersion:"1",registry:reg.exportState()});
 const ping=(h,a,b,i=0,j=0)=>h.query({type:"network.ping",sourceId:a.id,sourcePortId:a.ports[i].id,targetId:b.id,targetPortId:b.ports[j].id});
 return {reg,asset,ip,wire,scenario,ping};
}
const F="ethernet-fibre",C="ethernet-rj45";
test("Fibre directe : IPv4, rupture, restauration, MAC stable",()=>{
 const f=fixture(),a=f.asset("A",[F]),b=f.asset("B",[F]);
 f.ip(a,0,10);f.ip(b,0,20);
 const cable=f.wire(a.ports[0],b.ports[0]),scenario=f.scenario(),h=createAssembly({scenario});
 assert.equal(f.ping(h,a,b).success,true);
 assert.equal(h.dispatch({commandVersion:1,id:"cut",type:"cable.detach",targetId:cable.id,params:{end:1}}).status,"applied");
 assert.equal(f.ping(h,a,b).success,false);
 assert.equal(h.dispatch({commandVersion:1,id:"restore",type:"cable.attach",targetId:cable.id,params:{end:1,portId:b.ports[0].id}}).status,"applied");
 assert.equal(f.ping(createAssembly({scenario,savedState:h.exportState()}),a,b).success,true);
});
test("Cuivre-fibre : trunk LC entre deux switchs, STP et VLAN",()=>{
 const f=fixture(),a=f.asset("A",[C]),b=f.asset("B",[C]),s=f.asset("S1",[C,F,F],["ethernet-switching","vlan"]),t=f.asset("S2",[C,F,F],["ethernet-switching","vlan"]);
 f.ip(a,0,10);f.ip(b,0,20);
 for(const x of [s,t]){ok(addSwitchVlan(f.reg,x.id,10,"V10"));ok(setSwitchAccessPort(f.reg,x.id,x.ports[0].id,10));for(const p of x.ports.slice(1))ok(setSwitchTrunkPort(f.reg,x.id,p.id,[10]));}
 f.wire(a.ports[0],s.ports[0]);f.wire(b.ports[0],t.ports[0]);f.wire(s.ports[1],t.ports[1]);f.wire(s.ports[2],t.ports[2]);
 const o=f.ping(createAssembly({scenario:f.scenario()}),a,b);
 assert.equal(o.success,true);assert.equal(o.loop,true);assert.equal(o.blockedLinks.length,1);
});
test("Interfaces indépendantes et refus RJ45 sur LC",()=>{
 const f=fixture(),a=f.asset("A",[F]),b=f.asset("B",[F,C]),c=f.asset("C",[C]);
 f.ip(a,0,10);f.ip(b,0,20);f.ip(b,1,21);f.ip(c,0,30);
 const wrong=f.reg.createCable().cable;assert.equal(f.reg.connectCableEnd(wrong.id,0,a.ports[0].id).success,false);
 f.wire(a.ports[0],b.ports[0]);f.wire(b.ports[1],c.ports[0]);
 const h=createAssembly({scenario:f.scenario()});
 assert.equal(f.ping(h,a,b).success,true);assert.equal(f.ping(h,a,c).success,false);
});
