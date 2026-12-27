"""Recette en mémoire avec le parc de test CyberNet et les cinq lots EVO-007."""
from pathlib import Path as P
from playwright.sync_api import sync_playwright
import os, sys
browser=sys.argv[1]
dist,park=map(P,sys.argv[2:])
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
import {mountAssemblyDesktop} from './30.1.0/src/assembly-desktop-ui-v1.js';
const cid=act('session.open',{accountId:'account-2',machineId:'asset-1',credentialRevision:0}).session.id
import {mountAssemblyIdentityAdmin} from './30.1.0/src/assembly-identity-admin-ui-v1.js';
const dc=act('session.open',{machineId:'asset-11',accountId:'account-1',credentialRevision:0}).session
for(const [id,session] of [['dc',dc],['admin',query('session.list').items.find(x=>x.id===actorSessionId)]]){
 const root=document.createElement('div');root.id=id;document.body.append(root)
 mountAssemblyIdentityAdmin({root,assembly,assetId:session.machineId,session,commandId,smbClientSessionId:cid})
}
function mount(id,assetId,fixedSessionId){
 const root=document.createElement('div');root.id=id;root.style='position:relative;height:810px;width:1340px';document.body.append(root)
 return mountAssemblyDesktop({root,assembly,assetId,identityEnabled:true,fixedSessionId,commandId})
}
const left=mount('server',machineId,actorSessionId),right=mount('client','asset-1',cid)
Object.assign(window,{cid,assembly,query,act,save:async()=>{await b.submitPedagogicalWork();return saved},reopen:async()=>{await b.submitPedagogicalWork();let prev=saved;let fresh=start(saved);await fresh.b.submitPedagogicalWork();return ['pedagogicalTrace','assembly'].map(k=>JSON.stringify(prev[k])===JSON.stringify(saved[k]))}})
"""
with sync_playwright() as w:
 b=w.firefox.launch() if browser=='firefox' else w.chromium.launch(executable_path=os.getenv('CHROME_BIN'),args=['--no-sandbox','--disable-gpu'])
 p=b.new_page(viewport={'width':1450,'height':1700});p.set_default_timeout(16500);errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
 def serve(r):
  path=r.request.url.split('http://localhost/')[-1].split('?')[0]
  if not path:return r.fulfill(body='<body><script type=module src="t.js"></script>',content_type='text/html')
  if path=='t.js':return r.fulfill(body=s,content_type='text/javascript')
  if not r.request.url.startswith('http://localhost/'):return r.abort()
  f=park if path=='base.json' else dist/path
  r.fulfill(path=f,content_type='text/javascript' if path.endswith('.js') else 'application/json')
 p.route('**/*',serve);p.goto('http://localhost/')
 try:
  p.wait_for_function('!!window.assembly',timeout=45000)
  p.add_style_tag(content=(dist/'30.1.0/src/windows-c2.css').read_text())
  for r in ['server','client']:p.locator('#'+r+' [data-c2=explorer]').first.click()
  a=p.locator('#server [data-hosted-window=explorer]');c=p.locator('#client [data-hosted-window=explorer]')
  def tree(x,t):x.locator('#tree button').filter(has_text=t).first.click()
  def row(x,t):return x.locator('#list tr').filter(has_text=t).first
  def D(x):return x.locator('dialog[open]').last
  def ok(x):D(x).locator('.ok').click()
  def tool(x,k):x.locator('#'+k).click()
  def create(x,t,name,content=None):
   tool(x,t);D(x).locator('input').fill(name)
   if content!=None:D(x).locator('textarea').fill(content)
   ok(x);assert not D(x).count(),D(x).inner_text();assert row(x,name).count(),x.inner_text()
  K=p.keyboard.press
  print('REG',str(p.evaluate("assembly.query({type:'storage.usb.list'}).spaces"))[:420],c.locator('#tree').inner_text())
  for root,selector in [('#dc','#launch'),('#admin','#launchLocal'),('#admin','#launchNtfs')]:
   x=p.locator(root);x.locator(selector).click()
   assert D(x).count();print(selector,D(x).inner_text()[:70]);K('Escape')
   if D(x).count():x.get_by_label('Fermer la console').last.click()
  tree(c,'(S:)');row(a,'DossiersEntreprise').dblclick();row(a,'Comptabilite').click();tool(a,'props')
  def btn(t):D(a).get_by_role('button',name=t,exact=True).click()
  btn('Sécurité');assert 'DL_Comptabilite' in D(a).inner_text()
  btn('Partage');btn('Partage avancé…');btn('Autorisations…')
  D(a).locator('tbody tr').filter(has_text='DL_Comptabilite').click();D(a).locator('[value="1"]').check()
  btn('OK');btn('Appliquer');assert c.locator('#file').is_disabled()
  btn('OK');btn('OK');a.get_by_label('Fermer la console').click()
  assert p.evaluate('reopen()')==[True,True]
  assert not errors,errors
  print('5 lots et reprise PASS')
 finally:print(errors);b.close()
