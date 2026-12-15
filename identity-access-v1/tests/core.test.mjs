import test from 'node:test';
import assert from 'node:assert/strict';
import {createIdentityAccessEngine,restoreIdentityAccessEngine} from '../src/identity-access-core.js';
import {start,makeHost,scenario,cmd} from './fixture.mjs';
const ok=r=>assert.equal(r.success,true,JSON.stringify(r));
const err=(r,code)=>{assert.equal(r.success,false,JSON.stringify(r));assert.equal(r.code,code)};
const q=(e,type,fields={})=>e.query({type,...fields});
test('source unique et identités homonymes locales distinctes',()=>{const {engine}=start();const a=engine.getSnapshot().accounts;assert.notEqual(a[2].id,a[3].id);assert.notEqual(a[2].ownerId,a[3].ownerId);assert.equal(q(engine,'account.list').data.items.length,5);});
test('AGDLP et permission du niveau le plus élevé',()=>{const {engine}=start();assert.deepEqual(q(engine,'identity.groups',{accountId:'account-2',machineId:'asset-files'}).data.groupIds,['group-1','group-2']);assert.equal(q(engine,'ntfs.effectivePermission',{accountId:'account-2',folderId:'folder-2'}).data.level,'write');ok(q(engine,'access.evaluateSmb',{sessionId:'session-1',credentialAccountId:'account-2',shareId:'share-1',operation:'write'}));});
test('Identité de session différente de l’identité SMB',()=>{const {engine}=start();const local=engine.command({type:'session.open',params:{machineId:'asset-pc01',accountId:'account-3'}});ok(local);err(q(engine,'access.evaluateSmb',{sessionId:local.data.session.id,shareId:'share-1',operation:'read'}),'identity_not_recognized');ok(q(engine,'access.evaluateSmb',{sessionId:local.data.session.id,credentialAccountId:'account-2',shareId:'share-1',operation:'read'}));});
test('Cumul NTFS/SMB et refus précis',()=>{const {engine}=start();ok(cmd(engine,'share.setPermission',{shareId:'share-1',principalId:'group-2',level:'read'}));err(q(engine,'access.evaluateSmb',{sessionId:'session-1',credentialAccountId:'account-2',shareId:'share-1',operation:'write'}),'share_insufficient_permission');ok(cmd(engine,'share.setPermission',{shareId:'share-1',principalId:'group-2',level:'write'}));const server=engine.command({type:'session.open',params:{machineId:'asset-files',accountId:'account-1'}});ok(server);ok(cmd(engine,'ntfs.setPermission',{folderId:'folder-2',principalId:'group-2',level:'read'},server.data.session.id));err(q(engine,'access.evaluateSmb',{sessionId:'session-1',credentialAccountId:'account-2',shareId:'share-1',operation:'write'}),'ntfs_insufficient_permission');});
test('Les modifications NTFS exigent Administration, même pour un administrateur machine non autorisé',()=>{const {engine}=start();const ses=engine.command({type:'session.open',params:{machineId:'asset-files',accountId:'account-2'}});ok(ses);const before=engine.exportState();err(cmd(engine,'ntfs.setPermission',{folderId:'folder-2',principalId:'account-2',level:'admin'},ses.data.session.id),'ntfs_insufficient_permission');assert.deepEqual(engine.exportState(),before);});
test('Héritage préserver, supprimer, réactiver',()=>{const {engine}=start();const admin=engine.command({type:'session.open',params:{machineId:'asset-files',accountId:'account-1'}});ok(admin);ok(cmd(engine,'ntfs.disableInheritance',{folderId:'folder-2',mode:'preserve'},admin.data.session.id));let e=engine.getSnapshot().folders.find(f=>f.id==='folder-2');assert.equal(e.inheritanceEnabled,false);assert.ok(e.acl.some(x=>x.principalId==='account-1'));ok(cmd(engine,'ntfs.enableInheritance',{folderId:'folder-2'},admin.data.session.id));ok(cmd(engine,'ntfs.disableInheritance',{folderId:'folder-2',mode:'removeInherited'},admin.data.session.id));e=engine.getSnapshot().folders.find(f=>f.id==='folder-2');assert.equal(e.inheritanceEnabled,false);assert.ok(e.acl.some(x=>x.principalId==='group-2'));});
test('Rôles administratifs distincts et compte local non admin domaine',()=>{const {engine}=start();const local=engine.command({type:'session.open',params:{machineId:'asset-pc01',accountId:'account-3'}});ok(local);err(cmd(engine,'account.create',{kind:'domain',ownerId:'domain-1',login:'marc'},local.data.session.id),'administrator_required');ok(cmd(engine,'account.create',{kind:'local',ownerId:'asset-pc01',login:'localtest'},local.data.session.id));});
test('DC01 hors service, DC02 disponible, puis tous hors service',()=>{const {engine,host}=start();host.services.set('asset-dc01|ad-ds','unavailable');ok(engine.command({type:'session.open',params:{machineId:'asset-pc02',accountId:'account-2'}}));host.services.set('asset-dc02|ad-ds','unavailable');err(engine.command({type:'session.open',params:{machineId:'asset-pc02',accountId:'account-2'}}),'domain_controller_unavailable');assert.equal(engine.getSnapshot().sessions.filter(s=>s.active).length,2);});
test('Services inconnus ne sont pas considérés disponibles',()=>{const {engine,host}=start();host.services.set('asset-files|smb','unknown');err(q(engine,'access.evaluateSmb',{sessionId:'session-1',credentialAccountId:'account-2',shareId:'share-1',operation:'read'}),'service_status_unknown');});
test('Lecteur attribué automatiquement à la session domaine',()=>{const {engine}=start();const ses=engine.command({type:'session.open',params:{machineId:'asset-pc02',accountId:'account-2'}});ok(ses);assert.deepEqual(q(engine,'session.mappedDrives',{sessionId:ses.data.session.id}).data.items,[{letter:'S',shareId:'share-1'}]);});
test('Export et restauration exacts',()=>{const {engine,host}=start();ok(cmd(engine,'account.create',{kind:'domain',ownerId:'domain-1',login:'marc'}));const saved=engine.exportState();const e2=restoreIdentityAccessEngine({scenario,savedState:JSON.stringify(saved),host});assert.deepEqual(e2.getSnapshot(),saved);assert.deepEqual(q(e2,'ntfs.effectivePermission',{accountId:'account-2',folderId:'folder-2'}),q(engine,'ntfs.effectivePermission',{accountId:'account-2',folderId:'folder-2'}));});
test('Restauration impossible si machine absente',()=>{const {engine,host}=start();host.machines.delete('asset-pc02');assert.throws(()=>restoreIdentityAccessEngine({scenario,savedState:engine.exportState(),host}),/invalid/);});
test('Aucune mutation par consultation et instances indépendantes',()=>{const host=makeHost();const a=createIdentityAccessEngine({scenario,host}),b=createIdentityAccessEngine({scenario,host});const before=a.exportState();q(a,'account.list');q(a,'ntfs.effectivePermission',{accountId:'account-2',folderId:'folder-2'});assert.deepEqual(a.exportState(),before);ok(cmd(a,'account.create',{kind:'domain',ownerId:'domain-1',login:'marc'}));assert.equal(b.getSnapshot().accounts.length,5);});
test('Commande sans acteur et révision obsolète refusées atomiquement',()=>{const {engine}=start();const before=engine.exportState();err(engine.command({type:'account.create',params:{kind:'domain',ownerId:'domain-1',login:'x'}}),'actor_session_required');err(engine.command({type:'account.create',params:{kind:'domain',ownerId:'domain-1',login:'x'},actorSessionId:'session-1',expectedRevision:99}),'revision_conflict');assert.deepEqual(engine.exportState(),before);});
test('Fichier lu sans changement de révision et suppression refusée si références',()=>{const {engine}=start();const ses=engine.command({type:'session.open',params:{machineId:'asset-files',accountId:'account-1'}});ok(ses);const before=engine.exportState();const r=q(engine,'file.read',{fileId:'file-1',sessionId:ses.data.session.id});ok(r);assert.deepEqual(engine.exportState(),before);err(cmd(engine,'account.delete',{accountId:'account-2'}),'account_referenced');});
test('OU et appartenance au domaine',()=>{const {engine}=start();const r=cmd(engine,'ou.create',{name:'Comptabilite',parentId:'ou-1'});ok(r);ok(cmd(engine,'ou.assignObject',{kind:'account',objectId:'account-2',ouId:r.data.ou.id}));err(cmd(engine,'ou.delete',{ouId:r.data.ou.id}),'organizational_unit_not_empty');ok(cmd(engine,'domain.leaveMachine',{machineId:'asset-pc02'}));err(engine.command({type:'session.open',params:{machineId:'asset-pc02',accountId:'account-2'}}),'machine_not_domain_member');});
test('Incompatibilités d’imbrication refusées',()=>{const {engine}=start();err(cmd(engine,'group.addMember',{groupId:'group-1',memberType:'group',memberId:'group-2'}),'membership_scope_invalid');err(cmd(engine,'group.addMember',{groupId:'group-2',memberType:'group',memberId:'group-2'}),'membership_scope_invalid');});

