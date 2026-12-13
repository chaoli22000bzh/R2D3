import assert from "node:assert/strict";
import test from "node:test";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {createRouter,configureRouterPort} from "../src/router-interfaces-v1.js";
import {addSwitchVlan,setSwitchAccessPort,setSwitchTrunkPort} from "../src/vlan-v1.js";
import {createWifiAccessPoint,configureWifiAp} from "../src/wifi-ap-v1.js";
import {connectAssemblyWifi} from "../src/assembly-network-wifi-v1.js";
import {configureRemoteVpn} from "../src/router-vpn-remote-v1.js";
import {addBoxPatRule} from "../src/box-pat-v1.js";
import {projectActivePark,projectSemanticZoom} from "../src/archir-core-v1.js";
import {layoutPhysicalPark} from "../src/archir-layout-v1.js";
import {projectGeography} from "../src/archir-geography-v1.js";
import {projectVlans} from "../src/archir-ethernet-v1.js";
import {projectIpv4,projectVpn} from "../src/archir-ipv4-v1.js";
import {internationalScenario,referenceScenario} from "../assembly-park-demo/archir-international-fixture.js";

const copper="ethernet-rj45";
const ok=r=>{assert.equal(r.success,true,JSON.stringify(r));return r;};
const makeRegistry=()=>createAssetRegistry(undefined,{explicitInternet:true});
const assembly=r=>createAssembly({scenario:{format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"archir-check",scenarioVersion:"1",registry:r.exportState()}});
const profile=(r,name,count,capabilities=[])=>{
 const p=ok(r.createProfile(name)).profile;
 ok(r.addPortGroup(p.id,{type:copper,prefix:"LAN",start:1,count}));
 for(const capability of capabilities)ok(r.setProfileNetworkCapability(p.id,capability,true));
 return p;
};
const create=(r,p,name)=>ok(r.createAsset(p.id,{name})).asset;
const port=(a,i=0)=>a.ports[i].id;
const wire=(r,a,b)=>ok(r.connectNewCable(a,b,["rj45-male","rj45-male"])).cable;
const internet=r=>ok(r.addInternetPort(copper)).port.id;
const routerIp=(r,a,i,role,address,prefix,gateway="")=>ok(configureRouterPort(r,a.id,port(a,i),{role,mode:"static",address,prefix,gateway}));
const hostIp=(r,a,i,address,prefix,gateway)=>ok(r.setAssetInterfaceIpv4(a.id,port(a,i),{mode:"static",status:"connected",address,prefix,gateway,dns:[]}));

test("Physique : seuil par équipement distinct, ports libres et ancrages séparés",()=>{
 const registry=makeRegistry(),p=profile(registry,"Équipement",2);
 const hosts=Array.from({length:5},(_,i)=>create(registry,p,"Équipement "+i));
 const dangling=ok(registry.createCable({connectors:["rj45-male","rj45-male"]})).cable;
 ok(registry.connectCableEnd(dangling.id,0,internet(registry)));
 for(let count=0;count<=4;count++){
  if(count)wire(registry,port(hosts[count-1]),internet(registry));
  if(count===1)wire(registry,port(hosts[0],1),internet(registry));
  const world=assembly(registry),model=projectActivePark(world),logical=projectIpv4(world);
  assert.equal(model.nodes.some(n=>n.kind==="internet"),count>0);
  assert.equal(logical.nodes.some(n=>n.kind==="internet"),count>0);
  assert.equal(logical.internetAssetCount,count);
  assert.equal(Boolean(layoutPhysicalPark({...logical,groups:logical.nodes.length?[logical.nodes.map(n=>n.id)]:[]}).internetBar),count>=2);
  for(const level of ["overview","detail"]){
   const view=projectSemanticZoom(model,level),layout=layoutPhysicalPark(view);
   assert.equal(Boolean(layout.internetBar),count>=2);
   assert.equal(layout.links.length,view.edges.length);
   if(!layout.internetBar)continue;
   const cloud=layout.cards.get(layout.internetBar);
   assert.equal(cloud.width,layout.width-2*cloud.x);
   const anchors=[];
   for(const link of layout.links){
    const cloudIndex=link.edge.ends.findIndex(end=>end.node===layout.internetBar);
    const [a,b]=cloudIndex===0?link.points:[...link.points].reverse();
    assert.equal(link.points.length,2);
    assert.equal(a[0],b[0]);assert.equal(a[1],cloud.y+cloud.height);
    anchors.push(a[0]);
   }
   assert.equal(new Set(anchors).size,anchors.length);
  }
 }
});

