import {openAgency,eth} from './agency-v27.mjs';
import {defaultNetworkProfiles,networkFamily} from '../src/network-library-v1.js';
import {emptyGeneralScenario} from '../src/general-profiles-v27.js';
import {exportAutonomousPark} from '../src/general-park-v28.js';
import {open} from './canon-fixture.mjs';

export function park(empty=false){
 const {bank,query,send}=openAgency();
 const make=(name,type)=>bank.parc.create(query('profile.list').profiles.find(p=>p.name===type).id,name).result.asset;
 const pc=make('PC-LAB','Ordinateur'),mfc=make('LASER','Imprimante laser couleur');
 bank.parc.field(pc.id,'type_ordinateur','PC fixe');
 const profile=defaultNetworkProfiles().find(p=>networkFamily(p)==='switch-l2');
 const sw=send('asset.library.create','registry',{profile,info:{name:'SW-LAB'}}).asset;
 const ports=sw.ports.filter(p=>p.type==='ethernet-rj45');
 for(const [i,a] of [pc,mfc].entries()){
  const cable=send('cable.create','registry').cable;
  send('cable.attach',cable,{end:0,portId:eth(a)});
  send('cable.attach',cable,{end:1,portId:ports[i].id});
  send('network.ipv4.set',a,{portId:eth(a),configuration:{mode:'static',status:'disconnected',address:'192.0.2.'+(i+1),gateway:null,prefix:24,dns:[]}});
 }
 const raw=exportAutonomousPark(bank,emptyGeneralScenario()),mod=raw.assembly.modules;
 const asset=mod.registry.assets.find(a=>a.id===mfc.id);
 Object.assign(asset,{manufacturer:'Brother',model:'HL-L8260CDW'});
 if(empty)asset.printerConsumables.magenta=0;
 const space=mod.storage.spaces[0];
 space.files=['A.bin','B.bin','C.bin'];
 space.printSources=space.files.slice(0,2).map((name,i)=>({name,version:1,inks:[i?'#336699':'#222222']}));
 mod.storage.mounts.push({assetId:pc.id,letter:'E:',portId:pc.ports.find(p=>p.type==='usb-a').id,spaceId:space.id});
 const h=open({raw,pc,mfc});
 h.send('winprint.install',{driver:'Brother HL-L8260CDW',name:'Laser',endpoint:{ip:'192.0.2.2',name:'IP_LAB',number:9100}},pc);
 return {pc,mfc,raw:h.save()};
}
