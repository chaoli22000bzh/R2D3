import test from 'node:test';
import assert from 'node:assert/strict';
import {createD3,priority} from '../src/d3-core-v1.js';
import {createD3Adapters,createD3ActorSource} from '../src/d3-adapters-v1.js';
import {createUsers} from '../src/users-core-v1.js';
function setup(options={}){let i=0;const users=createUsers();for(const [firstName,supportLevel] of [['Alice',1],['Basile',1],['Chloé',2],['Dorian',2]])users.addUser({firstName,lastName:'Recette',supportLevel});const actorSource=createD3ActorSource(users,[{id:'system-supervision',label:'Supervision'}]);const core=createD3({actorSource,authorize:()=>true,clock:()=>new Date(1700000000000+i++*1000).toISOString(),prioritySort:true,...options});const run=(action,p={},actorId='user-1',provenance='student')=>core.command(action,p,{actorId,provenance,step:'step1'});const create=(p={})=>run('create',{title:'Test',...p});return {core,run,create,users}}
function refuses(core,fn){const before=core.export();assert.throws(fn);assert.deepEqual(core.export(),before)}
test('priority matrix and missing factors',()=>{assert.deepEqual([1,2,3].map(u=>[1,2,3].map(i=>priority(u,i))),[[1,2,2],[2,2,3],[2,3,3]]);assert.equal(priority(null,1),null);assert.equal(priority(3,null),null)});
test('minimal creation and independent references, qualification and sorting',()=>{const {core,run,create}=setup();const a=create();const b=create({requester:'u',asset:'foreign',urgency:3,impact:3});const c=run('create',{title:'Alerte',source:'s5',asset:'sw'},'system-supervision');assert.equal(a.priority,null);assert.equal(c.requester,null);assert.equal(c.creator,'system-supervision');assert.equal(b.asset,'foreign');assert.deepEqual(core.list({sort:'priority'}).map(x=>x.id),[b.id,a.id,c.id]);run('qualify',{ticketId:a.id,urgency:3,impact:3});assert.equal(core.list({sort:'priority'})[0].id,a.id);assert.equal(core.list({sort:'newest'})[0].id,c.id);assert.equal(core.list({sort:'oldest'})[0].id,a.id)});
test('catalog stable reference and order',()=>{const {core,run,create}=setup();run('catalog.add',{kind:'category',label:'Réseau'});const id=core.observe().catalogs.category[0].id;create({category:id});run('catalog.rename',{kind:'category',id,label:'LAN'});assert.equal(core.observe().tickets[0].category,id);refuses(core,()=>run('catalog.remove',{kind:'category',id}));run('catalog.move',{kind:'source',id:'s6',index:0});assert.equal(core.observe().catalogs.source[0].id,'s6')});
test('assignment does not occupy; wait, resume and double treatment refusal',()=>{const {core,run,create}=setup();const a=create({assignee:'user-1'}),b=create({assignee:'user-1'});assert.equal(core.isBusy('user-1'),false);run('start',{ticketId:a.id});assert.equal(core.isBusy('user-1'),true);refuses(core,()=>run('start',{ticketId:b.id}));run('wait',{ticketId:a.id,reason:'Pièce'});assert.equal(core.isBusy('user-1'),false);run('start',{ticketId:b.id});refuses(core,()=>run('resume',{ticketId:a.id}));run('resolve',{ticketId:b.id});run('resume',{ticketId:a.id});assert.equal(core.isBusy('user-1'),true)});
test('successive N2 escalation, provenance, own note only',()=>{const {core,run,create}=setup();const t=create({assignee:'user-1'}),p={ticketId:t.id};run('start',p);run('note.add',{...p,text:'Diagnostic'});run('escalate',{...p,n2:'user-3'});assert.equal(core.isBusy('user-3'),true);assert.equal(core.isBusy('user-1'),false);run('note.add',{...p,text:'Réparation'},'user-3','simulated');const notes=core.observe().tickets[0].notes;refuses(core,()=>run('note.edit',{...p,noteId:notes[0].id,text:'Non'},'user-3'));refuses(core,()=>run('resolve',p,'user-3'));run('return',p,'user-3');run('note.edit',{...p,noteId:notes[0].id,text:'Diagnostic corrigé'});run('escalate',{...p,n2:'user-4'});run('return',p,'user-4');const x=core.observe().tickets[0];assert.equal(x.escalations.length,2);assert.equal(x.notes[1].provenance,'simulated');assert.ok(x.notes[0].modifiedAt)});
test('conditional closure and recurrence',()=>{let allowed=false;const {core,run,create}=setup({canClose:()=>allowed});const t=create({assignee:'user-1'}),p={ticketId:t.id};run('start',p);run('resolve',p);assert.equal(core.isBusy('user-1'),false);refuses(core,()=>run('close',p));run('reject',p,'system-supervision','simulated');run('resolve',p);allowed=true;run('close',p);refuses(core,()=>run('reject',p));assert.equal(create({previous:t.id}).previous,t.id)});
test('impossible optional and N2 finish controlled',()=>{const a=setup();const t=a.create({assignee:'user-1'});a.run('start',{ticketId:t.id});refuses(a.core,()=>a.run('impossible',{ticketId:t.id}));const b=setup({allowImpossible:true,allowN2Finish:true});const u=b.create({assignee:'user-1'}),p={ticketId:u.id};b.run('start',p);b.run('escalate',{...p,n2:'user-3'});b.run('impossible',{...p,reason:'Matériel indisponible'},'user-3');assert.equal(b.core.isBusy('user-3'),false);b.run('close',p,'user-3');assert.equal(b.core.observe().tickets[0].issue,'impossible')});
test('restore atomic, no replay, reset, isolation and immutable observations',()=>{const a=setup(),b=setup();const t=a.create({assignee:'user-1'});a.run('start',{ticketId:t.id});let count=0;a.core.subscribe(()=>count++);const saved=a.core.export();a.core.restore(JSON.stringify(saved));assert.equal(count,1);assert.deepEqual(a.core.export(),saved);const broken=structuredClone(saved);broken.next=1;refuses(a.core,()=>a.core.restore(broken));assert.equal(count,1);a.core.observe().tickets.length=0;assert.equal(a.core.observe().tickets.length,1);assert.equal(b.core.observe().tickets.length,0);a.core.reset();assert.equal(a.core.observe().tickets.length,0)});
test('read-only adapters, homonyms, absent providers',()=>{const list=[{id:'u1',label:'Martin',secret:'x'},{id:'u2',label:'Martin'}];const a=createD3Adapters({users:{get:id=>list.find(x=>x.id===id),search:()=>list}});assert.equal(a.users.search('Martin').length,2);assert.equal(a.users.get('u1').secret,undefined);assert.equal(a.users.get('gone').available,false);assert.equal(a.assets.get('x').available,false);assert.equal(a.users.get(null),null)});

