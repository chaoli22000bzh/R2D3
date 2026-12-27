from pathlib import Path as P
from playwright.sync_api import sync_playwright
import os
import sys
dist,park=map(P,sys.argv[1:])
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
const {b,assembly,dispatch,commandId}=start(structuredClone(base)),machineId='asset-10'
let actorSessionId
function act(type,params){
 const r=dispatch('identity.command','identity',{request:{type,params,...(actorSessionId?{actorSessionId}:{})}})
 assert.equal(r.status,'applied',type+' '+r.code);return r.result.data
}
const query=(type,args={})=>assembly.query({type:'identity.query',request:{type,...args}}).data
actorSessionId=act('session.open',{accountId:'account-1',machineId,credentialRevision:0}).session.id
assert.ok(actorSessionId)

const ouId=act('ou.create',{name:'R262'}).ou.id
const groupId=act('group.create',{kind:'machine-local',ownerId:machineId,name:'Atelier'}).group.id
for(const memberId of ['group-1','group-2'])act('group.addMember',{groupId,memberType:'group',memberId})
act('ou.assignObject',{kind:'machine',objectId:'asset-7',ouId})
await b.submitPedagogicalWork()
const old=saved.pedagogicalTrace
b.destroy()
const fresh=start(structuredClone(saved))
const item=fresh.assembly.query({type:'identity.query',request:{type:'domain.machineMemberships',sourceMachineId:machineId,actorSessionId}}).data.items.find(x=>x.machineId==='asset-7')
await fresh.b.submitPedagogicalWork()
window.result={stable:JSON.stringify(old)===JSON.stringify(saved.pedagogicalTrace),ou:item.ouId===ouId,rows:old.entries.slice(-5).map(x=>x.r2.rows[0].type)}
fresh.b.destroy()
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
  p.route('**/*',serve);p.goto('http://localhost/');p.wait_for_function('!!window.result',timeout=45000)
  r=p.evaluate('window.result')
  print(kind,r,flush=True)
  assert r['stable'] and r['ou'] and r['rows']==['ou','groupe','imbrication','imbrication','affectation_ou']
  br.close()
