import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
import {createAssemblyAdminRegistry} from "../src/assembly-network-admin-v1.js";
import {createParc} from "../src/parc-core-v1.js";
import {createCablingAdapter} from "../src/assembly-cabling-ui-v1.js";
import {createNetworkLibrary,defaultNetworkProfiles,networkFamily,normalizeNetworkProfile,editNetworkProfile,draftRegistry,createLibraryParc,libraryChoices,captureNetworkAsset,canonicalModelProfile,modelNeedsConformity,editModelHardware} from "../src/network-library-v1.js";

const clone=v=>JSON.parse(JSON.stringify(v));
const applied=r=>{assert.equal(r.status,"applied",JSON.stringify(r));return r.result;};
const success=r=>{assert.equal(r.success,true,JSON.stringify(r));return r;};
const profile=family=>defaultNetworkProfiles().find(p=>networkFamily(p)===family);
const group=(type,prefix,count=1)=>({type,prefix,count,start:1,digits:2});
function fixture(registry=createAssetRegistry(undefined,{explicitInternet:true})){
 const scenario={format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"v27-library-test",scenarioVersion:"1",registry:registry.exportState()};
 let h=createAssembly({scenario}),n=0;
 const send=(type,targetId,params)=>h.dispatch({commandVersion:1,id:"command-"+(++n),type,targetId,params,expectedRevision:h.getSnapshot().revision});
 const add=(p,name="Équipement",extra={})=>applied(send("asset.library.create","registry",{profile:p,info:{name},...extra})).asset;
 const restore=saved=>{h=createAssembly({scenario,savedState:saved});return h;};
 return {get h(){return h;},send,add,restore,scenario,commandId:()=>"command-"+(++n)};
}

test("B01/B02 : six familles indépendantes, aucune création implicite dans le parc",()=>{
 const f=fixture(),before=f.h.exportState(),library=createNetworkLibrary();
 assert.equal(library.listProfiles().length,6);
 assert.deepEqual(new Set(library.listProfiles().map(e=>networkFamily(e.profile))),new Set(["switch-simple","switch-l2","switch-l3","router","box","wifi"]));
 assert.equal(library.listAssets().length,0);
 assert.equal(f.h.query({type:"profile.list"}).profiles.length,0);
 assert.equal(f.h.query({type:"asset.list"}).assets.length,0);
 assert.deepEqual(f.h.exportState(),before);
});

test("B01 : les six familles sont instanciées par la véritable transaction d'assemblage",()=>{
 const f=fixture();
 const assets=defaultNetworkProfiles().map((p,i)=>f.add(p,"NET"+i));
 assert.equal(f.h.query({type:"asset.list"}).assets.length,6);
 assert.equal(f.h.query({type:"profile.list"}).profiles.length,6);
 const [simple,l2,l3,router,box,wifi]=assets;
 assert.ok(!simple.vlanConfig&&!simple.managementConfig);
 assert.ok(l2.vlanConfig&&l2.managementConfig&&!l2.routingConfig);
 assert.ok(l2.poe);
 assert.ok(l3.routingConfig&&!l3.routingConfig.routingEnabled&&l3.dhcpServerConfig&&l3.ipHelperConfig);
 assert.equal(l3.ports.filter(p=>p.type==="ethernet-fibre").length,12);
 assert.ok(l3.ports.every(p=>l3.vlanConfig.ports[p.id].mode==="access"));
 assert.ok(router.routerConfig&&router.dhcpServerConfig&&router.ipHelperConfig);
 assert.equal(Object.keys(router.routerConfig.interfaces).length,4);
 assert.ok(box.boxConfig&&box.boxConfig.mode==="router");
 assert.equal(box.ports.length,10);
 assert.equal(box.boxConfig.ports.lanPortIds.length,4);
 assert.equal(box.boxConfig.internalCableIds.length,2);
 assert.ok(wifi.wifiConfig&&wifi.managementConfig&&!wifi.dhcpServerConfig);
 assert.deepEqual(wifi.ports.map(p=>p.type),["ethernet-rj45","wifi"]);
 const saved=f.h.exportState();assert.deepEqual(f.restore(saved).exportState(),saved);
});

test("B03 : édition native des groupes, champs, PoE et capacités ; pas de modification rétroactive",()=>{
 const f=fixture(),p=profile("switch-l2"),first=f.add(p,"SW1"),id=first.profileId;
 applied(f.send("profile.port.add",id,{group:group("ethernet-fibre","SFP",2)}));
 applied(f.send("profile.poe",id,{enabled:false}));
 applied(f.send("profile.capability",id,{capability:"inter-vlan-routing",enabled:true}));
 applied(f.send("profile.capability",id,{capability:"ip-helper",enabled:true}));
 applied(f.send("profile.capability",id,{capability:"dhcp-server",enabled:true}));
 applied(f.send("profile.field.add",id,{field:{key:"debit",label:"Débit",type:"number",unit:"Gb/s"}}));
 const old=f.h.query({type:"asset.get",targetId:first.id}).asset;
 assert.equal(old.ports.length,8);assert.equal(old.poe,true);assert.ok(!old.routingConfig);assert.equal(old.values.debit,null);
 const next=applied(f.send("asset.create","registry",{profileId:id,info:{name:"SW2"}})).asset;
 assert.equal(next.ports.length,10);assert.equal(next.poe,false);assert.ok(next.routingConfig&&next.ipHelperConfig&&next.dhcpServerConfig);
 assert.equal(next.ports.filter(p=>p.type==="ethernet-fibre").length,2);
 const current=f.h.query({type:"profile.list"}).profiles.find(p=>p.id===id);
 const fibre=current.portGroups.find(g=>g.type==="ethernet-fibre");
 applied(f.send("profile.port.remove",id,{groupId:fibre.id}));
 assert.equal(f.h.query({type:"asset.get",targetId:next.id}).asset.ports.length,10);
});

