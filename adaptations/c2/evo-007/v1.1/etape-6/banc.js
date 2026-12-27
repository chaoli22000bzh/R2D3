let sessionUI
function mount6(){
 admin?.destroy();sessionUI?.destroy()
 const mode=get('mode').value
 const actor=core.exportState().sessions.find(s=>s.active&&s.machineId===assetId&&s.accountId===(mode==='local'?'account-5':'account-1'))
 admin=mountAssemblyIdentityAdmin({root:get('console6'),assembly,assetId,commandId,session:actor,role:'smb',remote:mode==='remote'})
 get('console6').querySelector('details').open=true
 get('client6').disabled=mode!=='domain'
 if(mode==='domain')sessionUI=mountAssemblyIdentitySession({root:get('login6'),assembly,assetId:client,commandId})
}
function start(previous){
 admin?.destroy();admin=null;sessionUI?.destroy();sessionUI=null;trace?.dispose();resetWindowContext(assembly)
 initStorage(previous)
 core=previous?engine.restoreIdentityAccessEngine({scenario,host,savedState:previous.identity}):engine.createIdentityAccessEngine({scenario,host})
 function run(type,params){
  const r=core.command({type,params,actorSessionId:session?.id})
  if(!r.success)throw Error(type+' '+r.code)
  return r.data
 }
 if(!previous){
  session=null
  session=run('session.open',{machineId:assetId,accountId:'account-1'}).session
  run('session.open',{machineId:assetId,accountId:'account-5'})
  run('session.open',{machineId:client,accountId:'account-2'})
  run('session.open',{machineId:client,accountId:'account-3'})
  run('account.create',{kind:'local',ownerId:client,login:'julie',displayName:'Julie locale'})
  const group=run('group.create',{kind:'domain-global',ownerId:'domain-1',name:'GG_Projet'}).group
  const share=run('share.create',{machineId:assetId,folderId:'folder-1',name:'Projet'}).share
  run('driveRule.create',{principalId:group.id,shareId:share.id,letter:'P'})
 }
 trace=traces.createPedagogicalTrace({scope:{studentId:'test',tpId:'LECTEURS',copyId:'recette',generation:1},scenario:{scenarioId:'CyberNet',scenarioVersion:'1'},clock:()=>new Date().toISOString(),readR2:()=>({identity:core.exportState()}),getContext:()=>({actorId:'test',provenance:'student'}),getRevision:revision,saved:previous?.trace});
 mount6();snapshot()
}
get('mode').onchange=mount6
get('reset').onclick=()=>start()
get('restore').onclick=()=>start(saved)
get('client6').onclick=()=>get('pc').showModal()
function theme(dark){document.documentElement.dataset.ctpTheme=dark?'dark':'pure';get('theme').textContent=dark?'Thème clair':'Thème sombre'}
theme(matchMedia('(prefers-color-scheme: dark)').matches)
get('theme').onclick=()=>theme(document.documentElement.dataset.ctpTheme!=='dark')
start()
