import test from 'node:test';
import assert from 'node:assert/strict';
import {createSmbScanClient} from '../src/smb-scan-client-v1.js';

test('EVO-024 • distinguer habilitation, authentification et indisponibilité',()=>{
 let code='share_insufficient_permission';
 const engine={
  query(q){return q.type==='share.list'?{success:true,data:{items:[{id:'share-1',name:'Scans'}]}}:{success:false,code}},
  command(){assert.fail('Pas de dépôt autorisé')}
 };
 const path=String.raw`\\srv\Scans`;
 const c=createSmbScanClient({engine,sourceMachineId:'asset-8',resolveServer:()=> 'asset-10',
  resolveCredential:({password})=>password==='0'?{accountId:'account-2',credentialRevision:0}:null});
 const login=password=>c.authenticate({login:'demo',password},[path],'srv');
 for(code of ['share_insufficient_permission','ntfs_insufficient_permission','service_unavailable']){
  assert.equal(login('0').code,code);
  assert.equal(login('non').code,'credential_rejected');
  assert.equal(c.getIdentity(),null);
  assert.equal(c.depositAuthenticated({path},'a.pdf').success,false);
 }
});
