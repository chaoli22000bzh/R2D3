let panel,desktop,current
const machine=()=>get('machine').value
function back(){
 desktop?.destroy();desktop=null
 get('work').hidden=false;get('return').hidden=get('desk').hidden=true
}
function mount(){
 back();panel?.destroy();admin?.destroy();admin=null
 panel=mountAssemblyIdentitySession({root:get('login'),assembly,assetId:machine(),commandId,onSession:s=>{
  current=s;back();admin?.destroy();admin=null;get('launchers').replaceChildren()
  get('desktop').disabled=!s
  if(!s)return
  const allowed=query({type:'identity.query',request:{type:'identity.administration',accountId:s.accountId,machineId:machine()}}).data?.allowed
  if(allowed)admin=view.mountAssemblyIdentityAdmin({root:get('launchers'),assembly,assetId:machine(),session:s,commandId,
   protectedLocalObjects:[{machineId:assetId,type:'account',id:'account-5'}]})
 }})
}
function start(duplicate=false){
 back();panel?.destroy();panel=null;admin?.destroy();admin=null;trace?.dispose();resetWindowContext(assembly)
 initStorage()
 core=engine.createIdentityAccessEngine({scenario,host})
 function run(type,params){
  const r=core.command({type,params,actorSessionId:session?.id})
  if(!r.success)throw Error(r.code)
  return r.data
 }
 session=null
 session=run('session.open',{machineId:assetId,accountId:'account-1'}).session
 run('account.create',{kind:'local',ownerId:assetId,login:'julie',displayName:'Julie locale'})
 run('session.open',{machineId:client,accountId:'account-2'})
 if(duplicate)run('session.open',{machineId:client,accountId:'account-2'})
 trace=traces.createPedagogicalTrace({scope:{studentId:'test',tpId:'V11',copyId:'recette',generation:1},scenario:{scenarioId:'CyberNet',scenarioVersion:'1'},clock:()=>new Date().toISOString(),readR2:()=>({identity:core.exportState()}),getContext:()=>({actorId:'test',provenance:'student'}),getRevision:revision})
 get('machine').value=duplicate?client:assetId
 mount();snapshot()
}
get('machine').onchange=mount
get('return').onclick=back
get('desktop').onclick=()=>{
 if(!current)return
 get('desk').hidden=get('return').hidden=false;get('work').hidden=true
 desktop=mountAssemblyDesktop({root:get('desk'),assembly,assetId:machine(),identityEnabled:true,environment:machine()===assetId?'windows-server':null,fixedSessionId:current.id,commandId})
}
function theme(dark){document.documentElement.dataset.ctpTheme=dark?'dark':'pure';get('theme').textContent=dark?'Thème clair':'Thème sombre'}
theme(matchMedia('(prefers-color-scheme: dark)').matches)
get('theme').onclick=()=>theme(document.documentElement.dataset.ctpTheme!=='dark')
get('reset').onclick=()=>start();get('legacy').onclick=()=>start(true)
start()
