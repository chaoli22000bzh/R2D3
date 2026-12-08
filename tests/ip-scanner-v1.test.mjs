import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {createWifiAccessPoint,configureWifiAp} from "../src/wifi-ap-v1.js";
import {addSwitchVlan,setSwitchAccessPort,setSwitchTrunkPort} from "../src/vlan-v1.js";
import {parseScanRange,scanNetwork,ipv4Number,scanInterfaces,createIpScan} from "../src/ip-scanner-v1.js";
test("Scanner : plages IPv4 libres et bornes",()=>{
 for(const [range,count] of [["10.0.0.1",1],["10.0.1.1-254",254],["172.16.0.250-172.16.1.5",12],["10.1.0.0/16",65536],["0.0.0.0/0",4294967296]])assert.equal(parseScanRange(range).count,count);
 for(const range of ["10.0.0.256","10.0.0.2-1","10.0.0.1/33","10.0.0.1/",""])assert.equal(parseScanRange(range),null);
});
test("Scanner : seules les réponses observées sont affichées, MAC distante masquée",()=>{
 const assets=[{id:"a",name:"PC",status:"En service"},{id:"b",name:"Serveur",status:"En service"},{id:"c",name:"Imprimante",status:"En service"}];
 const mapping=assets.map(a=>({assetId:a.id,portId:a.id+"p",objectId:a.id,medium:"ethernet-rj45"}));
 const state={objectsById:Object.fromEntries(assets.map((a,i)=>[a.id,{config:{ipv4:{address:"10.0.0."+(i+1),prefix:24},macAddress:"02-00-00-00-00-0"+i}}]))};
 const assembly={getSnapshot:()=>({revision:0}),query:q=>q.type==="network.projection"?{mapping}:q.type==="network.snapshot"?{state}:q.type==="asset.list"?{assets}:q.type==="network.ping"?{success:q.targetId==="b"}:{success:false}};
 const r=scanNetwork({assembly,assetId:"a",portId:"ap",range:"10.0.0.0/24"});
 assert.equal(r.success,true);assert.deepEqual(r.rows.map(x=>x.assetId),["a","b"]);assert.equal(r.rows[1].mac,"");
});
test("Scanner : sélection des interfaces IPv4 RJ45, fibre et Wi-Fi configurées",()=>{
 const mapping=[
  {assetId:"pc",portId:"rj45",objectId:"rj45",medium:"ethernet-rj45"},
  {assetId:"pc",portId:"fibre",objectId:"fibre",medium:"ethernet-fibre"},
  {assetId:"pc",portId:"wifi",objectId:"wifi",medium:"wifi"},
  {assetId:"pc",portId:"absent",objectId:"absent",medium:"ethernet-rj45"},
  {assetId:"pc",portId:"deferred",objectId:"deferred",medium:"ethernet-fibre",configurationDeferred:true},
  {assetId:"pc",portId:"incomplete",objectId:"incomplete",medium:"wifi"},
  {assetId:"other",portId:"other",objectId:"other",medium:"ethernet-rj45"}
 ];
 const state={objectsById:{
  rj45:{config:{ipv4:{address:"10.0.0.10",prefix:24}}},
  fibre:{config:{ipv4:{address:"10.0.1.10",prefix:25}}},
  wifi:{config:{ipv4:{address:"10.0.2.10",prefix:26}}},
  absent:{config:{}},
  deferred:{config:{ipv4:{address:"10.0.3.10",prefix:24}}},
  incomplete:{config:{ipv4:{address:"10.0.4.10"}}},
  other:{config:{ipv4:{address:"10.0.5.10",prefix:24}}}
 }};
 const assembly={query:q=>q.type==="network.projection"?{mapping}:q.type==="network.snapshot"?{state}:null};
 assert.deepEqual(scanInterfaces(assembly,"pc"),[
  {portId:"rj45",address:"10.0.0.10",prefix:24},
  {portId:"fibre",address:"10.0.1.10",prefix:25},
  {portId:"wifi",address:"10.0.2.10",prefix:26}
 ]);
});
test("Scanner : refus d'un équipement source hors service malgré une IPv4 valide",()=>{
 const assets=[{id:"pc",name:"PC",status:"Hors service"}];
 const mapping=[{assetId:"pc",portId:"lan",objectId:"pc",medium:"ethernet-rj45"}];
 const state={objectsById:{pc:{config:{ipv4:{address:"10.0.0.10",prefix:24}}}}};
 const assembly={getSnapshot:()=>({revision:0}),query:q=>q.type==="network.projection"?{mapping}:q.type==="network.snapshot"?{state}:q.type==="asset.list"?{assets}:{success:true}};
 assert.deepEqual(scanInterfaces(assembly,"pc"),[{portId:"lan",address:"10.0.0.10",prefix:24}]);
 const r=scanNetwork({assembly,assetId:"pc",portId:"lan",range:"10.0.0.0/24"});
 assert.equal(r.success,false);
 assert.equal(r.code,"source_unavailable");
 assert.equal(r.message,"Poste hors service.");
});
test("Scanner : MAC canonique locale visible, MAC distante routée masquée",()=>{
 const assets=[{id:"source",name:"PC",status:"En service"},{id:"local",name:"Serveur local",status:"En service"},{id:"remote",name:"Serveur distant",status:"En service"}];
 const mapping=assets.map(a=>({assetId:a.id,portId:a.id+"p",objectId:a.id,medium:"ethernet-rj45"}));
 const state={objectsById:{
  source:{config:{ipv4:{address:"10.0.0.10",prefix:24},macAddress:"02-00-00-00-00-01"}},
  local:{config:{ipv4:{address:"10.0.0.20",prefix:24},macAddress:"00-1B-21-12-34-56"}},
  remote:{config:{ipv4:{address:"10.0.1.20",prefix:24},macAddress:"00-1B-21-12-34-57"}}
 }};
 const assembly={getSnapshot:()=>({revision:0}),query:q=>{
  if(q.type==="network.projection")return {mapping};
  if(q.type==="network.snapshot")return {state};
  if(q.type==="asset.list")return {assets};
  if(q.type==="network.ping")return {success:q.targetId==="local"||q.targetId==="remote"};
  if(q.type==="network.layer2")return {success:q.targetId==="local"};
  return {success:false};
 }};
 const r=scanNetwork({assembly,assetId:"source",portId:"sourcep",range:"10.0.0.0/23"});
 assert.equal(r.success,true);
 assert.deepEqual(r.rows.map(x=>({assetId:x.assetId,mac:x.mac})),[
  {assetId:"source",mac:"02-00-00-00-00-01"},
  {assetId:"local",mac:"00-1B-21-12-34-56"},
  {assetId:"remote",mac:""}
 ]);
});
test("Scanner : découverte réelle par assemblage fibre LC et MAC canonique du registre",()=>{
 const registry=createAssetRegistry();
 const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
 const create=name=>{
  const profile=registry.createProfile(name);
  ok(profile);
  ok(registry.addPortGroup(profile.profile.id,{type:"ethernet-fibre",prefix:"LC",start:1,count:1}));
  const result=registry.createAsset(profile.profile.id,{name,manufacturer:"Dell"});
  ok(result);
  return result.asset;
 };
 const source=create("PC fibre"),peer=create("Serveur fibre");
 const [sourcePort,peerPort]=[source.ports[0],peer.ports[0]];
 for(const [asset,port,address] of [[source,sourcePort,"192.168.10.10"],[peer,peerPort,"192.168.10.20"]]){
  ok(registry.setAssetInterfaceIpv4(asset.id,port.id,{mode:"static",status:"connected",address,prefix:24,gateway:null,dns:[]}));
 }
 const created=registry.createCable({connectors:["lc-plug","lc-plug"]});
 ok(created);
 ok(registry.connectCableEnd(created.cable.id,0,sourcePort.id));
 ok(registry.connectCableEnd(created.cable.id,1,peerPort.id));
 const peerMac=registry.getAssetInterfaceMac(peer.id,peerPort.id);
 assert.match(peerMac,/^(?:[0-9A-F]{2}-){5}[0-9A-F]{2}$/);
 assert.notEqual(peerMac,registry.getAssetInterfaceMac(source.id,sourcePort.id));
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"ip-scanner-fibre",scenarioVersion:"1",registry:registry.exportState()};
 const assembly=createAssembly({scenario});
 const result=scanNetwork({assembly,assetId:source.id,portId:sourcePort.id,range:"192.168.10.0/24"});
 assert.equal(result.success,true);
 assert.deepEqual(result.rows.map(row=>({assetId:row.assetId,portId:row.portId,ip:row.ip,mac:row.mac})),[
  {assetId:source.id,portId:sourcePort.id,ip:"192.168.10.10",mac:registry.getAssetInterfaceMac(source.id,sourcePort.id)},
  {assetId:peer.id,portId:peerPort.id,ip:"192.168.10.20",mac:peerMac}
 ]);
 let seq=0;
 const scan=()=>scanNetwork({assembly,assetId:source.id,portId:sourcePort.id,range:"192.168.10.0/24",commandId:()=> "scanner-fibre-arp-"+(++seq)});
 assert.equal(assembly.dispatch({commandVersion:1,id:"scanner-lc-cut",type:"cable.detach",targetId:created.cable.id,params:{end:1}}).status,"applied");
 const disconnected=scan();
 assert.equal(disconnected.success,true);
 assert.deepEqual(disconnected.rows.map(row=>row.assetId),[source.id]);
 assert.equal(assembly.dispatch({commandVersion:1,id:"scanner-lc-restore",type:"cable.attach",targetId:created.cable.id,params:{end:1,portId:peerPort.id}}).status,"applied");
 const reconnected=scan();
 assert.equal(reconnected.success,true);
 assert.deepEqual(reconnected.rows,result.rows);
 assert.equal(reconnected.rows.find(row=>row.assetId===peer.id&&row.portId===peerPort.id).mac,peerMac);
 assert.equal(assembly.query({type:"network.arpTable",sourceId:source.id,sourcePortId:sourcePort.id}).entries.find(e=>e.address==="192.168.10.20")?.mac,peerMac.toLowerCase());
});
test("Scanner : découverte Ethernet depuis un client Wi-Fi associé et MAC canonique",()=>{
 const registry=createAssetRegistry();
 const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
 const create=(name,type,count=1,caps=[])=>{
  const profile=registry.createProfile(name);
  ok(profile);
  ok(registry.addPortGroup(profile.profile.id,{type,prefix:"P",start:1,count}));
  for(const cap of caps)ok(registry.setProfileNetworkCapability(profile.profile.id,cap,true));
  const result=registry.createAsset(profile.profile.id,{name,manufacturer:"Dell"});
  ok(result);
  return result.asset;
 };
 const client=create("Client Wi-Fi","wifi"),peer=create("Serveur Ethernet","ethernet-rj45");
 const sw=create("Switch VLAN","ethernet-rj45",2,["ethernet-switching","vlan"]);
 const apResult=createWifiAccessPoint(registry,{name:"AP"});
 ok(apResult);
 const ap=apResult.asset;
 const ssid={id:"pro",name:"PRO",enabled:true,security:"wpa2-personal",password:"secret123",clientIsolation:false,vlanNumber:10,bands:["5"]};
 ok(configureWifiAp(registry,ap.id,{enabled:true,ssids:[ssid]}));
 ok(addSwitchVlan(registry,sw.id,10,"VLAN10"));
 ok(setSwitchTrunkPort(registry,sw.id,sw.ports[0].id,[10]));
 ok(setSwitchAccessPort(registry,sw.id,sw.ports[1].id,10));
 const [clientPort,peerPort]=[client.ports[0],peer.ports[0]];
 for(const [asset,port,address] of [[client,clientPort,"192.168.10.10"],[peer,peerPort,"192.168.10.20"]]){
  ok(registry.setAssetInterfaceIpv4(asset.id,port.id,{mode:"static",status:"connected",address,prefix:24,gateway:null,dns:[]}));
 }
 ok(registry.setAssetClientWifi(client.id,clientPort.id,{ssid:ssid.name,security:ssid.security,password:ssid.password}));
 for(const [a,b] of [[ap.ports.find(p=>p.type==="ethernet-rj45"),sw.ports[0]],[peerPort,sw.ports[1]]]){
  const created=registry.createCable();
  ok(created);
  ok(registry.connectCableEnd(created.cable.id,0,a.id));
  ok(registry.connectCableEnd(created.cable.id,1,b.id));
 }
 const peerMac=registry.getAssetInterfaceMac(peer.id,peerPort.id);
 assert.match(peerMac,/^(?:[0-9A-F]{2}-){5}[0-9A-F]{2}$/);
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"ip-scanner-wifi",scenarioVersion:"1",registry:registry.exportState()};
 const assembly=createAssembly({scenario});
 const association=assembly.dispatch({commandVersion:1,id:"scanner-wifi-connect",type:"network.wifi.connect",targetId:client.id,params:{portId:clientPort.id,apId:ap.id,ssidId:ssid.id}});
 assert.equal(association.status,"applied",JSON.stringify(association));
 assert.equal(assembly.query({type:"network.wifi.association",targetId:client.id,portId:clientPort.id}).success,true);
 const domain=assembly.query({type:"network.wifi.domain",targetId:client.id,portId:clientPort.id});
 assert.equal(domain.success,true,JSON.stringify(domain));
 assert.ok(domain.sourcePorts.includes(peerPort.id));
 const result=scanNetwork({assembly,assetId:client.id,portId:clientPort.id,range:"192.168.10.20"});
 assert.equal(result.success,true);
 assert.deepEqual(result.rows.map(row=>({assetId:row.assetId,portId:row.portId,ip:row.ip,mac:row.mac})),[
  {assetId:peer.id,portId:peerPort.id,ip:"192.168.10.20",mac:peerMac}
 ]);
 let seq=0;
 const scan=()=>scanNetwork({assembly,assetId:client.id,portId:clientPort.id,range:"192.168.10.20",commandId:()=> "scanner-wifi-arp-"+(++seq)});
 const observe=()=>assembly.query({type:"network.wifi.association",targetId:client.id,portId:clientPort.id});
 const disconnect=assembly.dispatch({commandVersion:1,id:"scanner-wifi-disconnect",type:"network.wifi.disconnect",targetId:client.id,params:{portId:clientPort.id}});
 assert.equal(disconnect.status,"applied",JSON.stringify(disconnect));
 assert.equal(observe().code,"not_associated");
 const disconnected=scan();
 assert.equal(disconnected.success,true);
 assert.deepEqual(disconnected.rows,[]);
 assert.equal(seq,0);
 const reconnect=assembly.dispatch({commandVersion:1,id:"scanner-wifi-reconnect",type:"network.wifi.connect",targetId:client.id,params:{portId:clientPort.id,apId:ap.id,ssidId:ssid.id}});
 assert.equal(reconnect.status,"applied",JSON.stringify(reconnect));
 assert.equal(observe().success,true);
 const reconnected=scan();
 assert.equal(reconnected.success,true);
 assert.deepEqual(reconnected.rows,result.rows);
 assert.equal(reconnected.rows.find(row=>row.assetId===peer.id&&row.portId===peerPort.id).mac,peerMac);
 assert.equal(assembly.query({type:"network.arpTable",sourceId:client.id,sourcePortId:clientPort.id}).entries.find(e=>e.address==="192.168.10.20")?.mac,peerMac.toLowerCase());
});