test('scope mismatch refuses restoration without mutation',()=>{const a=setup({scope:'tp1/eleve1'}),b=setup({scope:'tp1/eleve2'});a.create();refuses(b.core,()=>b.core.restore(a.core.export()))});
test('N1 occupation on restitution and N2 occupation on escalation',()=>{const {core,run,create}=setup();const a=create({assignee:'user-1',urgency:3,impact:3}),b=create({assignee:'user-1'}),c=create({assignee:'user-2'});run('start',{ticketId:a.id});run('escalate',{ticketId:a.id,n2:'user-3'});run('start',{ticketId:c.id},'user-2');refuses(core,()=>run('escalate',{ticketId:c.id,n2:'user-3'},'user-2'));run('start',{ticketId:b.id});const returned=run('return',{ticketId:a.id},'user-3');assert.equal(returned.status,'En attente');assert.equal(returned.waitReason,'Technicien indisponible');assert.equal(returned.assignee,'user-1');assert.equal(returned.priority,a.priority);assert.equal(returned.createdAt,a.createdAt);assert.equal(core.observe().tickets.find(x=>x.id===b.id).status,'En cours');assert.equal(core.isBusy('user-3'),false);assert.equal(core.isBusy('user-1'),true);refuses(core,()=>run('resume',{ticketId:a.id}));run('resolve',{ticketId:b.id});assert.equal(core.isBusy('user-1'),false);assert.equal(core.observe().tickets.find(x=>x.id===a.id).status,'En attente');run('resume',{ticketId:a.id});assert.equal(core.isBusy('user-1'),true)});
test('impossible without external wait requires explicit closure',()=>{const {core,run,create}=setup({allowImpossible:true});const t=create({assignee:'user-1'}),p={ticketId:t.id};run('start',p);run('impossible',p);assert.equal(core.observe().tickets[0].status,'En cours');run('close',p);assert.equal(core.observe().tickets[0].status,'Clôturé')});
test('host guard and authorization refuse without mutation',()=>{const {core,run,create}=setup({authorize:a=>a!=='assign',guard:a=>a!=='resolve'});const t=create({assignee:'user-1'});refuses(core,()=>run('assign',{ticketId:t.id,assignee:'user-2'}));run('start',{ticketId:t.id});refuses(core,()=>run('resolve',{ticketId:t.id}))});

