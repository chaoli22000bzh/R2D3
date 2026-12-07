import {configureWifiAp} from "../src/wifi-ap-v1.js";
import {setSwitchTrunkPort} from "../src/vlan-v1.js";

export function prepareArchirFixture(registry,{pc,router,switchAsset,ap,office,dense=false}){
 const must=outcome=>{if(!outcome.success)throw Error(outcome.message);return outcome;};
 const copper=(a,b)=>must(registry.connectNewCable(a,b,["rj45-male","rj45-male"]));
 const panel=must(registry.createPanel({name:"Panneau",placeId:office.id,count:2,start:1})).panel;
 const outlet=must(registry.createWallOutlet({name:"Prise PC01",location:"Bureau"})).outlet;
 const [lan,wifi]=["ethernet-rj45","wifi"].map(type=>pc.ports.find(p=>p.type===type).id);
 const [o,q]=[outlet.ports[0],panel.ports[0]];
 for(const [a,b] of [[lan,o.front.id],[o.back.id,q.back.id],[q.front.id,switchAsset.ports[0].id],
  [router.ports[1].id,switchAsset.ports[1].id],[ap.ports.find(p=>p.type==="ethernet-rj45").id,switchAsset.ports[2].id]])copper(a,b);
 must(setSwitchTrunkPort(registry,switchAsset.id,switchAsset.ports[2].id,[1]));
 must(configureWifiAp(registry,ap.id,{enabled:true,ssids:[{id:"recette",name:"RECETTE",enabled:true,security:"open",password:"",clientIsolation:false,vlanNumber:1,bands:["5"]}]}));
 must(registry.setAssetClientWifi(pc.id,wifi,{ssid:"RECETTE",security:"open",password:""}));
 for(const port of [lan,wifi])must(registry.setAssetInterfaceIpv4(pc.id,port,{mode:"dhcp",status:"disconnected",address:null,prefix:null,gateway:null,dns:[]}));
 const lc=must(registry.addExtension(pc.id,{type:"ethernet-fibre",prefix:"LC",start:1,count:1})).ports[0];
 const fibre=must(registry.createProfile("Serveur fibre")).profile;
 must(registry.addPortGroup(fibre.id,{type:"ethernet-fibre",prefix:"LC",start:1,count:1}));
 const peer=must(registry.createAsset(fibre.id,{name:"SRV-LC"})).asset;
 must(registry.connectNewCable(lc.id,peer.ports[0].id,["lc-plug","lc-plug"]));
 if(dense){
  const switches=must(registry.createProfile("Switch simple")).profile;
  must(registry.addPortGroup(switches.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:8}));
  must(registry.setProfileNetworkCapability(switches.id,"ethernet-switching",true));
  let trunk=switchAsset.ports[3].id;
  for(let i=1;i<=4;i++){
   const sw=must(registry.createAsset(switches.id,{name:"SW-ATELIER-"+i})).asset;
   copper(trunk,sw.ports[0].id);
   trunk=sw.ports[7].id;
   for(let j=1;j<=6;j++){
    const host=must(registry.createAsset(pc.profileId,{name:"PC-"+i+"-"+j})).asset;
    copper(host.ports.find(p=>p.type==="ethernet-rj45").id,sw.ports[j].id);
   }
  }
 }
}