test("Scanner : interface choisie et réseaux isolés avec IPv4 identiques",()=>{
 const registry=createAssetRegistry();
 const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
 const create=(name,count)=>{
  const p=registry.createProfile(name);ok(p);
  ok(registry.addPortGroup(p.profile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count}));
  const a=registry.createAsset(p.profile.id,{name,manufacturer:"Dell"});ok(a);return a.asset;
 };
 const pc=create("PC multicarte",2),a=create("Serveur A",1),b=create("Serveur B",1);
 for(const [asset,port,address] of [[pc,pc.ports[0],"10.0.0.10"],[pc,pc.ports[1],"10.0.0.11"],[a,a.ports[0],"10.0.0.20"],[b,b.ports[0],"10.0.0.20"]]){
  ok(registry.setAssetInterfaceIpv4(asset.id,port.id,{mode:"static",status:"connected",address,prefix:24,gateway:null,dns:[]}));
 }
 for(const [p,q] of [[pc.ports[0],a.ports[0]],[pc.ports[1],b.ports[0]]]){
  const c=registry.createCable();ok(c);
  ok(registry.connectCableEnd(c.cable.id,0,p.id));ok(registry.connectCableEnd(c.cable.id,1,q.id));
 }
 const assembly=createAssembly({scenario:{format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"scanner-multi",scenarioVersion:"1",registry:registry.exportState()}});
 let seq=0;
 const scan=port=>scanNetwork({assembly,assetId:pc.id,portId:port.id,range:"10.0.0.20",commandId:()=>`scanner-multi-${++seq}`});
 const cache=port=>assembly.query({type:"network.arpTable",sourceId:pc.id,sourcePortId:port.id}).entries;
 assert.deepEqual(cache(pc.ports[0]),[]);assert.deepEqual(cache(pc.ports[1]),[]);
 for(const [p,peer] of [[pc.ports[0],a],[pc.ports[1],b]]){
  const r=scan(p);assert.equal(r.success,true);
  assert.deepEqual(r.rows.map(x=>[x.assetId,x.mac]),[[peer.id,registry.getAssetInterfaceMac(peer.id,peer.ports[0].id)]]);
  assert.deepEqual(cache(p),[{address:"10.0.0.20",mac:registry.getAssetInterfaceMac(peer.id,peer.ports[0].id).toLowerCase(),type:"dynamique"}]);
  if(p===pc.ports[0])assert.deepEqual(cache(pc.ports[1]),[]);
 }
});