test("Géographie : parc vierge, lieux vides, affectations directes et sans localisation",()=>{
 const r=makeRegistry();
 assert.deepEqual(projectGeography(assembly(r)),{zones:[],unplaced:[]});
 const country=ok(r.createPlace({name:"Pays"})).place;
 const site=ok(r.createPlace({name:"Site",parentId:country.id})).place;
 const empty=ok(r.createPlace({name:"Réserve",parentId:site.id})).place;
 const p=profile(r,"Terminal",1);
 const devices=["Direction","Atelier","Flottant"].map(name=>create(r,p,name));
 ok(r.moveAssetToPlace(devices[0].id,country.id));
 ok(r.moveAssetToPlace(devices[1].id,site.id));
 const {zones:[root],unplaced}=projectGeography(assembly(r));
 assert.equal(root.count,2);assert.equal(root.assets[0].id,devices[0].id);
 assert.equal(root.children[0].assets[0].id,devices[1].id);
 assert.equal(root.children[0].children[0].id,empty.id);
 assert.equal(root.children[0].children[0].count,0);
 assert.equal(unplaced[0].id,devices[2].id);
});

test("Ethernet : Access avec numéros locaux différents, Trunk partagé, Trunk incompatible et STP",()=>{
 const r=makeRegistry(),p=profile(r,"Switch",5,["ethernet-switching","vlan"]);
 const [a,b,c]=["A","B","C"].map(n=>create(r,p,n));
 for(const [sw,numbers] of [[a,[10,20,30]],[b,[11,20,40]],[c,[10,50]]]){
  for(const n of numbers)ok(addSwitchVlan(r,sw.id,n,"Groupe "+n));
 }
 ok(setSwitchAccessPort(r,a.id,port(a,0),10));ok(setSwitchAccessPort(r,b.id,port(b,0),11));
 wire(r,port(a,0),port(b,0));
 for(const i of [1,2]){
  ok(setSwitchTrunkPort(r,a.id,port(a,i),[20,30]));ok(setSwitchTrunkPort(r,b.id,port(b,i),[20,40]));
  wire(r,port(a,i),port(b,i));
 }
 ok(setSwitchTrunkPort(r,b.id,port(b,3),[40]));ok(setSwitchTrunkPort(r,c.id,port(c,3),[50]));
 wire(r,port(b,3),port(c,3));
 const model=projectVlans(assembly(r));
 const access=model.domains.find(d=>d.members.some(m=>m.number===11));
 assert.deepEqual(access.members.map(m=>m.number).sort(),[10,11]);
 const observed=model.links.flatMap(link=>link.observed);
 assert.equal(observed.filter(x=>x.blocked).length,1);
 assert.deepEqual(model.links.find(link=>link.ends.some(e=>e.assetId===c.id)).observed,[]);
 assert.equal(model.domains.filter(d=>d.members.some(m=>m.number===10)).length,2);
});

test("Ethernet : switch neutre, SSID et multi-interface restent rattachés par interface",()=>{
 const r=makeRegistry(),p=profile(r,"Switch VLAN",6,["ethernet-switching","vlan"]);
 const sw=create(r,p,"Principal");
 const neutral=create(r,profile(r,"Switch simple",3,["ethernet-switching"]),"Neutre");
 const hostProfile=profile(r,"Terminal",2);
 ok(r.addPortGroup(hostProfile.id,{type:"wifi",prefix:"WIFI",start:1,count:1}));
 const multi=create(r,hostProfile,"Multi-interface");
 const radio=create(r,hostProfile,"Radio");
 const ap=ok(createWifiAccessPoint(r,{name:"Borne"})).asset;
 for(const n of [10,20])ok(addSwitchVlan(r,sw.id,n,"VLAN "+n));
 ok(setSwitchAccessPort(r,sw.id,port(sw,0),10));wire(r,port(sw,0),port(neutral));
 wire(r,port(neutral,1),port(multi));
 ok(setSwitchAccessPort(r,sw.id,port(sw,1),20));wire(r,port(sw,1),port(multi,1));
 ok(setSwitchTrunkPort(r,sw.id,port(sw,2),[20]));
 wire(r,port(sw,2),ap.ports.find(p=>p.type===copper).id);
 ok(configureWifiAp(r,ap.id,{enabled:true,ssids:[{id:"recette",name:"Bureaux",enabled:true,security:"open",password:"",clientIsolation:false,vlanNumber:20,bands:["5"]}]}));
 const radioPort=radio.ports.find(p=>p.type==="wifi").id;
 ok(r.setAssetClientWifi(radio.id,radioPort,{ssid:"Bureaux",security:"open",password:""}));
 ok(connectAssemblyWifi(r,radio.id,radioPort,ap.id,"recette"));
 const a=assembly(r),model=projectVlans(a);
 const views=[10,20].map(n=>model.domains.find(d=>d.members.some(m=>m.number===n)));
 for(const view of views)assert.ok(view.members.some(m=>m.assetId===multi.id));
 assert.ok(views[0].members.some(m=>m.assetId===neutral.id&&m.number===undefined));
 assert.equal(views[1].wifi[0].number,20);
 assert.equal(views[1].wifi[0].assetId,radio.id);
 // Une liaison autonome non segmentée ne reçoit aucun VLAN fictif.
 const isolated=create(r,profile(r,"Neutre bis",3,["ethernet-switching"]),"Autonome");
 const isolatedHost=create(r,hostProfile,"Terminal autonome");
 wire(r,port(isolated),port(isolatedHost));
 const untagged=projectVlans(assembly(r)).domains.find(d=>d.members.some(m=>m.assetId===isolated.id));
 assert.ok(untagged.members.every(m=>m.number===undefined));
});

