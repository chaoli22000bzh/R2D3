// Adaptateur réservé au banc local. Jamais inclus dans le module candidat.
const get=id=>document.getElementById(id),assetId='asset-files';
const assets=scenario.state.machineMemberships.map(({machineId:id})=>({id,name:id===assetId?'SRV-FICHIERS':id.slice(6).toUpperCase()}));
const host={getMachine:id=>assets.some(x=>x.id===id)?{status:'ok',machine:{id,kind:id.includes('pc')?'computer':'server'}}:{status:'not_found'},
 getServiceStatus:()=>({status:'available'}),getReachability:()=>({status:'reachable'}),getSimulationTime:()=>0};
let core,trace,admin,session,saved;
const listeners=new Set(),revision=()=>core.getSnapshot().revision;
function query(q){
 if(q.type==='asset.list')return {assets};
 if(q.type!=='identity.query')throw Error(q.type);
 if(q.request.type==='identity.machine')return {data:host.getMachine(q.request.machineId),success:host.getMachine(q.request.machineId).status==='ok'};
 const smb={exportIdentity:core.exportState,query:core.query};
 /* ADMIN_QUERY */
 return core.query(q.request);
}
function snapshot(){
 saved=JSON.parse(JSON.stringify({identity:core.exportState(),trace:trace.exportState()}));
 get('state').textContent='État local en mémoire · Révision '+revision()+' · '+saved.trace.entries.length+' commande(s) tracée(s)';
 document.querySelector('pre').textContent=JSON.stringify(saved.trace.entries,null,2);
}
function notify(){for(const fn of listeners)fn()}
const assembly={query,getSnapshot:()=>({revision:revision()}),subscribe:fn=>{listeners.add(fn);return ()=>listeners.delete(fn)},
 dispatch(command){
  const res=trace.run({source:'assembly',action:command.type,targetId:command.targetId,operationId:command.id,request:command},()=>{
   if(command.expectedRevision!==revision())return {status:'rejected',code:'revision_conflict'};
   const result=core.command(command.params.request);
   if(!result.success)return {status:'rejected',code:result.code,revision:revision()};
   notify();return {status:'applied',changed:true,revision:revision(),result};
  });
  snapshot();return res;
 }};
function start(previous){
 admin?.destroy();trace?.dispose();
 core=previous?engine.restoreIdentityAccessEngine({scenario,host,savedState:previous.identity}):engine.createIdentityAccessEngine({scenario,host});
 session=previous?previous.identity.sessions.find(x=>x.machineId===assetId&&x.active):core.command({type:'session.open',params:{machineId:assetId,accountId:'account-1'}}).data.session;
 // Préparation du scénario uniquement. Ces préparatifs ne sont pas des gestes de l’élève.
 if(!previous){
  for(const [type,params] of [['session.open',{machineId:'asset-pc01',accountId:'account-2'}],
    ['share.setPermission',{shareId:'share-1',principalId:'group-2',level:'read'}],
    ['account.create',{kind:'local',ownerId:assetId,login:'julie',displayName:'Julie (compte local)'}],
    ['group.create',{kind:'machine-local',ownerId:assetId,name:'Atelier'}]]){
   const result=core.command({type,params,actorSessionId:session.id})
   if(!result.success)throw Error(result.code)
  }
 }
 trace=traces.createPedagogicalTrace({scope:{studentId:'test',tpId:'SMB',copyId:'recette',generation:1},scenario:{scenarioId:'CyberNet',scenarioVersion:'1'},clock:()=>new Date().toISOString(),readR2:()=>({identity:core.exportState()}),getContext:()=>({actorId:'test',provenance:'student'}),getRevision:revision,saved:previous?.trace});
 admin=view.mountAssemblyIdentityAdmin({root:get('app'),assembly,assetId,session,
  // Référence explicite propre au jeu CyberNet épinglé par le constructeur.
  smbClientSessionId:core.exportState().sessions.find(x=>x.machineId==='asset-pc01'&&x.accountId==='account-2'&&x.active)?.id,
  protectedLocalObjects:[{machineId:'asset-files',type:'account',id:'account-5'}],
  commandId:()=>'smb-'+(trace.exportState().entries.length+1)});
 snapshot();get('app').firstChild.shadowRoot.getElementById('launchNtfs')?.click();
}
const theme=dark=>document.documentElement.dataset.ctpTheme=dark?'dark':'pure';
theme(matchMedia('(prefers-color-scheme: dark)').matches);
get('theme').onclick=()=>theme(document.documentElement.dataset.ctpTheme!=='dark');
get('resume').onclick=()=>start(saved);get('reset').onclick=()=>start();
start();