test('malformed dates, references, qualification and event provenance fail atomically',()=>{const {core,create}=setup();create();const saved=core.export();for(const mutate of [s=>s.tickets[0].createdAt=null,s=>s.tickets[0].requester=42,s=>s.tickets[0].type='Other',s=>s.events[0].actor='unknown',s=>s.events[0].action='unknown',s=>s.events[0].provenance='unknown']){const broken=structuredClone(saved);mutate(broken);refuses(core,()=>core.restore(broken))}});

test('requester asset search is optional, independent and read-only',()=>{const assets=[{id:'p1',label:'PC-01',owner:'u1'},{id:'p2',label:'PC-02',owner:'u2'},{id:'s',label:'Switch'}];const a=createD3Adapters({assets:{get:id=>assets.find(x=>x.id===id),search:q=>assets.filter(x=>x.label.includes(q)),searchByUser:(id,q)=>assets.filter(x=>x.owner===id&&x.label.includes(q))}});assert.equal(a.assets.supportsUserAssets,true);assert.deepEqual(a.assets.searchByUser('u1','').map(x=>x.id),['p1']);assert.deepEqual(a.assets.searchByUser('u2','').map(x=>x.id),['p2']);assert.deepEqual(a.assets.searchByUser(null,''),[]);assert.deepEqual(a.assets.search('').map(x=>x.id),['p1','p2','s']);assert.equal(a.assets.get('p1').owner,undefined);assert.equal(createD3Adapters().assets.supportsUserAssets,false)});