test("IPv4 : préfixes égaux séparés, transit /30, jonctions L3, réseaux WAN et tunnels observés",()=>{
 const world=createAssembly({scenario:internationalScenario()});
 const snapshot=world.exportState();
 const {nodes,edges}=projectIpv4(world);
 assert.equal(edges.filter(e=>e.kind==="vpn"&&e.label.endsWith("opérationnel")).length,3);
 const geo=projectGeography(world);assert.equal(geo.vpn.length,3);assert.ok(geo.vpn.every(e=>e.active&&e.ends.length===2&&e.ends.every(p=>p.name&&p.place)));
 assert.equal(nodes.find(n=>n.name==="10.90.0.0/30").role,"Transit");
 assert.deepEqual(nodes.find(n=>n.name==="10.90.1.0/28").vlans,[91]);
 assert.equal(edges.filter(e=>e.kind==="internet").length,6);
 assert.ok(nodes.some(n=>n.name==="SW Lyon"));assert.ok(!nodes.some(n=>/Poste|SW Namur/.test(n.name)));
 assert.ok(!JSON.stringify(nodes).includes("10.90.0.1"));
 assert.equal(projectVlans(world).domains.filter(d=>d.members.some(m=>m.number===10)).length,4);
 assert.deepEqual(world.exportState(),snapshot);
 const router=world.query({type:"asset.list"}).assets.find(a=>a.routerConfig?.siteVpn);
 const wan=router.routerConfig.siteVpn.wanPortId;
 const cable=world.query({type:"cable.list"}).cables.find(c=>c.ends.some(e=>e?.portId===wan));
 const end=cable.ends.findIndex(e=>e?.portId===wan);
 assert.equal(world.dispatch({commandVersion:1,id:"cut-site-wan",type:"cable.detach",targetId:cable.id,params:{end}}).status,"applied");
 const related=projectIpv4(world).edges.find(e=>e.kind==="vpn"&&e.ends.some(p=>p.node===router.id));
 assert.match(related.label,/interrompu/);assert.equal(related.active,false);assert.equal(projectGeography(world).vpn.find(e=>e.id===related.id).active,false);
 assert.equal(projectVpn(world).edges.find(e=>e.id===related.id).active,false);
 assert.equal(world.dispatch({commandVersion:1,id:"restore-site-wan",type:"cable.attach",targetId:cable.id,params:{end,portId:wan}}).status,"applied");
 assert.equal(projectVpn(world).edges.find(e=>e.id===related.id).active,true);
 const r=makeRegistry();
 for(const name of ["Gauche","Droite"]){
  const router=ok(createRouter(r,{name})).asset;
  routerIp(r,router,0,"lan","192.168.10.1",24);
 }
 const disconnected=projectIpv4(assembly(r));
 assert.equal(disconnected.nodes.filter(n=>n.name==="192.168.10.0/24").length,2);
 assert.ok(disconnected.nodes.filter(n=>n.kind==="network").every(n=>!n.observed));
});

