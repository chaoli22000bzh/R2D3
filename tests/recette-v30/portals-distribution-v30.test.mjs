// G6: historical portal MAC oracles, original pin in fixture PROVENANCE.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const dist=new URL("../../distribution/portails/30.0.0/",import.meta.url);
const manifest=JSON.parse(readFileSync(new URL("manifest.json",dist),"utf8"));
const load=path=>import(new URL(path,dist));
const {allocateInterfaceMac,normalizeInterfaceMac}=await load("src/mac-address-v1.js");
const {createEngine,restoreEngine}=await load("src/r2d3-core.js");
const read=p=>readFileSync(new URL("../fixtures/portals-v30/"+p,import.meta.url),"utf8");
const json=p=>JSON.parse(read(p));
function verify(s){
 const used=new Set();
 for(const o of s.objects){
  if(!o.config?.ipv4)continue;
  const mac=o.config.macAddress;
  assert.equal(normalizeInterfaceMac(mac),mac);
  assert.equal(mac,allocateInterfaceMac({manufacturer:o.manufacturer,assetId:o.id,interfaceId:o.config.ipv4.interfaceId,occupied:used}));
  assert.ok(!used.has(mac));used.add(mac);
 }
 const e=createEngine(s);
 for(const o of s.objects.filter(x=>x.config?.ipv4))assert.equal(e.getSnapshot().objectsById[o.id].config.macAddress,o.config.macAddress);
 return e;
}
let serial=0;
function issue(e,type,targetId,params={}){
 const r=e.dispatch({commandVersion:1,id:'mac-test-'+(++serial),type,targetId,params,expectedRevision:e.getSnapshot().revision});
 assert.equal(r.status,'applied',JSON.stringify(r));return r;
}
test('APIPA : identité du portable et bail DHCP',()=>{
 const s=json('ressources/dhcp/exercices/apipa/scenario.json'),e=verify(s);
 issue(e,'dhcp.request','portable');
 const lease=e.query({type:'dhcp.leases',serverId:'serveur'}).leases.find(x=>x.clientId==='portable');
 assert.ok(lease);assert.equal(lease.mac.toUpperCase(),s.objects[0].config.macAddress);
});
test('Box : bail associé à la MAC du PC',()=>{
 const s=json('ressources/dhcp/exercices/box-ch1/scenario.json'),e=verify(s);
 issue(e,'dhcp.request','pc');
 const lease=e.query({type:'dhcp.leases',serverId:'box'}).leases.find(x=>x.clientId==='pc');
 assert.ok(lease);assert.equal(lease.mac.toUpperCase(),s.objects.find(x=>x.id==='pc').config.macAddress);
});
const body=read('chapitre3-fixture.txt');
const {makeScenario,html}=new Function('allocateInterfaceMac',body+'\nreturn {makeScenario,html};')(allocateInterfaceMac);
test('Chapitre 3 : six PC, exclusion du robot',()=>{
 const s=makeScenario('exclusion'),e=verify(s);
 issue(e,'dhcp.configurePool','srv',{exclusions:['192.168.10.105'],reservations:[]});
 for(let i=1;i<=6;i++)issue(e,'dhcp.request','pc-'+i);
 const leases=e.query({type:'dhcp.leases',serverId:'srv'}).leases;
 assert.equal(leases.length,6);
 for(const l of leases){assert.notEqual(l.address,'192.168.10.105');assert.equal(l.mac.toUpperCase(),s.objects.find(x=>x.id===l.clientId).config.macAddress);}
});
test('Chapitre 3 : fiche TPE, réservation et deux retours',()=>{
 const s=makeScenario('reservation'),e=verify(s),mac=s.objects.find(x=>x.id==='tpe').config.macAddress;
 assert.ok(html('reservation',s).includes('<code>'+mac+'</code>'));
 assert.deepEqual(makeScenario('reservation'),s);
 issue(e,'dhcp.configurePool','srv',{exclusions:[],reservations:[{mac,address:'192.168.10.120'}]});
 for(let i=0;i<2;i++){
  issue(e,'network.setLinkConnected','link-tpe',{connected:true});
  issue(e,'dhcp.request','tpe');
  const lease=e.query({type:'dhcp.leases',serverId:'srv'}).leases.find(x=>x.clientId==='tpe');
  assert.equal(lease.address,'192.168.10.120');assert.equal(lease.mac.toUpperCase(),mac);
  issue(e,'dhcp.release','tpe');issue(e,'network.setLinkConnected','link-tpe',{connected:false});
 }
});
for(const [name,s] of Object.entries(json('ressources/dns/exercices/zone-r2d3/scenarios.json'))){
 test('DNS '+name+' : identités et initialisation du moteur',()=>verify(s));
}