test('V27 : une seule identité Users, éligibilité dynamique et N2 au niveau 1',()=>{
 const {core,run,create,users}=setup();
 const none=users.addUser({firstName:'Utilisateur',lastName:'Ordinaire'});
 const inactive=users.addUser({firstName:'N2',lastName:'Inactif',supportLevel:2});
 users.setActive(inactive,false);
 assert.deepEqual(core.listTechnicians().map(a=>a.id),['user-1','user-2','user-3','user-4']);
 assert.equal(core.getActor(inactive).active,false);
 refuses(core,()=>create({assignee:none}));
 refuses(core,()=>create({assignee:inactive}));
 assert.equal(run('create',{title:'Demande',requester:none},none).creator,none);
 users.updateUser(none,{supportLevel:2});
 assert.ok(core.listTechnicians().some(a=>a.id===none));
 const t=create({assignee:'user-3'}),p={ticketId:t.id};
 const unassigned=create();run('assign',{ticketId:unassigned.id,assignee:'user-3'},'user-3');
 assert.equal(core.observe().tickets.find(x=>x.id===unassigned.id).assignee,'user-3');
 run('qualify',{...p,urgency:2,impact:3},'user-3');
 run('start',p,'user-3');
 const second=create({assignee:'user-3'});
 refuses(core,()=>run('start',{ticketId:second.id},'user-3'));
 refuses(core,()=>run('escalate',{...p,n2:'user-3'},'user-3'));
 refuses(core,()=>run('escalate',{...p,n2:'user-1'},'user-3'));
 refuses(core,()=>run('escalate',{...p,n2:inactive},'user-3'));
 run('escalate',{...p,n2:'user-4'},'user-3');
 assert.equal(core.isBusy('user-3'),false);
 assert.equal(core.isBusy('user-4'),true);
 refuses(core,()=>run('qualify',{...p,urgency:1},'user-4'));
 refuses(core,()=>run('resolve',p,'user-4'));
 run('note.add',{...p,text:'Intervention de niveau 2'},'user-4','simulated');
 run('return',p,'user-4');
 assert.equal(core.isBusy('user-3'),true);
 run('resolve',p,'user-3');
 run('close',p,'user-3');
 const done=core.observe().tickets.find(x=>x.id===t.id);
 assert.equal(done.assignee,'user-3');
 assert.equal(done.status,'Clôturé');
 assert.equal(done.escalations[0].n2,'user-4');
 assert.equal(done.notes[0].author,'user-4');
 assert.equal(done.notes[0].provenance,'simulated');
});
test('V27 : refus explicite D3 V1 et références humaines historiques',()=>{
 const {core,run,create,users}=setup(),t=create({assignee:'user-1'}),p={ticketId:t.id};
 run('start',p);run('escalate',{...p,n2:'user-3'});run('return',p,'user-3');run('resolve',p);run('close',p);
 users.updateUser('user-1',{supportLevel:0});users.setActive('user-3',false);
 const saved=core.export();core.restore(saved);assert.deepEqual(core.export(),saved);
 assert.throws(()=>core.restore({...saved,version:1}),/incompatible/);
 assert.deepEqual(core.export(),saved);
 const bad=structuredClone(saved);bad.tickets[0].escalations[0].n2='ancienne-reference';
 refuses(core,()=>core.restore(bad));
});

