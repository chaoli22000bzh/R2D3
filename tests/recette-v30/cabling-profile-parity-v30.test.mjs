/* V30 M04 — oracles historiques LAB-07, LAB-08, LAB-09, LAB-10.
 * Les projections sont testées directement sur les modules ESM locaux ; aucun
 * chargement data:, aucune extraction de code, aucun moteur de substitution.
 * Source des corps : matrice M00 au pin Lab fbcbd9c3aa35ac634a0c6070264fac114698f7da.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,restoreAssetRegistry} from "../../src/asset-profiles.js";
import {buildCablingViewModel} from "../../assembly-park-demo/shared/cabling-visual.js";
import {arrangePorts,buildFrontpanelSnapshot} from "../../assembly-park-demo/shared/cabling-frontpanel.js";
import {connectNewCable,attachExistingCable,detachExistingCable,connectorsForPoints} from "../../assembly-park-demo/shared/cabling-actions.js";

// Le helper graphique attend la façade à deux arguments ; le registre natif
// exige les deux connecteurs. Même déduction canonique que celle de
// cable.connect dans assembly-v1, puis commande atomique réelle du registre.
// Aucune simulation de câblage, aucun masquage des échecs du registre.
function graphicalRegistry(registry){
 return {...registry,connectNewCable:(from,to)=>registry.connectNewCable(from,to,connectorsForPoints(registry,from,to))};
}
// LAB-07: tests/cabling-frontpanel.test.mjs
{
function fixture(){
 const registry=createAssetRegistry();
 const location=registry.createPlace({name:"Local"}).place;
 const panel=registry.createPanel({name:"P1",placeId:location.id,count:4,start:1,prefix:"A"}).panel;
 const swProfile=registry.createProfile("Switch").profile;
 assert.equal(registry.addPortGroup(swProfile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:24,digits:2}).success,true);
 const sw=registry.createAsset(swProfile.id,{name:"SW01"}).asset;
 return {registry:graphicalRegistry(registry),panel,sw};
}
test("projette la façade RJ45 à partir du registre sans modification",()=>{
 const {registry}=fixture(),before=JSON.stringify(registry.exportState());
 const snap=buildFrontpanelSnapshot(registry,"front",{"SW01":{columns:12,switchPairs:true}});
 assert.equal(snap.devices.find(d=>d.name==="SW01").slots.length,24);
 assert.equal(JSON.stringify(registry.exportState()),before);
});
test("distingue les deux faces du même panneau",()=>{
 const {registry}=fixture();
 const front=buildFrontpanelSnapshot(registry,"front").devices.find(d=>d.name==="P1");
 const back=buildFrontpanelSnapshot(registry,"back").devices.find(d=>d.name==="P1");
 assert.equal(front.slots.length,4);
 assert.equal(back.slots.length,4);
 assert.ok(front.slots.every(x=>x.label.endsWith("avant")));
 assert.ok(back.slots.every(x=>x.label.endsWith("arrière")));
 assert.notEqual(front.slots[0].id,back.slots[0].id);
});
test("respecte les emplacements vides sans inventer des ports",()=>{
 const {registry}=fixture();
 const panel=buildFrontpanelSnapshot(registry,"front").devices.find(d=>d.name==="P1");
 const slots=arrangePorts(panel,{slots:["A1",null,"A2",null,"A3","A4"]},"front");
 assert.equal(slots.length,6);assert.equal(slots[1],null);assert.equal(slots[3],null);
 assert.equal(slots[2].label,"A2 avant");
});
test("les connexions existantes sont présentes à l'ouverture",()=>{
 const {registry,panel,sw}=fixture();
 const r=connectNewCable(registry,panel.ports[0].front.id,sw.ports[0].id);
 assert.equal(r.success,true);
 const snap=buildFrontpanelSnapshot(registry,"front");
 assert.equal(snap.connections.length,1);
 assert.equal(snap.devices.find(d=>d.name==="P1").slots[0].cableId,r.cableId);
 assert.equal(snap.devices.find(d=>d.name==="SW01").slots[0].cableId,r.cableId);
});
test("refuse le raccordement sur un port occupé",()=>{
 const {registry,panel,sw}=fixture();
 assert.equal(connectNewCable(registry,panel.ports[0].front.id,sw.ports[0].id).success,true);
 assert.equal(connectNewCable(registry,panel.ports[0].front.id,sw.ports[1].id).code,"port_occupied");
});
test("débrancher ne supprime pas le câble, et autorise sa restauration",()=>{
 const {registry,panel,sw}=fixture();
 const r=connectNewCable(registry,panel.ports[0].front.id,sw.ports[0].id);
 assert.equal(detachExistingCable(registry,r.cableId,1).success,true);
 assert.equal(registry.listCables().length,1);
 assert.equal(buildFrontpanelSnapshot(registry).devices.find(d=>d.name==="SW01").slots[0].cableId,null);
 assert.equal(attachExistingCable(registry,r.cableId,1,sw.ports[0].id).success,true);
});
test("un chemin avant/arrière traverse le panneau uniquement si les câbles existent",()=>{
 const {registry,panel,sw}=fixture();
 const another=registry.createPanel({name:"P2",placeId:registry.listPlaces()[0].id,count:1,start:1}).panel;
 const link=connectNewCable(registry,panel.ports[0].back.id,another.ports[0].back.id);
 assert.equal(link.success,true);
 let path=registry.explorePhysicalPath(another.ports[0].front.id,sw.ports[0].id);
 assert.equal(path.connected,false);
 assert.equal(connectNewCable(registry,panel.ports[0].front.id,sw.ports[0].id).success,true);
 path=registry.explorePhysicalPath(another.ports[0].front.id,sw.ports[0].id);
 assert.equal(path.connected,true);
});
}

// LAB-08: tests/cabling-interactive.test.mjs
{
function fixture(){
 const engine=createAssetRegistry();
 const place=engine.createPlace({name:"Rennes"}).place;
 const remote=engine.createPlace({name:"Redon"}).place;
 const panel=engine.createPanel({name:"P1",placeId:place.id,count:3,start:1}).panel;
 const remotePanel=engine.createPanel({name:"P2",placeId:remote.id,count:3,start:1}).panel;
 const points=engine.listCablePoints();
 const a=points.find(x=>x.infrastructureId===panel.id&&x.side==="front");
 const b=points.find(x=>x.infrastructureId===remotePanel.id&&x.side==="front");
 const back=points.find(x=>x.infrastructureId===panel.id&&x.side==="back");
 return {engine:graphicalRegistry(engine),place,remote,a,b,back};
}

test("crée un câble raccordé aux deux ports depuis l'interface graphique",()=>{
 const {engine,a,b}=fixture();
 assert.deepEqual(connectorsForPoints(engine,a.portId,b.portId),["rj45-male","rj45-male"]);
 const result=connectNewCable(engine,a.portId,b.portId);
 assert.equal(result.success,true);
 assert.deepEqual(engine.getCable(result.cableId).ends,[{portId:a.portId},{portId:b.portId}]);
});

test("refuse le même port sans créer de câble",()=>{
 const {engine,a}=fixture();
 assert.equal(connectNewCable(engine,a.portId,a.portId).code,"same_port");
 assert.equal(engine.listCables().length,0);
});

test("refuse un port occupé sans modifier le registre",()=>{
 const {engine,a,b,back}=fixture();
 assert.equal(connectNewCable(engine,a.portId,b.portId).success,true);
 const before=JSON.stringify(engine.exportState());
 assert.equal(connectNewCable(engine,a.portId,back.portId).code,"port_occupied");
 assert.equal(JSON.stringify(engine.exportState()),before);
});

test("débranche puis rebranche une extrémité libre",()=>{
 const {engine,a,b,place}=fixture();
 const created=connectNewCable(engine,a.portId,b.portId);
 assert.equal(detachExistingCable(engine,created.cableId,1).success,true);
 let model=buildCablingViewModel(engine,place.id);
 assert.equal(model.connections[0].complete,false);
 assert.equal(model.connections[0].ends[1].free,true);
 assert.equal(attachExistingCable(engine,created.cableId,1,b.portId).success,true);
 model=buildCablingViewModel(engine,place.id);
 assert.equal(model.connections[0].complete,true);
});

test("refuse de raccorder une extrémité déjà branchée",()=>{
 const {engine,a,b,back}=fixture();
 const created=connectNewCable(engine,a.portId,b.portId);
 const before=JSON.stringify(engine.exportState());
 assert.equal(attachExistingCable(engine,created.cableId,1,back.portId).code,"end_connected");
 assert.equal(JSON.stringify(engine.exportState()),before);
});

test("le graphique montre les extrémités hors du lieu filtré",()=>{
 const {engine,a,b,place}=fixture();
 assert.equal(connectNewCable(engine,a.portId,b.portId).success,true);
 const model=buildCablingViewModel(engine,place.id);
 assert.equal(model.connections.length,1);
 assert.equal(model.connections[0].ends[1].outside,true);
});

test("mise en évidence du chemin utilise les segments réels de R2D3",()=>{
 const {engine,a,b}=fixture();
 const created=connectNewCable(engine,a.portId,b.portId);
 assert.equal(created.success,true);
 const rev=engine.exportState().revision;
 const path=engine.explorePhysicalPath(a.portId,b.portId);
 assert.equal(path.success,true);
 assert.equal(path.connected,true);
 assert.deepEqual(path.segments.filter(s=>s.kind==="cable").map(s=>s.id),[created.cableId]);
 assert.equal(engine.exportState().revision,rev);
});

test("un trajet sans câble reste interrompu sans ajout automatique",()=>{
 const {engine,a,b}=fixture();
 const before=JSON.stringify(engine.exportState());
 const path=engine.explorePhysicalPath(a.portId,b.portId);
 assert.equal(path.success,true);
 assert.equal(path.connected,false);
 assert.equal(JSON.stringify(engine.exportState()),before);
});


test("câble entièrement libre visible même lorsque le filtre par lieu est actif",()=>{
 const {engine,place}=fixture();
 const created=engine.createCable({connectors:["db9-female","db9-female"]});
 assert.equal(created.success,true);
 const before=JSON.stringify(engine.exportState());
 const model=buildCablingViewModel(engine,place.id);
 const cable=model.connections.find(c=>c.id===created.cable.id);
 assert.ok(cable,"le câble libre doit rester sélectionnable");
 assert.equal(cable.complete,false);
 assert.equal(cable.ends.every(end=>end.free),true);
 assert.equal(JSON.stringify(engine.exportState()),before);
});
}

// LAB-09: tests/cabling-visual.test.mjs
{
function fixture() {
  const engine=createAssetRegistry();
  const place=engine.createPlace({name:"Salle A"}).place;
  const other=engine.createPlace({name:"Salle B"}).place;
  const panel=engine.createPanel({name:"P1",placeId:place.id,count:2,start:1}).panel;
  const profile=engine.createProfile("Switch").profile;
  assert.equal(engine.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"Eth",start:1,count:2,digits:1}).success,true);
  const asset=engine.createAsset(profile.id,{name:"SW01"}).asset;
  assert.equal(engine.moveAssetToPlace(asset.id,place.id).success,true);
  const cable=engine.createCable().cable;
  const points=engine.listCablePoints();
  const switchPort=points.find(p=>p.assetId===asset.id);
  const panelFront=points.find(p=>p.infrastructureId===panel.id&&p.side==="front");
  assert.equal(engine.connectCableEnd(cable.id,0,switchPort.portId).success,true);
  assert.equal(engine.connectCableEnd(cable.id,1,panelFront.portId).success,true);
  return {engine,place,other,cable,panel,asset};
}

test("restitue les panneaux, équipements et ports occupés du lieu",()=>{
  const {engine,place,panel,asset}=fixture();
  const model=buildCablingViewModel(engine,place.id,{includeInternet:false,includeDescendants:true,siteInternetOnly:true});
  const withInternet=buildCablingViewModel(engine,place.id,{includeInternet:true,includeDescendants:true,siteInternetOnly:true});
  assert.deepEqual(new Set(withInternet.devices.map(d=>d.id)),new Set([panel.id,asset.id,engine.getInternet().id]));
  assert.deepEqual(new Set(model.devices.map(d=>d.id)),new Set([panel.id,asset.id]));
  assert.equal(model.devices.flatMap(d=>d.ports).filter(p=>p.cableId).length,2);
  assert.equal(model.connections.length,1);
  assert.equal(model.connections[0].complete,true);
});

test("ne modifie pas la révision du moteur métier",()=>{
  const {engine,place}=fixture(),before=JSON.stringify(engine.exportState());
  buildCablingViewModel(engine,place.id);
  assert.equal(JSON.stringify(engine.exportState()),before);
});

test("après débranchement, distingue câble à bout libre et port libéré",()=>{
  const {engine,cable,place}=fixture();
  assert.equal(engine.disconnectCableEnd(cable.id,1).success,true);
  const model=buildCablingViewModel(engine,place.id);
  assert.equal(model.connections[0].complete,false);
  assert.equal(model.connections[0].ends[1].free,true);
  assert.equal(model.devices.flatMap(d=>d.ports).filter(p=>p.cableId).length,1);
});

test("filtre par lieu sans inventer de connexions",()=>{
  const {engine,other}=fixture();
  const model=buildCablingViewModel(engine,other.id,{includeInternet:false,includeDescendants:true,siteInternetOnly:true});
  const withInternet=buildCablingViewModel(engine,other.id,{includeInternet:true,includeDescendants:true,siteInternetOnly:true});
  assert.deepEqual(withInternet.devices.map(d=>d.id),[engine.getInternet().id]);
  assert.equal(withInternet.connections.length,0);
  assert.equal(model.devices.length,0);
  assert.equal(model.connections.length,0);
});

test("affiche les câbles vers un autre lieu avec extrémité extérieure",()=>{
  const {engine,place,other,cable,asset}=fixture();
  assert.equal(engine.disconnectCableEnd(cable.id,0).success,true);
  assert.equal(engine.moveAssetToPlace(asset.id,other.id).success,true);
  const switchPort=engine.listCablePoints().find(p=>p.assetId===asset.id);
  assert.equal(engine.connectCableEnd(cable.id,0,switchPort.portId).success,true);
  const model=buildCablingViewModel(engine,place.id);
  assert.equal(model.connections.length,1);
  assert.equal(model.connections[0].complete,true);
  assert.equal(model.connections[0].ends[0].outside,true);
});
}

// LAB-10: tests/profile-capabilities.test.mjs
{
test("Profil switch : capacités réseau et configuration de l'actif",()=>{
 const e=createAssetRegistry(),p=e.createProfile("Switch pédagogique").profile;
 assert.equal(e.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:4}).success,true);
 assert.equal(e.setProfileNetworkCapability(p.id,"ethernet-switching",true).success,true);
 assert.equal(e.setProfileNetworkCapability(p.id,"vlan",true).success,true);
 assert.equal(e.setProfilePoe(p.id,true).success,true);
 const a=e.createAsset(p.id,{name:"SW01"}).asset;
 assert.deepEqual(a.networkCapabilities,["ethernet-switching","vlan"]);
 assert.equal(a.ports.length,4);
 assert.equal(a.poe,true);
 assert.equal(a.vlanConfig.assetId,a.id);
 assert.deepEqual(restoreAssetRegistry(e.exportState()).getAsset(a.id).vlanConfig,a.vlanConfig);
});

test("Profil routeur : DHCP et interfaces séparées",()=>{
 const e=createAssetRegistry(),p=e.createProfile("Routeur pédagogique").profile;
 assert.equal(e.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"GE",start:1,count:3}).success,true);
 assert.equal(e.setProfileNetworkCapability(p.id,"ipv4-router",true).success,true);
 assert.equal(e.setProfileNetworkCapability(p.id,"dhcp-server",true).success,true);
 const a=e.createAsset(p.id,{name:"RTR01"}).asset;
 assert.equal(Object.keys(a.routerConfig.interfaces).length,3);
 assert.equal(a.dhcpServerConfig.enabled,false);
 assert.equal(a.networkCapabilities.includes("ipv4-router"),true);
 assert.equal(e.setProfileNetworkCapability(p.id,"ethernet-switching",true).success,false);
});

test("Profil Wi-Fi : ports requis et configuration radio initiale",()=>{
 const e=createAssetRegistry(),p=e.createProfile("Borne pédagogique").profile;
 assert.equal(e.setProfileNetworkCapability(p.id,"wifi-ap",true).success,false);
 assert.equal(e.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"ETH",start:1,count:1}).success,true);
 assert.equal(e.addPortGroup(p.id,{type:"wifi",prefix:"RADIO",start:1,count:1}).success,true);
 assert.equal(e.setProfileNetworkCapability(p.id,"wifi-ap",true).success,true);
 const a=e.createAsset(p.id,{name:"AP01"}).asset;
 assert.equal(a.wifiConfig.enabled,true);
 assert.equal(a.wifiConfig.radios["6"].enabled,false);
 assert.equal(a.wifiConfig.ssids[0].name,"WIFI-01");
 assert.deepEqual(restoreAssetRegistry(e.exportState()).getAsset(a.id).wifiConfig,a.wifiConfig);
});

test("Modification du profil : aucun changement rétroactif des capacités de l'actif",()=>{
 const e=createAssetRegistry(),p=e.createProfile("Profil évolutif").profile;
 e.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:2});
 const a=e.createAsset(p.id,{name:"A"}).asset;
 assert.equal(e.setProfileNetworkCapability(p.id,"ethernet-switching",true).success,true);
 assert.deepEqual(e.getAsset(a.id).networkCapabilities,[]);
 assert.equal(e.createAsset(p.id,{name:"B"}).asset.networkCapabilities.includes("ethernet-switching"),true);
});
}
