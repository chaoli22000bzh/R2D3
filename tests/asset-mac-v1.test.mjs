import test from "node:test";
import assert from "node:assert/strict";
import {allocateInterfaceMac,normalizeInterfaceMac} from "../src/mac-address-v1.js";
import {createAssetRegistry,restoreAssetRegistry} from "../src/asset-profiles.js";

const group=(r,p,type,prefix,count=1)=>{
 assert.equal(r.addPortGroup(p.id,{type,prefix,start:1,count,digits:2}).success,true);
};
const create=(r,p,name,manufacturer)=>{
 const result=r.createAsset(p.id,{name,manufacturer});
 assert.equal(result.success,true,result.message);return result.asset;
};
function park(){
 const r=createAssetRegistry(),p=r.createProfile("Poste de recette").profile;
 group(r,p,"ethernet-rj45","LAN");group(r,p,"wifi","WIFI");
 group(r,p,"ethernet-fibre","SFP");group(r,p,"usb-a","USB");
 return {r,p};
}
test("MAC.2 : attribution unicast, déterminisme et collision insensible à la casse",()=>{
 const args={manufacturer:"Dell",assetId:"asset-1",interfaceId:"port-1"};
 const first=allocateInterfaceMac(args);
 assert.match(first,/^D0-43-1E-(?:[0-9A-F]{2}-){2}[0-9A-F]{2}$/);
 assert.equal(allocateInterfaceMac(args),first);
 const second=allocateInterfaceMac({...args,occupied:[first.toLowerCase()]});
 assert.notEqual(second,first);assert.ok(second.startsWith("D0-43-1E-"));
 assert.equal(normalizeInterfaceMac(first.toLowerCase()),first);
 const local=allocateInterfaceMac({...args,manufacturer:"Inconnu"});
 assert.equal(parseInt(local.slice(0,2),16)&3,2);
 for(const invalid of ["FF-FF-FF-FF-FF-FF","01-00-00-00-00-01","00-00-00-00-00-00","bad",null])
  assert.equal(normalizeInterfaceMac(invalid),null);
 assert.throws(()=>allocateInterfaceMac({...args,occupied:["bad"]}),/invalide/);
});
test("MAC.2 : Ethernet, fibre, Wi-Fi, fabricants connus et inconnus, sans MAC USB",()=>{
 const {r,p}=park(),a=create(r,p,"PC01","Dell"),b=create(r,p,"PC02","Dell"),c=create(r,p,"PC03","Inconnu");
 const macs=[a,b,c].flatMap(asset=>asset.ports.filter(port=>port.type!=="usb-a").map(port=>{
  const mac=r.getAssetInterfaceMac(asset.id,port.id);
  assert.equal(mac,port.macAddress);
  assert.ok(mac.startsWith(asset===c?"02-00-03-":"D0-43-1E-"));
  return mac;
 }));
 assert.equal(new Set(macs).size,9);
 assert.equal(r.getAssetInterfaceMac(a.id,a.ports[3].id),null);
 assert.equal(Object.hasOwn(a.ports[3],"macAddress"),false);
 assert.equal(r.getAssetInterfaceMac("missing","port-1"),null);
 assert.deepEqual(r.listAssetNetworkInterfaces(a.id).map(x=>x.macAddress),[a.ports[0].macAddress,a.ports[1].macAddress,a.ports[2].macAddress]);
 assert.deepEqual(restoreAssetRegistry(r.exportState()).exportState(),r.exportState());
});
test("MAC.2 : fiche modifiée sans régénération, extension avec fabricant courant",()=>{
 const {r,p}=park(),a=create(r,p,"PC01","Dell");
 assert.equal(r.updateAsset(a.id,{name:"PC02",manufacturer:"Lenovo",status:"Hors service"}).success,true);
 assert.deepEqual(r.getAsset(a.id).ports,a.ports);
 const extension=r.addExtension(a.id,{type:"ethernet-rj45",prefix:"EX",start:1,count:1});
 assert.equal(extension.success,true,extension.message);
 const mac=extension.ports[0].macAddress;
 assert.ok(mac.startsWith("10-C5-95-"));
 assert.equal(r.getAssetInterfaceMac(a.id,extension.ports[0].id),mac);
 assert.equal(r.removeExtension(a.id,extension.extensionId).success,true);
 assert.equal(r.getAssetInterfaceMac(a.id,extension.ports[0].id),null);
 assert.deepEqual(restoreAssetRegistry(r.exportState()).exportState(),r.exportState());
});
test("MAC.2 : gestion logique distincte et stable après configuration IPv4",()=>{
 const r=createAssetRegistry(),p=r.createProfile("Switch L2 de recette").profile;
 group(r,p,"ethernet-rj45","LAN",2);
 assert.equal(r.setProfileNetworkCapability(p.id,"ethernet-switching",true).success,true);
 assert.equal(r.setProfileNetworkCapability(p.id,"vlan",true).success,true);
 const a=create(r,p,"SW01","Cisco"),mac=r.getAssetInterfaceMac(a.id,"management");
 assert.ok(mac.startsWith("E8-0A-B9-"));
 assert.equal(new Set([...a.ports.map(x=>x.macAddress),mac]).size,3);
 assert.equal(r.setAssetManagementConfig(a.id,{assetId:a.id,mode:"static",address:"192.168.10.2",prefix:24,gateway:null,dns:[],lease:null}).success,true);
 assert.equal(r.getAssetInterfaceMac(a.id,"management"),mac);
 assert.equal(restoreAssetRegistry(r.exportState()).getAssetInterfaceMac(a.id,"management"),mac);
});
test("MAC.2 : box composite, fabricant fourni à la création et câblage passif inchangé",()=>{
 const r=createAssetRegistry();
 const first=r.createBoxComposite("BOX01");
 assert.equal(first.success,true,first.message);
 const b=create(r,r.getProfile(first.asset.profileId),"BOX02","TP-Link");
 assert.equal(b.manufacturer,"TP-Link");
 assert.equal(b.ports.length,10);
 assert.ok(b.ports.every(x=>x.macAddress.startsWith("34-F7-16-")));
 assert.equal(new Set([...first.asset.ports,...b.ports].map(x=>x.macAddress)).size,20);
 assert.ok(r.exportState().cables.every(c=>!Object.hasOwn(c,"macAddress")));
 assert.deepEqual(restoreAssetRegistry(r.exportState()).exportState(),r.exportState());
});
test("MAC.2 : collision réelle d’allocation évitée sans remplacer l’identité persistée",()=>{
 const {r,p}=park();create(r,p,"PC01","Dell");
 const saved=r.exportState(),candidate=allocateInterfaceMac({manufacturer:"Dell",assetId:"asset-"+saved.nextAsset,interfaceId:"port-"+saved.nextPort});
 saved.assets[0].ports[0].macAddress=candidate.toLowerCase();
 const restored=restoreAssetRegistry(saved),b=create(restored,p,"PC02","Dell");
 assert.notEqual(b.ports[0].macAddress,candidate);
 assert.equal(restored.getAssetInterfaceMac(saved.assets[0].id,saved.assets[0].ports[0].id),candidate.toLowerCase());
});
test("MAC.4 : scénario sans MAC complété, identité attribuée conservée",()=>{
 const {r,p}=park(),a=create(r,p,"PC01","HP"),saved=r.exportState();
 delete saved.assets[0].ports[0].macAddress;
 const retained=saved.assets[0].ports[1].macAddress;
 const restored=restoreAssetRegistry(saved);
 assert.equal(restored.getAssetInterfaceMac(a.id,a.ports[0].id),a.ports[0].macAddress);
 assert.equal(restored.getAssetInterfaceMac(a.id,a.ports[1].id),retained);
 assert.deepEqual(restored.exportState(),r.exportState());
});
test("MAC.2 : collisions et adresses explicites invalides diagnostiquées",()=>{
 const {r,p}=park();create(r,p,"PC01","Dell");
 const original=r.exportState(),duplicate=structuredClone(original);
 duplicate.assets[0].ports[1].macAddress=duplicate.assets[0].ports[0].macAddress.toLowerCase();
 assert.throws(()=>restoreAssetRegistry(duplicate),/Collision MAC/);
 const invalid=structuredClone(original);invalid.assets[0].ports[0].macAddress="01-00-00-00-00-01";
 assert.throws(()=>restoreAssetRegistry(invalid),/MAC invalide/);
 const nonNetwork=structuredClone(original);nonNetwork.assets[0].ports[3].macAddress="02-00-03-00-00-01";
 assert.throws(()=>restoreAssetRegistry(nonNetwork),/MAC sur port non réseau/);
 assert.deepEqual(r.exportState(),original);
});
test("MAC.2 : deux parcs indépendants, aucune allocation globale",()=>{
 const x=park(),y=park(),a=create(x.r,x.p,"PC01","HP"),b=create(y.r,y.p,"PC01","HP");
 assert.deepEqual(a.ports.map(p=>p.macAddress),b.ports.map(p=>p.macAddress));
 const before=y.r.exportState();create(x.r,x.p,"PC02","HP");
 assert.deepEqual(y.r.exportState(),before);
});
