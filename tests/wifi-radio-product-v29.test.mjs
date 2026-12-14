import test from "node:test";
import assert from "node:assert/strict";
import {wifiV29Fixture} from "../recette-wifi-v29/fixture.js";
import {autonomousDefinition,exportAutonomousPark} from "../src/general-park-v28.js";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {radioSignalAt} from "../src/radio-coverage-core-v1.js";
import {WIFI_CHANNEL_PROFILE} from "../src/wifi-channel-diagnostic-v1.js";
import {RADIO_PLANS_V29,radioSite} from "../src/wifi-radio-plans-v29.js";
import {emptyRadioState,setRadioPlan,setRadioPosition,restoreRadioState} from "../src/wifi-radio-state-v29.js";
import {observeRadioCoverage} from "../src/wifi-radio-assembly-v29.js";
const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
const applied=r=>assert.equal(r.status,"applied",JSON.stringify(r));

test("INV-07 : itinérance via l'API du produit, conservation du bail et restauration sans rejeu",()=>{
 const f=wifiV29Fixture();f.setup();
 assert.equal(f.query("radio.client.status").positioned,true);
 applied(f.connect());applied(f.request());
 const first=f.query("radio.client.status");assert.equal(first.apId,f.aps[0].id);assert.ok(first.bssid);
 const network=()=>f.bank.exportState().assembly.modules.network;
 const objectId=f.pc.id+"/interface/"+f.port.id;
 const ip=structuredClone(network().objectsById[objectId].config.ipv4);
 assert.equal(ip.address,"192.168.10.100");assert.equal(f.ping().success,true);
 ok(f.put(f.pc,96));
 const second=f.query("radio.client.status");assert.equal(second.apId,f.aps[1].id);assert.notEqual(first.bssid,second.bssid);
 assert.deepEqual(network().objectsById[objectId].config.ipv4,ip);assert.equal(f.ping().success,true);
 ok(f.put(f.pc,60));assert.equal(f.query("radio.client.status").apId,f.aps[1].id);
 // Zone hors portée, puis reprise sur une borne du même domaine. Pas de DHCP fictif.
 ok(f.put(f.pc,60,65));assert.equal(f.query("network.wifi.association").success,false);
 assert.equal(f.ping().success,false);
 assert.deepEqual(network().objectsById[objectId].config.ipv4,ip);
 const lost=f.save();f.bank.restore(lost);assert.deepEqual(f.save(),lost);
 ok(f.put(f.pc,24));assert.equal(f.query("radio.client.status").bssid,first.bssid);
 assert.deepEqual(network().objectsById[objectId].config.ipv4,ip);assert.equal(f.ping().success,true);
 const saved=f.save(),definition=autonomousDefinition(saved),reader=f.newHost(definition);
 reader.restore(saved);
 assert.deepEqual(JSON.parse(JSON.stringify(exportAutonomousPark(reader,definition))),saved);
 assert.equal(reader.assembly.query({type:"radio.client.status",targetId:f.pc.id,portId:f.port.id}).bssid,first.bssid);
 // Déconnexion volontaire : aucune reconnexion déclenchée par le déplacement.
 applied(f.command(f.pc.id,"network.wifi.disconnect",{portId:f.port.id}));
 ok(f.put(f.pc,96));assert.equal(f.query("network.wifi.association").success,false);
 assert.equal(f.bank.exportState().wifiRadio.requests.length,0);
 const invalid=structuredClone(saved);invalid.wifiRadio.radio.positions[0].assetId="inconnu";
 const before=f.save();assert.throws(()=>f.bank.restore(invalid),/Wi-Fi invalides/);assert.deepEqual(f.save(),before);
});
test("INV-07 : même SSID et numéro VLAN, mais domaines L2 disjoints",()=>{
 const f=wifiV29Fixture({disjoint:true});f.setup();applied(f.connect());applied(f.request());
 const result=f.put(f.pc,96);ok(result);
 assert.equal(result.roaming[0].code,"wifi_domain_not_proven");
 assert.equal(f.query("network.wifi.association").success,false);
 assert.equal(f.ping().success,false);
 const ip=f.bank.exportState().assembly.modules.network.objectsById[f.pc.id+"/interface/"+f.port.id].config.ipv4;
 assert.equal(ip.address,"192.168.10.100"); // bail historique, pas de fausse attribution au second LAN
 ok(f.put(f.pc,24));assert.equal(f.query("radio.client.status").apId,f.aps[0].id);
 assert.equal(f.ping().success,true);
});
test("INV-07 : borne éteinte, autre borne du même domaine disponible",()=>{
 const f=wifiV29Fixture({near:true});f.setup();applied(f.connect());applied(f.request());
 const before=f.bank.exportState().assembly.modules.network.objectsById[f.pc.id+"/interface/"+f.port.id].config.ipv4;
 applied(f.command(f.aps[0].id,"asset.power.set",{poweredOn:false}));
 assert.equal(f.query("radio.client.status").apId,f.aps[1].id);
 assert.equal(f.ping().success,true);
 assert.deepEqual(f.bank.exportState().assembly.modules.network.objectsById[f.pc.id+"/interface/"+f.port.id].config.ipv4,before);
});
test("V28 : sauvegarde historique inchangée et droits existants",()=>{
 const f=wifiV29Fixture();const before=f.save();assert.equal(Object.hasOwn(before,"wifiRadio"),false);
 assert.equal(f.query("radio.client.status").positioned,false);
 applied(f.command(f.pc.id,"network.wifi.connect",{portId:f.port.id,apId:f.aps[0].id,ssidId:"pro"}));
 applied(f.request());
 const legacy=f.save();assert.equal(Object.hasOwn(legacy,"wifiRadio"),false);
 f.bank.restore(legacy);assert.deepEqual(f.save(),legacy);
 function checkRefusals(before,actions){
  const after=f.save(),entries=after.pedagogicalTrace.entries;
  const start=before.pedagogicalTrace.entries.length;
  const added=entries.splice(start);
  assert.deepEqual(after,before);
  assert.deepEqual(added.map(e=>[e.action,e.outcome.status,e.outcome.result.code]),
   actions.map(action=>[action,"refusee","forbidden"]));
 }
 f.setAllowed(false);
 assert.equal(f.bank.radio.dispatch({type:"radio.plan.set",targetId:f.place.id,params:{buildingId:f.place.id,planId:"workshop",floors:[f.place.id]}}).code,"forbidden");
 checkRefusals(legacy,["radio.plan.set"]);
 f.setAllowed(true);f.setup();const positioned=f.save();
 f.setAllowed(false);assert.equal(f.put(f.pc,96).code,"forbidden");assert.equal(f.connect().code,"forbidden");checkRefusals(positioned,["radio.position.set","network.wifi.connect"]);
});
test("INV-08 : plans historiques, niveaux, propagation et atténuation interétage",()=>{
 const r=createAssetRegistry(),building=r.createPlace({name:"Bureaux"}).place;
 const floors=[0,1,2].map(n=>r.createPlace({name:"Niveau "+n,parentId:building.id}).place);
 let state=emptyRadioState();
 const result=setRadioPlan(state,r.exportState(),{buildingId:building.id,planId:"offices",floors:floors.map(f=>f.id)});ok(result);state=result.state;
 assert.equal(RADIO_PLANS_V29.offices.levels,3);
 assert.deepEqual(restoreRadioState(state,r.exportState()),state);
 const transmitter={x:12,y:12,z:0},receiver={x:12,y:12,z:3},profile=WIFI_CHANNEL_PROFILE;
 const flat=radioSignalAt({transmitter,receiver:{x:15,y:12,z:0},site:radioSite("offices"),profile});
 const upper=radioSignalAt({transmitter,receiver,site:radioSite("offices"),profile});
 assert.equal(upper.floors,1);assert.equal(flat.strength-upper.strength,25);
 const atelier=radioSite("workshop");
 const indoor=radioSignalAt({transmitter:{x:60,y:40,z:0},receiver:{x:60,y:35,z:0},site:atelier,profile});
 const parking=radioSignalAt({transmitter:{x:60,y:40,z:0},receiver:{x:60,y:45.1,z:0},site:atelier,profile});
 assert.equal(parking.obstacles,1);assert.ok(indoor.strength-parking.strength>=23);
});
test("INV-09/10 : Box en mode Routeur/Bridge, radio éteinte et canaux calculés",()=>{
 const r=createAssetRegistry(),place=r.createPlace({name:"Atelier"}).place;
 const box=r.createBoxComposite("BOX").asset;ok(r.moveAssetToPlace(box.id,place.id));
 let state=emptyRadioState();let result=setRadioPlan(state,r.exportState(),{buildingId:place.id,planId:"workshop",floors:[place.id]});ok(result);state=result.state;
 result=setRadioPosition(state,r.exportState(),{assetId:box.id,buildingId:place.id,x:60,y:25,z:0});ok(result);state=result.state;
 const view=()=>observeRadioCoverage({registry:r.exportState(),state,buildingId:place.id});
 assert.equal(view().assignments.length,1);assert.ok(view().coverage.coveredCount>0);
 ok(r.setAssetPower(box.id,false));assert.equal(view().assignments.length,0);assert.equal(view().coverage.coveredCount,0);
 ok(r.setAssetPower(box.id,true));ok(r.setBoxMode(box.id,"bridge"));
 assert.equal(view().assignments.length,0);assert.equal(view().coverage.coveredCount,0);
 ok(r.setBoxMode(box.id,"router"));assert.equal(view().assignments.length,1);
});