test("B03 : groupes et capacités incompatibles refusés sans mutation",()=>{
 const f=fixture(),a=f.add(profile("switch-l2")),before=f.h.exportState();
 for(const [type,params] of [
  ["profile.capability",{capability:"ip-helper",enabled:true}],
  ["profile.capability",{capability:"ipv4-router",enabled:true}],
  ["profile.port.add",{group:group("ethernet-rj45","LAN",2)}],
  ["profile.capability",{capability:"ethernet-switching",enabled:false}]
 ]){
  assert.equal(f.send(type,a.profileId,params).status,"rejected");assert.deepEqual(f.h.exportState(),before);
 }
});

test("B03/B04 : extensions natives, retrait protégé par le câblage, routeur et Box fixes",()=>{
 const f=fixture(),a=f.add(profile("switch-l2")),b=f.add(profile("switch-simple"));
 const ext=applied(f.send("asset.extension.add",a.id,{group:group("ethernet-rj45","EXT",1)}));
 const c=applied(f.send("cable.create","registry",{})).cable;
 applied(f.send("cable.attach",c.id,{end:0,portId:ext.ports[0].id}));
 applied(f.send("cable.attach",c.id,{end:1,portId:b.ports[0].id}));
 const before=f.h.exportState();
 assert.equal(f.send("asset.extension.remove",a.id,{extensionId:ext.extensionId}).status,"rejected");assert.deepEqual(f.h.exportState(),before);
 const router=f.add(profile("router")),box=f.add(profile("box"));
 assert.equal(f.send("asset.extension.add",router.id,{group:group("ethernet-rj45","EX",1)}).status,"rejected");
 assert.equal(f.send("asset.extension.add",box.id,{group:group("usb-a","USB",1)}).status,"rejected");
});

test("B05 : deux Box natives indépendantes ; profil réservé réutilisé sans actif fantôme",()=>{
 const f=fixture(),p=profile("box"),a=f.add(p,"BOX1"),b=f.add(p,"BOX2");
 assert.equal(a.profileId,b.profileId);assert.notEqual(a.id,b.id);
 assert.equal(f.h.query({type:"asset.list"}).assets.length,2);
 assert.equal(f.h.getSnapshot().registry.cables.filter(c=>c.internalBoxId===a.id).length,2);
 assert.equal(f.h.getSnapshot().registry.cables.filter(c=>c.internalBoxId===b.id).length,2);
 const admin=createAssemblyAdminRegistry({assembly:f.h,commandId:f.commandId});
 success(admin.setBoxMode(a.id,"bridge"));
 assert.equal(f.h.query({type:"asset.get",targetId:a.id}).asset.boxConfig.mode,"bridge");
 assert.equal(f.h.query({type:"asset.get",targetId:b.id}).asset.boxConfig.mode,"router");
 success(admin.setBoxMode(a.id,"router"));
 assert.equal(f.h.query({type:"asset.get",targetId:a.id}).asset.boxConfig.lan.address,"192.168.1.1");
});

test("B01 : collision de nom, réutilisation exacte, modèles indépendants dans deux parcs",()=>{
 const f=fixture(),g=fixture(),library=createNetworkLibrary();
 let p=profile("switch-l2");
 p=editNetworkProfile(p,"field.add",{field:{key:"debit",label:"Débit",type:"number",unit:"Gb/s"}});
 p=editNetworkProfile(p,"port.add",{group:group("ethernet-fibre","SFP",2)});
 const e=library.putProfile(p);
 const model=library.putAsset({profile:e.profile,info:{name:"Modèle laboratoire",manufacturer:"Cisco",model:"Exemple",serialNumber:"NE-PAS-COPIER",location:"NE-PAS-COPIER"},values:{debit:0},extensions:[group("usb-a","USB",1)]});
 assert.ok(!Object.hasOwn(library.listAssets()[0].info,"serialNumber"));assert.ok(!Object.hasOwn(library.listAssets()[0].info,"location"));
 f.add(profile("switch-l2"),"Original");
 const a=f.add(model.profile,"A",{info:{...model.info,name:"A"},values:model.values,extensions:model.extensions});
 const b=f.add(model.profile,"B",{info:{...model.info,name:"B"},values:model.values,extensions:model.extensions});
 const c=g.add(model.profile,"C",{info:{...model.info,name:"C"},values:model.values,extensions:model.extensions});
 assert.equal(a.profileId,b.profileId);assert.equal(f.h.query({type:"profile.list"}).profiles.length,2);
 assert.equal(c.values.debit,0);assert.equal(a.manufacturer,"Cisco");assert.equal(a.ports.length,11);assert.equal(c.ports.length,11);
 assert.ok(a.serialNumber==="");
 const before=f.h.exportState();
 library.putProfile({...e.profile,name:"Nouveau modèle"},e.id);
 assert.equal(library.listAssets()[0].profile.name,model.profile.name);
 assert.deepEqual(f.h.exportState(),before);
});

