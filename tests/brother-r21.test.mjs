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