test('Pas de modification de fichier distant par la commande locale',()=>{const {engine}=start();const before=engine.exportState();err(cmd(engine,'file.update',{fileId:'file-1',content:'intrusion'}),'local_machine_mismatch');assert.deepEqual(engine.exportState(),before);});
test('Modification distante par SMB soumise aux deux couches',()=>{const {engine}=start();const update=cmd(engine,'smb.fileUpdate',{shareId:'share-1',fileId:'file-1',credentialAccountId:'account-2',content:'budget modifié'});ok(update);assert.equal(engine.getSnapshot().files[0].content,'budget modifié');ok(cmd(engine,'share.setPermission',{shareId:'share-1',principalId:'group-2',level:'read'}));const before=engine.exportState();err(cmd(engine,'smb.fileUpdate',{shareId:'share-1',fileId:'file-1',credentialAccountId:'account-2',content:'non'}),'share_insufficient_permission');assert.deepEqual(engine.exportState(),before);});

test('Réinitialisation d’un secret fictif invalide le marqueur précédent',()=>{const {engine}=start();ok(cmd(engine,'account.resetCredential',{accountId:'account-2'}));err(engine.command({type:'session.open',params:{machineId:'asset-pc02',accountId:'account-2'}}),'credential_rejected');ok(engine.command({type:'session.open',params:{machineId:'asset-pc02',accountId:'account-2',credentialRevision:1}}));});
test('A2 preserve garde ACE explicite read et droit effectif admin',()=>{const {engine,host}=start();const srv=engine.command({type:'session.open',params:{machineId:'asset-files',accountId:'account-1'}});ok(srv);const sid=srv.data.session.id;
 ok(cmd(engine,'ntfs.setPermission',{folderId:'folder-1',principalId:'group-2',level:'admin'},sid));
 ok(cmd(engine,'ntfs.setPermission',{folderId:'folder-2',principalId:'group-2',level:'read'},sid));
 const before=q(engine,'ntfs.effectivePermission',{accountId:'account-2',folderId:'folder-2'});ok(before);assert.equal(before.data.level,'admin');
 ok(cmd(engine,'ntfs.disableInheritance',{folderId:'folder-2',mode:'preserve'},sid));
 const folder=engine.getSnapshot().folders.find(f=>f.id==='folder-2'),entries=folder.acl.filter(x=>x.principalId==='group-2');
 assert.equal(entries.length,2);assert.equal(entries.find(x=>x.converted!==true).level,'read');assert.equal(entries.find(x=>x.converted===true).level,'admin');
 const after=q(engine,'ntfs.effectivePermission',{accountId:'account-2',folderId:'folder-2'});ok(after);assert.equal(after.data.level,'admin');
 // La permission convertie persiste quand le parent est ensuite diminue.
 ok(cmd(engine,'ntfs.setPermission',{folderId:'folder-1',principalId:'group-2',level:'read'},sid));
 assert.equal(q(engine,'ntfs.effectivePermission',{accountId:'account-2',folderId:'folder-2'}).data.level,'admin');
 ok(cmd(engine,'ntfs.enableInheritance',{folderId:'folder-2'},sid));
 assert.equal(q(engine,'ntfs.effectivePermission',{accountId:'account-2',folderId:'folder-2'}).data.level,'admin');
 const snapshot=engine.exportState(),restored=restoreIdentityAccessEngine({scenario,savedState:snapshot,host});assert.deepEqual(restored.getSnapshot(),snapshot);
});
test('A2 preserve et suppression conservent ou retirent correctement les droits',()=>{const {engine}=start();const srv=engine.command({type:'session.open',params:{machineId:'asset-files',accountId:'account-1'}});ok(srv);const sid=srv.data.session.id;
 ok(cmd(engine,'ntfs.setPermission',{folderId:'folder-1',principalId:'group-2',level:'admin'},sid));ok(cmd(engine,'ntfs.setPermission',{folderId:'folder-2',principalId:'group-2',level:'read'},sid));
 ok(cmd(engine,'ntfs.disableInheritance',{folderId:'folder-2',mode:'removeInherited'},sid));
 const folder=engine.getSnapshot().folders.find(f=>f.id==='folder-2');
 assert.deepEqual(folder.acl.filter(x=>x.principalId==='group-2').map(x=>x.level),['read']);assert.equal(q(engine,'ntfs.effectivePermission',{accountId:'account-2',folderId:'folder-2'}).data.level,'read');
});
test('Références incohérentes dans les sessions sont rejetées à la restauration',()=>{const {engine,host}=start(),state=engine.exportState();state.sessions[0].profileId='profile-other';assert.throws(()=>restoreIdentityAccessEngine({scenario,savedState:state,host}),/invalid_session/);});