test("Portabilité : bibliothèque séparée, export/import, restauration atomique et stockage injecté",()=>{
 const memory=new Map(),storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
 const lib=createNetworkLibrary({storage});
 const e=lib.putProfile(profile("router"));
 lib.putAsset({profile:e.profile,info:{name:"Routeur type",manufacturer:"Exemple"}});
 const snapshot=lib.exportState();
 assert.deepEqual(createNetworkLibrary({storage}).exportState(),snapshot);
 assert.deepEqual(createNetworkLibrary({saved:snapshot}).exportState(),snapshot);
 const corrupt=clone(snapshot);corrupt.profiles[0].profile.portGroups=[];
 assert.throws(()=>lib.restore(corrupt));
 assert.deepEqual(lib.exportState(),snapshot);
 assert.deepEqual(createNetworkLibrary({storage}).exportState(),snapshot);
 const f=fixture();f.add(profile("router"));f.restore(f.h.exportState());
 assert.deepEqual(lib.exportState(),snapshot);
});

test("B04 : révision périmée, modèle invalide et habilitations ne mutent pas le parc",()=>{
 const f=fixture(),before=f.h.exportState(),lib=createNetworkLibrary();
 const invalid=profile("wifi");invalid.portGroups=[];
 assert.equal(f.send("asset.library.create","registry",{profile:invalid,info:{name:"AP invalide"}}).status,"rejected");
 assert.deepEqual(f.h.exportState(),before);
 const wrong=profile("box");wrong.portGroups=[group("ethernet-rj45","X")];
 assert.equal(f.send("asset.library.create","registry",{profile:wrong,info:{name:"BOX invalide"}}).status,"rejected");
 assert.deepEqual(f.h.exportState(),before);
 const denied=createLibraryParc({parc:createParc({assembly:f.h,can:()=>false,commandId:f.commandId}),assembly:f.h,library:lib,commandId:f.commandId});
 assert.equal(denied.creationProfiles().length,0);
 assert.equal(denied.create(libraryChoices(lib)[0].id,"Interdit").status,"rejected");
 assert.deepEqual(f.h.exportState(),before);
 const allowed=createLibraryParc({parc:createParc({assembly:f.h,can:()=>true,commandId:f.commandId}),assembly:f.h,library:lib,commandId:f.commandId});
 assert.equal(allowed.creationProfiles().length,6);
 applied(allowed.create(libraryChoices(lib)[0].id,"Autorisé"));
 assert.equal(f.h.dispatch({commandVersion:1,id:"obsolete",type:"asset.library.create",targetId:"registry",params:{profile:profile("router"),info:{name:"Obsolète"}},expectedRevision:0}).code,"revision_conflict");
});

test("B06 : administration native de L2 et AP via la façade, sans état parallèle",()=>{
 const f=fixture(),l2=f.add(profile("switch-l2")),ap=f.add(profile("wifi"));
 const admin=createAssemblyAdminRegistry({assembly:f.h,commandId:f.commandId});
 const v=admin.getAsset(l2.id).vlanConfig;
 v.vlans.push({id:"vlan-2",number:10,name:"Administration"});v.nextVlanId=3;
 success(admin.setAssetVlanConfig(l2.id,v));
 const w=admin.getAsset(ap.id).wifiConfig;
 w.ssids[0].name="PRO";w.ssids[0].vlanNumber=10;w.ssids[0].security="wpa2-personal";w.ssids[0].password="exemple123";
 success(admin.setAssetWifiConfig(ap.id,w));
 assert.equal(f.h.query({type:"asset.get",targetId:l2.id}).asset.vlanConfig.vlans[1].number,10);
 assert.equal(f.h.query({type:"asset.get",targetId:ap.id}).asset.wifiConfig.ssids[0].name,"PRO");
 const saved=f.h.exportState();assert.deepEqual(f.restore(saved).exportState(),saved);
});

test("Éditeur portable : conservation du type, de zéro et de false, refus du retrait des ports requis",()=>{
 let p=profile("wifi");
 p=editNetworkProfile(p,"field.add",{field:{key:"test",label:"Test",type:"boolean"}});
 const {profile:materialized}=draftRegistry(p);
 const radio=materialized.portGroups.find(g=>g.type==="wifi");
 assert.throws(()=>editNetworkProfile(p,"port.remove",{groupId:radio.id}));
 assert.deepEqual(normalizeNetworkProfile(p),p);
 const lib=createNetworkLibrary();
 lib.putAsset({profile:p,info:{name:"AP type"},values:{test:false}});
 assert.equal(lib.listAssets()[0].values.test,false);
});

