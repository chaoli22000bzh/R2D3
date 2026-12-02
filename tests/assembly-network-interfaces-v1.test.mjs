import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
function fixture(){
 const r=createAssetRegistry(),p=r.createProfile("Poste").profile;
 for(const [type,prefix] of [["ethernet-rj45","LAN"],["wifi","WIFI"]]){
  const a=r.addPortGroup(p.id,{type,prefix,start:1,count:1,digits:1});assert.equal(a.success,true,a.message);
 }
 const a=r.createAsset(p.id,{name:"PC01"}).asset;
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a22",scenarioVersion:"1.0.0",registry:r.exportState()};
 const h=createAssembly({scenario});
 return {h,scenario,a,eth:a.ports.find(p=>p.type==="ethernet-rj45").id,wifi:a.ports.find(p=>p.type==="wifi").id};
}
const cmd=(h,i,type,targetId,params)=>h.dispatch({commandVersion:1,id:String(i),type,targetId,params,expectedRevision:h.getSnapshot().revision});
const fixed=address=>({mode:"static",status:"disconnected",address,prefix:24,gateway:null,dns:[]});
const dhcp={mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]};
test("A2.2.1 - deux interfaces explicites, lectures isolées, configuration Wi-Fi distincte",()=>{
 const {h,a,eth,wifi}=fixture(),events=[];
 h.subscribe(e=>events.push(e));
 assert.equal(cmd(h,1,"network.ipv4.set",a.id,{portId:eth,configuration:fixed("192.168.10.10")}).status,"applied");
 assert.equal(cmd(h,2,"network.ipv4.set",a.id,{portId:wifi,configuration:fixed("192.168.20.10")}).status,"applied");
 assert.equal(cmd(h,3,"network.wifi.set",a.id,{portId:wifi,configuration:{ssid:"TEST",security:"open",password:""}}).status,"applied");
 const q=h.query({type:"network.interfaces",targetId:a.id});
 assert.equal(q.interfaces.find(p=>p.id===eth).ipv4.address,"192.168.10.10");
 assert.equal(q.interfaces.find(p=>p.id===wifi).ipv4.address,"192.168.20.10");
 assert.equal(q.interfaces.find(p=>p.id===wifi).clientWifi.ssid,"TEST");
 assert.equal(q.interfaces.find(p=>p.id===eth).clientWifi,null);
 q.interfaces[0].ipv4.address="1.2.3.4";
 assert.equal(h.query({type:"network.interfaces",targetId:a.id}).interfaces.find(p=>p.id===eth).ipv4.address,"192.168.10.10");
 assert.equal(events.length,3);
});
test("A2.2.1 - refus sans mutation, DHCP sans bail inventé, restauration",()=>{
 const {h,scenario,a,eth,wifi}=fixture();
 assert.equal(cmd(h,1,"network.ipv4.set",a.id,{portId:eth,configuration:fixed("192.168.10.10")}).status,"applied");
 const before=h.exportState();
 for(const [i,params] of [[2,{configuration:fixed("192.168.20.10")}],[4,{portId:wifi,configuration:fixed("999.0.0.1")}],[5,{portId:wifi,configuration:{...dhcp,address:"192.168.20.10",prefix:24}}]]){
  assert.equal(cmd(h,i,"network.ipv4.set",a.id,params).status,"rejected");
  assert.deepEqual(h.exportState(),before);
 }
 assert.equal(cmd(h,6,"network.wifi.set",a.id,{portId:eth,configuration:{ssid:"TEST",security:"open",password:""}}).status,"rejected");
 assert.deepEqual(h.exportState(),before);
 assert.equal(cmd(h,7,"network.ipv4.set",a.id,{portId:wifi,configuration:dhcp}).status,"applied");
 const restored=createAssembly({scenario,savedState:h.exportState()});
 assert.deepEqual(restored.exportState(),h.exportState());
 assert.equal(restored.query({type:"network.interfaces",targetId:a.id}).interfaces.find(p=>p.id===wifi).ipv4.address,null);
 assert.equal(cmd(h,8,"network.ipv4.set",a.id,{portId:wifi,configuration:null}).status,"applied");
 assert.equal(h.query({type:"network.interfaces",targetId:a.id}).interfaces.find(p=>p.id===wifi).ipv4,null);
 assert.equal(createAssembly({scenario}).query({type:"network.interfaces",targetId:a.id}).interfaces.find(p=>p.id===eth).ipv4,null);
});

 test("A2.2 - doublon statique accepté et restauré, sans inventer une association Wi-Fi",()=>{
 const {h,scenario,a,eth,wifi}=fixture();
 for(const [i,portId] of [[1,eth],[2,wifi]]) assert.equal(cmd(h,i,"network.ipv4.set",a.id,{portId,configuration:fixed("192.168.10.10")}).status,"applied");
 const restored=createAssembly({scenario,savedState:h.exportState()});
 assert.deepEqual(restored.exportState(),h.exportState());
 assert.deepEqual(restored.query({type:"network.interfaces",targetId:a.id}).interfaces.map(p=>p.ipv4.address),["192.168.10.10","192.168.10.10"]);
 });
