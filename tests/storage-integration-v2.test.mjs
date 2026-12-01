import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,restoreAssetRegistry,installDesktopProfile,installColorMfcProfile} from "../src/asset-profiles.js";
import {createScanServiceV1} from "../src/scan-service-v1.js";
import {createUsbReaderControl} from "../src/storage-explorer-ui-v1.js";
import {createVolumeExplorerStorage} from "../src/storage-explorer-adapter-v2.js";
import {createStorageCore} from "../src/storage-core-v1.js";
function fixture(){
 const registry=createAssetRegistry(),p=installDesktopProfile(registry).profile,m=installColorMfcProfile(registry).profile;
 registry.addPortGroup(p.id,{type:"usb-a",prefix:"USB",start:1,count:2});
 registry.addPortGroup(m.id,{type:"usb-a",prefix:"USB",start:1,count:1});
 const pc=registry.createAsset(p.id,{name:"PC01"}).asset.id,mfc=registry.createAsset(m.id,{name:"MFC01"}).asset.id;
 const disk=registry.addAssetComponent(pc,"disk",{type:"SSD NVMe",capaciteGo:1000}).component.id;
 function volume(letter,startMB){const v=registry.applyStorageLayout(pc,"create",{supportId:disk,startMB,name:"Volume "+letter,capacity:1,unit:"Go"});assert.equal(v.success,true);assert.equal(registry.setVolumeReader(pc,v.volume.id,letter).success,true);return v.volume;}
 return {registry,pc,mfc,volume};
}
test("USB MFC vers PC : D réservé, E automatique, fichiers et journal conservés après restauration",()=>{
 const {registry,pc,mfc,volume}=fixture();volume("D",0);
 let scan=createScanServiceV1({registry,mfcAssetId:mfc});
 assert.equal(scan.insertUsbKey().success,true);
 assert.equal(scan.submit({destination:"usb_key",document:"scan001.pdf"}).success,true);
 assert.equal(scan.removeUsbKey().success,true);
 const control=createUsbReaderControl({getStorage:scan.getStorage,registry,assetId:pc,spaceId:scan.getUsbSpaceId()});
 assert.equal(control.insert().success,true);
 assert.equal(control.explorer.snapshot().selected,"E:");
 assert.deepEqual(control.explorer.snapshot().files.files,["scan001.pdf"]);
 const saved=scan.exportState(),restored=restoreAssetRegistry(registry.exportState());
 scan=createScanServiceV1({registry:restored,mfcAssetId:mfc,saved});
 assert.deepEqual(scan.exportState(),saved);
 assert.deepEqual(scan.getStorage().listFiles({assetId:pc,letter:"E:"}).files,["scan001.pdf"]);
 assert.equal(scan.getAttempts().length,1);
});
test("USB : D à Z occupées, refus atomique même si A à C libres",()=>{
 const {registry,pc,volume}=fixture();
 [..."DEFGHIJKLMNOPQRSTUVWXYZ"].forEach((l,i)=>volume(l,i*1000));
 const usbStorage=createStorageCore({spaces:[{id:"usb",name:"USB",type:"usb",files:[]}],checkPort:()=>true});
 const storage=createVolumeExplorerStorage({registry,usbStorage}),before=usbStorage.exportState();
 assert.equal(storage.insertUsb({assetId:pc,spaceId:"usb"}).code,"letter_conflict");
 assert.deepEqual(usbStorage.exportState(),before);
});
