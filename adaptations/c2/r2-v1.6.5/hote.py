from pathlib import Path as P
from playwright.sync_api import sync_playwright
import os
import sys
dist,park=map(P,sys.argv[1:3])
s="""const assert={ok(v){if(!v)throw Error('session')},equal(a,b,c){if(a!==b)throw Error(c)}}
import {createConvergence} from './30.1.0/src/functional-host-v26.js';
import * as identityModule from './30.1.0/vendor/identity-access-v1/identity-access-core.js';
import {preparePark,autonomousDefinition,resolveSmbCredential,withAutonomousParkDefinition} from './30.1.0/src/general-park-v28.js';
const base=await (await fetch('base.json')).json(),actorId='user-11',supportLevel=1
let saved;
function start(raw){
let serial=0; const commandId=()=> 'local-'+(++serial);
const {scenario,initialAssembly}=preparePark({mode:'import',raw,identityModule,storageV29:true},{scenario:autonomousDefinition(raw)});
const b=createConvergence({scenario,identityModule,resolveSmbCredential,initialAssembly,authoring:true,storageV29:true,scope:raw.scope,clock:()=>new Date().toISOString(),getContext:()=>({actorId,provenance:'student',identitySessionId:null}),d3:{prioritySort:true,allowImpossible:true,systemActors:[{id:'system-admin',label:'Administration'}]},pedagogicalLaunch:{state:raw,actorId,supportLevel},can:(action,target,c)=>c.actorId===actorId&&!action.startsWith('save.')&&!action.startsWith('users.')&&action!=='identity.agdlp'&&action!=='radio.plan.set',pedagogicalDeposit:async({state})=>{saved=withAutonomousParkDefinition(state,scenario);return {ok:true,depositId:'test',revision:5}}});
const assembly=b.assembly;
function dispatch(type,targetId,params){const r=assembly.dispatch({commandVersion:1,id:commandId(),type,targetId,params,expectedRevision:assembly.getSnapshot().revision});return r}
return {b,assembly,commandId,dispatch}}
import {mountApplicationServiceAdmin} from './30.1.0/src/assembly-app-service-admin-v27.js';
const {b,assembly,commandId,dispatch}=start(structuredClone(base));
const assetId='asset-11';
mountApplicationServiceAdmin({root:document.body,assembly,bank:b,assetId,commandId,canConfigure:()=>true});
const items=type=>assembly.query({type:'identity.query',request:{type:type+'.list'}}).data.items;
window.act=(type,params)=>dispatch('identity.command','identity',{request:{type,params,actorSessionId:items('session').find(x=>x.machineId===assetId&&x.active).id}});
window.check=async()=>{
 const session=dispatch('identity.command','identity',{request:{type:'session.open',params:{
  machineId:'asset-10',accountId:'account-1',credentialRevision:0}}}).result.data.session.id;
 function apply(type,params){
  const r=dispatch('identity.command','identity',{request:{type,params,actorSessionId:session}});
  assert.equal(r.status,'applied',type+' '+r.code);
 }
 const folderId='folder-2',principalId='group-2';
 apply('ntfs.setPermission',{folderId,principalId:'account-2',level:'read',inheritable:false});
 apply('ntfs.setPermission',{folderId,principalId:'account-5',level:'none',inheritable:true});
 apply('ntfs.disableInheritance',{folderId,mode:'preserve'});
 apply('ntfs.removePermission',{folderId,principalId,source:'converted'});
 apply('ntfs.enableInheritance',{folderId});
 apply('ntfs.disableInheritance',{folderId,mode:'preserve'});
 apply('ntfs.removePermission',{folderId,principalId,source:'explicit'});
 apply('ntfs.enableInheritance',{folderId});
 apply('ntfs.disableInheritance',{folderId,mode:'removeInherited'});
 await b.submitPedagogicalWork();
 const original=saved,fresh=start(saved);
 await fresh.b.submitPedagogicalWork();
 window.deposit=saved;
 const entries=saved.pedagogicalTrace.entries.filter(e=>e.request.params.request.type==='ou.assignObject');
 return [JSON.stringify(saved.pedagogicalTrace)===JSON.stringify(original.pedagogicalTrace),
   saved.assembly.modules.identity.accounts.find(a=>a.id==='account-2').ouId,entries.map(e=>e.r2.rows[0].ref)];
};
"""
with sync_playwright() as w:
 for kind,opts in [('chromium',dict(executable_path=os.getenv('CHROME_BIN'),args=['--disable-gpu'])),('firefox',{})]:
  br=getattr(w,kind).launch(**opts)
  p=br.new_page();p.on('pageerror',lambda e:print(e,flush=True))
  def serve(r):
   path=r.request.url.split('http://localhost/')[-1].split('?')[0]
   if not path:return r.fulfill(body='<body><script type=module src="t.js"></script>',content_type='text/html')
   if path=='t.js':return r.fulfill(body=s,content_type='text/javascript')
   f=park if path=='base.json' else dist/path
   if not f.is_file():return r.abort()
   r.fulfill(path=f,content_type='text/javascript' if path.endswith('.js') else 'application/json')
  p.route('**/*',serve);p.goto('http://localhost/')
  p.set_default_timeout(12000)
  def click(name):
   p.get_by_role('button',name=name,exact=True).click()
  click('Administrer Services de domaine AD DS')
  p.locator('[name=identity-account]').select_option('account-1')
  p.locator('[name=credential-revision]').fill('0')
  click('Ouvrir la session')
  ou=p.locator('[aria-label="OU"]')
  obj=p.locator('[aria-label="Objet"]')
  parent=ou.locator('xpath=../..').locator('[aria-label="Parent"]')
  name=ou.locator('xpath=../..').locator('[aria-label="Nom"]')
  name.fill('Classe_R265')
  click('Créer OU')
  uid=ou.select_option(label='Classe_R265')[0]
  parent.select_option('ou-1')
  obj.select_option('account-2')
  click('Affecter à OU')
  assert [ou.input_value(),obj.input_value(),parent.input_value()]==[uid,'account-2','ou-1']
  temp=p.evaluate("act('ou.create',{name:'Provisoire'}).result.data.ou.id")
  assert ou.input_value()==uid and obj.input_value()=='account-2'
  ou.select_option(temp)
  p.evaluate("id=>act('ou.delete',{ouId:id})",temp)
  p.evaluate("act('ou.create',{name:'Autre'})")
  assert ou.input_value()=='' and p.get_by_role('button',name='Affecter à OU').is_disabled()
  ou.select_option(uid)
  gid=p.evaluate("act('group.create',{name:'Temp',kind:'domain-global',ownerId:'domain-1'}).result.data.group.id")
  obj.select_option(gid)
  p.evaluate("id=>act('group.delete',{groupId:id})",gid)
  assert obj.input_value()=='' and p.get_by_role('button',name='Affecter à OU').is_disabled()
  check=p.evaluate('window.check()')
  assert check==[True,uid,['account-2']],check
  print(kind,'PASS DC01 AD DS, Julie, sélections, cibles supprimées, reprise',flush=True)
  if len(sys.argv)>3:
   out=P(sys.argv[3])
   out.mkdir(exist_ok=True,parents=True)
   with (out/(kind+'.json')).open('x',encoding='utf8') as f:
    f.write(p.evaluate('JSON.stringify(window.deposit)'))
  br.close()
