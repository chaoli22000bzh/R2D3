import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,restoreAssetRegistry} from "../src/asset-profiles.js";
import {classifyIPv4} from "../vendor/ipcalc/address-classification.js";
import {isAutomaticInternetAddress,internetAddressPlan} from "../src/internet-addressing-v1.js";
const good=r=>assert.equal(r.success,true,JSON.stringify(r));
const bad=(r,code)=>{assert.equal(r.success,false);assert.equal(r.code,code);};
const fixture=()=>{const registry=createAssetRegistry(),created=registry.createBoxComposite("BOX-01");good(created);return {registry,id:created.asset.id};};
const staticWan={mode:"static",address:"203.0.113.10",prefix:24,gateway:"203.0.113.1",dns:["1.1.1.1","8.8.8.8"]};
test("Box WAN 01 : DHCP initial, IPv4 publique simulée attribuée par le Core",()=>{
 const {registry,id}=fixture();
 assert.deepEqual(registry.getAsset(id).boxConfig.wan,{mode:"dhcp",address:"",prefix:null,gateway:"",dns:[]});
 const wan=registry.getBoxWanEffective(id),plan=internetAddressPlan(registry.getAsset(id).boxConfig.wanDomain);
 assert.ok(isAutomaticInternetAddress(wan.address));assert.equal(classifyIPv4(wan.address).type,"global");
 assert.deepEqual(wan,{address:plan.automatic.start,prefix:plan.prefix,gateway:plan.gateway,dns:["80.10.246.2","80.10.246.129"],source:"internet-simule"});
});
test("Box WAN 02 : adresse statique WAN validée et exportée",()=>{
 const {registry,id}=fixture();
 good(registry.setBoxWanConfig(id,staticWan));
 assert.deepEqual(restoreAssetRegistry(registry.exportState()).getAsset(id).boxConfig.wan,staticWan);
});
test("Box WAN 03 : erreur de passerelle conservée pour l'observation réseau",()=>{
 const {registry,id}=fixture();
 const incorrect={...staticWan,gateway:"198.51.100.1"};
 good(registry.setBoxWanConfig(id,incorrect));
 assert.deepEqual(registry.getAsset(id).boxConfig.wan,incorrect);
 bad(registry.setBoxWanConfig(id,{...staticWan,gateway:"malformée"}),"invalid_box_wan");
 assert.deepEqual(registry.getAsset(id).boxConfig.wan,incorrect);
});
test("Box WAN 04 : passage DHCP supprime l'adressage statique",()=>{
 const {registry,id}=fixture();
 good(registry.setBoxWanConfig(id,staticWan));
 good(registry.setBoxWanConfig(id,{mode:"dhcp",address:"",prefix:null,gateway:"",dns:[]}));
 assert.equal(registry.getAsset(id).boxConfig.wan.address,"");
 bad(registry.setBoxWanConfig(id,{mode:"dhcp",address:"203.0.113.10",prefix:24,gateway:"",dns:[]}),"invalid_box_wan");
});
test("Box WAN 05 : deux box ne partagent ni leurs WAN ni leurs LAN",()=>{
 const f=fixture();const first=f.registry.getBoxWanEffective(f.id);const other=f.registry.createBoxComposite("BOX-02");good(other);
 good(f.registry.setBoxWanConfig(f.id,staticWan));
 assert.equal(f.registry.getAsset(other.asset.id).boxConfig.wan.mode,"dhcp");
 const second=f.registry.getBoxWanEffective(other.asset.id);
 assert.notEqual(second.address,first.address);
 assert.notEqual(second.prefix,first.prefix);
 assert.ok(isAutomaticInternetAddress(second.address));
 assert.equal(f.registry.listAssets().length,2);
});

test("Box WAN 06 : attribution DHCP stable après export et restauration",()=>{
 const {registry,id}=fixture();
 const saved=registry.exportState();
 const restored=restoreAssetRegistry(saved);
 assert.deepEqual(restored.getBoxWanEffective(id),registry.getBoxWanEffective(id));
 good(restored.setBoxWanConfig(id,{mode:"dhcp",address:"",prefix:null,gateway:"",dns:[]}));
 assert.deepEqual(restored.getBoxWanEffective(id),registry.getBoxWanEffective(id));
});
test("Box WAN 07 : deux saisies statiques concurrentes restent visibles",()=>{
 const {registry,id}=fixture();
 const b=registry.createBoxComposite("BOX-02");good(b);
 good(registry.setBoxWanConfig(id,staticWan));
 good(registry.setBoxWanConfig(b.asset.id,staticWan));
 assert.deepEqual(registry.getAsset(id).boxConfig.wan,staticWan);
 assert.deepEqual(registry.getAsset(b.asset.id).boxConfig.wan,staticWan);
});
test("Box WAN 08 : ancienne sauvegarde sans bail migrée sans modifier le LAN",()=>{
 const {registry,id}=fixture();const saved=registry.exportState();
 const before=saved.assets.find(a=>a.id===id).boxConfig.lan;
 delete saved.assets.find(a=>a.id===id).boxConfig.wanDomain;
 delete saved.assets.find(a=>a.id===id).boxConfig.wanDhcpLease;
 delete saved.internet;
 const restored=restoreAssetRegistry(saved);
 assert.deepEqual(restored.getBoxWanEffective(id),registry.getBoxWanEffective(id));
 assert.deepEqual(restored.getAsset(id).boxConfig.lan,before);
});

test("Box WAN 09 : port WAN virtuel absent des prises raccordables et câble refusé",()=>{
 const {registry,id}=fixture(),box=registry.getAsset(id);
 const wanPort=box.boxConfig.ports.wanPortId;
 assert.equal(registry.listCablePoints().some(p=>p.portId===wanPort),false);
 assert.equal(registry.listCablePoints().filter(p=>p.assetId===id).some(p=>p.portName==="LAN1"),true);
 const c=registry.createCable();good(c);
 bad(registry.connectCableEnd(c.cable.id,0,wanPort),"box_wan_virtual");
});