test("Capture d'actif : conserve le matériel réellement installé malgré l'évolution du profil, sans copier l'exploitation",()=>{
 const f=fixture(),library=createNetworkLibrary();
 const a=f.add(profile("switch-l2"),"SW-CAPTURE",{info:{name:"SW-CAPTURE",manufacturer:"Cisco",model:"Exemple",serialNumber:"SERIE-UNIQUE",location:"Lieu du premier parc"}});
 const id=a.profileId;
 applied(f.send("profile.port.add",id,{group:group("ethernet-fibre","SFP",2)}));
 applied(f.send("profile.poe",id,{enabled:false}));
 applied(f.send("asset.extension.add",a.id,{group:group("ethernet-rj45","EXT",2)}));
 const real=f.h.query({type:"asset.get",targetId:a.id}).asset,p=f.h.query({type:"profile.list"}).profiles.find(p=>p.id===id);
 const captured=captureNetworkAsset(real,p),e=library.putAsset(captured);
 assert.equal(e.profile.poe,true);assert.equal(e.profile.portGroups.length,1);assert.equal(e.extensions.length,1);
 assert.ok(!Object.hasOwn(e.info,"serialNumber"));assert.ok(!Object.hasOwn(e.info,"location"));
 const other=fixture(),b=other.add(e.profile,"SW-NOUVEAU",{info:{...e.info,name:"SW-NOUVEAU"},values:e.values,extensions:e.extensions});
 assert.deepEqual(b.ports.map(p=>[p.name,p.type,p.origin]),real.ports.map(p=>[p.name,p.type,p.origin]));
 assert.equal(b.ports.length,10);assert.ok(b.poe);assert.equal(b.serialNumber,"");
 assert.deepEqual(b.vlanConfig.vlans,[{id:"vlan-1",number:1,name:"Défaut"}]);
});

test("Les six familles : modèles personnalisés, export et instanciation dans deux parcs indépendants",()=>{
 const library=createNetworkLibrary(),first=fixture(),second=fixture();
 const models=[];
 for(const family of ["switch-simple","switch-l2","switch-l3","router","box","wifi"]){
  let p=profile(family),values={};
  if(family!=="box"){
   p=editNetworkProfile(p,"rename",{name:"Modèle "+family});
   p=editNetworkProfile(p,"field.add",{field:{key:"reference",label:"Référence",type:"text"}});
   values={reference:"REF-"+family};
   if(family==="wifi"){
    p=editNetworkProfile(p,"port.add",{group:group("ethernet-fibre","LC",1)});
    const {profile:materialized}=draftRegistry(p);
    p=editNetworkProfile(p,"port.remove",{groupId:materialized.portGroups.find(g=>g.type==="ethernet-rj45").id});
   }else{
    p=editNetworkProfile(p,"port.add",{group:group("ethernet-fibre","LC",2)});
   }
   if(family.startsWith("switch-"))p=editNetworkProfile(p,"poe",{enabled:!p.poe});
   p=library.putProfile(p).profile;
  }
  models.push(library.putAsset({profile:p,info:{name:"Matériel "+family,manufacturer:"Fabricant "+family,model:"Série "+family},values}));
 }
 const portable=library.exportState();
 const imported=createNetworkLibrary({saved:portable});
 assert.deepEqual(imported.exportState(),portable);
 for(const [f,lib] of [[first,library],[second,imported]]){
  assert.equal(f.h.query({type:"asset.list"}).assets.length,0);
  const parc=createLibraryParc({parc:createParc({assembly:f.h,can:()=>true,commandId:f.commandId}),assembly:f.h,library:lib,commandId:f.commandId});
  for(const entry of models){
   const family=networkFamily(entry.profile),a=applied(parc.create("library:asset:"+entry.id,"Actif "+family)).asset;
   assert.equal(networkFamily(a),family);
   assert.equal(a.manufacturer,"Fabricant "+family);
   assert.equal(a.model,"Série "+family);
   assert.equal(a.poe,entry.profile.poe);
   if(family==="box"){
    assert.equal(a.ports.length,10);
    assert.equal(a.boxConfig.internalCableIds.length,2);
   }else{
    assert.equal(a.values.reference,"REF-"+family);
    assert.deepEqual(a.ports.map(q=>[q.type,q.name]),entry.profile.portGroups.flatMap(g=>Array.from({length:g.count},(_,i)=>[g.type,g.prefix+String(g.start+i).padStart(g.digits,"0")])));
   }
  }
  assert.equal(f.h.query({type:"asset.list"}).assets.length,6);
  assert.deepEqual(lib.exportState(),portable);
 }
 const before=second.h.exportState();
 const a=first.h.query({type:"asset.list"}).assets.find(x=>networkFamily(x)==="switch-simple");
 applied(first.send("asset.field",a.id,{key:"reference",value:"MODIFICATION-LOCALE"}));
 assert.deepEqual(second.h.exportState(),before);
 assert.deepEqual(library.exportState(),portable);
});

