import test from 'node:test';
import assert from 'node:assert/strict';
import {createD3} from '../src/d3-core-v1.js';

function setup(provenance='student') {
 const who={id:'user-1',active:true,kind:'user',supportLevel:1};
 const core=createD3({actorSource:{get:id=>id===who.id?who:null},authorize:()=>true});
 const run=(action,p)=>core.command(action,p,{actorId:who.id,provenance});
 const ticketId=run('create',{title:'Essai',assignee:who.id}).id;
 run('start',{ticketId});
 const noteId=run('note.add',{ticketId,text:'Version initiale'}).notes[0].id;
 return {core,edit:text=>run('note.edit',{ticketId,noteId,text})};
}

test('D14 • Versions successives, refus et reprise',()=>{
 const {core,edit}=setup();
 edit({ops:[{insert:'Seconde',attributes:{bold:true}},{insert:' version'}]});
 edit('Dernière');
 const state=core.export();
 assert.deepEqual(state.events.slice(-2).map(e=>e.details.previousText),['Version initiale','Seconde version']);
 core.restore(state);
 assert.deepEqual(core.export(),state);
 assert.throws(()=>edit(''));
 assert.deepEqual(core.export(),state);
 const bad=structuredClone(state);
 bad.events.at(-1).details.previousText={raw:true};
 assert.throws(()=>core.restore(bad));
});
test('D14 • Pas de copie historique hors contexte élève',()=>{
 const {core,edit}=setup('simulated');
 edit('Suite');
 assert.equal(Object.hasOwn(core.export().events.at(-1).details,'previousText'),false);
});
