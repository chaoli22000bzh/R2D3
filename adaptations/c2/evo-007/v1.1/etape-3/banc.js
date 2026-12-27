let desktop,fixed
function mount(){
 desktop?.destroy()
 const mode=get('mode').value,server=mode==='server'
 desktop=mountAssemblyDesktop({root:get('desk'),assembly,assetId:server?assetId:client,identityEnabled:true,commandId,
  environment:server?'windows-server':null,remote:mode==='remote',fixedSessionId:['fixed','remote'].includes(mode)?fixed:null})
}
function start(){
 desktop?.destroy();desktop=null;trace?.dispose();resetWindowContext(assembly)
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
 fixed=run('session.open',{machineId:client,accountId:'account-2'}).session.id
 trace=traces.createPedagogicalTrace({scope:{studentId:'test',tpId:'V11',copyId:'recette',generation:1},scenario:{scenarioId:'CyberNet',scenarioVersion:'1'},clock:()=>new Date().toISOString(),readR2:()=>({identity:core.exportState()}),getContext:()=>({actorId:'test',provenance:'student'}),getRevision:revision})
 mount();snapshot()
}
get('mode').onchange=mount
get('reset').onclick=start
get('help').onclick=()=>get('guide').showModal()
function theme(dark){document.documentElement.dataset.ctpTheme=dark?'dark':'pure';get('theme').textContent=dark?'Thème clair':'Thème sombre'}
theme(matchMedia('(prefers-color-scheme: dark)').matches)
get('theme').onclick=()=>theme(document.documentElement.dataset.ctpTheme!=='dark')
start()