test("V1.0.1 : les capacités intrinsèques sont fixées par la famille, DHCP et Helper systématiques sur L3 et routeur",()=>{
 const f=fixture();
 for(const family of ["switch-simple","switch-l2","switch-l3","router","box","wifi"]){
  const legacy=profile(family);
  if(["switch-l3","router"].includes(family))legacy.networkCapabilities=legacy.networkCapabilities.filter(c=>!["ip-helper","dhcp-server"].includes(c));
  if(family==="wifi")legacy.portGroups[0].type="ethernet-fibre";
  const canonical=canonicalModelProfile(legacy),base=canonicalModelProfile(profile(family));
  assert.deepEqual(canonical.networkCapabilities,base.networkCapabilities);
  assert.equal(modelNeedsConformity(canonical),false);
  if(["switch-l3","router","wifi"].includes(family))assert.equal(modelNeedsConformity(legacy),true);
  const a=f.add(canonical,"Modèle "+family);
  if(["switch-l3","router"].includes(family)){
   assert.ok(a.dhcpServerConfig);assert.equal(a.dhcpServerConfig.enabled,false);
   assert.ok(a.ipHelperConfig);
  }
  if(family==="wifi")assert.deepEqual(a.ports.map(p=>[p.type,p.name]),[["ethernet-rj45","ETH01"],["wifi","RADIO01"]]);
  if(family==="box")assert.equal(a.boxConfig.internalCableIds.length,2);
 }
});

test("V1.0.1 : nombre de ports modifié directement, groupe conservé, actifs et connexions existants intacts",()=>{
 const f=fixture(),a=f.add(profile("switch-l2"),"Original"),id=a.profileId;
 const before=f.h.query({type:"asset.get",targetId:a.id}).asset;
 const p=f.h.query({type:"profile.list"}).profiles.find(p=>p.id===id);
 const first=p.portGroups[0];
 applied(f.send("profile.hardware",id,{groups:[{...first,count:24},group("ethernet-fibre","SFP",4)],poe:false}));
 const changed=f.h.query({type:"profile.list"}).profiles.find(p=>p.id===id);
 assert.equal(changed.portGroups[0].id,first.id);assert.equal(changed.portGroups[0].count,24);
 assert.equal(changed.portGroups[1].count,4);assert.equal(changed.poe,false);
 assert.deepEqual(f.h.query({type:"asset.get",targetId:a.id}).asset,before);
 const b=applied(f.send("asset.create","registry",{profileId:id,info:{name:"Nouveau"}})).asset;
 assert.equal(b.ports.length,28);assert.equal(b.poe,false);
 const snapshot=f.h.exportState();
 assert.equal(f.send("profile.hardware",id,{groups:[{...first,count:1}],poe:true}).status,"rejected");
 assert.deepEqual(f.h.exportState(),snapshot);
 assert.equal(f.send("profile.hardware",id,{groups:[{...first,count:2},group("ethernet-fibre",first.prefix,2)],poe:true}).status,"rejected");
 assert.deepEqual(f.h.exportState(),snapshot);
 applied(f.send("profile.hardware",id,{groups:[{...changed.portGroups[1],count:8}],poe:true}));
 const onlyFibre=applied(f.send("asset.create","registry",{profileId:id,info:{name:"Tout fibre"}})).asset;
 assert.equal(onlyFibre.ports.length,8);assert.ok(onlyFibre.ports.every(p=>p.type==="ethernet-fibre"));
 assert.equal(f.h.query({type:"asset.get",targetId:b.id}).asset.ports.length,28);
 const saved=f.h.exportState();assert.deepEqual(f.restore(saved).exportState(),saved);
});

test("V1.0.1 : édition de matériel portable sans interrupteurs de capacités, contrôle des compositions fixes",()=>{
 for(const family of ["switch-simple","switch-l2","switch-l3","router"]){
  const p=profile(family),{profile:materialized}=draftRegistry(p);
  const groups=materialized.portGroups.map(g=>g.type==="ethernet-rj45"?{...g,count:6}:g);
  if(!groups.some(g=>g.type==="ethernet-fibre"))groups.push(group("ethernet-fibre","SFP",2));
  const updated=editModelHardware(p,{groups,...(family.startsWith("switch")?{poe:true}:{})});
  assert.deepEqual(updated.networkCapabilities,canonicalModelProfile(p).networkCapabilities);
  assert.equal(updated.portGroups.find(g=>g.type==="ethernet-rj45").count,6);
 }
 assert.throws(()=>editModelHardware(profile("wifi"),{groups:[group("ethernet-fibre","LC",1),group("wifi","RADIO",1)]}));
 assert.throws(()=>editModelHardware(profile("box"),{groups:[]}));
});

test("V1.0.1 : les définitions historiques restent intactes et sont mises en conformité explicitement avant réutilisation",()=>{
 const f=fixture(),lib=createNetworkLibrary(),legacy=profile("wifi");
 legacy.portGroups[0].type="ethernet-fibre";
 const e=lib.putProfile(legacy),snapshot=lib.exportState();
 const parc=createLibraryParc({parc:createParc({assembly:f.h,can:()=>true,commandId:f.commandId}),assembly:f.h,library:lib,commandId:f.commandId,enforceModelPolicy:true});
 const choice="library:profile:"+e.id;
 assert.equal(parc.create(choice,"Refus").code,"legacy_model");
 assert.deepEqual(lib.exportState(),snapshot);
 assert.equal(f.h.query({type:"asset.list"}).assets.length,0);
 lib.putProfile(canonicalModelProfile(e.profile),e.id);
 const a=applied(parc.create(choice,"Borne conforme")).asset;
 assert.deepEqual(a.ports.map(p=>p.type),["ethernet-rj45","wifi"]);
});