test('Départ de domaine conserve groupes locaux et appartenances',()=>{const {engine}=start();ok(cmd(engine,'group.addMember',{groupId:'group-3',memberType:'group',memberId:'group-1'}));ok(cmd(engine,'domain.leaveMachine',{machineId:'asset-pc01'}));assert.equal(engine.getSnapshot().groupMemberships.some(x=>x.groupId==='group-3'&&x.memberId==='group-1'),true);assert.equal(q(engine,'identity.groups',{accountId:'account-2',machineId:'asset-pc01'}).data.groupIds.includes('group-3'),false);});
test('Un compteur incohérent est rejeté à la restauration',()=>{const {engine,host}=start();const x=engine.exportState();x.nextIds.account=0;assert.throws(()=>restoreIdentityAccessEngine({scenario,savedState:x,host}),/invalid_counter/);});
test('Écriture SMB refusée hors du partage',()=>{const {engine}=start();const admin=engine.command({type:'session.open',params:{machineId:'asset-files',accountId:'account-1'}});ok(admin);const added=cmd(engine,'folder.create',{machineId:'asset-files',name:'AutreRacine'},admin.data.session.id);ok(added);const before=engine.exportState();err(cmd(engine,'smb.fileCreate',{shareId:'share-1',folderId:added.data.folder.id,credentialAccountId:'account-2',name:'test.txt',content:'x'}),'folder_outside_share');assert.deepEqual(engine.exportState(),before);});

