import test from "node:test";
import assert from "node:assert/strict";
import {makeParcScenario,makeParcAssembly} from "../recette-convergence-fonctionnelle-v26/scenario.js";
import {createParc,categoryOf,sortRows,filterRows,displayValue,typedValue,generalColumns,categories,computerEnvironment} from "../src/parc-core-v1.js";
import {parcColumns} from "../src/parc-ui-v1.js";
function setup(options={}){
 const scenario=makeParcScenario(),assembly=makeParcAssembly(scenario);let seq=0;
 const commandId=()=> "test-parc-"+(++seq);
 const parc=createParc({assembly,commandId,can:()=>true,...options});
 const send=(type,targetId,params)=>assembly.dispatch({commandVersion:1,id:commandId(),type,targetId,params});
 return {scenario,assembly,parc,send};
}
const applied=r=>assert.equal(r.status,"applied",JSON.stringify(r));
const find=(p,name)=>p.rows().find(r=>r.name===name);
test("R01: catégories issues des profils réels",()=>{
 const {parc:p}=setup();
 for(const [category,name] of [["Ordinateurs","PC01"],["Ordinateurs","MOBILE01"],["Matériels réseau","SW01"],["Imprimantes","IMP01"],["Caméras IP","CAM01"]])assert.ok(p.rows(category).some(r=>r.name===name),category);
 assert.equal(p.rows().length,5);
 assert.equal(categoryOf({values:{type_ordinateur:"Tablette"}},{name:"Ordinateur"}),"Ordinateurs");
});
test("BK-R13 : les six types du profil Ordinateur déterminent le bureau",()=>{
 const {parc}=setup(),profile=parc.profiles().find(p=>p.name==="Ordinateur");
 const expected={"PC fixe":"windows","PC portable":"windows","Tout-en-un":"windows","Serveur":"windows-server","Smartphone":"android","Tablette":"android-tablet"};
 assert.deepEqual([...profile.fields.find(f=>f.key==="type_ordinateur").options].sort(),Object.keys(expected).sort());
 for(const [type,environment] of Object.entries(expected)){
  const asset={values:{type_ordinateur:type}};
  assert.equal(categoryOf(asset,profile),"Ordinateurs");
  assert.equal(computerEnvironment(asset,profile),environment);
 }
 assert.ok(!categories.includes("Smartphones"));
});
test("R02: colonnes, recherche et tri sans mutation",()=>{
 const {parc:p}=setup();
 assert.deepEqual(generalColumns.map(c=>c[0]),["name","type","manufacturer","model","serialNumber","ipv4","place","users","status"]);
 assert.deepEqual(parcColumns(null,p.profiles()),generalColumns);
 assert.ok(parcColumns("Ordinateurs",p.profiles().filter(x=>x.name==="Ordinateur")).length>=9);
 assert.equal(filterRows(p.rows(),"DEMO-001")[0].name,"PC01");
 const rows=[{x:10},{x:0},{x:null},{x:2}];
 assert.deepEqual(sortRows(rows,"x").map(r=>r.x),[0,2,10,null]);
 assert.deepEqual(sortRows(rows,"x",-1).map(r=>r.x),[10,2,0,null]);
 assert.equal(rows[0].x,10);
 assert.deepEqual(sortRows([{x:"2026-12-01"},{x:"2026-02-01"}],"x").map(r=>r.x),["2026-02-01","2026-12-01"]);
 assert.equal(displayValue(false),"Non");assert.equal(displayValue(0),"0");assert.equal(displayValue(null),"");
});
test("R03/R04: création minimale et modification natives, permission refusée",()=>{
 const {parc:p,assembly}=setup();const profile=p.profiles().find(x=>x.name==="Ordinateur");
 const created=p.create(profile.id,"PC99");applied(created);const id=created.result.asset.id;
 assert.equal(p.detail(id).asset.name,"PC99");
 applied(p.update(id,{name:"PC98",serialNumber:"S-98"}));
 assert.equal(p.detail(id).asset.serialNumber,"S-98");
 const before=assembly.getSnapshot();
 assert.equal(p.update(id,{name:""}).status,"rejected");
 assert.deepEqual(assembly.getSnapshot(),before);
 const denied=createParc({assembly,can:()=>false,commandId:()=>"denied"});
 assert.equal(denied.update(id,{name:"Interdit"}).status,"rejected");
 assert.equal(p.detail(id).asset.name,"PC98");
});
test("R03/R06: champs typés, valeurs null, zéro et false",()=>{
 const {parc:p,send}=setup();const profile=p.profiles().find(x=>x.name==="Ordinateur"),id=find(p,"PC01").id;
 for(const [type,label,value] of [["number","Mesure test",0],["boolean","Option test",false]]){
  applied(send("profile.field.add",profile.id,{field:{label,type}}));
  const field=p.profiles().find(x=>x.id===profile.id).fields.find(f=>f.label===label);
  applied(p.field(id,field.key,typedValue(field,String(value))));
  assert.equal(p.detail(id).asset.values[field.key],value);
  applied(p.field(id,field.key,typedValue(field,"")));assert.equal(p.detail(id).asset.values[field.key],null);
 }
});
test("R05: refus de suppression câblée puis retrait après débranchement",()=>{
 const {parc:p,send}=setup(),id=find(p,"PC01").id;
 const cable=p.detail(id).cables[0];assert.ok(cable);
 assert.equal(p.remove(id).status,"rejected");assert.ok(p.detail(id));
 for(const end of [0,1])applied(send("cable.detach",cable.id,{end}));
 applied(p.remove(id));assert.equal(p.detail(id),null);
});
test("R06: garanties calendaires et protection du catalogue",()=>{
 const {parc:p}=setup(),id=find(p,"IMP01").id;
 applied(p.addWarranty("Garantie test"));
 const type=p.warrantyTypes().find(t=>t.name==="Garantie test");
 applied(p.warranty(id,{purchaseDate:"2026-01-31",warrantyMonths:1,warrantyTypeId:type.id}));
 assert.equal(p.detail(id).warrantyEnd,"2026-02-28");
 assert.equal(p.removeWarranty(type.id).status,"rejected");
 applied(p.warranty(id,{purchaseDate:null,warrantyMonths:0,warrantyTypeId:null}));
 assert.equal(p.detail(id).asset.warrantyMonths,0);
 applied(p.removeWarranty(type.id));
});
test("R06: isolation et restauration du registre",()=>{
 const {parc:p,assembly,scenario}=setup(),other=makeParcAssembly(scenario);
 const id=find(p,"PC01").id;applied(p.update(id,{name:"PC modifié"}));
 const restored=createParc({assembly:makeParcAssembly(scenario,assembly.exportState())});
 assert.equal(restored.detail(id).asset.name,"PC modifié");
 assert.equal(createParc({assembly:other}).detail(id).asset.name,"PC01");
});
test("R02/R03: associations multiples via adaptateur injecté",()=>{
 const people=[{id:"u1",firstName:"Julie",lastName:"Martin"},{id:"u2",firstName:"Paul",lastName:"Bernard"}];
 const {parc:p}=setup({users:{listForAsset:()=>people}});
 const id=find(p,"PC01").id;
 assert.deepEqual(p.detail(id).users,people);assert.deepEqual(find(p,"PC01").users,["Julie Martin","Paul Bernard"]);
});