test("V1.0.2 : bibliothèque unique, création directe des trois catégories de switch, PoE propre à chaque actif",()=>{
 const f=fixture(),library=createNetworkLibrary();
 const archived=library.putAsset({profile:profile("switch-l2"),info:{name:"Ancien modèle commercial",manufacturer:"Archive"}});
 const snapshot=library.exportState();
 const parc=createLibraryParc({parc:createParc({assembly:f.h,can:()=>true,commandId:f.commandId}),assembly:f.h,library,commandId:f.commandId,singleLibrary:true,enforceModelPolicy:true});
 assert.equal(parc.creationProfiles().length,6);
 assert.ok(!parc.saveAssetModel);
 assert.equal(parc.creationDefinition("library:asset:"+archived.id),null);
 for(const family of ["switch-simple","switch-l2","switch-l3"]){
  const key="library:profile:builtin:"+family,p=parc.creationDefinition(key),{profile:materialized}=draftRegistry(p);
  for(const poe of [true,false]){
   const groups=materialized.portGroups.map(g=>g.type==="ethernet-rj45"?{...g,count:6}:g);
   const asset=applied(parc.createFromProfile(key,{hardware:{groups,poe},info:{name:family+" "+poe,manufacturer:"Constructeur",model:"Modèle",serialNumber:family+"-"+poe,reservable:true}})).asset;
   assert.equal(networkFamily(asset),family);
   assert.equal(asset.poe,poe);
   assert.equal(asset.ports.filter(q=>q.type==="ethernet-rj45").length,6);
   assert.equal(parc.detail(asset.id).asset.poe,poe);
   assert.equal(asset.manufacturer,"Constructeur");
   assert.equal(asset.model,"Modèle");
   assert.equal(asset.serialNumber,family+"-"+poe);
   assert.equal(asset.reservable,true);
   assert.deepEqual(parc.creationDefinition(key),p);
  }
 }
 assert.equal(f.h.query({type:"asset.list"}).assets.length,6);
 assert.deepEqual(library.exportState(),snapshot);
 assert.equal(parc.create("library:asset:"+archived.id,"Interdit").status,"rejected");
});

test("V1.0.2 : création directe depuis profil personnalisé, valeurs, emplacement et réutilisation indépendante",()=>{
 const library=createNetworkLibrary();
 const p=editNetworkProfile(profile("switch-l2"),"field.add",{field:{key:"debit",label:"Débit",type:"number",unit:"Gb/s"}});
 const entry=library.putProfile(p),key="library:profile:"+entry.id,saved=library.exportState();
 for(const f of [fixture(),fixture()]){
  const parc=createLibraryParc({parc:createParc({assembly:f.h,can:()=>true,commandId:f.commandId}),assembly:f.h,library,commandId:f.commandId,singleLibrary:true,enforceModelPolicy:true});
  const place=applied(f.send("place.create","registry",{name:"Salle réseau",parentId:null})).place;
  const {profile:materialized}=draftRegistry(parc.creationDefinition(key));
  const groups=[...materialized.portGroups,group("ethernet-fibre","SFP",2),group("db9","CONSOLE",1)];
  const before=f.h.exportState();
  assert.equal(parc.createFromProfile(key,{hardware:{groups,poe:true},info:{name:"Refus"},values:{debit:0},placeId:"absent"}).status,"rejected");
  assert.deepEqual(f.h.exportState(),before);
  const a=applied(parc.createFromProfile(key,{hardware:{groups,poe:true},info:{name:"SW",manufacturer:"Cisco",model:"Exemple",serialNumber:"SN",status:"En stock",reservable:true},values:{debit:0},placeId:place.id})).asset;
  assert.equal(a.placeId,place.id);assert.equal(a.values.debit,0);assert.equal(a.status,"En stock");
  assert.equal(a.ports.filter(q=>q.type==="db9").length,1);
  assert.equal(a.ports.filter(q=>q.type==="ethernet-fibre").length,2);
  assert.equal(a.poe,true);assert.equal(a.serialNumber,"SN");
  assert.deepEqual(library.exportState(),saved);
  const local=parc.creationDefinition(a.profileId);assert.equal(local.poe,true);
  const b=applied(parc.createFromProfile(a.profileId,{info:{name:"SW2"},values:{debit:4}})).asset;
  assert.equal(a.profileId,b.profileId);assert.equal(b.values.debit,4);
  const persisted=f.h.exportState();assert.deepEqual(f.restore(persisted).exportState(),persisted);
 }
});