test('V1.0.1 menu unique : affectation, escalade, transmission N2, restitution, compteur et historique',()=>{
 const {core,run,create,users}=setup();
 const t=create({urgency:2,impact:3}),p={ticketId:t.id},menu=(assignee,actorId='user-1')=>run('assign.menu',{...p,assignee},actorId);
 menu('user-1');assert.equal(core.assignedCount('user-1'),1);assert.equal(core.isBusy('user-1'),false);
 run('start',p);menu('user-3');assert.equal(core.assignedCount('user-1'),1);assert.equal(core.assignedCount('user-3'),0);
 assert.equal(core.isBusy('user-3'),true);
 refuses(core,()=>menu('user-2','user-3'));refuses(core,()=>menu('user-4','user-2'));refuses(core,()=>menu('user-3','user-3'));
 menu('user-4','user-3');
 const trans=core.observe().tickets[0];assert.equal(trans.assignee,'user-1');assert.equal(trans.escalation.n2,'user-4');assert.equal(trans.escalations[0].transferredTo,'user-4');assert.equal(core.assignedCount('user-3'),0);assert.equal(core.assignedCount('user-4'),0);assert.equal(core.isBusy('user-3'),false);assert.equal(core.isBusy('user-4'),true);
 assert.equal(core.hasOpenResponsibility('user-3'),false);assert.equal(core.hasOpenResponsibility('user-4'),true);
 users.setActive('user-3',false);core.restore(core.export());
 menu('user-1','user-4');
 const result=core.observe().tickets[0];assert.equal(result.assignee,'user-1');assert.equal(result.escalation,null);assert.equal(result.priority,t.priority);assert.equal(result.createdAt,t.createdAt);assert.equal(result.escalations.length,2);
 assert.deepEqual(core.observe().events.filter(e=>['assign','escalate','return'].includes(e.action)).map(e=>[e.action,e.actor]),[['assign','user-1'],['escalate','user-1'],['escalate','user-3'],['return','user-4']]);
 assert.equal(core.isBusy('user-1'),true);assert.equal(core.isBusy('user-4'),false);
 run('resolve',p);run('close',p);assert.equal(core.assignedCount('user-1'),0);
});
test('V1.0.1 restitution résolue au titulaire occupé, tri et aucune reprise automatique',()=>{
 const {core,run,create}=setup({allowN2Finish:true});
 const first=create({assignee:'user-1',urgency:3,impact:3}),same=create({assignee:'user-1',urgency:3,impact:3}),mid=create({assignee:'user-1',urgency:2,impact:2}),low=create({assignee:'user-1',urgency:1,impact:1}),none=create({assignee:'user-1'});
 run('start',{ticketId:first.id});run('escalate',{ticketId:first.id,n2:'user-3'});run('start',{ticketId:same.id});
 run('resolve',{ticketId:first.id},'user-3');const ret=run('assign.menu',{ticketId:first.id,assignee:'user-1'},'user-3');
 assert.equal(ret.status,'Résolu');assert.equal(ret.priority,first.priority);assert.equal(ret.createdAt,first.createdAt);assert.equal(core.isBusy('user-1'),true);assert.equal(core.isBusy('user-3'),false);
 assert.deepEqual(core.list({sort:'priority',assignee:'user-1'}).map(x=>x.id),[first.id,same.id,mid.id,low.id,none.id]);
 run('resolve',{ticketId:same.id});assert.equal(core.isBusy('user-1'),false);assert.equal(core.observe().tickets.find(x=>x.id===mid.id).status,'Nouveau');
});
test('V1.0.1 menu respecte autorisations et garde de l’opération réelle',()=>{
 const {core,run,create}=setup({authorize:a=>a!=='escalate',guard:a=>a!=='return'});
 const t=create({assignee:'user-1'});run('start',{ticketId:t.id});
 refuses(core,()=>run('assign.menu',{ticketId:t.id,assignee:'user-3'}));
 const x=setup({guard:a=>a!=='return'}),u=x.create({assignee:'user-1'});x.run('start',{ticketId:u.id});x.run('escalate',{ticketId:u.id,n2:'user-3'});refuses(x.core,()=>x.run('assign.menu',{ticketId:u.id,assignee:'user-1'},'user-3'));
});

test('V1.0.2 restitution par menu à titulaire occupé : fin effective de l’escalade, motif et reprise manuelle',()=>{
 const {core,run,create}=setup();
 const a=create({assignee:'user-1',urgency:3,impact:3}),b=create({assignee:'user-1',urgency:1,impact:1}),p={ticketId:a.id};
 run('start',p);run('assign.menu',{...p,assignee:'user-3',expectedAction:'escalate'});
 run('assign.menu',{...p,assignee:'user-4',expectedAction:'escalate'},'user-3');run('start',{ticketId:b.id});
 refuses(core,()=>run('assign.menu',{...p,assignee:'user-1',expectedAction:'assign'},'user-4'));
 const returned=run('assign.menu',{...p,assignee:'user-1',expectedAction:'return'},'user-4');
 assert.equal(returned.escalation,null);assert.equal(returned.status,'En attente');assert.equal(returned.waitReason,'Technicien indisponible');
 assert.equal(returned.assignee,'user-1');assert.equal(returned.priority,a.priority);assert.equal(returned.createdAt,a.createdAt);assert.equal(returned.escalations.length,2);
 assert.equal(core.observe().events.at(-1).action,'return');assert.equal(core.currentTicket('user-1').id,b.id);assert.equal(core.currentTicket('user-4'),null);
 assert.equal(core.assignedCount('user-1'),2);assert.equal(core.assignedCount('user-4'),0);core.restore(core.export());
 refuses(core,()=>run('resume',p));run('resolve',{ticketId:b.id});run('close',{ticketId:b.id});
 assert.equal(core.currentTicket('user-1'),null);assert.equal(core.observe().tickets.find(x=>x.id===a.id).status,'En attente');
 run('resume',p);assert.equal(core.currentTicket('user-1').id,a.id);assert.equal(core.currentTicket('user-4'),null);
});