test("G6 : version exacte, exports publics réels",async()=>{
 assert.equal(manifest.version,"30.0.0");
 assert.equal(manifest.sourceSha,"a45b52e21693a841340e03c064fb489c01cde85f");
 for(const [path,names] of Object.entries(manifest.api)){
  const ns=await load(path);
  for(const name of names)assert.ok(Object.hasOwn(ns,name),path+" : "+name);
 }
});
test("G6 : APIPA, lien coupé, DHCP restauré, formatages de l'état réel",async()=>{
 const s=json('ressources/dhcp/exercices/apipa/scenario.json'),e=verify(s);
 const {formatIpconfig}=await load("src/shared-ui/v1/ipconfig.js");
 const {formatIpconfigAll}=await load("src/shared-ui/v1/ipconfig-all.js");
 const {formatIpconfigRelease,formatIpconfigRenew}=await load("src/shared-ui/v1/dhcp-commands.js");
 const ipv4=()=>e.getSnapshot().objectsById.portable.config.ipv4;
 assert.match(formatIpconfig({ipv4:ipv4()}),/169\.254\.10\.20/);
 assert.match(formatIpconfigAll({ipv4:ipv4(),dhcp:true}),/169\.254\.10\.20/);
 issue(e,"network.setLinkConnected","cordon-serveur",{connected:false});
 issue(e,"dhcp.request","portable");
 assert.match(ipv4().address,/^169\.254\./);
 assert.match(formatIpconfigRenew({ipv4:ipv4(),status:"apipa"}),/aucune nouvelle configuration DHCP/);
 issue(e,"network.setLinkConnected","cordon-serveur",{connected:true});
 issue(e,"dhcp.request","portable");
 assert.match(ipv4().address,/^192\.168\.30\.10[0-9]$|^192\.168\.30\.110$/);
 assert.match(formatIpconfigRenew({ipv4:ipv4(),status:"lease"}),/192\.168\.30\./);
 issue(e,"dhcp.release","portable");
 assert.match(formatIpconfigRelease({ipv4:ipv4()}),/0\.0\.0\.0/);
});
test("G6 : DNS consommateur et formateurs canoniques",async()=>{
 const e=verify(json('ressources/dns/exercices/zone-r2d3/scenarios.json').arte);
 const {formatNslookup,formatTypedNslookup}=await load("src/shared-ui/v1/nslookup.js");
 issue(e,"dhcp.request","pc-dhcp-01");
 const result=e.query({type:"dns.resolve",sourceId:"pc-dhcp-01",name:"www.arte.net",recordType:"A"});
 assert.equal(result.found,true,JSON.stringify(result));
 assert.match(formatNslookup({name:"www.arte.net",result}),/192\.0\.2\.10/);
 const mx=e.query({type:"dns.resolve",sourceId:"pc-dhcp-01",name:"arte.net",recordType:"MX"});
 assert.equal(mx.found,true,JSON.stringify(mx));
 assert.match(formatTypedNslookup({name:"arte.net",recordType:"MX",result:mx}),/mail\.arte\.net/);
});
test("G6 : registre direct, refus atomique puis assemblage natif",async()=>{
 const {createAssetRegistry}=await load("src/asset-profiles.js");
 const {createAssembly}=await load("src/assembly-v1.js");
 const {connectNewCable,detachExistingCable,attachExistingCable}=await load("adapters/portals-cabling-adapter.js");
 const {createCablingAdapter}=await load("src/assembly-cabling-ui-v1.js");
 const canonical=await load("assembly-park-demo/shared/cabling-actions.js");
 const r=createAssetRegistry(),profile=r.createProfile("Poste").profile;
 assert.equal(r.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1,digits:1}).success,true);
 const a=r.createAsset(profile.id,{name:"PC01"}).asset,b=r.createAsset(profile.id,{name:"PC02"}).asset;
 const place=r.createPlace({name:"Bureau"}).place;
 r.moveAssetToPlace(a.id,place.id);r.moveAssetToPlace(b.id,place.id);
 const x=a.ports[0].id,y=b.ports[0].id,before=r.exportState();
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a2-physical-g6",scenarioVersion:"1.0.0",registry:before};
 assert.equal(connectNewCable(r,x,x).success,false);assert.deepEqual(r.exportState(),before);
 const ok=connectNewCable(r,x,y);assert.equal(ok.success,true);
 assert.equal(r.exportState().revision,before.revision+1);
 assert.equal(r.explorePhysicalPath(x,y).connected,true);
 const connected=r.exportState();assert.equal(connectNewCable(r,x,y).success,false);assert.deepEqual(r.exportState(),connected);
 assert.equal(detachExistingCable(r,ok.cableId,1).success,true);assert.equal(r.explorePhysicalPath(x,y).connected,false);
 assert.equal(attachExistingCable(r,ok.cableId,1,y).success,true);assert.equal(r.explorePhysicalPath(x,y).connected,true);
 const h=createAssembly({scenario}),events=[];
 let seq=0;const adapter=createCablingAdapter(h,()=>String(++seq));h.subscribe(e=>events.push(e));
 assert.equal(canonical.connectNewCable(adapter,x,y).success,true);
 assert.equal(seq,1);assert.equal(events.length,1);assert.equal(h.query({type:"cable.path",fromPortId:x,toPortId:y}).connected,true);
 const saved=h.exportState();assert.equal(canonical.connectNewCable(adapter,x,y).success,false);
 assert.equal(events.length,1);assert.deepEqual(h.exportState(),saved);
 assert.deepEqual(createAssembly({scenario,savedState:saved}).exportState(),saved);
 assert.equal(createAssembly({scenario}).query({type:"cable.list"}).cables.length,0);
});
test("G6 : scénario de serveur mail, moteur et restauration depuis la distribution",async()=>{
 const {createMailEngine,restoreMailEngine}=await load("src/mail-core.js");
 const s=JSON.parse(readFileSync(new URL("scenarios/atelier-mail-admin-v1.json",dist),"utf8"));
 const engine=createMailEngine(s);
 assert.equal(engine.getSnapshot().mailboxes.length,0);
 assert.deepEqual(restoreMailEngine(s,engine.exportState()).exportState(),engine.exportState());
});
