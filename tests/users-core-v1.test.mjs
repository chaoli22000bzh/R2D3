import test from "node:test";
import assert from "node:assert/strict";
import {createUsers} from "../src/users-core-v1.js";
const a={engine:"identity-access",context:"domain-1",id:"a",login:"julie",label:"Julie domaine"},b={...a,context:"pc-1",label:"Julie locale"};
function fixture(){const assets=[{id:"pc",label:"PC01"},{id:"srv",label:"Serveur"}],accounts=[a,b],opened=[];const engine=createUsers({adapters:{listAssets:()=>assets,listAccounts:()=>accounts,openAgdlp:r=>opened.push(r)}});return {engine,assets,accounts,opened}}
const person={firstName:"Julie",lastName:"Martin"};
test("création, validation atomique, modification, absence de suppression",()=>{const {engine:e}=fixture();assert.throws(()=>e.addUser({firstName:"X"}));const id=e.addUser(person);assert.equal(e.getUser(id).active,true);const before=e.exportState();assert.throws(()=>e.updateUser(id,{email:"incorrect"}));assert.deepEqual(e.exportState(),before);e.updateUser(id,{email:"julie@example.test",phone:"0200000000",mobile:"0600000000"});assert.equal(e.getUser(id).email,"julie@example.test");assert.equal(e.deleteUser,undefined)});
test("services multiples, renommage et retrait sans perte",()=>{const {engine:e}=fixture();const s=e.addService("Support"),t=e.addService("Comptabilité");const id=e.addUser({...person,serviceIds:[s.id,t.id]});assert.throws(()=>e.removeService(s.id));assert.throws(()=>e.addService("support"));e.renameService(s.id,"Technique");assert.deepEqual(e.getUser(id).serviceIds,[s.id,t.id]);e.updateUser(id,{serviceIds:[]});e.removeService(s.id);assert.equal(e.listServices().length,1)});
test("relations plusieurs à plusieurs et éléments orphelins",()=>{const {engine:e}=fixture();const x=e.addUser({...person,assetIds:["pc","srv"]}),y=e.addUser({...person,assetIds:["pc"]}),z=e.addUser(person);assert.deepEqual(e.usersForAsset("pc").map(u=>u.id),[x,y]);assert.deepEqual(e.getUser(z).assetIds,[]);e.updateUser(x,{assetIds:["pc"]});assert.deepEqual(e.usersForAsset("srv"),[]);assert.throws(()=>e.updateUser(x,{assetIds:["absent"]}))});
test("homonymes qualifiés, recherche dynamique et filtres",()=>{const {engine:e,accounts}=fixture();const x=e.addUser({...person,accountRefs:[a,b]}),y=e.addUser({firstName:"Éric",lastName:"Durand"});assert.equal(e.getUser(x).accountRefs.length,2);assert.equal(e.listUsers({search:"julie"}).length,1);accounts[0]={...a,login:"jmartin"};assert.equal(e.listUsers({search:"jmartin"})[0].id,x);assert.equal(e.listUsers({search:"eric"})[0].id,y);e.setActive(x,false);assert.equal(e.listUsers({status:"active"}).length,1);assert.equal(e.listUsers({status:"inactive"})[0].id,x);assert.equal(e.listUsers().length,2)});
test("désactivation, réactivation, AGDLP sans écriture externe",()=>{const {engine:e,accounts,opened}=fixture();const s=e.addService("Support"),id=e.addUser({...person,serviceIds:[s.id],assetIds:["pc"],accountRefs:[a]});const before=e.getUser(id),external=structuredClone(accounts);e.setActive(id,false);assert.deepEqual(e.getUser(id),{...before,active:false});e.openAgdlp(a);assert.deepEqual(opened,[{engine:a.engine,context:a.context,id:a.id}]);e.setActive(id,true);assert.deepEqual(e.getUser(id),before);assert.deepEqual(accounts,external)});
test("références indisponibles préservées, retrait explicite",()=>{const {engine:e,assets,accounts}=fixture();const id=e.addUser({...person,assetIds:["pc"],accountRefs:[a]});assets.splice(0,1);accounts.splice(0,1);e.updateUser(id,{phone:"123"});assert.deepEqual(e.getUser(id).assetIds,["pc"]);assert.equal(e.getUser(id).accountRefs.length,1);assert.throws(()=>e.openAgdlp(a));e.updateUser(id,{assetIds:[],accountRefs:[]});assert.throws(()=>e.updateUser(id,{assetIds:["pc"]}))});
test("export JSON, restauration atomique, reset et isolation TP",()=>{const {engine:e}=fixture();const id=e.addUser({...person,accountRefs:[a]});const initial=e.exportState();const f=createUsers({initialState:initial});f.setActive(id,false);assert.equal(e.getUser(id).active,true);const state=JSON.parse(JSON.stringify(f.exportState()));const g=createUsers({savedState:state});assert.deepEqual(g.exportState(),state);assert.throws(()=>g.restore({...state,version:99}));assert.deepEqual(g.exportState(),state);f.reset();assert.deepEqual(f.exportState(),initial);g.restore(undefined);assert.equal(g.listUsers().length,0);assert.equal(JSON.stringify(initial).includes("login"),false)});


test("V27 : champ support unique, défaut Non, validation et persistance",()=>{
 const {engine:e}=fixture(),id=e.addUser(person),base=e.exportState();
 assert.equal(e.getUser(id).supportLevel,0);
 const old=structuredClone(base);delete old.users[0].supportLevel;
 assert.equal(createUsers({savedState:old}).getUser(id).supportLevel,0);
 for(const value of [1,2,0]){e.updateUser(id,{supportLevel:value});assert.equal(e.getUser(id).supportLevel,value);}
 e.updateUser(id,{supportLevel:2});
 e.updateUser(id,{phone:"123"});
 const saved=e.exportState();assert.equal(saved.users[0].supportLevel,2);
 for(const invalid of [-1,3,"2",null,undefined]){
  assert.throws(()=>e.updateUser(id,{supportLevel:invalid}),/Niveau/);
  assert.throws(()=>e.addUser({...person,supportLevel:invalid}),/Niveau/);
  assert.throws(()=>e.restore({...saved,users:[{...saved.users[0],supportLevel:invalid}]}),/Niveau/);
  assert.deepEqual(e.exportState(),saved);
 }
 assert.equal(createUsers({savedState:JSON.parse(JSON.stringify(saved))}).getUser(id).supportLevel,2);
 e.setActive(id,false);e.setActive(id,true);assert.equal(e.getUser(id).supportLevel,2);
 e.reset();assert.deepEqual(e.listUsers(),[]);
});
