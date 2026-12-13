import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {addSwitchVlan} from "../src/vlan-v1.js";
import {mountSwitchAdmin} from "../src/switch-admin-ui-v1.js";
import {getSwitchDhcpConfig} from "../src/switch-dhcp-service-v1.js";

test("Interface DHCP L3 : disponibilité, deux DNS, exclusions, réservations et persistance",()=>{
 const registry=createAssetRegistry();
 const p=registry.createProfile("Switch L3").profile;
 assert.equal(registry.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"GE",start:1,count:4}).success,true);
 for(const capability of ["ethernet-switching","vlan","inter-vlan-routing","dhcp-server"])
  assert.equal(registry.setProfileNetworkCapability(p.id,capability,true).success,true);
 const sw=registry.createAsset(p.id,{name:"SW-L3"}).asset;
 assert.equal(addSwitchVlan(registry,sw.id,10,"Compta").success,true);
 const events=new Map();
 const root={innerHTML:"",addEventListener(type,fn){events.set(type,fn);},
  removeEventListener(type){events.delete(type);},contains(){return true;},replaceChildren(){this.innerHTML="";}};
 const view=mountSwitchAdmin({root,registry,assetId:sw.id});
 assert.match(root.innerHTML,/Serveur DHCP/);
 const click=(selector,data)=>{
  const target={dataset:data,closest(query){return query===selector?this:null;}};
  events.get("click")({target});
 };
 click("[data-page]",{page:"dhcp"});
 assert.match(root.innerHTML,/<h3>Serveur DHCP<\/h3>/);
 assert.match(root.innerHTML,/Aucune plage configurée/);
 assert.match(root.innerHTML,/Aucune plage : le serveur ne distribue pas de bail/);
 assert.doesNotMatch(root.innerHTML,/name="enabled"[^>]*disabled/);
 assert.doesNotMatch(root.innerHTML,/type="submit" disabled>Appliquer/);
 click("[data-dhcp-new]",{});
 assert.match(root.innerHTML,/<option value="remote">Distante \(relais\)<\/option>/);
 for(const label of ["DNS 1","DNS 2","Exclusions","Réservations","Bail (heures)"])
  assert.ok(root.innerHTML.includes(label),label);
 assert.match(root.innerHTML,/Adresses que le serveur ne doit pas attribuer automatiquement/);
 assert.match(root.innerHTML,/Les espaces sont facultatifs/);
 assert.match(root.innerHTML,/02-00-00-00-10-01;192\.168\.10\.130/);
 assert.match(root.innerHTML,/192\.168\.10\.120-192\.168\.10\.125/);
 const originalFormData=globalThis.FormData;
 globalThis.FormData=class {constructor(form){this.data=form.values;}get(key){return this.data[key]??null;}};
 try{
  const submit=(type,values,action="save")=>{
   const form={dataset:{form:type},values};
   events.get("submit")({target:{closest(query){return query==="form[data-form]"?form:null;}},
    preventDefault(){},submitter:{value:action}});
  };
  submit("dhcp-pool",{
   vlanNumber:"10",start:"192.168.10.100",end:"192.168.10.120",prefix:"24",
   gateway:"192.168.10.1",dns1:"1.1.1.1",dns2:"8.8.8.8",leaseHours:"24",
   exclusions:"192.168.10.105-192.168.10.106",
   reservations:"02-00-00-00-10-01 ; 192.168.10.110"
  });
  assert.doesNotMatch(root.innerHTML,/name="enabled"[^>]*disabled/);
  const pool=getSwitchDhcpConfig(registry,sw.id).pools[0];
  assert.deepEqual(pool.dns,["1.1.1.1","8.8.8.8"]);
  assert.deepEqual(pool.exclusions,["192.168.10.105","192.168.10.106"]);
  assert.deepEqual(pool.reservations,[{mac:"02-00-00-00-10-01",address:"192.168.10.110"}]);
  assert.equal(pool.leaseSeconds,86400);
  assert.match(root.innerHTML,/02-00-00-00-10-01;192\.168\.10\.110/);
  assert.match(root.innerHTML,/24 h<\/td>/);
  assert.match(root.innerHTML,/name="leaseHours"[^>]*value="24"/);
  // Une durée décimale reste enregistrée en secondes dans le moteur.
  submit("dhcp-pool",{
   vlanNumber:"10",start:"192.168.10.100",end:"192.168.10.120",prefix:"24",
   gateway:"192.168.10.1",dns1:"1.1.1.1",dns2:"8.8.8.8",leaseHours:"1.5",
   exclusions:"192.168.10.105-192.168.10.106",
   reservations:"02-00-00-00-10-01 ; 192.168.10.110"
  });
  assert.equal(getSwitchDhcpConfig(registry,sw.id).pools[0].leaseSeconds,5400);
  assert.match(root.innerHTML,/1\.5 h<\/td>/);
  submit("dhcp-service",{enabled:"on"});
  assert.equal(getSwitchDhcpConfig(registry,sw.id).enabled,true);
  submit("dhcp-pool",{},"delete");
  assert.deepEqual(getSwitchDhcpConfig(registry,sw.id),{assetId:sw.id,enabled:true,pools:[]});
  assert.match(root.innerHTML,/Aucune plage configurée/);
  assert.doesNotMatch(root.innerHTML,/name="enabled"[^>]*disabled/);
  submit("dhcp-service",{enabled:null});
  assert.equal(getSwitchDhcpConfig(registry,sw.id).enabled,false);
  submit("dhcp-service",{enabled:"on"});
  assert.deepEqual(getSwitchDhcpConfig(registry,sw.id),{assetId:sw.id,enabled:true,pools:[]});
  click("[data-dhcp-new]",{});
  submit("dhcp-pool",{vlanNumber:"10",start:"192.168.10.100",end:"192.168.10.120",prefix:"24",gateway:"",dns1:"",dns2:"",leaseHours:"24",exclusions:"",reservations:""});
  const restored=getSwitchDhcpConfig(registry,sw.id);
  assert.equal(restored.enabled,true);
  assert.equal(restored.pools.length,1);
  assert.equal(restored.pools[0].gateway,null);
  assert.deepEqual(restored.pools[0].dns,[]);
  click("[data-dhcp-new]",{});
  submit("dhcp-pool",{vlanNumber:"remote",start:"192.168.20.100",end:"192.168.20.120",prefix:"24",gateway:"192.168.20.1",dns1:"",dns2:"",leaseHours:"24",exclusions:"",reservations:""});
  const cfg=getSwitchDhcpConfig(registry,sw.id);assert.equal(cfg.pools.length,2);
  assert.equal(cfg.pools[1].scope,"remote");assert.equal(cfg.pools[1].vlanNumber,undefined);
  assert.deepEqual(cfg.pools[0],restored.pools[0]);
  assert.match(root.innerHTML,/Distante \(relais\)/);
  assert.match(root.innerHTML,/<option value="remote" selected>/);
 } finally {globalThis.FormData=originalFormData;view.destroy();}
});