test("Scanner : préparation pure, annulation et révision propre sur un parc réel",()=>{
 const registry=createAssetRegistry(),ok=r=>assert.equal(r.success,true,JSON.stringify(r));
 const create=(name,count)=>{
  const p=registry.createProfile(name);ok(p);
  ok(registry.addPortGroup(p.profile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count}));
  const a=registry.createAsset(p.profile.id,{name,manufacturer:"Dell"});ok(a);return a.asset;
 };
 const pc=create("PC",1),a=create("A",1),b=create("B",1);
 const profile=registry.createProfile("Switch");ok(profile);
 ok(registry.addPortGroup(profile.profile.id,{type:"ethernet-rj45",prefix:"GE",start:1,count:3}));
 ok(registry.setProfileNetworkCapability(profile.profile.id,"ethernet-switching",true));
 const s=registry.createAsset(profile.profile.id,{name:"SW"});ok(s);
 for(const [i,host] of [pc,a,b].entries()){
  ok(registry.setAssetInterfaceIpv4(host.id,host.ports[0].id,{mode:"static",status:"connected",address:"192.168.10."+(10+i),prefix:24,gateway:null,dns:[]}));
  const c=registry.createCable();ok(c);
  ok(registry.connectCableEnd(c.cable.id,0,host.ports[0].id));ok(registry.connectCableEnd(c.cable.id,1,s.asset.ports[i].id));
 }
 const assembly=createAssembly({scenario:{format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"scanner-cancel",scenarioVersion:"1",registry:registry.exportState()}});
 const portId=pc.ports[0].id,cache=()=>assembly.query({type:"network.arpTable",sourceId:pc.id,sourcePortId:portId}).entries;
 let seq=0;
 const start=()=>createIpScan({assembly,assetId:pc.id,portId,range:"192.168.10.11-12",commandId:()=> "scanner-cancel-"+(++seq)});
 const scan=start();assert.equal(scan.success,true);assert.deepEqual(cache(),[]);assert.equal(seq,0);
 const first=scan.step();assert.equal(first.row.ip,"192.168.10.11");assert.equal(first.learning.status,"applied");
 assert.equal(scan.revision,assembly.getSnapshot().revision);
 assert.deepEqual(cache().map(e=>e.address),["192.168.10.11"]);
 scan.cancel();assert.equal(scan.step().cancelled,true);assert.equal(seq,1);
 assert.deepEqual(cache().map(e=>e.address),["192.168.10.11"]);
 const complete=start();assert.equal(complete.step().learning.status,"applied");assert.equal(complete.step().learning.status,"applied");assert.equal(complete.step().done,true);
 assert.deepEqual(cache().map(e=>e.address),["192.168.10.11","192.168.10.12"]);
 const stale=start();
 assert.equal(assembly.dispatch({commandVersion:1,id:"external-purge",type:"network.arpClear",targetId:pc.id,params:{portId}}).status,"applied");
 assert.equal(stale.step().stale,true);assert.deepEqual(cache(),[]);
});