test('Compte local créé puis supprimé après fermeture de session',()=>{const {engine}=start();const admin=engine.command({type:'session.open',params:{machineId:'asset-pc01',accountId:'account-3'}});ok(admin);const created=cmd(engine,'account.create',{kind:'local',ownerId:'asset-pc01',login:'Temporaire'},admin.data.session.id);ok(created);const id=created.data.account.id;const ses=engine.command({type:'session.open',params:{machineId:'asset-pc01',accountId:id}});ok(ses);err(cmd(engine,'account.delete',{accountId:id},admin.data.session.id),'account_referenced');ok(cmd(engine,'session.close',{sessionId:ses.data.session.id},admin.data.session.id));ok(cmd(engine,'account.delete',{accountId:id},admin.data.session.id));assert.equal(engine.getSnapshot().accounts.some(x=>x.id===id),false);assert.equal(engine.getSnapshot().sessions.some(x=>x.accountId===id),false);});
test('Un partage supprimé efface les références de lecteur des sessions',()=>{const {engine}=start();const ses=engine.command({type:'session.open',params:{machineId:'asset-pc02',accountId:'account-2'}});ok(ses);ok(cmd(engine,'driveRule.delete',{ruleId:'driveRule-1'}));ok(cmd(engine,'share.delete',{shareId:'share-1'}));assert.equal(engine.getSnapshot().sessions.find(x=>x.id===ses.data.session.id).mappedDrives.length,0);});
test('A1 aucun rôle administrateur intermachine pour un compte local',()=>{const {engine,host}=start();const before=engine.exportState();err(cmd(engine,'administrator.grant',{scope:'machine',machineId:'asset-pc02',principalId:'account-3'}),'invalid_principal_scope');assert.deepEqual(engine.exportState(),before);const invalid=engine.exportState();invalid.administratorAssignments.push({scope:'machine',machineId:'asset-pc02',principalId:'account-3'});assert.throws(()=>restoreIdentityAccessEngine({scenario,savedState:invalid,host}),/invalid_administrator/);});
test('A1 administrateur local PC01 ne peut pas administrer PC02',()=>{const {engine}=start();const local=engine.command({type:'session.open',params:{machineId:'asset-pc01',accountId:'account-3'}});ok(local);err(cmd(engine,'account.create',{kind:'local',ownerId:'asset-pc02',login:'Intrus'},local.data.session.id),'administrator_required');});
test('A3 file.list ne révèle aucun contenu de fichier',()=>{const {engine}=start();const r=q(engine,'file.list');ok(r);assert.ok(r.data.items.length>0);assert.equal(Object.hasOwn(r.data.items[0],'content'),false);assert.equal(JSON.stringify(r).includes('Budget fictif CyberNet'),false);});

