import {createAssetRegistry,installDesktopProfile,installMonochromePrinterProfile,installNetCamProfile,installScreenProfile} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
export function makeParcScenario(){
 const r=createAssetRegistry(undefined,{explicitInternet:true});
 const must=x=>{if(!x.success)throw Error(x.message);return x;};
 const desktop=must(installDesktopProfile(r)).profile;
 must(installScreenProfile(r));
 const printer=must(installMonochromePrinterProfile(r)).profile;
 const camera=must(installNetCamProfile(r)).profile;
 must(r.addPortGroup(desktop.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
 const sw=must(r.createProfile("Switch L2")).profile;
 must(r.addPortGroup(sw.id,{type:"ethernet-rj45",prefix:"GE",start:1,count:4}));
 for(const c of ["ethernet-switching","vlan"])must(r.setProfileNetworkCapability(sw.id,c,true));
 const building=must(r.createPlace({name:"Bâtiment A"})).place;
 const office=must(r.createPlace({name:"Bureau",parentId:building.id})).place;
 must(r.createPlace({name:"Réserve",parentId:building.id}));
 const pc=must(r.createAsset(desktop.id,{name:"PC01",manufacturer:"Dell",serialNumber:"DEMO-001"})).asset;
 const phone=must(r.createAsset(desktop.id,{name:"MOBILE01"})).asset;
 must(r.setAssetField(phone.id,"type_ordinateur","Smartphone"));
 const wifi=must(r.addExtension(phone.id,{type:"wifi",prefix:"WIFI",start:1,count:1,digits:1})).ports[0];
 const mobile=must(r.addExtension(phone.id,{type:"cellular",prefix:"SIM",start:1,count:1,digits:1})).ports[0];
 must(r.setAssetCellular(phone.id,mobile.id,{sim:"5G",active:true}));
 must(r.setAssetField(pc.id,"type_ordinateur","PC fixe"));
 const network=must(r.createAsset(sw.id,{name:"SW01",manufacturer:"Cisco"})).asset;
 must(r.createAsset(printer.id,{name:"IMP01",manufacturer:"Brother"}));
 must(r.createAsset(camera.id,{name:"CAM01"}));
 must(r.moveAssetToPlace(pc.id,office.id));
 const cable=must(r.createCable()).cable;
 must(r.connectCableEnd(cable.id,0,pc.ports[0].id));must(r.connectCableEnd(cable.id,1,network.ports[0].id));
 return {format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"convergence-fonctionnelle-v26",scenarioVersion:"1.0.0",registry:r.exportState()};
}
export function makeParcAssembly(scenario=makeParcScenario(),savedState){return createAssembly({scenario,savedState});}

export function makeConvergenceScenario(identityTemplate) {
 const base = makeParcScenario();
 const registry = createAssetRegistry(base.registry);
 const required = result => {
  if (!result.success) throw Error(result.message);
  return result;
 };
 const pc = registry.listAssets().find(a => a.name === "PC01");
 const sw = registry.listAssets().find(a => a.name === "SW01");
 const extension = required(registry.addExtension(sw.id,{type:"ethernet-rj45",prefix:"PORT",start:1,count:4})).ports;
 const hosts = [
  ["asset-pc01", pc],
  ...[["asset-pc02","PC02"],["asset-files","SRV-FICHIERS"],["asset-dc01","DC01"],["asset-dc02","DC02"]]
   .map(([original,name])=>[original,required(registry.createAsset(pc.profileId,{name})).asset])
 ];
 for (const [index,[,host]] of hosts.entries()) {
  const port = host.ports[0];
  if (index >= 2) required(registry.setAssetField(host.id,"type_ordinateur","Serveur"));
  required(registry.setAssetInterfaceIpv4(host.id,port.id,{
   mode:"static",status:"connected",address:"192.168.10."+(20+index),prefix:24,gateway:null,dns:[]
  }));
  if (index > 0) {
   const cable = required(registry.createCable()).cable;
   required(registry.connectCableEnd(cable.id,0,port.id));
   required(registry.connectCableEnd(cable.id,1,extension[index-1].id));
  }
 }
 for(const [,host] of hosts.slice(0,2)){
  const disk=required(registry.addAssetComponent(host.id,"disk",{type:"SSD NVMe",capaciteGo:1000})).component;
  const volume=required(registry.applyStorageLayout(host.id,"create",{supportId:disk.id,startMB:0,name:"Windows",capacity:100,unit:"Go"})).volume;
  required(registry.setVolumeReader(host.id,volume.id,"C"));
  required(registry.writeVolumeFile(host.id,"C","rapport.pdf"));
 }
 const ids = new Map(hosts.map(([original,host])=>[original,host.id]));
 const identityScenario = JSON.parse(JSON.stringify(identityTemplate),(_key,value)=>ids.get(value)??value);
 return {
  ...base, registry:registry.exportState(),storage:{spaces:[]},
  identity:{
   scenario:identityScenario,
   machines:hosts.map(([,a],index)=>({assetId:a.id,portId:a.ports[0].id,kind:index<2?"computer":"server"})),
   servers:{"SRV-FICHIERS":ids.get("asset-files")},scanPaths:{}
  }
 };
}
