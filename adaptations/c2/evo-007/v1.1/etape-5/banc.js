let julie,paul
function start(){
 admin?.destroy();admin=null;trace?.dispose();resetWindowContext(assembly)
 for(const a of assets)a.poweredOn=true
 initStorage()
 core=engine.createIdentityAccessEngine({scenario,host})
 function run(type,params){
  const r=core.command({type,params,actorSessionId:session?.id})
  if(!r.success)throw Error(type+' '+r.code)
  return r.data
 }
 session=null
 session=run('session.open',{machineId:assetId,accountId:'account-1'}).session
 const other=run('account.create',{kind:'domain',ownerId:'domain-1',login:'paul',displayName:'Paul Durand'}).account
 run('share.setPermission',{shareId:'share-1',principalId:'group-2',level:'read'})
 run('share.setPermission',{shareId:'share-1',principalId:other.id,level:'write'})
 run('ntfs.setPermission',{folderId:'folder-2',principalId:other.id,level:'read',inheritable:true})
 julie=run('session.open',{machineId:client,accountId:'account-2'}).session
 paul=run('session.open',{machineId:'asset-pc02',accountId:other.id}).session
 run('session.open',{machineId:client,accountId:'account-3'})
 if(get('mode').value==='multi')run('session.open',{machineId:client,accountId:'account-2'})
 trace=traces.createPedagogicalTrace({scope:{studentId:'test',tpId:'V11',copyId:'recette',generation:1},scenario:{scenarioId:'CyberNet',scenarioVersion:'1'},clock:()=>new Date().toISOString(),readR2:()=>({identity:core.exportState()}),getContext:()=>({actorId:'test',provenance:'student'}),getRevision:revision})
 admin=mountAssemblyIdentityAdmin({root:get('console5'),assembly,assetId,commandId,session,role:'smb',remote:get('mode').value==='remote'})
 snapshot()
}
get('mode').onchange=start
get('reset').onclick=start
function theme(dark){document.documentElement.dataset.ctpTheme=dark?'dark':'pure';get('theme').textContent=dark?'Thème clair':'Thème sombre'}
theme(matchMedia('(prefers-color-scheme: dark)').matches)
get('theme').onclick=()=>theme(document.documentElement.dataset.ctpTheme!=='dark')
start()
