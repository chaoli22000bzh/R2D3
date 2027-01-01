import {fixture} from "./originals-fixture.mjs";

export function withOriginals(data){
 const {device,mfc}=fixture();
 const asset=data.raw.assembly.modules.registry.assets.find(a=>a.id===data.mfc.id);
 Object.assign(asset,{manufacturer:mfc.manufacturer,model:mfc.model,scanner:{...mfc.scanner,id:asset.scanner.id}});
 device.scanner=asset.id;
 data.raw.autonomous.definition.scanOriginals={version:1,devices:[device]};
 return data;
}
