import test from 'node:test';
import assert from 'node:assert/strict';
import {createD3,ticketDialogue} from '../src/d3-core-v1.js';

const target={requester:'user-2',type:'Demande',asset:'asset-52'};
function fixture(){
 const core=createD3({actorSource:{get:id=>({id,active:true,kind:'user',supportLevel:id==='user-1'?1:0})},authorize:()=>true});
 const script={...target,afterRevision:0,steps:['question','dispute','confirm'].map((kind,i)=>({kind,days:i,text:'Message '+i}))};
 core.restore({...core.export(),dialogues:[script]});
 const ctx={actorId:'user-1',provenance:'student'};
 const t=core.command('create',{title:'Deuxième écran',assignee:'user-1'},ctx);
 const run=(a,p={})=>core.command(a,{ticketId:t.id,...p},ctx);
 const send=()=>run('note.add',{text:'Réponse',sendToRequester:true});
 const view=()=>ticketDialogue(core.observe(),core.observe().tickets[0]);
 run('qualify',target);run('start');
 return {core,run,send,view};
}
test('A/B · suivi privé, réponse explicite et verrouillage de la cible',()=>{
 const {core,run,send,view}=fixture();
 run('note.add',{text:'Interne'});assert.equal(view().sent,false);
 const t=send(),s=core.export();
 for(const fn of [send,()=>run('note.edit',{noteId:t.notes.at(-1).id,text:'autre'}),()=>run('qualify',{asset:'asset-3'}),()=>run('dialogue.advance'),()=>run('resolve')]){
  assert.throws(fn);assert.deepEqual(core.export(),s);
 }
});
test('C/D · attente, reprise, contestation, confirmation et clôture',()=>{
 const {core,run,send,view}=fixture();
 send();run('wait',{reason:'Retour client'});assert.throws(()=>run('resume'));
 run('dialogue.advance');core.restore(core.export());assert.equal(view().messages.length,1);
 assert.throws(()=>run('dialogue.advance'));run('resume');
 send();run('resolve');assert.throws(()=>run('close'));
 assert.equal(run('dialogue.advance').status,'En cours');
 send();run('resolve');run('dialogue.advance');
 assert.equal(view().day,3);assert.equal(run('close').status,'Clôturé');
 assert.throws(()=>run('dialogue.advance'));
});
test('E · restauration refusée si progression incohérente ou règles ambiguës',()=>{
 const {core,send}=fixture();send();
 const raw=core.export();raw.events.at(-1).exchange.index=4;assert.throws(()=>core.restore(raw));
 const dup=core.export();dup.dialogues.push(dup.dialogues[0]);assert.throws(()=>core.restore(dup));
});
test('Ticket préexistant ciblé, attente et sauvegarde sans scénario refusée',()=>{
 const {core,send,run,view}=fixture();
 const s=core.export();
 delete s.dialogues[0].afterRevision;
 s.dialogues[0].ticketId=s.tickets[0].id;
 core.restore(s);send();run('wait',{reason:'Réponse attendue'});run('dialogue.advance');
 assert.equal(view().messages.length,1);
 const broken=core.export();delete broken.dialogues;
 assert.throws(()=>core.restore(broken));
});
