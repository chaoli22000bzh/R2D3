import test from "node:test";
import assert from "node:assert/strict";
import {createAssetRegistry,warrantyEndDate} from "../src/asset-profiles.js";
import {createAssembly} from "../src/assembly-v1.js";
function fixture(){
 const r=createAssetRegistry(),profile=r.createProfile("Ordinateur").profile;
 const place=r.createPlace({name:"Salle 1"}).place;
 const asset=r.createAsset(profile.id,{name:"PC01"}).asset;
 r.moveAssetToPlace(asset.id,place.id);
 return {scenario:{format:"r2d3-assembly-scenario",schemaVersion:1,scenarioId:"a1",scenarioVersion:"1.0.0",registry:r.exportState()},profile,place,asset};
}
const cmd=(id,type,targetId,params,expectedRevision)=>({commandVersion:1,id,type,targetId,params,expectedRevision});
test("A1 - isolation, scénario et projections défensives",()=>{
 const {scenario,asset}=fixture(),a=createAssembly({scenario}),b=createAssembly({scenario});
 scenario.registry.assets[0].name="Altéré";
 a.getSnapshot().registry.assets[0].name="Altéré";
 a.query({type:"asset.get",targetId:asset.id}).asset.name="Altéré";
 assert.equal(a.query({type:"asset.get",targetId:asset.id}).asset.name,"PC01");
 assert.equal(a.dispatch(cmd("1","asset.update",asset.id,{info:{name:"PC02"}},0)).status,"applied");
 assert.equal(b.query({type:"asset.get",targetId:asset.id}).asset.name,"PC01");
});
test("A1 - cycle de vie, révisions et abonnements partagés",()=>{
 const {scenario,profile,place}=fixture(),a=createAssembly({scenario}),left=[],right=[];
 const unsubscribe=a.subscribe(e=>left.push(e));
 a.subscribe(e=>right.push(e));
 a.subscribe(()=>{throw Error("UI");});
 const created=a.dispatch(cmd("1","asset.create","registry",{profileId:profile.id,info:{name:"PC02"}},0));
 assert.equal(created.status,"applied");
 const target=created.result.asset.id;
 assert.equal(a.dispatch(cmd("2","asset.move",target,{placeId:place.id},1)).status,"applied");
 assert.deepEqual(left,right);
 assert.equal(a.query({type:"asset.get",targetId:target}).asset.placeId,place.id);
 unsubscribe();
 assert.equal(a.dispatch(cmd("3","asset.remove",target,{},2)).status,"applied");
 assert.equal(left.length,2);assert.equal(right.length,3);
 assert.equal(a.query({type:"asset.get",targetId:target}).code,"not_found");
});
test("A1 - refus et doublon sans mutation, no-op sans notification",()=>{
 const {scenario,asset,place}=fixture(),a=createAssembly({scenario}),events=[];
 a.subscribe(e=>events.push(e));
 const before=a.exportState();
 assert.equal(a.dispatch(cmd("bad","asset.move",asset.id,{placeId:"absent"},0)).status,"rejected");
 assert.equal(a.dispatch(cmd("bad","asset.remove",asset.id,{},1)).code,"revision_conflict");
 assert.deepEqual(a.exportState(),before);
 const same=a.dispatch(cmd("1","asset.move",asset.id,{placeId:place.id},0));
 assert.equal(same.status,"applied");assert.equal(same.changed,false);
 assert.equal(a.dispatch(cmd("1","asset.remove",asset.id,{},0)).code,"duplicate_command");
 assert.equal(events.length,0);
});
test("A1 - réentrance refusée, notification après mutation",()=>{
 const {scenario,asset}=fixture(),a=createAssembly({scenario});
 let nested,name;
 a.subscribe(()=>{name=a.query({type:"asset.get",targetId:asset.id}).asset.name;
 nested=a.dispatch(cmd("2","asset.remove",asset.id,{},1));});
 a.dispatch(cmd("1","asset.update",asset.id,{info:{name:"PC02"}},0));
 assert.equal(name,"PC02");assert.equal(nested.code,"command_busy");
});
test("A1 - export restaurable, compteurs et déduplication",()=>{
 const {scenario,asset,profile}=fixture(),a=createAssembly({scenario});
 a.dispatch(cmd("1","asset.update",asset.id,{info:{name:"PC02"}},0));
 const saved=a.exportState(),b=createAssembly({scenario,savedState:saved});
 assert.deepEqual(b.exportState(),saved);
 assert.equal(b.dispatch(cmd("1","asset.remove",asset.id,{},1)).code,"duplicate_command");
 const next=b.dispatch(cmd("2","asset.create","registry",{profileId:profile.id,info:{name:"PC03"}},1));
 assert.equal(next.result.asset.id,"asset-2");
 assert.equal(a.getSnapshot().registry.assets.length,1);
});
test("A1 - restauration incompatible sans altération de l'actif courant",()=>{
 const {scenario}=fixture(),a=createAssembly({scenario}),saved=a.exportState();
 for(const mutate of [s=>s.schemaVersion=3,s=>s.scenarioVersion="2",s=>s.modules.registry.nextAsset=1,
 s=>s.modules.registry.assets[0].profileId="absent",s=>s.appliedCommandIds=["x","x"]]){
  const invalid=structuredClone(saved);mutate(invalid);
  assert.throws(()=>createAssembly({scenario,savedState:invalid}));
  assert.deepEqual(a.exportState(),saved);
 }
});