test("V1.0.2 : routeur, Box et borne créés directement, compositions fixes, fonctions intrinsèques et droits",()=>{
 const f=fixture(),library=createNetworkLibrary();
 const parc=createLibraryParc({parc:createParc({assembly:f.h,can:()=>true,commandId:f.commandId}),assembly:f.h,library,commandId:f.commandId,singleLibrary:true,enforceModelPolicy:true});
 for(const family of ["router","box","wifi"]){
  const key="library:profile:builtin:"+family,p=parc.creationDefinition(key);
  const {profile:materialized}=family==="box"?{profile:p}:draftRegistry(p);
  const hardware=family==="router"?{groups:materialized.portGroups.map(g=>({...g,count:6}))}:null;
  const a=applied(parc.createFromProfile(key,{hardware,info:{name:family,manufacturer:"Marque",model:"Référence",serialNumber:"N-"+family}})).asset;
  assert.equal(a.model,"Référence");assert.equal(a.serialNumber,"N-"+family);
  if(family==="router"){assert.equal(a.ports.length,6);assert.ok(a.dhcpServerConfig&&!a.dhcpServerConfig.enabled&&a.ipHelperConfig);}
  if(family==="box")assert.equal(a.boxConfig.internalCableIds.length,2);
  if(family==="wifi")assert.deepEqual(a.ports.map(q=>q.type),["ethernet-rj45","wifi"]);
  if(family!=="router")assert.equal(parc.createFromProfile(key,{hardware:{groups:[]},info:{name:"Refus"}}).status,"rejected");
 }
 const denied=createLibraryParc({parc:createParc({assembly:f.h,can:type=>type==="asset.library.create",commandId:f.commandId}),assembly:f.h,library,singleLibrary:true});
 assert.equal(denied.creationDefinition("library:profile:builtin:switch-l2"),null);
 assert.equal(denied.createFromProfile("library:profile:builtin:switch-l2",{info:{name:"Interdit"}}).code,"forbidden");
 assert.equal(f.h.query({type:"asset.list"}).assets.length,3);
});


test("V27-C07/C08/C09 : les compositions individuelles partagent le profil descriptif et ses champs",()=>{
 const f=fixture(),library=createNetworkLibrary();
 const parc=createLibraryParc({parc:createParc({assembly:f.h,can:()=>true,commandId:f.commandId}),assembly:f.h,library,commandId:f.commandId,singleLibrary:true,enforceModelPolicy:true});
 const key="library:profile:builtin:switch-l3";
 const base=parc.creationDefinition(key),{profile:materialized}=draftRegistry(base);
 const make=(name,count,poe)=>applied(parc.createFromProfile(key,{hardware:{groups:materialized.portGroups.map(g=>g.type==="ethernet-rj45"?{...g,count}:g),poe},info:{name}})).asset;
 const a=make("SW1",8,true),b=make("SW2",24,false);
 assert.equal(a.profileId,b.profileId);
 assert.equal(f.h.query({type:"profile.list"}).profiles.length,1);
 assert.equal(a.poe,true);assert.equal(b.poe,false);
 assert.equal(a.ports.filter(p=>p.type==="ethernet-rj45").length,8);
 assert.equal(b.ports.filter(p=>p.type==="ethernet-rj45").length,24);
 const field=applied(f.send("profile.field.add",a.profileId,{field:{key:"mesure",label:"Mesure",type:"number"}})).field;
 assert.equal(parc.detail(a.id).asset.values[field.key],null);
 assert.equal(parc.detail(b.id).asset.values[field.key],null);
 applied(parc.field(a.id,field.key,0));
 assert.equal(f.send("profile.field.remove",a.profileId,{key:field.key}).status,"rejected");
 assert.equal(f.send("profile.field.edit",a.profileId,{key:field.key,patch:{type:"text"}}).status,"rejected");
 const saved=f.h.exportState();assert.deepEqual(f.restore(saved).exportState(),saved);
});

test("V27-C10 : deux Box successives, y compris depuis le profil natif local",()=>{
 const f=fixture(),library=createNetworkLibrary();
 const parc=createLibraryParc({parc:createParc({assembly:f.h,can:()=>true,commandId:f.commandId}),assembly:f.h,library,commandId:f.commandId,singleLibrary:true,enforceModelPolicy:true});
 const a=applied(parc.createFromProfile("library:profile:builtin:box",{info:{name:"BOX01"}})).asset;
 const local=f.h.query({type:"profile.list"}).profiles.find(p=>p.id===a.profileId);
 assert.equal(modelNeedsConformity(local),false);
 const choices=parc.creationProfiles().filter(p=>networkFamily(p)==="box"||p.id===local.id||p.id==="library:profile:builtin:box");
 assert.equal(choices.length,1,JSON.stringify(choices));
 assert.equal(choices[0].name,"Box Internet");
 const b=applied(parc.createFromProfile(local.id,{info:{name:"BOX02"}})).asset;
 assert.equal(a.profileId,b.profileId);assert.notEqual(a.id,b.id);
 assert.equal(a.boxConfig.internalCableIds.length,2);assert.equal(b.boxConfig.internalCableIds.length,2);
});

test("V27-C14/C21 : DHCP de gestion initial et IPv4/CIDR réels sans action de la console",()=>{
 const f=fixture(),parc=createParc({assembly:f.h,can:()=>true,commandId:f.commandId});
 for(const family of ["switch-l2","switch-l3","wifi"]){
  const a=f.add(profile(family),family);
  const mg=parc.detail(a.id).asset.managementConfig;
  assert.match(mg.address,/^169\.254\./);assert.equal(mg.prefix,16);
  assert.equal(mg.gateway,null);assert.deepEqual(mg.dns,[]);assert.equal(mg.lease,null);
  assert.equal(parc.rows().find(r=>r.id===a.id).ipv4,mg.address+"/16");
 }
 const unmanaged=f.add(profile("switch-simple"),"SW0");
 assert.equal(parc.rows().find(r=>r.id===unmanaged.id).ipv4,"Sans objet");
 const stored=f.add(profile("switch-l3"),"STOCK",{info:{name:"STOCK",status:"En stock"}});
 assert.equal(parc.detail(stored.id).asset.managementConfig.address,null);
 assert.equal(parc.rows().find(r=>r.id===stored.id).ipv4,"Non attribuée");
 const saved=f.h.exportState();assert.deepEqual(f.restore(saved).exportState(),saved);
});

