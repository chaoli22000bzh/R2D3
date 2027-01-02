import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {open} from './canon-fixture.mjs';
import {park} from './brother-park.mjs';
import {cases,series} from './brother-series.mjs';
import {defaults,profiles,reconcile,toWindows,validSettings,sizes} from '../src/brother-driver.js';
import {restoreSpool} from '../src/windows-spool-v1.js';

const jobs=raw=>Object.values(raw.assembly.modules.windowsSpool.pcs)[0].jobs;
for(const key of cases)test('R21 / '+key,t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const {final,trace}=series(key,t.mock.timers);
 const [first,second]=jobs(final);
 const {options:o}=first;
 const proof=trace.entries.map(e=>e.r2?.detail033).filter(d=>d?.jobId===1);
 assert.ok(proof.length>=2);
 for(const d of proof){
  assert.equal(d.requestedMode,o.mode);
  assert.equal(d.modeOrigin,o.origin);
  for(const k of ['contentMode','preferenceMode','protected','duplex'])assert.equal(d[k],o[k]);
  if(d.after?.status!=='printed')assert.ok(!('actualMode' in d));
 }
 assert.equal(o.mode,key==='test'?'mono':['explicit-color','r19'].includes(key)?'color':'auto');
 assert.equal(o.contentMode,key==='driver-mono'?'mono':['unknown','test'].includes(key)?null:'color');
 assert.equal(o.origin,key==='test'?'test':['job-auto','r19','explicit-color'].includes(key)?'job':'driver');
 assert.equal(o.preferenceMode,key==='job-auto'?'mono':'auto');
 assert.equal(o.protected,key.startsWith('protected'));
 if(key==='unknown'){
  assert.equal(first.status,'blocked');
  assert.equal(first.receipt,null);
  assert.ok(Object.values(final.assembly.modules.print).every(p=>!p.jobs.length));
 }else if(key==='r19'){
  assert.equal(first.status,'cancelled');
  assert.equal(second.status,'printed');
  assert.equal(second.options.mode,'mono');
 }else{
  const r=first.receipt,native=final.assembly.modules.print[r.printerId].jobs.find(j=>j.id===r.nativeId);
  assert.equal(native.printMode,['test','driver-mono'].includes(key)?'mono':'color');
  const held=['protected-held','protected-released'].includes(key);
  assert.equal(first.status,held?'transferred':'printed');
  assert.equal(!!r.completed,!held);
  if(!o.protected)assert.equal(proof.at(-1).actualMode,native.printMode);
  else if(key!=='protected-held'){
   const d=trace.entries.at(-1).r2.detail295;
   assert.equal(d.released,true);
   assert.equal(d.status,held?'en_attente':'imprime');
  }
 }
});

test('B3 / bacs et supports sur les deux profils',()=>{
 for(const profile of profiles)for(const paper of Object.keys(sizes))for(const media of profile.types)
 for(const first of ['Bac1','Sélection automatique','Bac MU'])for(const other of ['Bac1','Comme la première page','Bac MU']){
  const d=reconcile({...defaults(profile),paper,media,first,other,duplex:'Recto verso'},profile);
  assert.ok(validSettings(d,profile));
  assert.equal(d.media.startsWith('Env'),paper.startsWith('Enveloppe'));
  if(paper.startsWith('Enveloppe')){
   assert.equal(d.first,'Bac MU');
   assert.ok(['Bac MU','Comme la première page'].includes(d.other));
   assert.equal(d.duplex,'Aucun');
  }
 }
});

test('R18 / préférences, document modifié, reprise autonome et reçu contradictoire',t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const env=park(),{pc}=env,h=open(env);
 const win=(action,p)=>h.send('winprint.'+action,{id:1,...p},pc);
 const device=defaults(profiles[0]);
 win('preferences',{prefs:toWindows(device)});
 win('pause',{paused:true});
 for(const version of [1,2]){
  win('document',{name:'B.bin',pages:1,contentMode:'mono',source:{letter:'E:',spaceId:'usb-1',version}});
 }
 win('preferences',{prefs:toWindows({...device,mode:'Mono'})});
 const next=open({...env,raw:h.save()});
 next.send('winprint.pause',{id:1,paused:false},pc);
 for(let i=0;i<3;i++)t.mock.timers.tick(2200);
 const raw=next.save(),[j,k]=jobs(raw);
 assert.equal(j.status,'printed');
 assert.equal(j.options.mode,'auto');
 assert.equal(j.options.contentMode,'color');
 assert.equal(k.options.contentMode,null);
 assert.equal(k.status,'blocked');
 const m=raw.assembly.modules;
 const restore=()=>restoreSpool(m.windowsSpool,m.windowsPrinters,{getAsset:()=>true},m.print);
 restore();
 j.options.contentMode='mono';
 assert.throws(restore);
 j.options.contentMode='color';
 j.options.preferenceMode='mono';
 assert.throws(restore);
 j.options.mode='color';
 delete j.settings;delete j.options.preferenceMode;delete j.options.contentMode;
 restore();
});