test('A5 suppression explicite, convertie ou toutes les ACE sans ambiguïté',()=>{
 const {engine}=start();const session=engine.command({type:'session.open',params:{machineId:'asset-files',accountId:'account-1'}});ok(session);const sid=session.data.session.id;
 ok(cmd(engine,'ntfs.setPermission',{folderId:'folder-1',principalId:'group-2',level:'admin'},sid));
 ok(cmd(engine,'ntfs.setPermission',{folderId:'folder-2',principalId:'group-2',level:'read'},sid));
 ok(cmd(engine,'ntfs.disableInheritance',{folderId:'folder-2',mode:'preserve'},sid));
 const acl=()=>engine.getSnapshot().folders.find(x=>x.id==='folder-2').acl.filter(x=>x.principalId==='group-2');
 assert.equal(acl().length,2);
 // Aucun selecteur : suppression de l'ACE explicite seulement, sans choix base sur l'ordre.
 ok(cmd(engine,'ntfs.removePermission',{folderId:'folder-2',principalId:'group-2'},sid));
 assert.equal(acl().length,1);assert.equal(acl()[0].converted,true);assert.equal(acl()[0].level,'admin');
 assert.equal(q(engine,'ntfs.effectivePermission',{accountId:'account-2',folderId:'folder-2'}).data.level,'admin');
 const snapshot=engine.exportState();
 err(cmd(engine,'ntfs.removePermission',{folderId:'folder-2',principalId:'group-2',source:'explicit'},sid),'permission_not_found');
 err(cmd(engine,'ntfs.removePermission',{folderId:'folder-2',principalId:'group-2',source:'garbage'},sid),'invalid_permission_source');
 assert.deepEqual(engine.exportState(),snapshot);
 ok(cmd(engine,'ntfs.removePermission',{folderId:'folder-2',principalId:'group-2',source:'converted'},sid));
 assert.equal(acl().length,0);
 assert.equal(q(engine,'ntfs.effectivePermission',{accountId:'account-2',folderId:'folder-2'}).data.level,'none');
 ok(cmd(engine,'ntfs.setPermission',{folderId:'folder-2',principalId:'group-2',level:'read'},sid));
 ok(cmd(engine,'ntfs.enableInheritance',{folderId:'folder-2'},sid));
 ok(cmd(engine,'ntfs.disableInheritance',{folderId:'folder-2',mode:'preserve'},sid));
 assert.equal(acl().length,2);
 ok(cmd(engine,'ntfs.removePermission',{folderId:'folder-2',principalId:'group-2',source:'all'},sid));
 assert.equal(acl().length,0);
 assert.equal(q(engine,'ntfs.effectivePermission',{accountId:'account-2',folderId:'folder-2'}).data.level,'none');
});


