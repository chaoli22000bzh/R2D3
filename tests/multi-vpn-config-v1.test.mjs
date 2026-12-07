import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,restoreAssetRegistry} from "../src/asset-profiles.js";
import {createRouter,configureRouterPort} from "../src/router-interfaces-v1.js";
import {upsertSiteVpn,removeSiteVpn,listSiteVpnConfigs} from "../src/router-vpn-site-v01.js";
import {observeVpnTopology} from "../src/assembly-network-vpn-routes-v1.js";
const ok=r=>{assert.equal(r.success,true,JSON.stringify(r));return r;};
function fixture(){
 const registry=createAssetRegistry(),router=ok(createRouter(registry,{name:"Central"})).asset;
 const wan=router.ports[0].id,lan=router.ports[1].id;
 ok(configureRouterPort(registry,router.id,wan,{role:"wan",mode:"static",address:"203.0.113.1",prefix:24}));
 ok(configureRouterPort(registry,router.id,lan,{role:"lan",mode:"static",address:"192.168.10.1",prefix:24}));
 const config=(i,overrides={})=>({wanPortId:wan,lanPortIds:[lan],peerAddress:"203.0.113."+i,
  localNetworks:[{network:"192.168.10.0",prefix:24}],remoteNetworks:[{network:"192.168."+i+".0",prefix:24}],sharedKey:"exercice-"+i,enabled:true,...overrides});
 return {registry,router,wan,lan,config};
}
test("MULTI-VPN V01 : tunnels indépendants, ports partagés, ID stable et sauvegarde",()=>{
 const f=fixture(),{registry,router,config}=f;
 const a=ok(upsertSiteVpn(registry,router.id,config(20))).config;
 const b=ok(upsertSiteVpn(registry,router.id,config(30))).config;
 assert.notEqual(a.id,b.id);assert.equal(a.wanPortId,b.wanPortId);
 for(let i=40;i<55;i++)ok(upsertSiteVpn(registry,router.id,config(i)));
 const next=ok(upsertSiteVpn(registry,router.id,{...b,enabled:false,metric:9})).config;
 assert.equal(next.id,b.id);assert.deepEqual(listSiteVpnConfigs(registry,router.id)[0],a);
 assert.equal(listSiteVpnConfigs(registry,router.id).length,17);
 const restored=restoreAssetRegistry(registry.exportState());
 assert.deepEqual(listSiteVpnConfigs(restored,router.id),listSiteVpnConfigs(registry,router.id));
 ok(removeSiteVpn(registry,router.id,b.id));
 assert.equal(listSiteVpnConfigs(registry,router.id).some(t=>t.id===b.id),false);
 const added=ok(upsertSiteVpn(registry,router.id,config(30))).config;assert.notEqual(added.id,b.id);
 const before=registry.exportState();
 assert.equal(upsertSiteVpn(registry,router.id,config(60,{sharedKey:undefined})).success,false);
 assert.equal(upsertSiteVpn(registry,router.id,config(60,{metric:0})).success,false);
 assert.deepEqual(registry.exportState(),before);
 const invalid=registry.getAsset(router.id).routerConfig;
 invalid.siteVpns.push({...invalid.siteVpns[0]});
 assert.equal(registry.setAssetRouterConfig(router.id,invalid).success,false);
});
test("MULTI-VPN V01 : import ancien sans clé et migration sans invention",()=>{
 const f=fixture(),{registry,router,config,wan,lan}=f;
 const old=registry.getAsset(router.id).routerConfig;
 old.siteVpn={wanPortId:wan,lanPortId:lan,peerAddress:"203.0.113.2",remoteNetwork:"192.168.20.0",remotePrefix:24,enabled:false};
 assert.equal(registry.setAssetRouterConfig(router.id,old).success,false);
 const snapshot=registry.exportState();
 snapshot.assets.find(a=>a.id===router.id).routerConfig=old;
 const restored=restoreAssetRegistry(snapshot),legacy=listSiteVpnConfigs(restored,router.id)[0];
 assert.equal(legacy.legacy,true);assert.equal(legacy.sharedKey,undefined);assert.equal(legacy.enabled,false);
 ok(upsertSiteVpn(restored,router.id,config(30)));
 assert.equal(restored.getAsset(router.id).routerConfig.siteVpn,undefined);
 assert.deepEqual(listSiteVpnConfigs(restored,router.id)[0],legacy);
});

test("MULTI-VPN A08 : changement de rôle et référence absente importée, sans effacement de tunnel",()=>{
 const {registry,router,wan,lan,config}=fixture();
 const a=ok(upsertSiteVpn(registry,router.id,config(20))).config;
 const b=ok(upsertSiteVpn(registry,router.id,config(30))).config;
 ok(configureRouterPort(registry,router.id,wan,{role:"wan",mode:"dhcp"}));
 assert.deepEqual(listSiteVpnConfigs(registry,router.id),[a,b]);
 assert.equal(observeVpnTopology(registry).observations.filter(o=>o.sourceId===router.id&&o.state==="wan_static_required").length,2);
 ok(configureRouterPort(registry,router.id,wan,{role:"wan",mode:"static",address:"203.0.113.1",prefix:24}));
 ok(configureRouterPort(registry,router.id,lan,{role:"dmz",mode:"static",address:"192.168.10.1",prefix:24}));
 assert.equal(observeVpnTopology(registry).observations.filter(o=>o.sourceId===router.id&&o.state==="lan_invalid").length,2);
 const snapshot=registry.exportState(),cfg=snapshot.assets.find(x=>x.id===router.id).routerConfig;
 cfg.siteVpns[0].wanPortId="interface-absente";
 const restored=restoreAssetRegistry(snapshot);
 assert.equal(listSiteVpnConfigs(restored,router.id)[0].wanPortId,"interface-absente");
 assert.equal(observeVpnTopology(restored).observations.find(o=>o.tunnelId===a.id).state,"wan_static_required");
 assert.equal(listSiteVpnConfigs(restored,router.id)[1].id,b.id);
});