test("R2-P1 - profils et valeurs via le coordinateur, protections et reprise",()=>{
 const {scenario,profile,asset}=fixture(),h=createAssembly({scenario});let n=0;
 const run=(type,targetId,params)=>h.dispatch(cmd("r2-"+(++n),type,targetId,params,h.getSnapshot().revision));
 const apply=(type,targetId,params)=>{const r=run(type,targetId,params);assert.equal(r.status,"applied",JSON.stringify(r));return r.result;};
 const field=apply("profile.field.add",profile.id,{field:{label:"Capacité",type:"number",unit:"Go"}}).field;
 assert.equal(h.query({type:"asset.get",targetId:asset.id}).asset.values[field.key],null);
 apply("asset.field",asset.id,{key:field.key,value:0});
 const before=h.exportState();
 assert.equal(run("profile.field.remove",profile.id,{key:field.key}).code,"field_in_use");
 assert.equal(run("profile.field.edit",profile.id,{key:field.key,patch:{type:"text"}}).code,"field_in_use");
 assert.deepEqual(h.exportState(),before);
 const bool=apply("profile.field.add",profile.id,{field:{label:"Actif",type:"boolean"}}).field;
 apply("asset.field",asset.id,{key:bool.key,value:false});
 apply("profile.field.move",profile.id,{key:bool.key,position:0});
 apply("asset.update",asset.id,{info:{serialNumber:"SN-01",reservable:true}});
 const copy=apply("profile.duplicate",profile.id,{name:"Copie"}).profile;
 apply("profile.rename",copy.id,{name:"Copie modifiée"});
 const empty=apply("profile.create","registry",{name:"Profil vide"}).profile;
 assert.equal(empty.fields.length,0);
 const saved=h.exportState(),restored=createAssembly({scenario,savedState:saved});
 assert.deepEqual(restored.exportState(),saved);
 const a=restored.query({type:"asset.get",targetId:asset.id}).asset;
 assert.equal(a.values[field.key],0);assert.equal(a.values[bool.key],false);
 assert.equal(a.serialNumber,"SN-01");assert.equal(a.reservable,true);
 assert.equal(createAssembly({scenario}).getSnapshot().registry.profiles.length,1);
 apply("asset.field",asset.id,{key:field.key,value:null});
 apply("profile.field.edit",profile.id,{key:field.key,patch:{type:"text"}});
 apply("profile.field.remove",profile.id,{key:field.key});
 assert.equal(Object.hasOwn(h.query({type:"asset.get",targetId:asset.id}).asset.values,field.key),false);
});

test("R2-P1 - garanties communes, catalogue indépendant, ancien JSON et restauration",()=>{
 const {scenario,asset}=fixture();
 delete scenario.registry.warrantyTypes;delete scenario.registry.nextWarrantyType;
 const h=createAssembly({scenario}),other=createAssembly({scenario});let n=0;
 const run=(type,targetId,params)=>h.dispatch(cmd("w-"+(++n),type,targetId,params,h.getSnapshot().revision));
 const apply=(type,targetId,params)=>{const r=run(type,targetId,params);assert.equal(r.status,"applied",JSON.stringify(r));return r.result;};
 assert.equal(h.query({type:"warranty.list"}).types.length,8);
 const t=apply("warranty.create","registry",{name:"Support spécial"}).warrantyType;
 apply("asset.warranty",asset.id,{info:{purchaseDate:"2024-01-31",warrantyMonths:1,warrantyTypeId:t.id}});
 assert.equal(warrantyEndDate("2024-01-31",1),"2024-02-29");
 assert.equal(warrantyEndDate("2025-01-31",1),"2025-02-28");
 assert.equal(warrantyEndDate("2024-02-29",12),"2025-02-28");
 const before=h.exportState();
 assert.equal(run("warranty.remove",t.id,{}).code,"warranty_type_in_use");
 assert.equal(run("asset.warranty",asset.id,{info:{purchaseDate:"2025-02-30"}}).status,"rejected");
 assert.equal(run("asset.warranty",asset.id,{info:{warrantyMonths:-1}}).status,"rejected");
 assert.deepEqual(h.exportState(),before);
 apply("warranty.rename",t.id,{name:"Support local"});
 const saved=h.exportState(),restored=createAssembly({scenario,savedState:saved});
 assert.deepEqual(restored.exportState(),saved);
 assert.equal(restored.query({type:"asset.get",targetId:asset.id}).asset.warrantyTypeId,t.id);
 assert.equal(other.query({type:"warranty.list"}).types.length,8);
 apply("asset.warranty",asset.id,{info:{warrantyTypeId:null}});
 apply("warranty.remove",t.id,{});
 const custom=structuredClone(scenario);custom.registry.warrantyTypes=[{id:"warranty-1",name:"Site"}];custom.registry.nextWarrantyType=2;
 assert.equal(createAssembly({scenario:custom}).query({type:"warranty.list"}).types.length,1);
});

test("R2-P1 - lieux hiérarchiques indépendants et déplacement via registre",()=>{
 const {scenario,place,asset}=fixture(),h=createAssembly({scenario});let n=0;
 const run=(type,targetId,params)=>h.dispatch(cmd("place-"+(++n),type,targetId,params,h.getSnapshot().revision));
 const r=run("place.create","registry",{name:"Baie 1",parentId:place.id});
 assert.equal(r.status,"applied");const child=r.result.place;
 assert.equal(child.parentId,place.id);
 assert.equal(run("asset.move",asset.id,{placeId:child.id}).status,"applied");
 assert.equal(h.query({type:"asset.get",targetId:asset.id}).asset.placeId,child.id);
 assert.equal(run("place.create","registry",{name:"Baie 1",parentId:place.id}).code,"duplicate_name");
 const saved=h.exportState(),restored=createAssembly({scenario,savedState:saved});
 assert.deepEqual(restored.exportState(),saved);
 assert.equal(createAssembly({scenario}).query({type:"place.list"}).places.length,1);
});