test('Client SMB MFC sans session Windows : dépôt et refus atomiques',()=>{
 const {engine,host}=start();host.machines.set('asset-mfc',{id:'asset-mfc',kind:'mfc'});
 const p={sourceMachineId:'asset-mfc',credentialAccountId:'account-2',credentialRevision:0,shareId:'share-1',name:'scan001.pdf',content:'PDF fictif'};
 const check=()=>engine.query({type:'smb.clientEvaluateAccess',...p,operation:'write'});
 const deposit=(over={})=>engine.command({type:'smb.clientFileCreate',params:{...p,...over}});
 const before=engine.exportState();ok(check());assert.deepEqual(engine.exportState(),before);
 err(deposit({credentialRevision:99}),'credential_rejected');err(deposit({sourceMachineId:'asset-pc01'}),'smb_client_unknown');
 host.paths.set('asset-mfc|asset-files|smb','unreachable');err(deposit(),'server_unreachable');host.paths.clear();
 host.services.set('asset-files|smb','unavailable');err(deposit(),'service_unavailable');host.services.clear();
 assert.deepEqual(engine.exportState(),before);ok(deposit());const saved=engine.exportState();assert.deepEqual(saved.sessions,before.sessions);assert.deepEqual(saved.profiles,before.profiles);assert.ok(saved.files.some(f=>f.name==='scan001.pdf'));err(deposit(),'invalid_file');assert.deepEqual(engine.exportState(),saved);
 ok(cmd(engine,'share.setPermission',{shareId:'share-1',principalId:'group-2',level:'read'}));const denied=engine.exportState();err(deposit({name:'scan002.pdf'}),'share_insufficient_permission');assert.deepEqual(engine.exportState(),denied);
 ok(cmd(engine,'share.setPermission',{shareId:'share-1',principalId:'group-2',level:'write'}));const server=engine.command({type:'session.open',params:{machineId:'asset-files',accountId:'account-1'}});ok(server);ok(cmd(engine,'ntfs.setPermission',{folderId:'folder-2',principalId:'group-2',level:'read'},server.data.session.id));err(deposit({name:'scan002.pdf'}),'ntfs_insufficient_permission');
});

test('S02 : ACL initiale de la racine réservée à son créateur autorisé',()=>{
 const {engine,host}=start();
 const admin=engine.command({type:'session.open',params:{machineId:'asset-files',accountId:'account-1'}});ok(admin);
 const sid=admin.data.session.id;
 const created=cmd(engine,'folder.create',{machineId:'asset-files',parentId:null,name:'Racine-S02'},sid);ok(created);
 const root=created.data.folder;
 assert.deepEqual(root.acl,[{principalId:'account-1',level:'admin',inheritable:true}]);
 ok(cmd(engine,'ntfs.setPermission',{folderId:root.id,principalId:'group-2',level:'write',inheritable:true},sid));
 const ordinary=engine.command({type:'session.open',params:{machineId:'asset-files',accountId:'account-2'}});ok(ordinary);
 const other=ordinary.data.session.id;
 const beforeRoot=engine.exportState();
 const forbidden=cmd(engine,'folder.create',{machineId:'asset-files',parentId:null,name:'Racine-refusee'},other);
 assert.equal(forbidden.success,false);assert.deepEqual(engine.exportState(),beforeRoot);
 const child=cmd(engine,'folder.create',{machineId:'asset-files',parentId:root.id,name:'Enfant'},other);ok(child);
 assert.deepEqual(child.data.folder.acl,[]);
 const before=engine.exportState();
 err(cmd(engine,'ntfs.setPermission',{folderId:child.data.folder.id,principalId:'account-2',level:'admin'},other),'ntfs_insufficient_permission');
 assert.deepEqual(engine.exportState(),before);
 const restored=restoreIdentityAccessEngine({scenario,savedState:before,host});
 assert.deepEqual(restored.exportState(),before);
});