test("Port switch : choix guidé des VLAN Access et Trunk",()=>{
 const registry=createAssetRegistry(),profile=registry.createProfile("Switch L2").profile;
 assert.equal(registry.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"P",start:1,count:2}).success,true);
 for(const c of ["ethernet-switching","vlan"])
  assert.equal(registry.setProfileNetworkCapability(profile.id,c,true).success,true);
 const sw=registry.createAsset(profile.id,{name:"SW-L2"}).asset;
 assert.equal(addSwitchVlan(registry,sw.id,10,"Bureau").success,true);
 assert.equal(addSwitchVlan(registry,sw.id,20,"Atelier").success,true);
 const events=new Map();
 const root={innerHTML:"",addEventListener(type,fn){events.set(type,fn);},
  removeEventListener(type){events.delete(type);},contains(){return true;},replaceChildren(){this.innerHTML="";}};
 const view=mountSwitchAdmin({root,registry,assetId:sw.id});
 const originalFormData=globalThis.FormData;
 globalThis.FormData=class {constructor(form){this.values=form.values;}get(k){return this.values[k]??null;}getAll(k){return this.values[k]??[];}};
 try{
  events.get("click")({target:{dataset:{page:"ports"},closest(q){return q==="[data-page]"?this:null;}}});
  assert.match(root.innerHTML,/<label class="port-access-vlan">VLAN<select name="accessVlan"/);
  assert.match(root.innerHTML,/<option value="10">10 · Bureau<\/option>/);
  assert.match(root.innerHTML,/name="trunkVlans" value="20"/);
  const access={hidden:false},trunk={hidden:true};
  const accessInputs=[{disabled:false}],trunkInputs=[{disabled:true},{disabled:true}];
  const form={dataset:{form:"port"},
   querySelector(q){return q===".port-access-vlan"?access:q===".port-trunk-vlans"?trunk:null;},
   querySelectorAll(q){return q==='[name="accessVlan"]'?accessInputs:q==='[name="trunkVlans"]'?trunkInputs:[];}};
  const field={value:"trunk",closest(q){return q==='select[name="mode"]'?this:q==="form"?form:null;}};
  events.get("change")({target:field});
  assert.equal(access.hidden,true);
  assert.equal(trunk.hidden,false);
  assert.equal(accessInputs[0].disabled,true);
  assert.equal(trunkInputs[0].disabled,false);
  field.value="access";
  events.get("change")({target:field});
  assert.equal(access.hidden,false);
  assert.equal(trunk.hidden,true);
  assert.equal(accessInputs[0].disabled,false);
  assert.equal(trunkInputs[0].disabled,true);
  const submit=values=>events.get("submit")({target:{closest(q){return q==="form[data-form]"?{dataset:{form:"port"},values}:null;}},preventDefault(){}});
  const portId=registry.getAsset(sw.id).ports.find(p=>p.type==="ethernet-rj45").id;
  submit({mode:"access",portId,accessVlan:"10"});
  let port=registry.getAsset(sw.id).vlanConfig.ports[portId];
  assert.equal(port.mode,"access");
  assert.equal(registry.getAsset(sw.id).vlanConfig.vlans.find(v=>v.id===port.vlanId).number,10);
  submit({mode:"trunk",portId,trunkVlans:["10","20"]});
  port=registry.getAsset(sw.id).vlanConfig.ports[portId];
  assert.equal(port.mode,"trunk");
  assert.deepEqual(port.allowedVlanIds.map(id=>registry.getAsset(sw.id).vlanConfig.vlans.find(v=>v.id===id).number).sort((a,b)=>a-b),[10,20]);
  submit({mode:"trunk",portId,trunkVlans:[]});
  assert.deepEqual(registry.getAsset(sw.id).vlanConfig.ports[portId].allowedVlanIds,port.allowedVlanIds);
 } finally {globalThis.FormData=originalFormData;view.destroy();}
});
