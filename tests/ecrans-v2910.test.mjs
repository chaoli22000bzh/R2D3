import test from 'node:test';
import assert from 'node:assert/strict';
import {createProductFixture} from './fixtures/diagnostic-product-v29.mjs';
import {createFunctionalHost} from '../src/functional-host-v26.js';
import {createAssetRegistry,installScreenProfile} from '../src/asset-profiles.js';

test('P16 écran, conservation du poste, retrait, remplacement et nouvelle ouverture',async()=>{
 const fixture=createProductFixture();
 fixture.start();fixture.setActor('system-admin');
 const initial=fixture.exportPark(),config=fixture.config;
 fixture.bank.destroy();
 const registry=createAssetRegistry(initial.assembly.modules.registry);
 const {profile}=installScreenProfile(registry);
 const screen=registry.createAsset(profile.id,{name:'MONITEUR01'}).asset.id;
 initial.assembly.modules.registry=registry.exportState();
 const old=registry.listAssets()[0].id;
 initial.users.users.find(u=>u.id==='user-2').assetIds=[old];
 let saved;
 const launch=(state,can=()=>true)=>createFunctionalHost({...config,can,
  getContext:()=>({actorId:'user-1',provenance:'student'}),
  pedagogicalLaunch:{state,actorId:'user-1',supportLevel:1},
  pedagogicalDeposit:async({state})=>{saved=state;return {ok:true,depositId:'test',revision:1};}});
 const bank=launch(initial);
 try{
  assert.equal(bank.permits('users.associate',screen),true);
  assert.equal(bank.permits('users.associate',null),false);
  assert.equal(bank.permits('users.update',null),false);
  const set=ids=>bank.parc.setUsers(screen,ids).status;
  assert.equal(set(['user-1','user-1']),'rejected');
  assert.equal(set(['user-1']),'applied');
  assert.equal(set([]),'applied');
  assert.equal(set(['user-1']),'applied');
  assert.equal(set(['user-2']),'applied');
  assert.deepEqual(bank.parc.detail(screen).users.map(x=>x.id),['user-2']);
  assert.deepEqual(bank.users.getUser('user-2').assetIds,[old,screen]);
  assert.equal((await bank.submitPedagogicalWork()).ok,true);
 }finally{bank.destroy();}
 const resumed=launch(saved,a=>a!=='users.associate');
 try{
  assert.deepEqual(resumed.users.getUser('user-2').assetIds,[old,screen]);
  assert.equal(resumed.parc.setUsers(screen,[]).status,'rejected');
  assert.deepEqual(resumed.users.getUser('user-2').assetIds,[old,screen]);
 }finally{resumed.destroy();}
});