test('B2 / refus des secrets persistés et des paramètres hors profil',()=>{
 const profile=profiles[1],d=defaults(profile);
 for(const invalid of [{pin:'0001'},{mode:'Auto'},{mode:'Couleur'},{media:'Enveloppes'},{copies:0},{other:'Bac2'}])
  assert.equal(validSettings({...d,...invalid},profile),false);
});

const fixtureFile=k=>JSON.parse(readFileSync(new URL('./fixtures/brother-r21/r19-resubmit-mono/'+k+'.json',import.meta.url)));
test('R19 / le même original couleur est réimprimé explicitement en Mono',()=>{
 const initial=fixtureFile('initial'),final=fixtureFile('final'),trace=fixtureFile('trace');
 const restored=open({raw:final}).save();
 assert.deepEqual(restored.pedagogicalTrace.entries,trace.entries);
 const m=restored.assembly.modules;
 assert.deepEqual(m.windowsSpool,final.assembly.modules.windowsSpool);
 const [first,second]=jobs(restored);
 const ref=initial.assembly.modules.storage.spaces[0].printSources[0].documentRef;
 assert.ok(ref);
 assert.equal(first.status,'cancelled');
 assert.equal(first.receipt,null);
 assert.notEqual(first.jobId,second.jobId);
 assert.equal(first.id,second.id);
 assert.equal(second.status,'printed');
 const r=second.receipt;
 assert.ok(r.completed);
 const asset=m.registry.assets.find(a=>a.id===r.printerId);
 assert.equal(asset.printerConsumables.magenta,0);
 assert.ok(asset.printerConsumables.toner>0);
 const native=m.print[r.printerId].jobs;
 assert.equal(native.length,1);
 assert.equal(native[0].id,r.nativeId);
 assert.equal(native[0].status,'imprime');
 assert.equal(native[0].printMode,'mono');
 const pc=native[0].sourceAssetId;
 assert.deepEqual(m.windowsPrinters[pc].devices,initial.assembly.modules.windowsPrinters[pc].devices);
 const evidence=trace.entries.map(e=>e.r2?.detail033).filter(Boolean);
 assert.ok(evidence.some(d=>d.jobId===first.jobId&&d.after?.reason==='color_toner_empty'));
 assert.ok(evidence.some(d=>d.scope==='individual'&&d.action==='cancel'&&d.after[0].jobId===first.jobId));
 for(const [j,mode] of [[first,'color'],[second,'mono']]){
  assert.equal(j.options.documentRef,ref);
  assert.equal(j.options.contentMode,'color');
  assert.equal(j.options.origin,'job');
  assert.equal(j.options.mode,mode);
  const chain=evidence.filter(d=>d.jobId===j.jobId);
  assert.equal(chain.length,3);
  for(const d of chain){
   assert.equal(d.documentRef,ref);
   assert.equal(d.preferenceMode,'auto');
   assert.equal(d.requestedMode,mode);
   assert.equal(d.contentMode,'color');
   assert.equal(d.modeOrigin,'job');
   assert.equal(d.device.assetId,r.printerId);
   if(d.after.status==='printed')assert.equal(d.actualMode,'mono');
   else assert.ok(!Object.hasOwn(d,'actualMode'));
  }
 }
});

test('R21 / version opaque vérifiée, indépendante des noms, absente si périmée ou ambiguë',()=>{
 const raw=fixtureFile('initial'),space=raw.assembly.modules.storage.spaces[0];
 const {name,version,documentRef}=space.printSources[0];
 const pc={id:Object.keys(raw.assembly.modules.windowsPrinters)[0]};
 const send=source=>open({raw,pc}).send('winprint.document',{
  id:1,name,pages:1,mode:'mono',documentRef,source:{letter:'E:',spaceId:space.id,version,documentRef,...source}
 },pc).detail033;
 assert.equal(send({}).documentRef,documentRef);
 for(const args of [{letter:'X:'},{version:2},{documentRef:'secret'},{spaceId:'inconnu'}]){
  const d=send(args);
  assert.equal(d.contentMode,null);
  assert.ok(!('documentRef' in d));
 }
 space.printSources.push({...space.printSources[0],name:'copie.bin'});
 assert.ok(!('documentRef' in send({})));
 space.printSources.pop();
 const next='dd352858-5177-4e27-ba41-59f9a930921d';
 Object.assign(space.printSources[0],{version:2,documentRef:next,inks:['#777777']});
 assert.ok(!('documentRef' in send({})));
 const changed=send({version:2,documentRef:next});
 assert.equal(changed.documentRef,next);
 assert.equal(changed.contentMode,'mono');
});
