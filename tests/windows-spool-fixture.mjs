import assert from "node:assert/strict";
import {createAssetRegistry,installDesktopProfile,installMonochromePrinterProfile,installColorPrinterProfile,installColorMfcProfile} from "../src/asset-profiles.js";
import {mediaCases,addTestSwitchPorts,usePrinterMedium,wireTestPorts} from "./assembly-test-media.mjs";
const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
export function fixture(pcMedium="ethernet-rj45",printerMedium="ethernet-rj45"){
 const r=createAssetRegistry(),pcProfile=installDesktopProfile(r).profile,swProfile=r.createProfile("Switch simple").profile;
 ok(r.addPortGroup(pcProfile.id,{type:pcMedium,prefix:"LAN",start:1,count:2}));
 addTestSwitchPorts(r,swProfile,[pcMedium,pcMedium,printerMedium,printerMedium]);
 ok(r.setProfileNetworkCapability(swProfile.id,"ethernet-switching",true));
 const pc=r.createAsset(pcProfile.id,{name:"PC01"}).asset,pc2=r.createAsset(pcProfile.id,{name:"PC02"}).asset;
 for(const x of [pc,pc2])ok(r.setAssetField(x.id,"type_ordinateur","PC fixe"));
 const imp=r.createAsset(usePrinterMedium(r,installMonochromePrinterProfile(r).profile,printerMedium).id,{name:"IMP01"}).asset;
 const mfc=r.createAsset(usePrinterMedium(r,installColorMfcProfile(r).profile,printerMedium).id,{name:"MFC01"}).asset,sw=r.createAsset(swProfile.id,{name:"SW"}).asset;
 const assets=[pc,pc2,imp,mfc],cables=assets.map((a,i)=>{
  ok(r.setAssetInterfaceIpv4(a.id,a.ports[0].id,{mode:"static",status:"connected",address:"192.168.10."+(10+i),prefix:24,gateway:null,dns:[]}));
  return wireTestPorts(r,a.ports[0],sw.ports[i]);
 });
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a31a",scenarioVersion:"1",registry:r.exportState()};
 return {scenario,pc,pc2,imp,mfc,cables};
}
