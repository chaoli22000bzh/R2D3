import assert from "node:assert/strict";

export const copper="ethernet-rj45",fibre="ethernet-fibre";
export const mediaCases=[["cuivre",copper,copper],["fibre",fibre,fibre],["mixte",fibre,copper]];

export function usePrinterMedium(registry,profile,type){
 if(profile.portGroups[0].type===type)return profile;
 const [group]=profile.portGroups;
 assert.equal(registry.removePortGroup(profile.id,group.id).success,true);
 assert.equal(registry.addPortGroup(profile.id,{...group,type}).success,true);
 return registry.getProfile(profile.id);
}

export function addTestSwitchPorts(registry,profile,media){
 media.forEach((type,i)=>{
  assert.equal(registry.addPortGroup(profile.id,{type,prefix:"P"+i+"-",start:1,count:1}).success,true);
 });
}

export function wireTestPorts(registry,a,b){
 assert.equal(a.type,b.type);
 const connector=a.type===fibre?"lc-plug":"rj45-male";
 const created=registry.createCable({connectors:[connector,connector]});
 assert.equal(created.success,true);
 for(const [end,port] of [a,b].entries())
  assert.equal(registry.connectCableEnd(created.cable.id,end,port.id).success,true);
 return created.cable;
}