test("IPv4 : VPN nomade derrière PAT, véritable terminaison et interruption",()=>{
 const r=makeRegistry(),box=ok(r.createBoxComposite("Passerelle PAT")).asset;
 const vpn=ok(createRouter(r,{name:"Terminaison VPN"})).asset;
 const remote=create(r,profile(r,"Ordinateur distant",1),"Client distant");
 const wan=box.boxConfig.ports.wanPortId;
 ok(r.setBoxWanConfig(box.id,{mode:"static",address:"94.81.10.5",prefix:29,gateway:"94.81.10.1",dns:[]}));
 wire(r,wan,internet(r));
 const cable=wire(r,box.boxConfig.ports.lanPortIds[0],port(vpn));
 routerIp(r,vpn,0,"wan","192.168.1.80",24,"192.168.1.1");
 routerIp(r,vpn,1,"lan","192.168.50.1",24);
 wire(r,port(remote),internet(r));
 hostIp(r,remote,0,"94.81.11.5",29,"94.81.11.1");
 ok(configureRemoteVpn(r,vpn.id,{wanPortId:port(vpn),lanPortId:port(vpn,1),vpnNetwork:"10.66.0.0",vpnPrefix:24,
  transport:{protocol:"udp",port:37114},accounts:[{username:"recette",password:"fiction",enabled:true}],enabled:true}));
 ok(addBoxPatRule(r,box.id,{protocol:"udp",externalPort:37115,internalAddress:"192.168.1.80",internalPort:37114}));
 const a=assembly(r);
 const cmd=(type,id,targetId,params)=>assert.equal(a.dispatch({commandVersion:1,type,id,targetId,params}).status,"applied");
 cmd("network.vpn.remote.connect","connect",remote.id,{routerId:vpn.id,clientPortId:port(remote),serverAddress:"94.81.10.5",
  protocol:"udp",port:37115,username:"recette",password:"fiction"});
 const relation=()=>projectIpv4(a).edges.find(e=>e.kind==="vpn");
 assert.deepEqual(relation().ends.map(e=>e.node),[remote.id,vpn.id]);
 assert.match(relation().label,/opérationnel/);
 cmd("cable.detach","débrancher",cable.id,{end:1});
 assert.match(relation().label,/interrompu/);
});

test("Parc V26 : Trunk réel, tunnels parallèles et nomades distincts derrière PAT",()=>{
 const {scenario,sessions}=referenceScenario(),world=createAssembly({scenario});
 for(const [i,session] of sessions.entries())assert.equal(world.dispatch({
  commandVersion:1,id:"nomade-"+i,type:"network.vpn.remote.connect",...session,
 }).status,"applied");
 const vlan=projectVlans(world);
 assert.ok(vlan.domains.some(d=>d.links.some(l=>l.modes.every(m=>m.mode==="trunk")&&l.entry.numbers.includes(10))));
 const vpn=projectIpv4(world).edges.filter(e=>e.kind==="vpn");
 const sites=vpn.filter(e=>e.observations[0].kind==="site à site");
 const nomades=vpn.filter(e=>e.observations[0].kind==="nomade");
 assert.equal(sites.length,5);
 assert.equal(sites.filter(e=>e.active).length,4);
 const standby=sites.find(e=>!e.active);
 assert.ok(sites.some(e=>e.active&&e.ends.every((end,i)=>end.node===standby.ends[i].node)));
 assert.equal(new Set(nomades.map(e=>e.observations[0].vpnAddress)).size,2);
 assert.ok(nomades.every(e=>e.active&&e.ends[1].node===sessions[0].params.routerId));
 assert.doesNotMatch(JSON.stringify(vpn),/sharedKey|password|recette-fictive/);
 const geo=projectGeography(world);assert.equal(geo.vpn.length,7);assert.equal(new Set(geo.vpn.map(e=>e.id)).size,7);assert.equal(geo.vpn.filter(e=>e.active).length,6);assert.doesNotMatch(JSON.stringify(geo.vpn),/sharedKey|password|recette-fictive/);
});

test("G09 : vue VPN dédiée, sept relations natives sans réseau ni équipement fictif",()=>{
 const {scenario,sessions}=referenceScenario(),world=createAssembly({scenario});
 for(const [i,session] of sessions.entries())assert.equal(world.dispatch({commandVersion:1,id:"g09-"+i,type:"network.vpn.remote.connect",...session}).status,"applied");
 const before=world.exportState(),vpn=projectVpn(world);
 assert.equal(vpn.edges.length,7);
 assert.equal(vpn.edges.filter(e=>e.active).length,6);
 assert.equal(vpn.edges.filter(e=>e.observations[0].kind==="nomade").length,2);
 assert.equal(new Set(vpn.edges.map(e=>e.id)).size,7);
 assert.ok(vpn.nodes.every(n=>n.kind==="asset"&&vpn.edges.some(e=>e.ends.some(p=>p.node===n.id))));
 assert.ok(vpn.edges.every(e=>e.kind==="vpn"&&e.ends.every(p=>vpn.nodes.some(n=>n.id===p.node))));
 assert.doesNotMatch(JSON.stringify(vpn),/sharedKey|password|recette-fictive/);
 assert.deepEqual(world.exportState(),before);
 const empty=projectVpn(assembly(makeRegistry()));
 assert.deepEqual(empty,{nodes:[],edges:[],unresolved:[],internetAssetCount:0});
});
