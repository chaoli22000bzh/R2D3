import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,restoreAssetRegistry} from "../src/asset-profiles.js";
const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
test("A2.3.4a : DNS canonique par actif, plusieurs zones et six types",()=>{
 const r=createAssetRegistry(),p=r.createProfile("Serveur").profile;
 ok(r.addPortGroup(p.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:2}));
 const old=r.createAsset(p.id,{name:"OLD"}).asset;
 ok(r.setProfileNetworkCapability(p.id,"dns-server",true));
 const a=r.createAsset(p.id,{name:"DNS"}).asset,b=r.createAsset(p.id,{name:"DNS2"}).asset;
 assert.equal(r.getAsset(old.id).dnsServerConfig,undefined);
 assert.deepEqual(a.dnsServerConfig,{assetId:a.id,enabled:false,zones:[]});
 const zone={domain:"atelier.test",negativeTtl:60,records:[
 {name:"atelier.test",type:"A",value:"192.168.10.10"},
 {name:"atelier.test",type:"AAAA",value:"2001:db8::10"},
 {name:"www.atelier.test",type:"CNAME",value:"atelier.test"},
 {name:"atelier.test",type:"MX",priority:10,value:"mail.atelier.test"},
 {name:"atelier.test",type:"TXT",value:"v=spf1 mx -all"},
 {name:"10.10.168.192.in-addr.arpa",type:"PTR",value:"atelier.test"}]};
 const config={assetId:a.id,enabled:true,zones:[zone,{domain:"autre.test",records:[]}]};
 ok(r.setAssetDnsServerConfig(a.id,config));
 assert.deepEqual(r.getAsset(a.id).dnsServerConfig,config);
 assert.deepEqual(r.getAsset(b.id).dnsServerConfig,b.dnsServerConfig);
 const saved=r.exportState();assert.deepEqual(restoreAssetRegistry(saved).exportState(),saved);
 for(const invalid of [{...config,zones:[zone,{...zone,domain:"ATELIER.TEST"}]},
 {...config,zones:[{...zone,records:[{name:"atelier.test",type:"A",value:"300.0.0.1"}]}]},
 {...config,assetId:b.id}]){
  assert.equal(r.setAssetDnsServerConfig(a.id,invalid).success,false);
  assert.deepEqual(r.exportState(),saved);
 }
 assert.equal(r.setAssetDnsServerConfig(old.id,{...config,assetId:old.id}).success,false);
 const broken=structuredClone(saved);broken.assets.find(x=>x.id===a.id).dnsServerConfig.zones[0].records[0].value="bad";
 assert.throws(()=>restoreAssetRegistry(broken),/DNS/);
});