test("V27-C16/C17 : infrastructure permanente seule, façade et reprise du parc",()=>{
 const f=fixture(),cabling=createCablingAdapter(f.h,f.commandId);
 const room=applied(f.send("place.create","registry",{name:"Salle 101",parentId:null})).place;
 const rack=applied(f.send("place.create","registry",{name:"Baie 01",parentId:null})).place;
 const outlet=success(cabling.createWallOutlet({name:"B12",location:room.name})).outlet;
 const panel=success(cabling.createPanel({name:"P1",placeId:rack.id,count:12,start:1,prefix:""})).panel;
 const fixed=success(cabling.connectNewCable(outlet.ports[0].back.id,panel.ports[11].back.id));
 assert.equal(f.h.query({type:"asset.list"}).assets.length,0);
 assert.ok(cabling.explorePhysicalPath(outlet.ports[0].front.id,panel.ports[11].front.id).connected);
 assert.equal(cabling.movePanelToPlace(panel.id,room.id).success,false);
 const saved=f.h.exportState();assert.deepEqual(f.restore(saved).exportState(),saved);
 const restored=createCablingAdapter(f.h,f.commandId);
 assert.ok(restored.explorePhysicalPath(outlet.ports[0].front.id,panel.ports[11].front.id).connected);
 assert.ok(restored.listCables().some(c=>c.id===fixed.cableId));
});


test("V1.0.4 F01 : un profil local modifié est l'unique choix et reste la source des nouvelles créations",()=>{
 const f=fixture(),library=createNetworkLibrary();
 const parc=createLibraryParc({parc:createParc({assembly:f.h,can:()=>true,commandId:f.commandId}),assembly:f.h,library,commandId:f.commandId,singleLibrary:true,enforceModelPolicy:true});
 const key="library:profile:builtin:switch-l2";
 const a=applied(parc.createFromProfile(key,{info:{name:"SW08"}})).asset;
 const field=applied(f.send("profile.field.add",a.profileId,{field:{label:"Référence constructeur",type:"text"}})).field;
 assert.equal(parc.creationProfiles().filter(p=>networkFamily(p)==="switch-l2").length,1);
 assert.equal(parc.creationProfiles().find(p=>networkFamily(p)==="switch-l2").id,a.profileId);
 assert.equal(parc.creationDefinition(key).fields[0].key,field.key);
 const b=applied(parc.createFromProfile(a.profileId,{info:{name:"SW24"},values:{[field.key]:"ABC"}})).asset;
 assert.equal(b.profileId,a.profileId);assert.equal(parc.detail(a.id).asset.values[field.key],null);assert.equal(parc.detail(b.id).asset.values[field.key],"ABC");
 const c=applied(parc.createFromProfile(key,{info:{name:"SW03"}})).asset;assert.equal(c.profileId,a.profileId);
 assert.equal(f.h.query({type:"profile.list"}).profiles.length,1);
});
test("V1.0.4 E02 : prise liée au lieu structuré, ancienne chaîne préservée et sauvegarde réversible",()=>{
 const f=fixture(),cabling=createCablingAdapter(f.h,f.commandId);
 const building=applied(f.send("place.create","registry",{name:"Bâtiment A"})).place;
 const room=applied(f.send("place.create","registry",{name:"Salle 101",parentId:building.id})).place;
 const outlet=success(cabling.createWallOutlet({name:"B12",placeId:room.id,location:"Valeur ignorée"})).outlet;
 assert.equal(outlet.placeId,room.id);assert.equal(outlet.location,"Bâtiment A / Salle 101");
 assert.equal(cabling.createWallOutlet({name:"B12",placeId:room.id,location:"Autre"}).success,false);
 assert.equal(cabling.createWallOutlet({name:"B13",placeId:"place-absent",location:"Autre"}).success,false);
 const legacy=success(cabling.createWallOutlet({name:"Ancienne",location:"Ancien lieu"})).outlet;assert.equal(legacy.placeId,undefined);
 const saved=f.h.exportState();assert.deepEqual(f.restore(saved).exportState(),saved);
});


test("V1.0.5 G04 : création routeur, quatre clients DHCP indépendants avec APIPA initiale",()=>{
 const f=fixture(),a=f.add(profile("router"),"RT01");
 const ports=f.h.query({type:"network.interfaces",targetId:a.id}).interfaces.filter(p=>a.routerConfig.interfaces[p.id]);
 assert.equal(ports.length,4);
 for(const p of ports){assert.equal(p.ipv4.mode,"dhcp");assert.match(p.ipv4.address,/^169\.254\./);assert.equal(p.ipv4.prefix,16);assert.equal(p.ipv4.gateway,null);assert.deepEqual(p.ipv4.dns,[]);}
 assert.equal(a.dhcpServerConfig.enabled,false);
 const parc=createParc({assembly:f.h,can:()=>true,commandId:f.commandId});assert.equal(parc.rows()[0].ipv4.match(/169\.254\.\d+\.\d+\/16/g)?.length,4);
 const saved=f.h.exportState();assert.deepEqual(f.restore(saved).exportState(),saved);
});
