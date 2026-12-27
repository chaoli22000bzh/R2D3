"""Recette en mémoire avec le parc de test CyberNet et la liaison du lot 4."""
from pathlib import Path as P
from playwright.sync_api import sync_playwright
import os, sys
browser=sys.argv[1]
dist,park,view_path,output=map(P,sys.argv[2:])
s="""const assert={ok(v){if(!v)throw Error('session')},equal(a,b,c){if(a!==b)throw Error(c)}}
import {createConvergence} from './30.1.0/src/functional-host-v26.js';
import * as identityModule from './30.1.0/vendor/identity-access-v1/identity-access-core.js';
import {preparePark,autonomousDefinition,resolveSmbCredential,withAutonomousParkDefinition} from './30.1.0/src/general-park-v28.js';
import {createAssemblyAdminRegistry} from './30.1.0/src/assembly-network-admin-v1.js';
const base=await (await fetch('base.json')).json(),actorId='user-11',supportLevel=1
let saved;
function start(raw){
let serial=0; const commandId=()=> 'local-'+(++serial);
const {scenario,initialAssembly}=preparePark({mode:'import',raw,identityModule,storageV29:true},{scenario:autonomousDefinition(raw)});
const b=createConvergence({scenario,identityModule,resolveSmbCredential,initialAssembly,authoring:true,storageV29:true,scope:raw.scope,clock:()=>new Date().toISOString(),getContext:()=>({actorId,provenance:'student',identitySessionId:null}),d3:{prioritySort:true,allowImpossible:true,systemActors:[{id:'system-admin',label:'Administration'}]},pedagogicalLaunch:{state:raw,actorId,supportLevel},can:(action,target,c)=>c.actorId===actorId&&!action.startsWith('save.')&&!action.startsWith('users.')&&action!=='identity.agdlp'&&action!=='radio.plan.set',pedagogicalDeposit:async({state})=>{saved=withAutonomousParkDefinition(state,scenario);return {ok:true,depositId:'test',revision:5}}});
const assembly=b.assembly, reg=createAssemblyAdminRegistry({assembly,commandId});
const assets=raw.assembly.modules.registry.assets;
function dispatch(type,targetId,params){const r=assembly.dispatch({commandVersion:1,id:commandId(),type,targetId,params,expectedRevision:assembly.getSnapshot().revision});return r}
return {b,assembly,reg,assets,commandId,dispatch}}
const {b,assembly,dispatch,commandId}=start(structuredClone(base)),machineId='asset-10'
let actorSessionId
function act(type,params){
 const r=dispatch('identity.command','identity',{request:{type,params,...(actorSessionId?{actorSessionId}:{})}})
 assert.equal(r.status,'applied',type+' '+r.code);return r.result.data
}
const query=(type,args={})=>assembly.query({type:'identity.query',request:{type,...args}}).data
actorSessionId=act('session.open',{accountId:'account-1',machineId,credentialRevision:0}).session.id
assert.ok(actorSessionId)
import {mountAssemblyIdentityAdmin} from './30.1.0/src/assembly-identity-admin-ui-v1.js';
const client=act('session.open',{accountId:'account-2',machineId:'asset-7',credentialRevision:0}).session;window.cid=client.id;const session=query('session.list').items.find(s=>s.id===actorSessionId);
let trigger=null;window.deny=false;
const bridged={...assembly,dispatch(c){if(trigger){const run=trigger;trigger=null;run()}if(window.deny&&c.params.request.type==='share.setPermission'){window.deny=false;return {status:'rejected',code:'forbidden'}}return assembly.dispatch(c)}};
Object.assign(window,{race:(folderId,before)=>{
 const run=()=>act('share.setPermission',{shareId:'share-1',principalId:'account-5',level:folderId})
 if(before)trigger=run;else {const cancel=assembly.subscribe(()=>{cancel();run()})}
},reopen:async()=>{await b.submitPedagogicalWork();let prev=saved;let fresh=start(saved);await fresh.b.submitPedagogicalWork();return ['pedagogicalTrace','assembly'].map(k=>JSON.stringify(prev[k])===JSON.stringify(saved[k]))}})
let view=mountAssemblyIdentityAdmin({root:document.body,assembly:bridged,smbClientSessionId:client.id,assetId:machineId,session,commandId});
Object.assign(window,{query,act,save:async()=>{await b.submitPedagogicalWork();return saved}})
"""
with sync_playwright() as w:
 b=w.firefox.launch() if browser=='firefox' else w.chromium.launch(executable_path=os.getenv('CHROME_BIN'),args=['--no-sandbox','--disable-gpu'])
 p=b.new_page();p.set_default_timeout(22000);errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
 def serve(r):
  path=r.request.url.split('http://localhost/')[-1].split('?')[0]
  if not path:return r.fulfill(body='<body><script type=module src="t.js"></script>',content_type='text/html')
  if path=='t.js':return r.fulfill(body=s,content_type='text/javascript')
  if not r.request.url.startswith('http://localhost/'):return r.abort()
  f=park
  if path.endswith('assembly-identity-admin-ui-v1.js'):f=view_path
  elif path!='base.json':
   f=dist/path
  r.fulfill(path=f,content_type='text/javascript' if path.endswith('.js') else 'application/json')
 p.route('**/*',serve);p.goto('http://localhost/')
 try:
  p.click('#launchNtfs',timeout=45000)
  L=p.locator('#ntfs');D=L.locator('dialog[open]').last
  def C(s):D.get_by_role('button',name=s,exact=True).click()
  def tool(s):L.locator('#'+s).click()
  def row(s):return L.locator('#list').get_by_text(s,exact=True)
  def folder(s):return p.evaluate("s=>query('folder.list').items.find(x=>x.name===s)",s)
  def add(id,domain=False):
   C('Ajouter…');sel=D.locator('select')
   assert 'account-3' not in sel.locator('option').evaluate_all('a=>a.map(x=>x.value)')
   if domain:D.locator('[name=realm]').last.check()
   sel.select_option(id);C('OK')
  def shares():return p.evaluate("query('share.list').items")
  def check(reason):
   tool('client');D.locator('tbody tr').filter(has_text='Comptabilite').click();C('Ouvrir')
   assert 'Lecture autorisée' in D.inner_text(),D.inner_text()
   C('Tester l’écriture');assert reason in D.inner_text(),D.inner_text()
   D.locator('[data-close]').click()
  def perm(typ,lv):
   p.evaluate("""([t,l])=>act(t+'.setPermission',{...(t==='share'?{shareId:'share-1'}:{folderId:'folder-2',inheritable:true}),level:l,principalId:'group-2'})""",[typ,lv])
  check('Écriture autorisée');perm('share','read');check('share_insufficient_permission');perm('share','write');perm('ntfs','read');check('ntfs_insufficient_permission');perm('ntfs','write')
  print('access PASS')
  row('DossiersEntreprise').dblclick();row('Comptabilite').click()
  def opened():tool('props');C('Partage');C('Partage avancé…')
  def enable():D.locator('[data-enable]').click()
  def name(s):D.locator('[data-name]').fill(s)
  def rights():C('Autorisations…')
  opened();enable();C('OK');C('OK');assert 'share_referenced' in D.inner_text()
  C('Annuler');C('Nouveau partage…');enable();name('Atelier');C('Appliquer');assert shares()[1]['acl']==[]
  rights();add('account-5');add('account-2',True);C('OK');C('Appliquer')
  assert len(shares()[1]['acl'])==2
  rights();D.locator('tbody tr').first.click();C('Supprimer');C('OK');C('OK');name('Atelier2');C('Appliquer')
  assert shares()[1]['name']=='Atelier2' and len(shares()[1]['acl'])==1
  old=folder('Comptabilite');enable();C('OK');C('OK');assert len(shares())==1 and folder('Comptabilite')==old
  C('OK');print('CRUD PASS')
  for before,level in [(True,'read'),(False,'write')]:
   opened();name('Renomme');p.evaluate('([l,b])=>race(l,b)',[level,before]);C('Appliquer')
   assert not D.count() and 'concurrente' in L.locator('#msg').inner_text(),L.inner_text()
   assert (shares()[0]['name']=='Renomme')!=before
   assert any(x['principalId']=='account-5' and x['level']==level for x in shares()[0]['acl'])
  print('race PASS')
  opened();name('Suite');rights();add('account-2',True);C('OK');p.evaluate('window.deny=true');C('Appliquer')
  assert 'déjà appliquée' in D.inner_text(),D.inner_text()
  assert shares()[0]['name']=='Suite' and len(shares()[0]['acl'])==3
  C('OK');assert len(shares()[0]['acl'])==4;C('OK')
  print('partial PASS')
  p.evaluate("act('share.setPermission',{shareId:'share-1',level:'none',principalId:'account-2'})")
  tool('client');p.evaluate("act('session.close',{sessionId:cid})")
  assert not D.count() and L.locator('#client').is_disabled()
  print('client close PASS')
  data=p.evaluate('save().then(x=>JSON.stringify(x))')
  assert p.evaluate('reopen()')==[True,True]
  assert not errors;print('reopen PASS')
  with output.open('x',encoding='utf8') as file:file.write(data)
 finally:b.close()
